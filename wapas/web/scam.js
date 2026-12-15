// Second-scam check on the landing page. Everything runs here in the browser:
// the pasted message is never sent, stored or logged.
import { checkMessage, MAX_SCAM_TEXT } from "./engine/scam_check.js";

let ctx = null;
let last = "";
const $ = (s) => document.querySelector(s);
const hi = () => ctx?.lang() === "hi";
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const S = {
  "v.scam": ["Strong scam signs", "धोखे के पक्के संकेत"],
  "v.suspicious": ["Some warning signs", "कुछ चेतावनी के संकेत"],
  "v.no_signs": ["No common scam signs found", "आम धोखे के संकेत नहीं मिले"],
  "sub.scam": ["Stop replying. Do not click, pay or call back.", "जवाब देना बंद करें। न क्लिक करें, न पैसे भेजें, न वापस कॉल करें।"],
  "sub.suspicious": ["Be careful. Check with your bank on the number printed on your card.", "सावधान रहें। अपने कार्ड पर छपे नंबर पर बैंक से पूछें।"],
  "sub.no_signs": ["That does not make it safe. Never share an OTP, PIN or CVV, whoever asks.", "इसका मतलब यह नहीं कि यह सुरक्षित है। कोई भी पूछे, OTP, PIN या CVV कभी न बताएं।"],
  "h.why": ["Why", "क्यों"],
  "h.words": ["The words that gave it away", "किन शब्दों से पता चला"],
  "h.do": ["What to do now", "अब क्या करें"],
  "warning": ["This reads like a safety warning, so its scam topics are not counted against it.", "यह एक सावधानी संदेश जैसा लगता है, इसलिए इसमें बताए गए धोखे के विषय नहीं गिने गए।"],
  "empty": ["Paste a message first.", "पहले कोई संदेश चिपकाएं।"],
  "call": ["Call 1930", "1930 पर कॉल करें"],
  "warn": ["Warn family on WhatsApp", "WhatsApp पर परिवार को बताएं"],
  "recover": ["Already lost money? Start recovery", "पैसे जा चुके हैं? रिकवरी शुरू करें"],
  "wa": ["Careful: a message I got has scam signs ({why}). Never share an OTP or PIN with anyone. If money is lost, call 1930 at once.",
    "सावधान: मुझे आए एक संदेश में धोखे के संकेत हैं ({why})। OTP या PIN किसी को न बताएं। पैसे गए हों तो तुरंत 1930 पर कॉल करें।"],

  "r.ask_secret": ["Asks for your OTP, PIN, CVV or password. No bank, police officer or company ever asks for these.", "आपका OTP, PIN, CVV या पासवर्ड मांगता है। कोई बैंक, पुलिस या कंपनी ये कभी नहीं मांगती।"],
  "r.pin_to_receive": ["Asks you to enter your UPI PIN to receive money. A PIN is only ever needed to send money.", "पैसे पाने के लिए UPI PIN डालने को कहता है। PIN सिर्फ़ पैसे भेजने में लगता है।"],
  "r.collect_request": ["Asks you to approve a payment request.", "पेमेंट रिक्वेस्ट मंज़ूर करने को कहता है।"],
  "r.mistake_return": ["Says money was sent to you by mistake. Check your balance in your own bank app first.", "कहता है कि गलती से पैसे भेजे गए। पहले अपने बैंक ऐप में खुद बैलेंस देखें।"],
  "r.remote_app": ["Asks you to share your screen or install a remote-control app like AnyDesk.", "स्क्रीन शेयर करने या AnyDesk जैसा ऐप डालने को कहता है।"],
  "r.install_app": ["Asks you to install an app or a file.", "कोई ऐप या फ़ाइल डालने को कहता है।"],
  "r.police_threat": ["Threatens arrest or a police case. Police never arrest anyone on a video call.", "गिरफ़्तारी या पुलिस केस की धमकी देता है। पुलिस कभी वीडियो कॉल पर गिरफ़्तार नहीं करती।"],
  "r.recovery_offer": ["Promises to get your lost money back. Only your bank, 1930 and the cybercrime portal can do that, and they never charge a fee.", "आपके गए पैसे वापस दिलाने का वादा करता है। यह सिर्फ़ आपका बैंक, 1930 और साइबर क्राइम पोर्टल कर सकते हैं, और वे कोई फ़ीस नहीं लेते।"],
  "r.account_threat": ["Threatens to block your account, card or SIM.", "आपका खाता, कार्ड या सिम बंद करने की धमकी देता है।"],
  "r.bill_threat": ["Threatens to cut your electricity or gas.", "बिजली या गैस काटने की धमकी देता है।"],
  "r.prize": ["Says you won a prize or a lottery you never entered, or offers free money.", "कहता है कि आपने ऐसा इनाम या लॉटरी जीती जिसमें आपने हिस्सा ही नहीं लिया, या मुफ़्त पैसे देने का वादा करता है।"],
  "r.refund_bait": ["Offers a refund, cashback or points behind a link.", "लिंक के पीछे रिफ़ंड, कैशबैक या पॉइंट्स का लालच देता है।"],
  "r.fee_first": ["Asks you to pay a fee before you get something.", "कुछ पाने से पहले फ़ीस भरने को कहता है।"],
  "r.instant_loan": ["Offers a loan approved instantly.", "तुरंत मंज़ूर लोन का लालच देता है।"],
  "r.job_offer": ["Offers easy money for tasks, likes or reviews.", "टास्क, लाइक या रिव्यू के बदले आसान कमाई का लालच देता है।"],
  "r.investment": ["Promises guaranteed or very high returns.", "पक्के या बहुत ज़्यादा मुनाफ़े का वादा करता है।"],
  "r.new_number": ["Claims to be someone you know, on a new number.", "किसी जान-पहचान वाले के नए नंबर से होने का दावा करता है।"],
  "r.mobile_helpline": ["Gives a personal mobile number as a helpline. Banks use the number printed on your card.", "हेल्पलाइन के नाम पर निजी मोबाइल नंबर देता है। बैंक का नंबर आपके कार्ड पर छपा होता है।"],
  "r.chat_handle": ["Moves you to Telegram or WhatsApp.", "आपको Telegram या WhatsApp पर बुलाता है।"],
  "r.secrecy": ["Tells you to keep it secret.", "बात छिपाकर रखने को कहता है।"],
  "r.urgency": ["Rushes you to act right now.", "अभी के अभी कुछ करने की जल्दी मचाता है।"],
  "r.link_lookalike": ["Has a link that imitates a bank or brand but is not its real website.", "ऐसा लिंक है जो बैंक या ब्रांड जैसा दिखता है, पर उसकी असली वेबसाइट नहीं है।"],
  "r.link_ip": ["Has a link made of numbers instead of a website name.", "ऐसा लिंक है जिसमें वेबसाइट के नाम की जगह सिर्फ़ नंबर हैं।"],
  "r.link_punycode": ["Has a link with disguised letters.", "ऐसा लिंक है जिसके अक्षर छिपाए गए हैं।"],
  "r.link_shortener": ["Hides the real website behind a short link.", "छोटे लिंक के पीछे असली वेबसाइट छिपाता है।"],
  "r.link_risky_tld": ["Has a link on a cheap web address that scammers often use.", "ऐसा लिंक है जिसका पता अक्सर ठग इस्तेमाल करते हैं।"],
  "r.link_apk": ["Links to an app file to install from outside the Play Store.", "Play Store के बाहर से ऐप फ़ाइल डालने का लिंक देता है।"],
  "r.link_plain_http": ["Has a link without a secure connection.", "बिना सुरक्षित कनेक्शन वाला लिंक है।"],

  "a.all1": ["Don't reply, click, pay or call back on any number in the message.", "संदेश में दिए किसी नंबर पर जवाब, क्लिक, पेमेंट या कॉल न करें।"],
  "a.all2": ["If you shared anything or paid: call 1930 now and block your card and UPI in your bank app.", "अगर कुछ बताया या पैसे भेजे हैं: अभी 1930 पर कॉल करें और बैंक ऐप में कार्ड और UPI ब्लॉक करें।"],
  "a.otp": ["Hang up. Your bank already has your details and never needs an OTP to help you.", "फ़ोन काट दें। बैंक के पास आपकी जानकारी पहले से है, उसे मदद के लिए OTP नहीं चाहिए।"],
  "a.collect": ["Decline the request. You never enter a PIN to receive money.", "रिक्वेस्ट मना करें। पैसे पाने के लिए कभी PIN नहीं डाला जाता।"],
  "a.remote": ["Uninstall any app they asked you to install, then change your banking passwords.", "उनके कहने पर डाला गया ऐप हटाएं, फिर बैंकिंग पासवर्ड बदलें।"],
  "a.police": ["Hang up. There is no such thing as a digital arrest. Report the number on 1930.", "फ़ोन काट दें। डिजिटल अरेस्ट जैसी कोई चीज़ नहीं होती। नंबर की शिकायत 1930 पर करें।"],
  "a.recovery": ["Never pay to get your own money back. Track your case only with your bank and 1930.", "अपने ही पैसे वापस पाने के लिए कभी पैसे न दें। केस सिर्फ़ बैंक और 1930 से ट्रैक करें।"],
  "a.kyc": ["Your bank never updates KYC through an SMS link. Use the official app or visit the branch.", "बैंक SMS लिंक से KYC अपडेट नहीं करवाता। आधिकारिक ऐप या ब्रांच का इस्तेमाल करें।"],
  "a.bill": ["Pay bills only in the official app or website of your power or gas company.", "बिल सिर्फ़ बिजली या गैस कंपनी के आधिकारिक ऐप या वेबसाइट पर भरें।"],
  "a.prize": ["You cannot win a lottery you never entered. Delete it.", "जिस लॉटरी में हिस्सा नहीं लिया, उसे जीत नहीं सकते। संदेश मिटा दें।"],
  "a.refund": ["Check refunds only inside your bank or shopping app, never through a link.", "रिफ़ंड सिर्फ़ अपने बैंक या शॉपिंग ऐप में देखें, लिंक से नहीं।"],
  "a.fee": ["Never pay a fee to receive money, a parcel or a loan.", "पैसे, पार्सल या लोन पाने के लिए कभी फ़ीस न भरें।"],
  "a.job": ["Real jobs do not ask you to pay or to do paid tasks.", "असली नौकरी में पैसे भरने या पेड टास्क करने को नहीं कहा जाता।"],
  "a.invest": ["No one can guarantee returns. Do not send money.", "कोई पक्का मुनाफ़ा नहीं दे सकता। पैसे न भेजें।"],
  "a.family": ["Call the person on their old number before you send anything.", "कुछ भेजने से पहले उस व्यक्ति को उनके पुराने नंबर पर कॉल करें।"],
  "a.link": ["Don't open the link. Type the official website yourself.", "लिंक न खोलें। आधिकारिक वेबसाइट खुद टाइप करें।"],
};
const SAMPLES = {
  police: ["This is CBI officer Rajesh. Your Aadhaar is linked to a money laundering case. You are under digital arrest. Do not disconnect the video call.",
    "मैं CBI अफ़सर बोल रहा हूँ। मनी लॉन्ड्रिंग केस में आपके नाम का वारंट है। आप डिजिटल अरेस्ट में हैं, वीडियो कॉल मत काटिए।"],
  recovery: ["Cyber cell: we have traced your lost money of Rs 48,000. To get back your fraud money, pay processing fee of Rs 3,500 today.",
    "Aapke fraud wale paise wapas dila denge sir, bas 2000 file charge jama karo. Kisi ko mat batana."],
  bank: ["Rs.2500.00 debited from A/c XX4821 on 07-12-26 to VPA rahul.k@okaxis (UPI Ref No 432198765012). Not you? Call 1800111109 / SMS BLOCK 4821 to 9223008333 -SBI",
    "आपका ओटीपी 663201 है। इसे किसी के साथ साझा न करें। बैंक कभी ओटीपी नहीं मांगता।"],
};
const s = (key, vars = {}) => {
  const pair = S[key];
  const text = pair ? pair[hi() ? 1 : 0] : key;
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
};

