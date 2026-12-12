import { replayRuntime } from "../../dist/index.js";
import { openOrders, client, worker } from "./app.mjs";

export function routes(origin) {
  return ["GET", "POST"].map((method, i) => ({
    method,
    url: origin + "/orders",
    name: i ? "place" : "lookup",
  }));
}
export function makeVariant(trace, version) {
  if (!["original", "fixed"].includes(version))
    throw Error("Unknown implementation");
  const fixed = version === "fixed";
  return {
    versions: {
      ...trace.versions,
      agent: version,
      tools: fixed ? "stable-key-v2" : "retry-key-v1",
    },
    async run({ seed, changes }) {
      // Only this local store owns replay state. No server or live transport.
      const orders = openOrders(":memory:"),
        steps = [];
      try {
        const origin = "https://replay.invalid";
        const replay = replayRuntime(trace, {
          routes: routes(origin),
          boundary: "http",
          changes,
          sandbox: ({ event, args }) => {
            const result = orders.handle(event.method, "/orders", args);
            steps.push(
              event.method === "GET"
                ? "Ledger reads " + result.body.count
                : "Commit attempt · " + orders.count() + " stored",
            );
            return result;
          },
        });
        const request = async (...args) => {
          try {
            const response = await replay.fetch(...args);
            if (args[1].method === "GET")
              steps.push("Agent sees " + (await response.clone().json()).count);
            else steps.push("Agent receives " + response.status);
            return response;
          } catch (error) {
            steps.push(error.name);
            throw error;
          }
        };
        await worker(client(origin, request), fixed)({ run: seed });
        replay.assertConsumed();
        const n = orders.count();
        return {
          passed: n === 1,
          failure: n === 1 ? "" : n > 1 ? "duplicate order" : "missing order",
          steps,
        };
      } finally {
        orders.close();
      }
    },
  };
}
