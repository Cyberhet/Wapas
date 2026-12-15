// Financial Intent Firewall. Runs on every page but does nothing unless the background says this
// page's domain is suspicious+ in the network cache or has a high rule-based URL risk.
// It never reads, copies or stores the value of any form field: only element types/attributes.
export {};

const t = (k: string, subs?: string[]) => chrome.i18n.getMessage(k, subs) || k;

const SENSITIVE_ATTR = /(otp|one[-_ ]?time|passcode|upi|vpa|mpin|m-pin|\bpin\b|cvv|cvc|card[-_ ]?(no|num)|cc-?num|ccnum|aadhaa?r|ifsc|account[-_ ]?(no|num))/i;
const PAY_KEYWORDS = /(upi pin|enter (your )?otp|one[- ]time password|card number|cvv|net ?banking|debit card|credit card|pay now|make payment|kyc|refund|यूपीआई पिन|ओटीपी)/i;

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
  status?: string;
  level?: string;
  signals?: string[];
  domain?: string;
}

let check: Check | null = null;
let host: HTMLElement | null = null;
let acknowledged = false;

function showBanner(emphasise = false): void {
  if (!check) return;
  if (host) {
    if (emphasise) host.shadowRoot?.querySelector(".b")?.classList.add("pulse");
    return;
  }
  host = document.createElement("wapas-financial-warning");
  host.style.cssText = "all: initial; position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647;";
  const root = host.attachShadow({ mode: "closed" });
  const status = check.status && check.status !== "unknown" ? t(`status_${check.status}`) : t("level_high");
  const reasons = (check.signals || []).map((s) => `<li>${esc(t(`signal_${s}`))}</li>`).join("");
  root.innerHTML = `
  <style>
    .b{font:14px/1.5 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans','Noto Sans Devanagari',sans-serif;
       background:#FBE7E9;color:#A3121F;border-bottom:3px solid #A3121F;padding:12px 16px;display:flex;gap:12px;
       align-items:flex-start;box-shadow:0 18px 48px rgba(19,35,63,.18)}
    .b.pulse{outline:3px solid #4B33C4}
    strong{display:block;font-size:16px}
    ul{margin:4px 0 0;padding-left:18px;color:#13233F}
    p{margin:2px 0;color:#13233F}
    .grow{flex:1}
    button{font:inherit;min-height:40px;border-radius:8px;padding:0 14px;cursor:pointer;border:1px solid #A3121F;
       background:#fff;color:#A3121F}
    button.primary{background:#A3121F;color:#fff}
    button:focus-visible{outline:3px solid #4B33C4;outline-offset:2px}
  </style>
  <div class="b" role="alert" aria-live="assertive" data-testid="wapas-financial-banner">
    <div class="grow">
      <strong>${esc(t("fin_title"))}</strong>
      <p>${esc(t("fin_body", [check.domain || location.hostname]))}</p>
      <p>${esc(t("label_network_status"))}: <b>${esc(status)}</b></p>
      ${reasons ? `<ul>${reasons}</ul>` : ""}
      <p>${esc(t("fin_never"))}</p>
    </div>
    <button class="primary" id="leave">${esc(t("btn_leave"))}</button>
    <button id="ack">${esc(t("btn_understand"))}</button>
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

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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

async function main(): Promise<void> {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const res = await chrome.runtime.sendMessage({ type: "pageCheck", url: location.href });
    check = res?.ok ? (res.result as Check) : null;
  } catch {
    check = null;
  }
  if (!check?.banner) return;
  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("focusin", onFocus, true);
  if (pageHasFinancialIntent()) showBanner();
}

void main();
