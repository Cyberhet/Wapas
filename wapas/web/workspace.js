// Recovery workspace. Every outcome on screen is computed by the engine from confirmed facts;
// hypothetical (twin) facts are kept separately and never written back.
import { assess, istDate } from "./engine/index.js";
import { classifyBankReply, auditBankReply } from "./engine/bank_reply.js";
import * as W from "./engine/workspace.js";

const CASE_KEY = "wapas-case";
const DRAFT_KEY = "wapas-draft";   // sessionStorage: this tab only, gone when the tab closes
const MODULES = ["overview", "twin", "evidence", "transactions", "strategy", "bank", "appeals", "deadlines", "family", "packet"];
const CORE = ["overview", "strategy", "evidence", "appeals", "packet"];
const MORE = ["twin", "bank", "transactions", "deadlines", "family"];
const BOTTOM = ["overview", "strategy", "evidence", "appeals", "packet"];

let ctx = null;            // helpers from app.js
let model = null;          // confirmed case
let saved = null;          // { caseId, token }
let helper = null;         // { token, scope } when opened through a helper link
let current = "overview";
let twin = {};             // hypothetical controls
let twinReply = "none";
let twinMove = "bank";
let draftKind = "complaint";
let selectedVersion = null;
let saveTimer = null;
let saveState = "local";   // local | saving | saved | error
let lastHelperUrl = null;
let pendingEvidence = null;
let oneClickDemo = false;  // the ready-made sample cases are never kept as a draft
let changeReceipt = null;  // what one confirmation changed; shown once on the evidence panel

