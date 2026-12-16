// W.A.P.A.S. Network command centre. Talks only to the /v1 API on this origin
// (packages/contracts/NETWORK_API.md). Shows real backend data only: no sample
// numbers, no statistics that the server did not return.

import { renderAppsBand } from "./apps_band.js?v=2";
const TOKEN_KEY = "wapas-net-device";      // {token, account_id, device_id}
const LANG_KEY = "wapas-language";          // shared with the recovery app
const FEED_KEY = "wapas-net-feed";          // last feed response, shown when offline
const PENDING_KEY = "wapas-net-incident";   // incident waiting for a recovery case (see net_link.js)
const LINK_KEY = "wapas-net-link";          // {incident, caseId} saved by the recovery workspace, not yet linked
const POLL_MS = 10000;

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- Strings (English, Hindi) ---------- */
const S = {
  "skip": ["Skip to content", "सामग्री पर जाएं"],
  "brand.network": ["Network", "नेटवर्क"],
  "brand.tagline": ["Collective Protection. Individual Privacy.", "सामूहिक सुरक्षा। व्यक्तिगत निजता।"],
  "nav.recovery": ["Money gone? Start here", "पैसे गए? यहाँ से शुरू करें"],
  "nav.start": ["Start recovery", "रिकवरी शुरू करें"],
  "nav.primary": ["Primary", "मुख्य मेनू"],
  "nav.demo": ["Interactive demo", "इंटरैक्टिव डेमो"],
  "nav.how": ["How it works", "कैसे काम करता है"],
  "nav.network": ["W.A.P.A.S. Network", "W.A.P.A.S. नेटवर्क"],
  "nav.apps": ["Get the apps", "ऐप डाउनलोड करें"],
  "nav.call": ["Call 1930", "1930 पर कॉल करें"],
  "nav.aria": ["Command centre sections", "कमांड सेंटर के भाग"],
  "lang.label": ["Choose language", "भाषा चुनें"],
  "tab.dashboard": ["Dashboard", "डैशबोर्ड"],
  "tab.check": ["Check", "जाँच"],
  "tab.intel": ["Fraud intelligence", "धोखाधड़ी जानकारी"],
  "tab.incidents": ["Incidents", "घटनाएँ"],
  "tab.settings": ["Settings", "सेटिंग्स"],
  "offline.title": ["The W.A.P.A.S. server cannot be reached.", "W.A.P.A.S. सर्वर से संपर्क नहीं हो पा रहा है।"],
  "offline.body": ["Nothing shown here is live until it reconnects. Emergency help does not need it: call 1930 or report at cybercrime.gov.in.",
    "दोबारा जुड़ने तक यहाँ दिखी जानकारी ताज़ा नहीं है। आपातकालीन मदद के लिए इसकी ज़रूरत नहीं: 1930 पर कॉल करें या cybercrime.gov.in पर शिकायत करें।"],
  "offline.retry": ["Try again", "फिर से कोशिश करें"],
  "common.cancel": ["Cancel", "रद्द करें"],
  "common.never": ["never", "कभी नहीं"],
  "common.error": ["Something went wrong: {msg}", "कुछ गलत हुआ: {msg}"],
  "common.signinNeeded": ["Create or pair a network account to use this.", "इसके लिए नेटवर्क खाता बनाएं या इस ब्राउज़र को जोड़ें।"],
  "common.signinLink": ["Join the network", "नेटवर्क से जुड़ें"],

  "nav.home": ["Wapas home", "Wapas मुखपृष्ठ"],
  "welcome.demo": ["Product demo", "डेमो देखें"],
  "welcome.headline": ["Suspicious message?", "संदिग्ध संदेश मिला?"],
  "welcome.headlineEnd": ["Check it first.", "पहले उसे जाँचें।"],
  "welcome.intro": ["Check a message or link, look up known reports, or link your phone and browser to see your alerts in one place.",
    "संदेश या लिंक जाँचें, मौजूदा रिपोर्ट खोजें या अपने फ़ोन और ब्राउज़र को जोड़कर सभी चेतावनियाँ एक जगह देखें।"],
  "welcome.lookup": ["Look up a report", "रिपोर्ट खोजें"],
  "welcome.connect": ["Connect a device", "डिवाइस जोड़ें"],
  "welcome.quick": ["Check a message", "संदेश जाँचें"],
  "welcome.quickHint": ["Rule-based analysis. Works without an account.", "नियम-आधारित जाँच। खाते के बिना भी काम करती है।"],
  "welcome.privacy": ["Leave out passwords, PINs and one-time codes.", "पासवर्ड, PIN और OTP शामिल न करें।"],
  "welcome.run": ["Check message", "संदेश जाँचें"],
  "welcome.sample": ["Use a sample", "नमूना इस्तेमाल करें"],
  "welcome.sampleText": ["Your SBI KYC is expiring. Update now at https://sbi-kyc-update.example/login or your account will be blocked. Share the OTP with our officer.",
    "आपके SBI खाते की KYC समाप्त होने वाली है। https://sbi-kyc-update.example पर अभी अपडेट करें, वरना खाता बंद हो जाएगा। हमारे अधिकारी को OTP बताएँ।"],
  "welcome.access": ["Your devices, one account", "सभी डिवाइस, एक खाता"],
  "welcome.signinNeeded": ["Sign in or pair this browser to open this section.", "यह सेक्शन खोलने के लिए खाता बनाएँ या इस ब्राउज़र को जोड़ें।"],
  "signin.lede": ["Connect this browser, your Android phone and the browser extension to one private account. No name, phone number or email is asked for.",
    "इस ब्राउज़र, अपने Android फ़ोन और ब्राउज़र एक्सटेंशन को एक निजी खाते से जोड़ें। नाम, फ़ोन नंबर या ईमेल नहीं माँगा जाता।"],
  "signin.createTitle": ["New here", "पहली बार"],
  "signin.createBody": ["Creates an account and keeps a device key in this browser only.", "खाता बनाता है और डिवाइस की चाबी सिर्फ़ इसी ब्राउज़र में रखता है।"],
  "signin.label": ["Name for this browser", "इस ब्राउज़र का नाम"],
  "signin.create": ["Create network account", "नेटवर्क खाता बनाएं"],
  "signin.pairTitle": ["Already use W.A.P.A.S. on another device?", "क्या आप दूसरे डिवाइस पर W.A.P.A.S. इस्तेमाल करते हैं?"],
  "signin.pairBody": ["On that device choose “Connect a device” and type the 8-character code here.", "उस डिवाइस पर “डिवाइस जोड़ें” चुनें और 8 अक्षरों का कोड यहाँ लिखें।"],
  "signin.code": ["Pair code", "जोड़ने का कोड"],
  "signin.pair": ["Pair this browser", "यह ब्राउज़र जोड़ें"],
  "flow.kicker": ["How the network works", "नेटवर्क कैसे काम करता है"],
  "flow.title": ["One report.", "एक रिपोर्ट।"],
  "flow.titleEnd": ["Every linked device warned.", "हर जुड़ा डिवाइस सावधान।"],
  "flow.lede": ["When separate people report the same number, link or UPI ID, every linked phone and browser warns before you answer, open or pay.", "जब अलग-अलग लोग एक ही नंबर, लिंक या UPI ID की रिपोर्ट करते हैं, तो हर जुड़ा फ़ोन और ब्राउज़र जवाब देने, खोलने या भुगतान करने से पहले चेतावनी देता है।"],
  "flow.in1": ["A report from a phone", "एक फ़ोन से रिपोर्ट"],
  "flow.in2": ["Another from a browser", "एक ब्राउज़र से दूसरी"],
  "flow.l1": ["Unverified", "असत्यापित"],
  "flow.l1s": ["one account", "एक खाता"],
  "flow.l2": ["Suspicious", "संदिग्ध"],
  "flow.l2s": ["separate accounts · devices warned", "अलग-अलग खाते · डिवाइस सावधान"],
  "flow.l3": ["High risk", "उच्च जोखिम"],
  "flow.l3s": ["three or more accounts", "तीन या अधिक खाते"],
  "flow.o1": ["Phone: reported link", "फ़ोन: रिपोर्ट किया गया लिंक"],
  "flow.o2": ["Chrome: page stopped", "Chrome: पेज रोका गया"],
  "flow.o3": ["Dashboard: new alert", "डैशबोर्ड: नया अलर्ट"],
  "flow.p1": ["Who reported stays private", "रिपोर्ट करने वाला गोपनीय रहता है"],
  "flow.p1b": ["Only the number, link or UPI ID is shared with other devices, never who reported it.", "दूसरे डिवाइस के साथ सिर्फ़ नंबर, लिंक या UPI ID साझा होता है, यह कभी नहीं कि रिपोर्ट किसने की।"],
  "flow.p2": ["One report is not enough", "एक रिपोर्ट काफ़ी नहीं"],
  "flow.p2b": ["A single account’s report stays unverified. Devices are warned only after separate accounts report the same thing.", "एक खाते की रिपोर्ट असत्यापित रहती है। डिवाइस को चेतावनी तभी मिलती है जब अलग-अलग खाते एक ही चीज़ की रिपोर्ट करें।"],
  "flow.p3": ["You stay in control", "नियंत्रण आपके हाथ में"],
  "flow.p3b": ["Withdraw a report, export your data or delete your account and its data whenever you want.", "जब चाहें रिपोर्ट वापस लें, अपना डेटा निर्यात करें या खाता और उसका डेटा मिटाएँ।"],
  "apps.title": ["Get the apps", "ऐप डाउनलोड करें"],
  "apps.body": ["The Android app and the Chrome extension connect to this same network. Both are free downloads from this project's GitHub release.",
    "Android ऐप और Chrome एक्सटेंशन इसी नेटवर्क से जुड़ते हैं। दोनों इस प्रोजेक्ट के GitHub रिलीज़ से मुफ़्त डाउनलोड होते हैं।"],
  "apps.android": ["Download Android app (APK)", "Android ऐप डाउनलोड करें (APK)"],
  "apps.extension": ["Download Chrome extension (.zip)", "Chrome एक्सटेंशन डाउनलोड करें (.zip)"],
  "apps.androidHow": ["Android: needs Android 10 or newer. Open the file on the phone and allow installs from that app when asked. Not on the Play Store yet.",
    "Android: Android 10 या उससे नया फ़ोन चाहिए। फ़ोन पर फ़ाइल खोलें और पूछे जाने पर उस ऐप से इंस्टॉल की अनुमति दें। अभी Play Store पर नहीं है।"],
  "apps.extHow": ["Chrome: unzip the file, open chrome://extensions, turn on Developer mode, choose Load unpacked and pick the unzipped folder. Not on the Chrome Web Store yet.",
    "Chrome: फ़ाइल अनज़िप करें, chrome://extensions खोलें, Developer mode चालू करें, Load unpacked चुनें और अनज़िप किया फ़ोल्डर चुनें। अभी Chrome Web Store पर नहीं है।"],
  "signin.emergency": ["You do not need an account for emergency help. Lost money? Call 1930 or report at cybercrime.gov.in now.",
    "आपातकालीन मदद के लिए खाते की ज़रूरत नहीं। पैसे गए? अभी 1930 पर कॉल करें या cybercrime.gov.in पर शिकायत करें।"],
  "signin.created": ["Network account created for this browser.", "इस ब्राउज़र के लिए नेटवर्क खाता बन गया।"],
  "signin.paired": ["This browser is now connected to your account.", "यह ब्राउज़र अब आपके खाते से जुड़ गया है।"],
  "signin.badCode": ["That code did not work. Codes work once and expire after 10 minutes.", "यह कोड नहीं चला। कोड एक ही बार चलता है और 10 मिनट में खत्म हो जाता है।"],
  "signin.ended": ["This browser was logged out of the network.", "यह ब्राउज़र नेटवर्क से लॉग आउट हो गया।"],

  "dash.title": ["Command centre", "कमांड सेंटर"],
  "dash.protection": ["Protection by device type", "डिवाइस के प्रकार के अनुसार सुरक्षा"],
  "dash.protectionNote": ["Shows which kinds of device are connected to this account and when each was last active.", "दिखाता है कि इस खाते से कौन-से डिवाइस जुड़े हैं और वे आखिरी बार कब सक्रिय थे।"],
  "dash.devices": ["Connected devices", "जुड़े हुए डिवाइस"],
  "dash.connect": ["Connect a device", "डिवाइस जोड़ें"],
  "dash.pairHow": ["Type this code in the W.A.P.A.S. Android app or browser extension. It works once.", "यह कोड W.A.P.A.S. Android ऐप या ब्राउज़र एक्सटेंशन में लिखें। यह एक ही बार चलता है।"],
  "dash.pairExpires": ["Expires", "समाप्ति"],
  "dash.alerts": ["Recent alerts across your devices", "आपके डिवाइसों पर हाल की चेतावनियाँ"],
  "dash.incidents": ["Incidents", "घटनाएँ"],
  "dash.reports": ["Your reports", "आपकी रिपोर्टें"],
  "dash.updated": ["Updated {time}", "{time} पर अपडेट"],
  "dash.noAlerts": ["No alerts yet. Warnings shown on your connected devices will appear here.", "अभी कोई चेतावनी नहीं। जुड़े डिवाइसों पर दिखी चेतावनियाँ यहाँ आएंगी।"],
  "dash.noIncidents": ["No incidents. Create one under Incidents if something happened.", "कोई घटना नहीं। कुछ हुआ हो तो ‘घटनाएँ’ में नई घटना बनाएं।"],
  "dash.noReports": ["You have not reported anything yet.", "आपने अभी तक कुछ रिपोर्ट नहीं किया है।"],
  "dash.connected": ["Connected", "जुड़ा हुआ"],
  "dash.notConnected": ["Not connected", "जुड़ा नहीं"],
  "dash.lastSeen": ["last active {time}", "आखिरी बार सक्रिय {time}"],
  "dash.count": ["{n} device(s)", "{n} डिवाइस"],
  "dash.thisDevice": ["This browser", "यह ब्राउज़र"],
  "dash.revoke": ["Remove", "हटाएं"],
  "dash.revoked": ["Device removed. Its key no longer works.", "डिवाइस हटा दिया गया। उसकी चाबी अब काम नहीं करेगी।"],
  "dash.revokeSure": ["Remove {label}?", "{label} हटाएं?"],
  "dash.withdraw": ["Withdraw", "वापस लें"],
  "dash.withdrawn": ["Report withdrawn.", "रिपोर्ट वापस ले ली गई।"],
  "dash.open": ["Open", "खोलें"],
  "plat.web": ["Website", "वेबसाइट"],
  "plat.android": ["Android app", "Android ऐप"],
  "plat.extension": ["Browser extension", "ब्राउज़र एक्सटेंशन"],
  "alert.warning_shown": ["Warning shown", "चेतावनी दिखाई गई"],
  "alert.report_submitted": ["Report sent", "रिपोर्ट भेजी गई"],
  "alert.incident_created": ["Incident created", "घटना बनाई गई"],
  "alert.network_match": ["Network match", "नेटवर्क में मिलान"],

  "check.title": ["Check a message or link", "संदेश या लिंक जाँचें"],
  "check.lede": ["A rule-based check. The text is sent to the W.A.P.A.S. server to be checked and is not stored.", "नियम-आधारित जाँच। जाँच के लिए टेक्स्ट W.A.P.A.S. सर्वर पर भेजा जाता है और सहेजा नहीं जाता।"],
  "check.what": ["What do you want to check?", "आप क्या जाँचना चाहते हैं?"],
  "check.message": ["Message", "संदेश"],
  "check.url": ["Link (URL)", "लिंक (URL)"],
  "check.inputMessage": ["Paste the message", "संदेश चिपकाएं"],
  "check.inputUrl": ["Paste the link", "लिंक चिपकाएं"],
  "check.run": ["Run rule-based check", "नियम-आधारित जाँच चलाएं"],
  "check.rule": ["Rule-based check", "नियम-आधारित जाँच"],
  "check.risk": ["Warning level", "चेतावनी स्तर"],
  "check.score": ["Rule score {n} of 100 (not a probability)", "नियम स्कोर 100 में {n} (यह संभावना नहीं है)"],
  "check.signals": ["Warning signs found", "मिले चेतावनी संकेत"],
  "check.noSignals": ["No warning signs matched. That does not make it safe.", "कोई चेतावनी संकेत नहीं मिला। इसका मतलब यह नहीं कि यह सुरक्षित है।"],
  "check.indicators": ["Numbers, links and IDs in it, and what the network knows", "इसमें मिले नंबर, लिंक और ID, और नेटवर्क की जानकारी"],
  "check.noIndicators": ["No phone numbers, links or UPI IDs were found in it.", "इसमें कोई फ़ोन नंबर, लिंक या UPI ID नहीं मिला।"],
  "check.advice": ["What to do", "क्या करें"],
  "check.disclaimer": ["Rule-based check. It can miss scams and can flag genuine messages.", "नियम-आधारित जाँच। यह धोखा छोड़ भी सकती है और असली संदेश पर भी चेतावनी दे सकती है।"],
  "check.reportTitle": ["Report to the network", "नेटवर्क को रिपोर्ट करें"],
  "check.reportWhat": ["What to report", "क्या रिपोर्ट करना है"],
  "check.category": ["What kind of scam", "किस तरह का धोखा"],
  "check.note": ["Private note (optional, never shared)", "निजी नोट (वैकल्पिक, कभी साझा नहीं)"],
  "check.send": ["Send report", "रिपोर्ट भेजें"],
  "check.sent": ["Report sent. Status now: {status}.", "रिपोर्ट भेजी गई। अब स्थिति: {status}।"],
  "check.dup": ["You already reported this in the last 24 hours. It was not counted twice.", "आपने इसे पिछले 24 घंटे में रिपोर्ट किया था। इसे दोबारा नहीं गिना गया।"],
  "check.saveTitle": ["Save to an incident", "घटना में सहेजें"],
  "check.saveWhich": ["Incident", "घटना"],
  "check.saveNew": ["New incident from this check", "इस जाँच से नई घटना"],
  "check.save": ["Save as evidence", "सबूत के रूप में सहेजें"],
  "check.saved": ["Saved: the original text and a generated summary of this check.", "सहेजा गया: मूल टेक्स्ट और इस जाँच का बनाया गया सारांश।"],
  "check.nothingToReport": ["Nothing in this check can be reported.", "इस जाँच में रिपोर्ट करने लायक कुछ नहीं है।"],

  "intel.title": ["Fraud intelligence", "धोखाधड़ी जानकारी"],
  "intel.lede": ["What the network knows about a phone number, link, website or UPI ID. Reports are claims from users, not proof.", "किसी फ़ोन नंबर, लिंक, वेबसाइट या UPI ID के बारे में नेटवर्क क्या जानता है। रिपोर्ट उपयोगकर्ताओं के दावे हैं, सबूत नहीं।"],
  "intel.type": ["Type", "प्रकार"],
  "intel.value": ["Value", "मान"],
  "intel.lookup": ["Look up", "खोजें"],
  "intel.feed": ["Network feed", "नेटवर्क फ़ीड"],
  "intel.feedNote": ["Only indicators reported by at least two separate accounts, or verified by the operator, are shared here.", "यहाँ सिर्फ़ वही जानकारी दिखती है जिसे कम से कम दो अलग खातों ने रिपोर्ट किया हो, या संचालक ने सत्यापित किया हो।"],
  "intel.feedEmpty": ["The feed is empty: nothing has reached “Suspicious” or above yet.", "फ़ीड खाली है: अभी कुछ भी “संदिग्ध” या उससे ऊपर नहीं पहुँचा।"],
  "intel.feedAt": ["Generated {time}", "{time} पर बना"],
  "intel.feedCached": ["Saved copy from {time} (server unreachable)", "{time} की सहेजी कॉपी (सर्वर से संपर्क नहीं)"],
  "intel.chain": ["Show scam chain", "धोखे की कड़ी दिखाएं"],
  "intel.chainTitle": ["Linked indicators", "जुड़ी हुई जानकारी"],
  "intel.chainNote": ["Only exact links: reported together in one report, or kept in one incident. Nothing is guessed.", "सिर्फ़ पक्के संबंध: एक ही रिपोर्ट में साथ भेजे गए, या एक ही घटना में रखे गए। कुछ भी अनुमान से नहीं।"],
  "intel.chainEmpty": ["No linked indicators.", "कोई जुड़ी जानकारी नहीं।"],
  "intel.reports": ["{n} report(s) from {k} separate account(s)", "{k} अलग खातों से {n} रिपोर्ट"],
  "intel.count": ["{n} report(s)", "{n} रिपोर्ट"],
  "intel.claims": ["Reports are claims, not proof.", "रिपोर्ट दावे हैं, सबूत नहीं।"],
  "intel.invalid": ["This is not a valid {type}.", "यह मान्य {type} नहीं है।"],
  "intel.first": ["First reported", "पहली रिपोर्ट"],
  "intel.last": ["Last reported", "आखिरी रिपोर्ट"],
  "intel.platforms": ["Reported from", "कहाँ से रिपोर्ट"],
  "intel.categories": ["Reported as", "किस रूप में रिपोर्ट"],
  "intel.evidence": ["{n} time(s)", "{n} बार"],
  "rel.same_report": ["Reported together", "साथ में रिपोर्ट"],
  "rel.same_incident": ["Same incident", "एक ही घटना"],
  "type.phone": ["Phone number", "फ़ोन नंबर"],
  "type.url": ["Link (URL)", "लिंक (URL)"],
  "type.domain": ["Website (domain)", "वेबसाइट (डोमेन)"],
  "type.upi": ["UPI ID", "UPI ID"],
  "type.message_pattern": ["Message pattern", "संदेश का पैटर्न"],
  "type.organization": ["Organisation", "संस्था"],

  "inc.title": ["Incidents and Evidence Capsule", "घटनाएँ और एविडेंस कैप्सूल"],
  "inc.lede": ["Keep proof of what happened in one place. Each item gets a fingerprint (SHA-256) when W.A.P.A.S receives it.", "जो हुआ उसका सबूत एक जगह रखें। W.A.P.A.S को मिलते ही हर चीज़ का फ़िंगरप्रिंट (SHA-256) बनता है।"],
  "inc.new": ["New incident", "नई घटना"],
  "inc.fTitle": ["Short title", "छोटा शीर्षक"],
  "inc.fDesc": ["What happened (optional)", "क्या हुआ (वैकल्पिक)"],
  "inc.fWhen": ["When it happened (optional)", "कब हुआ (वैकल्पिक)"],
  "inc.create": ["Create incident", "घटना बनाएं"],
  "inc.created": ["Incident created.", "घटना बन गई।"],
  "inc.list": ["Your incidents", "आपकी घटनाएँ"],
  "inc.none": ["No incidents yet.", "अभी कोई घटना नहीं।"],
  "inc.pick": ["Choose an incident to see its evidence.", "सबूत देखने के लिए कोई घटना चुनें।"],
  "inc.status": ["Status", "स्थिति"],
  "inc.saveStatus": ["Save status", "स्थिति सहेजें"],
  "inc.statusSaved": ["Status saved.", "स्थिति सहेजी गई।"],
  "inc.evidence": ["Evidence", "सबूत"],
  "inc.noEvidence": ["No evidence yet.", "अभी कोई सबूत नहीं।"],
  "inc.add": ["Add evidence", "सबूत जोड़ें"],
  "inc.kind": ["Kind", "प्रकार"],
  "inc.content": ["Content", "सामग्री"],
  "inc.file": ["Screenshot (PNG, JPEG or WebP, up to 2 MB)", "स्क्रीनशॉट (PNG, JPEG या WebP, 2 MB तक)"],
  "inc.addBtn": ["Add to capsule", "कैप्सूल में जोड़ें"],
  "inc.added": ["Evidence added. SHA-256 recorded.", "सबूत जोड़ा गया। SHA-256 दर्ज हुआ।"],
  "inc.tooBig": ["That file is larger than 2 MB.", "यह फ़ाइल 2 MB से बड़ी है।"],
  "inc.badType": ["Only PNG, JPEG or WebP images.", "सिर्फ़ PNG, JPEG या WebP फ़ोटो।"],
  "inc.view": ["View", "देखें"],
  "inc.hide": ["Hide", "छिपाएं"],
  "inc.delete": ["Delete", "मिटाएं"],
  "inc.deleteSure": ["Delete this permanently?", "इसे हमेशा के लिए मिटाएं?"],
  "inc.deleteYes": ["Yes, delete", "हाँ, मिटाएं"],
  "inc.deleted": ["Deleted.", "मिटा दिया गया।"],
  "inc.export": ["Export Evidence Capsule (JSON)", "एविडेंस कैप्सूल निर्यात करें (JSON)"],
  "inc.exported": ["Evidence Capsule downloaded.", "एविडेंस कैप्सूल डाउनलोड हुआ।"],
  "inc.deleteIncident": ["Delete incident", "घटना मिटाएं"],
  "inc.recovery": ["Start recovery", "रिकवरी शुरू करें"],
  "inc.recoveryNote": ["Opens the recovery workspace. When you save a case there, it is linked to this incident.", "रिकवरी वर्कस्पेस खुलेगा। वहाँ केस सहेजने पर वह इस घटना से जुड़ जाएगा।"],
  "inc.recoveryLinked": ["Linked recovery case", "जुड़ा रिकवरी केस"],
  "inc.origin.original": ["Original (from you)", "मूल (आपसे)"],
  "inc.origin.generated": ["Generated by W.A.P.A.S", "W.A.P.A.S द्वारा बनाया गया"],
  "inc.hashNote": ["The SHA-256 fingerprint shows the item has not changed since W.A.P.A.S received it. It does not prove the incident happened.", "SHA-256 फ़िंगरप्रिंट दिखाता है कि W.A.P.A.S को मिलने के बाद यह बदला नहीं है। यह साबित नहीं करता कि घटना हुई।"],
  "inc.received": ["Received", "प्राप्त"],
  "inc.captured": ["Captured", "लिया गया"],
  "inc.size": ["{n} bytes", "{n} बाइट"],
  "inc.from": ["From", "कहाँ से"],
  "inc.indicators": ["Indicators", "संकेतक"],
  "inc.created_at": ["Created", "बनाया"],
  "inc.occurred": ["Happened", "हुआ"],
  "kind.message_text": ["Message text", "संदेश का टेक्स्ट"],
  "kind.url": ["Link (URL)", "लिंक (URL)"],
  "kind.note": ["Note", "नोट"],
  "kind.screenshot": ["Screenshot", "स्क्रीनशॉट"],
  "kind.transaction_ref": ["Transaction reference", "लेन-देन संदर्भ"],
  "kind.page_metadata": ["Page details", "पेज की जानकारी"],
  "ist.open": ["Open", "खुली"],
  "ist.reported_to_bank": ["Reported to bank", "बैंक को बताया"],
  "ist.reported_to_1930": ["Reported to 1930", "1930 पर बताया"],
  "ist.recovery_in_progress": ["Recovery in progress", "रिकवरी जारी"],
  "ist.closed": ["Closed", "बंद"],

  "set.title": ["Privacy and data", "निजता और डेटा"],
  "set.privacy": ["Privacy choices", "निजता के विकल्प"],
  "set.share": ["Share my reports with the network (your notes are never shared)", "मेरी रिपोर्ट नेटवर्क के साथ साझा करें (आपके नोट कभी साझा नहीं होते)"],
  "set.log": ["Keep a list of warnings shown on my devices, so I see them here", "मेरे डिवाइसों पर दिखी चेतावनियों की सूची रखें, ताकि मैं उन्हें यहाँ देख सकूँ"],
  "set.retention": ["Keep evidence for", "सबूत कितने समय रखें"],
  "set.d30": ["30 days", "30 दिन"],
  "set.d90": ["90 days", "90 दिन"],
  "set.d365": ["365 days", "365 दिन"],
  "set.save": ["Save privacy choices", "निजता विकल्प सहेजें"],
  "set.saved": ["Privacy choices saved.", "निजता विकल्प सहेजे गए।"],
  "set.data": ["Your data", "आपका डेटा"],
  "set.exportBody": ["Download everything W.A.P.A.S stores for this account as a JSON file.", "इस खाते के लिए W.A.P.A.S जो कुछ रखता है, उसे JSON फ़ाइल में डाउनलोड करें।"],
  "set.export": ["Download my data", "मेरा डेटा डाउनलोड करें"],
  "set.exported": ["Your data was downloaded.", "आपका डेटा डाउनलोड हुआ।"],
  "set.logoutBody": ["Log out removes this browser's key. Your account and other devices stay.", "लॉग आउट इस ब्राउज़र की चाबी हटाता है। आपका खाता और दूसरे डिवाइस बने रहते हैं।"],
  "set.logout": ["Log out of this browser", "इस ब्राउज़र से लॉग आउट करें"],
  "set.deleteBody": ["Deleting the account removes all devices, alerts, incidents and evidence, and withdraws your reports. This cannot be undone.", "खाता मिटाने से सभी डिवाइस, चेतावनियाँ, घटनाएँ और सबूत हट जाते हैं, और आपकी रिपोर्टें वापस ले ली जाती हैं। इसे पलटा नहीं जा सकता।"],
  "set.delete": ["Delete my account", "मेरा खाता मिटाएं"],
  "set.deleteSure": ["Delete the account and everything in it?", "खाता और उसमें सब कुछ मिटाएं?"],
  "set.deleteYes": ["Yes, delete everything", "हाँ, सब कुछ मिटाएं"],
  "set.deleted": ["Your network account was deleted.", "आपका नेटवर्क खाता मिटा दिया गया।"],

  "link.done": ["Recovery case linked to your network incident.", "रिकवरी केस आपकी नेटवर्क घटना से जुड़ गया।"],

  "footer.honest": ["W.A.P.A.S. checks are rule-based. They can miss scams and can flag genuine messages. W.A.P.A.S never contacts your bank, blocks a card or files a police report for you.",
    "W.A.P.A.S. की जाँच नियम-आधारित है। यह धोखा छोड़ भी सकती है और असली संदेश पर भी चेतावनी दे सकती है। W.A.P.A.S कभी आपके बैंक से संपर्क नहीं करता, कार्ड ब्लॉक नहीं करता और पुलिस शिकायत दर्ज नहीं करता।"],
  "footer.call": ["Call 1930 (National Cyber Crime Helpline)", "1930 पर कॉल करें (राष्ट्रीय साइबर अपराध हेल्पलाइन)"],
  "footer.portal": ["Report at cybercrime.gov.in", "cybercrime.gov.in पर शिकायत करें"],
};
// Status and level wording from packages/design-tokens/tokens.json (risk.status / risk.level).
const STATUS = {
  unknown: ["Unknown", "अज्ञात", "?"],
  no_known_reports: ["No known reports — this does not mean it is safe", "कोई रिपोर्ट नहीं — इसका मतलब यह नहीं कि यह सुरक्षित है", "i"],
  unverified_report: ["Unverified report", "असत्यापित रिपोर्ट", "⚑"],
  suspicious: ["Suspicious", "संदिग्ध", "!"],
  high_risk: ["High risk", "उच्च जोखिम", "‼"],
  verified_malicious: ["Verified malicious", "सत्यापित धोखाधड़ी", "⛔"],
};
const LEVEL = {
  none_found: ["No warning signs found", "कोई चेतावनी संकेत नहीं मिला", "i"],
  low: ["Low", "कम", "i"],
  medium: ["Medium", "मध्यम", "!"],
  high: ["High", "उच्च", "‼"],
};
const CATEGORY = {
  phishing: ["Phishing (fake link or site)", "फ़िशिंग (नकली लिंक या साइट)"],
  payment_fraud: ["Payment fraud", "भुगतान धोखाधड़ी"],
  impersonation: ["Pretending to be someone", "किसी और होने का दिखावा"],
  fake_kyc: ["Fake KYC update", "नकली KYC अपडेट"],
  digital_arrest: ["“Digital arrest” threat", "“डिजिटल अरेस्ट” धमकी"],
  job_investment: ["Job or investment scam", "नौकरी या निवेश धोखा"],
  otp_request: ["Asked for OTP or PIN", "OTP या PIN माँगा"],
  other: ["Other", "अन्य"],
  not_scam: ["Not a scam (dispute)", "धोखा नहीं (आपत्ति)"],
};
const INCIDENT_STATUSES = ["open", "reported_to_bank", "reported_to_1930", "recovery_in_progress", "closed"];
const EVIDENCE_KINDS = ["message_text", "url", "note", "screenshot", "transaction_ref"];
const PLATFORMS = ["web", "android", "extension"];

