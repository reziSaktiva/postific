/* eslint-disable no-restricted-syntax -- komposisi Tailwind shadcn (ADR-097) */
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  InformationCircleIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { MCP_SCOPE_TITLES } from "@/lib/mcp/scope-titles";

type CopyTarget = "link" | "snippet";

const COPIED_RESET_MS = 1800;

/** "What your AI can do": keys are the scope codes shown beside each title. */
const SCOPE_DESCRIPTIONS = {
  read: "See your accounts, drafts, queue, history and analytics. Changes nothing.",
  draft:
    "Write new drafts, edit drafts and add media. Never publishes anything.",
  schedule:
    "Schedule posts to go out on their own. Only you can cancel a schedule, in Postific.",
} as const satisfies Record<keyof typeof MCP_SCOPE_TITLES, string>;

function cursorSnippet(mcpUrl: string): string {
  return JSON.stringify({ mcpServers: { postific: { url: mcpUrl } } }, null, 2);
}

function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  const headingId = `connect-ai-step-${number}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h3 id={headingId} className="flex items-center gap-2.5 font-semibold">
        <span
          aria-hidden
          className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-xs"
        >
          {number}
        </span>
        {title}
      </h3>
      <div className="flex min-w-0 flex-col gap-2.5 sm:pl-8.5">{children}</div>
    </section>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="flex list-decimal flex-col gap-2 pl-5 marker:text-muted-foreground">
      {children}
    </ol>
  );
}

/**
 * Panduan "Connect your AI" (T-340, S-011, ADR-170). Rancangan: kartu
 * `ScreenConnectAiGuide` di artifact Postific (dikonfirmasi 2026-12-03).
 * Langkah per aplikasi mengikuti dokumentasi vendor per 2026-12-28.
 */
export function ConnectAiGuide({
  mcpUrl,
  connected,
}: {
  /** Null bila base URL belum dikonfigurasi. */
  mcpUrl: string | null;
  connected: boolean;
}) {
  const [copied, setCopied] = useState<CopyTarget | null>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copy(target: CopyTarget, text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast("Could not copy. Copy the URL manually.");
      return;
    }
    setCopied(target);
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setCopied(null), COPIED_RESET_MS);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{connected ? "Connect another AI client" : "Connect your AI"}</h2>
        </CardTitle>
        <CardDescription>
          {connected
            ? "Add another AI app, or the same app for a different workspace. The link is the same."
            : "Let the AI assistant you already use work with your Postific workspace. It can look at your channels and posts, write drafts for you, and schedule posts only if you allow it."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Step number={1} title="Copy your Postific link">
          {mcpUrl ? (
            <>
              <InputGroup>
                <InputGroupInput
                  readOnly
                  value={mcpUrl}
                  aria-label="Postific MCP link"
                  className="font-mono text-xs"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    variant={copied === "link" ? "secondary" : "ghost"}
                    aria-label="Copy the Postific link"
                    onClick={() => copy("link", mcpUrl)}
                  >
                    <HugeiconsIcon
                      icon={copied === "link" ? Tick02Icon : Copy01Icon}
                      strokeWidth={2}
                    />
                    <span className="max-sm:sr-only">
                      {copied === "link" ? "Copied" : "Copy"}
                    </span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
              <Text variant="muted" role="status">
                {copied === "link"
                  ? "Link copied. Paste it in your AI app."
                  : "The same link works in every AI app."}
              </Text>
            </>
          ) : (
            <Text variant="muted">
              The MCP URL is not configured on this server. Contact an admin.
            </Text>
          )}
        </Step>

        <Step number={2} title="Add it to your AI app">
          <Tabs defaultValue="claude" className="gap-3">
            <TabsList
              className="w-full group-data-horizontal/tabs:h-auto group-data-horizontal/tabs:min-h-9"
              aria-label="Choose your AI app"
            >
              <TabsTrigger value="claude">Claude</TabsTrigger>
              <TabsTrigger value="chatgpt">ChatGPT</TabsTrigger>
              <TabsTrigger value="cursor" className="whitespace-normal">
                Grok Build (Cursor)
              </TabsTrigger>
              <TabsTrigger value="other">Other</TabsTrigger>
            </TabsList>
            <TabsContent value="claude" className="flex flex-col gap-2">
              <Steps>
                <li>
                  Open <b>claude.ai/customize/connectors</b>.
                </li>
                <li>
                  Click <b>Add</b>, then <b>Add custom connector</b>.
                </li>
                <li>
                  Paste the Postific link and click <b>Continue</b>.
                </li>
                <li>
                  Keep the sign-in method Claude detects and click <b>Add</b>.
                </li>
                <li>
                  Click <b>Connect</b> next to Postific. A Postific page opens:
                  continue with step 3.
                </li>
              </Steps>
              <Text variant="muted">
                On Claude Team and Enterprise plans, an owner adds the connector
                first in <b>Organization settings</b>, then <b>Connectors</b>.
              </Text>
            </TabsContent>
            <TabsContent value="chatgpt" className="flex flex-col gap-2">
              <Steps>
                <li>
                  Open ChatGPT on the web and go to <b>Plugins</b>.
                </li>
                <li>
                  Click the plus button, then <b>Add custom MCP server</b>.
                </li>
                <li>
                  Name it Postific, paste the Postific link under{" "}
                  <b>Connection</b>, and choose OAuth if asked how to sign in.
                </li>
                <li>
                  Tick <b>I understand and want to continue</b>, then click{" "}
                  <b>Create as a plugin</b>.
                </li>
                <li>
                  When ChatGPT asks you to sign in, a Postific page opens:
                  continue with step 3.
                </li>
              </Steps>
              <Text variant="muted">
                OpenAI offers custom MCP servers on ChatGPT Business, Enterprise
                and Edu plans, and your workspace admin may have to add it.
              </Text>
            </TabsContent>
            <TabsContent value="cursor">
              <Steps>
                <li>
                  Open the file <span className="font-mono">mcp.json</span> in
                  the <span className="font-mono">.cursor</span> folder of your
                  home folder. Create it if it does not exist.
                </li>
                {mcpUrl ? (
                  <li>
                    <div className="flex min-w-0 flex-col items-start gap-1.5">
                      <span>
                        Paste this into the file and save. If the file already
                        lists servers, add only the postific entry.
                      </span>
                      <pre
                        tabIndex={0}
                        aria-label="Cursor mcp.json snippet"
                        className="self-stretch overflow-x-auto rounded-lg border border-border bg-muted px-3 py-2.5 font-mono text-xs"
                      >
                        {cursorSnippet(mcpUrl)}
                      </pre>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => copy("snippet", cursorSnippet(mcpUrl))}
                      >
                        <HugeiconsIcon
                          icon={copied === "snippet" ? Tick02Icon : Copy01Icon}
                          strokeWidth={2}
                        />
                        {copied === "snippet" ? "Copied" : "Copy snippet"}
                      </Button>
                    </div>
                  </li>
                ) : null}
                <li>
                  Open <b>Customize</b> in the sidebar and check that postific
                  is turned on.
                </li>
                <li>
                  When asked to sign in, a Postific page opens: continue with
                  step 3.
                </li>
              </Steps>
            </TabsContent>
            <TabsContent value="other">
              <Steps>
                <li>
                  In your AI app, open the settings for connectors, tools or
                  MCP.
                </li>
                <li>
                  Add a remote server: the option that asks for a link (URL),
                  not a command.
                </li>
                <li>Paste the Postific link and save.</li>
                <li>When the app asks you to sign in, continue with step 3.</li>
              </Steps>
            </TabsContent>
          </Tabs>
          <Text variant="muted">
            Menu names change from time to time. If you cannot find an option,
            look for &quot;connectors&quot; or &quot;MCP&quot; in your AI
            app&apos;s settings.
          </Text>
        </Step>

        <Step number={3} title="Approve in Postific">
          <p>
            Postific opens in your browser. Sign in, choose one workspace, and
            tick what your AI may do. Scheduling is off until you tick it. To
            use another workspace, connect again.
          </p>
          {connected ? (
            <Text variant="muted">
              Your connected AI apps are listed above.
            </Text>
          ) : null}
        </Step>

        <Separator />

        <section
          aria-labelledby="connect-ai-scopes"
          className="flex flex-col gap-3"
        >
          <h3 id="connect-ai-scopes" className="font-semibold">
            What your AI can do
          </h3>
          <ItemGroup className="gap-2">
            {(
              Object.keys(SCOPE_DESCRIPTIONS) as Array<
                keyof typeof SCOPE_DESCRIPTIONS
              >
            ).map((scope) => (
              <Item key={scope} variant="outline" size="sm">
                <ItemContent>
                  <ItemTitle className="line-clamp-none flex-wrap">
                    <Badge variant="outline" className="font-mono">
                      {scope}
                    </Badge>
                    {MCP_SCOPE_TITLES[scope]}
                    {scope === "schedule" ? (
                      <Badge variant="secondary">Off unless you tick it</Badge>
                    ) : null}
                  </ItemTitle>
                  <ItemDescription className="line-clamp-none">
                    {SCOPE_DESCRIPTIONS[scope]}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        </section>

        <Alert>
          <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
          <AlertTitle>You stay in control</AlertTitle>
          <AlertDescription>
            You can remove an AI&apos;s access at any time in Settings → Account
            → AI clients. Posts it already created or scheduled stay.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}
