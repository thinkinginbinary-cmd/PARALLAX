// A new policy instance per episode. The simulator supplies only detached history.
export default function createAgent(seed) {
  return async function decide({ history }) {
    const last = history.at(-1);
    if (last?.result === "committed" || last?.reading?.done)
      return { tool: "finish" };
    if (!last?.reading) return { tool: "read" };
    return {
      tool: "write",
      value: last.reading.input,
      revision: last.reading.revision,
    };
  };
}
