import { ed25519 } from "@noble/curves/ed25519";
import { Simulation, type Recording } from "./engine.js";
import { z } from "zod";
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const raw = (s: string) =>
  Uint8Array.from(s.match(/../g)!, (x) => parseInt(x, 16));
const signed = z.strictObject({
  format: z.literal("parallax-ed25519-v1"),
  key: z.string().regex(/^[0-9a-f]{64}$/),
  signature: z.string().regex(/^[0-9a-f]{128}$/),
  recording: z.unknown(),
});
function canonical(x: unknown): string {
  if (Array.isArray(x)) return "[" + x.map(canonical).join(",") + "]";
  if (x && typeof x === "object")
    return (
      "{" +
      Object.keys(x)
        .sort()
        .map(
          (k) =>
            JSON.stringify(k) +
            ":" +
            canonical((x as Record<string, unknown>)[k]),
        )
        .join(",") +
      "}"
    );
  return JSON.stringify(x);
}
const bytes = (r: unknown) =>
  new TextEncoder().encode("PARALLAX/recording/v1\n" + canonical(r));
export async function keys() {
  const pair = (await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  return {
    publicKey: hex(await crypto.subtle.exportKey("raw", pair.publicKey)),
    privateKey: hex(await crypto.subtle.exportKey("pkcs8", pair.privateKey)),
  };
}
export async function signRecording(recording: Recording, privateKey: string) {
  Simulation.replay(recording);
  const k = await crypto.subtle.importKey(
    "pkcs8",
    raw(privateKey),
    "Ed25519",
    true,
    ["sign"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", k);
  const pub = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x },
    "Ed25519",
    true,
    ["verify"],
  );
  const key = hex(await crypto.subtle.exportKey("raw", pub));
  const signature = hex(
    await crypto.subtle.sign("Ed25519", k, bytes(recording)),
  );
  return { format: "parallax-ed25519-v1", key, signature, recording };
}
export async function verifyRecording(input: unknown, trustedKey: string) {
  const e = signed.parse(input);
  if (e.key !== trustedKey) throw Error("Different signing key");
  // WebKitGTK may lack WebCrypto Ed25519. Use the same strict verification
  // rules everywhere. Never retry a rejected signature with a looser verifier.
  if (
    !ed25519.verify(raw(e.signature), bytes(e.recording), raw(e.key), {
      zip215: false,
    })
  )
    throw Error("Invalid recording signature");
  return Simulation.replay(e.recording);
}
