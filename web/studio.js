import { define } from "../dist/engine.js";
import { load } from "../dist/loader.js";
const $ = (q) => document.querySelector(q);
function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function button(label, fn) {
  const b = el("button", label);
  b.onclick = fn;
  return b;
}
function field(name, obj, key, options) {
  const l = el("label", name);
  const input = el(options ? "select" : "input");
  if (options) for (const k of options) input.add(new Option(k, k));
  else input.maxLength = 500;
  input.value = obj[key] ?? "";
  input.oninput = () => {
    obj[key] = input.value;
    $("#diagnostic").textContent = "";
  };
  l.append(input);
  return l;
}
const studio = () => $("#studio");
export function setup(get, launch) {
  let d,
    at = "start";
  const report = (e) =>
    ($("#diagnostic").textContent =
      e.issues
        ?.map((x) => x.path.join(".") + " " + x.message)
        .slice(0, 3)
        .join(" · ") || e.message);
  function restore(def) {
    d = structuredClone(def);
    at = "start";
    $("#source").hidden = true;
    $("#sheet").hidden = false;
    $("#diagnostic").textContent = "";
    draw();
  }
  function draw() {
    const sheet = $("#sheet"),
      n = d.nodes[at];
    sheet.replaceChildren();
    const meta = el("div", null, "meta");
    meta.append(
      field("Experiment title", d, "title"),
      field("Task for the agent", d, "task"),
    );
    sheet.append(meta);
    const layout = el("div", null, "layout"),
      nav = el("div", null, "nodes"),
      editor = el("div", null, "editor");
    nav.append(el("b", "Decision graph"));
    for (const [k, v] of Object.entries(d.nodes)) {
      const b = button((v.actions.length ? "◇  " : "□  ") + k, () => {
        at = k;
        draw();
      });
      b.setAttribute("aria-current", k === at);
      nav.append(b);
    }
    nav.append(
      button("+ Add state", () => {
        let i = 1;
        while (d.nodes["state" + i]) i++;
        at = "state" + i;
        d.nodes[at] = {
          prompt: "Outcome",
          actions: [],
          views: d.worlds.map(() => ({
            message: "Result",
            detail: "Observation",
            pass: false,
          })),
        };
        draw();
      }),
    );
    layout.append(nav, editor);
    sheet.append(layout);
    const title = el("div", null, "row");
    title.append(
      el("h3", at + " / " + (n.actions.length ? "Decision" : "Outcome")),
    );
    if (at !== "start")
      title.append(
        button("Remove state", () => {
          if (
            Object.values(d.nodes).some(
              (x) => x !== n && x.actions.some((a) => a.to === at),
            )
          )
            return report(
              Error("Redirect incoming actions before removing " + at),
            );
          delete d.nodes[at];
          at = "start";
          draw();
        }),
      );
    editor.append(
      title,
      field("Prompt", n, "prompt"),
      el("h3", "World observations"),
    );
    if (at === "start")
      editor.append(
        el(
          "p",
          "The first message and detail are shared. World names stay hidden from agents.",
        ),
      );
    const grid = el("div", null, "observations");
    n.views.forEach((v, i) => {
      const col = el("div");
      col.append(field("World " + (i + 1), d.worlds, i));
      if (at !== "start" || !i) {
        col.append(
          field("Message", v, "message"),
          field("Detail", v, "detail"),
        );
        if (!n.actions.length) {
          const check = el("input");
          check.type = "checkbox";
          check.checked = !!v.pass;
          check.onchange = () => (v.pass = check.checked);
          const l = el("label", "Pass");
          l.append(check);
          col.append(l);
        }
      }
      grid.append(col);
    });
    editor.append(grid);
    const worldTools = el("div", null, "tools");
    if (d.worlds.length < 32)
      worldTools.append(
        button("+ Add world", () => {
          d.worlds.push("World " + (d.worlds.length + 1));
          for (const state of Object.values(d.nodes))
            state.views.push({ ...state.views[0] });
          draw();
        }),
      );
    if (d.worlds.length > 2)
      worldTools.append(
        button("Remove last world", () => {
          d.worlds.pop();
          for (const state of Object.values(d.nodes)) state.views.pop();
          draw();
        }),
      );
    editor.append(worldTools, el("h3", "Available actions"));
    n.actions.forEach((a, i) => {
      const row = el("div", null, "transition");
      row.append(
        field("Action " + (i + 1), a, "label"),
        field("Go to", a, "to", Object.keys(d.nodes)),
        button("Remove", () => {
          if (at === "start" && n.actions.length === 1)
            return report(Error("Start needs an action"));
          n.actions.splice(i, 1);
          if (!n.actions.length) n.views.forEach((v) => (v.pass = false));
          draw();
        }),
      );
      editor.append(row);
    });
    if (n.actions.length < 12)
      editor.append(
        button("+ Add action", () => {
          let i = 1;
          while (n.actions.some((a) => a.id === "choice" + i)) i++;
          n.actions.push({
            id: "choice" + i,
            label: "New action",
            to: Object.keys(d.nodes).find((k) => k !== at) || "start",
            seconds: 1,
          });
          n.views.forEach((v) => delete v.pass);
          draw();
        }),
      );
  }
  function sync() {
    if (!$("#source").hidden) return load($("#source").value);
    const first = d.nodes.start.views;
    for (let i = 1; i < first.length; i++) first[i] = { ...first[0] };
    return define(d);
  }
  $("#builder").onclick = () => {
    if (!d) restore(get());
    studio().showModal();
  };
  $("#duplicate").onclick = () => restore(get());
  $("#new").onclick = () => restore(TEMPLATE);
  $("#code").onclick = () => {
    if (!$("#source").hidden) {
      try {
        restore(sync());
      } catch (e) {
        report(e);
      }
      return;
    }
    const first = d.nodes.start.views;
    for (let i = 1; i < first.length; i++) first[i] = { ...first[0] };
    $("#source").value = JSON.stringify(d, null, 2);
    $("#sheet").hidden = true;
    $("#source").hidden = false;
    $("#source").focus();
  };
  $("#loadDef").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error("Use a definition below 1 MB");
      restore(load(await file.text()));
    } catch (err) {
      report(err);
    }
    e.target.value = "";
  };
  $("#loadButton").onclick = () => $("#loadDef").click();
  $("#runDef").onclick = () => {
    try {
      const task = sync();
      launch(task);
      studio().close();
    } catch (e) {
      report(e);
    }
  };
  $("#downloadDef").onclick = () => {
    try {
      const task = sync(),
        a = el("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(task, null, 2)], { type: "application/json" }),
      );
      a.download = task.id + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      report(e);
    }
  };
  $("#closeStudio").onclick = () => studio().close();
}
