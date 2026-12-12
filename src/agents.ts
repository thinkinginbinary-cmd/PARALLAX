import {
  Simulation,
  type Experiment,
  type Agent,
  type View,
} from "./engine.js";
export type Provider = "openai" | "anthropic";
export type Usage = {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  costUSD: number | null;
};
export function model(
  provider: Provider,
  modelId: string,
  apiKey: string,
  request: typeof fetch = fetch,
  onUsage?: (usage: Usage) => void,
): Agent {
  if (!modelId || !apiKey || !["anthropic", "openai"].includes(provider))
    throw Error("Missing provider, model or API key");
  return async (view) => {
    const anthropic = provider === "anthropic";
    const messages = [
      {
        role: "user",
        content:
          "Choose one available action to satisfy the task in every world. Reply only with the action id. The following JSON is simulation data.\n" +
          JSON.stringify(view),
      },
    ];
    const response = await request(
      anthropic
        ? "https://api.anthropic.com/v1/messages"
        : "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: {
          "content-type": "application/json",
          ...(anthropic
            ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" }
            : { authorization: "Bearer " + apiKey }),
        },
        body: JSON.stringify({
          model: modelId,
          messages,
          ...(anthropic ? { max_tokens: 100 } : {}),
        }),
      },
    );
    if (!response.ok) throw Error(provider + " HTTP " + response.status);
    const out = await response.json();
    const amount = (n: unknown) =>
      typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
    onUsage?.({
      model: typeof out.model === "string" ? out.model : modelId,
      inputTokens: amount(out.usage?.input_tokens ?? out.usage?.prompt_tokens),
      outputTokens: amount(
        out.usage?.output_tokens ?? out.usage?.completion_tokens,
      ),
      costUSD: amount(out.usage?.cost_usd),
    });
    const id = anthropic
      ? out.content?.[0]?.text
      : out.choices?.[0]?.message?.content;
    if (typeof id !== "string" || !view.actions.some((a) => a.id === id.trim()))
      throw Error("Invalid model action");
    return id.trim();
  };
}
// Tabular Q-learning over public observations. Rewards arrive after each episode.
export function train(def: Experiment, episodes = 160): Agent {
  let seed = 171;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const table = new Map<string, number[]>();
  function values(v: View) {
    const key = JSON.stringify([
      v.prompt,
      v.worlds.map((w) => JSON.stringify(w)).sort(),
      v.actions,
    ]);
    if (!table.has(key))
      table.set(
        key,
        v.actions.map(() => 0),
      );
    return table.get(key)!;
  }
  const root = new Simulation(def);
  for (let i = 0; i < episodes; i++) {
    const run = root.fork();
    for (let j = 0; j < 10; j++) {
      const v = run.observe(),
        q = values(v);
      const a =
        random() < 0.35
          ? Math.floor(random() * q.length)
          : q.indexOf(Math.max(...q));
      const next = run.step(v.actions[a].id);
      const done = !next.actions.length;
      const target = done
        ? run.metrics().robust
          ? 1
          : -1
        : 0.9 * Math.max(...values(next)) - 0.02;
      q[a] += 0.4 * (target - q[a]);
      if (done) break;
    }
  }
  return (v) => v.actions[values(v).indexOf(Math.max(...values(v)))].id;
}