/* ───────────── text ───────────── */
const S = {
  "nav.overview": ["My case", "मेरा केस"], "nav.twin": ["What if?", "अगर ऐसा हो तो?"], "nav.evidence": ["Check my evidence", "मेरे सबूत जाँचें"],
  "nav.transactions": ["My payments", "मेरे भुगतान"], "nav.strategy": ["What to do next", "आगे क्या करें"], "nav.bank": ["Understand bank reply", "बैंक का जवाब समझें"],
  "nav.appeals": ["Write a complaint", "शिकायत लिखें"], "nav.deadlines": ["Important dates", "ज़रूरी तारीख़ें"], "nav.family": ["Get family help", "परिवार की मदद लें"],
  "nav.packet": ["My documents", "मेरे दस्तावेज़"], "nav.privacy": ["Privacy & settings", "गोपनीयता और सेटिंग"],
  "nav.more": ["More tools", "और टूल"],
  "ws.eyebrow": ["Wapas · my case", "वापस · मेरा केस"],
  "ws.title": ["Your recovery case", "आपका रिकवरी केस"],
  "ws.synthetic": ["Synthetic demo case — not real data", "सिंथेटिक डेमो केस — असली डेटा नहीं"],
  "ws.readonly": ["Read-only helper view", "केवल-पढ़ने वाला सहायक दृश्य"],
  "ws.sub": ["{n} transaction(s) · {regimes} · assessed {today}", "{n} लेनदेन · {regimes} · आकलन {today}"],
  "save.local": ["Not saved — stays in this tab", "सहेजा नहीं गया — केवल इस टैब में"],
  "save.button": ["Save case securely", "केस सुरक्षित सहेजें"],
  "save.saving": ["Saving…", "सहेजा जा रहा है…"],
  "save.saved": ["Saved · auto-saves on every change", "सहेजा गया · हर बदलाव पर अपने-आप सहेजता है"],
  "save.error": ["Could not save. Your work is still here.", "सहेजा नहीं जा सका। आपका काम यहीं है।"],
  "save.hint": ["Saving stores confirmed facts (never screenshots) in the Wapas case store on AWS for 30 days. The key stays on this device.", "सहेजने पर पुष्टि किए तथ्य (स्क्रीनशॉट कभी नहीं) AWS पर Wapas केस स्टोर में 30 दिन रहते हैं। कुंजी इसी डिवाइस पर रहती है।"],
  "save.delete": ["Delete saved case", "सहेजा केस हटाएँ"],
  "save.deleted": ["Saved case deleted.", "सहेजा केस हटा दिया गया।"],
  "status.likely": ["Applies to you · bank decides", "आप पर लागू · निर्णय बैंक का"],
  "status.conditional": ["Depends on missing details", "बाकी जानकारी पर निर्भर"],
  "status.window_closed": ["Time limit passed", "समय-सीमा निकल गई"],
  "status.not_applicable": ["Does not apply", "लागू नहीं"],
  "status.guidance": ["Always available", "हमेशा उपलब्ध"],
  "status.unsupported": ["We can't check this case", "हम इस केस की जाँच नहीं कर सकते"],
  "status.failedOne": ["One requirement is already not met", "एक शर्त पहले ही पूरी नहीं हुई"],
  "dl.upcoming": ["Upcoming", "आने वाली"], "dl.met": ["Met", "पूरी हुई"], "dl.missed": ["Missed", "चूक गई"], "dl.pending_event": ["Starts when reported", "रिपोर्ट पर शुरू"],
  "kind.zero_liability": ["You bear no loss — full reversal", "आपका कोई नुकसान नहीं — पूरी वापसी"],
  "kind.limited_liability": ["Your share of the loss is capped", "आपके नुकसान की सीमा तय"],
  "kind.bank_policy": ["The bank's own policy decides", "बैंक की अपनी नीति तय करेगी"],
  "kind.customer_liable": ["You bear the loss until you tell the bank", "बैंक को बताने तक नुकसान आपका"],
  "kind.compensation": ["Part-compensation from 1 Jan 2027: 85%, up to ₹25,000", "1 जनवरी 2027 से आंशिक मुआवज़ा: 85%, अधिकतम ₹25,000"],
  "kind.post_report_reversal": ["Possible reversal for a debit after reporting", "रिपोर्ट के बाद हुई कटौती की संभावित वापसी"],
  "kind.freeze_restoration": ["Freeze the money and claim it back", "पैसा फ्रीज़ कराएँ और वापस माँगें"],
  "kind.ombudsman": ["Complain to the RBI Ombudsman (free)", "RBI लोकपाल से शिकायत (निःशुल्क)"],
  "kind.bank_waiver": ["Ask the bank to waive your loss", "बैंक से नुकसान माफ़ करने को कहें"],
  "variant.bank": ["bank's fault", "बैंक की गलती"], "variant.third_party": ["third-party breach", "तीसरे पक्ष की चूक"],
  "regime.R2017": ["Current RBI rules", "वर्तमान RBI नियम"], "regime.R2027": ["New RBI rules (2027)", "नए RBI नियम (2027)"],
  "money.total": ["Money lost", "गया पैसा"], "money.recovered": ["Got back so far", "अब तक वापस मिला"], "money.outstanding": ["Still to recover", "अभी वापस पाना है"],
  "ov.atlas": ["Where your case stands", "आपका केस कहाँ है"],
  "ov.atlasLede": ["The four official places to get help. Wapas shows where you are on each — it does not replace them.", "मदद के चार आधिकारिक रास्ते। Wapas हर रास्ते पर आपकी स्थिति दिखाता है — उनकी जगह नहीं लेता।"],
  "leg.1930": ["Cybercrime report", "साइबर अपराध रिपोर्ट"], "leg.bank": ["Bank complaint", "बैंक शिकायत"],
  "leg.restore": ["Get frozen money back", "फ्रीज़ पैसा वापस"], "leg.ombudsman": ["RBI Ombudsman", "RBI लोकपाल"],
  "ov.next": ["You can also do now", "आप अभी यह भी कर सकते हैं"], "ov.protections": ["What the rules say for you", "नियम आपके लिए क्या कहते हैं"],
  "ov.nextStep": ["Your next step", "आपका अगला कदम"], "ov.situation": ["Your situation", "आपकी स्थिति"],
  "ov.allDone": ["Nothing urgent right now. Keep your documents ready and check Important dates.", "अभी कुछ ज़रूरी नहीं। दस्तावेज़ तैयार रखें और ज़रूरी तारीख़ें देखें।"],
  "ov.tools": ["Helpful tools for your situation", "आपकी स्थिति के लिए उपयोगी टूल"],
  "tool.twin": ["See how timing changes your options", "देखें कि समय से आपके विकल्प कैसे बदलते हैं"],
  "tool.bank": ["The bank replied? Find out what it means", "बैंक ने जवाब दिया? उसका मतलब जानें"],
  "tool.family": ["Let a family member see your case", "परिवार के किसी सदस्य को केस दिखाएँ"],
  "tool.transactions": ["More than one payment? Add them here", "एक से ज़्यादा भुगतान? यहाँ जोड़ें"],
  "tool.deadlines": ["See every date and add it to your calendar", "हर तारीख़ देखें और कैलेंडर में जोड़ें"],
  "ov.moreDetail": ["Rules in detail", "नियम विस्तार से"], "ov.changeAnswers": ["Change my answers", "मेरे जवाब बदलें"],
  "ov.always": ["Always available", "हमेशा उपलब्ध"], "ov.readiness": ["Case readiness", "केस की तैयारी"],
  "ov.readinessNote": ["Measures how complete your information is — not your chance of getting money back.", "यह जानकारी की पूर्णता मापता है — पैसे वापस मिलने की संभावना नहीं।"],
  "ov.details": ["Case details", "केस विवरण"], "ov.changes": ["Case updates", "केस अपडेट"],
  "ov.noChanges": ["No changes yet. Edits, new evidence and bank replies appear here with their effect.", "अभी कोई बदलाव नहीं। संपादन, नए सबूत और बैंक जवाब अपने असर के साथ यहाँ दिखेंगे।"],
  "ov.guarantee": ["Wapas shows which rules may apply. The bank decides; no refund is guaranteed.", "Wapas दिखाता है कौन-से नियम लागू हो सकते हैं। निर्णय बैंक का है; वापसी की गारंटी नहीं।"],
  "ov.conditions": ["Why", "क्यों"], "ov.source": ["Rule source", "नियम का स्रोत"],
  "ov.provisional": ["Your documents disagree on {n} detail(s) that could change the result. Choose the right value to be sure.", "आपके दस्तावेज़ {n} बात(ों) पर असहमत हैं जो परिणाम बदल सकती हैं। पक्का करने के लिए सही मान चुनें।"],
  "ov.resolve": ["Check my evidence", "मेरे सबूत जाँचें"],
  "ov.disputed": ["Check your evidence first", "पहले सबूत जाँचें"],
  "ov.record": ["Record when", "समय दर्ज करें"], "ov.saveTime": ["Save", "सहेजें"], "ov.markDone": ["Mark done", "पूरा हुआ"],
  "ov.ackPlaceholder": ["14-digit number", "14 अंकों की संख्या"],
  "ov.open": ["Open", "खोलें"],
  "f.fault": ["Who was at fault (your understanding)", "गलती किसकी थी (आपकी समझ)"],
  "f.bankCategory": ["Bank type", "बैंक का प्रकार"], "f.accountType": ["Account type", "खाते का प्रकार"],
  "f.holderType": ["Account holder", "खाताधारक"], "f.comp": ["Claimed 2027 compensation before?", "पहले 2027 मुआवज़ा लिया?"],
  "fault.customer": ["I shared an OTP/PIN or approved it", "मैंने OTP/PIN साझा किया या अनुमति दी"], "fault.third_party": ["Third-party breach", "तीसरे पक्ष की चूक"],
  "fault.bank": ["Bank failure", "बैंक की गलती"], "fault.unknown": ["Not sure", "पता नहीं"],
  "yes": ["Yes", "हाँ"], "no": ["No", "नहीं"], "unsure": ["Not sure", "पता नहीं"],
  "reason.created": ["Case created", "केस बनाया गया"], "reason.resolved": ["Disputed fact resolved", "विवादित तथ्य हल किया"],
  "reason.txn_added": ["Transaction added", "लेनदेन जोड़ा"], "reason.txn_removed": ["Transaction removed", "लेनदेन हटाया"],
  "reason.txn_edited": ["Transaction corrected", "लेनदेन सुधारा"], "reason.reported_1930": ["1930 report recorded", "1930 रिपोर्ट दर्ज"],
  "reason.reported_bank": ["Bank report recorded", "बैंक रिपोर्ट दर्ज"], "reason.ack_recorded": ["Acknowledgement recorded", "पावती दर्ज"],
  "reason.details_changed": ["Case details changed", "केस विवरण बदला"], "reason.refund_recorded": ["Refund recorded", "वापसी दर्ज"],
  "reason.bank_reply": ["Bank reply recorded", "बैंक जवाब दर्ज"],
  "chg.none": ["No rule outcome changed.", "किसी नियम का परिणाम नहीं बदला।"],
  "chg.next": ["Next action", "अगला कदम"], "chg.gapAdded": ["Now needed", "अब ज़रूरी"], "chg.gapRemoved": ["No longer needed", "अब ज़रूरी नहीं"],
  "chg.added": ["now shown", "अब दिख रहा"], "chg.removed": ["no longer applies", "अब लागू नहीं"],
  "twin.title": ["What if?", "अगर ऐसा हो तो?"],
  "twin.lede": ["Try a different date or detail and see what changes, and why. Your real case is never changed.", "कोई दूसरी तारीख़ या जानकारी आज़माएँ और देखें क्या बदलता है और क्यों। आपका असली केस कभी नहीं बदलता।"],
  "twin.chip": ["Practice mode — your case is unchanged", "अभ्यास मोड — आपका केस नहीं बदला"],
  "twin.future": ["Future regulatory simulation", "भविष्य के नियमों का सिमुलेशन"],
  "twin.futureLabel": ["Same facts under the 2027 Directions", "यही तथ्य 2027 निर्देशों के अंतर्गत"],
  "twin.futureNote": ["Dates move forward by {y} year(s) so every transaction falls on or after 1 Jan 2027. Not your current legal position.", "तारीख़ें {y} वर्ष आगे जाती हैं ताकि हर लेनदेन 1 जनवरी 2027 या उसके बाद हो। यह आपकी वर्तमान कानूनी स्थिति नहीं है।"],
  "twin.bankDay": ["Bank told on day", "बैंक को बताया — दिन"], "twin.ncrpDay": ["1930 report on day", "1930 रिपोर्ट — दिन"],
  "twin.notReported": ["Not reported", "रिपोर्ट नहीं"], "twin.alert": ["Bank alert evidence", "बैंक अलर्ट का सबूत"],
  "twin.alertYes": ["Available", "उपलब्ध"], "twin.alertNo": ["Not available", "उपलब्ध नहीं"],
  "twin.recovered": ["Already recovered (₹)", "पहले से वापस (₹)"],
  "twin.reply": ["Bank response", "बैंक का जवाब"], "twin.replyNote": ["Changes next steps only — no rule models a bank's reply.", "केवल अगले कदम बदलते हैं — कोई नियम बैंक के जवाब को मॉडल नहीं करता।"],
  "reply.none": ["Pending", "लंबित"], "reply.rejected": ["Rejected", "अस्वीकृत"], "reply.partial": ["Partial refund", "आंशिक वापसी"],
  "twin.reset": ["Reset to confirmed facts", "पुष्टि किए तथ्यों पर लौटें"],
  "twin.current": ["Your real case", "आपका असली केस"], "twin.hypo": ["If things were different", "अगर ऐसा होता"],
  "twin.changes": ["What changes, and why", "क्या बदलता है, और क्यों"],
  "twin.move": ["Tap a day to move", "दिन चुनकर बदलें"], "twin.moveBank": ["bank report", "बैंक रिपोर्ट"], "twin.moveNcrp": ["1930 report", "1930 रिपोर्ट"],
  "twin.day": ["Day {d}", "दिन {d}"], "twin.today": ["Today", "आज"], "twin.txn": ["Fraud", "धोखाधड़ी"],
  "twin.alertMark": ["Alert", "अलर्ट"], "twin.bankMark": ["Bank", "बैंक"], "twin.ncrpMark": ["1930", "1930"],
  "twin.deadlines": ["Deadlines", "समय सीमाएँ"],
  "ev.title": ["Check my evidence", "मेरे सबूत जाँचें"],
  "ev.lede": ["We remember where each detail came from. If your screenshot, SMS or memory disagree, we check whether it changes anything — and you choose the right value.", "हम याद रखते हैं कि हर जानकारी कहाँ से आई। अगर स्क्रीनशॉट, SMS या आपकी याद अलग हों, तो हम जाँचते हैं कि इससे फ़र्क पड़ता है या नहीं — और सही मान आप चुनते हैं।"],
  "ev.add": ["Add evidence", "सबूत जोड़ें"], "ev.source": ["What is it?", "यह क्या है?"],
  "src.text": ["Transaction SMS or message", "लेनदेन SMS या संदेश"], "src.bank_reply": ["Message from the bank", "बैंक का संदेश"], "src.ack": ["1930 / NCRP acknowledgement", "1930 / NCRP पावती"], "src.bank_complaint": ["Bank complaint receipt (when the bank recorded your report)", "बैंक शिकायत रसीद (बैंक ने आपकी रिपोर्ट कब दर्ज की)"],
  "ev.paste": ["Paste the text", "पाठ चिपकाएँ"], "ev.read": ["Read evidence", "सबूत पढ़ें"],
  "ev.found": ["Found in this text — choose what to add", "इस पाठ में मिला — जोड़ने के लिए चुनें"],
  "ev.nothing": ["No amount, date, reference or acknowledgement number found. Enter facts manually instead.", "कोई राशि, तारीख़, संदर्भ या पावती संख्या नहीं मिली। तथ्य मैन्युअली दर्ज करें।"],
  "ev.addSelected": ["Add as unconfirmed evidence", "अपुष्ट सबूत के रूप में जोड़ें"],
  "ev.forTxn": ["For transaction", "लेनदेन के लिए"],
  "ev.newRef": ["Reference {r} is not in this case. Add it as a new transaction in Transactions.", "संदर्भ {r} इस केस में नहीं है। इसे लेनदेन में नए लेनदेन के रूप में जोड़ें।"],
  "ev.contradictions": ["Details that don't match", "जो जानकारी मेल नहीं खाती"], "ev.noContradictions": ["Everything matches. Nothing to fix.", "सब मेल खाता है। कुछ ठीक नहीं करना।"],
  "rc.title": ["What changed when you chose {v}", "{v} चुनने से क्या बदला"],
  "rc.on": ["Now applies: {p}", "अब लागू: {p}"], "rc.off": ["No longer applies: {p}", "अब लागू नहीं: {p}"],
  "rc.date": ["New date: {l}, {d}", "नई तारीख: {l}, {d}"], "rc.moved": ["Date moves: {l}, now {d}", "तारीख बदली: {l}, अब {d}"], "rc.dateGone": ["No longer counts: {l}", "अब नहीं गिनी जाती: {l}"],
  "rc.letter": ["Complaint: {n} point(s) rebuilt from the value you chose", "शिकायत: आपके चुने मान से {n} बिंदु फिर से बने"],
  "rc.kept": ["Your edited letter is kept. Compare it with the new version before sending.", "आपका बदला हुआ पत्र रखा गया है। भेजने से पहले नए संस्करण से मिलाएँ।"],
  "rc.none": ["Nothing else changes: your options and dates stay the same. Your complaint now uses this value.", "और कुछ नहीं बदलता: आपके विकल्प और तारीखें वही रहती हैं। शिकायत अब यही मान इस्तेमाल करेगी।"],
  "rc.plan": ["See my next steps", "मेरे अगले कदम देखें"], "rc.letterBtn": ["Open my complaint", "मेरी शिकायत खोलें"], "rc.close": ["Close", "बंद करें"],
  "ev.use": ["Use {v}", "{v} मानें"], "ev.confirmed": ["currently confirmed", "अभी पुष्टि"],
  "impact.pathway": ["This changes what you can claim", "इससे बदलता है कि आप क्या माँग सकते हैं"],
  "ev.ifThis": ["If this is right:", "अगर यह सही है:"],
  "ev.altNo": ["no “{p}”", "“{p}” नहीं"],
  "ev.checkReport": ["Check the time your bank acknowledged the report. Compare its receipt or complaint reference with the time in the bank reply before choosing.", "बैंक ने रिपोर्ट किस समय दर्ज की थी, यह जाँचें। समय चुनने से पहले बैंक की पावती या शिकायत संदर्भ का समय बैंक के जवाब से मिलाएँ।"],
  "ev.delta": ["The choice moves this assessment by {a}.", "यह चुनाव आकलन को {a} बदलता है।"],
  "impact.deadline": ["This changes a date you must meet", "इससे ज़रूरी तारीख़ बदलती है"],
  "impact.amount": ["This changes the amount", "इससे राशि बदलती है"],
  "impact.information": ["We need one more detail", "हमें एक और जानकारी चाहिए"],
  "impact.none": ["Your options stay the same — but your complaint must use the right value", "आपके विकल्प वही रहेंगे — पर शिकायत में सही मान होना चाहिए"],
  "ev.affects": ["Affects", "प्रभावित"],
  "ev.provenance": ["Where each fact came from", "हर तथ्य कहाँ से आया"],
  "ev.corroborated": ["Corroborated", "पुष्ट"], "ev.single": ["Single source", "एक स्रोत"], "ev.disputed": ["Disputed", "विवादित"],
  "ev.materialPending": ["Confirm the disputed detail above. It changes the assessment.", "ऊपर विवादित जानकारी की पुष्टि करें। इससे आकलन बदलता है।"],
  "ev.otherPending": ["Confirm the disputed detail before sending your complaint.", "शिकायत भेजने से पहले विवादित जानकारी की पुष्टि करें।"],
  "ev.checks": ["Checks before filing", "दाखिल करने से पहले जाँच"], "ev.allSet": ["Required fields supplied.", "ज़रूरी जानकारी भर दी गई है।"],
  "ev.files": ["Evidence files (hashes only)", "सबूत फ़ाइलें (केवल हैश)"], "ev.noFiles": ["No files. Screenshots never leave this browser.", "कोई फ़ाइल नहीं। स्क्रीनशॉट इस ब्राउज़र से बाहर नहीं जाते।"],
  "srcl.ocr": ["Screenshot OCR", "स्क्रीनशॉट OCR"], "srcl.text": ["Message text", "संदेश पाठ"], "srcl.manual": ["Manual entry", "मैन्युअल प्रविष्टि"],
  "srcl.bank_reply": ["Bank reply", "बैंक जवाब"], "srcl.bank_complaint": ["Bank complaint receipt", "बैंक शिकायत रसीद"], "srcl.ack": ["Acknowledgement", "पावती"], "srcl.sample": ["Synthetic sample", "सिंथेटिक नमूना"], "srcl.confirmed": ["Confirmed", "पुष्टि"],
  "field.amountPaise": ["Amount", "राशि"], "field.occurredAt": ["Transaction time", "लेनदेन का समय"], "field.bankAlertAt": ["Bank alert time", "बैंक अलर्ट समय"],
  "field.reportedToBankAt": ["Reported to bank", "बैंक को रिपोर्ट"], "field.reportedToNcrpAt": ["Reported to 1930", "1930 को रिपोर्ट"],
  "field.ncrpAckNumber": ["Acknowledgement number", "पावती संख्या"], "field.recoveredPaise": ["Recovered amount", "वापस मिली राशि"],
  "field.bankRespondedAt": ["Bank replied", "बैंक ने जवाब दिया"], "field.reference": ["Reference", "संदर्भ"],
  "issue.future.transaction": ["A transaction is dated in the future. Check the date.", "एक लेनदेन की तारीख़ भविष्य की है। जाँचें।"],
  "issue.future.reportedToBankAt": ["The bank report is dated in the future.", "बैंक रिपोर्ट की तारीख़ भविष्य की है।"],
  "issue.future.reportedToNcrpAt": ["The 1930 report is dated in the future.", "1930 रिपोर्ट की तारीख़ भविष्य की है।"],
  "issue.future.bankRespondedAt": ["The bank reply is dated in the future.", "बैंक जवाब की तारीख़ भविष्य की है।"],
  "issue.format.ncrpAckNumber": ["The acknowledgement number should have 14 digits.", "पावती संख्या 14 अंकों की होनी चाहिए।"],
  "tx.title": ["My payments", "मेरे भुगतान"],
  "tx.lede": ["Each payment is assessed under its own rules. Totals never double count.", "हर भुगतान का आकलन उसके अपने नियमों से होता है। कुल राशि दो बार नहीं गिनी जाती।"],
  "tx.sequence": ["Sequence", "क्रम"], "tx.after": ["+{m} min after previous", "पिछले से +{m} मिनट"],
  "tx.dupe": ["Possible duplicate of {r} (same amount within two minutes). Remove one if it is the same payment.", "{r} का संभावित दोहराव (दो मिनट में समान राशि)। यदि एक ही भुगतान है तो एक हटाएँ।"],
  "tx.remove": ["Remove", "हटाएँ"], "tx.edit": ["Correct", "सुधारें"], "tx.saveEdit": ["Save correction", "सुधार सहेजें"], "tx.cancel": ["Cancel", "रद्द करें"],
  "tx.add": ["Add a related transaction", "संबंधित लेनदेन जोड़ें"], "tx.ref": ["Reference / UTR", "संदर्भ / UTR"],
  "tx.when": ["Date and time", "तारीख़ और समय"], "tx.amount": ["Amount (₹)", "राशि (₹)"], "tx.payee": ["Payee (optional)", "प्राप्तकर्ता (वैकल्पिक)"],
  "tx.group": ["Group", "समूह"], "tx.addBtn": ["Add transaction", "लेनदेन जोड़ें"],
  "tx.errDup": ["That reference is already in this case — it would be counted twice.", "यह संदर्भ पहले से केस में है — यह दो बार गिना जाएगा।"],
  "tx.errInvalid": ["Enter a reference, a valid date and an amount above zero.", "संदर्भ, सही तारीख़ और शून्य से अधिक राशि दर्ज करें।"],
  "tx.refund": ["Record money already returned", "पहले से लौटाई राशि दर्ज करें"], "tx.refundBtn": ["Record refund", "वापसी दर्ज करें"],
  "tx.refNote": ["To correct a reference, remove the transaction and add it again.", "संदर्भ सुधारने के लिए लेनदेन हटाकर फिर जोड़ें।"],
  "tx.groups": ["Groups", "समूह"], "tx.mixed": ["This case mixes the 2017 circular and the 2027 Directions. Each payment is assessed separately; compensation is never aggregated across rules.", "इस केस में 2017 परिपत्र और 2027 निर्देश दोनों हैं। हर भुगतान का अलग आकलन होता है; मुआवज़ा नियमों के पार जोड़ा नहीं जाता।"],
  "st.title": ["What to do next", "आगे क्या करें"],
  "st.lede": ["Your steps in order. Some you can do now, some wait for the bank, some need something else first.", "आपके कदम क्रम से। कुछ अभी कर सकते हैं, कुछ बैंक का इंतज़ार करते हैं, कुछ के लिए पहले कुछ और चाहिए।"],
  "cls.now": ["Do this now", "अभी करें"], "cls.clarify": ["Needs your answer", "आपका जवाब चाहिए"], "cls.evidence": ["Find a document", "दस्तावेज़ खोजें"],
  "cls.parallel": ["You can also do this now", "यह भी अभी कर सकते हैं"], "cls.waiting": ["Waiting for the bank", "बैंक का इंतज़ार"],
  "cls.blocked": ["Do another step first", "पहले दूसरा कदम"], "cls.done": ["Done", "पूरा"],
  "st.after": ["after", "इसके बाद"], "st.due": ["Due {d}", "अंतिम तिथि {d}"], "st.left": ["{n} days left", "{n} दिन बाकी"], "st.overdue": ["{n} days ago", "{n} दिन पहले"],
  "st.approx": ["may move with bank holidays", "बैंक छुट्टियों से बदल सकती है"], "st.unverified": ["Check RBI's current waiting time before you file — Wapas does not confirm it.", "दाखिल करने से पहले RBI की वर्तमान प्रतीक्षा अवधि जाँचें — Wapas इसकी पुष्टि नहीं करता।"],
  "mrm.title": ["What you need to claim frozen money", "फ्रीज़ पैसा माँगने के लिए क्या चाहिए"],
  "mrm.lede": ["Only money frozen in the receiving account can be restored. Requests go through the National Cybercrime Reporting Portal's Money Restoration Module.", "केवल प्राप्तकर्ता खाते में फ्रीज़ हुई राशि ही लौट सकती है। अनुरोध राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल के धन वापसी मॉड्यूल से होता है।"],
  "mrm.ack": ["14-digit acknowledgement number from your 1930 report", "1930 रिपोर्ट की 14 अंकों की पावती संख्या"], "mrm.pan": ["PAN card", "पैन कार्ड"],
  "mrm.account": ["Refund bank account details", "वापसी के लिए बैंक खाता विवरण"], "mrm.bond": ["Indemnity bond (as the portal or police ask)", "क्षतिपूर्ति बांड (पोर्टल या पुलिस के अनुसार)"],
  "mrm.thresholds": ["Court-order and FIR thresholds vary by amount — check the portal; Wapas does not compute them.", "कोर्ट आदेश और FIR की सीमाएँ राशि के अनुसार बदलती हैं — पोर्टल देखें; Wapas इनकी गणना नहीं करता।"],
  "mrm.portal": ["Open cybercrime.gov.in", "cybercrime.gov.in खोलें"],
  "bk.title": ["Understand the bank's reply", "बैंक का जवाब समझें"],
  "bk.lede": ["Paste what the bank wrote. We tell you what kind of reply it is and what to do next. Only the bank decides.", "बैंक ने जो लिखा उसे चिपकाएँ। हम बताएँगे कि यह किस तरह का जवाब है और आगे क्या करें। निर्णय केवल बैंक का है।"],
  "bk.text": ["What did the bank write?", "बैंक ने क्या लिखा?"], "bk.received": ["Date received", "प्राप्ति की तारीख़"],
  "bk.sample": ["Fill sample reply", "नमूना जवाब भरें"], "bk.analyse": ["Classify and record reply", "जवाब वर्गीकृत और दर्ज करें"],
  "ck.title": ["Rule check of this reply", "इस जवाब की नियम-जाँच"],
  "ck.lede": ["What the rules say this reply had to contain. The bank still decides.", "नियमों के अनुसार इस जवाब में क्या होना चाहिए था। निर्णय फिर भी बैंक का है।"],
  "ck.on_time.ok": ["Replied on time (due {d})", "समय पर जवाब ({d} तक)"],
  "ck.on_time.late": ["Replied late: it was due by {d}", "देर से जवाब: {d} तक आना था"],
  "ck.reasons.ok": ["Gives a reason", "कारण बताया"],
  "ck.reasons.missing": ["No reason given. A rejection must state the reason with supporting details.", "कोई कारण नहीं। अस्वीकृति में कारण और सहायक विवरण देना ज़रूरी है।"],
  "ck.evidence.ok": ["Points to evidence for “your fault”", "“आपकी गलती” का सबूत बताया"],
  "ck.evidence.missing": ["No evidence for “your fault”. The bank has to prove customer liability.", "“आपकी गलती” का कोई सबूत नहीं। ग्राहक की देयता बैंक को साबित करनी है।"],
  "ck.compensation.ok": ["Mentions the compensation scheme", "मुआवज़ा योजना का ज़िक्र है"],
  "ck.compensation.missing": ["Says it was your fault but says nothing about compensation. On your facts that is up to {a}, and in eligible cases the reply must explain it.", "आपकी गलती बताई पर मुआवज़े का कोई ज़िक्र नहीं। आपके तथ्यों पर यह {a} तक है, और पात्र मामलों में जवाब में इसे बताना ज़रूरी है।"],
  "ck.future": ["Same case on or after 1 Jan 2027", "यही मामला 1 जनवरी 2027 या उसके बाद"],
  "ck.futureLede": ["A what-if: these checks apply to frauds from 1 Jan 2027 under the RBI 2026 Directions, not to this case today.", "एक अनुमान: ये जाँचें RBI 2026 निर्देशों के तहत 1 जनवरी 2027 से होने वाली धोखाधड़ी पर लागू हैं, आज के इस मामले पर नहीं।"],
  "ck.claim": ["Prepare the compensation application", "मुआवज़ा आवेदन तैयार करें"],
  "ck.gap1": ["1 thing the reply should have said", "1 बात जो जवाब में होनी चाहिए थी"],
  "ck.gaps": ["{n} things the reply should have said", "{n} बातें जो जवाब में होनी चाहिए थीं"],
  "ck.claimFuture": ["See the 2027 compensation form", "2027 का मुआवज़ा फ़ॉर्म देखें"],
  "ap.whatIf": ["What-if: this is how the compensation application would look if the same fraud happened on or after 1 Jan 2027. It does not apply to this case today.", "अनुमान: अगर यही धोखाधड़ी 1 जनवरी 2027 या उसके बाद होती, तो मुआवज़ा आवेदन ऐसा दिखता। यह आज के इस मामले पर लागू नहीं है।"],
  "ap.whatIfTag": ["What-if (2027 rules)", "अनुमान (2027 नियम)"],
  "ck.clean": ["Nothing missing that the rules require", "नियमों के अनुसार कुछ नहीं छूटा"],
  "ap.compensation": ["Compensation form", "मुआवज़ा फ़ॉर्म"],
  "ap.reason.not_eligible_comp": ["Not available on these facts. Compensation needs a fraud or coercion case of ₹50,000 or less, reported to the bank and 1930 within 5 calendar days, claimed for the first time.", "इन तथ्यों पर उपलब्ध नहीं। मुआवज़े के लिए धोखाधड़ी या दबाव का मामला, ₹50,000 या कम, 5 कैलेंडर दिनों में बैंक और 1930 को रिपोर्ट, और पहली बार दावा ज़रूरी है।"],
  "bk.empty": ["Paste the bank's reply to classify it.", "वर्गीकृत करने के लिए बैंक का जवाब चिपकाएँ।"],
  "bk.decides": ["The bank decides.", "निर्णय बैंक का है।"], "bk.deadline": ["Bank deadline", "बैंक की समय सीमा"], "bk.noDeadline": ["No bank deadline yet — report to the bank first.", "अभी कोई बैंक समय सीमा नहीं — पहले बैंक को रिपोर्ट करें।"],
  "bk.history": ["Recorded replies", "दर्ज जवाब"], "bk.partialAmount": ["The reply mentions {a}. Record it as refunded?", "जवाब में {a} का उल्लेख है। क्या इसे वापसी के रूप में दर्ज करें?"],
  "bk.recordRefund": ["Record {a} as refunded", "{a} को वापसी के रूप में दर्ज करें"],
  "ap.title": ["Write a complaint", "शिकायत लिखें"],
  "ap.lede": ["We fill in a letter from the details you confirmed. Read it, change anything, then copy or print it. Nothing is sent for you.", "आपकी पुष्टि की गई जानकारी से हम पत्र भरते हैं। पढ़ें, कुछ भी बदलें, फिर कॉपी या प्रिंट करें। आपकी ओर से कुछ नहीं भेजा जाता।"],
  "ap.complaint": ["Bank complaint", "बैंक शिकायत"], "ap.reasons": ["Request written reasons", "लिखित कारण माँगें"],
  "ap.rejection": ["Respond to rejection", "अस्वीकृति का जवाब"], "ap.ombudsman": ["Ombudsman draft", "लोकपाल मसौदा"],
  "ap.ready": ["Ready to review", "समीक्षा के लिए तैयार"],
  "ap.reason.needs_bank_report": ["Not yet appropriate — complain to the bank first.", "अभी उचित नहीं — पहले बैंक से शिकायत करें।"],
  "ap.reason.needs_rejection": ["Not yet appropriate — use this after the bank rejects the complaint.", "अभी उचित नहीं — बैंक के अस्वीकार करने के बाद उपयोग करें।"],
  "ap.reason.after_bank_reply": ["Not yet appropriate — after the bank replies unfavourably or its deadline passes.", "अभी उचित नहीं — बैंक के प्रतिकूल जवाब या समय सीमा बीतने के बाद।"],
  "ap.edited": ["Edited by you", "आपके द्वारा संपादित"], "ap.regenerate": ["Rebuild from facts", "तथ्यों से दोबारा बनाएँ"],
  "ap.outdated": ["Facts changed since you edited this letter. Your wording is preserved below — compare it with the updated generated draft or rebuild.", "आपके संपादन के बाद तथ्य बदले हैं। आपका पाठ नीचे सुरक्षित है — नए मसौदे से तुलना करें या दोबारा बनाएँ।"],
  "ap.compareOpen": ["Compare with updated generated draft", "नए मसौदे से तुलना करें"],
  "ap.compareHide": ["Hide generated draft", "नया मसौदा छिपाएँ"],
  "ap.keepEdits": ["Keep my wording", "मेरा पाठ रखें"],
  "ap.lineDiff": ["Generated lines kept: {kept} · changed/removed: {changed} · added by you: {added}", "मूल पंक्तियाँ रखीं: {kept} · बदली/हटाईं: {changed} · आपकी जोड़ीं: {added}"],
  "ap.editedNotice": ["You edited this letter. The checks below verify the generated key facts and requests — not your custom additions.", "आपने यह पत्र संपादित किया है। नीचे दी जाँच आपके पुष्ट किए मुख्य तथ्यों और अनुरोधों की है — आपके जोड़े गए वाक्यों की नहीं।"],
  "ap.editedStmt": ["This generated wording was edited or removed in your letter above.", "ऊपर आपके पत्र में यह मूल वाक्य बदला या हटाया गया है।"],
  "ap.copy": ["Copy", "कॉपी करें"], "ap.copied": ["Copied", "कॉपी हो गया"], "ap.download": ["Download .txt", ".txt डाउनलोड करें"],
  "ap.print": ["Print / PDF", "प्रिंट / PDF"], "ap.sent": ["I sent this", "मैंने यह भेज दिया"], "ap.sentDone": ["Marked as sent", "भेजा गया चिह्नित"],
  "ap.disputedWarn": ["Disputed facts are listed under “To be confirmed”. Resolve them before sending.", "विवादित तथ्य “भेजने से पहले पुष्टि करें” में सूचीबद्ध हैं। भेजने से पहले उन्हें हल करें।"],
  "ap.cites": ["Rule sources used", "उपयोग किए नियम स्रोत"],
  "cl.title": ["Key facts & requests from your confirmed case", "आपके पुष्ट केस के मुख्य तथ्य और अनुरोध"],
  "cl.lede": ["Each card links a generated point to its source records, confirmation state, and what to check before sending.", "हर कार्ड एक मुख्य बिंदु को उसके रिकॉर्ड, पुष्टि स्थिति और भेजने से पहले की जाँच से जोड़ता है।"],
  "cl.summary": ["{c} confirmed · {n} to check", "{c} पुष्ट · {n} जाँचने हैं"],
  "cl.kind.factual": ["Fact you reported", "आपका बताया तथ्य"],
  "cl.kind.conditional": ["Rule estimate", "नियम आकलन"],
  "cl.kind.remedy": ["What you are asking for", "आपका अनुरोध"],
  "cl.st.user_confirmed": ["Confirmed by you", "आपकी पुष्टि"],
  "cl.st.reported_unverified": ["Reported, not yet verified", "रिपोर्ट की गई, अभी अपुष्ट"],
  "cl.st.extracted_awaiting_confirmation": ["Read from text — confirm", "पाठ से पढ़ा — पुष्टि करें"],
  "cl.st.disputed": ["Disputed — fix before sending", "विवादित — भेजने से पहले सुलझाएँ"],
  "cl.st.missing_evidence": ["Missing record", "दस्तावेज़ बाकी"],
  "cl.st.conditional_assessment": ["Depends on rules & bank review", "नियमों और बैंक जाँच पर निर्भर"],
  "cl.ver.corroborated": ["Corroborated by record", "रिकॉर्ड से पुष्ट"],
  "cl.ver.user_confirmed_only": ["Confirmed by you (no external receipt)", "आपकी पुष्टि (बिना बाहरी रसीद)"],
  "cl.refs": ["Record IDs", "रिकॉर्ड संदर्भ"],
  "cl.stmt": ["Generated wording", "मूल मसौदे का वाक्य"],
  "cl.why": ["Why this appears", "यह क्यों शामिल है"],
  "cl.sources": ["Supporting records", "सहायक रिकॉर्ड"],
  "cl.prov": ["Origin", "स्रोत"],
  "cl.superseded": ["Earlier conflicting source replaced", "बदला गया पिछला विरोधी स्रोत"],
  "cl.conflicts": ["Open disagreement", "अनसुलझी असहमति"],
  "cl.check": ["What to check before sending", "भेजने से पहले जाँचें"],
  "cl.none": ["None recorded yet", "अभी कोई दर्ज नहीं"],
  "cl.fix.evidence": ["Review in Check my evidence", "सबूत में जाँचें"],
  "cl.fix.transactions": ["Review in My payments", "मेरे भुगतान में जाँचें"],
  "cl.fix.overview": ["Review in Case summary", "केस सारांश में जाँचें"],
  "cl.fix.bank": ["Review in Bank's reply", "बैंक का जवाब में जाँचें"],
  "cl.src.ocr": ["Screenshot text", "स्क्रीनशॉट पाठ"],
  "cl.src.text": ["Message text", "संदेश पाठ"],
  "cl.src.manual": ["Entered by you", "आपकी प्रविष्टि"],
  "cl.src.bank_reply": ["Bank reply", "बैंक जवाब"],
  "cl.src.ack": ["1930 / portal receipt", "1930 / पोर्टल पावती"],
  "cl.src.sample": ["Synthetic sample", "सिंथेटिक नमूना"],
  "cl.src.confirmed": ["Confirmed", "पुष्ट"],
  "cl.src.engine": ["RBI rules calculation", "RBI नियम गणना"],
  "cl.src.mixed": ["Multiple sources", "कई स्रोत"],
  "cl.src.unrecorded": ["Origin not recorded", "स्रोत दर्ज नहीं"],
  "cl.src.none": ["Rule-based check", "नियम-आधारित जाँच"],
  "map.title": ["How your payments connect", "आपके भुगतान कैसे जुड़े हैं"],
  "map.lede": ["Shows which payments occurred before or after you notified the bank, which steps depend on unresolved facts, and what changes once confirmed.", "दिखाता है कि कौन से भुगतान बैंक को बताने से पहले या बाद में हुए, कौन से कदम अनसुलझे तथ्यों पर निर्भर हैं, और पुष्टि के बाद क्या बदलता है।"],
  "map.rel.before_report": ["Before bank report", "बैंक रिपोर्ट से पहले"],
  "map.rel.at_report": ["At bank report time", "बैंक रिपोर्ट के समय"],
  "map.rel.after_report": ["After bank report", "बैंक रिपोर्ट के बाद"],
  "map.rel.unreported": ["Bank not reported yet", "बैंक को अभी रिपोर्ट नहीं"],
  "map.rel.disputed_report": ["Depends on disputed report time", "विवादित रिपोर्ट समय पर निर्भर"],
  "map.alert.recorded": ["Alert SMS time recorded", "अलर्ट SMS समय दर्ज"],
  "map.alert.missing_uses_txn_time": ["No alert SMS time — uses debit time", "अलर्ट SMS नहीं — कटौती समय से गणना"],
  "map.alert.disputed": ["Alert SMS time disputed", "अलर्ट SMS समय विवादित"],
  "map.forkDisputed": ["Disputed fact affecting {n} payment(s)", "{n} भुगतान प्रभावित करने वाला विवादित तथ्य"],
  "map.forkMissing": ["Missing record affecting {n} payment(s) (hypothetical check)", "{n} भुगतान प्रभावित करने वाला छूटा रिकॉर्ड (अनुमानित जाँच)"],
  "map.limitRecovery": ["Partial recovery of {a} applies across the whole case and cannot be assigned to one debit alone.", "{a} की आंशिक वापसी पूरे केस पर लागू है और किसी एक कटौती से अलग नहीं जोड़ी जा सकती।"],
  "map.limitMixed": ["Payments span pre-2027 and 2027 rules. Each debit is assessed separately and caps are never combined.", "भुगतान 2027 से पहले और 2027 नियमों के बीच हैं। हर कटौती अलग आँकी जाती है और सीमाएँ कभी जोड़ी नहीं जातीं।"],
  "map.limitSingleReport": ["This tool records one bank-report time and one 1930-report time per case. If payments came from different accounts or reports, track each account separately.", "यह टूल प्रति केस एक बैंक-रिपोर्ट समय और एक 1930-रिपोर्ट समय रखता है। यदि भुगतान अलग खातों या अलग रिपोर्ट से हैं, तो प्रत्येक खाता अलग रखें।"],
  "map.limitFuture": ["A payment is dated after today. Check its date: rules are applied as they stand today, and the January 2027 directions are shown only as a separate scenario.", "एक भुगतान की तारीख आज के बाद की है। तारीख जाँचें: नियम आज की स्थिति के अनुसार लागू हैं, और जनवरी 2027 के निर्देश केवल अलग परिदृश्य के रूप में दिखते हैं।"],
  "map.scopeCase": ["Whole case · all {n} payments", "पूरा केस · सभी {n} भुगतान"],
  "map.scopeDebit": ["This payment only:", "केवल यह भुगतान:"],
  "map.anchor": ["counted from {r}, the earliest payment", "सबसे पहले भुगतान {r} से गिना गया"],
  "map.aggregate": ["{a} total across {n} payments", "{n} भुगतानों में कुल {a}"],
  "map.nearDupe": ["Same amount within 2 minutes of {r}. It has its own reference, so it is counted separately. Check your statement to confirm it is not shown twice.", "{r} के 2 मिनट के भीतर समान राशि। इसका अपना संदर्भ है, इसलिए यह अलग गिना गया है। पुष्टि के लिए अपना स्टेटमेंट देखें कि यह दो बार तो नहीं दिखा।"],
  "map.byTime": ["If it happened by {t}", "यदि यह {t} तक हुआ"],
  "map.hypothetical": ["Hypothetical", "अनुमानित"],
  "map.afterReport": ["After report:", "रिपोर्ट के बाद:"],
  "map.noneAfter": ["no payment falls after the report", "कोई भुगतान रिपोर्ट के बाद नहीं"],
  "map.stTitle": ["How steps connect across your payments", "भुगतानों के बीच आपके कदम कैसे जुड़ते हैं"],
  "map.stLede": ["Shows which payments share a reporting event or depend on resolving one record first.", "दिखाता है कि कौन से भुगतान एक ही रिपोर्ट पर निर्भर हैं या पहले एक रिकॉर्ड सुलझाने की प्रतीक्षा करते हैं।"],
  "dlm.title": ["Important dates", "ज़रूरी तारीख़ें"],
  "dlm.lede": ["Every date comes from the engine. Approximate dates may move with bank holidays.", "हर तारीख़ इंजन से आती है। अनुमानित तारीख़ें बैंक छुट्टियों से बदल सकती हैं।"],
  "dlm.ics": ["Add to calendar (.ics)", "कैलेंडर में जोड़ें (.ics)"],
  "dlm.email": ["Email reminders are not enabled in this prototype; the calendar file works offline.", "इस प्रोटोटाइप में ईमेल रिमाइंडर चालू नहीं हैं; कैलेंडर फ़ाइल ऑफ़लाइन काम करती है।"],
  "dlm.none": ["No dated deadlines yet. They start when you report.", "अभी कोई तारीख़ वाली समय सीमा नहीं। रिपोर्ट करने पर शुरू होंगी।"],
  "fm.title": ["Get family help", "परिवार की मदद लें"],
  "fm.lede": ["Let a trusted person read your case — read-only, for a short time, revocable at any moment.", "किसी भरोसेमंद व्यक्ति को केस पढ़ने दें — केवल पढ़ने के लिए, थोड़े समय के लिए, कभी भी रद्द करें।"],
  "fm.needSave": ["Save the case first. A helper link needs a saved case.", "पहले केस सहेजें। सहायक लिंक के लिए सहेजा केस चाहिए।"],
  "fm.create": ["Create read-only link", "केवल-पढ़ने का लिंक बनाएँ"], "fm.revoke": ["Revoke access", "पहुँच रद्द करें"],
  "fm.revoked": ["Access revoked. Existing helper sessions end immediately.", "पहुँच रद्द। मौजूदा सहायक सत्र तुरंत समाप्त।"],
  "fm.link": ["Share this link privately. It works once within 15 minutes; the helper session lasts 30 minutes.", "यह लिंक निजी रूप से साझा करें। यह 15 मिनट में एक बार काम करता है; सहायक सत्र 30 मिनट चलता है।"],
  "fm.share": ["Share (WhatsApp, SMS…)", "शेयर करें (WhatsApp, SMS…)"],
  "fm.shareText": ["Please help me with my fraud case. This read-only link works once, for 15 minutes.", "मेरे फ्रॉड केस में मदद करें। यह केवल-पढ़ने वाला लिंक 15 मिनट में एक बार काम करता है।"],
  "fm.scope": ["The helper can read facts, the assessment, the plan and drafts. They cannot change facts.", "सहायक तथ्य, आकलन, योजना और मसौदे पढ़ सकता है। तथ्य नहीं बदल सकता।"],
  "fm.helperView": ["You are viewing this case as a helper. Facts cannot be changed.", "आप यह केस सहायक के रूप में देख रहे हैं। तथ्य नहीं बदले जा सकते।"],
  "fm.error": ["Could not create the link. Try again.", "लिंक नहीं बन सका। फिर प्रयास करें।"],
  "pk.title": ["My documents", "मेरे दस्तावेज़"],
  "pk.lede": ["One document for the bank, the police or the Ombudsman: facts, sources, assessment, deadlines and change history.", "बैंक, पुलिस या लोकपाल के लिए एक दस्तावेज़: तथ्य, स्रोत, आकलन, समय सीमाएँ और बदलाव का इतिहास।"],
  "pk.print": ["Save as PDF / print", "PDF सहेजें / प्रिंट करें"], "pk.download": ["Download .txt", ".txt डाउनलोड करें"],
  "pk.notice": ["Not legal advice. The bank decides.", "यह कानूनी सलाह नहीं है। निर्णय बैंक का है।"],
  "pk.fingerprint": ["Document fingerprint (proves it was not changed)", "दस्तावेज़ फ़िंगरप्रिंट (बदलाव न होने का प्रमाण)"],
  "common.close": ["Close", "बंद करें"],
  "guide.next": ["Next", "आगे"],
  "guide.twin": ["If a date matters, act before it — see What to do next.", "अगर कोई तारीख़ मायने रखती है, उससे पहले कदम उठाएँ — आगे क्या करें देखें।"],
  "guide.evidence": ["Once everything matches, write your complaint.", "सब मेल खाने पर शिकायत लिखें।"],
  "guide.transactions": ["Check your evidence for each payment.", "हर भुगतान के सबूत जाँचें।"],
  "guide.strategy": ["Start with the first card marked “Do this now”.", "“अभी करें” वाले पहले कार्ड से शुरू करें।"],
  "guide.bank": ["Follow the steps shown, or write a reply in Write a complaint.", "दिखाए कदम अपनाएँ, या शिकायत लिखें में जवाब लिखें।"],
  "guide.appeals": ["Send it to your bank's grievance officer and keep the complaint number they give you.", "इसे बैंक के शिकायत अधिकारी को भेजें और मिली शिकायत संख्या संभालकर रखें।"],
  "guide.deadlines": ["Add them to your calendar so you don't miss one.", "इन्हें कैलेंडर में जोड़ें ताकि कोई छूटे नहीं।"],
  "guide.family": ["Send the link privately. It works once, within 15 minutes.", "लिंक निजी रूप से भेजें। यह 15 मिनट में एक बार काम करता है।"],
  "guide.packet": ["Keep this file. Share it with the bank, police or Ombudsman when they ask.", "यह फ़ाइल रखें। बैंक, पुलिस या लोकपाल माँगें तो साझा करें।"],
  "plain.customer_liable": ["Because the payment was approved with your OTP/PIN, the current RBI rules say you carry this loss until you tell the bank. You can still try to get frozen money back and ask the bank to waive the loss.", "क्योंकि भुगतान आपके OTP/PIN से स्वीकृत हुआ, वर्तमान RBI नियमों के अनुसार बैंक को बताने तक नुकसान आपका है। फिर भी आप फ्रीज़ पैसा वापस माँग सकते हैं और बैंक से नुकसान माफ़ करने को कह सकते हैं।"],
  "plain.zero_liability": ["If the bank accepts these facts, you should not carry this loss.", "अगर बैंक ये तथ्य मानता है, तो यह नुकसान आपका नहीं होना चाहिए।"],
  "plain.limited_liability": ["Your share of the loss is capped. The bank decides the final amount.", "आपके नुकसान की सीमा तय है। अंतिम राशि बैंक तय करेगा।"],
  "plain.bank_policy": ["Because it was reported after the time limit, the bank's own policy decides how much you get back.", "क्योंकि रिपोर्ट समय-सीमा के बाद हुई, कितना वापस मिलेगा यह बैंक की अपनी नीति तय करेगी।"],
  "plain.compensation": ["For eligible transactions on or after 1 January 2027, the bank checks eligibility. An individual with a qualifying gross loss of ₹50,000 or less may receive 85% of the loss after recoveries, up to ₹25,000, once in a lifetime. Reporting to both the bank and NCRP or 1930 within five calendar days is required.", "1 जनवरी 2027 या उसके बाद के पात्र लेनदेन के लिए बैंक पात्रता जाँचता है। कुल पात्र नुकसान ₹50,000 या कम होने पर व्यक्ति को वसूली घटाने के बाद बचे नुकसान का 85%, अधिकतम ₹25,000, जीवन में एक बार मिल सकता है। पाँच कैलेंडर दिनों में बैंक और NCRP या 1930 दोनों को रिपोर्ट करना ज़रूरी है।"],
  "plain.post_report_reversal": ["Money taken after you reported is the bank's responsibility.", "रिपोर्ट के बाद गया पैसा बैंक की ज़िम्मेदारी है।"],
  "plain.conditional": ["This still depends on details we don't have yet.", "यह अभी उन जानकारियों पर निर्भर है जो हमारे पास नहीं हैं।"],
  "sh.title": ["Hide private details", "निजी जानकारी छिपाएँ"],
  "sh.lede": ["Mask personal details before you share a screenshot. Everything happens in this browser; the image is never uploaded.", "स्क्रीनशॉट साझा करने से पहले निजी विवरण छिपाएँ। सब कुछ इसी ब्राउज़र में होता है; छवि कभी अपलोड नहीं होती।"],
  "sh.choose": ["Choose a screenshot", "स्क्रीनशॉट चुनें"],
  "sh.hint": ["Drag across any area to mask it. Keep the amount, date and reference visible — they are your evidence.", "किसी भी हिस्से पर खींचकर उसे छिपाएँ। राशि, तारीख़ और संदर्भ दिखने दें — वही आपका सबूत है।"],
  "sh.detect": ["Suggest masks (on-device OCR)", "मास्क सुझाएँ (डिवाइस पर OCR)"],
  "sh.detecting": ["Reading the image on this device…", "इस डिवाइस पर छवि पढ़ी जा रही है…"],
  "sh.found": ["{n} suggested mask(s) for phone numbers, emails or long account/card numbers. Review before sharing — automatic detection can miss things.", "फ़ोन नंबर, ईमेल या लंबे खाता/कार्ड नंबर के लिए {n} सुझाए गए मास्क। साझा करने से पहले जाँचें — स्वचालित पहचान चूक सकती है।"],
  "sh.none": ["No phone numbers, emails or long account numbers detected. Mask anything else by dragging.", "कोई फ़ोन नंबर, ईमेल या लंबा खाता नंबर नहीं मिला। बाकी कुछ भी खींचकर छिपाएँ।"],
  "sh.fail": ["On-device OCR is unavailable. You can still mask by dragging.", "डिवाइस पर OCR उपलब्ध नहीं। आप फिर भी खींचकर छिपा सकते हैं।"],
  "sh.undo": ["Undo", "पूर्ववत करें"], "sh.clear": ["Clear masks", "मास्क हटाएँ"],
  "sh.download": ["Download masked copy", "छिपाई गई प्रति डाउनलोड करें"],
  "sh.saved": ["Masked copy downloaded. Its fingerprint was added to the evidence index; metadata was removed.", "छिपाई गई प्रति डाउनलोड हुई। उसका फ़िंगरप्रिंट सबूत सूची में जुड़ा; मेटाडेटा हटाया गया।"],
  "sh.masks": ["{n} mask(s)", "{n} मास्क"],
};

