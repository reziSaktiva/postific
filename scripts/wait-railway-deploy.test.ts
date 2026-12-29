import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(
  new URL("./wait-railway-deploy.sh", import.meta.url),
).replaceAll("\\", "/");

// On Windows a bare `bash` can resolve to WSL, so use the one Git ships.
const BASH =
  process.platform === "win32"
    ? join(
        execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(),
        "../../../bin/bash.exe",
      )
    : "bash";

let root: string | undefined;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function git(...args: string[]): string {
  return execFileSync(
    "git",
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd: root, encoding: "utf8" },
  ).trim();
}

function commit(path: string): string {
  mkdirSync(dirname(join(root!, path)), { recursive: true });
  writeFileSync(join(root!, path), "x\n");
  git("add", path);
  git("commit", "-q", "-m", path);
  return git("rev-parse", "HEAD");
}

/**
 * Runs the script for a commit Railway did not deploy, after a commit it did.
 * `gh` is replaced by a shell function that knows only that one deployment.
 */
function waitAfterSkippedCommit(
  change: (deployed: string) => string,
  script = () => SCRIPT,
) {
  root = mkdtempSync(join(tmpdir(), "wait-railway-"));
  git("init", "-q");
  git("config", "core.autocrlf", "false");
  const deployed = commit("apps/web/src/old.tsx");
  const skipped = change(deployed);
  const fakeGh = `gh() { case "$*" in */statuses*) echo success ;; *sha=${deployed}*) echo 111 ;; esac; }; export -f gh`;
  return spawnSync(BASH, ["-c", `${fakeGh}; bash "${script()}"`], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
    env: {
      ...process.env,
      REPO: "owner/repo",
      SHA: skipped,
      APPEAR_TIMEOUT: "0",
    },
  });
}

describe("wait-railway-deploy.sh", { timeout: 60_000 }, () => {
  it("reuses the previous deployment when only docs changed", () => {
    const run = waitAfterSkippedCommit(() => commit("project-os/notes.md"));

    expect(run.stderr).toContain("memakai deployment 111");
    expect(run.status).toBe(0);
  });

  it.each([
    "apps/web/src/page.tsx",
    "packages/shared/src/id.ts",
    "scripts/trigger-job-run.ts",
    "bun.lock",
    "railway.cron.json",
  ])("fails when %s changed but Railway made no deployment", (path) => {
    const run = waitAfterSkippedCommit(() => commit(path));

    expect(run.stderr).toContain(`${path} berubah`);
    expect(run.status).toBe(1);
  });

  it("fails when a file is renamed out of a watched folder", () => {
    const run = waitAfterSkippedCommit(() => {
      mkdirSync(join(root!, "docs"));
      git("mv", "apps/web/src/old.tsx", "docs/old.tsx");
      git("commit", "-q", "-m", "move");
      return git("rev-parse", "HEAD");
    });

    expect(run.stderr).toContain("apps/web/src/old.tsx berubah");
    expect(run.status).toBe(1);
  });

  it("fails when the list holds no path, so no missed deploy passes", () => {
    const run = waitAfterSkippedCommit(
      () => commit("project-os/notes.md"),
      () => {
        const copy = join(root!, "wait.sh");
        copyFileSync(SCRIPT, copy);
        writeFileSync(join(root!, "railway-watch-paths.txt"), "# empty\n");
        return copy.replaceAll("\\", "/");
      },
    );

    expect(run.stderr).toContain("railway-watch-paths.txt");
    expect(run.status).toBe(1);
  });
});
