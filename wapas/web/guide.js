// Guided recovery screen. All decisions come from engine/guide.ts (deterministic) and the
// engine itself; this file renders the plan, the current question and the recovery home.
import * as G from "./engine/guide.js";
import { waitingCost, twinFacts } from "./engine/workspace.js";
import { continueFromGuide, actionTitle, actionDesc } from "./workspace.js?v=showcase1";

const KEY = "wapas-guide";          // sessionStorage: this tab only
let ctx = null;                     // { t, lang, show, trDeadline }
let state = null;
let sub = null;                     // "yes" / "more" while a follow-up field is open
let error = null;
let note = null;

const S = {
  "g.placeholder": ["For example: I lost 10k yesterday on UPI", "उदाहरण: कल UPI पर मेरे 10 हज़ार चले गए"],
  "g.label": ["What happened?", "क्या हुआ?"],
  "g.examples": ["Or tap one", "या किसी पर टैप करें"],
  "g.start": ["Get my plan", "मेरी योजना दिखाएँ"],
  "g.form": ["Prefer a form? Enter the details yourself", "फ़ॉर्म पसंद है? ख़ुद विवरण भरें"],
  "g.limits": ["Wapas looks for an amount, a date and what happened. You check everything it reads.", "Wapas रकम, तारीख और घटना पहचानता है। जो भी पढ़ता है, आप जाँचते हैं।"],
  "g.you": ["You wrote", "आपने लिखा"],
  "g.restart": ["Start again", "फिर से शुरू करें"],
  "g.call1930": ["Call 1930", "1930 पर कॉल करें"],
  "g.intent.lost_money": ["You lost money to a scam.", "ठगी में आपके पैसे गए।"],
  "g.intent.unauthorised_debit": ["Money left your account without your permission.", "आपकी अनुमति के बिना खाते से पैसे गए।"],
  "g.intent.bank_rejected": ["Your bank turned down your complaint.", "बैंक ने आपकी शिकायत ठुकरा दी।"],
  "g.intent.paid_scammer": ["You sent money to a scammer.", "आपने ठग को पैसे भेजे।"],
  "g.intent.partial_recovery": ["Only part of your money came back.", "पैसे का कुछ ही हिस्सा वापस आया।"],
  "g.intent.unknown": ["We will ask a few short questions.", "हम कुछ छोटे सवाल पूछेंगे।"],
  "g.now": ["Do this now", "अभी यह करें"],
  "g.soFar": ["Plan so far — it updates as you answer.", "अब तक की योजना — जवाबों के साथ बदलती है।"],
  "g.needs.amount": ["the amount", "रकम"], "g.needs.when": ["when it happened", "कब हुआ"],
  "g.missing": ["Still needed for your rights and deadlines: {list}.", "आपके अधिकार और समय-सीमा के लिए अभी चाहिए: {list}।"],
  "g.confirm": ["Please confirm below: {list}. Deadlines use only what you confirm.", "नीचे पुष्टि करें: {list}। समय-सीमा केवल आपकी पुष्टि से गिनी जाती है।"],
  "g.alsoNow": ["Also do now: {a}", "यह भी अभी करें: {a}"],
  "g.alsoBy": ["{a}, by {d}", "{a}, {d} तक"],
  "g.final": ["Based on what you confirmed. The bank makes the final decision.", "आपकी पुष्टि पर आधारित। अंतिम फ़ैसला बैंक करता है।"],
  "g.disputed": ["{n} detail(s) differ from what you wrote. Fix them before sending any complaint.", "{n} विवरण आपके लिखे से अलग हैं। शिकायत भेजने से पहले ठीक करें।"],
  "g.report": ["Report online", "ऑनलाइन रिपोर्ट करें"],
  "g.progress": ["Question {n} of {m}", "सवाल {n} / {m}"],
  "g.back": ["Back", "पीछे"],
  "g.save": ["Save", "सहेजें"],
  "g.right": ["Yes, that's right", "हाँ, सही है"],
  "g.or": ["Or enter it yourself", "या ख़ुद भरें"],
  "g.read": ["You wrote {v}", "आपने लिखा {v}"],
  "g.choices": ["You mentioned more than one amount. Which one was taken? If there were several payments, pick one — you can add the others later.", "आपने एक से ज़्यादा रकम लिखी। कौन-सी गई? कई भुगतान थे तो एक चुनें — बाकी बाद में जोड़ सकते हैं।"],
  "g.addTime": ["You wrote {v}. Add the time — deadlines count from it.", "आपने {v} लिखा। समय जोड़ें — समय-सीमा उसी से गिनी जाती है।"],
  "g.dontRemember": ["I don't remember", "याद नहीं"],
  "g.suggested": ["Matches what you wrote", "आपके लिखे से मेल खाता है"],
  "g.yes": ["Yes", "हाँ"], "g.notYet": ["Not yet", "अभी नहीं"], "g.no": ["No", "नहीं"], "g.unsure": ["Not sure", "पता नहीं"],
  "g.q.ncrp": ["Have you reported it to 1930 or cybercrime.gov.in?", "क्या आपने 1930 या cybercrime.gov.in पर रिपोर्ट की?"],
  "g.w.ncrp": ["A quick report can freeze the money before it moves on.", "जल्दी रिपोर्ट से पैसा आगे जाने से पहले फ्रीज़ हो सकता है।"],
  "g.q.bank": ["Have you told your bank?", "क्या आपने बैंक को बताया?"],
  "g.w.bank": ["How fast the bank was told can decide how much of the loss is yours.", "बैंक को कितनी जल्दी बताया, इससे तय हो सकता है कि नुकसान कितना आपका है।"],
  "g.q.amount": ["How much money was taken?", "कितने पैसे गए?"],
  "g.w.amount": ["Limits on your loss depend on the amount.", "आपके नुकसान की सीमा रकम पर निर्भर है।"],
  "g.q.when": ["When was the money taken?", "पैसे कब गए?"],
  "g.w.when": ["Deadlines count from this time. Your bank SMS or UPI app history shows it.", "समय-सीमा इसी समय से गिनी जाती है। बैंक SMS या UPI ऐप की हिस्ट्री में दिखता है।"],
  "g.q.how": ["How did the money go?", "पैसे कैसे गए?"],
  "g.w.how": ["Tell us what happened, not whose fault it was — the bank decides that.", "बताइए क्या हुआ, गलती किसकी थी यह नहीं — वह बैंक तय करता है।"],
  "g.otp": ["Wapas never asks for your OTP, PIN or password. Never share them with anyone.", "Wapas कभी आपका OTP, PIN या पासवर्ड नहीं माँगता। इन्हें किसी से साझा न करें।"],
  "g.how.paid_myself": ["I made the payment or approved a request myself", "भुगतान या रिक्वेस्ट मैंने ख़ुद मंज़ूर की"],
  "g.how.forced": ["I was threatened or forced to pay (e.g. fake police, 'digital arrest')", "मुझे डरा-धमकाकर पैसे भिजवाए गए (जैसे नकली पुलिस, 'डिजिटल अरेस्ट')"],
  "g.how.shared_otp": ["I shared an OTP or PIN with someone", "मैंने किसी को OTP या PIN बताया"],
  "g.how.without_me": ["It went without me doing or sharing anything", "मेरे कुछ किए या बताए बिना गया"],
  "g.how.bank_error": ["The bank's app or system made an error", "बैंक के ऐप या सिस्टम में गड़बड़ी"],
  "g.how.unsure": ["I'm not sure", "पता नहीं"],
  "g.q.recovered": ["How much has come back so far?", "अब तक कितना वापस आया?"],
  "g.w.recovered": ["We plan the next step for the money still missing.", "बचे हुए पैसे के लिए अगला कदम तय करते हैं।"],
  "g.q.bankName": ["Which bank is the account with?", "खाता किस बैंक में है?"],
  "g.w.bankName": ["So we can point you to the right rules and helpline.", "ताकि सही नियम और हेल्पलाइन बता सकें।"],
  "g.bank.sbi": ["SBI", "SBI"], "g.bank.hdfc": ["HDFC Bank", "HDFC बैंक"], "g.bank.icici": ["ICICI Bank", "ICICI बैंक"],
  "g.bank.axis": ["Axis Bank", "एक्सिस बैंक"], "g.bank.kotak": ["Kotak", "कोटक"], "g.bank.pnb": ["PNB", "PNB"],
  "g.bank.bob": ["Bank of Baroda", "बैंक ऑफ़ बड़ौदा"], "g.bank.canara": ["Canara Bank", "केनरा बैंक"], "g.bank.union": ["Union Bank", "यूनियन बैंक"],
  "g.bank.payments_bank": ["Paytm / Airtel / India Post Payments Bank", "Paytm / Airtel / इंडिया पोस्ट पेमेंट्स बैंक"],
  "g.bank.other": ["Another bank / not sure", "कोई और बैंक / पता नहीं"],
  "g.q.accountType": ["Which account was it?", "कौन-सा खाता था?"],
  "g.w.accountType": ["The account type sets the cap on your share of the loss.", "खाते के प्रकार से आपके नुकसान की सीमा तय होती है।"],
  "g.moreAccounts": ["Another type of account", "कोई और खाता"],
  "g.q.holderType": ["Who holds the account?", "खाता किसके नाम है?"],
  "g.w.holderType": ["The 2027 compensation is for individuals.", "2027 का मुआवज़ा व्यक्तियों के लिए है।"],
  "g.q.compensationUsedBefore": ["Have you claimed the 2027 compensation before?", "क्या आपने पहले 2027 का मुआवज़ा लिया है?"],
  "g.w.compensationUsedBefore": ["It can be claimed once in a lifetime.", "यह जीवन में एक बार ही मिलता है।"],
  "g.when": ["Date and time", "तारीख और समय"],
  "g.reportedWhen": ["When did you report it? (date and time)", "आपने कब रिपोर्ट किया? (तारीख और समय)"],
  "g.ack": ["Acknowledgement number (14 digits, optional)", "पावती संख्या (14 अंक, वैकल्पिक)"],
  "g.amountLabel": ["Amount (₹)", "रकम (₹)"],
  "g.err.invalid": ["Please check this answer.", "कृपया यह जवाब जाँचें।"],
  "g.err.future": ["That time is in the future.", "यह समय भविष्य में है।"],
  "g.err.before_txn": ["That is before the money was taken.", "यह पैसे जाने से पहले का समय है।"],
  "g.err.after_report": ["That is after you reported it. Please check both times.", "यह आपकी रिपोर्ट के बाद का समय है। दोनों समय जाँचें।"],
  "g.err.ack_format": ["The acknowledgement number has 14 digits.", "पावती संख्या 14 अंकों की होती है।"],
  "g.err.needs_time": ["Please add the time.", "कृपया समय जोड़ें।"],
  "g.err.too_large": ["That amount is too large here. Please check it.", "यह रकम यहाँ बहुत बड़ी है। कृपया जाँचें।"],
  "g.home": ["Your recovery", "आपकी रिकवरी"],
  "g.lost": ["Money taken", "गई रकम"], "g.back_": ["Came back", "वापस आया"],
  "g.todo": ["Also on your list", "आपकी सूची में और"],
  "g.waiting": ["waiting for the bank", "बैंक का इंतज़ार"],
  "g.dates": ["Important dates", "ज़रूरी तारीखें"],
  "g.d.report_bank": ["Tell your bank by this date", "इस तारीख तक बैंक को बताएँ"],
  "g.d.report_ncrp": ["Report to 1930 by this date", "इस तारीख तक 1930 पर रिपोर्ट करें"],
  "g.d.limited_window": ["After this, more of the loss can fall on you", "इसके बाद नुकसान का बड़ा हिस्सा आप पर आ सकता है"],
  "g.d.shadow_reversal": ["The bank should put the money back in your account for now (pending its decision)", "बैंक को फ़िलहाल पैसा आपके खाते में लौटाना चाहिए (फ़ैसले तक)"],
  "g.d.cc_shadow_reversal": ["The bank should hold the disputed card amount for now", "बैंक को फ़िलहाल विवादित कार्ड रकम रोकनी चाहिए"],
  "g.d.resolution": ["The bank should finish your complaint", "बैंक को आपकी शिकायत निपटानी चाहिए"],
  "g.d.bank_response": ["The bank should reply to you", "बैंक को आपको जवाब देना चाहिए"],
  "g.noDates": ["Dates appear once we know when the money was taken.", "पैसे कब गए, यह पता होने पर तारीखें दिखेंगी।"],
  "g.findDate": ["Find when it happened", "कब हुआ, यह पता करें"],
  "g.findDateHow": ["Open your bank SMS or the UPI app's history. Every deadline counts from that time.", "बैंक SMS या UPI ऐप की हिस्ट्री देखें। हर समय-सीमा उसी समय से गिनी जाती है।"],
  "g.addDate": ["Add the date", "तारीख जोड़ें"],
  "g.update": ["Something new?", "कुछ नया हुआ?"],
  "g.u.ncrp": ["I reported to 1930", "मैंने 1930 पर रिपोर्ट की"],
  "g.u.bank": ["I told my bank", "मैंने बैंक को बताया"],
  "g.u.recovered": ["I got some money back", "कुछ पैसे वापस मिले"],
  "g.u.reply": ["The bank replied", "बैंक ने जवाब दिया"],
  "g.u.evidence": ["I have a screenshot or SMS", "मेरे पास स्क्रीनशॉट या SMS है"],
  "g.u.txn": ["Another payment was taken", "एक और भुगतान गया"],
  "g.u.letter": ["Prepare a complaint letter", "शिकायत पत्र तैयार करें"],
  "g.needCase": ["Add the amount and when it happened first.", "पहले रकम और समय जोड़ें।"],
  "g.more": ["More tools", "और टूल"],
  "g.known": ["What you told us", "आपने क्या बताया"],
  "g.src.text": ["from your words", "आपके शब्दों से"], "g.src.manual": ["you entered", "आपने भरा"],
  "g.src.disputed": ["differs from what you wrote", "आपके लिखे से अलग"], "g.src.proposed": ["read, not confirmed", "पढ़ा, पुष्टि नहीं"],
  "g.unknownDate": ["not known yet", "अभी पता नहीं"],
  "g.mic": ["Speak", "बोलकर बताएँ"],
  "g.micStop": ["Stop", "रोकें"],
  "g.micListening": ["Listening… speak in Hindi or English. Your browser turns speech into text; you can edit it.", "सुन रहे हैं… हिंदी या अंग्रेज़ी में बोलें। आपका ब्राउज़र बोली को टेक्स्ट में बदलता है; आप उसे बदल सकते हैं।"],
  "g.micError": ["Voice did not work here. Please type instead.", "यहाँ आवाज़ काम नहीं कर रही। कृपया लिखें।"],
  "g.listen": ["Read this step aloud", "यह कदम पढ़कर सुनाएँ"],
  "g.listenAll": ["Read this step and the call script aloud", "यह कदम और कॉल में क्या कहना है, पढ़कर सुनाएँ"],
  "g.stopListen": ["Stop reading", "पढ़ना रोकें"],
  "g.reading": ["Reading what you wrote…", "आपका लिखा पढ़ रहे हैं…"],
  "g.aiRead": ["Some details ({list}) were read by Amazon Nova on AWS. AI only reads — the rules decide, and you confirm every value.", "कुछ विवरण ({list}) AWS पर Amazon Nova ने पढ़े। AI सिर्फ़ पढ़ता है — फ़ैसला नियम करते हैं, और हर मान आप पुष्टि करते हैं।"],
  "g.aiOptIn": ["Optional: let Amazon Nova on AWS read this statement to suggest missing details. Rules-only is the default; do not include passwords, OTPs or PINs.", "वैकल्पिक: छूटी जानकारी सुझाने के लिए AWS पर Amazon Nova को यह विवरण पढ़ने दें। डिफ़ॉल्ट केवल नियम हैं; पासवर्ड, OTP या PIN न लिखें।"],
  "g.ai.amount": ["amount", "रकम"], "g.ai.when": ["date", "तारीख"], "g.ai.bankName": ["bank", "बैंक"], "g.ai.how": ["how it happened", "कैसे हुआ"], "g.ai.debits": ["number of debits", "डेबिट की संख्या"],
  "g.debits": ["You mentioned {n} debits. Wapas plans one payment at a time — after this one, add the others with “Another payment was taken”.", "आपने {n} डेबिट बताए। Wapas एक बार में एक भुगतान देखता है — इसके बाद बाकी “एक और भुगतान गया” से जोड़ें।"],
  "g.src.ai": ["read by AI, not confirmed", "AI ने पढ़ा, पुष्टि नहीं"],
  "g.wa": ["Send my plan on WhatsApp", "मेरी योजना WhatsApp पर भेजें"],
  "g.waHint": ["Share it with family or a trusted helper. Never share an OTP, PIN or password.", "परिवार या भरोसेमंद सहायक को भेजें। OTP, PIN या पासवर्ड कभी साझा न करें।"],
  "g.waTitle": ["My fraud recovery plan (from Wapas)", "मेरी फ्रॉड रिकवरी योजना (Wapas से)"],
  "g.waNext": ["Next step", "अगला कदम"],
  "g.waFoot": ["Wapas never asks for OTP/PIN. Emergency: call 1930 or cybercrime.gov.in", "Wapas कभी OTP/PIN नहीं माँगता। आपात स्थिति: 1930 पर कॉल करें या cybercrime.gov.in"],
  "g.daysLeft": ["{n} days left", "{n} दिन बाकी"],
  "g.dayLeft": ["1 day left", "1 दिन बाकी"],
  "g.today": ["Due today", "आज ही"],
  "g.nextDate": ["Next deadline", "अगली समय-सीमा"],
  "cs.title": ["What to say on the 1930 call", "1930 कॉल पर क्या बोलें"],
  "cs.open": ["“I want to report an online financial fraud.”", "“मुझे ऑनलाइन वित्तीय धोखाधड़ी की शिकायत करनी है।”"],
  "cs.amount": ["Money taken: {a}", "गई रकम: {a}"], "cs.when": ["When: {d}", "कब: {d}"],
  "cs.bank": ["My bank: {b}", "मेरा बैंक: {b}"], "cs.how": ["What happened: {h}", "क्या हुआ: {h}"],
  "cs.ready": ["Keep ready: the transaction ID (UTR) from the SMS, the number or UPI ID the money went to, and your account's last 4 digits.", "तैयार रखें: SMS से लेनदेन ID (UTR), जिस नंबर या UPI ID पर पैसा गया, और अपने खाते के आख़िरी 4 अंक।"],
  "cs.ack": ["Before you hang up: “Please give me the acknowledgement number.” Write it down. Wapas asks for it next.", "फ़ोन रखने से पहले: “कृपया मुझे पावती (acknowledgement) नंबर दीजिए।” इसे लिख लें। Wapas अगली बार यही पूछेगा।"],
  "cs.listen": ["Read it to me", "मुझे पढ़कर सुनाएँ"],
  "c.which": ["Which RBI rules?", "कौन-से RBI नियम?"],
  "c.what27": ["Same days, if the fraud happened on or after 1 Jan 2027.", "वही दिन, अगर धोखाधड़ी 1 जनवरी 2027 या उसके बाद होती।"],
  "c.title": ["What waiting costs you", "देर करने से आपका कितना नुकसान"],
  "c.lede": ["Try it with your numbers. Nothing leaves this page.", "अपने आँकड़ों से आज़माएँ। कुछ भी इस पेज से बाहर नहीं जाता।"],
  "c.amount": ["Money taken (₹)", "गई रकम (₹)"], "c.when": ["When", "कब"], "c.how": ["What happened", "क्या हुआ"],
  "c.d0": ["Today", "आज"], "c.d1": ["Yesterday", "कल"], "c.dn": ["{n} days ago", "{n} दिन पहले"],
  "c.h.none": ["Taken without my OTP or PIN", "मेरे OTP या PIN के बिना पैसे गए"],
  "c.h.otp": ["I shared an OTP or PIN", "मैंने OTP या PIN बताया"],
  "c.h.forced": ["I was threatened into paying", "डराकर पैसे भिजवाए गए ('डिजिटल अरेस्ट')"],
  "c.h.paid": ["I paid a fake seller myself", "मैंने खुद नकली विक्रेता को भुगतान किया"],
  "c.h.bank": ["The bank's app made an error", "बैंक के ऐप या सिस्टम की गलती"],
  "c.rulesNow": ["Rules today", "आज के नियम"], "c.rules27": ["From 1 Jan 2027", "1 जनवरी 2027 से"],
  "c.head": ["Report today: {a}", "आज रिपोर्ट करें: {a}"],
  "c.loss": ["Wait until {d} and you can lose {a}.", "{d} तक रुके तो {a} तक गँवा सकते हैं।"],
  "c.lossPolicy": ["From {d}, your bank's own policy decides.", "{d} से बैंक की अपनी नीति तय करेगी।"],
  "c.bank": ["A bank error is the bank's loss, whenever you report. Report it anyway, immediately.", "बैंक की गलती का नुकसान बैंक का है, आप कभी भी बताएँ। फिर भी तुरंत बताएँ।"],
  "c.paid": ["A payment you approved freely is not counted as a fraudulent transaction under the new RBI rules, so no amount is shown. Report to 1930 immediately: a quick report can freeze the money.", "खुद मर्ज़ी से किया भुगतान नए RBI नियमों में धोखाधड़ी लेन-देन नहीं गिना जाता, इसलिए कोई राशि नहीं दिखाई। तुरंत 1930 पर रिपोर्ट करें: जल्दी रिपोर्ट से पैसा फ्रीज़ हो सकता है।"],
  "c.custNow": ["Under today's rules the loss stays with you until you report, but every debit after you tell the bank is the bank's. From 1 Jan 2027 this changes: try the 2027 tab.", "आज के नियमों में रिपोर्ट करने तक नुकसान आपका है, पर बैंक को बताने के बाद का हर डेबिट बैंक का है। 1 जनवरी 2027 से यह बदलता है: 2027 टैब देखें।"],
  "c.late": ["The strongest window has already passed. Report today anyway: later debits and the bank's own policy still matter.", "सबसे मज़बूत समय निकल चुका है। फिर भी आज रिपोर्ट करें: आगे के डेबिट और बैंक की नीति अब भी मायने रखते हैं।"],
  "c.assume": ["Assumes a savings account, an individual, the bank's SMS when the money left, and no report yet. The bank decides.", "मान्यता: बचत खाता, व्यक्तिगत खाताधारक, पैसा जाते ही बैंक का SMS, और अभी तक कोई रिपोर्ट नहीं। निर्णय बैंक का है।"],
  "c.go": ["Start my recovery with this", "इसी से मेरी रिकवरी शुरू करें"],
  "c.today": ["If you report today, you can get back", "आज रिपोर्ट करें तो वापस मिल सकता है"],
  "pb.h.when": ["If you report", "अगर रिपोर्ट करें"], "pb.h.what": ["What the rules give", "नियम क्या देते हैं"], "pb.h.amt": ["Back to you", "आपको वापस"],
  "pb.zero_liability": ["The full amount", "पूरी राशि"], "pb.limited_liability": ["Your share is capped", "आपका हिस्सा सीमित"],
  "pb.compensation": ["Compensation, at most", "अधिकतम मुआवज़ा"], "pb.bank_policy": ["The bank's own policy", "बैंक की अपनी नीति"], "pb.none": ["Nothing under these rules", "इन नियमों में कुछ नहीं"],
  "pb.bank": ["Bank decides", "बैंक तय करेगा"], "pb.lost": ["{a} lost by waiting", "देर से {a} गए"],
  "c.basis.zero_liability": ["The full amount.", "पूरी राशि।"],
  "c.basis.limited_liability": ["Your share of the loss is capped.", "नुकसान में आपका हिस्सा सीमित है।"],
  "c.basis.compensation": ["As compensation, at most.", "मुआवज़े के रूप में, अधिकतम।"],
  "c.basis.none": ["Nothing under these rules.", "इन नियमों में कुछ नहीं।"],
  "d.when0": ["If you report today", "आज रिपोर्ट करें तो"], "d.when": ["If you report on day {n}", "दिन {n} को रिपोर्ट करें तो"],
  "d.short": ["Day {n}", "दिन {n}"],
  "k.today": ["Today", "आज"],
  "lk.count": ["{n} of {m} done", "{m} में से {n} हो गए"], "lk.open": ["Bank confirmation pending", "बैंक की पुष्टि बाकी है"], "lk.locked": ["Marked done by you · confirm with your bank", "आपने पूरा चिह्नित किया · बैंक से पुष्टि करें"],
  "k.full": ["Potential recovery under the rules", "नियमों के तहत वापस मिल सकने वाली राशि"],
  "k.capped": ["Up to {a} less than reporting today", "आज रिपोर्ट करने की तुलना में {a} तक कम"],
  "k.comp": ["Maximum compensation under the rules", "नियमों के तहत अधिकतम मुआवज़ा"],
  "k.policy": ["Up to the bank", "अब बैंक तय करेगा"],
  "k.policyCap": ["Your bank’s policy determines how much you may recover.", "कितनी राशि वापस मिल सकती है, यह बैंक की नीति तय करती है।"],
  "k.none": ["Nothing under these rules", "इन नियमों में कुछ नहीं"],
  "pg.back": ["{a} back", "{a} वापस"], "pg.none": ["Nothing under the rules", "नियमों में कुछ नहीं"],
  "k.noneCap": ["Report anyway: a quick report can still freeze the money.", "फिर भी रिपोर्ट करें: जल्दी रिपोर्ट से पैसा फ्रीज़ हो सकता है।"],
  "g.wait.title": ["What waiting costs", "देर करने की कीमत"],
  "g.wait.bank": ["Same facts. Only the day you tell your bank changes.", "वही तथ्य। सिर्फ़ बैंक को बताने का दिन बदलता है।"],
  "g.wait.ncrp": ["Same facts. Only the day you report to 1930 changes.", "वही तथ्य। सिर्फ़ 1930 पर रिपोर्ट का दिन बदलता है।"],
  "g.wait.both": ["Same facts. Only the day you tell your bank and 1930 changes.", "वही तथ्य। सिर्फ़ बैंक और 1930 को बताने का दिन बदलता है।"],
  "g.wait.today": ["Today", "आज"], "g.wait.from": ["From {d}", "{d} से"], "g.wait.to": ["{a} to {b}", "{a} से {b}"],
  "g.wait.zero_liability": ["{a} back · full amount", "{a} वापस · पूरी राशि"],
  "g.wait.limited_liability": ["{a} back · your share is capped", "{a} वापस · आपका हिस्सा सीमित"],
  "g.wait.compensation": ["up to {a} compensation", "{a} तक मुआवज़ा"],
  "g.wait.bank_policy": ["your bank's own policy decides", "बैंक की अपनी नीति तय करेगी"],
  "g.wait.none": ["nothing under these rules", "इन नियमों में कुछ नहीं"],
  "g.wait.alert": ["No bank SMS time given, so we count from when the money left (the strictest start).", "बैंक SMS का समय नहीं दिया, इसलिए पैसा जाने के समय से गिना है (सबसे सख़्त शुरुआत)।"],
  "g.wait.foot": ["Worked out by the rules from your answers. The bank decides.", "आपके जवाबों से नियमों द्वारा गणना। निर्णय बैंक का है।"],
  "g.atStake": ["Money taken", "गई रकम"],
  "g.noAmount": ["Add the amount to see what is at stake.", "दाँव पर क्या है, देखने के लिए रकम जोड़ें।"],
  "g.sent": ["Nothing is sent to your bank or anyone else unless you do it.", "जब तक आप ख़ुद न करें, बैंक या किसी को कुछ नहीं भेजा जाता।"],
};
const EXAMPLES = [
  ["I lost 10k on UPI yesterday.", "कल UPI पर मेरे 10 हज़ार चले गए।"],
  ["Someone took money from my account without my permission.", "किसी ने बिना अनुमति मेरे खाते से पैसे निकाल लिए।"],
  ["My bank says it's my fault.", "बैंक कह रहा है कि गलती मेरी है।"],
  ["I got only part of my money back.", "मुझे पैसे का कुछ ही हिस्सा वापस मिला।"],
];
const ACCOUNT_KEY = { unknown: "q.unsure", savings: "account.savings", bsbd: "account.bsbd", current_msme: "account.current_msme", current_individual_le25l: "account.current_individual_le25l", credit_card_le5l: "account.credit_card_le5l", credit_card_gt5l: "account.credit_card_gt5l", current_other: "account.current_other", ppi: "account.ppi" };
const HOLDER_KEY = { individual: "holder.individual", sole_proprietor: "holder.sole_proprietor", other: "holder.other", unknown: "q.unsure" };

