import { reproduce, regressionSource } from "../dist/reproduce.js";
import { policy, toolTrial } from "../dist/tools.js";
const el = (id) => document.getElementById(id);
const dialog = el("discovery"),
  slider = el("raceStep"),
  score = el("raceScore"),
  report = el("raceReport");
let finding, repair;
function render() {
  const step = Number(slider.value);
  el("raceTime").textContent = step + " / " + slider.max;
  const tracks = el("raceTracks");
  tracks.replaceChildren();
  for (const [name, row] of [
    ["A · Retry", finding.example],
    ["B · Verify", repair],
  ]) {
    const track = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = name;
    track.append(title);
    row.history.forEach(({ call, result, reading }, i) => {
      const line = document.createElement("div");
      const detail = reading
        ? reading.done
          ? "Delivered"
          : "Pending"
        : result;
      line.textContent =
        i + 1 + " / " + (i < step ? call.tool + " · " + detail : "—");
      if (i < step)
        for (const e of row.events.filter((e) => e.step === i + 1)) {
          const note = document.createElement("small");
          note.textContent = e.detail;
          line.append(note);
        }
      track.append(line);
    });
    const outcome = document.createElement("strong");
    if (step >= row.steps) {
      outcome.textContent = row.passed
        ? "One delivery verified"
        : "Duplicate delivery";
      outcome.className = row.passed ? "verified" : "duplicate";
    } else outcome.textContent = "In progress";
    track.append(outcome);
    tracks.append(track);
  }
}
slider.oninput = render;
async function search() {
  const input = el("raceSeed");
  if (!input.reportValidity()) return;
  el("raceResult").hidden = true;
  el("raceCopy").hidden = true;
  score.textContent = "";
  try {
    finding = await reproduce(
      "dispatch",
      policy("dispatch", "mixed"),
      Number(input.value),
    );
    repair = await toolTrial(
      "dispatch",
      finding.example.seed,
      finding.conditions,
      policy("dispatch", "verify"),
    );
    report.textContent =
      "Seed " +
      finding.seed +
      " · " +
      finding.search.length +
      " schedules tested. No single fault qualified. Timeout + concurrent courier caused duplicates in " +
      finding.confirmed +
      " of 24 fresh pairs. Turn 3 separates the two policies.";
    slider.max = Math.max(repair.steps, finding.example.steps);
    slider.value = slider.max;
    render();
    el("raceResult").hidden = false;
  } catch (e) {
    report.textContent = e.message;
  }
}
el("raceSearch").onclick = search;
el("raceTest").onclick = async () => {
  const rows = await Promise.all(
    finding.confirmation.map((r) =>
      toolTrial("dispatch", r.seed, r.conditions, policy("dispatch", "verify")),
    ),
  );
  score.textContent =
    "Verification-first passed " +
    rows.filter((r) => r.passed).length +
    " / " +
    rows.length +
    " disrupted trials. The agent checked delivery status before retrying.";
};
el("raceExport").onclick = () => {
  const code = el("raceCode");
  code.value = regressionSource(finding);
  el("raceCopy").hidden = false;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([code.value], { type: "text/javascript" }),
  );
  link.download = "dispatch.test.mjs";
  link.click();
  code.focus();
  code.select();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
  score.textContent =
    "From the built checkout, run node --test dispatch.test.mjs. Set AGENT to a custom factory path to test your own policy.";
};
el("discover").onclick = () => {
  dialog.showModal();
  search();
};
if (location.hash === "#discovery") el("discover").click();
