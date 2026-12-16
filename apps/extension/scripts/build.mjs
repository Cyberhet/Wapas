// Builds the unpacked extension into dist/ext.
import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { MESSAGES } from "./messages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist", "ext");
const tokensPath = join(root, "..", "..", "packages", "design-tokens", "tokens.json");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "static"), out, { recursive: true });

// Default server for new installs: WAPAS_DEFAULT_API if set; else the production stage on AWS for
// `--production` builds (npm run package); else the local dev server (tests, development).
const PRODUCTION_API = "https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev";
const defaultApi = (process.env.WAPAS_DEFAULT_API
  || (process.argv.includes("--production") ? PRODUCTION_API : "http://127.0.0.1:8765")).replace(/\/+$/, "");
if (!/^https?:\/\//.test(defaultApi)) throw new Error(`WAPAS_DEFAULT_API must be an http(s) URL, got ${defaultApi}`);
const define = { __WAPAS_DEFAULT_API__: JSON.stringify(defaultApi) };

await build({
  entryPoints: ["background", "content", "popup", "options", "interstitial"].map((n) => join(root, "src", `${n}.ts`)),
  outdir: out,
  bundle: true,
  format: "esm",
  target: "chrome116",
  minify: false,
  sourcemap: false,
  logLevel: "warning",
  define,
});
// Content scripts are classic scripts: rebuild content.js as an IIFE.
await build({ entryPoints: [join(root, "src", "content.ts")], outfile: join(out, "content.js"), bundle: true, format: "iife", target: "chrome116", logLevel: "warning", define });

// tokens.css from the shared design tokens
const tk = JSON.parse(readFileSync(tokensPath, "utf8"));
const kebab = (s) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (c) => Object.entries(c).map(([k, v]) => `  --${kebab(k)}: ${v};`).join("\n");
const risk = (dark) => Object.entries(tk.risk.status).map(([k, v]) =>
  `  --risk-${k}-fg: ${dark ? v.fgDark : v.fg};\n  --risk-${k}-bg: ${dark ? v.bgDark : v.bg};`).join("\n");
const common = [
  `  --font: ${tk.type.fontFamily};`, `  --mono: ${tk.type.monoFamily};`,
  ...Object.entries(tk.type.scale).map(([k, v]) => `  --fs-${k}: ${v}px;`),
  ...Object.entries(tk.type.weight).map(([k, v]) => `  --fw-${k}: ${v};`),
  `  --lh-tight: ${tk.type.lineHeight.tight};`, `  --lh-body: ${tk.type.lineHeight.body};`,
  ...Object.entries(tk.space).map(([k, v]) => `  --sp-${k}: ${v}px;`),
  ...Object.entries(tk.radius).map(([k, v]) => `  --r-${k}: ${v}px;`),
  `  --shadow-card: ${tk.elevation.card};`, `  --shadow-overlay: ${tk.elevation.overlay};`,
  `  --focus-w: ${tk.a11y.focusRingWidth}px;`,
].join("\n");
const badges = Object.keys(tk.risk.status).map((k) =>
  `.badge.status-${k} { color: var(--risk-${k}-fg); background: var(--risk-${k}-bg); }`).join("\n");
const levels = Object.entries(tk.risk.level).map(([k, v]) => `.badge.level-${k} { color: ${v.fg}; background: ${v.bg}; }`).join("\n");
writeFileSync(join(out, "tokens.css"), `/* Generated from packages/design-tokens/tokens.json. Do not edit. */
:root {
${common}
${vars(tk.color.light)}
${risk(false)}
}
/* Extension pages (class="press") always render light, like the website's print-desk look. */
@media (prefers-color-scheme: dark) {
  :root:not(:has(body.press)) {
${vars(tk.color.dark)}
${risk(true)}
  }
}
${badges}
${levels}
`);

// _locales
for (const [lang, i] of [["en", 0], ["hi", 1]]) {
  const dir = join(out, "_locales", lang);
  mkdirSync(dir, { recursive: true });
  const json = Object.fromEntries(Object.entries(MESSAGES).map(([k, v]) => [k, { message: v[i] }]));
  writeFileSync(join(dir, "messages.json"), JSON.stringify(json, null, 2));
}

// Icons: an ink rounded square with a lime mark, the website's colours, drawn into PNGs (no image deps).
function png(size) {
  const [r, g, b] = [0x0f, 0x24, 0x1c];
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const rad = size * 0.22;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const cx = Math.min(Math.max(x + 0.5, rad), size - rad);
      const cy = Math.min(Math.max(y + 0.5, rad), size - rad);
      const inside = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad;
      // white "W"-like check mark band in the middle third
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      const mark = v > 0.3 && v < 0.72 && (Math.abs((u - 0.5) * 2.2 - (0.72 - v) * 1.1) < 0.12 || Math.abs((u - 0.5) * 2.2 + (0.72 - v) * 1.1) < 0.12 || Math.abs(Math.abs((u - 0.5) * 2.2) - 0.75 + (0.72 - v) * 0.4) < 0.1);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      if (inside && mark) raw.set([0xd6, 0xf4, 0x80, 255], o);
      else raw.set(inside ? [r, g, b, 255] : [0, 0, 0, 0], o);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
mkdirSync(join(out, "icons"), { recursive: true });
for (const s of [16, 48, 128]) writeFileSync(join(out, "icons", `icon${s}.png`), png(s));

console.log(`built ${out} (default server ${defaultApi})`);
