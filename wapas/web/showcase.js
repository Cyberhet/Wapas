const PHONE_SAMPLE = "Your SBI KYC is expiring. Update now at https://sbi-kyc-update.example/login or your account will be blocked. Share the OTP with our officer.";
const PHONE_SAMPLE_HI = "आपके SBI खाते की KYC समाप्त होने वाली है। https://sbi-kyc-update.example पर अभी अपडेट करें, वरना खाता बंद हो जाएगा। हमारे अधिकारी को OTP बताएँ।";
const CHROME_SAMPLE = "https://sbi.co.in.verify-account.example/login";

export function initShowcase(translate) {
  const demo = document.getElementById("product-demo");
  const tabs = [...demo.querySelectorAll('[role="tab"]')];
  const panels = [...demo.querySelectorAll("[data-demo-panel]")];
  const results = new Map();

  function select(index, focus = false) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    if (focus) tabs[index].focus();
  }

  function paint(panel, result) {
    const box = panel.querySelector(".showcase-result");
    box.hidden = false;
    box.replaceChildren();
    const status = document.createElement("p");
    if (result.loading || result.failed) {
      box.removeAttribute("data-level");
      status.textContent = translate(result.loading ? "showcase.running" : "showcase.unavailable");
      box.append(status);
      return;
    }
    const level = ["high", "medium", "low", "none_found"].includes(result.risk?.level) ? result.risk.level : "unknown";
    box.dataset.level = level;
    const label = document.createElement("strong");
    label.textContent = translate(`showcase.risk.${level}`);
    status.append(label, " · ", translate("showcase.rules"));
    box.append(status);
    const signals = result.signals?.slice(0, 3) ?? [];
    if (signals.length) {
      const reasons = document.createElement("ul");
      const hindi = document.documentElement.lang === "hi";
      for (const signal of signals) {
        const item = document.createElement("li");
        item.textContent = (hindi ? signal.label_hi : signal.label) || signal.label;
        reasons.append(item);
      }
      box.append(reasons);
    }
  }

  async function check(button, panel) {
    if (button.disabled) return;
    button.disabled = true;
    const phone = panel.dataset.demoPanel === "android";
    const lang = document.documentElement.lang === "hi" ? "hi" : "en";
    const body = phone ? { text: lang === "hi" ? PHONE_SAMPLE_HI : PHONE_SAMPLE, lang } : { url: CHROME_SAMPLE, lang };
    const route = phone ? "message" : "url";
    results.set(panel, { loading: true });
    paint(panel, results.get(panel));
    try {
      const response = await fetch(`./v1/analyze/${route}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) throw new Error("Demo check failed");
      const data = await response.json();
      if (!data.risk || !Array.isArray(data.signals)) throw new Error("Demo result missing");
      results.set(panel, data);
    } catch {
      results.set(panel, { failed: true });
    } finally {
      button.disabled = false;
      paint(panel, results.get(panel));
    }
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(i));
    tab.addEventListener("keydown", (event) => {
      const next = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
    });
  });
  for (const panel of panels) {
    const button = panel.querySelector("[data-demo-check]");
    if (button) button.addEventListener("click", () => check(button, panel));
  }

  return () => results.forEach((result, panel) => paint(panel, result));
}
