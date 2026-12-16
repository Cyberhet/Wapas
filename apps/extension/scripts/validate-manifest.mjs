// Validates dist/ext/manifest.json: MV3 fields, permissions policy, and that every referenced file exists.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "ext");
const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const errors = [];
const need = (cond, msg) => { if (!cond) errors.push(msg); };
const file = (p, what) => need(p && existsSync(join(dir, p.replace(/^\//, ""))), `${what}: missing file ${p}`);

need(m.manifest_version === 3, "manifest_version must be 3");
need(typeof m.name === "string" && m.name, "name required");
need(/^\d+(\.\d+){0,3}$/.test(m.version ?? ""), "version must be 1-4 dot-separated integers");
need(m.background?.service_worker, "background.service_worker required (MV3)");
need(!m.background?.scripts && !m.background?.page, "MV2 background scripts/page not allowed");
need(!m.browser_action && !m.page_action, "MV2 browser_action/page_action not allowed");
need(!(m.permissions ?? []).includes("webRequestBlocking"), "webRequestBlocking not allowed in MV3");
need(typeof m.content_security_policy !== "string", "MV3 content_security_policy must be an object");
const allowed = new Set(["storage", "alarms", "declarativeNetRequest", "declarativeNetRequestWithHostAccess", "tabs", "activeTab", "webNavigation", "contextMenus"]);
for (const p of m.permissions ?? []) need(allowed.has(p), `permission not in the minimal allow-list: ${p}`);
for (const h of m.host_permissions ?? []) need(!(m.permissions ?? []).includes(h), `host pattern ${h} belongs in host_permissions`);

file(m.background?.service_worker, "background");
file(m.action?.default_popup, "action.default_popup");
file(m.options_ui?.page, "options_ui.page");
for (const [k, v] of Object.entries(m.icons ?? {})) file(v, `icons.${k}`);
for (const [k, v] of Object.entries(m.action?.default_icon ?? {})) file(v, `action.default_icon.${k}`);
for (const cs of m.content_scripts ?? []) {
  for (const js of cs.js ?? []) file(js, "content_scripts.js");
  for (const css of cs.css ?? []) file(css, "content_scripts.css");
  need((cs.matches ?? []).length > 0, "content_scripts.matches required");
}
for (const war of m.web_accessible_resources ?? []) {
  need(Array.isArray(war.matches), "web_accessible_resources entries need matches (MV3)");
  for (const r of war.resources ?? []) file(r, "web_accessible_resources");
}

// i18n: default_locale + every __MSG_x__ and every data-i18n key exists in each locale
need(m.default_locale, "default_locale required when using __MSG_");
const locales = ["en", "hi"];
const msgs = {};
for (const l of locales) {
  file(`_locales/${l}/messages.json`, "locale");
  if (existsSync(join(dir, "_locales", l, "messages.json"))) msgs[l] = JSON.parse(readFileSync(join(dir, "_locales", l, "messages.json"), "utf8"));
}
const keys = new Set();
JSON.stringify(m).replace(/__MSG_(\w+)__/g, (_, k) => keys.add(k));
// HTML pages: referenced scripts/styles exist; data-i18n keys exist
const pages = [m.action?.default_popup, m.options_ui?.page, "interstitial.html"].filter(Boolean);
for (const page of pages) {
  const html = readFileSync(join(dir, page), "utf8");
  for (const [, src] of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) file(src, `${page} reference`);
  for (const [, k] of html.matchAll(/data-i18n(?:-placeholder|-aria)?="(\w+)"/g)) keys.add(k);
  need(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), `${page}: inline scripts are blocked by MV3 CSP`);
}
for (const k of keys) for (const l of locales) need(msgs[l]?.[k]?.message, `i18n key ${k} missing in ${l}`);

if (errors.length) {
  console.error(`manifest validation FAILED (${errors.length}):\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`manifest OK: MV3, ${m.permissions.length} permissions, ${keys.size} i18n keys checked in ${locales.join("+")}, all referenced files present`);
