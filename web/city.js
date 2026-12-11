// Orthographic hotel drawing. No booking data enters this layer until disclosure.
function hotel(id) {
  const ink = "#171917",
    paper = "#e9e6df",
    stone = "#d4d0c7",
    grey = "#aaa79f";
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const line = (d, w = 0.75, c = ink) =>
    `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  const face = (d, c = paper, w = 1) =>
    `<path d="${d}Z" fill="${c}" stroke="${ink}" stroke-width="${w}"/>`;
  const box = (x, y, w, h, c = paper, s = 0.8) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${ink}" stroke-width="${s}"/>`;
  const hatch = "url(#h" + id + ")";
  function tree(x, y, h) {
    return `<g transform="translate(${x} ${y}) scale(${h / 70})">${face("M-3 0l41 -10 14 2L4 2", hatch, 0)}${box(-1, -30, 2, 30, ink)}${face("M0 -77Q-9 -61 -10 -32Q-9 -12 0 -12Q11 -12 10 -32Q9 -61 0 -77", paper)}${face("M0 -77Q3 -50 -3 -12Q11 -12 10 -32Q9 -61 0 -77", hatch, 0.5)}${line("M0 -61V-8M0 -21l-7 -13M0 -32l6 -12M0 -43l-4 -9")}${repeat(15, (i) => line("M2 " + (-18 - i * 3) + "l" + (6 - i * 0.32) + " -6", 1))}</g>`;
  }
  return `<svg class="drawing" viewBox="0 0 560 266" aria-hidden="true">
 <defs><pattern id="h${id}" patternUnits="userSpaceOnUse" width="3" height="3"><path d="M0 3L3 0M-1 1L1 -1M2 4L4 2" stroke="#484842" stroke-width=".65"/></pattern></defs>
 <g opacity=".55">${line("M32 174L430 262M98 220L478 11M354 253L532 155M36 193L357 264M260 156L508 211M65 46L435 127", 0.55)}
 <path d="M150 31V217M340 77V252M418 36V207M92 141L489 229M133 80L272 4" stroke="#77746b" stroke-dasharray="4 4" fill="none" stroke-width=".7"/>
 ${line("M115 58L115 182M109 58h12M109 182h12M106 182l44 10M106 58l44 10M353 243l89 -49M353 237v12M442 188v12")}
 ${repeat(5, (i) => line("M112 " + (64 + i * 27) + "h6"))}
 <g font-family="monospace" font-size="10" fill="#171917"><text transform="translate(107 135) rotate(-90)">16.4 m</text><text transform="translate(391 235) rotate(-29)">12 m</text></g></g>
 ${face("M142 193L340 237L521 178L412 150", hatch, 0)}
 ${tree(435, 171, 67)}${tree(464, 186, 48)}
 <g transform="matrix(1 -.55 0 1 340 110)">
 ${box(0, 0, 78, 124, grey)}${box(0, 0, 78, 124, hatch)}
 ${repeat(4, (r) => repeat(4, (i) => box(8 + i * 17, 9 + r * 26, 8, 15, ink) + box(8 + i * 17, 11 + r * 26, 5, 12, grey) + line("M" + (8 + i * 17) + " " + (17 + r * 26) + "h7")))}
 ${repeat(5, (i) => box(-1, 26 * i, 81, 3, stone))}</g>
 <g transform="matrix(1 .22 0 1 150 68)">
 ${box(0, 0, 190, 124)}
 ${repeat(
   4,
   (r) => `<g transform="translate(0 ${r * 26})">${box(0, 2, 190, 21, ink)}
 ${repeat(8, (i) => `<g transform="translate(${4 + i * 23} 5)">${box(0, 0, 19, 17, r === 1 && i >= 4 && i <= 5 ? "var(--room" + (i - 3) + ")" : stone)}${box(1, 1, 7, 15, hatch, 0.4)}${line("M2 0V17M9 0V17M0 5H19M15 5V17", 0.8)}${box(-2, 14, 23, 4, "none", 0.65)}${repeat(7, (j) => line("M" + j * 3 + " 14v4", 0.5))}</g>`)}
 ${box(-2, 22, 194, 4)}${line("M-2 23h194", 0.5)}</g>`,
 )}
 ${box(0, 104, 190, 20, ink)}
 ${repeat(15, (i) => box(2 + i * 12.5, 106, 10, 17, i % 3 ? grey : hatch))}
 ${repeat(9, (i) => box(23 * i, 104, 3, 20))}
 ${box(74, 105, 38, 19, ink)}${box(80, 107, 12, 17, stone)}${box(94, 107, 12, 17, stone)}
 ${box(-2, -4, 194, 6)}${line("M-2 0h194")}
 </g>
 ${face("M148 64L226 21L420 64L342 107")}${face("M156 63L227 25L412 65L341 103", stone, 0.7)}
 ${line("M160 65L227 29L408 68M227 25V29M246 49L345 71M233 56L332 78", 0.6)}
 ${face("M261 55v-17l24 -13 45 10v17l-24 13", hatch)}
 ${face("M261 38l24 -13 45 10 -24 13")}${face("M261 38l45 10v17l-45 -10", paper)}
 ${repeat(5, (i) => line("M267 " + (43 + i * 2) + "l31 7"))}
 ${line("M373 68V18M369 33h8M366 26h14M373 43L362 71M373 43l9 23")}
 <g transform="matrix(1 .22 0 1 174 58)">${repeat(6, (i) => line("M" + i * 19 + " -18V4M" + i * 19 + " -7l9 11"))}
 ${line("M-3 -3H100M-3 -15H100", 1)}
 <text font-family="Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="3" stroke="${paper}" stroke-width="2.5" paint-order="stroke" fill="${ink}">HOTEL</text></g>
 ${face("M207 184l17 -10 48 11 -17 10", stone)}${face("M207 184l48 11v4l-48 -11", ink)}${face("M255 195l17 -10v4l-17 10", grey)}
 ${line("M209 187v27M253 196v27", 2)}
 ${repeat(4, (i) => face("M" + (218 - i * 4) + " " + (207 + i * 3) + "l48 11 -5 3 -48 -11", paper, 0.7))}
 ${tree(136, 194, 59)}${tree(163, 205, 44)}${tree(88, 185, 76)}${tree(388, 215, 58)}
 </svg>`;
}
