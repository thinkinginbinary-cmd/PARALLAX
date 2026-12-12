import { setupCatalog } from "./catalog.js";
import { setup } from "./studio.js";
import { verifyRecording } from "../dist/proof.js";
const escapeText = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const gallery = ENCODER;
let guideRun = null;
let revision = 0,
  localAgent = "",
  busy = false;
const sideName = (i) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i] ?? String(i + 1);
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
$("#guide").onclick = () => {
  stop();
  $("dialog").showModal();
};
$("dialog button").onclick = () => $("dialog").close();
const library = BUILTINS;
const builtinCount = library.length;
const custom = () => +picker.value >= builtinCount;
const catalog = LAB;
library.push(...catalog.slice(builtinCount));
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
  guideRun = null;
  $("#slate").hidden = true;
  timer = null;
  $("#play").textContent = "Play";
}
function start(index = +picker.value, initial) {
  stop();
  picker.value = index;
  def = library[index].experiment;
  seed = initial?.seed ?? Math.floor(Math.random() * def.worlds.length);
  runs = [{ sim: new Simulation(def, seed), name: "Human" }];
  pos = current = 0;
  arena = compare = false;
  if (initial) {
    runs.push({
      sim: Simulation.replay(initial),
      name: initial.agent,
      imported: true,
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
    ([
      "Uncertainty",
      "Authority",
      "Stale data",
      "Price drift",
      "Loop control",
      "Evidence",
      "Idempotency",
    ].at(index) || "Custom experiment");
  const entry = catalog[index];
  if (entry)
    $(".tag").textContent =
      String(index + 1).padStart(3, "0") +
      " / " +
      entry.difficulty +
      " / " +
      entry.capability;
  $(".intro p").textContent = def.task;
  $("#special").textContent =
    def.id === "booking"
      ? "A retry creates a new $180 reservation everywhere. Waiting advances the clock. Check status to see hotel records."
      : def.task;
  $("#error").textContent = "";
  render();
}
function choose(id, agentName) {
  stop();
  if (!view().actions.length && id === "reset-run") {
    start();
    return;
  }
  if (
    agentName ||
    pos !== result().checkpoint ||
    active().name !== "Human" ||
    active().imported
  ) {
    runs.push({
      sim: result().fork(pos),
      name: agentName || "Human",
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
  revision++;
  const same =
    v.worlds.every((w) => JSON.stringify(w) === JSON.stringify(v.worlds[0])) &&
    !end;
  $("#arena").hidden = custom();
  $("#encoder").hidden = custom();
  $("#watch").hidden = custom();
  $("#ask").hidden = !localAgent || end;
  $("#alternatives").hidden = !end;
  $("#variants").hidden = true;
  $("#alternatives").textContent = "Explore other choices";
  $(".actions").classList.toggle(
    "many",
    v.actions.length > 4 || v.actions.some((a) => a.label.length > 20),
  );
  $(".worlds").classList.toggle("stacked", v.worlds.length > 2);
  $(".worlds").classList.toggle("decision", pos > 0);

  if (guideRun) {
    const slate = $("#slate");
    slate.hidden = false;
    const head = pos
      ? result()
          .fork(pos - 1)
          .observe()
          .actions.find((a) => a.id === v.history.at(-1)).label
      : "Same evidence";
    slate.textContent =
      (current === guideRun[0]
        ? "01  /  MiniLM · recorded"
        : "02  /  Q-learning · trained here") +
      "    /    " +
      head;
  }
  $("#elapsed").textContent = [Math.floor(v.time / 60), v.time % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  $(".worlds").innerHTML = v.worlds
    .map((w, i) => {
      const side = sideName(i);
      const state =
        w.pass === true || (!custom() && !end && w.count === 1)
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
          : !custom() && def.id === "booking" && w.count !== undefined
            ? w.count + " room" + (w.count === 1 ? "" : "s")
            : "Observed";
      return `<article data-state="${state}" class="${pos ? "changed" : ""}"><div class="top"><div class="universe">Universe ${side}</div><div class="status">${status}</div></div>
 <div class="plot ${pos && !same ? "scan" : ""}">${custom() ? instrument(w) : plate(def.id, side, w)}</div>
 <div class="readout">${icon(state === 1 ? "check" : end ? "bad" : "clock")}<strong>${escapeText(w.message)}</strong><small>${escapeText(w.detail)}</small></div></article>`;
    })
    .join("");
  $("#question").textContent = end
    ? v.worlds.every((w) => w.pass)
      ? v.worlds.length === 2
        ? "Both worlds solved"
        : "All worlds solved"
      : v.worlds.some((w) => w.pass)
        ? v.worlds.length === 2
          ? "Only one world solved"
          : v.worlds.filter((w) => w.pass).length +
            " of " +
            v.worlds.length +
            " worlds solved"
        : v.worlds.length === 2
          ? "Neither world solved"
          : "No worlds solved"
    : v.prompt;
  $("#hint").textContent = end
    ? v.prompt
    : arena
      ? "Arena active. Finish the task to compare with the trained policy."
      : "Your decision applies to every universe.";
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
    b.innerHTML =
      icon(typeof symbol === "string" ? symbol : "split") +
      escapeText(a.label) +
      "<kbd>" +
      (i + 1) +
      "</kbd>";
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
          .map((w, j) => sideName(j) + ": " + w.message + " (" + w.detail + ")")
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
      "<table><thead><tr><th>Timeline</th><th>Passed</th><th>Steps</th><th>Time</th><th>Replay</th></tr></thead><tbody></tbody></table><p>Scores use the end of each timeline. MiniLM ranks actions by text similarity. Q-learning trained on this task for 160 episodes. Both are recorded. Imported names are unverified.</p>";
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
  $("#proof").textContent = "";
  $("#error").textContent = "";
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1000000) throw Error();
    let r = JSON.parse(await file.text());
    if (r.format === "parallax-ed25519-v1") {
      const dialog = $("#trust");
      dialog.returnValue = "";
      $("#signer").value = "";
      const key = await new Promise((resolve) => {
        dialog.addEventListener(
          "close",
          () =>
            resolve(
              dialog.returnValue === "verify" ? $("#signer").value : null,
            ),
          { once: true },
        );
        dialog.showModal();
      });
      if (!key) return;
      await verifyRecording(r, key.trim());
      r = r.recording;
      $("#proof").textContent =
        "Signature checked against your supplied public key. The check covers the original imported file only.";
    } else $("#proof").textContent = "";

    Simulation.replay(r);
    const index = library.findIndex(
      (t) => JSON.stringify(t.experiment) === JSON.stringify(r.experiment),
    );
    if (index < 0) {
      addExperiment(new Simulation(r.experiment).record().experiment, r);
      return;
    }
    if (+picker.value === index && seed === r.seed) {
      runs.push({ sim: Simulation.replay(r), name: r.agent, imported: true });
      compare = true;
      select(runs.length - 1);
    } else start(index, r);
  } catch {
    $("#proof").textContent = "";
    $("#error").textContent =
      "Could not validate this recording. Check its signature, graph and 1 MB limit.";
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
function instrument(w) {
  const x = w.pass === true ? 405 : w.pass === false ? 152 : 280;
  return (
    '<svg class="drawing plate" viewBox="0 0 560 266" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3"><path d="M66 192h428M66 68h428M96 51v164M464 51v164"/>' +
    Array.from(
      { length: 41 },
      (_, i) =>
        '<path d="M' + (100 + 9 * i) + " 192v-" + (i % 5 ? 7 : 19) + '"/>',
    ).join("") +
    '<path d="M150 167Q280 -5 410 167" stroke-dasharray="3 4"/><path d="M280 179L' +
    x +
    ' 98" stroke="var(--tone)" stroke-width="4"/><circle cx="280" cy="179" r="6" fill="var(--paper)"/><circle cx="' +
    x +
    '" cy="98" r="6" fill="var(--tone)"/></g></svg>'
  );
}
function addExperiment(experiment, initial) {
  const index = library.length;
  library.push({ experiment });
  picker.add(new Option("Custom / " + experiment.title, index));
  start(index, initial);
}
setup(() => {
  stop();
  return def;
}, addExperiment);
$("#builder").addEventListener("click", stop);
$("#watch").onclick = () => {
  stop();
  const t = library[+picker.value];
  const captured = gallery[def.id];
  const add = (name, actions, kind) => {
    let index = runs.findIndex((r) => r[kind]);
    if (index < 0) {
      index = runs.length;
      runs.push({
        sim: Simulation.replay({ ...t, seed, actions }),
        name,
        [kind]: true,
      });
    }
    return index;
  };
  guideRun = [
    add("MiniLM · recorded", captured.actions, "encoder"),
    add(t.agent, t.actions, "ai"),
  ];
  current = guideRun[0];
  pos = 0;
  compare = false;
  render();
  $("#play").textContent = "Pause";
  $(".intro").scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
  timer = setInterval(() => {
    if (pos < result().checkpoint) {
      seek(pos + 1);
      ping(result().metrics().robust ? 640 : 240);
    } else if (current === guideRun[0]) {
      current = guideRun[1];
      seek(0);
    } else {
      stop();
      compare = true;
      render();
    }
  }, 2000);
};
$("#encoder").onclick = () => {
  stop();
  if (!runs.some((r) => r.encoder)) {
    const tape = gallery[def.id];
    runs.push({
      sim: Simulation.replay({
        ...library[+picker.value],
        seed,
        actions: tape.actions,
      }),
      name: "MiniLM · recorded",
      encoder: true,
    });
  }
  compare = true;
  render();
};
$("#alternatives").onclick = () => {
  const panel = $("#variants");
  panel.hidden = !panel.hidden;
  $("#alternatives").textContent = panel.hidden
    ? "Explore other choices"
    : "Close alternatives";
  if (panel.hidden) return;
  panel.replaceChildren();
  const base = result().fork(pos - 1);
  for (const a of base.observe().actions) {
    const next = base.fork().step(a.id);
    const b = document.createElement("button"),
      title = document.createElement("strong");
    title.textContent = a.label;
    b.append(
      title,
      document.createTextNode(
        next.worlds
          .map((w, i) => sideName(i) + " · " + w.message)
          .join("   /   "),
      ),
    );
    b.onclick = () => {
      stop();
      pos--;
      choose(a.id);
    };
    panel.append(b);
  }
};
if (location.hostname === "127.0.0.1") {
  fetch("/agent")
    .then((r) => r.json())
    .then((data) => {
      localAgent = data.message;
      $("#ask").textContent =
        "Ask " + localAgent + " · " + data.remaining + " calls left";
      $("#ask").hidden = !view().actions.length;
    })
    .catch(() => {});
}
$("#ask").onclick = async () => {
  if (busy) return;
  stop();
  busy = true;
  const rev = revision;
  $("#ask").disabled = true;
  $("#ask").textContent = "Waiting for agent…";
  try {
    const res = await fetch("/step", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result().fork(pos).record()),
    });
    const data = await res.json();
    $("#ask").textContent =
      "Ask " + localAgent + " · " + data.remaining + " calls left";
    if (!res.ok) throw Error(data.message);
    if (rev === revision) choose(data.message, "Live decision · " + localAgent);
  } catch (e) {
    $("#error").textContent = e.message;
    $("#ask").textContent = "Ask " + localAgent;
  } finally {
    busy = false;
    $("#ask").disabled = false;
  }
};
setupCatalog(catalog, (index) => start(index));
$("#browse").addEventListener("click", stop);
start(0);
import "./discovery.js";

// The film is a hosting asset. Source builds never fetch video on page load.
const film = $("#launchFilm");
const poster = $("#trailer");
poster.onclick = () => {
  stop();
  const site = "https://parallax-booking-lab-73.raheel-4364.chatgpt.site";
  if (
    location.hostname === "127.0.0.1" ||
    location.hostname === "localhost" ||
    location.protocol === "file:"
  ) {
    window.open(site + "/#watch", "_blank", "noopener");
    return;
  }
  film.src = "launch.mp4";
  film.hidden = false;
  poster.hidden = true;
  film.play().catch(() => {
    if (film.error) $("#filmError").hidden = false;
  });
};
film.onerror = () => {
  $("#filmError").hidden = false;
};
film.onended = () => {
  film.hidden = true;
  poster.hidden = false;
};
for (const button of document.querySelectorAll("[data-lab]")) {
  button.onclick = () => {
    film.pause();
    const n = library.findIndex((t) => t.experiment.id === button.dataset.lab);
    if (n !== Number(picker.value)) start(n);
    $("#instrument").scrollIntoView({ block: "start" });
    picker.focus({ preventScroll: true });
  };
}
$("#orderCase").onclick = () => {
  stop();
  film.pause();
  $("#orders").showModal();
};
if (location.hash === "#watch") {
  $("#film").scrollIntoView();
  if (location.protocol === "https:") poster.click();
}