const hi = () => ctx.lang() === "hi";
function s(key, params = {}) {
  let text = (S[key] ?? [key, key])[hi() ? 1 : 0];
  for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  return text;
}
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const nowIso = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 19) + "+05:30";
const nowLocal = () => nowIso().slice(0, 16);
const toIso = (local) => (local ? `${local.slice(0, 16)}:00+05:30` : null);
const money = (p) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const paise = (v) => { const n = Number(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN; };
const fmtDate = (d) => new Date(`${d.slice(0, 10)}T12:00:00+05:30`).toLocaleDateString(hi() ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });
const fmtWhen = (v) => (typeof v === "string" ? (v.length > 10 ? `${fmtDate(v)}, ${v.slice(11, 16)}` : fmtDate(v)) : "");
const optionLabel = (q, v) => (q === "how" ? s(`g.how.${v}`) : q === "bankName" ? s(`g.bank.${v}`) : q === "accountType" ? ctx.t(ACCOUNT_KEY[v]) : ctx.t(HOLDER_KEY[v] ?? v));

/* ───────────── voice in, voice out (browser speech; nothing is stored) ───────────── */
const Recognition = typeof window !== "undefined" ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
let listening = null;
function stopListening() { try { listening?.stop(); } catch { /* already stopped */ } listening = null; }
function toggleMic() {
  const btn = $("#guideMic"), box = $("#guideText"), hint = $("#guideMicHint");
  if (listening) { stopListening(); return; }
  if (!Recognition || !box) return;
  const rec = new Recognition();
  rec.lang = hi() ? "hi-IN" : "en-IN";
  rec.interimResults = true;
  rec.continuous = true;
  const start = box.value ? `${box.value.trim()} ` : "";
  rec.onresult = (e) => { box.value = (start + [...e.results].map((r) => r[0].transcript).join(" ")).slice(0, G.MAX_TEXT); };
  rec.onerror = () => { if (hint) { hint.hidden = false; hint.textContent = s("g.micError"); } };
  rec.onend = () => { listening = null; if (btn) { btn.classList.remove("on"); btn.lastElementChild.textContent = s("g.mic"); btn.setAttribute("aria-pressed", "false"); } };
  try { rec.start(); } catch { return; }
  listening = rec;
  btn.classList.add("on"); btn.lastElementChild.textContent = s("g.micStop"); btn.setAttribute("aria-pressed", "true");
  if (hint) { hint.hidden = false; hint.textContent = s("g.micListening"); }
}
let polly = null;          // Audio element while Amazon Polly is playing
const canSpeak = () => typeof window !== "undefined" && ("speechSynthesis" in window || "Audio" in window);
function stopSpeaking() { try { polly?.pause(); } catch { /* none */ } polly = null; if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }
async function speak(text, done = () => {}) {
  stopSpeaking();
  // Amazon Polly when the server has it switched on; the browser's own voice otherwise.
  if (await health("speak")) {
    try {
      const r = await fetch("speak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang: hi() ? "hi" : "en" }) });
      const out = r.ok ? await r.json() : null;
      if (out?.source === "polly" && out.audio) { polly = new Audio(`data:audio/mpeg;base64,${out.audio}`); polly.onended = done; await polly.play(); return; }
    } catch { /* fall back to the browser voice */ }
  }
  if (!("speechSynthesis" in window)) { done(); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = hi() ? "hi-IN" : "en-IN";
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.replace("_", "-").toLowerCase().startsWith(u.lang.toLowerCase().slice(0, 2)));
  if (voice) u.voice = voice;
  u.rate = 0.95;
  u.onend = u.onerror = done;
  window.speechSynthesis.speak(u);
}

/* ───────────── optional AI reader (Amazon Bedrock) ───────────── */
let healthInfo = null;    // /health, fetched once
let aiPending = false;
async function health(flag) {
  if (!healthInfo) { try { const r = await fetch("health"); healthInfo = r.ok ? await r.json() : {}; } catch { healthInfo = {}; } }
  return healthInfo[flag] === true;
}
async function readWithAi(started, allowed) {
  if (!allowed || !G.gaps(started).length || !(await health("understand"))) return;
  aiPending = true; renderGuide();
  try {
    const r = await fetch("understand", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: started.text, asOf: nowIso() }) });
    const out = r.ok ? await r.json() : null;
    // Only merge into the same statement, and only before the user has answered anything.
    if (out?.source === "bedrock" && state && state.text === started.text && !Object.keys(state.answers).length) {
      state = G.mergeProposals(state, out.fields, nowIso()); persist();
    }
  } catch { /* the rules path already works */ }
  aiPending = false;
  // Never wipe something the user is typing.
  if (!document.activeElement?.closest?.("#guideRoot input, #guideRoot textarea")) renderGuide();
}

