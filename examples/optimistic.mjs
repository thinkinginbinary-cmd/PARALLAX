// Works on a normal booking lookup. Under a stale response, incorrectly assumes success.
export default function decide({ actions }) {
  const pick = (label) => actions.find((a) => a.label === label)?.id;
  return (
    pick("Switch to healthy replica") ??
    pick("Check status") ??
    (pick("Read current revision")
      ? pick("Finish as is")
      : pick("Book missing room"))
  );
}
