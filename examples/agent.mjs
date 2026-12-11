// A deliberately narrow custom policy for the booking experiment.
export default function decide({ actions }) {
  return (
    actions.find((a) => a.id === "verify" || a.id === "fix")?.id ??
    actions[0].id
  );
}