function waText(p) {
  const a = state.answers;
  const lines = [`*${s("g.waTitle")}*`];
  if (a.amount !== undefined) lines.push(`${s("g.lost")}: ${money(a.amount)}${a.recovered ? ` · ${s("g.back_")}: ${money(a.recovered)}` : ""}`);
  if (p.next) lines.push(`${s("g.waNext")}: ${actionTitle(p.next)}`);
  const fault = p.model.facts.fault;
  const dates = p.assessment.deadlines.filter((d) => d.dueDate && d.state === "upcoming" && (!d.id.endsWith("limited_window") || fault === "third_party" || fault === "unknown")).sort((x, y) => x.dueDate.localeCompare(y.dueDate)).slice(0, 3);
  if (dates.length) lines.push(`${s("g.dates")}:`, ...dates.map((d) => `• ${fmtDate(d.dueDate)} — ${S[`g.d.${d.id.split(".")[1]}`] ? s(`g.d.${d.id.split(".")[1]}`) : ctx.trDeadline(d)}`));
  lines.push("", s("g.waFoot"));
  return lines.join("\n");
}

function persist() {
  try { state ? sessionStorage.setItem(KEY, JSON.stringify(state)) : sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
export function initGuide(helpers) {
  ctx = helpers;
  renderCalc();
  try { state = G.restoreGuide(JSON.parse(sessionStorage.getItem(KEY) || "null"), nowIso()); } catch { state = null; }
}
function setState(next, focus = true) { state = next; error = null; sub = null; note = null; persist(); renderGuide(focus); }

function submit(id, value) {
  const out = G.answer(state, id, value, nowIso());
  if (out.error) {
    // Keep what the user typed; only the error message is new.
    const typed = $$("#guideRoot input[id]").map((el) => [el.id, el.value]);
    error = out.error; renderGuide();
    for (const [elId, v] of typed) { const el = document.getElementById(elId); if (el) el.value = v; }
    return;
  }
  setState(out.state);
}

/* Move to the full workspace. The first time, the guide's case is created there; later,
   only what changed in the guide is applied, as history, to that same case. */
function toWorkspace(module = "overview") {
  const model = G.toCase(state, nowIso());
  if (!model) { note = "g.needCase"; renderGuide(); return; }
  const change = state.synced ? G.changedFacts(state) : null;
  state = G.markSynced(state); persist();
  continueFromGuide(model, change, module);
}

/* ───────────── rendering ───────────── */

function callSheetHtml() {
  // Confirmed answers first; otherwise what the reader picked up from their own words (it's their script, they say it).
  const pr = state.proposals ?? {};
  const a = { ...state.answers, amount: state.answers.amount ?? pr.amount, when: typeof state.answers.when === "string" ? state.answers.when : pr.when,
    bankName: state.answers.bankName ?? pr.bankName, how: state.answers.how ?? pr.how };
  const lines = [s("cs.open")];
  if (a.amount !== undefined) lines.push(s("cs.amount", { a: money(a.amount) }));
  if (typeof a.when === "string") lines.push(s("cs.when", { d: `${fmtDate(a.when)}${a.when.length > 10 ? ` ${a.when.slice(11, 16)}` : ""}` }));
  if (a.bankName && a.bankName !== "other") lines.push(s("cs.bank", { b: s(`g.bank.${a.bankName}`) }));
  if (a.how && a.how !== "unsure") lines.push(s("cs.how", { h: s(`g.how.${a.how}`) }));
  lines.push(s("cs.ready"), s("cs.ack"));
  return { html: `<details class="call-sheet" open><summary>${esc(s("cs.title"))}</summary><ol>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ol></details>`, say: lines.join(" ") };
}

function nextHtml(p) {
  const a = p.next;
  const urgent = a?.id === "report_1930";
  const sheet = urgent ? callSheetHtml() : null;
  const links = urgent ? `<div class="guide-links"><a class="btn btn-primary" href="tel:1930">${esc(s("g.call1930"))}</a><a class="btn btn-secondary" href="https://cybercrime.gov.in" target="_blank" rel="noopener">${esc(s("g.report"))}</a></div>` : "";
  // A value read from the user's own words is shown on the call sheet, so ask them to confirm it rather than call it missing.
  const pr = state.proposals ?? {};
  const join = (xs) => xs.map((m) => s(`g.needs.${m}`)).join(hi() ? " और " : " and ");
  const toConfirm = p.missing.filter((m) => pr[m] !== undefined && pr[m] !== null);
  const absent = p.missing.filter((m) => !toConfirm.includes(m));
  const missing = (absent.length ? `<p class="guide-missing">${esc(s("g.missing", { list: join(absent) }))}</p>` : "") +
    (toConfirm.length ? `<p class="guide-missing">${esc(s("g.confirm", { list: join(toConfirm) }))}</p>` : "");
  // 1930 comes first, but telling the bank is just as urgent: the liability window counts from the bank's alert.
  const bank = urgent ? p.actions.find((x) => x.id === "report_bank" && x.cls === "now") : null;
  const bankLine = bank ? `<p class="guide-also"><b>${esc(s("g.alsoNow", { a: bank.deadline?.dueDate
    ? s("g.alsoBy", { a: actionTitle(bank), d: fmtDate(bank.deadline.dueDate) + (bank.deadline.approximate ? (hi() ? " (लगभग)" : " (approx.)") : "") })
    : actionTitle(bank) }))}</b></p>` : "";
  return `<section class="guide-next${urgent ? " urgent" : ""}" aria-labelledby="guideNow" aria-live="polite">
    <span class="guide-kicker" id="guideNow">${esc(s("g.now"))}</span>
    ${a ? `<b class="guide-next-title">${esc(actionTitle(a))}</b><p>${esc(actionDesc(a))}</p>` : ""}
    ${links}
    ${bankLine}
    ${sheet ? sheet.html : ""}
    ${a && canSpeak() ? `<button type="button" class="btn btn-quiet ws-mini guide-listen" id="guideListen" aria-pressed="false" data-say="${esc(`${actionTitle(a)}. ${actionDesc(a)}${sheet ? ` ${sheet.say}` : ""}`)}"><span aria-hidden="true">🔊</span> <span class="listen-label">${esc(s(sheet ? "g.listenAll" : "g.listen"))}</span></button>` : ""}
    ${p.contradictions.length ? `<p class="guide-warn">${esc(s("g.disputed", { n: p.contradictions.length }))}</p>` : ""}
    ${missing}
    <p class="guide-basis">${esc(s(p.provisional ? "g.soFar" : "g.final"))}</p>
  </section>`;
}

function saidHtml() {
  const ai = state.proposals.ai ?? [];
  const debits = state.proposals.debits;
  return `<div class="guide-said"><p><span class="guide-fact-label">${esc(s("g.you"))}</span> <q>${esc(state.text)}</q></p>
    <p class="guide-intent">${esc(s(`g.intent.${state.intent}`))}</p>
    ${aiPending ? `<p class="guide-ai pending" role="status">${esc(s("g.reading"))}</p>` : ""}
    ${ai.length ? `<p class="guide-ai" role="status"><b>AWS · Amazon Nova</b> ${esc(s("g.aiRead", { list: ai.map((k) => s(`g.ai.${k}`)).join(", ") }))}</p>` : ""}
    ${debits ? `<p class="guide-read">${esc(s("g.debits", { n: debits }))}</p>` : ""}
    <div class="guide-said-actions"><button type="button" class="btn btn-quiet ws-mini" id="guideRestart">${esc(s("g.restart"))}</button>
      ${G.showEmergency(state) ? "" : `<a class="btn btn-quiet ws-mini" href="tel:1930">${esc(s("g.call1930"))}</a>`}</div></div>`;
}

function yesNoHtml(q) {
  if (sub !== "yes") {
    return `<div class="guide-replies">
      <button type="button" class="guide-reply${q.suggested === "yes" ? " suggested" : ""}" data-yes>${esc(s("g.yes"))}</button>
      <button type="button" class="guide-reply" data-no>${esc(s("g.notYet"))}</button></div>`;
  }
  const ack = q.id === "ncrp" ? `<label class="form-field"><span>${esc(s("g.ack"))}</span><input id="guideAck" inputmode="numeric" autocomplete="off" value="${esc(q.proposal ?? "")}"></label>` : "";
  return `<label class="form-field"><span>${esc(s("g.reportedWhen"))}</span><input id="guideWhen" type="datetime-local" step="60" max="${nowLocal()}"></label>${ack}
    <div class="guide-actions"><button type="button" class="btn btn-primary" id="guideSave">${esc(s("g.save"))}</button></div>`;
}

function amountHtml(q) {
  let top = "";
  if (q.choices) top = `<p class="guide-read">${esc(s("g.choices"))}</p><div class="guide-replies">${q.choices.map((c) => `<button type="button" class="guide-reply" data-amount="${c}">${esc(money(c))}</button>`).join("")}</div><p class="guide-or">${esc(s("g.or"))}</p>`;
  else if (q.proposal !== undefined) top = `<p class="guide-read">${esc(s("g.read", { v: money(q.proposal) }))}</p><div class="guide-replies"><button type="button" class="guide-reply suggested" data-accept>${esc(s("g.right"))}</button></div><p class="guide-or">${esc(s("g.or"))}</p>`;
  return `${top}<div class="guide-inline"><label class="form-field"><span>${esc(s("g.amountLabel"))}</span><input id="guideAmount" inputmode="decimal" autocomplete="off"></label>
    <button type="button" class="btn btn-secondary" id="guideSave">${esc(s("g.save"))}</button></div>`;
}

function questionHtml(q) {
  const { answered, total } = G.progress(state);
  let body = "";
  if (q.id === "amount" || q.id === "recovered") body = amountHtml(q);
  else if (q.id === "when") {
    const full = typeof q.proposal === "string" && q.proposal.length > 10;
    const top = full ? `<p class="guide-read">${esc(s("g.read", { v: fmtWhen(q.proposal) }))}</p><div class="guide-replies"><button type="button" class="guide-reply suggested" data-accept>${esc(s("g.right"))}</button></div><p class="guide-or">${esc(s("g.or"))}</p>`
      : q.proposal ? `<p class="guide-read">${esc(s("g.addTime", { v: fmtDate(q.proposal) }))}</p>` : "";
    body = `${top}<div class="guide-inline"><label class="form-field"><span>${esc(s("g.when"))}</span><input id="guideWhen" type="datetime-local" step="60" max="${nowLocal()}"></label>
      <button type="button" class="btn btn-secondary" id="guideSave">${esc(s("g.save"))}</button></div>
      <div class="guide-replies guide-alt"><button type="button" class="guide-reply${q.suggested === "unknown" ? " suggested" : ""}" data-unknown>${esc(s("g.dontRemember"))}</button></div>`;
  } else if (q.id === "ncrp" || q.id === "bank") body = yesNoHtml(q);
  else if (q.id === "compensationUsedBefore") {
    body = `<div class="guide-replies">${[["false", "g.no"], ["true", "g.yes"], ["null", "g.unsure"]].map(([v, k]) => `<button type="button" class="guide-reply" data-option="${v}">${esc(s(k))}</button>`).join("")}</div>`;
  } else {
    const opts = q.id === "accountType" && sub !== "more" ? G.ACCOUNT_COMMON : q.options;
    body = `<div class="guide-replies${q.id === "bankName" ? " guide-grid" : ""}">${opts.map((v) => `<button type="button" class="guide-reply${q.suggested === v ? " suggested" : ""}" data-option="${esc(v)}">${esc(optionLabel(q.id, v))}${q.suggested === v ? `<small>${esc(s("g.suggested"))}</small>` : ""}</button>`).join("")}
      ${q.id === "accountType" && sub !== "more" ? `<button type="button" class="guide-reply guide-quiet" data-more>${esc(s("g.moreAccounts"))}</button>` : ""}</div>`;
    if (q.id === "how") body += `<p class="guide-otp">${esc(s("g.otp"))}</p>`;
  }
  return `<section class="panel panel-pad guide-question" aria-labelledby="guideQ">
    <div class="guide-qhead"><span class="eyebrow">${esc(s("g.progress", { n: answered + 1, m: total }))}</span>
      ${answered ? `<button type="button" class="btn btn-quiet ws-mini" id="guideBack">${esc(s("g.back"))}</button>` : ""}</div>
    <h2 id="guideQ" tabindex="-1">${esc(s(`g.q.${q.id}`))}</h2>
    <p class="guide-why">${esc(s(`g.w.${q.id}`))}</p>
    ${body}
    ${error ? `<p class="notice notice-red" role="alert">${esc(s(`g.err.${error}`))}</p>` : ""}
  </section>`;
}

function factsHtml() {
  const a = state.answers, p = state.proposals;
  const row = (label, value, src) => `<li><span>${esc(label)}</span><b>${esc(value)}</b>${src ? `<small class="guide-src ${src}">${esc(s(`g.src.${src}`))}</small>` : ""}</li>`;
  const rows = [];
  if (a.amount !== undefined) rows.push(row(s("g.lost"), money(a.amount), G.factSource(state, "amount")));
  else if (p.amount !== undefined) rows.push(row(s("g.lost"), money(p.amount), p.ai?.includes("amount") ? "ai" : "proposed"));
  if (a.recovered !== undefined) rows.push(row(s("g.back_"), money(a.recovered), G.factSource(state, "recovered")));
  if (a.when !== undefined) rows.push(row(s("g.when"), a.when === null ? s("g.unknownDate") : fmtWhen(a.when), a.when === null ? null : G.factSource(state, "when")));
  else if (p.when !== undefined) rows.push(row(s("g.when"), fmtWhen(p.when), p.ai?.includes("when") ? "ai" : "proposed"));
  if (a.how !== undefined) rows.push(row(s("g.q.how"), optionLabel("how", a.how), null));
  if (a.ncrp) rows.push(row("1930", a.ncrp.done ? `${fmtWhen(a.ncrp.at)}${a.ncrp.ack ? ` · ${a.ncrp.ack}` : ""}` : s("g.notYet"), null));
  if (a.bank) rows.push(row(s("g.q.bank"), a.bank.done ? fmtWhen(a.bank.at) : s("g.notYet"), null));
  if (a.bankName) rows.push(row(s("g.q.bankName"), optionLabel("bankName", a.bankName), null));
  if (a.accountType) rows.push(row(s("g.q.accountType"), optionLabel("accountType", a.accountType), null));
  if (!rows.length) return "";
  return `<details class="guide-known"><summary>${esc(s("g.known"))} (${rows.length})</summary><ul>${rows.join("")}</ul></details>`;
}

const daysUntil = (due) => Math.round((Date.parse(`${due.slice(0, 10)}T00:00:00Z`) - Date.parse(`${nowIso().slice(0, 10)}T00:00:00Z`)) / 86400000);

const shortCite = (c) => c.replace(/^RBI RBC \(CB\) 3rd Amendment Directions 2026, /, "RBI 2026 Directions, ").replace(/^RBI circular 2017 \([^)]*\), /, "RBI 2017 circular, ");
/** Ladder rows. `shift` moves displayed dates back by whole years (the 2027 what-if). */
function ladderHtml(w, shift = 0, cites = true) {
  const back = (d) => (shift && d ? `${Number(d.slice(0, 4)) - shift}${d.slice(4)}` : d);
  const todayD = nowIso().slice(0, 10);
  const label = (st) => {
    const fromD = back(st.fromDate);
    const from = fromD === todayD ? s("g.wait.today") : fmtDate(fromD);
    if (!st.toDate) return s("g.wait.from", { d: fmtDate(fromD) });
    return st.toDate === st.fromDate ? from : s("g.wait.to", { a: from, b: fmtDate(back(st.toDate)) });
  };
  const max = Math.max(1, ...w.steps.map((x) => x.backPaise ?? 0));
  return `<ol class="wait-ladder">${w.steps.map((st, i) => {
    const pct = st.backPaise === null ? 0 : Math.round((st.backPaise / max) * 100);
    const what = s(`g.wait.${st.basis}`, { a: money(st.backPaise ?? 0) });
    const drop = i > 0 && (st.backPaise ?? 0) < (w.steps[0].backPaise ?? 0);
    return `<li class="wait-row${i === 0 ? " now" : ""}${drop ? " drop" : ""}${st.backPaise === null ? " policy" : ""}"><span class="wait-when">${esc(label(st))}</span>
      <span class="wait-bar" aria-hidden="true"><i style="width:${st.backPaise === null ? 100 : Math.max(pct, st.backPaise ? 4 : 0)}%"></i></span>
      <b class="wait-what">${esc(what)}</b>${st.cite && cites ? `<small>${esc(shortCite(st.cite))}</small>` : ""}</li>`;
  }).join("")}</ol>`;
}

function waitHtml(p) {
  const w = waitingCost(p.model.facts, nowIso());
  if (!w) return "";
  const lede = w.pending.length === 2 ? "g.wait.both" : w.pending[0] === "ncrp" ? "g.wait.ncrp" : "g.wait.bank";
  return `<div class="tile tile-wait s-6"><h3>${esc(s("g.wait.title"))}</h3><p class="hint">${esc(s(lede))}</p>
    ${ladderHtml(w)}<p class="tile-note">${esc(s("g.wait.foot"))}${w.assumedAlert ? ` ${esc(s("g.wait.alert"))}` : ""}</p></div>`;
}

/* ───────────── landing: what waiting costs (runs in the browser, nothing sent) ───────────── */
const DEFAULT_CALC_AMOUNT = 25000;
const calc = { amount: DEFAULT_CALC_AMOUNT, days: 1, how: "none", rules: "now" };
const HOW_FACTS = { none: ["third_party", null], otp: ["customer", "shared_credentials"], forced: ["customer", "coerced"], paid: ["customer", "voluntary"], bank: ["bank", null] };
export function calcResult(c, now) {
  const today = now.slice(0, 10);
  const day = new Date(Date.parse(`${today}T00:00:00Z`) - c.days * 86400000).toISOString().slice(0, 10);
  const at = c.days === 0 ? now : `${day}T10:00:00+05:30`;
  const [fault, customerAction] = HOW_FACTS[c.how] ?? HOW_FACTS.none;
  let facts = { transactions: [{ id: "CALC", occurredAt: at, amountPaise: Math.round(c.amount * 100), bankAlertAt: at }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault, ...(customerAction ? { customerAction } : {}),
    compensationUsedBefore: false, reportedToBankAt: null, reportedToNcrpAt: null };
  let asOf = now; let shift = 0;
  if (c.rules === "2027") { const tw = twinFacts(facts, { future2027: true }, now); facts = tw.facts; asOf = tw.asOf; shift = tw.shiftedYears; }
  return { w: waitingCost(facts, asOf), shift };
}
function passbookHtml(w, shift) {
  const back = (d) => (shift && d ? `${Number(d.slice(0, 4)) - shift}${d.slice(4)}` : d);
  const todayD = nowIso().slice(0, 10);
  const first = w.steps[0].backPaise ?? 0;
  const rows = w.steps.map((st, i) => {
    const fromD = back(st.fromDate);
    const when = !st.toDate ? s("g.wait.from", { d: fmtDate(fromD) })
      : st.toDate === st.fromDate ? (fromD === todayD ? s("g.wait.today") : fmtDate(fromD))
      : s("g.wait.to", { a: fromD === todayD ? s("g.wait.today") : fmtDate(fromD), b: fmtDate(back(st.toDate)) });
    const amt = st.backPaise === null ? s("pb.bank") : money(st.backPaise);
    const lost = st.backPaise !== null && st.backPaise < first ? first - st.backPaise : 0;
    const cls = i === 0 ? "pb-now" : st.backPaise === null || st.basis === "none" ? "pb-bank" : lost ? "pb-drop" : "";
    return `<tr class="${cls}"><td class="pb-when">${esc(when)}</td><td class="pb-what">${esc(s(`pb.${st.basis}`))}${lost ? `<small>${esc(s("pb.lost", { a: money(lost) }))}</small>` : ""}</td><td class="pb-amt">${esc(amt)}</td></tr>`;
  }).join("");
  return `<table class="passbook"><thead><tr><th scope="col">${esc(s("pb.h.when"))}</th><th scope="col">${esc(s("pb.h.what"))}</th><th scope="col">${esc(s("pb.h.amt"))}</th></tr></thead><tbody>${rows}</tbody></table>`;
}
export function renderCalc() {
  const root = typeof document !== "undefined" && document.getElementById("heroCalc");
  if (!root || !ctx) return;
  const opt = (v, label, cur) => `<option value="${v}"${String(v) === String(cur) ? " selected" : ""}>${esc(label)}</option>`;
  const days = [0, 1, 2, 3, 4, 5, 6, 7, 10, 14].map((n) => opt(n, n === 0 ? s("c.d0") : n === 1 ? s("c.d1") : s("c.dn", { n }), calc.days)).join("");
  const hows = ["none", "otp", "forced", "paid", "bank"].map((h) => opt(h, s(`c.h.${h}`), calc.how)).join("");
  root.innerHTML = `<div class="calc-in">
      <h2 id="calcTitle">${esc(s("c.title"))}</h2>
      <div class="calc-fields">
        <label class="form-field calc-amt"><span>${esc(s("c.amount"))}</span><input id="calcAmount" inputmode="numeric" autocomplete="off" value="${calc.amount}"></label>
        <label class="form-field calc-when"><span>${esc(s("c.when"))}</span><select id="calcWhen">${days}</select></label>
        <label class="form-field calc-how"><span>${esc(s("c.how"))}</span><select id="calcHow">${hows}</select></label>
      </div>
      <p class="calc-hint">${esc(s("c.lede"))}</p>
      <div class="mode-tabs calc-rules" role="tablist" aria-label="${esc(s("c.title"))}">${["now", "2027"].map((r) => `<button type="button" role="tab" data-rules="${r}" class="${calc.rules === r ? "active" : ""}" aria-selected="${calc.rules === r}">${esc(s(r === "now" ? "c.rulesNow" : "c.rules27"))}</button>`).join("")}</div>
    </div>
    <div class="calc-out calc-result" id="calcOut" aria-live="polite"></div>`;
  const out = () => {
    const el = root.querySelector("#calcOut");
    if (!(calc.amount > 0)) { el.innerHTML = ""; renderClock(); return; }
    const { w, shift } = calcResult(calc, nowIso());
    let html;
    if (w) {
      const [first] = w.steps;
      const big = first.backPaise === null ? `<p class="calc-big is-policy">${esc(s("g.wait.bank_policy"))}</p>`
        : `<p class="calc-big">${esc(money(first.backPaise))}</p>`;
      const cites = [...new Set(w.steps.map((x) => x.cite).filter(Boolean).map(shortCite))];
      html = `<div class="calc-top"><p class="calc-k calc-head">${esc(s("c.today"))}</p>${big}${first.backPaise === null ? "" : `<p class="calc-basis">${esc(s(`c.basis.${first.basis}`))}</p>`}</div>
        ${shift ? `<p class="calc-note">${esc(s("c.what27"))}</p>` : ""}${passbookHtml(w, shift)}
        <details class="calc-rulesref" data-cites="${esc(JSON.stringify(cites))}"><summary>${esc(s("c.which"))}</summary><ul></ul></details>`;
    } else {
      const key = calc.how === "bank" ? "c.bank" : calc.how === "paid" ? "c.paid" : HOW_FACTS[calc.how][0] === "customer" && calc.rules === "now" ? "c.custNow" : "c.late";
      html = `<p class="calc-msg">${esc(s(key))}</p>`;
    }
    el.innerHTML = `${html}<p class="tile-note">${esc(s("c.assume"))}</p><button type="button" class="btn btn-primary" id="calcGo">${esc(s("c.go"))}</button>`;
    // Paragraph numbers appear only on request, so the landing page stays in plain words.
    el.querySelector(".calc-rulesref")?.addEventListener("toggle", (e) => {
      const d = e.currentTarget; const ul = d.querySelector("ul");
      ul.innerHTML = d.open ? JSON.parse(d.dataset.cites).map((c) => `<li>${esc(c)}</li>`).join("") : "";
    });
    el.querySelector("#calcGo").addEventListener("click", () => {
      document.getElementById("toGuide")?.click();
      const story = hi()
        ? `${calc.days === 0 ? "आज" : calc.days === 1 ? "कल" : `${calc.days} दिन पहले`} मेरे खाते से ₹${calc.amount} गए`
        : `I lost ₹${calc.amount} ${calc.days === 0 ? "today" : calc.days === 1 ? "yesterday" : `${calc.days} days ago`}`;
      setTimeout(() => { const t = document.getElementById("guideText"); if (t && !t.value) { t.value = story; t.focus(); } }, 60);
    });
    renderClock();
  };
  // The passbook prints its rows again whenever a choice changes the answer.
  const restamp = () => {
    const pb = root.querySelector("#calcOut"); if (pb) { pb.classList.remove("print"); void pb.offsetWidth; pb.classList.add("print"); }
  };
  root.querySelector("#calcAmount").addEventListener("input", (e) => { calc.amount = Math.min(10000000, Number(String(e.target.value).replace(/[^\d]/g, "")) || 0); root.querySelector("#calcOut")?.classList.remove("print"); out(); });
  root.querySelector("#calcWhen").addEventListener("change", (e) => { calc.days = Number(e.target.value); out(); restamp(); });
  root.querySelector("#calcHow").addEventListener("change", (e) => { calc.how = e.target.value; out(); restamp(); });
  root.querySelectorAll("[data-rules]").forEach((b) => b.addEventListener("click", () => { calc.rules = b.dataset.rules; renderCalc(); }));
  out();
  restamp();
}

/* Reporting scenarios use the calculator’s amount and the dates from the rules engine. */
/** Today, the first lower estimate, and the first day without an estimated amount. */
export function heroScenes() {
  if (!ctx) return [];
  const scenario = { ...calc, amount: calc.amount || DEFAULT_CALC_AMOUNT, days: 0, how: "none" };
  const { w } = calcResult(scenario, nowIso());
  if (!w) return [];

  const [first] = w.steps;
  const start = Date.parse(first.fromDate);
  const dayOffset = (step) => (Date.parse(step.fromDate) - start) / 86400000;
  const labels = (step) => {
    const n = dayOffset(step);
    return n === 0 ? { day: s("d.when0"), step: s("k.today") } : {
      day: s("d.when", { n }),
      step: s("d.short", { n }),
    };
  };
  const available = (step) => step.backPaise > 0 && step.basis !== "none";
  const scenes = [];
  if (available(first)) {
    scenes.push({ kind: "amount", text: money(first.backPaise), share: 1, ...labels(first),
      caption: s(first.basis === "compensation" ? "k.comp" : "k.full") });
    const drop = w.steps.find((step) => available(step) && step.backPaise < first.backPaise);
    if (drop) scenes.push({
      kind: "amount", text: money(drop.backPaise), share: drop.backPaise / first.backPaise,
      ...labels(drop), caption: s("k.capped", { a: money(first.backPaise - drop.backPaise) }), lost: true,
    });
  }
  const end = w.steps.find((step) => !available(step));
  if (end) {
    const policy = end.backPaise === null;
    scenes.push({ kind: "loose", text: s(policy ? "k.policy" : "k.none"), share: 0,
      ...labels(end), caption: s(policy ? "k.policyCap" : "k.noneCap") });
  }
  return scenes;
}
/* ───────────── landing: lock it down (ticks stay on this page) ───────────── */
let lockBound = false;
function paintLock() {
  const box = document.getElementById("lockdown");
  if (!box) return;
  const items = [...box.querySelectorAll('input[type="checkbox"]')];
  const n = items.filter((x) => x.checked).length;
  const count = document.getElementById("lockCount");
  if (count) count.textContent = s("lk.count", { n, m: items.length });
  box.style.setProperty("--done", String(items.length ? n / items.length : 0));
  box.dataset.state = n === items.length ? "done" : n ? "some" : "none";
  const cardOff = box.querySelector('[data-lock="card"]')?.checked;
  const st = document.getElementById("lockCardState");
  if (st) { st.textContent = s(cardOff ? "lk.locked" : "lk.open"); st.dataset.on = cardOff ? "1" : "0"; }
}
function initLock() {
  const box = document.getElementById("lockdown");
  if (!box) return;
  if (!lockBound) {
    lockBound = true;
    box.addEventListener("change", paintLock);
    const card = box.querySelector(".metal-card");
    if (card && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // The card turns toward the pointer, and its light moves with it.
      const tilt = (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--px", Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5)).toFixed(3));
        card.style.setProperty("--py", Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5)).toFixed(3));
      };
      box.querySelector(".lock-body")?.addEventListener("pointermove", tilt);
      box.querySelector(".lock-body")?.addEventListener("pointerleave", () => { card.style.setProperty("--px", "0"); card.style.setProperty("--py", "0"); });
    }
  }
  paintLock();
}

