/* "Get the apps": one section shared by the homepage and the Network page.
   Downloads are the files in the GitHub release `apps-2026-12-16`; sizes and versions are those files'. */

const RELEASE = "https://github.com/ThatKJ/Wapas/releases/download/apps-2026-12-16/";
const APK = `${RELEASE}WAPAS-android-0.6.1.apk`;
const ZIP = `${RELEASE}wapas-extension-0.3.0.zip`;

const L = {
  eyebrow: ["Get the apps", "ऐप पाएँ"],
  title: ["Wapas on every screen", "हर स्क्रीन पर Wapas,"],
  titleEnd: ["you use.", "जो आप चलाते हैं।"],
  lede: ["Three ways in, one private network. Link them with an 8-character code. No name, phone number or email is asked for.",
    "तीन रास्ते, एक निजी नेटवर्क। इन्हें 8 अक्षरों के कोड से जोड़ें। नाम, फ़ोन नंबर या ईमेल नहीं माँगा जाता।"],
  forThis: ["For this device", "इस डिवाइस के लिए"],
  steps: ["Install in three steps", "तीन कदम में इंस्टॉल"],
  androidTitle: ["Android app", "Android ऐप"],
  androidBody: ["Warns you when a reported number calls, and checks any message, link or UPI ID you share to it.",
    "रिपोर्ट किया गया नंबर कॉल करे तो चेतावनी देता है, और आप जो भी मैसेज, लिंक या UPI ID भेजें उसे जाँचता है।"],
  androidMeta: ["v0.6.1 · 43 MB · Android 10 or newer", "v0.6.1 · 43 MB · Android 10 या नया"],
  androidCta: ["Download the APK", "APK डाउनलोड करें"],
  a1: ["Open the downloaded file on your phone", "डाउनलोड की गई फ़ाइल फ़ोन पर खोलें"],
  a2: ["Allow installs from your browser when asked", "पूछे जाने पर ब्राउज़र से इंस्टॉल की अनुमति दें"],
  a3: ["Open W.A.P.A.S. and turn on call protection", "W.A.P.A.S. खोलें और कॉल सुरक्षा चालू करें"],
  androidNote: ["Not on the Play Store yet. Signed with a development key.", "अभी Play Store पर नहीं है। डेवलपमेंट की से साइन किया गया।"],
  chromeTitle: ["Chrome extension", "Chrome एक्सटेंशन"],
  chromeBody: ["Stops a reported or risky link before the page opens, and tells you in plain words why.",
    "रिपोर्ट किया गया या जोखिम वाला लिंक पेज खुलने से पहले रोकता है, और आसान शब्दों में बताता है क्यों।"],
  chromeMeta: ["v0.3.0 · 100 KB · Google Chrome", "v0.3.0 · 100 KB · Google Chrome"],
  chromeCta: ["Download the ZIP", "ZIP डाउनलोड करें"],
  c1: ["Extract the ZIP first. Windows: right-click it, then Extract All. Mac: double-click it. Chrome cannot load it while it is still a ZIP.",
    "पहले ZIP को एक्सट्रैक्ट करें। Windows: राइट-क्लिक करें, फिर Extract All। Mac: डबल-क्लिक करें। ZIP रहते हुए Chrome इसे लोड नहीं कर सकता।"],
  c2: ["Paste chrome://extensions into the address bar and turn on Developer mode (top right)",
    "एड्रेस बार में chrome://extensions पेस्ट करें और Developer mode (ऊपर दाईं ओर) चालू करें"],
  c3: ["Click Load unpacked and choose the extracted wapas-extension-0.3.0 folder",
    "Load unpacked पर क्लिक करें और एक्सट्रैक्ट किया गया wapas-extension-0.3.0 फ़ोल्डर चुनें"],
  copy: ["Copy chrome://extensions", "chrome://extensions कॉपी करें"],
  copied: ["Copied. Paste it into the address bar.", "कॉपी हो गया। इसे एड्रेस बार में पेस्ट करें।"],
  copyFail: ["Type chrome://extensions into the address bar.", "एड्रेस बार में chrome://extensions लिखें।"],
  chromeNote: ["A W.A.P.A.S. welcome tab opens when it has worked. Not on the Chrome Web Store yet.",
    "सही से जुड़ने पर W.A.P.A.S. का स्वागत टैब खुलता है। अभी Chrome Web Store पर नहीं है।"],
  webTitle: ["Network dashboard", "नेटवर्क डैशबोर्ड"],
  webBody: ["Every linked device, your reports and your alerts in one place. Works in any browser.",
    "जुड़े हुए सभी डिवाइस, आपकी रिपोर्ट और अलर्ट एक जगह। किसी भी ब्राउज़र में चलता है।"],
  webMeta: ["Nothing to install · free", "कुछ इंस्टॉल नहीं करना · मुफ़्त"],
  webCta: ["Open the Network", "नेटवर्क खोलें"],
  w1: ["Create an account in one tap", "एक टैप में खाता बनाएँ"],
  w2: ["Choose Connect a device", "Connect a device चुनें"],
  w3: ["Type the code on your phone or in the extension", "कोड अपने फ़ोन या एक्सटेंशन में लिखें"],
  webNote: ["Your device key stays in your browser.", "आपकी डिवाइस की आपके ब्राउज़र में ही रहती है।"],
  pairTitle: ["Link them in seconds", "सेकंडों में जोड़ें"],
  pairBody: ["One code, used once, links a phone or browser to your network account. It expires on its own.",
    "एक कोड, एक बार इस्तेमाल, फ़ोन या ब्राउज़र को आपके नेटवर्क खाते से जोड़ता है। यह खुद ही समाप्त हो जाता है।"],
  sample: ["Example code", "उदाहरण कोड"],
  shotStatus: ["Call protection is on", "कॉल सुरक्षा चालू है"],
  shotLive: ["Live status", "लाइव स्थिति"],
  shotStop: ["Stop. This link is reported.", "रुकिए। यह लिंक रिपोर्ट किया गया है।"],
  shotBack: ["Go back to safety", "सुरक्षित वापस जाएँ"],
  shotDash: ["Command centre", "कमांड सेंटर"],
  shotDevices: ["3 devices linked", "3 डिवाइस जुड़े"],
};

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function guess() {
  const ua = navigator.userAgent || "";
  if (/Android/i.test(ua)) return "android";
  if (/Chrome\//.test(ua) && !/Mobile|Edg\/|OPR\//.test(ua)) return "chrome";
  return "";
}

export function renderAppsBand(root, lang = "en", { webHref = "./network" } = {}) {
  if (!root) return;
  const i = lang === "hi" ? 1 : 0;
  const t = (k) => esc(L[k][i]);
  const mine = guess();
  const steps = (keys) => `<ol class="wx-get-steps" aria-label="${t("steps")}">${keys.map((k) => `<li>${t(k)}</li>`).join("")}</ol>`;
  const badge = (dev) => (dev === mine ? `<span class="wx-get-badge">${t("forThis")}</span>` : "");
  root.innerHTML = `
    <header class="wx-get-head">
      <p class="wx-eyebrow">${t("eyebrow")}</p>
      <h2 id="${esc(root.id || "apps")}-title">${t("title")} <em>${t("titleEnd")}</em></h2>
      <p class="wx-get-lede">${t("lede")}</p>
    </header>
    <div class="wx-get-grid">
      <article class="wx-get-card" data-dev="android"${mine === "android" ? ' data-mine="1"' : ""}>
        ${badge("android")}
        <div class="wx-get-shot wx-shot-phone" aria-hidden="true">
          <div class="wx-shot-screen"><span class="wx-shot-chip"><i></i>${t("shotLive")}</span>
            <span class="wx-shot-shield"><b></b></span><strong>${t("shotStatus")}</strong><span class="wx-shot-lines"><i></i><i></i><i></i></span></div>
        </div>
        <h3>${t("androidTitle")}</h3>
        <p>${t("androidBody")}</p>
        <p class="wx-get-meta">${t("androidMeta")}</p>
        <a class="wx-get-cta" href="${APK}" rel="noopener" download><span>${t("androidCta")}</span><b aria-hidden="true">↓</b></a>
        ${steps(["a1", "a2", "a3"])}
        <p class="wx-get-note">${t("androidNote")}</p>
      </article>
      <article class="wx-get-card" data-dev="chrome"${mine === "chrome" ? ' data-mine="1"' : ""}>
        ${badge("chrome")}
        <div class="wx-get-shot wx-shot-browser" aria-hidden="true">
          <div class="wx-shot-bar"><i></i><i></i><i></i><span>sbi-kyc-update.example</span></div>
          <div class="wx-shot-stop"><span class="wx-shot-stamp">!</span><strong>${t("shotStop")}</strong><span class="wx-shot-btn">${t("shotBack")}</span></div>
        </div>
        <h3>${t("chromeTitle")}</h3>
        <p>${t("chromeBody")}</p>
        <p class="wx-get-meta">${t("chromeMeta")}</p>
        <a class="wx-get-cta" href="${ZIP}" rel="noopener" download><span>${t("chromeCta")}</span><b aria-hidden="true">↓</b></a>
        ${steps(["c1", "c2", "c3"])}
        <button type="button" class="wx-get-copy" data-copy="chrome://extensions"><span>${t("copy")}</span></button>
        <p class="wx-get-copied" aria-live="polite"></p>
        <p class="wx-get-note">${t("chromeNote")}</p>
      </article>
      <article class="wx-get-card" data-dev="web">
        <div class="wx-get-shot wx-shot-dash" aria-hidden="true">
          <div class="wx-shot-bar"><i></i><i></i><i></i><span>wapas · network</span></div>
          <div class="wx-shot-dashbody"><strong>${t("shotDash")}</strong><span class="wx-shot-devs"><i data-d="p"></i><i data-d="b"></i><i data-d="w"></i></span><small>${t("shotDevices")}</small></div>
        </div>
        <h3>${t("webTitle")}</h3>
        <p>${t("webBody")}</p>
        <p class="wx-get-meta">${t("webMeta")}</p>
        <a class="wx-get-cta wx-get-cta-alt" href="${esc(webHref)}"><span>${t("webCta")}</span><b aria-hidden="true">↗</b></a>
        ${steps(["w1", "w2", "w3"])}
        <p class="wx-get-note">${t("webNote")}</p>
      </article>
    </div>
    <div class="wx-get-pair">
      <div><h3>${t("pairTitle")}</h3><p>${t("pairBody")}</p></div>
      <div class="wx-get-code" aria-label="${t("sample")}"><small>${t("sample")}</small><span>${"K7QP4MZA".split("").map((c, n) => `<b style="--n:${n}">${c}</b>`).join("")}</span></div>
      <div class="wx-get-links" aria-hidden="true"><i data-d="p"></i><span></span><i data-d="w"></i><span></span><i data-d="b"></i></div>
    </div>`;
  const copyBtn = root.querySelector(".wx-get-copy");
  const copyOut = root.querySelector(".wx-get-copied");
  copyBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(copyBtn.dataset.copy);
      copyOut.textContent = L.copied[i];
      copyBtn.classList.add("done");
    } catch {
      copyOut.textContent = L.copyFail[i];
    }
  });
}