function marked(text, hits) {
  let out = "";
  let at = 0;
  for (const h of hits) {
    out += esc(text.slice(at, h.start));
    const level = h.weight >= 50 ? "hi" : h.weight >= 25 ? "mid" : "lo";
    out += `<mark class="sx-${level}" title="${esc(s(`r.${h.rule}`))}">${esc(text.slice(h.start, h.end))}</mark>`;
    at = h.end;
  }
  return out + esc(text.slice(at));
}

export function renderScam() {
  const out = $("#scamOut");
  if (!out || !ctx) return;
  if (!last.trim()) { out.innerHTML = ""; out.hidden = true; return; }
  const r = checkMessage(last);
  const reasons = r.rules.map((id) => s(`r.${id}`));
  const advice = [r.kind ? s(`a.${r.kind}`) : null, s("a.all1"), s("a.all2")].filter(Boolean);
  const flagged = r.verdict !== "no_signs";
  const why = r.rules.slice(0, 2).map((id) => s(`r.${id}`).split(/[.।]/)[0]).join("; ");
  out.hidden = false;
  out.dataset.verdict = r.verdict;
  out.innerHTML = `
    <div class="sx-verdict"><span class="sx-dot" aria-hidden="true"></span><div><p class="sx-title">${esc(s(`v.${r.verdict}`))}</p><p class="sx-sub">${esc(s(`sub.${r.verdict}`))}</p></div></div>
    ${r.warning ? `<p class="sx-note">${esc(s("warning"))}</p>` : ""}
    ${r.hits.length ? `<div class="sx-block"><h3>${esc(s("h.words"))}</h3><p class="sx-msg">${marked(last, r.hits)}</p></div>` : ""}
    ${reasons.length ? `<div class="sx-block"><h3>${esc(s("h.why"))}</h3><ul class="sx-why">${reasons.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    ${flagged ? `<div class="sx-block"><h3>${esc(s("h.do"))}</h3><ul class="sx-do">${advice.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <div class="sx-actions">
      ${flagged ? `<a class="btn btn-primary" href="tel:1930">${esc(s("call"))}</a>
      <a class="btn btn-secondary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(s("wa", { why }))}">${esc(s("warn"))}</a>` : ""}
      <button type="button" class="btn btn-secondary" id="scamRecover">${esc(s("recover"))}</button>
    </div>`;
  out.querySelector("#scamRecover").addEventListener("click", () => ctx.show("intake"));
}

function run() {
  const box = $("#scamText");
  last = String(box?.value || "").slice(0, MAX_SCAM_TEXT);
  const status = $("#scamStatus");
  if (!last.trim()) { if (status) status.textContent = s("empty"); renderScam(); box?.focus(); return; }
  if (status) status.textContent = "";
  renderScam();
}

export function initScam(options) {
  ctx = options;
  const form = $("#scamForm");
  if (!form || form.dataset.bound) return;
  form.dataset.bound = "1";
  form.addEventListener("submit", (e) => { e.preventDefault(); run(); });
  document.querySelectorAll("[data-scam-sample]").forEach((b) => b.addEventListener("click", () => {
    const box = $("#scamText");
    box.value = SAMPLES[b.dataset.scamSample][hi() ? 1 : 0];
    run();
  }));
}
