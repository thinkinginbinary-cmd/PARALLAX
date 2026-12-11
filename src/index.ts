import { parseDocument } from "yaml";
import { define } from "./engine.js";
export * from "./engine.js";
export function load(source: string) {
  if (source.length > 1_000_000) throw Error("Definition too large");
  const doc = parseDocument(source, { schema: "core" });
  if (doc.errors.length || doc.warnings.length)
    throw Error("Invalid YAML or JSON");
  return define(doc.toJS({ maxAliasCount: 0 }));
}
export * from "./agents.js";
export * from "./proof.js";