/* ---------- State ---------- */
const state = {
  lang: "en",
  session: null,        // {token, account_id, device_id}
  privacy: null,
  devices: [],
  incidents: [],
  lastCheck: null,      // {kind, input, assessment, reportKey}
  openIncident: null,   // incident id shown in detail
  offline: false,
  pollTimer: null,
};

const hi = () => state.lang === "hi";
function t(key, vars = {}) {
  const pair = S[key];
  let out = pair ? (hi() ? pair[1] : pair[0]) : key;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}
const pick = (table, key) => { const row = table[key]; return row ? (hi() ? row[1] : row[0]) : String(key ?? ""); };
const plat = (p) => (S[`plat.${p}`] ? t(`plat.${p}`) : esc(p));
function when(iso) {
  if (!iso) return t("common.never");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return new Intl.DateTimeFormat(hi() ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short" }).format(d);
}
function statusBadge(status) {
  const s = STATUS[status] ? status : "unknown";
  return `<span class="net-badge" data-status="${esc(s)}" style="color:var(--s-${s}-fg);background:var(--s-${s}-bg)"><i class="net-icon" aria-hidden="true">${STATUS[s][2]}</i>${esc(pick(STATUS, s))}</span>`;
}
function levelBadge(level) {
  const l = LEVEL[level] ? level : "none_found";
  return `<span class="net-badge" data-level="${esc(l)}" style="color:var(--l-${l}-fg);background:var(--l-${l}-bg)"><i class="net-icon" aria-hidden="true">${LEVEL[l][2]}</i>${esc(pick(LEVEL, l))}</span>`;
}

/* ---------- API ---------- */
class ApiError extends Error {
  constructor(status, code, message) { super(message || code || `HTTP ${status}`); this.status = status; this.code = code; }
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

async function api(path, { method = "GET", body, auth = true, idem } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (auth && state.session) headers.authorization = `Bearer ${state.session.token}`;
  if (idem) headers["idempotency-key"] = idem;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    setOffline(true);
    throw new ApiError(0, "unreachable", t("offline.title"));
  }
  // A 5xx means the network service is not available; any other answer means it is reachable.
  setOffline(res.status >= 500);
  let data = null;
  if (res.status !== 204) {
    try { data = await res.json(); } catch { data = null; }
  }
  if (res.status === 401 && auth && state.session) {
    endSession(t("signin.ended"));
    throw new ApiError(401, "unauthorized", t("signin.ended"));
  }
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, typeof e === "object" ? e?.code : undefined, typeof e === "string" ? e : e?.message);
  }
  return data ?? {};
}
let apiUpCache = null;
async function isApiUp() {
  if (apiUpCache !== null) return apiUpCache;
  try { const r = await fetch("health"); apiUpCache = r.ok; } catch { apiUpCache = false; }
  return apiUpCache;
}