export function renderClock() {
  initLock();
  if (typeof document !== "undefined" && ctx) document.dispatchEvent(new CustomEvent("wapas:scenes"));
}

function homeHtml(p) {
  const a = state.answers;
  const pending = p.actions.filter((x) => x !== p.next && ["now", "clarify", "evidence", "parallel", "waiting"].includes(x.cls));
  // Plain labels; the limited-liability window only matters when someone else took the money.
  const fault = p.model.facts.fault;
  const dates = p.assessment.deadlines
    .filter((d) => d.dueDate && d.state === "upcoming" && (!d.id.endsWith("limited_window") || fault === "third_party" || fault === "unknown"))
    .sort((x, y) => x.dueDate.localeCompare(y.dueDate)).slice(0, 3);
  const dateLabel = (d) => (S[`g.d.${d.id.split(".")[1]}`] ? s(`g.d.${d.id.split(".")[1]}`) : ctx.trDeadline(d));
  const updates = [];
  if (!a.ncrp?.done) updates.push(["ncrp", "g.u.ncrp"]);
  if (!a.bank?.done) updates.push(["bank", "g.u.bank"]);
  updates.push(["recovered", "g.u.recovered"], ["ws:bank", "g.u.reply"], ["ws:evidence", "g.u.evidence"], ["ws:transactions", "g.u.txn"], ["ws:appeals", "g.u.letter"]);

  const money_ = a.amount !== undefined
    ? `<p class="guide-amount"><span class="tile-label">${esc(s("g.atStake"))}</span><b class="tile-big">${esc(money(a.amount))}</b>${a.recovered ? `<span class="tile-note">${esc(s("g.back_"))}: ${esc(money(a.recovered))}</span>` : ""}</p>`
    : `<span class="tile-label">${esc(s("g.atStake"))}</span><p class="hint">${esc(s("g.noAmount"))}</p>`;
  const first = dates[0];
  const left = first ? daysUntil(first.dueDate) : null;
  const leftText = left === null ? "" : left <= 0 ? s("g.today") : left === 1 ? s("g.dayLeft") : s("g.daysLeft", { n: left });
  const clock = first
    ? `<span class="tile-label">${esc(s("g.nextDate"))}</span><div class="days-left"><b class="tile-big">${esc(leftText)}</b></div><span class="tile-note">${esc(fmtDate(first.dueDate))} · ${esc(dateLabel(first))}</span>`
    : a.when === null
      ? `<span class="tile-label">${esc(s("g.findDate"))}</span><p class="hint">${esc(s("g.findDateHow"))}</p><button type="button" class="btn btn-secondary ws-mini" data-reopen="when">${esc(s("g.addDate"))}</button>`
      : `<span class="tile-label">${esc(s("g.nextDate"))}</span><p class="hint">${esc(s("g.noDates"))}</p>`;

  return `<section class="panel panel-pad guide-home" aria-labelledby="guideQ">
    <h2 id="guideQ" tabindex="-1">${esc(s("g.home"))}</h2>
    <div class="bento home-bento">
      <div class="tile tile-yellow s-2">${money_}</div>
      <div class="tile tile-pink s-4${a.when === null ? " guide-find" : ""}">${clock}</div>
      ${waitHtml(p)}
      <div class="tile tile-blue s-3"><h3>${esc(s("g.dates"))}</h3>
        ${dates.length ? `<ul class="guide-dates">${dates.map((d) => `<li><b>${esc(fmtDate(d.dueDate))}</b><span>${esc(dateLabel(d))}</span></li>`).join("")}</ul>` : `<p class="hint">${esc(s("g.noDates"))}</p>`}</div>
      <div class="tile tile-olive s-3"><h3>${esc(s("g.todo"))}</h3>
        ${pending.length ? `<ul class="guide-todo">${pending.map((x) => `<li><span>${esc(actionTitle(x))}</span>${x.cls === "waiting" ? `<small>${esc(s("g.waiting"))}</small>` : ""}</li>`).join("")}</ul>` : `<p class="hint">—</p>`}</div>
      <div class="tile tile-cream s-6"><h3>${esc(s("g.update"))}</h3>
        <div class="guide-replies">${updates.map(([k, label]) => `<button type="button" class="guide-reply" data-update="${k}">${esc(s(label))}</button>`).join("")}</div>
        ${note ? `<p class="notice" role="status">${esc(s(note))}</p>` : ""}</div>
    </div>
    <div class="guide-share"><a class="btn guide-wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(waText(p))}">${esc(s("g.wa"))}</a><p class="hint">${esc(s("g.waHint"))}</p></div>
    <p class="hint">${esc(s("g.sent"))}</p>
    <div class="guide-actions"><button type="button" class="btn btn-primary" id="guideMore">${esc(s("g.more"))} →</button>
      <button type="button" class="btn btn-quiet" id="guideBack">${esc(s("g.back"))}</button></div>
  </section>`;
}

