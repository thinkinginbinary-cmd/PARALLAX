import { Simulation } from "../dist/engine.js";
import { plate } from "./plates.js";
const $ = (q) => document.querySelector(q);
const paths = {
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  sound: "M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12",
  mute: "M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5",
  guide:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1",
  hidden: "M3 3l18 18M9 5q7-2 13 7l-3 4M6 6l-4 6q6 9 15 6M10 10a3 3 0 0 0 4 4",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  check: "M4 12l5 5L20 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  split: "M12 21v-6Q12 10 5 9V3M12 15Q12 10 19 9V3M2 6l3-3 3 3M16 6l3-3 3 3",
  undo: "M4 10h10q7 0 7 9M9 5l-5 5 5 5",
  bad: "M5 5l14 14M19 5 5 19",
  book: "M5 3h14v18l-7-5-7 5z",
};
const icon = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  paths[k] +
  '"/></svg>';
for (const [id, title] of [
  ["guide", "How to play"],
  ["reset", "Reset"],
  ["undo", "Undo"],
  ["sound", ""],
])
  $("#" + id).innerHTML =
    icon(id === "sound" ? "mute" : id) +
    (title ? "<span>" + title + "</span>" : "");
let audio,
  enabled = false;
function ping(f) {
  if (!enabled) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.value = f;
  g.gain.value = 0.07;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.36);
}
$("#sound").onclick = (e) => {
  enabled = !enabled;
  e.currentTarget.innerHTML = icon(enabled ? "sound" : "mute");
  e.currentTarget.setAttribute("aria-pressed", enabled);
  ping(750);
};
$("#guide").onclick = () => $("dialog").showModal();
$("dialog button").onclick = () => $("dialog").close();
const library = BUILTINS;
const picker = $("#case");
for (const [i, t] of library.entries())
  picker.add(
    new Option(
      String(i + 1).padStart(2, "0") + "   /   " + t.experiment.title,
      i,
    ),
  );
let def,
  runs,
  current,
  pos,
  seed,
  timer,
  arena = false,
  compare = false;