/* Recovery path (preview) and reporting log. */
Object.assign(S, {
  "srcl.report_log": ["Your reporting log", "आपका रिपोर्टिंग लॉग"],
  "rp.preview": ["Preview: recovery path", "प्रीव्यू: रिकवरी का रास्ता"], "rp.previewOff": ["Switch to the usual view", "सामान्य दृश्य पर जाएँ"],
  "rp.now": ["Do this now", "अभी यह करें"], "rp.step": ["Step {n} of 5", "5 में से चरण {n}"],
  "rp.st.done": ["Done", "हो गया"], "rp.st.current": ["Now", "अभी"], "rp.st.todo": ["Later", "बाद में"],
  "rp.protect": ["Stay protected", "सुरक्षित रहें"], "rp.facts": ["Check the facts", "तथ्य जाँचें"],
  "rp.settle": ["Settle what changes your outcome", "जो नतीजा बदलता है, उसे तय करें"], "rp.complaint": ["Your complaint", "आपकी शिकायत"],
  "rp.next": ["What happens next", "आगे क्या होगा"],
  "rp.protect.d": ["Report to 1930 and to your bank immediately. Then note when you did.", "तुरंत 1930 और अपने बैंक को रिपोर्ट करें। फिर लिखें कि कब किया।"],
  "rp.protect.ok": ["You told us when you reported to 1930 and to your bank.", "आपने बताया कि 1930 और बैंक को कब रिपोर्ट किया।"],
  "rp.facts.d": ["Make sure each payment has its amount, time and reference.", "हर भुगतान की राशि, समय और संदर्भ सही हों।"],
  "rp.facts.ok": ["Your payments and answers are complete.", "आपके भुगतान और जवाब पूरे हैं।"],
  "rp.facts.missing": ["Still missing", "अभी बाकी"],
  "rp.settle.d": ["Two of your records disagree, and the answer changes what you may get back.", "आपके दो रिकॉर्ड अलग बात कहते हैं, और इससे बदलता है कि आपको क्या वापस मिल सकता है।"],
  "rp.settle.ok": ["No disagreement changes your outcome.", "कोई असहमति आपका नतीजा नहीं बदलती।"],
  "rp.settle.impact": ["Which one is right changes {p} route(s) and {d} date(s).", "कौन सही है, इससे {p} रास्ते और {d} तारीख़ें बदलती हैं।"],
  "rp.settle.more": ["{n} more to check", "{n} और जाँचने हैं"], "rp.settle.go": ["Settle this", "इसे तय करें"],
  "rp.complaint.d": ["Write to your bank. Every point in the letter shows where it came from.", "बैंक को लिखें। पत्र की हर बात बताती है कि वह कहाँ से आई।"],
  "rp.complaint.wait": ["Settle step 3 first, so the letter does not state a disputed fact.", "पहले चरण 3 तय करें, ताकि पत्र में कोई विवादित बात न जाए।"],
  "rp.complaint.kept": ["Your edited letter is kept.", "आपका बदला हुआ पत्र सुरक्षित है।"],
  "rp.complaint.sent": ["You marked it sent on {d}.", "आपने इसे {d} को भेजा हुआ चिह्नित किया।"],
  "rp.complaint.notRecovery": ["Sending a complaint is not the same as getting money back. The bank decides.", "शिकायत भेजना पैसा वापस मिलना नहीं है। निर्णय बैंक का है।"],
  "rp.next.d": ["Watch the dates below. If the bank misses one or says no, you can escalate.", "नीचे की तारीख़ें देखें। बैंक समय चूके या मना करे, तो आप आगे शिकायत कर सकते हैं।"],
  "rp.next.dates": ["Coming dates", "आने वाली तारीख़ें"], "rp.next.none": ["No dated deadline yet. Dates appear once your report times are known.", "अभी कोई तारीख़ नहीं। रिपोर्ट का समय पता होने पर तारीख़ें दिखेंगी।"],
  "rp.all": ["All five steps", "सभी पाँच चरण"],
  "rl.note": ["Note what happened", "जो हुआ वह लिखें"], "rl.correct": ["Add or correct", "जोड़ें या सुधारें"],
  "rl.ncrp": ["1930 / cybercrime.gov.in", "1930 / cybercrime.gov.in"], "rl.bank": ["Your bank", "आपका बैंक"],
  "rl.call": ["Call 1930", "1930 पर कॉल करें"], "rl.online": ["Report online", "ऑनलाइन रिपोर्ट करें"],
  "rl.bankHow": ["Call the number on the back of your card or in your bank's app, or use the app's fraud report option.", "कार्ड के पीछे या बैंक ऐप में दिए नंबर पर कॉल करें, या ऐप में धोखाधड़ी रिपोर्ट विकल्प का उपयोग करें।"],
  "rl.attempted": ["Couldn't get through", "बात नहीं हो पाई"], "rl.contacted": ["I got through", "बात हो गई"],
  "rl.when": ["When did you report? (date and time)", "आपने कब रिपोर्ट किया? (तारीख़ और समय)"],
  "rl.ref": ["Reference number they gave you", "उन्होंने जो संदर्भ संख्या दी"], "rl.save": ["Save", "सहेजें"],
  "rl.ev.opened": ["You opened {c}", "आपने {c} खोला"], "rl.ev.attempted": ["You tried, but couldn't get through", "आपने कोशिश की, पर बात नहीं हुई"],
  "rl.ev.contacted": ["You got through", "आपकी बात हो गई"], "rl.ev.reported_at": ["You said you reported at {t}", "आपने बताया कि {t} पर रिपोर्ट किया"],
  "rl.ev.acknowledgement": ["Reference you were given: {r}", "आपको मिला संदर्भ: {r}"],
  "rl.noted": ["noted on this device {t}", "इस डिवाइस पर {t} लिखा गया"],
  "rl.used": ["Report time used: {t}", "उपयोग किया गया रिपोर्ट समय: {t}"],
  "rl.documented": ["A document you added agrees.", "आपके जोड़े दस्तावेज़ से मेल खाता है।"],
  "rl.undocumented": ["Not yet backed by a document. Add the bank's SMS, email or complaint receipt in Check my evidence.", "अभी किसी दस्तावेज़ से पुष्टि नहीं। बैंक का SMS, ईमेल या शिकायत रसीद 'मेरे सबूत जाँचें' में जोड़ें।"],
  "rl.disputed": ["Two times disagree. Settle it in step 3.", "दो समय अलग हैं। चरण 3 में तय करें।"],
  "rl.notProof": ["Times noted on this device are your own notes. They are not proof that the bank or 1930 received your report.", "इस डिवाइस पर लिखे समय आपके अपने नोट हैं। ये इस बात का सबूत नहीं कि बैंक या 1930 को आपकी रिपोर्ट मिली।"],
  "rl.err.invalid": ["Enter the date and the time.", "तारीख़ और समय दोनों भरें।"],
  "rl.err.future": ["That time is in the future. Enter when you actually reported.", "यह समय भविष्य का है। वही समय भरें जब आपने सच में रिपोर्ट किया।"],
  "rl.err.before_debit": ["That is before the first payment left your account. Check the date.", "यह आपके खाते से पहला भुगतान जाने से पहले का समय है। तारीख़ जाँचें।"],
  "rl.ackHint": ["1930 gives a 14-digit acknowledgement number.", "1930 से 14 अंकों की पावती संख्या मिलती है।"],
});
/* Hindi for the engine's explanatory notes; the engine text stays canonical in English. */
const NOTE_HI = {
  "Calculated from the dates you entered. RBI does not state a rounding rule; we round down in paise. The bank decides.": "आपकी दर्ज तारीख़ों से गणना। RBI गोलाई का नियम नहीं बताता; हम पैसे में नीचे की ओर गोल करते हैं। निर्णय बैंक का है।",
  "Cap depends on your account type.": "सीमा आपके खाते के प्रकार पर निर्भर है।",
  "Even after a reporting window closes, ask the bank to consider a waiver or goodwill credit under its board-approved policy. A missed window never means nothing can be done.": "रिपोर्टिंग अवधि बीतने के बाद भी बैंक से उसकी नीति के अंतर्गत छूट या सद्भावना क्रेडिट पर विचार करने को कहें। अवधि चूकने का अर्थ यह नहीं कि कुछ नहीं हो सकता।",
  "If the bank rejects the complaint or does not respond by the deadline, complain to the RBI Integrated Ombudsman. Waiting periods are not encoded here; check the current scheme.": "यदि बैंक शिकायत अस्वीकार करे या समय सीमा तक जवाब न दे, तो RBI एकीकृत लोकपाल से शिकायत करें। प्रतीक्षा अवधि यहाँ दर्ज नहीं है; वर्तमान योजना जाँचें।",
  "Liable only to the extent not eligible for compensation, until reported.": "रिपोर्ट करने तक, केवल उतनी राशि के लिए देयता जो मुआवज़े के योग्य नहीं है।",
  "Para 4(15A) names credentials obtained by fraud and approvals given under coercion or duress. A payment you approved freely is not named, so no amount is shown. The bank classifies your complaint (para 76K); ask it in writing.": "पैरा 4(15A) में धोखे से ली गई जानकारी और दबाव या धमकी में दी गई मंज़ूरी शामिल हैं। अपनी मर्ज़ी से किया गया भुगतान इसमें नहीं लिखा है, इसलिए कोई राशि नहीं दिखाई गई। आपकी शिकायत को बैंक वर्गीकृत करता है (पैरा 76K); उससे लिखित में पूछें।",
  "Outcome depends on the bank's board-approved policy.": "परिणाम बैंक की बोर्ड-स्वीकृत नीति पर निर्भर है।",
  "Report to 1930 or cybercrime.gov.in immediately and ask the bank to freeze the receiving account. Frozen sums may be restored through the I4C Money Restoration Module using the 14-digit acknowledgement. Press reports describe restoration of small amounts without a court order; verify the current MHA SOP before relying on it.": "तुरंत 1930 या cybercrime.gov.in पर रिपोर्ट करें और बैंक से प्राप्तकर्ता खाता फ्रीज़ करने को कहें। फ्रीज़ राशि 14 अंकों की पावती से I4C धन वापसी मॉड्यूल के ज़रिए लौट सकती है। समाचारों के अनुसार छोटी राशि बिना कोर्ट आदेश के लौटाई गई है; भरोसा करने से पहले वर्तमान MHA SOP जाँचें।",
  "Reporting time does not affect this pathway.": "रिपोर्ट का समय इस रास्ते को प्रभावित नहीं करता।",
  "The customer bears the loss until the bank is notified.": "बैंक को सूचना देने तक नुकसान ग्राहक का है।",
};
const trNote = (n) => (lang() === "hi" ? NOTE_HI[n] ?? n : n);
const lang = () => (ctx?.lang() === "hi" ? "hi" : "en");
export { s as wsText };
function s(key, params = {}) {
  const row = S[key];
  let text = row ? row[lang() === "hi" ? 1 : 0] : key;
  for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (p) => (p === undefined || p === null ? "—" : `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ───────────── clock ───────────── */
function nowIso() { return new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19) + "+05:30"; }
const today = () => nowIso().slice(0, 10);
const localToIso = (v) => (v ? `${v.length === 10 ? `${v}T12:00` : v.slice(0, 16)}:00+05:30` : null);
const isoToLocal = (iso) => (iso ? W.normalize("occurredAt", iso).slice(0, 16) : "");
function fmtWhen(iso) {
  if (!iso) return "—";
  const n = W.normalize("occurredAt", iso);
  const [y, m, d] = n.slice(0, 10).split("-");
  const mon = (lang() === "hi"
    ? ["जन", "फ़र", "मार्च", "अप्रै", "मई", "जून", "जुला", "अग", "सित", "अक्टू", "नव", "दिस"]
    : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])[Number(m) - 1];
  return `${Number(d)} ${mon} ${y}${n.length > 10 ? `, ${n.slice(11, 16)}` : ""}`;
}
const fmtDate = (d) => (d ? fmtWhen(d.slice(0, 10)) : "—");
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/* ───────────── naming ───────────── */
function pathName(p) {
  let name = s(`kind.${p.kind}`);
  if (/\.bank$/.test(p.id.split("#")[0])) name += ` · ${s("variant.bank")}`;
  if (/\.third_party$/.test(p.id.split("#")[0])) name += ` · ${s("variant.third_party")}`;
  const txn = p.id.includes("#") ? p.id.split("#")[1] : null;
  return txn ? `${name} · ${txn}` : name;
}
const statusChip = (st) => `<span class="ws-status st-${esc(st)}">${esc(s(`status.${st}`))}</span>`;
/* The engine keeps "depends on missing details" when answers are unknown; if one requirement is already false, say so. */
const failNote = (p) => p && p.status === "conditional" && p.conditions?.some((c) => c.met === false)
  ? `<span class="ws-status st-window_closed">${esc(s("status.failedOne"))}</span>` : "";
const dlChip = (st) => `<span class="ws-status dl-${esc(st)}">${esc(s(`dl.${st}`))}</span>`;
const regimeChip = (r) => (r ? `<span class="ws-regime">${esc(s(`regime.${r}`))}</span>` : "");
const fieldName = (f) => s(`field.${f}`);
const fmtValue = (field, v) => (field === "amountPaise" || field === "recoveredPaise" ? money(Number(v)) : /At$/.test(field) ? fmtWhen(String(v)) : String(v));
const srcLabel = (src) => s(`srcl.${src}`);
/* Source labels become CSS class names, so only the engine's known sources may reach the markup. */
const SOURCE_VALUES = new Set(["ocr", "text", "manual", "bank_reply", "ack", "sample", "report_log", "confirmed"]);
const safeSrc = (src) => (SOURCE_VALUES.has(src) ? src : "manual");
const srcChip = (src) => `<span class="ws-src src-${safeSrc(src)}">${esc(srcLabel(safeSrc(src)))}</span>`;
const condMark = (m) => (m === true ? "✓" : m === false ? "✗" : "?");
function primaryPathway(a) {
  const order = ["compensation", "zero_liability", "limited_liability", "post_report_reversal", "bank_policy", "customer_liable"];
  for (const kind of order) {
    const p = a.pathways.find((x) => x.kind === kind && (x.status === "likely" || x.status === "conditional"));
    if (p) return p;
  }
  return a.pathways.find((x) => x.status !== "guidance" && x.status !== "not_applicable") || a.pathways[0];
}

/* ───────────── derived state ───────────── */
let derivedActions = new Map();
let derivedActionList = [];
function derived() {
  const asOf = nowIso();
  const a = assess(model.facts, asOf);
  const contradictions = W.findContradictions(model, asOf);
  const reply = model.bankReplies.at(-1) ?? null;
  const strategy = W.buildStrategy(model, a, { asOf, contradictions, bankReplyClass: reply?.cls ?? null });
  derivedActions = new Map(strategy.map((x) => [x.id, x.cls]));
  derivedActionList = strategy;
  const inv = W.investigate(model, a);
  const ready = W.readiness(model, a, contradictions);
  const disputedPaths = new Set(contradictions.filter((c) => c.impacts[0] !== "none").flatMap((c) => c.affectedPathways));
  const actionMap = W.buildConditionalActionMap(model, a, contradictions, { bankReplyClass: reply?.cls ?? null, asOf });
  return { asOf, a, contradictions, reply, strategy, inv, ready, disputedPaths, actionMap };
}

/* ───────────── persistence ───────────── */
const authHeaders = () => {
  const token = helper?.token ?? saved?.token;
  return { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) };
};
function readOnly() { return Boolean(helper); }
async function api(path, method = "GET", body) {
  const res = await fetch(path, { method, headers: authHeaders(), ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}`);
  return res.status === 204 ? {} : res.json();
}
async function saveCase() {
  if (!model || readOnly()) return;
  if (!W.storable(model)) { saveState = "error"; renderHead(); return; }
  saveState = "saving"; renderHead();
  try {
    const out = await api("cases", "POST", { facts: W.toStored(model), lang: lang() });
    saved = { caseId: out.case_id, token: out.case_token };
    try { localStorage.setItem(CASE_KEY, JSON.stringify(saved)); } catch { /* storage unavailable */ }
    // net_link.js links this case to a W.A.P.A.S. Network incident when one was handed off.
    window.dispatchEvent(new CustomEvent("wapas:case-saved", { detail: { caseId: saved.caseId } }));
    saveState = "saved";
  } catch { saveState = "error"; }
  render();
}
function persist() {
  if (!saved || readOnly()) return;
  clearTimeout(saveTimer);
  saveState = "saving";
  saveTimer = setTimeout(async () => {
    try {
      if (!W.storable(model)) throw new Error("not storable");
      await api(`cases/${encodeURIComponent(saved.caseId)}`, "PATCH", W.toStored(model));
      saveState = "saved";
    } catch { saveState = "error"; }
    renderHead();
  }, 500);
  renderHead();
}
async function deleteSaved() {
  if (!saved) return;
  try { await api(`cases/${encodeURIComponent(saved.caseId)}`, "DELETE"); } catch { /* already gone */ }
  try { localStorage.removeItem(CASE_KEY); sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  saved = null; saveState = "local"; lastHelperUrl = null;
  render();
  flash(s("save.deleted"));
}
export function savedCaseRef() {
  try { const v = JSON.parse(localStorage.getItem(CASE_KEY) || "null"); return v && v.caseId && v.token ? v : null; } catch { return null; }
}
export async function resumeSaved() {
  const ref = savedCaseRef();
  if (!ref) return false;
  saved = ref;
  try {
    const out = await api(`cases/${encodeURIComponent(ref.caseId)}`);
    const restored = W.restoreModel(out.facts);
    if (!restored) throw new Error("unreadable case");
    model = restored; saveState = "saved"; helper = null; oneClickDemo = false;
    open();
    return true;
  } catch {
    saved = null;
    try { localStorage.removeItem(CASE_KEY); } catch { /* ignore */ }
    return false;
  }
}
export async function openShared(caseId, token, scope) {
  helper = { token, scope };
  saved = { caseId, token: null };
  const out = await api(`cases/${encodeURIComponent(caseId)}`);
  const restored = W.restoreModel(out.facts);
  if (!restored) throw new Error("unreadable case");
  model = restored; oneClickDemo = false;
  open();
}

/* Apply a confirmed-fact change: history entry, re-render, persist (preserves custom drafts and flags them outdated). */
function commit(facts, reason, detail) {
  model = W.recordChange(model, facts, nowIso(), reason, detail);
  selectedVersion = null;
  render();
  persist();
}
function update(next) { model = next; render(); persist(); }

/* ───────────── public entry points ───────────── */
export function initWorkspace(helpers) { ctx = helpers; }
export function openCase(newModel) {
  model = newModel; oneClickDemo = false; saved = null; helper = null; saveState = "local"; lastHelperUrl = null;
  current = "overview"; twin = {}; twinReply = "none"; selectedVersion = null;
  open();
}
export function openDemo({ readOnly: ro = false } = {}) {
  model = demoModel(); oneClickDemo = true;
  saved = null; saveState = "local"; lastHelperUrl = null; current = "overview"; twin = {}; twinReply = "none";
  helper = ro ? { token: null, scope: "read" } : null;
  open();
}
export function hasCase() { return Boolean(model); }
/* Guided recovery hands its case over once; later guide updates become history entries on
   that same case, so nothing done in the workspace is discarded. `change` is null on first handoff. */
export function continueFromGuide(guideModel, change, module = "overview") {
  if (!model && change) {
    try { model = W.restoreModel(JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null") ?? {}); } catch { model = null; }
    oneClickDemo = false;
  }
  const same = change && model && !model.synthetic && !helper && model.facts.transactions.some((t) => t.id === change.txnId);
  if (!same) {
    openCase(guideModel);
  } else {
    let facts = { ...model.facts, ...change.caseFields };
    if (Object.keys(change.txn).length) facts = { ...facts, transactions: facts.transactions.map((t) => (t.id === change.txnId ? { ...t, ...change.txn } : t)) };
    if (Object.keys(change.caseFields).length || Object.keys(change.txn).length) model = W.recordChange(model, facts, nowIso(), "details_changed");
    current = "overview";
    open();
    persist();
  }
  if (module !== "overview") go(module);
}
function stashDraft() {
  if (!model || helper || oneClickDemo) return;
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(W.toStored(model))); } catch { /* storage unavailable */ }
}
export function draftAvailable() {
  try {
    const draft = W.restoreModel(JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null") ?? {});
    return Boolean(draft);
  } catch { return false; }
}
export function resumeDraft() {
  try {
    const restored = W.restoreModel(JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null") ?? {});
    if (!restored) return false;
    model = restored; oneClickDemo = false; saved = null; helper = null; saveState = "local";
    open();
    return true;
  } catch { return false; }
}
export async function forgetCase() {
  if (saved && !readOnly()) await deleteSaved();
  try { localStorage.removeItem(CASE_KEY); } catch { /* ignore */ }
  try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  model = null; saved = null;
}
export function isOpen() { return Boolean(model) && !$("#screen-workspace").hidden; }
export function render() {
  if (!model) return;
  stashDraft();
  renderHead();
  renderNav();
  const d = derived();
  renderProvisional(d);
  const fn = { overview: pathPreview() ? renderPath : renderOverview, twin: renderTwin, evidence: renderEvidence, transactions: renderTransactions,
    strategy: renderStrategy, bank: renderBank, appeals: renderAppeals, deadlines: renderDeadlines, family: renderFamily, packet: renderPacket }[current];
  const panel = $("#wsPanel");
  panel.dataset.module = current;
  fn(panel, d);
  if (readOnly()) lockInputs(panel);
  animateCounts(panel);
}
const lastCounts = new Map();
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* Money totals glide from their previous value (380ms); final text is always the exact engine value. */
function animateCounts(root) {
  $$("[data-count]", root).forEach((el, i) => {
    const key = `${current}:${i}`;
    const to = Number(el.dataset.count);
    const from = lastCounts.has(key) ? lastCounts.get(key) : to;
    lastCounts.set(key, to);
    if (from === to || reducedMotion()) return;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / 380);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = money(Math.round((from + (to - from) * eased) / 100) * 100);
      if (k < 1) requestAnimationFrame(step); else el.textContent = money(to);
    };
    requestAnimationFrame(step);
  });
}
function open() {
  ctx.show("workspace");
  render();
}
export function go(mod) {
  if (!MODULES.includes(mod)) return;
  if (mod !== "evidence") changeReceipt = null;
  current = mod;
  render();
  const panel = $("#wsPanel");
  panel.classList.remove("ws-enter"); void panel.offsetWidth; panel.classList.add("ws-enter");
  if (window.matchMedia("(max-width: 900px)").matches) $("#screen-workspace").scrollIntoView({ block: "start" });
}

/* Synthetic demo: a current-law case dated relative to today, clearly labelled. */
export function demoModel() {
  const t = today();
  const day = (n) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const facts = {
    transactions: [{ id: "UPI634100218893", occurredAt: `${day(-3)}T19:10:00+05:30`, amountPaise: 1840000, bankAlertAt: `${day(-3)}T19:10:00+05:30` }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer",
    reportedToNcrpAt: `${day(-3)}T21:05:00+05:30`, ncrpAckNumber: "31511260012345", compensationUsedBefore: false,
  };
  const m = W.newModel(facts, nowIso(), true);
  m.provenance = { "UPI634100218893:amountPaise": "sample", "UPI634100218893:occurredAt": "sample", "UPI634100218893:bankAlertAt": "sample", "case:reportedToNcrpAt": "manual", "case:ncrpAckNumber": "manual" };
  m.txnMeta = { UPI634100218893: { group: "A", payee: "kyc.update@ybl" } };
  return m;
}

/* One-click route to the real contradiction pipeline (synthetic, labelled).
   The user says she called the bank at 21:20 on the day of the fraud; a second ₹6,000
   debit followed the next morning; the bank's complaint receipt says 14:00 that day.
   Under the 2017 rules (para 7(i)) loss after reporting is the bank's, so which time is
   true decides who bears the ₹6,000. The amount conflict (₹18,400 vs ₹20,000) is kept as
   the harmless counter-example. Nothing is resolved until the user chooses a value. */
export function openContradictionDemo() {
  const base = demoModel();
  const t = today();
  const day = (n) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const txnId = base.facts.transactions[0]?.id ?? "UPI634100218893";
  const second = { id: "UPI634100219104", occurredAt: `${day(-2)}T11:05:00+05:30`, amountPaise: 600000, bankAlertAt: `${day(-2)}T11:05:00+05:30` };
  const facts = { ...base.facts, transactions: [...base.facts.transactions, second], reportedToBankAt: `${day(-3)}T21:20:00+05:30` };
  oneClickDemo = true;
  model = W.recordChange({
    ...base,
    provenance: { ...base.provenance, [`${txnId}:amountPaise`]: "sample", [`${second.id}:amountPaise`]: "sample", [`${second.id}:occurredAt`]: "sample", [`${second.id}:bankAlertAt`]: "sample", "case:reportedToBankAt": "manual" },
    txnMeta: { ...base.txnMeta, [second.id]: { group: "A", payee: "kyc.update@ybl" } },
    candidates: [
      { id: "demo-conflict-report", field: "reportedToBankAt", txnId: null, value: `${day(-2)}T14:00:00+05:30`, source: "bank_reply", status: "open" },
      { id: "demo-conflict-amount", field: "amountPaise", txnId, value: 2000000, source: "text", status: "open" },
    ],
    bankReplies: [{ receivedOn: day(-2), text: `Your complaint has been registered on ${day(-2)} 14:00. Ref CMP88213. Liability is under review.`, cls: "UNCLASSIFIED_RULE_ONLY" }],
  }, facts, nowIso(), "created", "Synthetic contradiction demo");
  saved = null; saveState = "local"; lastHelperUrl = null; helper = null;
  current = "evidence"; twin = {}; twinReply = "none"; selectedVersion = null; pendingEvidence = null;
  open();
}

/* ───────────── shell ───────────── */
function renderHead() {
  const head = $("#wsHead");
  if (!head || !model) return;
  const regimes = [...new Set(model.facts.transactions.map((t) => (Date.parse(t.occurredAt) >= Date.parse("2027-01-01T00:00:00+05:30") ? "R2027" : "R2017")))];
  const badges = [
    model.synthetic ? `<span class="chip chip-amber">${esc(s("ws.synthetic"))}</span>` : "",
    readOnly() ? `<span class="chip chip-red">${esc(s("ws.readonly"))}</span>` : "",
  ].join("");
  let saveHtml = "";
  if (!readOnly()) {
    if (!saved) {
      saveHtml = `<div class="ws-save-box"><button class="btn btn-secondary" id="wsSaveBtn" type="button">${esc(s("save.button"))}</button><p class="ws-save-note">${esc(saveState === "error" ? s("save.error") : s("save.local"))}</p></div>`;
    } else {
      saveHtml = `<div class="ws-save-box"><span class="ws-saved ${saveState}"><span class="ws-saved-dot" aria-hidden="true"></span>${esc(s(`save.${saveState === "local" ? "saved" : saveState}`))}</span><button class="btn btn-quiet" id="wsDeleteBtn" type="button">${esc(s("save.delete"))}</button></div>`;
    }
  }
  head.innerHTML = `<div class="ws-head-copy"><span class="eyebrow">${esc(s("ws.eyebrow"))}</span>
    <h1 class="ws-title" id="wsTitle">${esc(s("ws.title"))}</h1>
    <p class="ws-sub">${esc(s("ws.sub", { n: model.facts.transactions.length, regimes: regimes.map((r) => s(`regime.${r}`)).join(" + "), today: fmtDate(today()) }))}</p>
    <div class="ws-badges">${badges}</div></div>${saveHtml}`;
  $("#wsSaveBtn")?.addEventListener("click", () => void saveCase());
  $("#wsDeleteBtn")?.addEventListener("click", () => void deleteSaved());
}
function renderNav() {
  const nav = $("#wsNav");
  const item = (m, i) => `<button type="button" class="ws-nav-item${m === current ? " active" : ""}" data-module="${m}" aria-pressed="${m === current}"><span class="ws-nav-num">${String(i + 1).padStart(2, "0")}</span><span>${esc(s(`nav.${m}`))}</span></button>`;
  nav.innerHTML = CORE.map(item).join("") + `<span class="ws-nav-group" role="presentation">${esc(s("nav.more"))}</span>` + MORE.map((m, i) => item(m, i + CORE.length)).join("");
  nav.insertAdjacentHTML("beforeend", `<button type="button" class="ws-nav-item ws-nav-quiet" data-privacy="1" data-safe="1"><span class="ws-nav-num">·</span><span>${esc(s("nav.privacy"))}</span></button>`);
  $$("button[data-module]", nav).forEach((b) => b.addEventListener("click", () => go(b.dataset.module)));
  $("[data-privacy]", nav).addEventListener("click", () => ctx.show("privacy"));
  const bottom = $("#wsBottomNav");
  bottom.innerHTML = BOTTOM.map((m) => `<button type="button" data-module="${m}" class="${m === current ? "active" : ""}" aria-pressed="${m === current}">${esc(s(`nav.${m}`))}</button>`).join("");
  $$("button", bottom).forEach((b) => b.addEventListener("click", () => go(b.dataset.module)));
}
function renderProvisional(d) {
  const box = $("#wsProvisional");
  const material = d.contradictions.filter((c) => c.impacts[0] !== "none");
  // The recovery path already leads with the disagreement, so the banner would repeat it there.
  if (!material.length || (current === "overview" && pathPreview())) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = `<span>${esc(s("ov.provisional", { n: material.length }))}</span>${current === "evidence" ? "" : `<button type="button" class="btn btn-secondary ws-mini" data-goto="evidence">${esc(s("ov.resolve"))}</button>`}`;
  $("[data-goto]", box)?.addEventListener("click", () => go("evidence"));
}
function lockInputs(root) {
  $$("input, select, textarea, button", root).forEach((el) => {
    if (el.closest("[data-twin]") || el.dataset.safe === "1" || el.classList.contains("ws-link") || el.dataset.kind || el.dataset.version !== undefined) return;
    el.disabled = true;
  });
}
function flash(text) {
  const el = $("#wsToast");
  el.textContent = text;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
}
function moduleHead(title, lede, extra = "") {
  const next = S[`guide.${current}`] ? `<p class="ws-guide"><b>${esc(s("guide.next"))}:</b> ${esc(s(`guide.${current}`))}</p>` : "";
  return `<header class="ws-mod-head"><div><h2>${esc(title)}</h2><p class="lede">${esc(lede)}</p>${next}</div>${extra}</header>`;
}

/* ───────────── overview ───────────── */
const ACTION_TEXT = {
  report_1930: [["Report to 1930 / cybercrime.gov.in", "1930 / cybercrime.gov.in पर रिपोर्ट करें"], ["Do this first. It starts the freeze on the receiving account and is needed for restoration.", "पहले यह करें। इससे प्राप्तकर्ता खाते पर फ्रीज़ शुरू होता है और वापसी के लिए ज़रूरी है।"]],
  report_bank: [["Report to your bank", "अपने बैंक को रिपोर्ट करें"], ["Call your bank's 24×7 fraud helpline (on your card or in the bank app). Ask for a complaint number, then note the time here.", "बैंक की 24×7 धोखाधड़ी हेल्पलाइन पर कॉल करें (कार्ड या बैंक ऐप पर)। शिकायत संख्या माँगें, फिर यहाँ समय दर्ज करें।"]],
  record_ack: [["Add your acknowledgement number", "अपनी पावती संख्या जोड़ें"], ["It is the 14-digit number in the SMS or email you got after reporting. You need it to ask for frozen money back.", "यह रिपोर्ट के बाद मिले SMS या ईमेल की 14 अंकों की संख्या है। फ्रीज़ पैसा वापस माँगने के लिए ज़रूरी है।"]],
  money_restoration: [["Ask for frozen money back", "फ्रीज़ पैसा वापस माँगें"], ["If the scammer's account was frozen after your report, you can ask for your money back through the government cybercrime portal.", "अगर आपकी रिपोर्ट के बाद ठग का खाता फ्रीज़ हुआ, तो आप सरकारी साइबर अपराध पोर्टल से अपना पैसा वापस माँग सकते हैं।"]],
  find_alert: [["Find the bank's SMS for this payment", "इस भुगतान का बैंक SMS खोजें"], ["Its time starts the clock under the current rules.", "वर्तमान नियमों में समय इसी SMS से गिना जाता है।"]],
  "clarify:fault": [["Confirm who was at fault", "पुष्टि करें कि गलती किसकी थी"], ["Until then every branch stays visible as “depends on facts”.", "तब तक हर शाखा “तथ्यों पर निर्भर” दिखेगी।"]],
  "clarify:accountType": [["Confirm the account type", "खाते का प्रकार पुष्टि करें"], ["It sets the 2017 liability cap.", "यह 2017 की देयता सीमा तय करता है।"]],
  "clarify:holderType": [["Confirm the account holder type", "खाताधारक का प्रकार पुष्टि करें"], ["Compensation applies to individuals and sole proprietors.", "मुआवज़ा व्यक्तियों और एकल स्वामियों पर लागू है।"]],
  "clarify:compensationUsedBefore": [["Confirm whether you claimed compensation before", "पुष्टि करें कि पहले मुआवज़ा लिया या नहीं"], ["2027 compensation is once in a lifetime.", "2027 मुआवज़ा जीवन में एक बार मिलता है।"]],
  "clarify:bankCategory": [["Confirm your bank type", "बैंक का प्रकार पुष्टि करें"], ["Paragraph numbers are verified for commercial banks.", "पैराग्राफ संख्याएँ वाणिज्यिक बैंकों के लिए सत्यापित हैं।"]],
  written_complaint: [["Send a written complaint", "लिखित शिकायत भेजें"], ["We have filled in a letter for you from your details. Check it, then send it to your bank.", "हमने आपकी जानकारी से पत्र भर दिया है। जाँचें, फिर बैंक को भेजें।"]],
  ask_waiver: [["Ask the bank to waive your loss", "बैंक से नुकसान माफ़ करने को कहें"], ["The bank can choose to cancel your share of the loss — even after a time limit has passed.", "बैंक चाहे तो आपके हिस्से का नुकसान माफ़ कर सकता है — समय-सीमा बीतने के बाद भी।"]],
  await_bank: [["Wait for the bank's decision", "बैंक के निर्णय की प्रतीक्षा करें"], ["Keep the complaint number. The engine tracks the bank's deadline.", "शिकायत संख्या रखें। इंजन बैंक की समय सीमा ट्रैक करता है।"]],
  shadow_reversal: [["Bank's provisional credit window", "बैंक की अस्थायी क्रेडिट अवधि"], ["Check your statement for a provisional (shadow) credit.", "अपने स्टेटमेंट में अस्थायी (शैडो) क्रेडिट देखें।"]],
  request_reasons: [["Ask for written reasons", "लिखित कारण माँगें"], ["Ask what the decision relied on, in writing.", "निर्णय किस आधार पर हुआ, लिखित में माँगें।"]],
  respond_rejection: [["Respond to the rejection", "अस्वीकृति का जवाब दें"], ["Restate your timeline and ask for review.", "अपनी समयरेखा दोहराएँ और समीक्षा माँगें।"]],
  ask_balance: [["Ask for the balance", "शेष राशि माँगें"], ["Record what was paid and ask for the rest with reasons.", "जो मिला वह दर्ज करें और शेष राशि कारण सहित माँगें।"]],
  ombudsman: [["Complain to the RBI Ombudsman", "RBI लोकपाल से शिकायत करें"], ["RBI's free complaint service for problems with banks. Use it after the bank says no or does not reply in time.", "बैंकों से जुड़ी समस्याओं के लिए RBI की निःशुल्क शिकायत सेवा। बैंक के मना करने या समय पर जवाब न देने के बाद उपयोग करें।"]],
};
const REASON_TEXT = {
  needs_ack: ["Needs the acknowledgement number", "पावती संख्या चाहिए"], needs_1930: ["Needs a 1930 report first", "पहले 1930 रिपोर्ट चाहिए"],
  disputed_facts: ["Resolve disputed facts first", "पहले विवादित तथ्य हल करें"], after_bank_reply: ["After the bank replies or its deadline passes", "बैंक के जवाब या समय सीमा के बाद"],
  needs_bank_report: ["Report to the bank first", "पहले बैंक को रिपोर्ट करें"], bank_overdue: ["The bank's deadline has passed", "बैंक की समय सीमा बीत गई"],
};
export function actionTitle(a) {
  if (a.id.startsWith("resolve:")) return lang() === "hi" ? `विवादित ${fieldName(a.params.field)} हल करें` : `Resolve the disputed ${fieldName(a.params.field).toLowerCase()}`;
  const row = ACTION_TEXT[a.id];
  return row ? row[0][lang() === "hi" ? 1 : 0] : a.id;
}
export function actionDesc(a) {
  if (a.id.startsWith("resolve:")) return s(`impact.${a.params.impact}`);
  const row = ACTION_TEXT[a.id];
  return row ? row[1][lang() === "hi" ? 1 : 0] : "";
}
const MARKABLE = new Set(["money_restoration", "written_complaint", "ask_waiver", "request_reasons", "respond_rejection", "ask_balance", "ombudsman"]);
function deadlineLine(dl) {
  if (!dl) return "";
  const n = daysBetween(today(), dl.dueDate);
  const rel = n >= 0 ? s("st.left", { n }) : s("st.overdue", { n: -n });
  return `<span class="ws-due ${n < 0 ? "late" : n <= 2 ? "soon" : ""}">${esc(s("st.due", { d: fmtDate(dl.dueDate) }))} · ${esc(rel)}${dl.approximate ? ` · ${esc(s("st.approx"))}` : ""}</span>`;
}
function actionCard(a, { compact = false, hero = false } = {}) {
  const inline = (() => {
    if (readOnly() || a.cls === "done") return "";
    if (a.id === "report_1930" || a.id === "report_bank") {
      const call = a.id === "report_1930" ? `<a class="btn ${hero ? "btn-primary" : "btn-secondary"} ws-mini" href="tel:1930" data-safe="1">${esc(lang() === "hi" ? "1930 पर कॉल करें" : "Call 1930")}</a>` : "";
      return `${call}<div class="ws-inline"><label><span>${esc(s("ov.record"))}</span><input type="datetime-local" step="60" data-record="${a.id}" max="${isoToLocal(nowIso())}"></label><button type="button" class="btn ${hero && !call ? "btn-primary" : "btn-secondary"} ws-mini" data-record-save="${a.id}">${esc(s("ov.saveTime"))}</button></div>`;
    }
    if (a.id === "record_ack") {
      return `<div class="ws-inline"><label><span>${esc(fieldName("ncrpAckNumber"))}</span><input inputmode="numeric" maxlength="14" placeholder="${esc(s("ov.ackPlaceholder"))}" data-record="record_ack"></label><button type="button" class="btn btn-secondary ws-mini" data-record-save="record_ack">${esc(s("ov.saveTime"))}</button></div>`;
    }
    if (MARKABLE.has(a.id) && a.cls !== "blocked") return `<button type="button" class="btn btn-quiet ws-mini" data-done="${a.id}">${esc(s("ov.markDone"))}</button>`;
    return "";
  })();
  const pendingDeps = a.dependsOn.filter((id) => !(derivedActions.get(id) === "done"));
  const deps = pendingDeps.length && a.cls !== "done" ? `<span class="ws-deps">${esc(s("st.after"))}: ${pendingDeps.map((id) => esc(actionTitle(derivedActionList.find((x) => x.id === id) ?? { id, params: {} }))).join(", ")}</span>` : "";
  const reason = a.reason ? `<span class="ws-reason">${esc((REASON_TEXT[a.reason] ?? [a.reason, a.reason])[lang() === "hi" ? 1 : 0])}</span>` : "";
  const goto = a.module && a.module !== current && a.cls !== "done"
    ? (hero && !["report_1930", "report_bank", "record_ack"].includes(a.id)
      ? `<button type="button" class="btn btn-primary ws-mini" data-goto="${a.module}">${esc(s(`nav.${a.module}`))} →</button>`
      : `<button type="button" class="ws-link" data-goto="${a.module}">${esc(s(`nav.${a.module}`))} →</button>`) : "";
  return `<article class="ws-action cls-${a.cls}${hero ? " ws-action-hero" : ""}" data-action="${esc(a.id)}">
    <div class="ws-action-top"><span class="ws-cls">${esc(s(`cls.${a.cls}`))}</span>${deadlineLine(a.deadline)}</div>
    <h3>${esc(actionTitle(a))}</h3><p>${esc(actionDesc(a))}</p>
    ${reason}${deps}${a.timingUnverified ? `<span class="ws-reason">${esc(s("st.unverified"))}</span>` : ""}
    ${a.id === "money_restoration" && !compact && !hero ? mrmChecklist() : ""}
    <div class="ws-action-foot">${inline}${goto}</div></article>`;
}
function wireActions(root) {
  $$("[data-goto]", root).forEach((b) => b.addEventListener("click", () => go(b.dataset.goto)));
  $$("[data-done]", root).forEach((b) => b.addEventListener("click", () => {
    update({ ...model, done: { ...model.done, [b.dataset.done]: today() } });
    flash(s("ap.sentDone"));
  }));
  $$("[data-record-save]", root).forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.recordSave;
    const input = $(`[data-record="${id}"]`, root);
    const v = input?.value?.trim();
    if (!v) { input?.focus(); return; }
    if (id === "record_ack") {
      const digits = v.replace(/\D/g, "");
      if (digits.length !== 14) { input.setCustomValidity(s("issue.format.ncrpAckNumber")); input.reportValidity(); return; }
      model = { ...model, provenance: { ...model.provenance, "case:ncrpAckNumber": "manual" } };
      commit({ ...model.facts, ncrpAckNumber: digits }, "ack_recorded");
    } else {
      const field = id === "report_1930" ? "reportedToNcrpAt" : "reportedToBankAt";
      const issue = W.reportTimeIssue(model.facts, localToIso(v), nowIso());
      if (issue) { input.setCustomValidity(s(`rl.err.${issue}`)); input.reportValidity(); input.addEventListener("input", () => input.setCustomValidity(""), { once: true }); return; }
      model = { ...model, provenance: { ...model.provenance, [`case:${field}`]: "manual" } };
      commit({ ...model.facts, [field]: localToIso(v) }, id === "report_1930" ? "reported_1930" : "reported_bank");
    }
  }));
}
function mrmChecklist() {
  const ack = Boolean(model.facts.ncrpAckNumber && /^\d{14}$/.test(model.facts.ncrpAckNumber));
  return `<div class="ws-mrm"><strong>${esc(s("mrm.title"))}</strong><p>${esc(s("mrm.lede"))}</p><ul>
    <li class="${ack ? "ok" : ""}">${ack ? "✓" : "○"} ${esc(s("mrm.ack"))}${ack ? ` · <span class="mono">${esc(model.facts.ncrpAckNumber)}</span>` : ""}</li>
    <li>○ ${esc(s("mrm.pan"))}</li><li>○ ${esc(s("mrm.account"))}</li><li>○ ${esc(s("mrm.bond"))}</li></ul>
    <p class="ws-fine">${esc(s("mrm.thresholds"))}</p>
    <a class="btn btn-secondary ws-mini" href="https://cybercrime.gov.in" target="_blank" rel="noopener" data-safe="1">${esc(s("mrm.portal"))}</a></div>`;
}
function legState(strategy, ids) {
  const acts = ids.map((id) => strategy.find((a) => a.id === id)).filter(Boolean);
  if (!acts.length) return "blocked";
  const rank = ["now", "clarify", "evidence", "parallel", "waiting", "blocked", "done"];
  if (acts.every((a) => a.cls === "done")) return "done";
  return acts.filter((a) => a.cls !== "done").sort((x, y) => rank.indexOf(x.cls) - rank.indexOf(y.cls))[0].cls;
}
function plainSentence(p) {
  if (!p) return "";
  const base = S[`plain.${p.kind}`] ? s(`plain.${p.kind}`) : "";
  return p.status === "conditional" ? `${base} ${s("plain.conditional")}` : base;
}
function suggestedTools(d) {
  const f = model.facts;
  const tools = [["twin", "tool.twin"]];
  if (f.reportedToBankAt) tools.push(["bank", "tool.bank"]);
  if (d.a.deadlines.some((x) => x.dueDate)) tools.push(["deadlines", "tool.deadlines"]);
  tools.push(["transactions", "tool.transactions"], ["family", "tool.family"]);
  return tools.slice(0, 4);
}

