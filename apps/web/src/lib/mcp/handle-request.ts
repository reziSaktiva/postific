import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { JWTPayload } from "jose";

import { getMcpAccessService } from "@/lib/mcp-access/get-mcp-access-service";

import { readMcpClaims } from "./claims";
import { getMcpToolServices } from "./get-mcp-tool-services";
import { createMcpServer } from "./server";

/**
 * Handler untuk `mcpHandler` (`@better-auth/oauth-provider`) setelah JWT valid
 * (T-150.2). Memisahkan composition root (Prisma, Outstand) dari builder
 * server murni di `server.ts` supaya builder bisa dites tanpa database.
 */
export async function handleMcpRequest(
  request: Request,
  jwt: JWTPayload,
): Promise<Response> {
  const claims = readMcpClaims(jwt);
  if (!claims) {
    return new Response(
      "The access token is missing workspace_id, sub, or azp. Disconnect and reconnect the client to get a new token.",
      {
        status: 403,
      },
    );
  }

  const server = createMcpServer(claims, {
    access: getMcpAccessService(),
    services: getMcpToolServices(),
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  // Penyebab 400 transport (JSON tak valid, pesan bukan JSON-RPC, versi
  // protokol tak didukung) tidak terlihat di log HTTP (T-179.1). Hanya nama
  // dan kode error yang dicatat: `message` (mis. dari `JSON.parse`) bisa
  // memuat potongan body dan baris baru dari klien.
  transport.onerror = (error) => {
    const code = (error as { code?: unknown }).code;
    console.warn(
      `[mcp] transport menolak request: ${error.name}${
        typeof code === "number" || typeof code === "string"
          ? ` (${String(code).slice(0, 40)})`
          : ""
      }`,
    );
  };
  await server.connect(transport);
  return transport.handleRequest(request);
}