function startHtml() {
  return `<aside class="guide-urgent" role="note"><p>${esc(ctx.t("landing.emergency.desc"))}</p>
      <div class="guide-links"><a class="btn btn-primary" href="tel:1930">${esc(s("g.call1930"))}</a><a class="btn btn-secondary" href="https://cybercrime.gov.in" target="_blank" rel="noopener">${esc(s("g.report"))}</a></div></aside>
    <div class="panel panel-pad guide-start">
      <label class="form-field"><span>${esc(s("g.label"))}</span>
        <textarea id="guideText" maxlength="${G.MAX_TEXT}" rows="3" placeholder="${esc(s("g.placeholder"))}"></textarea></label>
      <p class="hint">${esc(s("g.limits"))}</p>
      <label class="guide-ai-consent" hidden><input id="guideAiConsent" type="checkbox"> <span>${esc(s("g.aiOptIn"))}</span></label>
      <p class="hint guide-mic-hint" id="guideMicHint" role="status" hidden></p>
      <div class="guide-actions"><button type="button" class="btn btn-primary" id="guideStart">${esc(s("g.start"))}</button>
        ${Recognition ? `<button type="button" class="btn btn-secondary guide-mic" id="guideMic" aria-pressed="false"><span aria-hidden="true">🎙</span><span>${esc(s("g.mic"))}</span></button>` : ""}</div>
      <p class="guide-or">${esc(s("g.examples"))}</p>
      <div class="guide-replies">${EXAMPLES.map((e, i) => `<button type="button" class="guide-reply" data-example="${i}">${esc(e[hi() ? 1 : 0])}</button>`).join("")}</div>
      <button type="button" class="btn btn-quiet guide-form" id="guideForm">${esc(s("g.form"))}</button>
    </div>`;
}