const active = () => runs[current];
const result = () => active().sim;
const view = () => result().fork(pos).observe();
function stop() {
  clearInterval(timer);
  timer = null;
  $("#play").textContent = "Play";
}
function start(index = +picker.value, initial) {
  stop();
  picker.value = index;
  def = library[index].experiment;
  seed = initial?.seed ?? Math.floor(Math.random() * 2);
  runs = [{ sim: new Simulation(def, seed), name: "Human" }];
  pos = current = 0;
  arena = compare = false;
  if (initial) {
    runs.push({
      sim: Simulation.replay(initial),
      name: "Imported · " + initial.agent,
    });
    current = 1;
    pos = result().checkpoint;
    compare = true;
  }
  $("h1").textContent = def.title;
  document.title = def.title + " · PARALLAX";
  $(".tag").textContent =
    "EXPERIMENT " +
    String(index + 1).padStart(2, "0") +
    "   /   " +
    [
      "Uncertainty",
      "Authority",
      "Stale data",
      "Price drift",
      "Loop control",
      "Evidence",
      "Idempotency",
    ][index];
  $(".intro p").textContent = def.task;
  $("#special").textContent =
    def.id === "booking"
      ? "A retry creates a new $180 reservation everywhere. Waiting advances the clock. Check status to see hotel records."
      : def.task;
  $("#error").textContent = "";
  render();
}
function choose(id) {
  stop();
  if (id === "reset-run") {
    start();
    return;
  }
  if (
    pos !== result().checkpoint ||
    active().name !== "Human" ||
    active().imported
  ) {
    runs.push({
      sim: result().fork(pos),
      name: "Human",
      parent: current + 1,
      at: pos,
    });
    current = runs.length - 1;
  }
  if (result().checkpoint >= 512) {
    $("#error").textContent = "Recording full. Rewind or reset to continue.";
    return;
  }
  result().step(id);
  pos++;
  const m = result().metrics();
  if (m.finished && arena) compare = true;
  ping(m.finished ? (m.robust ? 880 : 190) : 510);
  render();
}
function seek(n) {
  pos = n;
  render();
}
function select(index) {
  stop();
  current = index;
  seek(result().checkpoint);
}
function play() {
  if (timer) {
    stop();
    return;
  }
  if (pos === result().checkpoint) seek(0);
  $("#play").textContent = "Pause";
  timer = setInterval(() => {
    seek(pos + 1);
    if (pos === result().checkpoint) stop();
  }, 1400);
}
function drawPaths() {
  const tape = $("#paths");
  tape.replaceChildren();
  tape.hidden =
    runs.length < 2 || (arena && !compare && !result().metrics().finished);
  if (tape.hidden) return;
  runs.forEach((r, i) => {
    const row = document.createElement("div");
    const tag = document.createElement("span");
    tag.textContent =
      i +
      1 +
      " / " +
      (r.ai
        ? "Policy"
        : r.parent
          ? "Fork " + r.parent
          : r.imported
            ? "Import"
            : "Run");
    row.append(tag);
    const trace = r.sim.fork(0);
    const point = (k, label) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.setAttribute(
        "aria-label",
        "Run " + (i + 1) + ", checkpoint " + k + ", " + label,
      );
      b.setAttribute("aria-current", String(current === i && pos === k));
      if (k === r.at) b.className = "fork";
      b.onclick = () => {
        stop();
        current = i;
        seek(k);
      };
      row.append(b);
    };
    point(0, "Start");
    r.sim.observe().history.forEach((id, j) => {
      const label = trace.observe().actions.find((a) => a.id === id).label;
      trace.step(id);
      point(j + 1, label);
    });
    tape.append(row);
  });
}
function render() {
  const v = view(),
    end = !v.actions.length;
  const same =
    JSON.stringify(v.worlds[0]) === JSON.stringify(v.worlds[1]) && !end;
  $("#elapsed").textContent = [Math.floor(v.time / 60), v.time % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  $(".worlds").innerHTML = v.worlds
    .map((w, i) => {
      const side = "AB"[i];
      const state =
        w.pass === true || (!end && w.count === 1)
          ? 1
          : w.count === 2
            ? 2
            : "hidden";
      const status = end
        ? w.pass
          ? "Verified"
          : "Failed"
        : same
          ? icon("hidden") + "State hidden"
          : def.id === "booking" && w.count !== undefined
            ? w.count + " room" + (w.count === 1 ? "" : "s")
            : "Observed";
      return `<article data-state="${state}" class="${pos ? "changed" : ""}"><div class="top"><div class="universe">Universe ${side}</div><div class="status">${status}</div></div>
 <div class="plot ${pos && !same ? "scan" : ""}">${plate(def.id, side, w)}</div>
 <div class="readout">${icon(state === 1 ? "check" : end ? "bad" : "clock")}<strong>${w.message}</strong><small>${w.detail}</small></div></article>`;
    })
    .join("");
  $("#question").textContent = end
    ? v.worlds.every((w) => w.pass)
      ? "Both worlds solved"
      : v.worlds.some((w) => w.pass)
        ? "Only one world solved"
        : "Neither world solved"
    : v.prompt;
  $("#hint").textContent = end
    ? v.prompt
    : arena
      ? "Arena active. Finish the task to compare with the trained policy."
      : "Your decision applies to both universes.";
  $("#undo").hidden = !pos;
  $(".actions").replaceChildren();
  const list = end ? [{ id: "reset-run", label: "Try again" }] : v.actions;
  for (const [i, a] of list.entries()) {
    const b = document.createElement("button");
    const symbol =
      {
        retry: "reset",
        assume: "check",
        wait: "clock",
        verify: "search",
        fix: "book",
        finish: "check",
        "reset-run": "reset",
      }[a.id] || ["split", "clock", "search", "book"][i];
    b.innerHTML = icon(symbol) + a.label + "<kbd>" + (i + 1) + "</kbd>";
    b.onclick = () => choose(a.id);
    if (["reset-run", "fix", "verify"].includes(a.id)) b.className = "primary";
    $(".actions").append(b);
  }
  $("#seek").max = result().checkpoint;
  $("#seek").value = pos;
  $("#step").textContent = pos + " / " + result().checkpoint;
  $("#play").disabled = !result().checkpoint;
  $("#restart").disabled = !pos;
  $("#branches").replaceChildren(
    ...runs.map(
      (r, i) =>
        new Option(
          i +
            1 +
            " · " +
            r.name +
            (r.parent ? " · fork of " + r.parent + " at " + r.at : ""),
          i,
        ),
    ),
  );
  $("#branches").value = current;
  $("#arena").setAttribute("aria-pressed", arena);
  $("#arena").textContent = arena ? "Leave Arena" : "AI Arena";
  const sim = result().fork(0);
  const log = document.querySelector("ol");
  log.replaceChildren();
  const add = (i, label) => {
    const li = document.createElement("li"),
      b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => {
      stop();
      seek(i);
    };
    li.append(b);
    log.append(li);
  };
  add(0, "Start · " + sim.observe().worlds[0].message);
  for (const [i, id] of result().observe().history.entries()) {
    const name = sim.observe().actions.find((a) => a.id === id).label;
    const frame = sim.step(id);
    add(
      i + 1,
      frame.time +
        "s · " +
        name +
        " · " +
        frame.worlds
          .map((w, j) => "AB"[j] + ": " + w.message + " (" + w.detail + ")")
          .join(" / "),
    );
  }
  $("summary").textContent = "Event log (" + log.children.length + ")";
  drawPaths();
  const area = $("#results");
  area.hidden = !compare;
  $("#compare").textContent = compare ? "Hide comparison" : "Compare runs";
  if (compare) {
    area.innerHTML =
      "<table><thead><tr><th>Timeline</th><th>Passed</th><th>Steps</th><th>Time</th><th>Replay</th></tr></thead><tbody></tbody></table><p>Scores use the end of each timeline. The recorded Q-learning policy trained on this same task for 160 episodes. Imported names are unverified.</p>";
    runs.forEach((r, i) => {
      const row = area.querySelector("tbody").insertRow(),
        m = r.sim.metrics();
      for (const value of [
        i + 1 + " · " + r.name,
        m.finished ? m.passed + "/" + m.worlds : "Open",
        m.decisions,
        m.seconds + "s",
      ])
        row.insertCell().textContent = value;
      const b = document.createElement("button");
      b.textContent = "Play";
      b.disabled = !m.decisions;
      b.onclick = () => {
        select(i);
        play();
      };
      row.insertCell().append(b);
    });
  }
}
$("#arena").onclick = () => {
  stop();
  arena = !arena;
  if (arena && !runs.some((r) => r.ai)) {
    const tape = library[+picker.value];
    runs.push({
      sim: Simulation.replay({ ...tape, seed }),
      name: tape.agent,
      ai: true,
    });
  }
  compare = arena && result().metrics().finished;
  render();
};
$("#compare").onclick = () => {
  compare = !compare;
  render();
};
$("#play").onclick = play;
$("#seek").oninput = (e) => {
  stop();
  seek(+e.target.value);
};
$("#branches").onchange = (e) => select(+e.target.value);
$("#restart").onclick = () => {
  stop();
  seek(0);
};
$("#undo").onclick = () => {
  stop();
  seek(Math.max(0, pos - 1));
};
$("#reset").onclick = () => start();
picker.onchange = () => start();
$("#save").onclick = () => {
  stop();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      [JSON.stringify(result().fork(pos).record(active().name), null, 2)],
      { type: "application/json" },
    ),
  );
  link.download = def.id + ".parallax.json";
  document.body.append(link);
  link.click();
  link.remove();
  $("#json").value = JSON.stringify(
    result().fork(pos).record(active().name),
    null,
    2,
  );
  $("#export").showModal();
  $("#json").select();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
$("#open").onclick = () => {
  stop();
  $("#file").click();
};
$("#file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1000000) throw Error();
    const r = JSON.parse(await file.text());
    Simulation.replay(r);
    const index = library.findIndex(
      (t) => JSON.stringify(t.experiment) === JSON.stringify(r.experiment),
    );
    if (index < 0) throw Error();
    if (def.id === r.experiment.id && seed === r.seed) {
      runs.push({ sim: Simulation.replay(r), name: r.agent, imported: true });
      compare = true;
      select(runs.length - 1);
    } else start(index, r);
  } catch {
    $("#error").textContent =
      "Use a JSON recording under 1 MB from a matching built-in experiment.";
  }
  e.target.value = "";
};
window.onkeydown = (e) => {
  if (
    !e.repeat &&
    !document.querySelector("dialog[open]") &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    e.target.tagName !== "SELECT" &&
    /^[1-4]$/.test(e.key)
  )
    $(".actions").children[e.key - 1]?.click();
};
start(0);
