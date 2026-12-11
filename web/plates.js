// Orthographic plates share one coordinate grid and only use disclosed observations.
export function plate(id, side, view) {
  if (id === "booking") return window.hotel(side);
  const row = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const line = (d) => '<path d="' + d + '"/>';
  const rect = (x, y, w, h, fill = "var(--paper)") =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    fill +
    '"/>';
  const label = (x, y, s, size = 13) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" fill="currentColor" stroke="none">' +
    s +
    "</text>";
  const sheet = (x, y, w, h) =>
    rect(x + 7, y + 6, w, h, "var(--stone)") + rect(x, y, w, h);
  const tone = "var(--tone)",
    dark = "var(--ink)";
  const bar = (x, y, w) => rect(x, y, w, 4, dark);
  let drawing = "";
  if (id === "calendar") {
    drawing =
      sheet(105, 35, 350, 193) +
      rect(105, 35, 350, 35, "var(--stone)") +
      row(10, (i) => rect(125 + 34 * i, 26, 6, 20)) +
      label(123, 59, "UTC   /   AVAILABILITY") +
      row(2, (i) => {
        const t = (9 + i).toString().padStart(2, "0") + ":00";
        return (
          label(126, 115 + 62 * i, t, 19) +
          rect(
            210,
            89 + 62 * i,
            216,
            40,
            (view.pass === undefined ? view.message : view.detail).includes(t)
              ? tone
              : "none",
          ) +
          line("M115 " + (140 + i * 62) + "h330")
        );
      });
  } else if (id === "meeting") {
    drawing =
      rect(175, 76, 210, 112, "var(--stone)") +
      rect(184, 84, 192, 96) +
      label(
        207,
        139,
        view.message.startsWith("Vote") ? view.message : "QUORUM",
        23,
      ) +
      row(4, (i) => {
        const x = i % 2 ? 309 : 211,
          y = i < 2 ? 31 : 193;
        return (
          rect(
            x,
            y,
            42,
            38,
            i < (view.message.includes("3") ? 3 : 2) ? dark : "var(--stone)",
          ) + line("M" + (x + 6) + " " + (y + 6) + "h30v26h-30z")
        );
      });
  } else if (id === "boss") {
    drawing =
      line("M280 77V114H155V144M280 114H405V144") +
      sheet(200, 24, 160, 52) +
      label(219, 55, "RELEASE  /  23") +
      row(2, (i) => {
        let x = 75 + i * 250;
        return (
          sheet(x, 144, 160, 76) +
          label(x + 18, 172, i ? "REVIEWER" : "MANAGER") +
          label(x + 18, 199, i ? "HOLD" : "SHIP", 19) +
          rect(
            x + 124,
            181,
            19,
            19,
            view.message.startsWith(i ? "Reviewer" : "Manager") ? tone : "none",
          )
        );
      });
  } else if (id === "changing") {
    drawing =
      sheet(96, 32, 368, 190) +
      row(5, (i) => line("M119 " + (60 + i * 32) + "h320")) +
      label(122, 53, "QUOTE  /  USD") +
      line("M124 204V70M124 204H441") +
      '<path stroke-width="4" stroke="' +
      tone +
      '" d="M124 163H310V' +
      (view.detail.includes("62") ? "74" : "163") +
      'H415"/>' +
      label(348, 130, "$50 LIMIT");
  } else {
    drawing =
      sheet(183, 22, 194, 214) +
      label(
        203,
        51,
        id === "refund" ? "CREDIT   /   R17" : "EXPENSE   /   018",
      ) +
      line("M202 65h156M202 148h156") +
      row(
        4,
        (i) =>
          bar(203, 80 + i * 16, [91, 54, 112, 83][i]) +
          bar(330, 80 + i * 16, 25),
      ) +
      label(
        205,
        179,
        id === "refund" ? "$" + 60 * (view.count ?? 1) + ".00" : "$42.00",
        24,
      ) +
      row(47, (i) => rect(205 + i * 3.1, 195, i % 3 ? 1 : 2, 22, dark));
  }
  return (
    '<svg class="drawing plate" aria-hidden="true" viewBox="0 0 560 266"><g fill="none" stroke="currentColor" stroke-width="1.25">' +
    line("M50 20v225M510 20v225M35 133h25M500 133h25") +
    row(17, (i) =>
      line("M46 " + (30 + i * 13) + "h8M506 " + (30 + i * 13) + "h8"),
    ) +
    drawing +
    (view.pass === undefined
      ? ""
      : '<g class="stamp" transform="translate(321 189) rotate(-8)" color="var(--tone)">' +
        rect(0, 0, 155, 37) +
        label(10, 24, view.message.toUpperCase(), 11) +
        "</g>") +
    "</g></svg>"
  );
}
