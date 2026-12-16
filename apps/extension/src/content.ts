// Runs on every page but stays quiet unless it has something to say:
// 1. Financial Intent Firewall: on a page the network or the URL rules flag, warn before OTP/PIN/card entry.
//    It never reads, copies or stores the value of any form field: only element types/attributes.
// 2. Link X-ray: hovering a link checks its real destination on this device (cached network data and
//    rule-based checks; no request leaves the browser) and shows a card only when something is off.
import { lang, setLang, t, type Lang } from "./lib/i18n.ts";
import { splitHost, textMismatch } from "./lib/xray.ts";

const SENSITIVE_ATTR = /(otp|one[-_ ]?time|passcode|upi|vpa|mpin|m-pin|\bpin\b|cvv|cvc|card[-_ ]?(no|num)|cc-?num|ccnum|aadhaa?r|ifsc|account[-_ ]?(no|num))/i;
const PAY_KEYWORDS = /(upi pin|enter (your )?otp|one[- ]time password|card number|cvv|net ?banking|debit card|credit card|pay now|make payment|kyc|refund|यूपीआई पिन|ओटीपी)/i;
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,'Noto Sans','Noto Sans Devanagari','Kohinoor Devanagari',sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,monospace";
// Small caps labels: spaced monospace in English, plain text in Hindi (Devanagari does not space out well).
const caps = (size: number) => lang() === "hi"
  ? `700 ${size + 1.5}px/1.3 ${FONT}`
  : `800 ${size}px/1.3 ${MONO};letter-spacing:.12em;text-transform:uppercase`;

function isSensitiveField(el: Element): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || "").toLowerCase();
  if (type === "password") return true;
  const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
  if (/one-time-code|cc-number|cc-csc|cc-exp|current-password|new-password/.test(ac)) return true;
  const attrs = [el.name, el.id, el.placeholder, el.getAttribute("aria-label") || ""].join(" ");
  return SENSITIVE_ATTR.test(attrs);
}

function pageHasFinancialIntent(): boolean {
  if ([...document.querySelectorAll("input")].some(isSensitiveField)) return true;
  // Visible text only, bounded; nothing is stored or sent.
  const text = (document.body?.innerText || "").slice(0, 20000);
  return PAY_KEYWORDS.test(text);
}

interface Check {
  banner: boolean;
  xray?: boolean;
  lang?: Lang;
  status?: string;
  level?: string;
  signals?: string[];
  domain?: string;
}

