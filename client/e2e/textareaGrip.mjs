// Real-browser check of the AutoResizeTextArea grip (owner's bug, 2026-12-09): the resize grip must sit INSIDE the field's border and rounded corner.
// jsdom cannot paint, so this is run by hand against a running app (a page that shows an answer textarea):
//   NODE_PATH=<dir with playwright-core> node client/e2e/textareaGrip.mjs <base url> <session token> <path of a review/practice page that shows a textarea, e.g. /languages/L/review/queue?scope=free&ids=ex_translate>
// Pixel rule: every pixel of the corner square that lies OUTSIDE the rounded arc must equal the surrounding page colour; the grip's ink must exist inside the border box.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright-core");
const [base, token, path] = process.argv.slice(2);
const fails = [];
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (!ok) fails.push(name); };

const b = await chromium.launch();
for (const dpr of [1, 2]) for (const scheme of ["light", "dark"]) for (const size of ["small", "dragged"]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, colorScheme: scheme });
  await ctx.addCookies([{ name: "session_token", value: token, domain: new URL(base).hostname, path: "/" }]);
  const p = await ctx.newPage();
  await p.goto(base + path); const ta = p.locator("textarea.art").first(); await ta.waitFor();
  if (size === "dragged") {
    const r = await ta.boundingBox(); await p.mouse.move(r.x + r.width - 5, r.y + r.height - 5); await p.mouse.down(); await p.mouse.move(r.x + r.width + 40, r.y + r.height + 70, { steps: 6 }); await p.mouse.up();
  }
  await p.evaluate(() => document.activeElement?.blur());
  const tag = `dpr${dpr} ${scheme} ${size}`;
  const info = await ta.evaluate((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { r: [r.x, r.y, r.width, r.height], radius: parseFloat(cs.borderBottomRightRadius), resizer: getComputedStyle(e, "::-webkit-resizer").backgroundColor, bg: cs.backgroundImage.startsWith("url") }; });
  const [x, y, w, h] = info.r, R = Math.ceil(info.radius);
  check(`${tag}: grip is the field's own background, native resizer transparent`, info.bg && /rgba\(0, 0, 0, 0\)|transparent/.test(info.resizer), info.resizer);
  const sh = await p.screenshot({ clip: { x: x + w - R - 6, y: y + h - R - 6, width: R + 12, height: R + 12 } });
  const px = await p.evaluate(async (dataUrl) => { const img = new Image(); img.src = dataUrl; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return { w: img.width, h: img.height, d: Array.from(g.getImageData(0, 0, img.width, img.height).data) }; }, "data:image/png;base64," + sh.toString("base64"));
  const at = (i, j) => px.d.slice((j * px.w + i) * 4, (j * px.w + i) * 4 + 3);
  const page = at(px.w - 1, px.h - 1);                                   // 6 css px outside the corner: the page colour
  const cx = (6 + 0) * dpr, cy = (6 + 0) * dpr, rr = R * dpr;            // arc centre inside the clip: R css px up/left of the field corner
  const ox = px.w - 6 * dpr - rr, oy = px.h - 6 * dpr - rr;
  let leaks = 0;
  for (let j = 0; j < px.h; j++) for (let i = 0; i < px.w; i++) {
    const inCorner = i >= ox && j >= oy && i < px.w - 6 * dpr && j < px.h - 6 * dpr;
    const dist = Math.hypot(i + 0.5 - ox, j + 0.5 - oy);
    if (inCorner && dist > rr + 1.5 * dpr) { const c = at(i, j); if (Math.abs(c[0] - page[0]) + Math.abs(c[1] - page[1]) + Math.abs(c[2] - page[2]) > 12) leaks++; }
  }
  check(`${tag}: no pixel outside the rounded corner differs from the page`, leaks === 0, `${leaks} leaking pixels`);
  await ctx.close();
}
await b.close();
process.exit(fails.length ? 1 : 0);
