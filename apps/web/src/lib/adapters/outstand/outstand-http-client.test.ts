import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OutstandHttpClient } from "./outstand-http-client";
import { OutstandIntegrationError } from "./outstand-integration-error";

const API_KEY = "test-outstand-api-key";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("OutstandHttpClient.request (T-025.1)", () => {
  it("sends Authorization Bearer header + Content-Type when a body is present", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { ok: true }));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await client.request("/posts", { method: "POST", body: { caption: "hi" } });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.outstand.so/posts");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe(`Bearer ${API_KEY}`);
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ caption: "hi" });
  });

  it("omits Content-Type for a GET request without a body", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await client.request("/posts/abc", { method: "GET" });

    const [, init] = fetchImpl.mock.calls[0];
    expect(init.headers["Content-Type"]).toBeUndefined();
    expect(init.body).toBeUndefined();
  });

  it("appends query params, skipping undefined values", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await client.request("/accounts/acc-1/comments", {
      method: "GET",
      query: { cursor: undefined, period: "last_7_days" },
    });

    const [url] = fetchImpl.mock.calls[0];
    expect(url).toBe(
      "https://api.outstand.so/accounts/acc-1/comments?period=last_7_days",
    );
  });

  it("respects a custom baseUrl option, stripping trailing slashes", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    const client = new OutstandHttpClient(API_KEY, {
      fetchImpl,
      baseUrl: "https://sandbox.outstand.example/v2/",
    });

    await client.request("/posts", { method: "GET" });

    const [url] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://sandbox.outstand.example/v2/posts");
  });

  it("parses and returns the JSON response body on success", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { id: "post-1" }));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    const result = await client.request("/posts", { method: "GET" });

    expect(result).toEqual({ id: "post-1" });
  });

  describe("error mapping (T-025.1, IL-D08)", () => {
    it("maps HTTP 401 to auth_error, not retryable", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(jsonResponse(401, { message: "invalid api key" }));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({
        type: "auth_error",
        retryable: false,
      });
    });

    it("maps HTTP 403 to account_error, not retryable", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(jsonResponse(403, { message: "account revoked" }));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({
        type: "account_error",
        retryable: false,
      });
    });

    it("maps HTTP 404 to not_found, not retryable", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(jsonResponse(404, { message: "post not found" }));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts/x", { method: "GET" }),
      ).rejects.toMatchObject({
        type: "not_found",
        retryable: false,
      });
    });

    it("maps HTTP 400 to client_error, not retryable", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(jsonResponse(400, { message: "bad request" }));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "POST", body: {} }),
      ).rejects.toMatchObject({
        type: "client_error",
        retryable: false,
      });
    });

    async function failWith(
      status: number,
      body: unknown,
    ): Promise<OutstandIntegrationError> {
      const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(status, body));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });
      return (await client
        .request("/v1/posts", { method: "POST", body: {} })
        .catch((e: unknown) => e)) as OutstandIntegrationError;
    }

    const logged = () => vi.mocked(console.error).mock.calls.join("\n");
    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("shows a short message for an upstream API error and logs the full detail (T-364)", async () => {
      const error = await failWith(400, {
        message: "Video is too long for this format.",
        errors: [{ path: "containers.0.media", message: "Required" }],
      });

      expect(error.message).toBe(
        "The social provider rejected the request: Video is too long for this format. Check the content and accounts, then try again.",
      );
      expect(logged()).toContain("HTTP 400 on /v1/posts");
      expect(logged()).toContain("containers.0.media: Required");
    });

    it.each([
      ["a camelCase field name", { error: { message: "scheduledAt invalid" } }],
      ["a snake_case field name", { message: ["board_id is required"] }],
      ["an endpoint path", { message: "No route for /v1/posts" }],
      ["an env variable", { message: "OUTSTAND_ORG_ID mismatch" }],
      ["an ADR number", { message: "Rejected, see ADR-119" }],
      ["an unrecognised body", { code: "X", note: "y".repeat(800) }],
      ["a raw string body", "upstream exploded at handler"],
    ])("leaves %s out of the message (T-364)", async (_name, body) => {
      const error = await failWith(400, body);

      expect(error.message).toBe(
        "The social provider rejected the request. Check the content and accounts, then try again.",
      );
      expect(logged()).toContain("HTTP 400 on /v1/posts");
    });

    it("truncates the logged summary by code point, never splitting an emoji (T-195.1)", async () => {
      await failWith(400, { note: "😀".repeat(600) });

      expect(logged()).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
      expect(logged()).not.toMatch(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
    });

    it("strips URLs (e.g. signed media URLs) from the logged summary, on 5xx too (T-195.1)", async () => {
      const error = await failWith(502, {
        upstream: "https://internal.example/path?token=SECRET",
      });

      expect(error.type).toBe("transient");
      expect(error.retryable).toBe(true);
      expect(error.message).toBe(
        "The social provider is having a problem. Try again in a few minutes.",
      );
      expect(logged()).toContain("[url]");
      expect(logged()).not.toContain("SECRET");
    });

    it("reads outstandErrorCode from a nested error object (T-195.1)", async () => {
      const error = await failWith(400, {
        error: { code: "invalid_schedule", message: "bad time" },
      });

      expect(error.outstandErrorCode).toBe("invalid_schedule");
      expect(error.message).toContain("bad time");
    });

    it("keeps the generic message for an empty 400 body", async () => {
      const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(400, {}));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/v1/posts", { method: "POST", body: {} }),
      ).rejects.toThrow("The social provider rejected the request.");
      expect(logged()).toContain("Outstand API returned HTTP 400 on /v1/posts");
    });

    it("maps HTTP 500+ to transient, retryable", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(
          jsonResponse(503, { message: "down for maintenance" }),
        );
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({
        type: "transient",
        retryable: true,
      });
    });

    it("maps HTTP 429 to transient, retryable (rate limit)", async () => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(jsonResponse(429, { message: "slow down" }));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({
        type: "transient",
        retryable: true,
        httpStatus: 429,
      });
    });

    it("carries the vendor error code/message through into OutstandIntegrationError", async () => {
      const fetchImpl = vi.fn().mockResolvedValue(
        jsonResponse(400, {
          code: "invalid_caption",
          message: "Caption too long",
        }),
      );
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      let caught: unknown;
      try {
        await client.request("/posts", { method: "POST", body: {} });
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(OutstandIntegrationError);
      expect((caught as OutstandIntegrationError).outstandErrorCode).toBe(
        "invalid_caption",
      );
      expect((caught as OutstandIntegrationError).message).toContain(
        "Caption too long",
      );
    });

    it("maps a network failure (fetch rejects) to transient, retryable", async () => {
      const fetchImpl = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
      const client = new OutstandHttpClient(API_KEY, { fetchImpl });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({ type: "transient", retryable: true });
    });

    it("maps a request timeout (AbortController fires) to transient, retryable", async () => {
      const fetchImpl = vi.fn().mockImplementation(
        (_url: string, init: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init.signal.addEventListener("abort", () => {
              const abortError = new Error("The operation was aborted");
              abortError.name = "AbortError";
              reject(abortError);
            });
          }),
      );
      const client = new OutstandHttpClient(API_KEY, {
        fetchImpl,
        timeoutMs: 10,
      });

      await expect(
        client.request("/posts", { method: "GET" }),
      ).rejects.toMatchObject({ type: "transient", retryable: true });
      expect(
        (fetchImpl.mock.calls[0][1] as { signal: AbortSignal }).signal,
      ).toBeDefined();
    });
  });
});