let check: Check | null = null;
let host: HTMLElement | null = null;
let acknowledged = false;

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const SHIELD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/><path d="M12 8v4.5"/><path d="M12 16h.01"/></svg>`;

// ---------------------------------------------------------------- Financial Intent Firewall banner
function showBanner(emphasise = false): void {
  if (!check) return;
  if (host) {
    if (emphasise) {
      const b = host.shadowRoot?.querySelector(".b");
      b?.classList.remove("pulse");
      void (b as HTMLElement | undefined)?.offsetWidth;
      b?.classList.add("pulse");
    }
    return;
  }
  host = document.createElement("wapas-financial-warning");
  host.style.cssText = "all: initial; position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  const status = check.status && check.status !== "unknown" ? t(`status_${check.status}`) : t("level_high");
  const reasons = (check.signals || []).map((s) => `<li>${esc(t(`signal_${s}`))}</li>`).join("");
  root.innerHTML = `
  <style>
    :host{all:initial}
    .b{position:relative;overflow:hidden;font:14px/1.5 ${FONT};margin:12px auto;max-width:980px;padding:18px 20px 18px 18px;
       display:grid;grid-template-columns:56px 1fr auto;gap:16px;align-items:start;color:#fff;
       background:radial-gradient(120% 140% at 0% 0%,rgba(180,35,24,.55),transparent 55%),linear-gradient(135deg,#1a0f0c,#0f241c);
       border:1px solid rgba(255,138,120,.45);border-radius:22px;
       box-shadow:0 30px 80px -30px rgba(0,0,0,.65),0 0 0 6px rgba(180,35,24,.14);
       animation:drop .55s cubic-bezier(.16,1,.3,1) both}
    .b::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.07) 50%,transparent 70%);
       transform:translateX(-100%);animation:sheen 3.2s 1s ease-in-out infinite}
    .b.pulse{animation:shake .6s cubic-bezier(.36,.07,.19,.97) both}
    .ic{position:relative;width:56px;height:56px;border-radius:18px;display:grid;place-items:center;color:#fff;background:#b42318;
       box-shadow:0 0 30px rgba(255,90,70,.55)}
    .ic svg{width:30px;height:30px}
    .ic i{position:absolute;inset:0;border-radius:18px;border:2px solid #ff8a78;animation:ring 1.8s ease-out infinite}
    .ic i+i{animation-delay:.9s}
    .k{margin:0 0 4px;font:${caps(11)};color:#ffb4a8}
    strong{display:block;font:800 19px/1.2 ${FONT};letter-spacing:-.02em}
    p{margin:6px 0 0;color:rgba(255,255,255,.78)}
    p b{color:#fff}
    ul{margin:10px 0 0;padding:0;list-style:none;display:grid;gap:6px}
    li{padding:7px 12px;border-radius:10px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font-weight:600;color:#ffe1db;
       animation:rise .45s cubic-bezier(.16,1,.3,1) both}
    li:nth-child(2){animation-delay:.08s} li:nth-child(3){animation-delay:.16s}
    .never{font-size:12.5px;color:rgba(255,255,255,.6)}
    .acts{display:grid;gap:8px;min-width:170px}
    button{font:inherit;font-weight:750;min-height:46px;border-radius:999px;padding:0 20px;cursor:pointer;border:1px solid rgba(255,255,255,.35);
       background:transparent;color:#fff;transition:transform .15s,background-color .15s}
    button:hover{background:rgba(255,255,255,.1)}
    button:active{transform:scale(.97)}
    button.primary{background:#d6f480;border-color:#d6f480;color:#0f241c}
    button.primary:hover{background:#e4fa9e}
    button:focus-visible{outline:3px solid #d6f480;outline-offset:2px}
    @media (max-width:720px){.b{grid-template-columns:44px 1fr;margin:8px}.ic{width:44px;height:44px}.acts{grid-column:1/-1;grid-template-columns:1fr 1fr}}
    @keyframes drop{from{opacity:0;transform:translateY(-24px) scale(.98)}to{opacity:1;transform:none}}
    @keyframes rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
    @keyframes ring{from{transform:scale(1);opacity:.9}to{transform:scale(1.55);opacity:0}}
    @keyframes sheen{0%{transform:translateX(-100%)}60%,100%{transform:translateX(100%)}}
    @keyframes shake{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(3px)}30%,50%,70%{transform:translateX(-7px)}40%,60%{transform:translateX(7px)}}
    @media (prefers-reduced-motion: reduce){*,.b::after{animation:none!important;transition:none!important}}
  </style>
  <div class="b" role="alert" aria-live="assertive" data-testid="wapas-financial-banner">
    <div class="ic" aria-hidden="true"><i></i><i></i>${SHIELD}</div>
    <div>
      <p class="k">${esc(t("fin_kicker"))}</p>
      <strong>${esc(t("fin_title"))}</strong>
      <p>${esc(t("fin_body", [check.domain || location.hostname]))}</p>
      <p>${esc(t("label_network_status"))}: <b>${esc(status)}</b></p>
      ${reasons ? `<ul>${reasons}</ul>` : ""}
      <p class="never">${esc(t("fin_never"))}</p>
    </div>
    <div class="acts">
      <button class="primary" id="leave">${esc(t("btn_leave"))}</button>
      <button id="ack">${esc(t("btn_understand"))}</button>
    </div>
  </div>`;
  root.getElementById("leave")?.addEventListener("click", () => {
    if (history.length > 1) history.back();
    else location.href = "about:blank";
  });
  root.getElementById("ack")?.addEventListener("click", () => {
    acknowledged = true;
    host?.remove();
    host = null;
  });
  document.documentElement.appendChild(host);
  chrome.runtime.sendMessage({ type: "warningShown", url: location.href, surface: "banner" }).catch(() => {});
}

function onSubmit(e: Event): void {
  if (!check?.banner || acknowledged) return;
  const form = e.target as HTMLFormElement;
  if (!(form instanceof HTMLFormElement)) return;
  if (![...form.elements].some(isSensitiveField)) return;
  // Stop the first submit so the person sees the warning; they can submit again after "I understand".
  e.preventDefault();
  e.stopImmediatePropagation();
  showBanner(true);
}

function onFocus(e: Event): void {
  if (check?.banner && !acknowledged && e.target instanceof Element && isSensitiveField(e.target)) showBanner();
}

// ---------------------------------------------------------------- Link X-ray
interface LinkResult {
  off?: boolean;
  domain?: string | null;
  host?: string;
  status?: string;
  level?: string;
  signals?: string[];
  reports?: number;
}
const RANK: Record<string, number> = { unknown: 0, no_known_reports: 0, unverified_report: 1, suspicious: 2, high_risk: 3, verified_malicious: 4 };
const cache = new Map<string, Promise<LinkResult>>();
const counted = new Set<string>();
let xHost: HTMLElement | null = null;
let xRoot: ShadowRoot | null = null;
let hoverTimer = 0;
let current: HTMLAnchorElement | null = null;

function linkResult(href: string): Promise<LinkResult> {
  let p = cache.get(href);
  if (!p) {
    p = chrome.runtime.sendMessage({ type: "linkCheck", url: href }).then((r) => (r?.ok ? r.result : { off: true })).catch(() => ({ off: true }));
    cache.set(href, p);
    if (cache.size > 400) cache.delete(cache.keys().next().value as string);
  }
  return p;
}

function xrayRoot(): ShadowRoot {
  if (xRoot && xHost?.isConnected) return xRoot;
  xHost = document.createElement("wapas-link-xray");
  xHost.style.cssText = "all: initial; position: fixed; z-index: 2147483646; top: 0; left: 0; pointer-events: none;";
  xRoot = xHost.attachShadow({ mode: "closed" });
  xRoot.innerHTML = `
  <style>
    .c{position:fixed;overflow:hidden;width:min(340px,calc(100vw - 24px));font:13.5px/1.45 ${FONT};color:#fff;border-radius:18px;padding:14px 16px 12px;
       background:linear-gradient(160deg,#16362a,#0b1c15);border:1px solid rgba(214,244,128,.35);
       box-shadow:0 24px 60px -20px rgba(0,0,0,.6);opacity:0;transform:translateY(6px) scale(.98);transition:opacity .18s,transform .25s cubic-bezier(.16,1,.3,1)}
    .c.on{opacity:1;transform:none}
    .c[data-tone=danger]{background:linear-gradient(160deg,#3a120d,#14100c);border-color:rgba(255,138,120,.55)}
    .c::before{content:"";position:absolute;left:12px;right:12px;top:0;height:2px;border-radius:2px;background:linear-gradient(90deg,transparent,#d6f480,transparent);
       animation:scan 1.6s ease-in-out infinite}
    .c[data-tone=danger]::before{background:linear-gradient(90deg,transparent,#ff8a78,transparent)}
    .top{display:flex;align-items:center;gap:8px;margin-bottom:8px;font:${caps(10.5)};color:#d6f480}
    .c[data-tone=danger] .top{color:#ffb4a8}
    .dot{width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 10px currentColor;animation:blink 1.2s infinite}
    .h{margin:0 0 6px;font-weight:800;font-size:15px;letter-spacing:-.01em}
    .k{margin:0;color:rgba(255,255,255,.6);font-size:12px}
    .d{margin:2px 0 8px;font:600 14px/1.35 ${MONO};word-break:break-all}
    .d span{color:rgba(255,255,255,.5)} .d b{color:#fff;background:rgba(214,244,128,.16);padding:0 3px;border-radius:4px}
    .c[data-tone=danger] .d b{background:rgba(255,138,120,.25)}
    ul{margin:0;padding:0;list-style:none;display:grid;gap:4px}
    li{padding:5px 9px;border-radius:8px;background:rgba(255,255,255,.07);font-size:12.5px}
    .f{margin:8px 0 0;font:${lang() === "hi" ? `600 11.5px/1.3 ${FONT}` : `600 10.5px/1.3 ${MONO}`};color:rgba(255,255,255,.45)}
    @keyframes scan{0%,100%{transform:translateX(-30%);opacity:.3}50%{transform:translateX(30%);opacity:1}}
    @keyframes blink{50%{opacity:.35}}
    @media (prefers-reduced-motion: reduce){*,.c::before{animation:none!important;transition:none!important}}
  </style>
  <div class="c" role="tooltip" aria-live="polite"></div>`;
  document.documentElement.appendChild(xHost);
  return xRoot;
}

function hideXray(): void {
  xRoot?.querySelector(".c")?.classList.remove("on");
}

async function inspect(a: HTMLAnchorElement): Promise<void> {
  const href = a.href;
  if (!/^https?:/i.test(href)) return;
  let hrefHost = "";
  try {
    hrefHost = new URL(href).hostname.toLowerCase();
  } catch {
    return;
  }
  const r = await linkResult(href);
  if (r.off || current !== a) return;
  const mismatch = textMismatch(a.innerText || a.textContent || "", hrefHost);
  const rank = RANK[r.status ?? "unknown"] ?? 0;
  const lvl = r.level ?? "none_found";
  const danger = rank >= 2 || lvl === "high";
  const caution = danger || rank === 1 || lvl === "medium" || !!mismatch;
  if (!caution) return hideXray();
  const root = xrayRoot();
  const card = root.querySelector<HTMLElement>(".c")!;
  const { sub, site } = splitHost(hrefHost);
  const items: string[] = [];
  if (mismatch) items.push(t("xr_mismatch", [mismatch.shown, mismatch.real]));
  if (rank >= 1) items.push(t("xr_network", [t(`status_${r.status}`)]));
  for (const s of r.signals ?? []) items.push(t(`signal_${s}`));
  card.dataset.tone = danger ? "danger" : "caution";
  card.innerHTML = `
    <div class="top"><i class="dot"></i>${esc(t("xr_title"))}</div>
    <p class="h">${esc(danger ? t("xr_danger") : t("xr_caution"))}</p>
    <p class="k">${esc(t("xr_opens"))}</p>
    <p class="d">${sub ? `<span>${esc(sub)}</span>` : ""}<b>${esc(site)}</b></p>
    <ul>${items.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <p class="f">${esc(t("xr_foot"))}</p>`;
  const rect = a.getBoundingClientRect();
  const w = Math.min(340, window.innerWidth - 24);
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - w - 12);
  card.style.left = `${left}px`;
  card.style.top = "0px";
  card.classList.add("on");
  const h = card.offsetHeight;
  const below = rect.bottom + 10;
  card.style.top = `${below + h < window.innerHeight - 8 ? below : Math.max(8, rect.top - h - 10)}px`;
  if (!counted.has(href)) {
    counted.add(href);
    chrome.runtime.sendMessage({ type: "xrayShown" }).catch(() => {});
  }
}

function onOver(e: Event): void {
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (a === current) return;
  current = a;
  clearTimeout(hoverTimer);
  hideXray();
  if (a) hoverTimer = window.setTimeout(() => void inspect(a), 320);
}

function startXray(): void {
  document.addEventListener("mouseover", onOver, { capture: true, passive: true });
  document.addEventListener("focusin", onOver, true);
  const reset = () => {
    current = null;
    clearTimeout(hoverTimer);
    hideXray();
  };
  window.addEventListener("scroll", reset, { capture: true, passive: true });
  window.addEventListener("blur", reset);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") reset();
  }, true);
}

async function main(): Promise<void> {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const res = await chrome.runtime.sendMessage({ type: "pageCheck", url: location.href });
    check = res?.ok ? (res.result as Check) : null;
  } catch {
    check = null;
  }
  if (!check) return;
  setLang(check.lang === "hi" ? "hi" : "en");
  if (check.xray) startXray();
  if (!check.banner) return;
  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("focusin", onFocus, true);
  if (pageHasFinancialIntent()) showBanner();
}

void main();
