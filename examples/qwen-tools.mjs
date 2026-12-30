// Optional CPU-only example. Set GHOSTSTAR_MODELS to a local model directory.
import { pipeline, env } from "@huggingface/transformers";
env.allowRemoteModels = false;
const gen = await pipeline("text-generation", process.env.GHOSTSTAR_MODELS, {
  dtype: "q4",
  device: "cpu",
  session_options: { intraOpNumThreads: 2 },
});
export default () =>
  async ({ task, history }) => {
    const response = await gen(
      [
        {
          role: "user",
          content:
            task +
            "\nHistory: " +
            JSON.stringify(history) +
            "\nReturn only the next JSON object.",
        },
      ],
      { do_sample: false, max_new_tokens: 32, return_full_text: false },
    );
    const text = response[0].generated_text.at(-1).content;
    try {
      return JSON.parse(text.match(/\{[^{}]*\}/)?.[0]);
    } catch {
      return null;
    }
  };