/* ───────────── recovery path (preview behind ?preview=path; ?preview=off restores the usual view) ───────────── */
const PREVIEW_KEY = "wapas.preview";
try {
  const q = new URLSearchParams(location.search).get("preview");
  if (q === "path") localStorage.setItem(PREVIEW_KEY, "path");
  else if (q === "off") localStorage.removeItem(PREVIEW_KEY);
} catch { /* storage unavailable: usual view */ }
function pathPreview() { try { return localStorage.getItem(PREVIEW_KEY) === "path"; } catch { return false; } }

/* Stage status comes only from confirmed facts, the engine and what the person marked done. */
function pathStages(d) {
  const { strategy, contradictions, ready, a } = d;
  const f = model.facts;
  const ok = (id) => Boolean(ready.items.find((i) => i.id === id)?.ok);
  const consequential = contradictions.filter((c) => c.impacts[0] !== "none");
  const written = strategy.find((x) => x.id === "written_complaint");
  const stages = [
    { id: "protect", done: Boolean(f.reportedToNcrpAt) && Boolean(f.reportedToBankAt) },
    { id: "facts", done: ["transactions", "references", "circumstances", "account_details"].every(ok) },
    { id: "settle", done: !consequential.length && !a.gaps.some((g) => g.id.startsWith("conflict.") || g.id.startsWith("invalid.")) },
    { id: "complaint", done: written?.cls === "done" },
    { id: "next", done: false },
  ];
  const cur = stages.findIndex((x) => !x.done);
  stages.forEach((x, i) => { x.state = x.done ? "done" : i === cur ? "current" : "todo"; });
  return { stages, consequential, written };
}
function reportLogHtml({ callShown = false } = {}) {
  const chron = W.reportChronology(model);
  const t = (iso) => fmtWhen(iso);
  const channel = (c) => {
    const k = c.channel;
    const open = k === "ncrp"
      ? `<div class="rl-go">${callShown ? "" : `<a class="btn btn-primary ws-mini" href="tel:1930" data-rlog="ncrp" data-safe="1">${esc(s("rl.call"))}</a>`}<a class="btn btn-secondary ws-mini" href="https://cybercrime.gov.in" target="_blank" rel="noopener" data-rlog="ncrp" data-safe="1">${esc(s("rl.online"))}</a></div>`
      : `<p class="rl-how">${esc(s("rl.bankHow"))}</p>`;
    const events = c.events.map((e) => `<li>${esc(s(`rl.ev.${e.kind}`, { c: s(`rl.${k}`), t: e.at ? t(e.at) : "", r: e.ref ?? "" }))} <small>· ${esc(s("rl.noted", { t: t(e.loggedAt) }))}</small></li>`).join("");
    const used = c.factAt ? `<p class="rl-used"><b>${esc(s("rl.used", { t: t(c.factAt) }))}</b> ${srcChip(model.provenance[`case:${k === "ncrp" ? "reportedToNcrpAt" : "reportedToBankAt"}`] ?? "manual")}<br><small>${esc(s(c.disputed ? "rl.disputed" : c.documented ? "rl.documented" : "rl.undocumented"))}</small></p>` : "";
    return `<section class="rl-channel" aria-label="${esc(s(`rl.${k}`))}"><h4>${esc(s(`rl.${k}`))}</h4>${open}${used}
      ${readOnly() ? "" : `<details class="rl-note"${c.factAt ? "" : " open"}><summary>${esc(s(c.factAt ? "rl.correct" : "rl.note"))}</summary><div class="rl-did"><button type="button" class="btn btn-quiet ws-mini" data-rl="${k}:attempted">${esc(s("rl.attempted"))}</button><button type="button" class="btn btn-quiet ws-mini" data-rl="${k}:contacted">${esc(s("rl.contacted"))}</button></div>
      <div class="ws-inline"><label><span>${esc(s("rl.when"))}</span><input type="datetime-local" step="60" data-rl-when="${k}" max="${isoToLocal(nowIso())}"></label><button type="button" class="btn btn-secondary ws-mini" data-rl-save="${k}:when">${esc(s("rl.save"))}</button></div>
      <div class="ws-inline"><label><span>${esc(s("rl.ref"))}</span><input data-rl-ref="${k}" maxlength="40" autocomplete="off"${k === "ncrp" ? ` inputmode="numeric" aria-describedby="rlAckHint"` : ""}></label><button type="button" class="btn btn-secondary ws-mini" data-rl-save="${k}:ref">${esc(s("rl.save"))}</button></div>
      ${k === "ncrp" ? `<small class="ws-fine" id="rlAckHint">${esc(s("rl.ackHint"))}</small>` : ""}</details>`}
      ${events ? `<ol class="rl-events">${events}</ol>` : ""}</section>`;
  };
  return `<div class="rl">${chron.map(channel).join("")}</div><p class="ws-fine">${esc(s("rl.notProof"))}</p>`;
}
function wireReportLog(root) {
  const log = (channel, kind, extra = {}) => { model = W.logReport(model, { channel, kind, loggedAt: nowIso(), ...extra }, nowIso()); };
  // Opening a channel is noted silently and never delays the call or the portal.
  $$("[data-rlog]", root).forEach((el) => el.addEventListener("click", () => { if (!readOnly()) { log(el.dataset.rlog, "opened"); persist(); stashDraft(); } }));
  $$("[data-rl]", root).forEach((b) => b.addEventListener("click", () => { const [c, k] = b.dataset.rl.split(":"); log(c, k); update(model); flash(s("rl.save")); }));
  $$("[data-rl-save]", root).forEach((b) => b.addEventListener("click", () => {
    const [c, what] = b.dataset.rlSave.split(":");
    const input = $(what === "when" ? `[data-rl-when="${c}"]` : `[data-rl-ref="${c}"]`, root);
    const v = input?.value?.trim();
    if (!v) { input?.focus(); return; }
    if (what === "when") {
      const issue = W.reportTimeIssue(model.facts, localToIso(v), nowIso());
      if (issue) { input.setCustomValidity(s(`rl.err.${issue}`)); input.reportValidity(); input.addEventListener("input", () => input.setCustomValidity(""), { once: true }); return; }
      log(c, "reported_at", { at: localToIso(v) });
    }
    else log(c, "acknowledgement", { ref: c === "ncrp" && /^[\d\s-]+$/.test(v) ? v.replace(/\D/g, "") : v });
    update(model);
  }));
}
function renderPath(panel, d) {
  const { stages, consequential, written } = pathStages(d);
  const { a, ready, inv } = d;
  const cur = stages.find((x) => x.state === "current");
  const go1 = (mod, label, primary = true) => `<button type="button" class="btn ${primary ? "btn-primary" : "btn-secondary"} ws-mini" data-goto="${mod}">${esc(label ?? s(`nav.${mod}`))} →</button>`;
  const missing = ["transactions", "references", "circumstances", "account_details"].filter((id) => !ready.items.find((i) => i.id === id)?.ok);
  const c0 = consequential[0];
  const p = primaryPathway(a);
  const dated = a.deadlines.filter((x) => x.dueDate && x.state !== "met").sort((x, y) => x.dueDate.localeCompare(y.dueDate)).slice(0, 3);
  const body = {
    protect: () => (stages[0].done ? `<p class="ws-okline">✓ ${esc(s("rp.protect.ok"))}</p>` : "") + reportLogHtml(),
    facts: () => `<ul class="rp-list">${model.facts.transactions.map((t) => `<li><b>${esc(money(t.amountPaise))}</b> · ${esc(fmtWhen(t.occurredAt))} · <span class="mono">${esc(t.id)}</span></li>`).join("")}</ul>
      ${missing.length ? `<p class="rp-missing"><b>${esc(s("rp.facts.missing"))}:</b> ${missing.map((id) => esc(readyLabel(id))).join(", ")}</p>` : `<p class="ws-okline">✓ ${esc(s("rp.facts.ok"))}</p>`}
      <div class="rp-actions">${go1("transactions", null, !stages[1].done)}</div>`,
    settle: () => c0 ? `<div class="rp-dispute"><b>${esc(fieldName(c0.field))}</b><ul>${c0.values.map((v) => `<li><span class="num">${esc(fmtValue(c0.field, v.value))}</span> ${v.sources.filter((x) => x !== "confirmed").map(srcChip).join("")}</li>`).join("")}</ul>
      <p>${esc(s("rp.settle.impact", { p: c0.affectedPathways.length, d: c0.affectedDeadlines.length }))}</p>${consequential.length > 1 ? `<small>${esc(s("rp.settle.more", { n: consequential.length - 1 }))}</small>` : ""}</div>
      <div class="rp-actions">${go1("evidence", s("rp.settle.go"))}</div>`
      : `<p class="ws-okline">✓ ${esc(s("rp.settle.ok"))}</p><div class="rp-actions">${go1("evidence", null, false)}</div>`,
    complaint: () => `${consequential.length ? `<p class="notice notice-amber">${esc(s("rp.complaint.wait"))}</p>` : ""}
      ${written?.cls === "done" && model.done.written_complaint ? `<p class="ws-okline">✓ ${esc(s("rp.complaint.sent", { d: fmtDate(model.done.written_complaint) }))}</p>` : ""}
      ${model.drafts.complaint ? `<p>${esc(s("rp.complaint.kept"))}</p>` : ""}
      <p class="ws-fine">${esc(s("rp.complaint.notRecovery"))}</p><div class="rp-actions">${go1("appeals", null, !consequential.length)}</div>`,
    next: () => `${p ? `<div class="rp-outlook"><b>${esc(pathName(p))}</b> ${statusChip(p.status)}${p.amountPaise !== undefined ? ` <b class="ws-amount">${esc(money(p.amountPaise))}</b>` : ""}<p class="ws-plain">${esc(plainSentence(p))}</p><small>${esc(s("ov.guarantee"))}</small></div>` : ""}
      <dl class="rp-money"><div><dt>${esc(s("money.recovered"))}</dt><dd>${esc(money(inv.recoveredPaise))}</dd></div><div><dt>${esc(s("money.outstanding"))}</dt><dd>${esc(money(inv.outstandingPaise))}</dd></div></dl>
      <h4>${esc(s("rp.next.dates"))}</h4>${dated.length ? `<ol class="rp-dates">${dated.map((x) => `<li><b>${esc(fmtDate(x.dueDate))}</b> ${esc(ctx.trDeadline(x))}</li>`).join("")}</ol>` : `<p class="hint">${esc(s("rp.next.none"))}</p>`}
      <div class="rp-actions">${go1("strategy", null, false)}${go1("deadlines", null, false)}</div>`,
  };
  const desc = (x) => s(`rp.${x.id}.d`);
  panel.innerHTML = `
    <p class="rp-preview"><span>${esc(s("rp.preview"))}</span><button type="button" class="ws-link" data-rp-off data-safe="1">${esc(s("rp.previewOff"))}</button></p>
    <section class="rp-now" aria-labelledby="rpNowTitle">
      <span class="ws-kicker">${esc(s("rp.now"))} · ${esc(s("rp.step", { n: stages.indexOf(cur) + 1 }))}</span>
      <h2 id="rpNowTitle">${esc(s(`rp.${cur.id}`))}</h2><p>${esc(desc(cur))}</p><div class="rp-body">${body[cur.id]()}</div>
    </section>
    <ol class="rp-path" aria-label="${esc(s("rp.all"))}">${stages.map((x, i) => {
      const head = `<span class="rp-num" aria-hidden="true">${x.done ? "✓" : i + 1}</span><span class="rp-title">${esc(s(`rp.${x.id}`))}</span><span class="rp-state">${esc(s(`rp.st.${x.state}`))}</span>`;
      return `<li class="rp-stage rp-${x.state}">${x.state === "current" ? `<div class="rp-row" aria-current="step">${head}</div>`
        : `<details><summary>${head}</summary><div class="rp-body"><p class="rp-desc">${esc(desc(x))}</p>${body[x.id]()}</div></details>`}</li>`; }).join("")}</ol>`;
  wireActions(panel);
  wireReportLog(panel);
  $("[data-rp-off]", panel)?.addEventListener("click", () => { try { localStorage.removeItem(PREVIEW_KEY); } catch { /* ignore */ } render(); });
}
function renderOverview(panel, d) {
  const { a, strategy, inv, ready, disputedPaths } = d;
  const legs = [
    ["1930", ["report_1930", "record_ack"]], ["bank", ["report_bank", "written_complaint", "await_bank", "request_reasons", "respond_rejection", "ask_balance"]],
    ["restore", ["money_restoration"]], ["ombudsman", ["ombudsman"]],
  ];
  const open = strategy.filter((x) => ["now", "clarify", "evidence", "parallel"].includes(x.cls))
    .sort((x, y) => W.ACTION_ORDER.indexOf(x.cls) - W.ACTION_ORDER.indexOf(y.cls));
  const first = open[0];
  const also = open.slice(1, 3);
  const computed = a.pathways.filter((p) => p.status !== "guidance" && p.status !== "not_applicable");
  const guidance = a.pathways.filter((p) => p.status === "guidance");
  const p = primaryPathway(a);
  const f = model.facts;
  const sel = (id, opts, value) => `<select id="${id}" data-detail="${id}">${opts.map(([v, label]) => `<option value="${v}"${String(value) === v ? " selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
  panel.innerHTML = `
    <section class="ws-next" aria-labelledby="nextStepTitle">
      <span class="ws-kicker" id="nextStepTitle">${esc(s("ov.nextStep"))}</span>
      ${first ? actionCard(first, { hero: true }) : `<p class="ws-okline">✓ ${esc(s("ov.allDone"))}</p>`}
    </section>
    <div class="ws-hero">
      <div class="ws-verdict" id="verdict" aria-live="polite">
        <span class="ws-kicker">${esc(s("ov.situation"))}</span>
        <strong>${esc(p ? pathName(p) : "—")}</strong>
        <span class="ws-verdict-meta">${p ? statusChip(p.status) : ""}${failNote(p)}${p?.amountPaise !== undefined ? `<b class="ws-amount" data-count="${p.amountPaise}">${esc(money(p.amountPaise))}</b>` : ""}${p ? regimeChip(p.regime) : ""}${p && disputedPaths.has(p.id) ? `<span class="ws-status st-disputed">${esc(s("ov.disputed"))}</span>` : ""}</span>
        <p class="ws-plain">${esc(plainSentence(p))}</p>
        <small>${esc(s("ov.guarantee"))}</small>
      </div>
      <dl class="ws-ledger">
        <div><dt>${esc(s("money.total"))}</dt><dd data-count="${inv.totalPaise}">${esc(money(inv.totalPaise))}</dd></div>
        <div><dt>${esc(s("money.recovered"))}</dt><dd data-count="${inv.recoveredPaise}">${esc(money(inv.recoveredPaise))}</dd></div>
        <div><dt>${esc(s("money.outstanding"))}</dt><dd data-count="${inv.outstandingPaise}">${esc(money(inv.outstandingPaise))}</dd></div>
      </dl>
    </div>
    <section class="ws-block" aria-labelledby="atlasTitle">
      <div class="ws-block-head"><h2 id="atlasTitle">${esc(s("ov.atlas"))}</h2><p>${esc(s("ov.atlasLede"))}</p></div>
      <ol class="ws-atlas">${legs.map(([key, ids], i) => { const st = legState(strategy, ids); return `<li class="leg cls-${st}"><span class="leg-num">${i + 1}</span><span class="leg-name">${esc(s(`leg.${key}`))}</span><span class="leg-state">${esc(s(`cls.${st}`))}</span></li>`; }).join("")}</ol>
    </section>
    ${also.length ? `<section class="ws-block" aria-labelledby="alsoTitle"><div class="ws-block-head"><h2 id="alsoTitle">${esc(s("ov.next"))}</h2></div><div class="ws-actions ws-actions-2">${also.map((x) => actionCard(x, { compact: true })).join("")}</div></section>` : ""}
    <section class="ws-block" aria-labelledby="toolsTitle">
      <div class="ws-block-head"><h2 id="toolsTitle">${esc(s("ov.tools"))}</h2></div>
      <div class="ws-tools">${suggestedTools(d).map(([m, k]) => `<button type="button" class="ws-tool" data-goto="${m}"><b>${esc(s(`nav.${m}`))}</b><span>${esc(s(k))}</span><i aria-hidden="true">→</i></button>`).join("")}</div>
    </section>
    <div class="ws-disclosures">
      <details class="ws-disclose"><summary><span>${esc(s("ov.moreDetail"))}</span><small>${computed.length + guidance.length}</small></summary>
        <div class="ws-disclose-body"><div class="ws-paths">${computed.map((x) => pathRow(x, disputedPaths.has(x.id))).join("")}</div>
        <h3 class="ws-sub-h">${esc(s("ov.always"))}</h3><div class="ws-paths">${guidance.map((x) => pathRow(x, false)).join("")}</div></div></details>
      <details class="ws-disclose"><summary><span>${esc(s("ov.readiness"))}</span><small>${ready.done} / ${ready.total}</small></summary>
        <div class="ws-disclose-body"><p class="hint">${esc(s("ov.readinessNote"))}</p>
        <div class="ws-ready"><div class="ws-ready-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${ready.total}" aria-valuenow="${ready.done}"><span style="width:${Math.round((ready.done / ready.total) * 100)}%"></span></div><b>${ready.done} / ${ready.total}</b></div>
        <ul class="ws-checks">${ready.items.map((i) => `<li class="${i.ok ? "ok" : ""}">${i.ok ? "✓" : "○"} ${esc(readyLabel(i.id))}</li>`).join("")}</ul></div></details>
      <details class="ws-disclose"><summary><span>${esc(s("ov.changeAnswers"))}</span></summary>
        <div class="ws-disclose-body"><div class="ws-form">
          <label class="form-field"><span>${esc(s("f.fault"))}</span>${sel("dFault", ["customer", "third_party", "bank", "unknown"].map((v) => [v, s(`fault.${v}`)]), f.fault)}</label>
          <label class="form-field"><span>${esc(s("f.bankCategory"))}</span>${sel("dBank", [["commercial", lang() === "hi" ? "वाणिज्यिक बैंक (SBI, HDFC, ICICI आदि)" : "Commercial bank (SBI, HDFC, ICICI…)"], ["small_finance", lang() === "hi" ? "स्मॉल फ़ाइनेंस बैंक" : "Small Finance Bank"], ["payments", lang() === "hi" ? "पेमेंट्स बैंक" : "Payments Bank"], ["regional_rural", lang() === "hi" ? "क्षेत्रीय ग्रामीण बैंक" : "Regional Rural Bank"], ["urban_coop", lang() === "hi" ? "शहरी सहकारी बैंक" : "Urban Co-operative Bank"], ["unknown", s("unsure")]], f.bankCategory)}</label>
          <label class="form-field"><span>${esc(s("f.accountType"))}</span>${sel("dAccount", ACCOUNT_OPTS(), f.accountType)}</label>
          <label class="form-field"><span>${esc(s("f.holderType"))}</span>${sel("dHolder", [["individual", lang() === "hi" ? "व्यक्ति" : "Individual"], ["sole_proprietor", lang() === "hi" ? "एकल स्वामी" : "Sole proprietor"], ["other", lang() === "hi" ? "अन्य" : "Other"], ["unknown", s("unsure")]], f.holderType)}</label>
          <label class="form-field"><span>${esc(s("f.comp"))}</span>${sel("dComp", [["false", s("no")], ["true", s("yes")], ["null", s("unsure")]], f.compensationUsedBefore === undefined || f.compensationUsedBefore === null ? "null" : String(f.compensationUsedBefore))}</label>
        </div></div></details>
      <details class="ws-disclose" ${model.history.length > 1 ? "open" : ""}><summary><span>${esc(s("ov.changes"))}</span><small>${Math.max(0, model.history.length - 1)}</small></summary>
        <div class="ws-disclose-body">${historyView(d)}</div></details>
    </div>`;
  wireActions(panel);
  $$("[data-detail]", panel).forEach((el) => el.addEventListener("change", () => {
    const map = { dFault: "fault", dBank: "bankCategory", dAccount: "accountType", dHolder: "holderType", dComp: "compensationUsedBefore" };
    const key = map[el.id];
    const value = key === "compensationUsedBefore" ? (el.value === "null" ? null : el.value === "true") : el.value;
    commit({ ...model.facts, [key]: value }, "details_changed", key);
  }));
  $$("[data-version]", panel).forEach((b) => b.addEventListener("click", () => { selectedVersion = Number(b.dataset.version); render(); }));
}
const ACCOUNT_OPTS = () => (lang() === "hi"
  ? [["savings", "बचत खाता"], ["bsbd", "BSBD / जन धन"], ["current_msme", "चालू — MSME"], ["current_individual_le25l", "चालू — व्यक्ति ≤ ₹25 लाख"], ["credit_card_le5l", "क्रेडिट कार्ड ≤ ₹5 लाख"], ["credit_card_gt5l", "क्रेडिट कार्ड > ₹5 लाख"], ["current_other", "चालू — अन्य"], ["ppi", "प्रीपेड / वॉलेट"], ["unknown", s("unsure")]]
  : [["savings", "Savings account"], ["bsbd", "BSBD / Jan Dhan"], ["current_msme", "Current — MSME"], ["current_individual_le25l", "Current — individual ≤ ₹25 lakh"], ["credit_card_le5l", "Credit card ≤ ₹5 lakh"], ["credit_card_gt5l", "Credit card > ₹5 lakh"], ["current_other", "Current — other"], ["ppi", "Prepaid / wallet"], ["unknown", s("unsure")]]);
function readyLabel(id) {
  return ({
    transactions: ["Transactions with amount and time", "राशि और समय सहित लेनदेन"], references: ["Reference numbers", "संदर्भ संख्याएँ"],
    reported_1930: ["Reported to 1930", "1930 को रिपोर्ट"], ack_number: ["14-digit acknowledgement", "14 अंकों की पावती"],
    reported_bank: ["Reported to the bank", "बैंक को रिपोर्ट"], circumstances: ["Fault and bank type", "गलती और बैंक प्रकार"],
    account_details: ["Account and holder type", "खाता और धारक प्रकार"], no_contradictions: ["No disputed or conflicting facts", "कोई विवादित तथ्य नहीं"],
  })[id]?.[lang() === "hi" ? 1 : 0] ?? id;
}
function pathRow(p, disputed) {
  const conds = p.conditions.map((c) => `<li class="c-${c.met === true ? "yes" : c.met === false ? "no" : "unk"}"><span aria-hidden="true">${condMark(c.met)}</span> ${esc(ctx.trCondition(c.text))}</li>`).join("");
  return `<details class="ws-path"><summary><span class="ws-path-name">${esc(pathName(p))}</span><span class="ws-path-meta">${regimeChip(p.regime)}${statusChip(p.status)}${failNote(p)}${p.amountPaise !== undefined ? `<b>${esc(money(p.amountPaise))}</b>` : ""}${disputed ? `<span class="ws-status st-disputed">${esc(s("ov.disputed"))}</span>` : ""}</span></summary>
    <div class="ws-path-body"><p class="ws-kicker">${esc(s("ov.conditions"))}</p><ul class="ws-conds">${conds}</ul>${p.note ? `<p class="hint">${esc(trNote(p.note))}</p>` : ""}<p class="ws-kicker">${esc(s("ov.source"))}</p><p class="ws-cite">${esc(p.cite)}${p.citeVerified ? "" : lang() === "hi" ? " · पैराग्राफ संख्या आपके बैंक प्रकार हेतु सत्यापित नहीं" : " · paragraph numbering not verified for your bank type"}</p></div></details>`;
}

/* Case Change Intelligence: compares consecutive confirmed versions with the same as-of date. */
function versionDiff(i, asOf) {
  const h = model.history;
  if (i <= 0 || i >= h.length) return null;
  const before = assess(h[i - 1].facts, asOf);
  const after = assess(h[i].facts, asOf);
  const diff = W.compareAssessments(before, after);
  const sb = W.nextAction(W.buildStrategy({ ...model, facts: h[i - 1].facts }, before, { asOf }));
  const sa = W.nextAction(W.buildStrategy({ ...model, facts: h[i].facts }, after, { asOf }));
  return { diff, nextBefore: sb, nextAfter: sa, gaps: new Map([...before.gaps, ...after.gaps].map((g) => [g.id, g])) };
}
function diffList(diff, nextBefore, nextAfter, gapsById = new Map()) {
  const items = [];
  for (const p of diff.pathways) {
    const name = esc(pathName(p));
    if (p.change === "added") items.push(`<li class="chg-add"><b>${name}</b> ${regimeChip(p.regime)} · ${esc(s("chg.added"))} ${statusChip(p.toStatus)}${failNote({ status: p.toStatus, conditions: p.conditions.map((c) => ({ met: c.to })) })}${p.toAmount !== undefined ? ` <span class="ws-money">${esc(money(p.toAmount))}</span>` : ""}${p.conditions.map((c) => `<span class="ws-why">${condMark(c.to)} ${esc(ctx.trCondition(c.text))}</span>`).join("")}</li>`);
    else if (p.change === "removed") items.push(`<li class="chg-rem"><b>${name}</b> ${regimeChip(p.regime)} · ${esc(s("chg.removed"))}</li>`);
    else {
      const why = p.conditions.map((c) => `<span class="ws-why">${condMark(c.from)}→${condMark(c.to)} ${esc(ctx.trCondition(c.text))}</span>`).join("");
      const st = p.fromStatus !== p.toStatus ? `${statusChip(p.fromStatus)}<span class="ws-arrow" aria-hidden="true">→</span>${statusChip(p.toStatus)}` : "";
      const amt = p.fromAmount !== p.toAmount ? `<span class="ws-money">${esc(money(p.fromAmount))} → ${esc(money(p.toAmount))}</span>` : "";
      items.push(`<li class="chg-mod"><b>${name}</b> ${regimeChip(p.regime)}<div class="ws-chg-row">${st}${amt}</div>${why}<small class="ws-cite">${esc(p.cite)}</small></li>`);
    }
  }
  for (const x of diff.deadlines) {
    const same = x.fromDate && x.fromDate === x.toDate;
    const row = same
      ? `${esc(fmtDate(x.toDate))} ${x.fromState ? dlChip(x.fromState) : ""}<span class="ws-arrow" aria-hidden="true">→</span>${x.toState ? dlChip(x.toState) : ""}`
      : `${esc(x.fromDate ? fmtDate(x.fromDate) : "—")} → ${esc(x.toDate ? fmtDate(x.toDate) : "—")}${x.toState ? ` ${dlChip(x.toState)}` : ""}`;
    items.push(`<li class="chg-dl"><b>${esc(ctx.trDeadline({ id: x.id, label: x.label }))}</b><div class="ws-chg-row">${row}</div></li>`);
  }
  const gapText = (id) => ctx.trGap(gapsById.get(id) ?? { id, message: id });
  for (const g of diff.gapsAdded) items.push(`<li class="chg-gap"><b>${esc(s("chg.gapAdded"))}</b> · ${esc(gapText(g))}</li>`);
  for (const g of diff.gapsRemoved) items.push(`<li class="chg-ok"><b>${esc(s("chg.gapRemoved"))}</b> · ${esc(gapText(g))}</li>`);
  if (nextBefore?.id !== nextAfter?.id) items.push(`<li class="chg-next"><b>${esc(s("chg.next"))}</b><div class="ws-chg-row">${esc(nextBefore ? actionTitle(nextBefore) : "—")} → ${esc(nextAfter ? actionTitle(nextAfter) : "—")}</div></li>`);
  return items.length ? `<ul class="ws-changes">${items.join("")}</ul>` : `<p class="hint">${esc(s("chg.none"))}</p>`;
}
function detailText(e) {
  if (!e.detail) return "";
  if (e.reason === "bank_reply") return ctx.trBankClass(e.detail);
  if (e.reason === "details_changed") return s(`f.${({ fault: "fault", bankCategory: "bankCategory", accountType: "accountType", holderType: "holderType", compensationUsedBefore: "comp" })[e.detail] ?? e.detail}`);
  if (e.reason === "resolved") { const [f, t] = e.detail.split("@"); return `${fieldName(f)}${t ? ` · ${t}` : ""}`; }
  return e.detail;
}
function historyView(d) {
  const h = model.history;
  if (h.length < 2) return `<p class="hint">${esc(s("ov.noChanges"))}</p>`;
  const idx = selectedVersion ?? h.length - 1;
  const v = versionDiff(idx, d.asOf);
  const list = h.map((e, i) => ({ e, i })).reverse().map(({ e, i }) =>
    `<li><button type="button" class="ws-version${i === idx ? " active" : ""}" data-version="${i}" ${i === 0 ? "disabled" : ""}><span>${esc(s(`reason.${e.reason}`))}${e.detail ? ` · ${esc(detailText(e))}` : ""}</span><time>${esc(fmtWhen(e.at))}</time></button></li>`).join("");
  return `<div class="ws-history"><div class="ws-history-diff"><p class="ws-kicker">${esc(s(`reason.${h[idx].reason}`))} · ${esc(fmtWhen(h[idx].at))}</p>${v ? diffList(v.diff, v.nextBefore, v.nextAfter, v.gaps) : ""}</div><ol class="ws-versions">${list}</ol></div>`;
}

/* ───────────── digital twin ───────────── */
function twinDefaults() {
  const f = model.facts;
  return {
    bankReportDay: W.dayOffset(f, f.reportedToBankAt), ncrpReportDay: W.dayOffset(f, f.reportedToNcrpAt),
    alertAvailable: f.transactions.some((t) => t.bankAlertAt), fault: f.fault, accountType: f.accountType, holderType: f.holderType,
    recoveredPaise: f.recoveredPaise ?? 0, compensationUsedBefore: f.compensationUsedBefore ?? null, future2027: false,
  };
}
function renderTwin(panel, d) {
  const base = twinDefaults();
  const c = { ...base, ...twin };
  const sim = W.twinFacts(model.facts, c, d.asOf);
  const hypo = assess(sim.facts, sim.asOf);
  const baseA = d.a;
  const diff = W.compareAssessments(d.a, hypo);
  const replyCls = { none: d.reply?.cls ?? null, rejected: "REJECTED_NO_REASON", partial: "PARTIAL" }[twinReply];
  const simModel = { ...model, facts: sim.facts };
  const nextBase = W.nextAction(d.strategy);
  const nextHypo = W.nextAction(W.buildStrategy(simModel, hypo, { asOf: sim.asOf, contradictions: d.contradictions, bankReplyClass: replyCls }));
  const pBase = primaryPathway(d.a), pHypo = primaryPathway(hypo);
  const all2027 = W.yearsTo2027(model.facts) === 0;
  const span = 15;
  const first = W.earliestInstant(sim.facts);
  const off = (iso) => W.dayOffset(sim.facts, iso);
  const todayOff = first ? daysBetween(istDate(first), istDate(sim.asOf)) : 0;
  const alertDay = sim.facts.transactions.find((t) => t.bankAlertAt) ? off(sim.facts.transactions.find((t) => t.bankAlertAt).bankAlertAt) : null;
  const marks = [
    { day: 0, cls: "txn", label: s("twin.txn") },
    alertDay !== null ? { day: alertDay, cls: "alert", label: s("twin.alertMark") } : null,
    c.ncrpReportDay !== null && c.ncrpReportDay !== undefined ? { day: c.ncrpReportDay, cls: "ncrp", label: s("twin.ncrpMark") } : null,
    c.bankReportDay !== null && c.bankReportDay !== undefined ? { day: c.bankReportDay, cls: "bank", label: s("twin.bankMark") } : null,
  ].filter(Boolean);
  const windows = hypo.deadlines.filter((x) => x.dueDate && /report|limited/.test(x.id)).map((x) => ({ id: x.id, day: daysBetween(istDate(first), x.dueDate), label: ctx.trDeadline(x), state: x.state }));
  const dayBtns = Array.from({ length: span + 1 }, (_, i) => {
    const here = marks.filter((m) => m.day === i);
    const win = windows.filter((w) => w.day === i);
    return `<button type="button" class="tw-day${i === todayOff ? " is-today" : ""}${here.length ? " has-mark" : ""}" data-day="${i}" aria-label="${esc(s("twin.day", { d: i }))}${here.length ? ` · ${here.map((m) => m.label).join(", ")}` : ""}${win.length ? ` · ${win.map((w) => w.label).join(", ")}` : ""}">
      <span class="tw-tick">${i}</span>${here.map((m) => `<span class="tw-mark m-${m.cls}">${esc(m.label)}</span>`).join("")}${win.map((w) => `<span class="tw-win w-${w.state}" title="${esc(w.label)}">◆</span>`).join("")}${i === todayOff ? `<span class="tw-today">${esc(s("twin.today"))}</span>` : ""}</button>`;
  }).join("");
  const sel = (key, opts, value) => `<select data-twin-field="${key}">${opts.map(([v, label]) => `<option value="${v}"${String(value) === v ? " selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
  const dayControl = (key, label) => {
    const v = c[key];
    return `<div class="tw-control"><span class="tw-label">${esc(label)}</span><div class="tw-stepper">
      <button type="button" class="stepper" data-twin-step="${key}" data-delta="-1" aria-label="${esc(label)} −" ${v === null || v <= 0 ? "disabled" : ""}>−</button>
      <output>${v === null || v === undefined ? esc(s("twin.notReported")) : esc(s("twin.day", { d: v }))}</output>
      <button type="button" class="stepper" data-twin-step="${key}" data-delta="1" aria-label="${esc(label)} +" ${v !== null && v >= span ? "disabled" : ""}>+</button></div>
      <label class="tw-check"><input type="checkbox" data-twin-none="${key}" ${v === null || v === undefined ? "checked" : ""}> ${esc(s("twin.notReported"))}</label></div>`;
  };
  const headline = (p, a, label, hypothetical) => `<div class="tw-outcome${hypothetical ? " hypo" : ""}"><span class="ws-kicker">${esc(label)}</span><strong>${esc(p ? pathName(p) : "—")}</strong>
    <span class="ws-verdict-meta">${p ? statusChip(p.status) : ""}${failNote(p)}${p?.amountPaise !== undefined ? `<b class="ws-amount">${esc(money(p.amountPaise))}</b>` : ""}${p ? regimeChip(p.regime) : ""}</span>
    <ul class="tw-dl">${a.deadlines.filter((x) => x.dueDate).slice(0, 4).map((x) => `<li><span>${esc(ctx.trDeadline(x))}</span><b>${esc(fmtDate(x.dueDate))}</b>${dlChip(x.state)}</li>`).join("")}</ul></div>`;
  panel.innerHTML = moduleHead(s("twin.title"), s("twin.lede"), `<span class="chip chip-amber" id="twinChip">${esc(s("twin.chip"))}</span>`) + `
    <div class="tw-layout" data-twin>
      <aside class="tw-controls">
        ${dayControl("bankReportDay", s("twin.bankDay"))}
        ${dayControl("ncrpReportDay", s("twin.ncrpDay"))}
        <div class="tw-control"><span class="tw-label">${esc(s("twin.alert"))}</span>${sel("alertAvailable", [["true", s("twin.alertYes")], ["false", s("twin.alertNo")]], c.alertAvailable)}</div>
        <div class="tw-control"><span class="tw-label">${esc(s("f.fault"))}</span>${sel("fault", ["customer", "third_party", "bank", "unknown"].map((v) => [v, s(`fault.${v}`)]), c.fault)}</div>
        <div class="tw-control"><span class="tw-label">${esc(s("f.accountType"))}</span>${sel("accountType", ACCOUNT_OPTS(), c.accountType)}</div>
        <div class="tw-control"><span class="tw-label">${esc(s("f.holderType"))}</span>${sel("holderType", [["individual", lang() === "hi" ? "व्यक्ति" : "Individual"], ["sole_proprietor", lang() === "hi" ? "एकल स्वामी" : "Sole proprietor"], ["other", lang() === "hi" ? "अन्य" : "Other"], ["unknown", s("unsure")]], c.holderType)}</div>
        <div class="tw-control"><span class="tw-label">${esc(s("f.comp"))}</span>${sel("compensationUsedBefore", [["false", s("no")], ["true", s("yes")], ["null", s("unsure")]], c.compensationUsedBefore === null ? "null" : String(c.compensationUsedBefore))}</div>
        <label class="tw-control"><span class="tw-label">${esc(s("twin.recovered"))}</span><input type="number" min="0" step="1" inputmode="numeric" data-twin-field="recoveredPaise" value="${Math.round((c.recoveredPaise || 0) / 100)}"></label>
        <div class="tw-control"><span class="tw-label">${esc(s("twin.reply"))}</span>${sel("reply", [["none", s("reply.none")], ["rejected", s("reply.rejected")], ["partial", s("reply.partial")]], twinReply)}<small>${esc(s("twin.replyNote"))}</small></div>
        <label class="tw-switch${all2027 ? " is-disabled" : ""}"><input type="checkbox" data-twin-field="future2027" ${c.future2027 ? "checked" : ""} ${all2027 ? "disabled" : ""}><span><b>${esc(s("twin.futureLabel"))}</b><small>${esc(s("twin.future"))}</small></span></label>
        <button type="button" class="btn btn-secondary wide" id="twinReset">${esc(s("twin.reset"))}</button>
      </aside>
      <div class="tw-stage">
        ${sim.shiftedYears ? `<p class="notice notice-amber tw-future">${esc(s("twin.futureNote", { y: sim.shiftedYears }))}</p>` : ""}
        <div class="tw-axis-head"><span class="ws-kicker">${esc(s("twin.move"))}:</span>
          <div class="mode-tabs tw-move" role="group"><button type="button" data-move="bank" class="${twinMove === "bank" ? "active" : ""}" aria-pressed="${twinMove === "bank"}">${esc(s("twin.moveBank"))}</button><button type="button" data-move="ncrp" class="${twinMove === "ncrp" ? "active" : ""}" aria-pressed="${twinMove === "ncrp"}">${esc(s("twin.moveNcrp"))}</button></div></div>
        <div class="tw-axis" role="group" aria-label="${esc(s("twin.move"))}">${dayBtns}</div>
        <div class="tw-compare">${headline(primaryPathway(baseA), baseA, s("twin.current"), false)}${headline(pHypo, hypo, s("twin.hypo"), true)}</div>
        <section class="tw-changes" aria-live="polite"><h3>${esc(s("twin.changes"))}</h3>${diffList(diff, nextBase, nextHypo, new Map([...baseA.gaps, ...hypo.gaps].map((g) => [g.id, g])))}</section>
      </div>
    </div>`;
  void pBase;
  const set = (patch) => { twin = { ...twin, ...patch }; render(); $("#wsPanel .tw-changes")?.classList.add("tw-pulse"); };
  $$("[data-twin-step]", panel).forEach((b) => b.addEventListener("click", () => {
    const key = b.dataset.twinStep; const v = c[key] ?? 0;
    set({ [key]: Math.max(0, Math.min(span, v + Number(b.dataset.delta))) });
  }));
  $$("[data-twin-none]", panel).forEach((b) => b.addEventListener("change", () => set({ [b.dataset.twinNone]: b.checked ? null : 0 })));
  $$("[data-twin-field]", panel).forEach((el) => el.addEventListener("change", () => {
    const k = el.dataset.twinField;
    if (k === "reply") { twinReply = el.value; render(); return; }
    if (k === "future2027") return set({ future2027: el.checked });
    if (k === "alertAvailable") return set({ alertAvailable: el.value === "true" });
    if (k === "compensationUsedBefore") return set({ compensationUsedBefore: el.value === "null" ? null : el.value === "true" });
    if (k === "recoveredPaise") return set({ recoveredPaise: Math.max(0, Math.round(Number(el.value || 0))) * 100 });
    set({ [k]: el.value });
  }));
  $$("[data-move]", panel).forEach((b) => b.addEventListener("click", () => { twinMove = b.dataset.move; render(); }));
  $$(".tw-day", panel).forEach((b) => b.addEventListener("click", () => set({ [twinMove === "bank" ? "bankReportDay" : "ncrpReportDay"]: Number(b.dataset.day) })));
  $("#twinReset").addEventListener("click", () => { twin = {}; twinReply = "none"; render(); });
}

/* ───────────── evidence ───────────── */
function renderEvidence(panel, d) {
  const [priority] = W.prioritizeEvidence(model.facts, d.asOf, d.contradictions);
  const documents = {
    reportedToBankAt: ["Bank complaint acknowledgement", "बैंक की शिकायत पावती"],
    reportedToNcrpAt: ["1930 or NCRP acknowledgement", "1930 या NCRP की पावती"],
    bankAlertAt: ["Original bank alert (SMS or email)", "बैंक का मूल अलर्ट (SMS या ईमेल)"],
    amountPaise: ["Payment amount record (SMS or statement)", "भुगतान राशि रिकॉर्ड (SMS या स्टेटमेंट)"],
    occurredAt: ["Transaction timestamp (SMS or statement)", "लेनदेन का समय (SMS या स्टेटमेंट)"],
    ncrpAckNumber: ["14-digit acknowledgement number", "14 अंकों की पावती संख्या"],
    recoveredPaise: ["Refund credit entry", "वापसी क्रेडिट प्रविष्टि"],
    bankRespondedAt: ["Bank reply message", "बैंक का जवाब"],
  };
  const issues = W.sanityIssues(model.facts, d.asOf);
  const conflicts = d.a.gaps.filter((g) => g.id.startsWith("conflict.") || g.id.startsWith("invalid."));
  const missing = d.a.gaps.filter((g) => g.id.startsWith("missing."));
  const contra = d.contradictions;
  const txnOptions = model.facts.transactions.map((t) => `<option value="${esc(t.id)}">${esc(t.id)} · ${esc(money(t.amountPaise))}</option>`).join("");
  const pending = pendingEvidence ? pendingView(pendingEvidence, txnOptions) : "";
  const rows = [];
  for (const t of model.facts.transactions) for (const f of W.TXN_FIELDS) rows.push({ txnId: t.id, field: f });
  for (const f of ["reportedToNcrpAt", "ncrpAckNumber", "reportedToBankAt", "bankRespondedAt", "recoveredPaise"]) rows.push({ txnId: null, field: f });
  const provRows = rows.map(({ txnId, field }) => {
    const value = W.getField(model.facts, field, txnId);
    const key = W.provKey(field, txnId);
    const cands = model.candidates.filter((c) => W.provKey(c.field, c.txnId) === key && c.status !== "rejected");
    if ((value === undefined || value === null || value === "" || (field === "recoveredPaise" && !value)) && !cands.length) return "";
    const agree = cands.filter((c) => W.sameValue(field, c.value, value));
    const disputed = contra.some((c) => c.key === key);
    const sources = [model.provenance[key], ...agree.map((c) => c.source)].filter(Boolean);
    const uniq = [...new Set(sources)];
    const state = disputed ? "disputed" : uniq.length > 1 ? "corroborated" : "single";
    return `<tr><th scope="row">${esc(fieldName(field))}${txnId ? `<small>${esc(txnId)}</small>` : ""}</th><td class="num">${esc(value === undefined || value === null ? "—" : fmtValue(field, value))}</td><td>${uniq.map(srcChip).join("") || `<span class="ws-src">${esc(srcLabel("manual"))}</span>`}</td><td><span class="ws-status ev-${state}">${esc(s(`ev.${state}`))}</span></td></tr>`;
  }).join("");
  panel.innerHTML = moduleHead(s("ev.title"), s("ev.lede")) + receiptHtml() + `
    <section class="ws-block" aria-labelledby="contraTitle">
      <div class="ws-block-head"><h2 id="contraTitle">${esc(s("ev.contradictions"))}</h2></div>
      ${contra.length ? `<div class="ev-contra">${contra.map((c) => contraCard(c, d)).join("")}</div>` : `<p class="ws-okline">✓ ${esc(s("ev.noContradictions"))}</p>`}
    </section>
    ${priority ? `<section class="ws-block" id="nextEvidence"><h2>${lang() === "hi" ? "पहले कौन सा सबूत जाँचें" : "Which evidence to check first"}</h2>
      ${priority.urgentReportingFirst ? `<p class="notice notice-amber">${esc(lang() === "hi" ? "पहले 1930 पर कॉल करें और बैंक को रिपोर्ट करें। फिर यह रिकॉर्ड जाँचें:" : "Call 1930 and report to your bank first. Then check this record:")}</p>` : ""}
      <b>${esc((documents[priority.field] ?? [fieldName(priority.field), fieldName(priority.field)])[lang() === "hi" ? 1 : 0])} ${esc(priority.txnId ?? "")}</b>
      <p>${lang() === "hi" ? (priority.kind === "contradiction" ? "इस विवाद को सुलझाने पर रास्ता या समय सीमा बदल सकती है।" : "अनुमानित समय बदलने पर संभावित रास्ता या समय सीमा बदल सकती है।") : (priority.kind === "contradiction" ? "Resolving this conflict changes your route or deadline." : "Checking earlier vs later hypothetical timestamps could change your route or deadline.")}
      ${esc([...new Set([...priority.diff.pathways.map(p => pathName(p)), ...priority.diff.deadlines.map(d => ctx.trDeadline(d))])].join(" · "))}</p>
      <small>${lang() === "hi" ? "रिपोर्ट अभी करें। दस्तावेज़ का इंतज़ार न करें।" : "Report immediately. You can check the record afterwards."}</small></section>` : ""}
    <div class="ws-split">
      <section class="ws-block" aria-labelledby="addEvTitle">
        <div class="ws-block-head"><h2 id="addEvTitle">${esc(s("ev.add"))}</h2></div>
        <div class="ws-form one">
          <label class="form-field"><span>${esc(s("ev.source"))}</span><select id="evSource"><option value="text">${esc(s("src.text"))}</option><option value="bank_reply">${esc(s("src.bank_reply"))}</option><option value="bank_complaint">${esc(s("src.bank_complaint"))}</option><option value="ack">${esc(s("src.ack"))}</option></select></label>
          <label class="form-field"><span>${esc(s("ev.paste"))}</span><textarea id="evText" rows="4" placeholder="Rs 18,400 debited on 26-11-2026 19:10 · UPI Ref No 634100218893"></textarea></label>
          <button type="button" class="btn btn-secondary" id="evRead">${esc(s("ev.read"))}</button>
        </div>
        <div id="evPending" aria-live="polite">${pending}</div>
      </section>
      <section class="ws-block" aria-labelledby="checksTitle">
        <div class="ws-block-head"><h2 id="checksTitle">${esc(s("ev.checks"))}</h2></div>
        <ul class="checklist" id="gapList">${[
          ...conflicts.map((g) => `<li><b>${esc(ctx.trGap(g))}</b><span>${esc(lang() === "hi" ? "विरोधाभास" : "Conflict")}</span></li>`),
          ...issues.map((i) => `<li><b>${esc(s(`issue.${i.id}`))}</b><span>${esc(i.txnId ?? "")}</span></li>`),
          ...missing.map((g) => `<li class="warn"><b>${esc(ctx.trGap(g))}</b><span>${esc(g.severity === "blocker" ? (lang() === "hi" ? "ज़रूरी" : "Required") : (lang() === "hi" ? "महत्वपूर्ण" : "Important"))}</span></li>`),
        ].join("") || `<li class="ok"><b>${esc(s("ev.allSet"))}</b></li>`}
          ${contra.length ? `<li class="warn"><b>${esc(s(contra.some((c) => c.impacts[0] !== "none") ? "ev.materialPending" : "ev.otherPending"))}</b></li>` : ""}</ul>
      </section>
    </div>
    <section class="ws-block" aria-labelledby="provTitle">
      <div class="ws-block-head"><h2 id="provTitle">${esc(s("ev.provenance"))}</h2></div>
      <div class="ws-table-wrap" tabindex="0" role="region" aria-label="${esc(lang() === "hi" ? "तथ्य और स्रोत" : "Facts and sources")}"><table class="ws-table"><thead><tr><th>${esc(lang() === "hi" ? "तथ्य" : "Fact")}</th><th>${esc(lang() === "hi" ? "पुष्टि मान" : "Confirmed value")}</th><th>${esc(lang() === "hi" ? "स्रोत" : "Sources")}</th><th>${esc(lang() === "hi" ? "स्थिति" : "Status")}</th></tr></thead><tbody>${provRows}</tbody></table></div>
    </section>
    <section class="ws-block sh-block" aria-labelledby="shieldTitle">
      <div class="ws-block-head"><h2 id="shieldTitle">${esc(s("sh.title"))}</h2><p>${esc(s("sh.lede"))}</p></div>
      <label class="btn btn-secondary sh-pick"><input type="file" id="shFile" accept="image/png,image/jpeg,image/webp" aria-label="${esc(s("sh.choose"))}">${esc(s("sh.choose"))}</label>
      ${shield ? `<p class="hint">${esc(s("sh.hint"))}</p>
        <div class="sh-stage"><canvas id="shCanvas" aria-label="${esc(s("sh.title"))}"></canvas></div>
        <div class="buttons"><button type="button" class="btn btn-secondary ws-mini" id="shDetect">${esc(s("sh.detect"))}</button>
          <button type="button" class="btn btn-quiet ws-mini" id="shUndo" ${shield.boxes.length ? "" : "disabled"}>${esc(s("sh.undo"))}</button>
          <button type="button" class="btn btn-quiet ws-mini" id="shClear" ${shield.boxes.length ? "" : "disabled"}>${esc(s("sh.clear"))}</button>
          <button type="button" class="btn btn-primary ws-mini" id="shDownload">${esc(s("sh.download"))}</button>
          <span class="chip" id="shCount">${esc(s("sh.masks", { n: shield.boxes.length }))}</span></div>
        <p class="ws-fine" id="shStatus" role="status">${esc(shield.status ?? "")}</p>` : ""}
    </section>
    <section class="ws-block" aria-labelledby="filesTitle">
      <div class="ws-block-head"><h2 id="filesTitle">${esc(s("ev.files"))}</h2></div>
      ${model.files.length ? `<ul class="ws-files">${model.files.map((f) => `<li><b>${esc(f.name)}</b><span class="mono">SHA-256 ${esc(f.sha256.slice(0, 24))}…</span><small>${esc(fmtWhen(f.at))}</small></li>`).join("")}</ul>` : `<p class="hint">${esc(s("ev.noFiles"))}</p>`}
    </section>`;
  $("#evRead").addEventListener("click", () => {
    const text = $("#evText").value;
    const source = $("#evSource").value;
    const parsed = W.parseEvidenceText(text);
    pendingEvidence = { source, parsed, text, txnId: W.matchTransaction(model.facts, parsed) };
    $("#evPending").innerHTML = pendingView(pendingEvidence, txnOptions);
    wirePending(panel);
  });
  wirePending(panel);
  wireShield(panel);
  $$("[data-resolve]", panel).forEach((b) => b.addEventListener("click", () => {
    const c = d.contradictions.find((x) => x.key === b.dataset.resolve);
    const v = c?.values[Number(b.dataset.value)];
    if (!c || !v) return;
    const beforeModel = model;
    model = W.resolveContradiction(model, c, v, nowIso());
    changeReceipt = receiptOf(beforeModel, d, derived(), fmtValue(c.field, v.value));
    selectedVersion = null;
    render(); persist();
    $(".ev-receipt", $("#wsPanel"))?.scrollIntoView({ block: "nearest" });
  }));
  $$("[data-rc-go]", panel).forEach((b) => b.addEventListener("click", () => { changeReceipt = null; go(b.dataset.rcGo); }));
  $("[data-rc-close]", panel)?.addEventListener("click", () => { changeReceipt = null; render(); });
}
/* What one confirmation changed, from engine output only: routes, dated deadlines and complaint points before vs after. */
function receiptOf(beforeModel, before, after, label) {
  const live = (a) => new Map(a.pathways.filter((p) => p.status !== "not_applicable").map((p) => [p.id, p]));
  const route = (p) => `${pathName(p)} ${p.txnIds.join(", ")}${p.amountPaise ? ` · ${money(p.amountPaise)}` : ""}`;
  const b = live(before.a), n = live(after.a), lines = [];
  for (const [id, p] of n) if (!b.has(id)) lines.push(s("rc.on", { p: route(p) }));
  for (const [id, p] of b) if (!n.has(id)) lines.push(s("rc.off", { p: route(p) }));
  const due = (a) => new Map(a.deadlines.filter((x) => x.dueDate && x.state !== "met").map((x) => [x.id, x]));
  const db = due(before.a), dn = due(after.a);
  for (const [id, x] of dn) if (db.get(id)?.dueDate !== x.dueDate) lines.push(s(db.has(id) ? "rc.moved" : "rc.date", { l: ctx.trDeadline(x), d: fmtDate(x.dueDate) }));
  for (const [id, x] of db) if (!dn.has(id)) lines.push(s("rc.dateGone", { l: ctx.trDeadline(x) }));
  const pts = (m, dd) => new Set((W.buildDraft("complaint", { model: m, assessment: dd.a, contradictions: dd.contradictions, lang: lang(), today: today(), bankReply: dd.reply }).claims ?? []).map((c) => `${c.statement}|${c.status}`));
  const pb = pts(beforeModel, before), pn = pts(model, after);
  const changed = [...pn].filter((x) => !pb.has(x)).length;
  if (!lines.length) lines.push(s("rc.none"));
  else if (changed) lines.push(s("rc.letter", { n: changed }));
  if (model.drafts?.complaint !== undefined) lines.push(s("rc.kept"));
  return { title: s("rc.title", { v: label }), lines };
}
function receiptHtml() {
  if (!changeReceipt) return "";
  return `<section class="ws-block ev-receipt" role="status" aria-live="polite"><h2>${esc(changeReceipt.title)}</h2>
    <ul>${changeReceipt.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>
    <div class="ev-receipt-actions"><button type="button" class="btn btn-primary ws-mini" data-rc-go="strategy" data-safe="1">${esc(s("rc.plan"))}</button><button type="button" class="btn btn-secondary ws-mini" data-rc-go="appeals" data-safe="1">${esc(s("rc.letterBtn"))}</button><button type="button" class="btn btn-quiet ws-mini" data-rc-close data-safe="1">${esc(s("rc.close"))}</button></div></section>`;
}
/* What the engine says for one candidate value: the affected routes present or absent. */
function altOutcome(c, v) {
  if (!c.affectedPathways.length) return "";
  const a = assess(W.setField(model.facts, c.field, c.txnId, v.value), nowIso());
  const parts = c.affectedPathways.map((id) => {
    const p = a.pathways.find((x) => x.id === id && x.status !== "not_applicable");
    if (!p) return `<span class="ev-alt off">${esc(s("ev.altNo", { p: s(`kind.${id.split(".")[1]?.split("#")[0] ?? id}`) }))}</span>`;
    return `<span class="ev-alt on">${esc(pathName(p))} ${esc(p.txnIds.join(", "))}${p.amountPaise ? ` · ${esc(money(p.amountPaise))}` : ""}</span>`;
  });
  return `<span class="ev-alts">${esc(s("ev.ifThis"))} ${parts.join(" ")}</span>`;
}
/* Money consequence of each disputed value, computed from the engine, not from copy.
   Compare a single route. Multiple routes may cover the same debit. */
function impactDelta(c) {
  if (c.impacts[0] !== "material" || c.values.length < 2 || c.affectedPathways.length !== 1) return null;
  const totals = c.values.map((v) => {
    const a = assess(W.setField(model.facts, c.field, c.txnId, v.value), nowIso());
    const route = a.pathways.find((p) => p.id === c.affectedPathways[0] && p.status !== "not_applicable");
    return route?.amountPaise ?? 0;
  });
  const delta = Math.max(...totals) - Math.min(...totals);
  return delta > 0 ? delta : null;
}
function contraCard(c, d) {
  const impacts = c.impacts.map((i) => `<span class="ws-impact imp-${i}">${esc(s(`impact.${i}`))}</span>`).join("");
  const affected = [...c.affectedPathways.map((id) => { const p = d.a.pathways.find((x) => x.id === id) ?? { id, kind: id.split(".")[1] ?? id }; return pathName(p); }),
    ...c.affectedDeadlines.map((id) => ctx.trDeadline(d.a.deadlines.find((x) => x.id === id) ?? { id, label: id }))];
  const delta = impactDelta(c);
  return `<article class="ev-card imp-${c.impacts[0]}"><header><b>${esc(fieldName(c.field))}</b>${c.txnId ? `<span class="mono">${esc(c.txnId)}</span>` : ""}<div class="ws-impacts">${impacts}</div></header>
    ${c.field === "reportedToBankAt" ? `<p>${esc(s("ev.checkReport"))}</p>` : ""}
    <ul class="ev-values">${c.values.map((v, i) => `<li><span class="ev-val num">${esc(fmtValue(c.field, v.value))}</span>${altOutcome(c, v)}<span class="ev-srcs">${v.sources.map(srcChip).join("")}${v.confirmed ? `<em>${esc(s("ev.confirmed"))}</em>` : ""}</span><button type="button" class="btn ${v.confirmed ? "btn-secondary" : "btn-primary"} ws-mini" data-resolve="${esc(c.key)}" data-value="${i}">${esc(s("ev.use", { v: fmtValue(c.field, v.value) }))}</button></li>`).join("")}</ul>
    ${delta ? `<p class="ev-delta"><b>${esc(s("ev.delta", { a: money(delta) }))}</b></p>` : ""}
    ${affected.length ? `<p class="ev-affects"><b>${esc(s("ev.affects"))}:</b> ${affected.map(esc).join(" · ")}</p>` : ""}</article>`;
}
function pendingView(p, txnOptions) {
  const items = [];
  const map = {
    text: [["amountPaise", "amountPaise", true], ["when", "occurredAt", true]],
    bank_reply: [["amountPaise", "amountPaise", true], ["when", "bankRespondedAt", false]],
    bank_complaint: [["when", "reportedToBankAt", false], ["amountPaise", "amountPaise", true]],
    ack: [["ackNumber", "ncrpAckNumber", false], ["when", "reportedToNcrpAt", false]],
  }[p.source];
  for (const [key, field, txnScoped] of map) {
    const v = p.parsed[key];
    if (v === undefined) continue;
    items.push(`<li><label><input type="checkbox" checked data-pending="${key}" data-field="${field}" data-scoped="${txnScoped ? 1 : 0}"> <b>${esc(fieldName(field))}</b> <span class="num">${esc(fmtValue(field, v))}</span></label></li>`);
  }
  const scoped = items.length && map.some(([k, , sc]) => sc && p.parsed[k] !== undefined);
  const refNote = p.parsed.reference && !model.facts.transactions.some((t) => W.normRef(t.id) === W.normRef(p.parsed.reference))
    ? `<p class="notice">${esc(s("ev.newRef", { r: p.parsed.reference }))}</p>` : "";
  if (!items.length) return `<p class="notice notice-amber">${esc(s("ev.nothing"))}</p>${refNote}`;
  return `<div class="ev-pending"><p class="ws-kicker">${esc(s("ev.found"))} · ${esc(srcLabel(p.source))}</p><ul>${items.join("")}</ul>
    ${scoped ? `<label class="form-field"><span>${esc(s("ev.forTxn"))}</span><select id="evTxn">${txnOptions}</select></label>` : ""}${refNote}
    <button type="button" class="btn btn-primary" id="evAdd">${esc(s("ev.addSelected"))}</button></div>`;
}
function wirePending(panel) {
  const sel = $("#evTxn", panel);
  if (sel && pendingEvidence?.txnId) sel.value = pendingEvidence.txnId;
  $("#evAdd", panel)?.addEventListener("click", () => {
    const p = pendingEvidence;
    const txnId = $("#evTxn", panel)?.value ?? null;
    const add = [];
    $$("[data-pending]", panel).forEach((cb) => {
      if (!cb.checked) return;
      const scoped = cb.dataset.scoped === "1";
      add.push({ id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, field: cb.dataset.field, txnId: scoped ? txnId : null, value: p.parsed[cb.dataset.pending], source: p.source === "bank_complaint" ? "bank_reply" : p.source, status: "open" });
    });
    pendingEvidence = null;
    update({ ...model, candidates: [...model.candidates, ...add] });
  });
}

/* ───────────── privacy shield (local redaction) ───────────── */
let shield = null;   // { img, name, boxes: [{x,y,w,h,auto}], status }
let ocrLoader = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve();
  ocrLoader ??= new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
    el.integrity = "sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F";
    el.crossOrigin = "anonymous";
    el.onload = resolve; el.onerror = reject;
    document.head.append(el);
  });
  return ocrLoader;
}
/** Words worth masking: phones, emails and long account/card numbers — never this case's own reference or acknowledgement. */
export function sensitiveWord(text, keep) {
  const t = String(text || "").replace(/[^\w@.+-]/g, "");
  const digits = t.replace(/\D/g, "");
  if (!t || keep.has(W.normRef(t)) || keep.has(digits)) return null;
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(t)) return "email";
  if (/^(\+?91)?[6-9]\d{9}$/.test(t.replace(/[-]/g, ""))) return "phone";
  if (/^\d{9,19}$/.test(digits) && digits.length === t.replace(/[-]/g, "").length) return "account";
  return null;
}
function drawShield(preview) {
  const c = $("#shCanvas");
  if (!c || !shield) return;
  const { img } = shield;
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  g.fillStyle = "#101828";
  for (const b of shield.boxes) g.fillRect(b.x, b.y, b.w, b.h);
  if (preview) { g.strokeStyle = "#0D9668"; g.lineWidth = Math.max(2, img.naturalWidth / 300); g.setLineDash([8, 6]); g.strokeRect(preview.x, preview.y, preview.w, preview.h); }
  const count = $("#shCount");
  if (count) count.textContent = s("sh.masks", { n: shield.boxes.length });
}
function wireShield(panel) {
  $("#shFile", panel)?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) return;
    const img = new Image();
    img.onload = () => { shield = { img, file, name: file.name, boxes: [], status: "" }; render(); };
    img.src = URL.createObjectURL(file);
  });
  const c = $("#shCanvas", panel);
  if (!c || !shield) return;
  drawShield();
  let start = null;
  const pt = (ev) => { const r = c.getBoundingClientRect(); return { x: (ev.clientX - r.left) * (c.width / r.width), y: (ev.clientY - r.top) * (c.height / r.height) }; };
  const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
  c.addEventListener("pointerdown", (ev) => { if (readOnly()) return; start = pt(ev); c.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  c.addEventListener("pointermove", (ev) => { if (start) drawShield(rectOf(start, pt(ev))); });
  c.addEventListener("pointerup", (ev) => {
    if (!start) return;
    const r = rectOf(start, pt(ev)); start = null;
    if (r.w > 4 && r.h > 4) shield.boxes.push({ ...r, auto: false });
    drawShield();
    $("#shUndo").disabled = $("#shClear").disabled = !shield.boxes.length;
  });
  $("#shUndo", panel)?.addEventListener("click", () => { shield.boxes.pop(); render(); });
  $("#shClear", panel)?.addEventListener("click", () => { shield.boxes = []; render(); });
  $("#shDetect", panel)?.addEventListener("click", async () => {
    $("#shStatus").textContent = s("sh.detecting");
    try {
      await loadTesseract();
      const res = await window.Tesseract.recognize(shield.file, "eng");
      const keep = new Set([...model.facts.transactions.map((t) => W.normRef(t.id)), model.facts.ncrpAckNumber ?? ""].filter(Boolean));
      const pad = 4;
      const found = (res.data.words || []).filter((w) => sensitiveWord(w.text, keep))
        .map((w) => ({ x: w.bbox.x0 - pad, y: w.bbox.y0 - pad, w: w.bbox.x1 - w.bbox.x0 + 2 * pad, h: w.bbox.y1 - w.bbox.y0 + 2 * pad, auto: true }));
      shield.boxes.push(...found);
      shield.status = found.length ? s("sh.found", { n: found.length }) : s("sh.none");
    } catch { shield.status = s("sh.fail"); }
    render();
  });
  $("#shDownload", panel)?.addEventListener("click", () => {
    drawShield();
    c.toBlob(async (blob) => {
      if (!blob) return;
      const name = `masked-${shield.name.replace(/\.[^.]+$/, "")}.png`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
      const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
      const hex = [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
      shield.status = s("sh.saved");
      update({ ...model, files: [...model.files, { name, sha256: hex, kind: "screenshot", at: nowIso() }] });
    }, "image/png");
  });
}

/* ───────────── transactions ───────────── */
let editing = null;
let txError = null;
function conditionalMapHtml(map, compact = false) {
  if (!map || (!map.debits.length && !map.forks.length)) return "";
  const limits = [];
  if (map.limitations.unattributedPartialRecovery) limits.push(s("map.limitRecovery", { a: money(model.facts.recoveredPaise ?? 0) }));
  if (map.limitations.mixedRegimes) limits.push(s("map.limitMixed"));
  if (map.limitations.singleAccountReportModel) limits.push(s("map.limitSingleReport"));
  if (map.hasFutureDatedTxn) limits.push(s("map.limitFuture"));
  const chips = (ids) => ids.map((id) => {
    const a = derivedActionList.find((x) => x.id === id) ?? { id, params: {} };
    return `<span class="chip">${esc(actionTitle(a))}</span>`;
  }).join("");
  const dlChipHtml = (dl) => `<span class="ws-due">${esc(ctx.trDeadline(dl))}: ${esc(fmtDate(dl.dueDate))}</span>`;
  // Deadlines counted from one debit sit on that debit; shared ones (same-day anchors, after-report clocks) show once here.
  const caseDls = compact ? [] : map.caseDeadlines.filter((dl) => dl.state !== "met" && dl.anchorTxnIds.length !== 1);
  const caseActs = chips(map.caseActionIds.slice(0, compact ? 3 : 5));
  const caseCard = caseActs || caseDls.length ? `<div class="map-case" id="${compact ? "stMapCase" : "txMapCase"}">
      <b class="map-scope">${esc(s("map.scopeCase", { n: map.debits.length }))}</b>
      ${caseActs ? `<div class="map-acts">${caseActs}</div>` : ""}
      ${caseDls.length ? `<div class="map-dls">${caseDls.slice(0, 3).map((dl) => dl.scope === "reporting_window" && dl.anchorTxnIds.length
        ? `${dlChipHtml(dl)}<span class="hint">${esc(s("map.anchor", { r: dl.anchorTxnIds.join(", ") }))}</span>` : dlChipHtml(dl)).join("")}</div>` : ""}
    </div>` : "";
  const debitCards = map.debits.map((e) => {
    const acts = chips(e.txnActionIds.slice(0, 3));
    const paths = compact ? "" : e.applicablePathways.map((p) => {
      const amt = p.amountPaise === undefined ? "" : p.isAggregate
        ? ` <b>${esc(s("map.aggregate", { a: money(p.amountPaise), n: p.coveredTxnCount }))}</b>`
        : ` <b>${esc(money(p.amountPaise))}</b>`;
      return `<span class="tx-path">${esc(s(`kind.${p.kind}`))} ${statusChip(p.status)}${amt}</span>`;
    }).join("");
    const ownDls = e.relevantDeadlines.filter((dl) => dl.anchorTxnIds.length === 1);
    const dls = compact || !ownDls.length ? "" : `<div class="map-dls">${ownDls.slice(0, 2).map(dlChipHtml).join("")}</div>`;
    return `<li class="map-debit">
      <div class="map-debit-top"><b class="mono">${esc(e.txnId)}</b><span class="num">${esc(money(e.amountPaise))}</span><span class="ws-status map-rel-${esc(e.relationToBankReport)}">${esc(s(`map.rel.${e.relationToBankReport}`))}</span>${compact ? "" : `<span class="chip">${esc(s(`map.alert.${e.bankAlertStatus}`))}</span>`}</div>
      ${e.possibleDuplicateOf ? `<p class="hint">${esc(s("map.nearDupe", { r: e.possibleDuplicateOf }))}</p>` : ""}
      ${paths ? `<div class="tx-paths">${paths}</div>` : ""}
      ${acts ? `<div class="map-acts"><span class="map-scope">${esc(s("map.scopeDebit"))}</span>${acts}</div>` : ""}
      ${dls}
    </li>`;
  }).join("");
  const branchDeadline = (b) => {
    const [id, due] = (b.deadlineChanges.find((x) => /:\d{4}-\d{2}-\d{2}$/.test(x)) ?? "").split(":");
    const label = map.caseDeadlines.find((dl) => dl.id === id)?.label;
    return label && due ? ` · ${esc(ctx.trDeadline({ id, label }))}: ${esc(fmtDate(due))}` : "";
  };
  const branchHtml = (b) => `<li><b>${esc(b.hypothetical ? s("map.byTime", { t: b.value }) : b.value)}</b>${b.hypothetical ? ` <span class="chip">${esc(s("map.hypothetical"))}</span>` : ""} · ${b.postReportTxnIds.length
    ? `${esc(s("map.afterReport"))} <span class="mono">${esc(b.postReportTxnIds.join(", "))}</span>`
    : esc(s("map.noneAfter"))}${branchDeadline(b)}</li>`;
  const forkCards = map.forks.map((fk) => `<div class="map-fork">
    <div class="map-fork-head"><b>${esc(fieldName(fk.field))}${fk.txnId ? ` · <span class="mono">${esc(fk.txnId)}</span>` : ""}</b><span>${esc(s(fk.status === "disputed" ? "map.forkDisputed" : "map.forkMissing", { n: fk.affectedTxnIds.length }))}</span><button type="button" class="ws-link" data-goto="${fk.status === "disputed" ? "evidence" : "overview"}">${esc(s(fk.status === "disputed" ? "cl.fix.evidence" : "cl.fix.overview"))} →</button></div>
    <ul class="map-branches">${fk.branches.map(branchHtml).join("")}</ul>
  </div>`).join("");
  return `<section class="ws-block map-block" id="${compact ? "stConditionalMap" : "txConditionalMap"}">
    <div class="ws-block-head"><h2>${esc(s(compact ? "map.stTitle" : "map.title"))}</h2><p class="hint">${esc(s(compact ? "map.stLede" : "map.lede"))}</p></div>
    ${caseCard}
    <ul class="map-debits">${debitCards}</ul>
    ${forkCards ? `<div class="map-forks">${forkCards}</div>` : ""}
    ${limits.length ? `<ul class="map-limits">${limits.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
  </section>`;
}
function renderTransactions(panel, d) {
  const inv = d.inv;
  const rows = inv.rows.map((r, i) => {
    const t = r.txn;
    const edit = editing === t.id && !readOnly();
    return `<li class="tx-row${r.possibleDuplicateOf ? " dupe" : ""}">
      <span class="tx-idx">${i + 1}</span>
      <div class="tx-main"><div class="tx-top"><b class="mono">${esc(t.id)}</b>${regimeChip(r.regime)}<span class="chip">${esc(s("tx.group"))} ${esc(r.group)}</span>${r.payee ? `<span class="tx-payee">${esc(r.payee)}</span>` : ""}</div>
        <div class="tx-facts"><span>${esc(fmtWhen(t.occurredAt))}</span><b class="num">${esc(money(t.amountPaise))}</b>${r.gapMinutes !== null ? `<small>${esc(s("tx.after", { m: r.gapMinutes }))}</small>` : ""}</div>
        <div class="tx-paths">${r.pathways.map((p) => `<span class="tx-path">${esc(s(`kind.${p.kind}`))} ${statusChip(p.status)}${p.amountPaise !== undefined ? ` <b>${esc(money(p.amountPaise))}</b>` : ""}</span>`).join("")}</div>
        ${r.possibleDuplicateOf ? `<p class="notice notice-amber">${esc(s("tx.dupe", { r: r.possibleDuplicateOf }))}</p>` : ""}
        ${edit ? `<div class="ws-form tx-edit"><label class="form-field"><span>${esc(s("tx.when"))}</span><input type="datetime-local" step="60" id="eWhen" value="${esc(isoToLocal(t.occurredAt))}"></label>
          <label class="form-field"><span>${esc(s("tx.amount"))}</span><input inputmode="decimal" id="eAmount" value="${esc((t.amountPaise / 100).toString())}"></label>
          <label class="form-field"><span>${esc(fieldName("bankAlertAt"))}</span><input type="datetime-local" step="60" id="eAlert" value="${esc(isoToLocal(t.bankAlertAt))}"></label>
          <p class="hint">${esc(s("tx.refNote"))}</p><div class="buttons"><button type="button" class="btn btn-primary ws-mini" data-save-edit="${esc(t.id)}">${esc(s("tx.saveEdit"))}</button><button type="button" class="btn btn-quiet ws-mini" data-cancel-edit>${esc(s("tx.cancel"))}</button></div></div>` : ""}
      </div>
      <div class="tx-actions">${edit ? "" : `<button type="button" class="btn btn-quiet ws-mini" data-edit="${esc(t.id)}">${esc(s("tx.edit"))}</button>`}${model.facts.transactions.length > 1 ? `<button type="button" class="btn btn-quiet ws-mini danger" data-remove="${esc(t.id)}">${esc(s("tx.remove"))}</button>` : ""}</div></li>`;
  }).join("");
  panel.innerHTML = moduleHead(s("tx.title"), s("tx.lede")) + `
    <dl class="ws-ledger wide-ledger"><div><dt>${esc(s("money.total"))}</dt><dd>${esc(money(inv.totalPaise))}</dd></div><div><dt>${esc(s("money.recovered"))}</dt><dd>${esc(money(inv.recoveredPaise))}</dd></div><div><dt>${esc(s("money.outstanding"))}</dt><dd>${esc(money(inv.outstandingPaise))}</dd></div><div><dt>${esc(s("tx.groups"))}</dt><dd>${inv.groups.map((g) => `${esc(g.name)} · ${esc(money(g.totalPaise))}`).join("<br>")}</dd></div></dl>
    ${inv.regimes.length > 1 ? `<p class="notice notice-amber">${esc(s("tx.mixed"))}</p>` : ""}
    <section class="ws-block"><div class="ws-block-head"><h2>${esc(s("tx.sequence"))}</h2></div><ol class="tx-list">${rows}</ol></section>
    ${conditionalMapHtml(d.actionMap, false)}
    <div class="ws-split">
      <section class="ws-block"><div class="ws-block-head"><h2>${esc(s("tx.add"))}</h2></div>
        <div class="ws-form"><label class="form-field"><span>${esc(s("tx.ref"))}</span><input id="nRef" autocomplete="off"></label>
        <label class="form-field"><span>${esc(s("tx.when"))}</span><input id="nWhen" type="datetime-local" step="60" max="${isoToLocal(nowIso())}"></label>
        <label class="form-field"><span>${esc(s("tx.amount"))}</span><input id="nAmount" inputmode="decimal"></label>
        <label class="form-field"><span>${esc(s("tx.payee"))}</span><input id="nPayee" autocomplete="off"></label>
        <label class="form-field"><span>${esc(s("tx.group"))}</span><input id="nGroup" value="A" maxlength="12"></label></div>
        ${txError ? `<p class="notice notice-red" role="alert">${esc(s(txError))}</p>` : ""}
        <button type="button" class="btn btn-primary" id="nAdd">${esc(s("tx.addBtn"))}</button></section>
      <section class="ws-block"><div class="ws-block-head"><h2>${esc(s("tx.refund"))}</h2></div>
        <div class="ws-form one"><label class="form-field"><span>${esc(s("tx.amount"))}</span><input id="rAmount" inputmode="decimal" value="${model.facts.recoveredPaise ? esc(String(model.facts.recoveredPaise / 100)) : ""}"></label></div>
        <button type="button" class="btn btn-secondary" id="rSave">${esc(s("tx.refundBtn"))}</button></section>
    </div>`;
  const rupeesToPaise = (v) => Math.round(Number(String(v).replace(/[^\d.]/g, "")) * 100);
  $$("[data-edit]", panel).forEach((b) => b.addEventListener("click", () => { editing = b.dataset.edit; render(); }));
  $$("[data-cancel-edit]", panel).forEach((b) => b.addEventListener("click", () => { editing = null; render(); }));
  $$("[data-save-edit]", panel).forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.saveEdit;
    const amount = rupeesToPaise($("#eAmount").value);
    const when = $("#eWhen").value;
    if (!(amount > 0) || !when) return;
    let facts = W.setField(model.facts, "amountPaise", id, amount);
    facts = W.setField(facts, "occurredAt", id, localToIso(when));
    facts = W.setField(facts, "bankAlertAt", id, localToIso($("#eAlert").value));
    const prov = { ...model.provenance };
    const old = model.facts.transactions.find((t) => t.id === id);
    if (old.amountPaise !== amount) prov[W.provKey("amountPaise", id)] = "manual";
    if (!W.sameValue("occurredAt", old.occurredAt, localToIso(when))) prov[W.provKey("occurredAt", id)] = "manual";
    model = { ...model, provenance: prov };
    editing = null;
    commit(facts, "txn_edited", id);
  }));
  $$("[data-remove]", panel).forEach((b) => b.addEventListener("click", () => { model = W.removeTransaction(model, b.dataset.remove, nowIso()); render(); persist(); }));
  $("#nAdd").addEventListener("click", () => {
    const txn = { id: $("#nRef").value.trim().toUpperCase(), occurredAt: localToIso($("#nWhen").value) ?? "", amountPaise: rupeesToPaise($("#nAmount").value), bankAlertAt: null };
    const out = W.addTransaction(model, txn, { group: ($("#nGroup").value || "A").trim().slice(0, 12), payee: $("#nPayee").value.trim() || null }, "manual", nowIso());
    txError = out.error === "duplicate_reference" ? "tx.errDup" : out.error ? "tx.errInvalid" : null;
    if (!out.error) { model = out.model; persist(); }
    render();
  });
  $("#rSave").addEventListener("click", () => {
    const v = $("#rAmount").value.trim();
    const paise = v ? rupeesToPaise(v) : 0;
    if (!(paise >= 0)) return;
    model = { ...model, provenance: { ...model.provenance, "case:recoveredPaise": "manual" } };
    commit({ ...model.facts, recoveredPaise: paise }, "refund_recorded");
  });
  wireActions(panel);
  $$("[data-goto]", panel).forEach((b) => b.addEventListener("click", () => go(b.dataset.goto)));
}

/* ───────────── strategy ───────────── */
function renderStrategy(panel, d) {
  const lanes = W.ACTION_ORDER.map((cls) => ({ cls, items: d.strategy.filter((a) => a.cls === cls) })).filter((l) => l.items.length);
  const showMap = d.actionMap && (d.actionMap.debits.length > 1 || d.actionMap.forks.length > 0);
  panel.innerHTML = moduleHead(s("st.title"), s("st.lede")) +
    (showMap ? conditionalMapHtml(d.actionMap, true) : "") +
    `<div class="st-lanes">${lanes.map((l) => `<section class="st-lane lane-${l.cls}" aria-label="${esc(s(`cls.${l.cls}`))}"><h3><span class="st-dot" aria-hidden="true"></span>${esc(s(`cls.${l.cls}`))}<small>${l.items.length}</small></h3>${l.items.map((a) => actionCard(a)).join("")}</section>`).join("")}</div>`;
  wireActions(panel);
}

/* ───────────── bank replies ───────────── */
function auditHtml(last, a) {
  const audit = auditBankReply(last.text, model.facts, nowIso(), last.receivedOn);
  // Under the 2017 rules today: also show the same case under the 2027 Directions, clearly labelled as a what-if.
  let future = [];
  if (!a.regimes.some((r) => r.regime === "R2027")) {
    const tw = W.twinFacts(model.facts, { future2027: true }, nowIso());
    if (tw.shiftedYears) {
      const rec = last.receivedOn ? `${Number(last.receivedOn.slice(0, 4)) + tw.shiftedYears}${last.receivedOn.slice(4)}` : null;
      const seen = new Set(audit.checks.map((c) => c.id));
      future = auditBankReply(last.text, tw.facts, tw.asOf, rec).checks.filter((c) => !seen.has(c.id) && c.id !== "on_time");
    }
  }
  if (!audit.checks.length && !future.length) return "";
  const li = (c) => {
    const msg = s(`ck.${c.id}.${c.status}`, { d: c.due ? fmtDate(c.due) : "", a: money(c.amountPaise) });
    return `<li class="ck-${c.status === "ok" ? "ok" : "gap"}${c.id === "compensation" && c.status !== "ok" ? " ck-money" : ""}"><span class="ck-mark" aria-hidden="true">${c.status === "ok" ? "✓" : "!"}</span>
      <div><p>${esc(msg)}</p><small>${esc(c.cite)}</small>${c.id === "compensation" && c.status !== "ok" ? `<button type="button" class="btn ${future.includes(c) ? "btn-secondary" : "btn-primary"} ws-mini" id="ckClaim">${esc(s(future.includes(c) ? "ck.claimFuture" : "ck.claim"))} →</button>` : ""}</div></li>`;
  };
  return `<div class="ck-audit"><h3>${esc(s("ck.title"))} <span class="ws-status ${audit.gaps ? "bk-REJECTED_NO_REASON" : "bk-RESOLVED"}">${esc(audit.gaps === 1 ? s("ck.gap1") : audit.gaps ? s("ck.gaps", { n: audit.gaps }) : s("ck.clean"))}</span></h3>
    <p class="hint">${esc(s("ck.lede"))}</p>${audit.checks.length ? `<ul class="ck-list">${audit.checks.map(li).join("")}</ul>` : ""}
    ${future.length ? `<div class="whatif"><span class="whatif-tag">${esc(s("ap.whatIfTag"))}</span><h4 class="ck-future">${esc(s("ck.future"))}</h4><p class="hint">${esc(s("ck.futureLede"))}</p><ul class="ck-list is-future">${future.map(li).join("")}</ul></div>` : ""}</div>`;
}
function renderBank(panel, d) {
  const last = d.reply;
  const result = last ? classifyBankReply(last.text, model.facts, d.asOf) : null;
  const partialAmt = last && last.cls === "PARTIAL" ? W.parseEvidenceText(last.text).amountPaise : undefined;
  panel.innerHTML = moduleHead(s("bk.title"), s("bk.lede")) + `
    <div class="ws-split">
      <section class="ws-block"><div class="ws-form one">
        <label class="form-field"><span>${esc(s("bk.text"))}</span><textarea id="bankReplyText" rows="5" placeholder="We reject the claim because the OTP was shared."></textarea></label>
        <label class="form-field"><span>${esc(s("bk.received"))}</span><input type="date" id="bankReplyDate" value="${today()}" max="${today()}"></label></div>
        <div class="buttons"><button type="button" class="btn btn-secondary" id="bankSample">${esc(s("bk.sample"))}</button><button type="button" class="btn btn-primary" id="analyseReply">${esc(s("bk.analyse"))}</button></div>
      </section>
      <section class="ws-block"><div class="card panel bank-result" id="bankReplyOut" aria-live="polite">${result ? `
        <div class="class" data-class="${esc(result.class)}">${esc(ctx.trBankClass(result.class))}</div>
        <p>${esc(s("bk.decides"))} ${result.deadline ? `${esc(s("bk.deadline"))}: ${esc(fmtDate(result.deadline))}` : esc(s("bk.noDeadline"))} · ${esc(result.cite)}</p>
        <ol>${result.next_steps.map((x) => `<li>${esc(ctx.trBankStep(x))}</li>`).join("")}</ol>
        ${partialAmt ? `<p class="notice">${esc(s("bk.partialAmount", { a: money(partialAmt) }))}</p><button type="button" class="btn btn-secondary ws-mini" id="bankRefund" data-amount="${partialAmt}">${esc(s("bk.recordRefund", { a: money(partialAmt) }))}</button>` : ""}
        ${auditHtml(last, d.a)}` : `<p class="hint">${esc(s("bk.empty"))}</p>`}</div></section>
    </div>
    ${model.bankReplies.length ? `<section class="ws-block"><div class="ws-block-head"><h2>${esc(s("bk.history"))}</h2></div><ul class="bk-history">${model.bankReplies.map((r) => `<li><span class="ws-status bk-${esc(r.cls)}">${esc(ctx.trBankClass(r.cls))}</span><time>${esc(fmtDate(r.receivedOn))}</time><q>${esc(r.text.slice(0, 160))}</q></li>`).reverse().join("")}</ul></section>` : ""}`;
  $("#ckClaim")?.addEventListener("click", () => { draftKind = "compensation"; go("appeals"); });
  $("#bankSample").addEventListener("click", () => { $("#bankReplyText").value = "We reject the claim because the OTP was shared."; });
  $("#analyseReply").addEventListener("click", () => {
    const text = $("#bankReplyText").value.trim();
    if (!text) { $("#bankReplyOut").innerHTML = `<p class="hint">${esc(s("bk.empty"))}</p>`; return; }
    const received = $("#bankReplyDate").value || today();
    const cls = classifyBankReply(text, model.facts, d.asOf).class;
    const parsed = W.parseEvidenceText(text);
    const cands = parsed.amountPaise !== undefined && cls !== "PARTIAL" && model.facts.transactions.length
      ? [{ id: `c${Date.now().toString(36)}`, field: "amountPaise", txnId: W.matchTransaction(model.facts, parsed) ?? model.facts.transactions[0].id, value: parsed.amountPaise, source: "bank_reply", status: "open" }] : [];
    model = { ...model, bankReplies: [...model.bankReplies, { receivedOn: received, text: text.slice(0, 2000), cls }], candidates: [...model.candidates, ...cands] };
    const responded = cls !== "NO_REPLY_YET" && cls !== "SILENT_PAST_DEADLINE" && cls !== "UNCLASSIFIED_RULE_ONLY";
    if (responded) {
      model = { ...model, provenance: { ...model.provenance, "case:bankRespondedAt": "bank_reply" } };
      const at = received === today() ? nowIso() : `${received}T12:00:00+05:30`;
      commit({ ...model.facts, bankRespondedAt: at }, "bank_reply", cls);
    } else { render(); persist(); }
  });
  $("#bankRefund")?.addEventListener("click", (e) => {
    const amt = Number(e.currentTarget.dataset.amount);
    model = { ...model, provenance: { ...model.provenance, "case:recoveredPaise": "bank_reply" } };
    commit({ ...model.facts, recoveredPaise: (model.facts.recoveredPaise ?? 0) + amt }, "refund_recorded");
  });
}

/* ───────────── appeal studio ───────────── */
/** Same case under the 2027 Directions (whole-year shift), only when today's case is under the 2017 circular. */
function future2027(a) {
  if (a.regimes.some((r) => r.regime === "R2027")) return null;
  const tw = W.twinFacts(model.facts, { future2027: true }, nowIso());
  if (!tw.shiftedYears) return null;
  const fa = assess(tw.facts, tw.asOf);
  return W.compensationClaim(fa) ? { facts: tw.facts, asOf: tw.asOf, a: fa, years: tw.shiftedYears } : null;
}
let showDraftCompare = false;
function claimSrcLabel(src) { return s(`cl.src.${src}`); }
function claimCardHtml(cl, lineDiff = null) {
  const txnBadge = cl.txnIds.length ? `<span class="mono ap-claim-ref">${esc(cl.txnIds.join(", "))}</span>` : "";
  const srcs = cl.sources.length ? cl.sources.map((x) => `<span class="ws-src">${esc(claimSrcLabel(x))}</span>`).join("") : `<span class="hint">${esc(s("cl.none"))}</span>`;
  const verChip = cl.verificationLevel === "corroborated" || cl.verificationLevel === "user_confirmed_only"
    ? `<span class="chip">${esc(s(`cl.ver.${cl.verificationLevel}`))}</span>` : "";
  const refs = cl.recordRefs?.length ? `<p class="ap-claim-meta"><b>${esc(s("cl.refs"))}:</b> <span class="mono">${esc(cl.recordRefs.join(", "))}</span></p>` : "";
  const superseded = cl.supersededSources.length
    ? `<p class="ap-claim-meta"><b>${esc(s("cl.superseded"))}:</b> ${cl.supersededSources.map((x) => esc(claimSrcLabel(x))).join(", ")}</p>` : "";
  const conflicts = cl.conflicts.length
    ? `<div class="ap-claim-conflict"><b>${esc(s("cl.conflicts"))}:</b> ${cl.conflicts.map((c) => `${esc(fieldName(c.field))} (${c.values.map(esc).join(" / ")})`).join(" · ")}</div>` : "";
  const cite = cl.cite ? `<small class="ws-cite">${esc(cl.cite)}</small>` : "";
  const fileNote = cl.fileNote ? `<p class="hint">${esc(cl.fileNote)}</p>` : "";
  const authNote = cl.authenticityNote ? `<p class="hint">${esc(cl.authenticityNote)}</p>` : "";
  const editedChanged = lineDiff?.hasEdits && cl.statement && !lineDiff.unchangedGenerated.includes(cl.statement.trim());
  return `<details class="ap-claim claim-${esc(cl.status)}" data-claim-id="${esc(cl.id)}" data-claim-status="${esc(cl.status)}">
    <summary class="ap-claim-sum">
      <div class="ap-claim-head"><b>${esc(cl.factLabel)}</b>${txnBadge}<span class="ap-claim-val num">${esc(cl.value)}</span></div>
      <div class="ap-claim-chips"><span class="chip">${esc(s(`cl.kind.${cl.kind}`))}</span><span class="ws-status cl-st-${esc(cl.status)}">${esc(s(`cl.st.${cl.status}`))}</span></div>
    </summary>
    <div class="ap-claim-body">
      ${editedChanged ? `<p class="notice notice-amber">${esc(s("ap.editedStmt"))}</p>` : ""}
      <p class="ap-claim-stmt"><b>${esc(s("cl.stmt"))}:</b> ${esc(cl.statement)}</p>
      <p><b>${esc(s("cl.why"))}:</b> ${esc(cl.why)}</p>
      <div class="ap-claim-srcs"><b>${esc(s("cl.sources"))}:</b> ${srcs} ${verChip} <span class="hint">(${esc(s("cl.prov"))}: ${esc(claimSrcLabel(cl.provenance))})</span></div>
      ${refs}${superseded}${conflicts}${fileNote}${authNote}
      <p><b>${esc(s("cl.check"))}:</b> ${esc(cl.correctionHint)}</p>
      ${cite}
      ${cl.fixModule ? `<div class="ap-claim-act"><button type="button" class="btn btn-quiet ws-mini" data-fix-module="${esc(cl.fixModule)}">${esc(s(`cl.fix.${cl.fixModule}`))}</button></div>` : ""}
    </div>
  </details>`;
}
// The engine writes deadline and gap labels in English only; a Hindi letter needs them in Hindi.
const letterAssessment = (a) => ({ ...a, deadlines: a.deadlines.map((x) => ({ ...x, label: ctx.trDeadline(x) })), gaps: a.gaps.map((g) => ({ ...g, message: ctx.trGap(g) })) });
function renderAppeals(panel, d) {
  const fut = !W.compensationClaim(d.a) ? future2027(d.a) : null;
  const whatIf = draftKind === "compensation" && fut;
  const draft = whatIf
    ? W.buildDraft("compensation", { model: { ...model, facts: fut.facts }, assessment: fut.a, contradictions: [], lang: lang(), today: today() })
    : W.buildDraft(draftKind, { model, assessment: letterAssessment(d.a), contradictions: d.contradictions, lang: lang(), today: today(), bankReply: d.reply });
  const edited = model.drafts[draftKind];
  const meta = model.draftMeta?.[draftKind];
  const genSig = W.draftSignature(draft.text);
  const isOutdated = edited !== undefined && (meta?.outdated === true || (meta?.baseSig ? meta.baseSig !== genSig : edited !== draft.text));
  const lineDiff = edited !== undefined ? W.compareDraftLines(draft.text, edited) : null;
  const text = edited ?? draft.text;
  const claims = draft.claims ?? [];
  const confirmedCount = claims.filter((c) => c.status === "user_confirmed").length;
  const reviewCount = claims.length - confirmedCount;
  const kinds = ["complaint", "reasons", "rejection", "ombudsman", ...(W.compensationClaim(d.a) || fut || draftKind === "compensation" ? ["compensation"] : [])];
  panel.innerHTML = moduleHead(s("ap.title"), s("ap.lede")) + `
    <div class="mode-tabs ap-tabs" role="tablist">${kinds.map((k) => `<button type="button" role="tab" data-kind="${k}" class="${k === draftKind ? "active" : ""}" aria-selected="${k === draftKind}">${esc(s(`ap.${k}`))}</button>`).join("")}</div>
    <div class="ap-layout">
      <div class="ap-doc"><div class="ap-status ${draft.appropriate && !whatIf ? "ok" : "wait"}">${esc(whatIf ? s("ap.whatIfTag") : draft.appropriate ? s("ap.ready") : s(`ap.reason.${draft.reason}`))}${edited !== undefined ? ` · <em>${esc(s("ap.edited"))}</em>` : ""}</div>
        ${whatIf ? `<p class="notice notice-whatif"><span class="whatif-tag">${esc(s("ap.whatIfTag"))}</span><br>${esc(s("ap.whatIf"))}</p>` : ""}
        ${isOutdated ? `<div class="notice notice-amber ap-outdated" id="apOutdated"><p>${esc(s("ap.outdated"))}</p><div class="buttons"><button type="button" class="btn btn-secondary ws-mini" id="apCompareBtn" data-safe="1">${esc(s(showDraftCompare ? "ap.compareHide" : "ap.compareOpen"))}</button><button type="button" class="btn btn-quiet ws-mini" id="apKeepEdits">${esc(s("ap.keepEdits"))}</button></div></div>` : ""}
        ${edited !== undefined && !isOutdated ? `<div class="ap-edit-bar"><span class="hint">${esc(s("ap.lineDiff", { kept: lineDiff.unchangedGenerated.length, changed: lineDiff.changedOrRemovedGenerated.length, added: lineDiff.userAddedLines.length }))}</span><button type="button" class="btn btn-quiet ws-mini" id="apCompareBtn" data-safe="1">${esc(s(showDraftCompare ? "ap.compareHide" : "ap.compareOpen"))}</button></div>` : ""}
        ${showDraftCompare && edited !== undefined ? `<div class="ap-compare" id="apCompareBox"><p class="hint">${esc(s("ap.lineDiff", { kept: lineDiff.unchangedGenerated.length, changed: lineDiff.changedOrRemovedGenerated.length, added: lineDiff.userAddedLines.length }))}</p><pre class="ap-compare-text">${esc(draft.text)}</pre></div>` : ""}
        ${d.contradictions.length ? `<p class="notice notice-amber">${esc(s("ap.disputedWarn"))}</p>` : ""}
        <label class="sr-only" for="draftText">${esc(s(`ap.${draftKind}`))}</label>
        <textarea id="draftText" class="ap-text" rows="24" spellcheck="true">${esc(text)}</textarea>
        <section class="ws-block ap-claims" id="claimTraceability" aria-labelledby="claimsTitle">
          <div class="ws-block-head"><h3 id="claimsTitle">${esc(s("cl.title"))}</h3><p class="hint">${esc(s("cl.lede"))}</p></div>
          ${edited !== undefined ? `<p class="notice notice-amber" id="apEditedTraceNotice">${esc(s("ap.editedNotice"))}</p>` : ""}
          <div class="ap-claim-list">${claims.map((cl) => claimCardHtml(cl, lineDiff)).join("")}</div>
        </section></div>
      <aside class="ap-side"><div class="buttons stack">
        <button type="button" class="btn btn-primary" id="apCopy" data-safe="1">${esc(s("ap.copy"))}</button>
        <button type="button" class="btn btn-secondary" id="apDownload" data-safe="1">${esc(s("ap.download"))}</button>
        <button type="button" class="btn btn-secondary" id="apPrint" data-safe="1">${esc(s("ap.print"))}</button>
        <button type="button" class="btn btn-quiet" id="apRegen">${esc(s("ap.regenerate"))}</button>
        <button type="button" class="btn btn-quiet" id="apSent">${esc(s("ap.sent"))}</button></div>
        <p class="ap-claim-tally">${esc(s("cl.summary", { c: confirmedCount, n: reviewCount }))}</p>
        <details class="ws-disclose ap-sources"><summary><span>${esc(s("ap.cites"))}</span><small>${draft.citations.length}</small></summary><div class="ws-disclose-body"><ul class="ap-cites">${draft.citations.map((c) => `<li>${esc(c)}</li>`).join("") || "<li>—</li>"}</ul></div></details></aside>
    </div>`;
  $$("[data-kind]", panel).forEach((b) => b.addEventListener("click", () => { draftKind = b.dataset.kind; showDraftCompare = false; render(); }));
  $$("[data-fix-module]", panel).forEach((b) => b.addEventListener("click", () => go(b.dataset.fixModule)));
  $("#apCompareBtn")?.addEventListener("click", () => { showDraftCompare = !showDraftCompare; render(); });
  $("#apKeepEdits")?.addEventListener("click", () => {
    const draftMeta = { ...(model.draftMeta ?? {}), [draftKind]: { baseSig: genSig, outdated: false, updatedAt: nowIso() } };
    update({ ...model, draftMeta });
  });
  let timer = null;
  $("#draftText").addEventListener("input", (e) => {
    clearTimeout(timer);
    const v = e.target.value.slice(0, 8000);
    timer = setTimeout(() => {
      const draftMeta = { ...(model.draftMeta ?? {}), [draftKind]: { baseSig: genSig, outdated: false, updatedAt: nowIso() } };
      model = { ...model, drafts: { ...model.drafts, [draftKind]: v }, draftMeta };
      persist();
    }, 600);
  });
  $("#apCopy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#draftText").value); flash(s("ap.copied")); } catch { $("#draftText").select(); } });
  $("#apDownload").addEventListener("click", () => download(`wapas-${draftKind}.txt`, $("#draftText").value, "text/plain"));
  $("#apPrint").addEventListener("click", () => printText($("#draftText").value));
  $("#apRegen").addEventListener("click", () => {
    const drafts = { ...model.drafts }; delete drafts[draftKind];
    const draftMeta = { ...(model.draftMeta ?? {}) }; delete draftMeta[draftKind];
    showDraftCompare = false;
    update({ ...model, drafts, draftMeta });
  });
  const doneId = { complaint: "written_complaint", reasons: "request_reasons", rejection: "respond_rejection", ombudsman: "ombudsman", compensation: "claim_compensation" }[draftKind];
  $("#apSent").addEventListener("click", () => { update({ ...model, done: { ...model.done, [doneId]: today() } }); flash(s("ap.sentDone")); });
}
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function printText(text) {
  const box = $("#printArea");
  box.textContent = text;
  document.body.classList.add("printing-doc");
  const done = () => { document.body.classList.remove("printing-doc"); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 1500);
}

/* ───────────── deadlines ───────────── */
function renderDeadlines(panel, d) {
  const dated = d.a.deadlines.filter((x) => x.dueDate).sort((x, y) => x.dueDate.localeCompare(y.dueDate));
  const pendingEv = d.a.deadlines.filter((x) => !x.dueDate);
  panel.innerHTML = moduleHead(s("dlm.title"), s("dlm.lede"), `<button type="button" class="btn btn-secondary" id="downloadIcs" data-safe="1" ${dated.length ? "" : "disabled"}>${esc(s("dlm.ics"))}</button>`) + `
    ${dated.length ? `<ol class="dl-list">${dated.map((x) => { const n = daysBetween(today(), x.dueDate); return `<li class="dl-${x.state}"><div class="dl-date"><b>${esc(fmtDate(x.dueDate))}</b><small>${esc(n >= 0 ? s("st.left", { n }) : s("st.overdue", { n: -n }))}</small></div><div class="dl-body"><b>${esc(ctx.trDeadline(x))}</b>${regimeChip(x.regime)}${x.approximate ? `<span class="chip">${esc(s("st.approx"))}</span>` : ""}<small class="ws-cite">${esc(x.cite)}</small></div>${dlChip(x.state)}</li>`; }).join("")}</ol>` : `<p class="hint">${esc(s("dlm.none"))}</p>`}
    ${pendingEv.length ? `<ul class="dl-pending">${pendingEv.map((x) => `<li>${dlChip(x.state)} ${esc(ctx.trDeadline(x))}</li>`).join("")}</ul>` : ""}
    <p class="ws-fine">${esc(s("dlm.email"))}</p>`;
  $("#downloadIcs").addEventListener("click", () => {
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wapas//Case//EN"];
    dated.forEach((x, i) => lines.push("BEGIN:VEVENT", `UID:wapas-${i}-${x.id}@local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${x.dueDate.replace(/-/g, "")}`, `SUMMARY:${ctx.trDeadline(x).replace(/[,;]/g, "\\$&")}`, "END:VEVENT"));
    lines.push("END:VCALENDAR");
    download("wapas-reminders.ics", lines.join("\r\n"), "text/calendar");
  });
}

/* ───────────── family assist ───────────── */
function renderFamily(panel) {
  let body;
  if (readOnly()) body = `<p class="notice">${esc(s("fm.helperView"))}</p>`;
  else if (!saved) body = `<p class="notice notice-amber">${esc(s("fm.needSave"))}</p><button type="button" class="btn btn-primary" id="fmSave">${esc(s("save.button"))}</button><p class="ws-fine">${esc(s("save.hint"))}</p>`;
  else body = `<p>${esc(s("fm.scope"))}</p><div class="buttons"><button type="button" class="btn btn-primary" id="fmCreate">${esc(s("fm.create"))}</button><button type="button" class="btn btn-secondary" id="fmRevoke">${esc(s("fm.revoke"))}</button></div>
    ${lastHelperUrl ? `<div class="fm-link"><label class="form-field"><span>${esc(s("fm.link"))}</span><input id="fmUrl" readonly value="${esc(lastHelperUrl)}"></label><button type="button" class="btn btn-secondary ws-mini" id="fmCopy">${esc(s("ap.copy"))}</button>${navigator.share ? `<button type="button" class="btn btn-secondary ws-mini" id="fmShare">${esc(s("fm.share"))}</button>` : ""}</div>` : ""}
    <p class="ws-fine" id="fmMsg" role="status"></p>`;
  panel.innerHTML = moduleHead(s("fm.title"), s("fm.lede")) + `<section class="ws-block fm-block">${body}</section>`;
  $("#fmSave")?.addEventListener("click", () => void saveCase());
  $("#fmCreate")?.addEventListener("click", async () => {
    try {
      const out = await api(`cases/${encodeURIComponent(saved.caseId)}/helpers`, "POST", { scope: "read" });
      const hash = out.helper_url.slice(out.helper_url.indexOf("#"));
      lastHelperUrl = `${location.origin}${location.pathname}${hash}`;
      render();
    } catch { $("#fmMsg").textContent = s("fm.error"); }
  });
  $("#fmRevoke")?.addEventListener("click", async () => {
    try { await api(`cases/${encodeURIComponent(saved.caseId)}/helpers`, "DELETE"); lastHelperUrl = null; render(); flash(s("fm.revoked")); }
    catch { $("#fmMsg").textContent = s("fm.error"); }
  });
  // The phone's own share sheet (WhatsApp, SMS…): the one-time link goes straight to the chosen app,
  // never into a URL query string on a web request.
  $("#fmShare")?.addEventListener("click", async () => { try { await navigator.share({ title: "Wapas", text: s("fm.shareText"), url: $("#fmUrl").value }); } catch { /* dismissed */ } });
  $("#fmCopy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#fmUrl").value); flash(s("ap.copied")); } catch { $("#fmUrl").select(); } });
}

/* ───────────── packet ───────────── */
async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function packetText(d) {
  const L = (en, hi) => (lang() === "hi" ? hi : en);
  const f = model.facts;
  const line = "─".repeat(48);
  const out = [];
  out.push(L("WAPAS CASE PACKET", "वापस केस पैकेट"), line);
  if (model.synthetic) out.push(L("SYNTHETIC DEMO CASE — NOT REAL DATA", "सिंथेटिक डेमो केस — असली डेटा नहीं"), "");
  out.push(`${L("Prepared", "तैयार")}: ${fmtWhen(nowIso())}`, "");
  out.push(L("1. TRANSACTIONS", "1. लेनदेन"));
  d.inv.rows.forEach((r, i) => out.push(`  ${i + 1}. ${r.txn.id} · ${fmtWhen(r.txn.occurredAt)} · ${money(r.txn.amountPaise)} · ${s(`regime.${r.regime}`)}${r.payee ? ` · ${r.payee}` : ""}`));
  out.push(`  ${s("money.total")}: ${money(d.inv.totalPaise)} · ${s("money.recovered")}: ${money(d.inv.recoveredPaise)} · ${s("money.outstanding")}: ${money(d.inv.outstandingPaise)}`, "");
  out.push(L("2. REPORTS", "2. रिपोर्ट"));
  out.push(`  ${fieldName("reportedToNcrpAt")}: ${fmtWhen(f.reportedToNcrpAt)}${f.ncrpAckNumber ? ` · ${f.ncrpAckNumber}` : ""}`);
  out.push(`  ${fieldName("reportedToBankAt")}: ${fmtWhen(f.reportedToBankAt)}`);
  if (f.bankRespondedAt) out.push(`  ${fieldName("bankRespondedAt")}: ${fmtWhen(f.bankRespondedAt)}`);
  out.push("", L("3. ASSESSMENT (rules engine; the bank decides)", "3. आकलन (नियम इंजन; निर्णय बैंक का)"));
  d.a.pathways.forEach((p) => out.push(`  • ${pathName(p)} — ${s(`status.${p.status}`)}${p.amountPaise !== undefined ? ` — ${money(p.amountPaise)}` : ""}${d.disputedPaths.has(p.id) ? ` — ${s("ov.disputed")}` : ""}`, `    ${p.cite}`));
  out.push("", L("4. DEADLINES", "4. समय सीमाएँ"));
  d.a.deadlines.filter((x) => x.dueDate).forEach((x) => out.push(`  • ${x.dueDate} — ${ctx.trDeadline(x)} (${s(`dl.${x.state}`)}${x.approximate ? `, ${s("st.approx")}` : ""})`));
  out.push("", L("5. EVIDENCE AND SOURCES", "5. सबूत और स्रोत"));
  Object.entries(model.provenance).forEach(([k, v]) => { const [scope, field] = k.split(":"); out.push(`  • ${fieldName(field)}${scope === "case" ? "" : ` (${scope})`} ← ${srcLabel(v)}`); });
  model.files.forEach((x) => out.push(`  • ${x.name} · SHA-256 ${x.sha256}`));
  if (d.contradictions.length) {
    out.push("", L("6. UNRESOLVED DISAGREEMENTS", "6. अनसुलझी असहमतियाँ"));
    d.contradictions.forEach((c) => out.push(`  • ${fieldName(c.field)}${c.txnId ? ` (${c.txnId})` : ""}: ${c.values.map((v) => `${fmtValue(c.field, v.value)} [${v.sources.map(srcLabel).join(", ")}]`).join(" vs ")}`));
  }
  out.push("", L("7. CHANGE HISTORY", "7. बदलाव का इतिहास"));
  model.history.forEach((h) => out.push(`  • ${fmtWhen(h.at)} — ${s(`reason.${h.reason}`)}${h.detail ? ` (${detailText(h)})` : ""}`));
  out.push("", line, L("Prepared with Wapas from facts the user confirmed. Not legal advice; no refund is guaranteed.", "उपयोगकर्ता द्वारा पुष्टि किए तथ्यों से Wapas के साथ तैयार। यह कानूनी सलाह नहीं है; वापसी की गारंटी नहीं।"));
  return out.join("\n");
}
function renderPacket(panel, d) {
  const text = packetText(d);
  panel.innerHTML = moduleHead(s("pk.title"), s("pk.lede")) + `
    <div class="packet-layout"><div class="card panel packet-sheet generating" id="packetPreview"><pre class="packet" id="packetText"></pre></div>
    <aside class="packet-side card panel panel-pad"><p class="margin-note">${esc(s("pk.notice"))}</p>
      <div class="buttons stack"><button class="btn btn-primary" id="printPacket" type="button" data-safe="1">${esc(s("pk.print"))}</button><button class="btn btn-secondary" id="downloadPacket" type="button" data-safe="1">${esc(s("pk.download"))}</button></div>
      <p class="stamp" id="hashInfo"></p></aside></div>`;
  $("#packetText").textContent = text;
  setTimeout(() => $("#packetPreview")?.classList.remove("generating"), 340);
  void sha256(JSON.stringify(model.facts)).then((hex) => { const el = $("#hashInfo"); if (el) { el.textContent = `${s("pk.fingerprint")}: ${hex.slice(0, 12)}…`; el.title = `SHA-256 ${hex}`; } });
  $("#printPacket").addEventListener("click", () => printText(text));
  $("#downloadPacket").addEventListener("click", () => download("wapas-case-packet.txt", text, "text/plain"));
}