function setOffline(on) {
  state.offline = on;
  $("#netOffline").hidden = !on;
}

/* ---------- UI helpers ---------- */
let toastTimer = null;
function toast(msg) {
  const el = $("#netToast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 4000);
}
function showError(err) {
  if (err?.status === 401) return;
  if (err?.status === 0) { toast(t("offline.title")); return; }
  toast(t("common.error", { msg: err?.message || String(err) }));
}
async function busy(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (err) { showError(err); return undefined; } finally { if (btn) btn.disabled = false; }
}
function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const empty = (msg) => `<li class="net-empty">${esc(msg)}</li>`;
const signinHint = () => `<p class="net-muted">${esc(t("common.signinNeeded"))} <a href="#dashboard">${esc(t("common.signinLink"))}</a></p>`;

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.body.classList.toggle("hi", hi());
  $$("[data-n]").forEach((el) => { el.textContent = t(el.dataset.n); });
  $$("[data-n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.nAria)));
  $("#netLang").value = state.lang;
  $$("[data-apps-band]").forEach((el) => renderAppsBand(el, state.lang, { webHref: el.dataset.webHref || "#network-access" }));
  syncCheckLabel();
}

/* ---------- Session ---------- */
function loadSession() {
  try {
    const v = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    state.session = v && typeof v.token === "string" ? v : null;
  } catch { state.session = null; }
}
function saveSession(out) {
  state.session = { token: out.device_token, account_id: out.account_id, device_id: out.device_id };
  try { localStorage.setItem(TOKEN_KEY, JSON.stringify(state.session)); } catch { /* storage unavailable */ }
}
function endSession(msg) {
  state.session = null; state.privacy = null; state.devices = []; state.incidents = []; state.openIncident = null;
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  stopPolling();
  if (msg) toast(msg);
  route();
}

async function createAccount(btn) {
  const label = $("#deviceLabel").value.trim() || "Web browser";
  await busy(btn, async () => {
    const out = await api("v1/accounts", { method: "POST", auth: false, body: { device: { platform: "web", label } } });
    saveSession(out);
    toast(t("signin.created"));
    await afterSignIn();
  });
}
async function pairBrowser(event) {
  event.preventDefault();
  const code = $("#pairCode").value.trim().toUpperCase();
  const btn = event.submitter;
  await busy(btn, async () => {
    try {
      const out = await api("v1/devices/pair", { method: "POST", auth: false,
        body: { code, device: { platform: "web", label: $("#deviceLabel").value.trim() || "Web browser" } } });
      saveSession(out);
      $("#pairCode").value = "";
      toast(t("signin.paired"));
      await afterSignIn();
    } catch (err) {
      if (err.status && err.status < 500) toast(t("signin.badCode")); else throw err;
    }
  });
}
async function afterSignIn() {
  await linkPendingIncident();
  if (!location.hash || location.hash === "#dashboard") route(); else location.hash = "#dashboard";
}

/* ---------- Routing ---------- */
const AUTH_TABS = new Set(["dashboard", "incidents", "settings"]);
function currentTab() {
  const h = location.hash.slice(1);
  return ["dashboard", "check", "intel", "incidents", "settings"].includes(h) ? h : "dashboard";
}
function route() {
  const tab = currentTab();
  $$(".net-tabs a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const needsSignIn = AUTH_TABS.has(tab) && !state.session;
  $$(".net-panel").forEach((p) => { p.hidden = true; });
  const panel = needsSignIn ? $("#panel-signin") : $(`#panel-${tab}`);
  $("#signinNeeded").hidden = !needsSignIn || !["#dashboard", "#incidents", "#settings"].includes(location.hash);
  // Preserve the downloads link shared by existing releases.
  if (location.hash === "#apps") {
    $("#signinNeeded").hidden = true;
    requestAnimationFrame(() => { const c = $(".net-apps", panel); if (c) c.scrollIntoView({ block: "start" }); });
  }
  panel.hidden = false;
  if (state.session && tab === "dashboard") { void loadDashboard(); startPolling(); } else stopPolling();
  if (state.session && tab === "incidents") void loadIncidents();
  if (state.session && tab === "settings") void loadPrivacy();
  if (tab === "intel") void loadFeed();
  if (tab === "check") renderCheck();
}

/* ---------- Dashboard ---------- */
async function loadDashboard() {
  await Promise.all([loadDevices(), loadAlerts(), loadDashIncidents(), loadReports()]);
}
async function loadDevices() {
  try {
    const out = await api("v1/devices");
    state.devices = out.devices || [];
  } catch (err) { if (err.status !== 401) showError(err); return; }
  renderDevices();
}
function renderDevices() {
  const list = $("#deviceList");
  list.innerHTML = state.devices.length ? state.devices.map((d) => `
    <li>
      <div class="net-item-main"><strong>${esc(d.label || plat(d.platform))}</strong>
        ${d.current ? `<span class="net-badge net-badge-ok">${esc(t("dash.thisDevice"))}</span>` : ""}<br>
        <span class="net-muted">${esc(plat(d.platform))} · ${esc(t("dash.lastSeen", { time: when(d.last_seen_at) }))}</span></div>
      ${d.current
        ? `<button type="button" class="net-btn net-btn-small" data-logout>${esc(t("set.logout"))}</button>`
        : `<button type="button" class="net-btn net-btn-small" data-revoke="${esc(d.device_id)}" aria-label="${esc(t("dash.revoke"))}: ${esc(d.label || d.platform)}">${esc(t("dash.revoke"))}</button>`}
    </li>`).join("") : empty("—");
  $("#protectionList").innerHTML = PLATFORMS.map((p) => {
    const ds = state.devices.filter((d) => d.platform === p);
    const latest = ds.map((d) => d.last_seen_at || d.created_at).filter(Boolean).sort().pop();
    return `<li data-platform="${p}"><div class="net-item-main"><strong>${esc(plat(p))}</strong><br>
      <span class="net-muted">${ds.length ? `${esc(t("dash.count", { n: ds.length }))} · ${esc(t("dash.lastSeen", { time: when(latest) }))}` : ""}</span></div>
      ${ds.length ? `<span class="net-badge net-badge-ok"><i class="net-icon" aria-hidden="true">✓</i>${esc(t("dash.connected"))}</span>`
        : `<span class="net-badge net-badge-quiet">${esc(t("dash.notConnected"))}</span>`}</li>`;
  }).join("");
}
async function revokeDevice(btn, id) {
  const dev = state.devices.find((d) => d.device_id === id);
  // In-page confirmation: the button turns into a confirm step.
  if (btn.dataset.confirm !== "1") {
    btn.dataset.confirm = "1";
    btn.textContent = t("dash.revokeSure", { label: dev?.label || plat(dev?.platform) });
    btn.classList.add("net-btn-danger");
    return;
  }
  await busy(btn, async () => {
    await api(`v1/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
    toast(t("dash.revoked"));
    await loadDevices();
  });
}
async function logout(btn) {
  if (!state.session) return;
  await busy(btn, async () => {
    try { await api(`v1/devices/${encodeURIComponent(state.session.device_id)}`, { method: "DELETE" }); }
    catch (err) { if (err.status !== 401 && err.status !== 404) throw err; }
    endSession(t("signin.ended"));
  });
}
async function makePairCode(btn) {
  await busy(btn, async () => {
    const out = await api("v1/devices/pair-codes", { method: "POST", body: {} });
    $("#pairCodeValue").textContent = out.code;
    $("#pairCodeExpiry").dateTime = out.expires_at || "";
    $("#pairCodeExpiry").textContent = when(out.expires_at);
    $("#pairCodeBox").hidden = false;
  });
}
async function loadAlerts() {
  if (!state.session) return;
  let out;
  try { out = await api("v1/alerts?limit=20"); } catch (err) { if (err.status !== 401) $("#alertsUpdated").textContent = ""; return; }
  const alerts = out.alerts || [];
  $("#alertList").innerHTML = alerts.length ? alerts.map((a) => `
    <li data-alert="${esc(a.alert_id)}">
      <div class="net-item-main"><strong>${esc(S[`alert.${a.kind}`] ? t(`alert.${a.kind}`) : a.kind)}</strong>${a.title ? ` <span lang="en">${esc(a.title)}</span>` : ""}<br>
        <span class="net-muted">${a.platform ? `${esc(plat(a.platform))} · ` : ""}${esc(when(a.created_at))}</span>
        ${a.indicator?.value ? `<br><span class="net-mono">${esc(a.indicator.value)}</span>` : ""}</div>
      ${a.risk_level ? levelBadge(a.risk_level) : ""}
    </li>`).join("") : empty(t("dash.noAlerts"));
  $("#alertsUpdated").textContent = t("dash.updated", { time: when(new Date().toISOString()) });
}
async function loadDashIncidents() {
  try { state.incidents = (await api("v1/incidents")).incidents || []; } catch { return; }
  $("#dashIncidentList").innerHTML = state.incidents.length ? state.incidents.slice(0, 5).map((i) => `
    <li><div class="net-item-main"><strong>${esc(i.title)}</strong><br>
      <span class="net-muted">${esc(pick(istTable, i.status))} · ${esc(when(i.updated_at || i.created_at))}</span></div>
      <a class="net-btn net-btn-small" href="#incidents" data-open-incident="${esc(i.incident_id)}">${esc(t("dash.open"))}</a></li>`).join("")
    : empty(t("dash.noIncidents"));
}
async function loadReports() {
  let out;
  try { out = await api("v1/reports"); } catch { return; }
  const reports = out.reports || [];
  $("#reportList").innerHTML = reports.length ? reports.map((r) => {
    const ind = r.indicator || {};
    const status = r.indicator_status?.status || r.status;
    return `<li data-report="${esc(r.report_id)}"><div class="net-item-main"><span class="net-mono">${esc(ind.value)}</span><br>
      <span class="net-muted">${esc(pick(typeTable, ind.type))} · ${esc(pick(CATEGORY, r.category))} · ${esc(when(r.created_at))}</span></div>
      ${status ? statusBadge(status) : ""}
      <button type="button" class="net-btn net-btn-small" data-withdraw="${esc(r.report_id)}">${esc(t("dash.withdraw"))}</button></li>`;
  }).join("") : empty(t("dash.noReports"));
}
const istTable = Object.fromEntries(INCIDENT_STATUSES.map((s) => [s, S[`ist.${s}`]]));
const typeTable = Object.fromEntries(Object.keys(S).filter((k) => k.startsWith("type.")).map((k) => [k.slice(5), S[k]]));

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => {
    if (document.hidden || !state.session || currentTab() !== "dashboard") return;
    void loadAlerts();
  }, POLL_MS);
}
function stopPolling() { if (state.pollTimer) clearInterval(state.pollTimer); state.pollTimer = null; }

/* ---------- Check ---------- */
function checkKind() { return $("input[name=checkKind]:checked").value; }
function syncCheckLabel() {
  const url = checkKind() === "url";
  const label = $("#checkInputLabel");
  label.dataset.n = url ? "check.inputUrl" : "check.inputMessage";
  label.textContent = t(label.dataset.n);
  $("#checkInput").rows = url ? 2 : 5;
}
async function runCheck(event) {
  event.preventDefault();
  const kind = checkKind();
  const input = $("#checkInput").value.trim();
  if (!input) return;
  await busy(event.submitter, async () => {
    const assessment = kind === "url"
      ? await api("v1/analyze/url", { method: "POST", auth: false, body: { url: input } })
      : await api("v1/analyze/message", { method: "POST", auth: false, body: { text: input, lang: state.lang } });
    state.lastCheck = { kind, input, assessment, reportKey: uuid(), saveKey: uuid() };
    renderCheck();
    $("#checkResult").focus?.();
  });
}
function reportableIndicators(a) {
  return (a?.indicators || []).filter((i) => ["phone", "url", "domain", "upi"].includes(i.type) && i.value);
}
function indicatorRow(i) {
  const n = i.report_count ?? 0;
  return `<li data-indicator="${esc(i.type)}:${esc(i.value)}"><div class="net-item-main"><span class="net-mono">${esc(i.value)}</span><br>
    <span class="net-muted">${esc(pick(typeTable, i.type))}${n ? ` · ${esc(t("intel.reports", { n, k: i.independent_reporters ?? n }))}` : ""}</span></div>
    ${statusBadge(i.status)}</li>`;
}
function renderCheck() {
  const box = $("#checkResult");
  const c = state.lastCheck;
  if (!c) { box.innerHTML = ""; return; }
  const a = c.assessment;
  const signals = a.signals || [];
  const indicators = a.indicators || [];
  const advice = (hi() && a.advice_hi?.length ? a.advice_hi : a.advice) || [];
  const reportable = reportableIndicators(a);
  box.innerHTML = `
    <section class="net-card" aria-labelledby="checkResTitle" tabindex="-1">
      <div class="net-result-head">
        <span class="net-label-rule">${esc(t("check.rule"))}</span>
        <h2 id="checkResTitle" class="sr-only">${esc(t("check.risk"))}</h2>
        <span>${esc(t("check.risk"))}:</span> ${levelBadge(a.risk?.level)}
        <span class="net-muted">${esc(t("check.score", { n: a.risk?.score ?? 0 }))}</span>
      </div>
      <div class="net-meter" aria-hidden="true" data-meter="${esc(a.risk?.level || "")}"><span style="--v:${Math.max(0, Math.min(100, Number(a.risk?.score) || 0))}"></span></div>
      <h3>${esc(t("check.signals"))}</h3>
      ${signals.length ? `<ul class="net-signals">${signals.map((s) => `<li data-signal="${esc(s.id)}">${esc(hi() && s.label_hi ? s.label_hi : s.label)}${s.excerpt ? `<span class="net-excerpt">“${esc(s.excerpt)}”</span>` : ""}</li>`).join("")}</ul>`
        : `<p>${esc(t("check.noSignals"))}</p>`}
      <h3>${esc(t("check.indicators"))}</h3>
      ${indicators.length ? `<ul class="net-list">${indicators.map(indicatorRow).join("")}</ul>` : `<p class="net-muted">${esc(t("check.noIndicators"))}</p>`}
      ${advice.length ? `<h3>${esc(t("check.advice"))}</h3><ul class="net-signals">${advice.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <p class="net-muted">${esc(hi() ? (a.disclaimer_hi || t("check.disclaimer")) : (a.disclaimer || t("check.disclaimer")))}</p>
    </section>
    <form class="net-card" id="reportForm" aria-labelledby="reportTitle">
      <h2 id="reportTitle">${esc(t("check.reportTitle"))}</h2>
      ${!state.session ? signinHint() : reportable.length ? `
        <label for="reportIndicator">${esc(t("check.reportWhat"))}</label>
        <select id="reportIndicator" class="net-select">${reportable.map((i, n) => `<option value="${n}">${esc(pick(typeTable, i.type))}: ${esc(i.value)}</option>`).join("")}</select>
        <label for="reportCategory">${esc(t("check.category"))}</label>
        <select id="reportCategory" class="net-select">${Object.keys(CATEGORY).map((k) => `<option value="${k}">${esc(pick(CATEGORY, k))}</option>`).join("")}</select>
        <label for="reportNote">${esc(t("check.note"))}</label>
        <input id="reportNote" class="net-input" type="text" maxlength="500">
        <button type="submit" class="net-btn net-btn-primary">${esc(t("check.send"))}</button>
        <div id="reportResult" aria-live="polite"></div>` : `<p class="net-muted">${esc(t("check.nothingToReport"))}</p>`}
    </form>
    ${state.session ? `<form class="net-card" id="saveEvidenceForm" aria-labelledby="saveTitle">
      <h2 id="saveTitle">${esc(t("check.saveTitle"))}</h2>
      <label for="saveIncident">${esc(t("check.saveWhich"))}</label>
      <select id="saveIncident" class="net-select"><option value="">${esc(t("check.saveNew"))}</option>
        ${state.incidents.map((i) => `<option value="${esc(i.incident_id)}">${esc(i.title)}</option>`).join("")}</select>
      <button type="submit" class="net-btn">${esc(t("check.save"))}</button>
    </form>` : ""}`;
  const cat = $("#reportCategory");
  if (cat) cat.value = guessCategory(a);
  if (state.session && !state.incidents.length) {
    void api("v1/incidents").then((out) => {
      state.incidents = out.incidents || [];
      const sel = $("#saveIncident");
      if (sel) sel.insertAdjacentHTML("beforeend", state.incidents.map((i) => `<option value="${esc(i.incident_id)}">${esc(i.title)}</option>`).join(""));
    }).catch(() => {});
  }
}
function guessCategory(a) {
  const ids = (a.signals || []).map((s) => s.id).join(" ");
  if (/kyc/.test(ids)) return "fake_kyc";
  if (/otp|pin|secret/.test(ids)) return "otp_request";
  if (/arrest|police/.test(ids)) return "digital_arrest";
  if (/job|invest/.test(ids)) return "job_investment";
  return "phishing";
}
async function sendReport(event) {
  event.preventDefault();
  const c = state.lastCheck;
  const reportable = reportableIndicators(c.assessment);
  const chosen = reportable[Number($("#reportIndicator").value)];
  const related = reportable.filter((i) => i !== chosen).map((i) => ({ type: i.type, value: i.value }));
  const note = $("#reportNote").value.trim();
  const body = { indicator: { type: chosen.type, value: chosen.value }, category: $("#reportCategory").value, source_platform: "web" };
  if (note) body.note = note;
  if (related.length) body.related = related;
  await busy(event.submitter, async () => {
    // One key per (check, indicator): pressing twice never files twice.
    const out = await api("v1/reports", { method: "POST", body, idem: `${c.reportKey}-${$("#reportIndicator").value}` });
    const st = out.indicator_status?.status;
    const msg = out.duplicate ? t("check.dup") : t("check.sent", { status: pick(STATUS, st) });
    $("#reportResult").innerHTML = `<p>${esc(msg)}</p>${st ? statusBadge(st) : ""}`;
    toast(msg);
    if (st) {
      const row = $$("[data-indicator]").find((li) => li.dataset.indicator === `${chosen.type}:${chosen.value}`);
      if (row) row.outerHTML = indicatorRow({ ...chosen, ...out.indicator_status, ...out.indicator_status.indicator });
    }
  });
}
async function saveCheckAsEvidence(event) {
  event.preventDefault();
  const c = state.lastCheck;
  const a = c.assessment;
  await busy(event.submitter, async () => {
    let id = $("#saveIncident").value;
    if (!id) {
      const title = (c.kind === "url" ? c.input : c.input.slice(0, 60)) || "Checked message";
      const inc = await api("v1/incidents", { method: "POST", idem: `${c.saveKey}-inc`, body: {
        title: title.slice(0, 200), source_platform: "web",
        indicators: reportableIndicators(a).map((i) => ({ type: i.type, value: i.value })),
      } });
      id = inc.incident_id;
      state.incidents.unshift(inc);
    }
    await api(`v1/incidents/${encodeURIComponent(id)}/evidence`, { method: "POST", idem: `${c.saveKey}-orig`, body: {
      kind: c.kind === "url" ? "url" : "message_text", origin: "original", content: c.input, source_platform: "web",
      captured_at: new Date().toISOString(),
    } });
    const summary = [
      `Rule-based check (${a.engine || "deterministic-rules"} ${a.engine_version || ""}).`.trim(),
      `Warning level: ${LEVEL[a.risk?.level]?.[0] || a.risk?.level} (rule score ${a.risk?.score ?? 0}/100, not a probability).`,
      ...(a.signals || []).map((s) => `- ${s.label}`),
      ...(a.indicators || []).map((i) => `- ${i.type} ${i.value}: ${STATUS[i.status]?.[0] || i.status}`),
      a.disclaimer || S["check.disclaimer"][0],
    ].join("\n");
    await api(`v1/incidents/${encodeURIComponent(id)}/evidence`, { method: "POST", idem: `${c.saveKey}-gen`, body: {
      kind: "note", origin: "generated", content: summary, source_platform: "web",
    } });
    c.saveKey = uuid();
    toast(t("check.saved"));
    state.openIncident = id;
    location.hash = "#incidents";
  });
}

/* ---------- Fraud intelligence ---------- */
function statusCard(s, { chain = true } = {}) {
  const ind = s.indicator || {};
  const typeName = pick(typeTable, ind.type);
  let explanation = s.explanation || "";
  if (hi()) {
    explanation = s.valid === false ? t("intel.invalid", { type: typeName })
      : s.report_count ? `${t("intel.reports", { n: s.report_count, k: s.independent_reporters ?? s.report_count })}। ${t("intel.claims")}`
      : pick(STATUS, s.status);
  } else if (s.valid === false && !explanation) explanation = t("intel.invalid", { type: typeName });
  const meta = [];
  if (s.report_count) meta.push([t("intel.reports", { n: s.report_count, k: s.independent_reporters ?? s.report_count }), ""]);
  if (s.first_reported_at) meta.push([t("intel.first"), when(s.first_reported_at)]);
  if (s.last_reported_at) meta.push([t("intel.last"), when(s.last_reported_at)]);
  if (s.platforms?.length) meta.push([t("intel.platforms"), s.platforms.map(plat).join(", ")]);
  if (s.categories?.length) meta.push([t("intel.categories"), s.categories.map((c) => pick(CATEGORY, c)).join(", ")]);
  return `<section class="net-card" data-lookup-status="${esc(s.status)}">
    <div class="net-result-head"><span class="net-mono">${esc(ind.value)}</span> <span class="net-muted">${esc(typeName)}</span> ${statusBadge(s.status)}</div>
    ${explanation ? `<p>${esc(explanation)}</p>` : ""}
    ${meta.length ? `<dl class="net-kv">${meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    ${chain && s.valid !== false ? (state.session
      ? `<button type="button" class="net-btn" data-chain-type="${esc(ind.type)}" data-chain-value="${esc(ind.value)}">${esc(t("intel.chain"))}</button><div class="net-chain" aria-live="polite"></div>`
      : signinHint()) : ""}
  </section>`;
}
async function lookup(event) {
  event.preventDefault();
  const type = $("#lookupType").value;
  const value = $("#lookupValue").value.trim();
  if (!value) return;
  await busy(event.submitter, async () => {
    const s = await api(`v1/indicators/lookup?type=${encodeURIComponent(type)}&value=${encodeURIComponent(value)}`);
    $("#lookupResult").innerHTML = statusCard(s);
  });
}
async function showChain(btn) {
  const box = btn.nextElementSibling;
  await busy(btn, async () => {
    const out = await api(`v1/intel/chains?type=${encodeURIComponent(btn.dataset.chainType)}&value=${encodeURIComponent(btn.dataset.chainValue)}`);
    const links = out.links || [];
    box.innerHTML = `<h3>${esc(t("intel.chainTitle"))}</h3><p class="net-muted">${esc(t("intel.chainNote"))}</p>
      <ul class="net-list">${links.length ? links.map((l) => `<li><div class="net-item-main"><span class="net-mono">${esc(l.value)}</span><br>
        <span class="net-muted">${esc(pick(typeTable, l.type))} · ${esc(S[`rel.${l.relation}`] ? t(`rel.${l.relation}`) : l.relation)} · ${esc(t("intel.evidence", { n: l.evidence_count ?? 1 }))}</span></div>
        ${statusBadge(l.status)}</li>`).join("") : empty(t("intel.chainEmpty"))}</ul>`;
  });
}
function renderFeed(feed, cached) {
  const items = feed.indicators || [];
  $("#feedGenerated").textContent = cached ? t("intel.feedCached", { time: when(feed.generated_at) }) : t("intel.feedAt", { time: when(feed.generated_at) });
  $("#feedList").innerHTML = items.length ? items.map((i) => `<li><div class="net-item-main"><span class="net-mono">${esc(i.value)}</span><br>
    <span class="net-muted">${esc(pick(typeTable, i.type))} · ${esc(t("intel.count", { n: i.report_count ?? 0 }))} · ${esc(when(i.updated_at))}</span></div>
    ${statusBadge(i.status)}</li>`).join("") : empty(t("intel.feedEmpty"));
}
async function loadFeed() {
  if (!state.session) {
    $("#feedGenerated").textContent = "";
    $("#feedList").innerHTML = `<li>${signinHint()}</li>`;
    return;
  }
  try {
    const feed = await api("v1/intel/feed");
    try { localStorage.setItem(FEED_KEY, JSON.stringify(feed)); } catch { /* storage unavailable */ }
    renderFeed(feed, false);
  } catch (err) {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(FEED_KEY) || "null"); } catch { cached = null; }
    if (cached && err.status === 0) renderFeed(cached, true);
    else if (err.status !== 401) showError(err);
  }
}

/* ---------- Incidents ---------- */
async function loadIncidents() {
  try { state.incidents = (await api("v1/incidents")).incidents || []; } catch (err) { showError(err); return; }
  $("#incidentList").innerHTML = state.incidents.length ? state.incidents.map((i) => `
    <li><div class="net-item-main"><strong>${esc(i.title)}</strong><br>
      <span class="net-muted">${esc(pick(istTable, i.status))} · ${esc(t("inc.evidence"))}: ${esc(i.evidence_count ?? 0)}</span></div>
      <button type="button" class="net-btn net-btn-small" data-open-incident="${esc(i.incident_id)}" ${state.openIncident === i.incident_id ? 'aria-current="true"' : ""}>${esc(t("dash.open"))}</button></li>`).join("")
    : empty(t("inc.none"));
  if (state.openIncident) await openIncident(state.openIncident, false);
  else $("#incidentDetail").innerHTML = `<p class="net-muted">${esc(t("inc.pick"))}</p>`;
}
async function createIncident(event) {
  event.preventDefault();
  const title = $("#incTitleInput").value.trim();
  if (!title) return;
  const body = { title, source_platform: "web" };
  const desc = $("#incDesc").value.trim();
  if (desc) body.description = desc;
  const whenVal = $("#incWhen").value;
  if (whenVal) body.occurred_at = new Date(whenVal).toISOString().replace(/\.\d{3}Z$/, "Z");
  const form = event.target;
  form.dataset.key ||= uuid();
  await busy(event.submitter, async () => {
    const inc = await api("v1/incidents", { method: "POST", body, idem: form.dataset.key });
    delete form.dataset.key;
    form.reset();
    toast(t("inc.created"));
    state.openIncident = inc.incident_id;
    await loadIncidents();
  });
}
async function openIncident(id, focus = true) {
  state.openIncident = id;
  const box = $("#incidentDetail");
  let inc;
  try { inc = await api(`v1/incidents/${encodeURIComponent(id)}`); } catch (err) {
    if (err.status === 404) { state.openIncident = null; box.innerHTML = `<p class="net-muted">${esc(t("inc.pick"))}</p>`; }
    else showError(err);
    return;
  }
  const evidence = inc.evidence || [];
  box.innerHTML = `
    <h2 data-incident-title>${esc(inc.title)}</h2>
    ${inc.description ? `<p>${esc(inc.description)}</p>` : ""}
    <dl class="net-kv">
      <dt>${esc(t("inc.created_at"))}</dt><dd>${esc(when(inc.created_at))}</dd>
      ${inc.occurred_at ? `<dt>${esc(t("inc.occurred"))}</dt><dd>${esc(when(inc.occurred_at))}</dd>` : ""}
      <dt>${esc(t("inc.from"))}</dt><dd>${esc(plat(inc.source_platform))}</dd>
      ${inc.recovery_case_id ? `<dt>${esc(t("inc.recoveryLinked"))}</dt><dd class="net-mono" data-recovery-case>${esc(inc.recovery_case_id)}</dd>` : ""}
    </dl>
    ${inc.indicators?.length ? `<h3>${esc(t("inc.indicators"))}</h3><ul class="net-list">${inc.indicators.map((s) => indicatorRow({ ...s, ...(s.indicator || {}) })).join("")}</ul>` : ""}
    <div class="net-row">
      <div><label for="incStatus">${esc(t("inc.status"))}</label>
        <select id="incStatus" class="net-select">${INCIDENT_STATUSES.map((s) => `<option value="${s}" ${s === inc.status ? "selected" : ""}>${esc(pick(istTable, s))}</option>`).join("")}</select></div>
      <div><button type="button" class="net-btn" id="saveIncStatus">${esc(t("inc.saveStatus"))}</button></div>
    </div>
    <div class="net-actions">
      <a class="net-btn net-btn-primary" id="startRecovery" href="./index.html?incident=${encodeURIComponent(inc.incident_id)}#recover">${esc(t("inc.recovery"))}</a>
      <button type="button" class="net-btn" id="exportCapsule">${esc(t("inc.export"))}</button>
    </div>
    <p class="net-muted">${esc(t("inc.recoveryNote"))}</p>
    <h3>${esc(t("inc.evidence"))}</h3>
    <p class="net-muted">${esc(t("inc.hashNote"))}</p>
    <ul class="net-list" id="evidenceList">${evidence.length ? evidence.map((e) => `
      <li data-evidence="${esc(e.evidence_id)}"><div class="net-item-main">
        <strong>${esc(S[`kind.${e.kind}`] ? t(`kind.${e.kind}`) : e.kind)}</strong>
        <span class="net-badge ${e.origin === "generated" ? "net-badge-gen" : "net-badge-orig"}" data-origin="${esc(e.origin)}">${esc(t(`inc.origin.${e.origin === "generated" ? "generated" : "original"}`))}</span><br>
        <span class="net-muted">${esc(t("inc.received"))} ${esc(when(e.received_at))}${e.captured_at ? ` · ${esc(t("inc.captured"))} ${esc(when(e.captured_at))}` : ""} · ${esc(plat(e.source_platform))} · ${esc(t("inc.size", { n: e.size_bytes ?? 0 }))}</span><br>
        <span class="net-mono" data-sha256>SHA-256 ${esc(e.sha256)}</span>
        <div class="net-evidence-body"></div></div>
        <div class="net-actions">
          <button type="button" class="net-btn net-btn-small" data-view-evidence="${esc(e.evidence_id)}" aria-expanded="false">${esc(t("inc.view"))}</button>
          <button type="button" class="net-btn net-btn-small" data-del-evidence="${esc(e.evidence_id)}">${esc(t("inc.delete"))}</button>
        </div></li>`).join("") : empty(t("inc.noEvidence"))}</ul>
    <form id="evidenceForm" class="net-subform">
      <h3>${esc(t("inc.add"))}</h3>
      <label for="evKind">${esc(t("inc.kind"))}</label>
      <select id="evKind" class="net-select">${EVIDENCE_KINDS.map((k) => `<option value="${k}">${esc(t(`kind.${k}`))}</option>`).join("")}</select>
      <div id="evTextWrap"><label for="evContent">${esc(t("inc.content"))}</label>
        <textarea id="evContent" class="net-input" rows="3" maxlength="20000"></textarea></div>
      <div id="evFileWrap" hidden><label for="evFile">${esc(t("inc.file"))}</label>
        <input id="evFile" class="net-input" type="file" accept="image/png,image/jpeg,image/webp"></div>
      <button type="submit" class="net-btn net-btn-primary">${esc(t("inc.addBtn"))}</button>
    </form>
    <hr>
    <button type="button" class="net-btn net-btn-danger" id="deleteIncident">${esc(t("inc.deleteIncident"))}</button>
    <div id="incDeleteConfirm" class="net-confirm" hidden>
      <p>${esc(t("inc.deleteSure"))}</p>
      <button type="button" class="net-btn net-btn-danger" id="incDeleteYes">${esc(t("inc.deleteYes"))}</button>
      <button type="button" class="net-btn" id="incDeleteNo">${esc(t("common.cancel"))}</button>
    </div>`;
  box.dataset.incident = inc.incident_id;
  if (focus) box.focus();
}
const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1] || "");
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});
async function addEvidence(event) {
  event.preventDefault();
  const id = state.openIncident;
  const kind = $("#evKind").value;
  const body = { kind, origin: "original", source_platform: "web", captured_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") };
  if (kind === "screenshot") {
    const file = $("#evFile").files[0];
    if (!file) { $("#evFile").focus(); return; }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast(t("inc.badType")); return; }
    if (file.size > 2 * 1024 * 1024) { toast(t("inc.tooBig")); return; }
    body.content_base64 = await fileToBase64(file);
    body.mime_type = file.type;
  } else {
    const content = $("#evContent").value.trim();
    if (!content) { $("#evContent").focus(); return; }
    body.content = content;
  }
  const form = event.target;
  form.dataset.key ||= uuid();
  await busy(event.submitter, async () => {
    await api(`v1/incidents/${encodeURIComponent(id)}/evidence`, { method: "POST", body, idem: form.dataset.key });
    toast(t("inc.added"));
    await loadIncidents();
  });
}
async function viewEvidence(btn) {
  const li = btn.closest("li");
  const body = $(".net-evidence-body", li);
  if (btn.getAttribute("aria-expanded") === "true") {
    body.innerHTML = ""; btn.setAttribute("aria-expanded", "false"); btn.textContent = t("inc.view"); return;
  }
  await busy(btn, async () => {
    const e = await api(`v1/incidents/${encodeURIComponent(state.openIncident)}/evidence/${encodeURIComponent(btn.dataset.viewEvidence)}`);
    if (e.content_base64) {
      const mime = /^image\/(png|jpeg|webp)$/.test(e.mime_type || "") ? e.mime_type : "image/png";
      body.innerHTML = `<img class="net-evidence-img" alt="${esc(t("kind.screenshot"))}" src="data:${mime};base64,${esc(e.content_base64)}">`;
    } else {
      body.innerHTML = `<pre class="net-evidence-text">${esc(e.content)}</pre>`;
    }
    btn.setAttribute("aria-expanded", "true"); btn.textContent = t("inc.hide");
  });
}
async function deleteEvidence(btn) {
  if (btn.dataset.confirm !== "1") {
    btn.dataset.confirm = "1"; btn.textContent = t("inc.deleteYes"); btn.classList.add("net-btn-danger"); return;
  }
  await busy(btn, async () => {
    await api(`v1/incidents/${encodeURIComponent(state.openIncident)}/evidence/${encodeURIComponent(btn.dataset.delEvidence)}`, { method: "DELETE" });
    toast(t("inc.deleted"));
    await loadIncidents();
  });
}
async function saveIncidentStatus(btn) {
  await busy(btn, async () => {
    await api(`v1/incidents/${encodeURIComponent(state.openIncident)}`, { method: "PATCH", body: { status: $("#incStatus").value } });
    toast(t("inc.statusSaved"));
    await loadIncidents();
  });
}
async function exportCapsule(btn) {
  await busy(btn, async () => {
    const capsule = await api(`v1/incidents/${encodeURIComponent(state.openIncident)}/capsule`);
    download(`wapas-evidence-capsule-${state.openIncident}.json`, capsule);
    toast(t("inc.exported"));
  });
}
async function deleteIncident(btn) {
  await busy(btn, async () => {
    await api(`v1/incidents/${encodeURIComponent(state.openIncident)}`, { method: "DELETE" });
    try { if (localStorage.getItem(PENDING_KEY) === state.openIncident) localStorage.removeItem(PENDING_KEY); } catch { /* ignore */ }
    state.openIncident = null;
    toast(t("inc.deleted"));
    await loadIncidents();
  });
}

/* Recovery hand-off: if the recovery workspace saved a case for a pending incident, link it. */
async function linkPendingIncident() {
  if (!state.session) return;
  let pending = null;
  try { pending = JSON.parse(localStorage.getItem(LINK_KEY) || "null"); } catch { return; }
  if (!pending?.incident || !pending?.caseId) return;
  try {
    await api(`v1/incidents/${encodeURIComponent(pending.incident)}`, { method: "PATCH", body: { recovery_case_id: pending.caseId, status: "recovery_in_progress" } });
    localStorage.removeItem(LINK_KEY);
    toast(t("link.done"));
  } catch (err) {
    if (err.status === 404 || err.status === 403) localStorage.removeItem(LINK_KEY);
  }
}

/* ---------- Settings ---------- */
// Settings can be reloaded while an earlier load is still in flight (route() runs on every tab draw, and
// the language switch redraws). Only the newest load may fill the form, and never over choices the person
// changed since that load started: otherwise a late reply resets them and "Save" stores the old values.
let privacyLoads = 0;
let privacyEdits = 0;
async function loadPrivacy() {
  const form = $("#privacyForm");
  const load = ++privacyLoads;
  const editsAtStart = privacyEdits;
  form.removeAttribute("data-loaded");
  $("button[type=submit]", form).disabled = true;
  let privacy;
  try { privacy = await api("v1/privacy"); } catch (err) { if (load === privacyLoads) showError(err); return; }
  if (load !== privacyLoads) return;
  state.privacy = privacy;
  form.dataset.loaded = "1";
  $("button[type=submit]", form).disabled = false;
  if (privacyEdits !== editsAtStart) return;
  $("#prShare").checked = Boolean(state.privacy.share_reports);
  $("#prLog").checked = Boolean(state.privacy.log_encounters);
  $("#prRetention").value = String(state.privacy.evidence_retention_days ?? 90);
}
async function savePrivacy(event) {
  event.preventDefault();
  const body = { share_reports: $("#prShare").checked, log_encounters: $("#prLog").checked,
    evidence_retention_days: Number($("#prRetention").value) };
  await busy(event.submitter, async () => {
    state.privacy = await api("v1/privacy", { method: "PUT", body });
    toast(t("set.saved"));
  });
}
async function exportData(btn) {
  await busy(btn, async () => {
    download(`wapas-network-export-${new Date().toISOString().slice(0, 10)}.json`, await api("v1/export"));
    toast(t("set.exported"));
  });
}
async function deleteAccount(btn) {
  await busy(btn, async () => {
    await api("v1/account", { method: "DELETE" });
    try { [FEED_KEY, PENDING_KEY, LINK_KEY].forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
    $("#deleteConfirm").hidden = true;
    endSession(t("set.deleted"));
  });
}

/* ---------- Wiring ---------- */
function wire() {
  $("#netLang").addEventListener("change", (e) => {
    state.lang = e.target.value === "hi" ? "hi" : "en";
    try { localStorage.setItem(LANG_KEY, state.lang); } catch { /* ignore */ }
    applyI18n();
    route();
  });
  $("#netRetry").addEventListener("click", () => { apiUpCache = null; setOffline(false); route(); });
  $("#createAccount").addEventListener("click", (e) => createAccount(e.currentTarget));
  $("#pairForm").addEventListener("submit", pairBrowser);
  $("#makePairCode").addEventListener("click", (e) => makePairCode(e.currentTarget));
  $("#checkForm").addEventListener("submit", runCheck);
  $("#quickCheckSample").addEventListener("click", () => {
    const input = $("#quickCheckInput");
    input.value = t("welcome.sampleText");
    input.focus();
  });
  $("#quickCheckForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#quickCheckInput").value.trim();
    if (!input) return;
    $("input[name=checkKind][value=message]").checked = true;
    $("#checkInput").value = input;
    syncCheckLabel();
    history.pushState(null, "", `${location.pathname}${location.search}#check`);
    route();
    $("#checkForm").requestSubmit($("#checkForm button[type=submit]"));
  });
  $$("input[name=checkKind]").forEach((r) => r.addEventListener("change", syncCheckLabel));
  $("#lookupForm").addEventListener("submit", lookup);
  $("#incidentForm").addEventListener("submit", createIncident);
  $("#privacyForm").addEventListener("submit", savePrivacy);
  $("#privacyForm").addEventListener("change", () => { privacyEdits += 1; });
  $("#exportData").addEventListener("click", (e) => exportData(e.currentTarget));
  $("#logout").addEventListener("click", (e) => logout(e.currentTarget));
  $("#deleteAccount").addEventListener("click", () => { $("#deleteConfirm").hidden = false; $("#deleteYes").focus(); });
  $("#deleteNo").addEventListener("click", () => { $("#deleteConfirm").hidden = true; $("#deleteAccount").focus(); });
  $("#deleteYes").addEventListener("click", (e) => deleteAccount(e.currentTarget));

  // Delegated handlers for rendered lists.
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button, a");
    if (!el) return;
    if (el.dataset.revoke) void revokeDevice(el, el.dataset.revoke);
    else if (el.hasAttribute("data-logout")) void logout(el);
    else if (el.dataset.withdraw) void busy(el, async () => {
      await api(`v1/reports/${encodeURIComponent(el.dataset.withdraw)}`, { method: "DELETE" });
      toast(t("dash.withdrawn")); await loadReports();
    });
    else if (el.dataset.openIncident) {
      e.preventDefault();
      state.openIncident = el.dataset.openIncident;
      if (currentTab() === "incidents") void openIncident(state.openIncident); else location.hash = "#incidents";
    }
    else if (el.dataset.chainType) void showChain(el);
    else if (el.dataset.viewEvidence) void viewEvidence(el);
    else if (el.dataset.delEvidence) void deleteEvidence(el);
    else if (el.id === "saveIncStatus") void saveIncidentStatus(el);
    else if (el.id === "exportCapsule") void exportCapsule(el);
    else if (el.id === "deleteIncident") { $("#incDeleteConfirm").hidden = false; $("#incDeleteYes").focus(); }
    else if (el.id === "incDeleteNo") { $("#incDeleteConfirm").hidden = true; $("#deleteIncident").focus(); }
    else if (el.id === "incDeleteYes") void deleteIncident(el);
    else if (el.id === "startRecovery") {
      try { localStorage.setItem(PENDING_KEY, state.openIncident); } catch { /* the URL still carries it */ }
    }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id === "reportForm") void sendReport(e);
    else if (e.target.id === "saveEvidenceForm") void saveCheckAsEvidence(e);
    else if (e.target.id === "evidenceForm") void addEvidence(e);
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "evKind") {
      const shot = e.target.value === "screenshot";
      $("#evTextWrap").hidden = shot; $("#evFileWrap").hidden = !shot;
    }
  });
  // On AWS the page carries <base href="/<stage>/">, which makes href="#tab" point at the stage root
  // (the homepage). Keep in-page links on this page; handlers above that already acted win.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const hash = a.getAttribute("href");
    e.preventDefault();
    if (hash === "#main") { const m = document.getElementById("main"); m?.setAttribute("tabindex", "-1"); m?.focus(); return; }
    if (location.hash === hash) route(); else location.hash = hash;
  });
  window.addEventListener("hashchange", route);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.session && currentTab() === "dashboard") void loadAlerts(); });
}

function init() {
  try { state.lang = localStorage.getItem(LANG_KEY) === "hi" ? "hi" : "en"; } catch { /* default English */ }
  loadSession();
  // Keep bookmarks and existing clients working while showing the clean URL.
  if (location.pathname.endsWith("/network.html")) {
    const clean = location.pathname.slice(0, -".html".length);
    history.replaceState(null, "", clean + location.search + location.hash);
  }
  const params = new URLSearchParams(location.search);
  const handoff = params.get("incident");
  if (handoff && /^inc_[A-Za-z0-9_-]{1,64}$/.test(handoff)) {
    state.openIncident = handoff;
    history.replaceState(null, "", `${location.pathname}#incidents`);
  }
  wire();
  applyI18n();
  route();
  void linkPendingIncident();
  void isApiUp().then((up) => { if (!up) setOffline(true); });
}
init();