describe("OutstandHttpClient.putBytes (T-025.5, media upload working copy)", () => {
  it("PUTs raw bytes with the given content type, without an Authorization header", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await client.putBytes(
      "https://uploads.outstand.example/abc",
      Buffer.from("fake-bytes"),
      "image/png",
    );

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://uploads.outstand.example/abc");
    expect(init.method).toBe("PUT");
    expect(init.headers["Content-Type"]).toBe("image/png");
    expect(init.headers.Authorization).toBeUndefined();
  });

  it("maps a non-2xx PUT response to an OutstandIntegrationError", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response("upload expired", { status: 410 }));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await expect(
      client.putBytes(
        "https://uploads.outstand.example/abc",
        Buffer.from("x"),
        "image/png",
      ),
    ).rejects.toBeInstanceOf(OutstandIntegrationError);
  });

  it("redacts presigned upload URL query string from message and log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = vi.fn().mockRejectedValue(new Error("socket hang up"));
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });
    const presigned =
      "https://uploads.outstand.example/media/abc?X-Amz-Signature=SECRET&token=leak";

    let caught: unknown;
    try {
      await client.putBytes(presigned, Buffer.from("x"), "image/png");
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(OutstandIntegrationError);
    const message = (caught as OutstandIntegrationError).message;
    expect(message).not.toContain("SECRET");
    expect(message).not.toContain("token=leak");
    expect(message).not.toContain(presigned);
    expect(message).not.toContain("/media/abc");
    const logged = log.mock.calls.join("\n");
    expect(logged).toContain("/media/abc");
    expect(logged).not.toContain("SECRET");
    log.mockRestore();
  });

  it("uses uploadTimeoutMs for PUT bytes, not the JSON request timeout", async () => {
    const fetchImpl = vi.fn().mockImplementation(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => {
            const abortError = new Error("The operation was aborted");
            abortError.name = "AbortError";
            reject(abortError);
          });
        }),
    );
    const client = new OutstandHttpClient(API_KEY, {
      fetchImpl,
      timeoutMs: 60_000,
      uploadTimeoutMs: 15,
    });

    await expect(
      client.putBytes(
        "https://uploads.outstand.example/abc",
        Buffer.from("x"),
        "video/mp4",
      ),
    ).rejects.toMatchObject({ type: "transient", retryable: true });
  });
});

describe("OutstandHttpClient session token redaction", () => {
  it("does not include the Facebook session token in network errors", async () => {
    const token = "super-secret-session";
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchImpl = vi
      .fn()
      .mockRejectedValue(
        new Error(
          `connect ECONNRESET https://api.outstand.so/v1/social-accounts/pending/${token}`,
        ),
      );
    const client = new OutstandHttpClient(API_KEY, { fetchImpl });

    await expect(
      client.request(`/v1/social-accounts/pending/${token}`, { method: "GET" }),
    ).rejects.toThrow("Could not reach the social provider.");
    expect(log.mock.calls.join("\n")).toContain("[redacted]");
    expect(log.mock.calls.join("\n")).not.toContain(token);

    try {
      await client.request(`/v1/social-accounts/pending/${token}/finalize`, {
        method: "POST",
        body: { selectedPageIds: ["p1"] },
      });
    } catch (error) {
      expect((error as Error).message).not.toContain(token);
    }
    log.mockRestore();
  });
});
