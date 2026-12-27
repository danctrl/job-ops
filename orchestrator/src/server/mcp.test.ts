import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, stopServer } from "./api/routes/test-utils";

const token = "test-mcp-token-0123456789-abcdefghij";

describe.sequential("/mcp", () => {
  let server: Server;
  let baseUrl: string;
  let closeDb: () => void;
  let tempDir: string;

  beforeEach(async () => {
    ({ server, baseUrl, closeDb, tempDir } = await startServer({
      env: { JOBOPS_MCP_TOKEN: token },
    }));
  });

  afterEach(async () => {
    await stopServer({ server, closeDb, tempDir });
  });

  const call = (auth: string, method: string, params: object = {}) =>
    fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${auth}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });

  it("rejects a wrong token", async () => {
    expect((await call("wrong", "tools/list")).status).toBe(401);
  });

  it("works with a real MCP client", async () => {
    await fetch(`${baseUrl}/api/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "mcp",
        password: "mcp-test-password-1",
      }),
    });
    const client = new Client({ name: "test", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      }),
    );
    const stats = await client.callTool({ name: "application_stats" });
    expect(stats.isError).toBeFalsy();
    await client.close();
  });

  it("serves tools to the admin workspace", async () => {
    await fetch(`${baseUrl}/api/auth/setup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "mcp",
        password: "mcp-test-password-1",
      }),
    });

    const list = await (await call(token, "tools/list")).json();
    const names = list.result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toContain("search_jobs");
    expect(names.join()).not.toMatch(/delete|send/);

    const search = await (
      await call(token, "tools/call", { name: "search_jobs", arguments: {} })
    ).json();
    expect(JSON.parse(search.result.content[0].text)).toMatchObject({
      total: 0,
    });
  });
});
