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
       margin:10px;padding:14px 18px;display:flex;gap:14px;align-items:flex-start;color:#14251f;background:#fff;
       border:1px solid #DDD7CC;border-top:7px solid #812f23;border-radius:7px;
       box-shadow:0 1px 0 rgba(19,35,63,.05),0 18px 40px -16px rgba(19,35,63,.45);
       animation:drop .45s cubic-bezier(.2,.8,.2,1) both}
    .b.pulse{animation:shake .6s cubic-bezier(.36,.07,.19,.97) both}
    .ic{flex:none;width:44px;height:44px;display:grid;place-items:center;font:900 24px/1 'Helvetica Neue',Arial,sans-serif;
       color:#812f23;border:4px double #812f23;border-radius:8px;transform:rotate(-7deg);
       animation:stamp .55s .2s cubic-bezier(.2,.9,.3,1.2) both}
    strong{display:inline;font:900 18px/1.2 'Helvetica Neue',Arial,sans-serif;letter-spacing:-.03em;
       background:linear-gradient(#F9C9BF,#F9C9BF) no-repeat 0 90%/100% .38em}
    ul{margin:6px 0 0;padding:0;list-style:none}
    li{margin:4px 0;padding:6px 10px;border-left:4px solid #8A4A06;background:#FDF1D6;color:#4a2a05;font-weight:600;border-radius:0 6px 6px 0}
    p{margin:4px 0;color:#35423c}
    .grow{flex:1}
    button{font:inherit;font-weight:740;min-height:44px;border-radius:7px;padding:0 16px;cursor:pointer;
       border:2px solid #174b3a;background:transparent;color:#174b3a;transition:background-color .15s}
    button:hover{background:#e7efd9}
    button.primary{background:#174b3a;color:#fff}
    button.primary:hover{background:#10392c}
    button:focus-visible{outline:3px solid #35734f;outline-offset:2px}
    @keyframes drop{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}
    @keyframes stamp{0%{opacity:0;transform:rotate(-14deg) scale(1.9)}60%{opacity:1;transform:rotate(-6deg) scale(.94)}100%{transform:rotate(-7deg) scale(1)}}
    @keyframes shake{10%,90%{transform:translateX(-1px)}20%,80%{transform:translateX(2px)}30%,50%,70%{transform:translateX(-5px)}40%,60%{transform:translateX(5px)}}
    @media (prefers-reduced-motion: reduce){*{animation:none!important;transition:none!important}}
  </style>
  <div class="b" role="alert" aria-live="assertive" data-testid="wapas-financial-banner">
    <div class="ic" aria-hidden="true">!</div>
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
