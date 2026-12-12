import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { Simulation, type Agent } from "./engine.js";
const files: Record<string, string> = {
  "/": "text/html",
  "/index.html": "text/html",
  "/play.js": "text/javascript",
  "/city.js": "text/javascript",
  "/instrument.css": "text/css",
  "/ZOD-LICENSE.txt": "text/plain",
  "/YAML-LICENSE.txt": "text/plain",
  "/curves-LICENSE.txt": "text/plain",
  "/hashes-LICENSE.txt": "text/plain",
};
export function serve(agent: Agent, name: string, limit = 12) {
  let remaining = limit;
  return createServer(async (req, res) => {
    const url = req.url ?? "";
    const address = req.socket.localPort;
    const host = "127.0.0.1:" + address;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    function send(code: number, message: string) {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message, remaining }));
    }
    if (req.headers.host !== host) return send(403, "Local access only");
    try {
      if (req.method === "GET" && Object.hasOwn(files, url)) {
        const content = readFileSync(
          new URL(
            "../public" + (url === "/" ? "/index.html" : url),
            import.meta.url,
          ),
        );
        res.writeHead(200, { "Content-Type": files[url] + "; charset=utf-8" });
        res.end(content);
        return;
      }
      if (req.method === "GET" && url === "/agent") return send(200, name);
      if (
        req.method !== "POST" ||
        url !== "/step" ||
        req.headers.origin !== "http://" + host ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403, "Invalid request");
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1000000) return send(413, "Too large");
        chunks.push(chunk);
      }
      const sim = Simulation.replay(
        JSON.parse(Buffer.concat(chunks).toString()),
      );
      if (sim.metrics().finished) return send(400, "Already finished");
      if (remaining <= 0) return send(429, "Local call budget exhausted");
      remaining--;
      const action = await agent(sim.observe());
      sim.step(action);
      send(200, action);
    } catch {
      send(
        400,
        "Check the recording, agent response or provider configuration",
      );
    }
  });
}
