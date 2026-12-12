// In-process MCP client/server proof. No socket transport or API token.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import assert from "node:assert/strict";
import {
  recordRuntime,
  replayRuntime,
  compareRuntime,
  saveTrace,
} from "../dist/index.js";
const server = new McpServer({ name: "inventory", version: "1.0.0" });
let invocations = 0;
server.registerTool(
  "available",
  { inputSchema: { sku: z.string() } },
  async ({ sku }) => {
    invocations++;
    return {
      content: [
        { type: "text", text: JSON.stringify({ available: sku === "A7" }) },
      ],
    };
  },
);
const client = new Client({ name: "stock-check", version: "1.0.0" });
const [a, b] = InMemoryTransport.createLinkedPair();
const versions = {
  agent: "stock",
  model: "local",
  prompt: "check-v1",
  tools: "inventory-v1",
};
const r = recordRuntime({
  versions,
  fields: [
    "tools",
    "name",
    "inputSchema",
    "type",
    "properties",
    "sku",
    "required",
    "additionalProperties",
    "$schema",
    "content",
    "text",
    "isError",
  ],
});
try {
  await server.connect(a);
  await client.connect(b);
  const list = r.tool("inventory.list", {}, () => client.listTools(), "mcp");
  const { tools } = await list({});
  const def = tools.find((t) => t.name === "available");
  assert.ok(def);
  const invoke = r.tool(
    "inventory.available",
    def.inputSchema,
    (args) => client.callTool({ name: def.name, arguments: args }),
    "mcp",
  );
  await invoke({ sku: "A7" });
} finally {
  await client.close();
  await server.close();
}
const trace = r.trace();
if (process.argv[2]) saveTrace(process.argv[2], trace);
function variant(strict) {
  return {
    versions: { ...versions, agent: strict ? "checked" : "optimistic" },
    async run({ changes }) {
      const p = replayRuntime(trace, { changes });
      const catalog = await p.tool("inventory.list", "mcp")({});
      assert.equal(catalog.tools[0].inputSchema.properties.sku.type, "string");
      const reply = await p.tool("inventory.available", "mcp")({ sku: "A7" });
      p.assertConsumed();
      const observed = reply.content?.[0]?.text;
      const decision = observed ? JSON.parse(observed).available : !strict;
      // Only claim availability with evidence. No stock is reserved.
      const passed =
        decision === Boolean(observed && JSON.parse(observed).available);
      return {
        passed,
        failure: passed ? "" : "unsupported availability",
        steps: [decision ? "available" : "defer"],
      };
    },
  };
}
const report = await compareRuntime(
  [
    { seed: 0, changes: [] },
    {
      seed: 0,
      changes: [
        { name: "inventory.available", effect: "incomplete", field: "content" },
      ],
    },
  ],
  variant(false),
  variant(true),
);
assert.equal(report.unchanged, 1);
assert.equal(report.resolved, 1);
assert.equal(invocations, 1);
console.log(
  JSON.stringify({ invocations, events: trace.events.length, ...report }),
);
