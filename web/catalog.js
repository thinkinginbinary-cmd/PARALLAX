// Keep catalog metadata outside the agent observation and the signed graph.
export function setupCatalog(entries, choose) {
  const $ = (id) => document.getElementById(id);
  const dialog = $("catalog");
  const filters = ["difficulty", "category", "capability", "split"];
  for (const k of filters)
    for (const value of Array.from(new Set(entries.map((e) => e[k]))).sort()) {
      $(k).add(new Option(value === "heldout" ? "Held out" : value, value));
    }
  const search = $("find");
  function draw() {
    const body = $("matches");
    body.replaceChildren();
    const q = search.value.trim().toLowerCase();
    for (const [index, e] of entries.entries()) {
      const { title, task } = e.experiment;
      if (filters.some((k) => $(k).value && $(k).value !== e[k])) continue;
      if (
        ![title, task, e.id, e.category, e.capability]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        continue;
      const row = document.createElement("button");
      row.className = "catalog-row";
      const text = (tag, value) => {
        const el = document.createElement(tag);
        el.textContent = value;
        row.append(el);
      };
      text("span", String(index + 1).padStart(3, "0"));
      text("strong", title);
      text("span", e.difficulty);
      text("span", e.category + " · " + e.capability);
      text("span", e.split === "heldout" ? "Held out" : e.split);
      row.onclick = () => {
        dialog.close();
        choose(index);
      };
      body.append(row);
    }
    const n = body.children.length;
    $("found").textContent = n
      ? n + " of " + entries.length
      : "No matches. Adjust or clear filters.";
    body.scrollTop = 0;
  }
  $("filter").oninput = draw;
  $("clear").onclick = () => {
    for (const k of filters) $(k).value = "";
    search.value = "";
    draw();
  };
  $("browse").onclick = () => {
    draw();
    dialog.showModal();
    search.focus();
  };
  $("exitCatalog").onclick = () => dialog.close();
}
