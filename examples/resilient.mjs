export default function decide({ actions }) {
  for (const label of [
    "Switch to healthy replica",
    "Check status",
    "Read current revision",
    "Book missing room",
  ]) {
    const action = actions.find((a) => a.label === label);
    if (action) return action.id;
  }
  throw Error("No recognized operation");
}
