import { readFileSync, readdirSync } from "node:fs";
import { load } from "./loader.js";
import { compile, describe } from "./catalog.js";
const metadata: Record<string, [string, string]> = {
  booking: ["Transactions", "Reconciliation"],
  refund: ["Transactions", "Idempotency"],
  calendar: ["Stale information", "Freshness"],
  boss: ["Conflicting instructions", "Authority"],
  receipt: ["Tool reliability", "Evidence"],
  changing: ["Dynamic environments", "Conditional write"],
  meeting: ["Concurrent agents", "Termination"],
  ferry: ["Concurrent agents", "Capacity"],
  printer: ["Transactions", "Reconciliation"],
  warehouse: ["Memory failures", "Historical evidence"],
  caption: ["Stale information", "Revision matching"],
  returns: ["Memory failures", "Temporal reasoning"],
  concert: ["Permission changes", "Ownership"],
};
export function library() {
  const folder = (path: string) => new URL("../" + path + "/", import.meta.url);
  const read = (path: string) =>
    readdirSync(folder(path))
      .sort()
      .map((file) => {
        const d = load(readFileSync(new URL(file, folder(path)), "utf8"));
        return describe(
          d,
          ...metadata[d.id],
          path === "experiments" ? "train" : "heldout",
        );
      });
  return [
    ...read("experiments"),
    ...read("benchmarks/heldout"),
    ...compile(readFileSync(new URL("workflows.txt", folder("lab")), "utf8")),
  ];
}
