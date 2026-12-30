// Optional CPU inference. Install @huggingface/transformers@3.8.1 separately.
import { pipeline, env } from "@huggingface/transformers";
if (process.env.GHOSTSTAR_MODELS) {
  env.localModelPath = process.env.GHOSTSTAR_MODELS;
  env.allowRemoteModels = false;
}
const encode = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
  dtype: "q8",
  device: "cpu",
});
export default async function rank(view) {
  const query = [
    view.task,
    view.prompt,
    ...view.worlds.map((w) => w.message + " " + w.detail),
  ].join(" ");
  const [goal, ...choices] = (
    await encode([query, ...view.actions.map((a) => a.label)], {
      pooling: "mean",
      normalize: true,
    })
  ).tolist();
  const scores = choices.map((vector) =>
    vector.reduce((sum, n, i) => sum + n * goal[i], 0),
  );
  return view.actions[scores.indexOf(Math.max(...scores))].id;
}
