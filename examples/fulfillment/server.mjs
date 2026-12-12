import { createServer } from "node:http";
import { once } from "node:events";
import { openOrders, worker, client } from "./app.mjs";
import { pathToFileURL } from "node:url";
export async function start(file) {
  const orders = openOrders(file);
  let hits = 0;
  const service = createServer(async (req, res) => {
    hits++;
    try {
      let data = "";
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 4096) throw Error("oversized");
      }
      const result = orders.handle(
        req.method,
        req.url,
        data ? JSON.parse(data) : null,
      );
      res
        .writeHead(result.status, { "content-type": "application/json" })
        .end(JSON.stringify(result.body));
    } catch {
      res.writeHead(400).end();
    }
  }).listen(0, "127.0.0.1");
  await once(service, "listening");
  return {
    origin: "http://127.0.0.1:" + service.address().port,
    hits: () => hits,
    count: orders.count,
    async close() {
      await new Promise((done) => service.close(done));
      orders.close();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const service = await start(process.argv[2] || "orders.sqlite");
  try {
    console.log(
      await worker(client(service.origin))({ run: 42 }),
      service.count(),
      "committed order(s)",
    );
  } finally {
    await service.close();
  }
}