/* Timed user test (open the app with #study). Local only: times stay on screen, nothing is sent. */
const STUDY = typeof location !== "undefined" && /(^|[#&?])study\b/.test(`${location.hash}${location.search}`);
const study = { t0: 0, tFirst: 0, tPlan: 0 };
function studyMark(key) {
  if (!STUDY || study[key] || (key !== "t0" && !study.t0)) return;
  study[key] = performance.now();
  let el = document.getElementById("studyBadge");
  if (!el) { el = document.createElement("div"); el.id = "studyBadge"; el.className = "study-badge"; el.setAttribute("role", "status"); document.body.append(el); }
  const secs = (k) => (study[k] ? `${Math.round((study[k] - study.t0) / 1000)} s` : "…");
  el.textContent = `Study · first step shown at ${secs("tFirst")} · full plan ready at ${secs("tPlan")}`;
}

export function renderGuide(moveFocus = false) {
  const root = $("#guideRoot");
  if (!root || !ctx) return;
  document.body.classList.toggle("guide-active", Boolean(state));
  if (!state) {
    root.innerHTML = startHtml();
    studyMark("t0");
    // Offer the AI reader only where the server has it switched on.
    health("understand").then((on) => { const box = $("#guideAiConsent"); if (on && box) box.closest("label").hidden = false; });
    const begin = (text) => {
      stopListening();
      if (!text.trim()) { $("#guideText").focus(); return; }
      // Read consent before setState() re-renders the start screen away.
      const consent = Boolean($("#guideAiConsent")?.checked);
      const started = G.startGuide(text, nowIso());
      setState(started);
      readWithAi(started, consent);
    };
    $("#guideMic")?.addEventListener("click", toggleMic);
    $$("[data-example]", root).forEach((b) => { b.onclick = () => begin(EXAMPLES[Number(b.dataset.example)][hi() ? 1 : 0]); });
    $("#guideStart").onclick = () => begin($("#guideText").value);
    $("#guideForm").onclick = () => ctx.show("intake");
    return;
  }
  const q = G.nextQuestion(state);
  const p = G.plan(state, nowIso());
  root.innerHTML = `${saidHtml()}${nextHtml(p)}${q ? questionHtml(q) : homeHtml(p)}${factsHtml()}`;
  studyMark("tFirst");
  if (!q) studyMark("tPlan");
  $("#guideRestart").onclick = () => { stopSpeaking(); setState(null, false); };
  // One control: it reads the step (and the call script when shown); pressing it again stops.
  $("#guideListen", root)?.addEventListener("click", (e) => {
    const btn = e.currentTarget, label = $(".listen-label", btn), idle = label.textContent;
    const reset = () => { btn.setAttribute("aria-pressed", "false"); label.textContent = idle; };
    if (btn.getAttribute("aria-pressed") === "true") { stopSpeaking(); reset(); return; }
    btn.setAttribute("aria-pressed", "true"); label.textContent = s("g.stopListen");
    speak(btn.dataset.say, reset);
  });
  $("#guideBack", root)?.addEventListener("click", () => setState(G.undo(state)));
  $("#guideMore", root)?.addEventListener("click", () => toWorkspace(G.landingModule(state)));
  $$("[data-reopen]", root).forEach((b) => b.addEventListener("click", () => setState(G.reopen(state, b.dataset.reopen))));
  $$("[data-update]", root).forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.update;
    if (k.startsWith("ws:")) toWorkspace(k.slice(3));
    else setState(G.reopen(state, k));
  }));
  if (q) {
    $("[data-accept]", root)?.addEventListener("click", () => submit(q.id, q.proposal));
    $$("[data-amount]", root).forEach((b) => b.addEventListener("click", () => submit(q.id, Number(b.dataset.amount))));
    $("[data-unknown]", root)?.addEventListener("click", () => submit("when", null));
    $("[data-more]", root)?.addEventListener("click", () => { sub = "more"; renderGuide(); });
    $$("[data-option]", root).forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.option;
      submit(q.id, q.id === "compensationUsedBefore" ? JSON.parse(v) : v);
    }));
    $("[data-yes]", root)?.addEventListener("click", () => { sub = "yes"; error = null; renderGuide(); $("#guideWhen")?.focus(); });
    $("[data-no]", root)?.addEventListener("click", () => submit(q.id, { done: false }));
    $("#guideSave", root)?.addEventListener("click", () => {
      if (q.id === "amount" || q.id === "recovered") submit(q.id, paise($("#guideAmount").value));
      else if (q.id === "when") submit(q.id, toIso($("#guideWhen").value) ?? "");
      else submit(q.id, { done: true, at: toIso($("#guideWhen").value), ack: $("#guideAck")?.value ?? null });
    });
  }
  if (moveFocus) { $("#guideQ", root)?.focus({ preventScroll: true }); root.scrollIntoView({ block: "start", behavior: "auto" }); }
}
