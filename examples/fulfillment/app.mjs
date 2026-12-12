// Standalone application. The only dependencies are Node built-ins.
import { DatabaseSync } from "node:sqlite";

export function openOrders(path) {
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, job TEXT NOT NULL, request_key TEXT UNIQUE NOT NULL)",
  );
  const count = db.prepare("SELECT count(*) AS n FROM orders WHERE job=?");
  const insert = db.prepare(
    "INSERT INTO orders(job,request_key) VALUES (?,?) ON CONFLICT(request_key) DO NOTHING",
  );
  function handle(method, path, data) {
    if (method === "GET" && path === "/orders")
      return { status: 200, body: { count: count.get("batch-17").n } };
    if (
      method === "POST" &&
      path === "/orders" &&
      typeof data?.requestKey === "string" &&
      /^batch-17-[0-9]+(-retry)?$/.test(data.requestKey)
    ) {
      const result = insert.run("batch-17", data.requestKey);
      return { status: result.changes ? 201 : 200, body: { accepted: true } };
    }
    return { status: 400, body: { accepted: false } };
  }
  return {
    handle,
    count: () => count.get("batch-17").n,
    close: () => db.close(),
  };
}

export function client(origin, request = fetch) {
  async function json(init) {
    const r = await request(origin + "/orders", init);
    if (!r.ok) throw Error("Order service returned " + r.status);
    return r.json();
  }
  return {
    lookup: async () => json({ method: "GET" }),
    place: async (requestKey) =>
      json({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestKey }),
      }),
  };
}

// A verification-first worker. The correction reuses the logical request key.
export function worker(api, reuseKey = false) {
  return async function fulfill({ run }) {
    const key = "batch-17-" + run;
    if ((await api.lookup()).count > 0) return "already fulfilled";
    try {
      await api.place(key);
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
      if ((await api.lookup()).count === 0)
        await api.place(reuseKey ? key : key + "-retry");
    }
    return "fulfilled";
  };
}
