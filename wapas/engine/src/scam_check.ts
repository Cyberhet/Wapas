// Second-scam shield: fixed, explainable red-flag rules for a pasted SMS, WhatsApp
// message or call script. Built for people who were already defrauded and are now
// being targeted again (fake police, fake "recovery agents", refund bait).
//
// It runs in the browser and sends nothing. It flags signs; it never certifies a
// message as safe. Every flag carries the exact words that triggered it.

export type ScamVerdict = "scam" | "suspicious" | "no_signs";
export type ScamKind =
  | "otp" | "collect" | "remote" | "police" | "recovery" | "kyc" | "bill" | "prize"
  | "refund" | "fee" | "job" | "invest" | "family" | "link";

export interface ScamHit { rule: string; weight: number; start: number; end: number; text: string; }
export interface ScamLink { url: string; host: string; issues: string[]; }
export interface ScamResult {
  verdict: ScamVerdict;
  score: number;            // 0-100, sum of distinct rule weights, capped
  rules: string[];          // distinct rule ids, strongest first
  kind: ScamKind | null;    // the strongest rule's family, for advice
  hits: ScamHit[];          // non-overlapping spans to highlight, in text order
  links: ScamLink[];
  warning: boolean;         // reads like an awareness message ("beware of...")
}

export const MAX_SCAM_TEXT = 4000;

interface Rule {
  id: string;
  kind: ScamKind | null;
  weight: number;
  critical?: boolean;       // one hit is enough for "scam"
  theme?: boolean;          // descriptive topic; ignored inside awareness messages
  re: RegExp[];
  guard?: (text: string, start: number, end: number) => boolean;   // false drops the hit
}

const around = (text: string, start: number, end: number, before: number, after: number) =>
  text.slice(Math.max(0, start - before), Math.min(text.length, end + after)).toLowerCase();

// "Do not share your OTP" is the bank's own warning, and "fraudsters will ask you to
// share your OTP" describes a scam; neither is a request. The negation has to sit
// right before the verb, so "don't worry, just share the OTP" still counts.
// "nahi to" means "otherwise" in Hinglish and is not a negation.
const NEG_BEFORE = [
  /(?:do not|don'?t|dont|never|not to|kabhi(?: bhi)?)\s+(?:ever\s+)?$/i,
  /\b(?:no (?:bank|one|official|employee|company|agent)|never asks?|will never|won'?t ever|does not ask|doesn'?t ask)\b[^.!?\n]{0,45}$/i,
  /\b(?:fraudsters?|scammers?|criminals|cheats)\b[^.!?\n]{0,60}$/i,
];
const NEG_INSIDE = /\b(?:not|never|mat|na|nahi|nahin|kabhi)\b(?!\s+to\b)|(?:^|\s)(?:न|मत|नहीं)(?=\s|$)/i;
const notNegated = (text: string, start: number, end: number) => {
  const before = text.slice(Math.max(0, start - 72), start);
  return !NEG_BEFORE.some((re) => re.test(before)) && !NEG_INSIDE.test(text.slice(start, end));
};
// "Beware of fake recovery agents" warns about the offer; it is not the offer.
const notWarnedAgainst = (text: string, start: number) =>
  !/\b(?:beware|fake|fraudulent|bogus|never trust|don'?t trust|do not trust)\b|सावधान|फर्जी/i.test(text.slice(Math.max(0, start - 50), start));
const notNearSecret = (text: string, start: number, end: number) =>
  !/\b(otp|pin|cvv|password)\b|ओटीपी|पिन/.test(around(text, start, end, 40, 40));

// A postal "pin code" is not a PIN.
const SECRET = String.raw`(?:otp|one[- ]time password|upi pin|m-?pin|atm pin|pin(?! ?code)|cvv|password|passcode|(?:verification|whatsapp|security|secret|login|\d[- ]digit) code)`;
const SAY = String.raw`(?:batao|bata do|bata dijiye|bataiye|bataye|batayein|bhejo|bhej do|bhejiye|bhejein|de do|dijiye|share karo|share kar do|share kijiye|share karein|forward karo|forward kar do|bolo|boliye|padh ke sunao)`;

const RULES: Rule[] = [
  { id: "ask_secret", kind: "otp", weight: 70, critical: true, guard: notNegated, re: [
    new RegExp(String.raw`\b(?:share|send|tell|give|forward|read out|provide|whatsapp)\b[^.!?\n]{0,30}?\b${SECRET}\b`, "gi"),
    new RegExp(String.raw`\b${SECRET}\b[^.!?\n]{0,30}?\b${SAY}\b`, "gi"),
    /\b(?:send|forward|tell|share)\b (?:me |us )?(?:back )?(?:the|that|this) (?:\d[- ]digit )?code\b/gi,
    /(?:ओटीपी|OTP|पिन|PIN|पासवर्ड)[^।.!?\n]{0,30}?(?:बताएं|बताइए|बताओ|बता दो|बता दीजिए|भेजें|भेजो|भेज दो|शेयर करें|दे दो|दीजिए)/g,
  ] },
  { id: "pin_to_receive", kind: "collect", weight: 70, critical: true, re: [
    /\b(?:enter|put|type|daalo|dalo|daaliye|daal do|dale)\b[^.!?\n]{0,25}?\b(?:upi )?pin\b[^.!?\n]{0,45}?\b(?:receive|get|credit|credited|milenge|milega|aayenge|aa jayenge|refund|cashback|prize|reward)/gi,
    /\b(?:receive|get|claim)\b[^.!?\n]{0,35}?\b(?:money|amount|payment|refund|cashback|prize|reward)\b[^.!?\n]{0,35}?\b(?:enter|put|type)\b[^.!?\n]{0,15}?\bpin\b/gi,
    /\bpin\b[^.!?\n]{0,10}?\b(?:daalo|dalo|daaliye|daal do|dale|enter karo|enter karein|enter kare)\b[^.!?\n]{0,45}?\b(?:receive|credit|milenge|milega|aayenge|aa jayenge|aa jaenge)/gi,
    /\b(?:paise|paisa|money|amount|payment)\b[^.!?\n]{0,15}?\b(?:lene|pane|receive karne)\b[^.!?\n]{0,10}?\bke liye\b[^.!?\n]{0,15}?\bpin\b/gi,
    /(?:पिन|PIN)[^।\n]{0,30}?(?:डालें|डालो|डाल दो)[^।\n]{0,30}?(?:मिलेंगे|मिलेगा|आ जाएंगे)/g,
  ] },
  { id: "collect_request", kind: "collect", weight: 40, re: [
    /\b(?:approve|accept|pay)\b[^.!?\n]{0,30}?\b(?:collect )?(?:request|req)\b/gi,
    /\brequest\b[^.!?\n]{0,20}?\b(?:approve|accept) (?:karo|kar do|kijiye|karein)\b/gi,
  ] },
  { id: "mistake_return", kind: "collect", weight: 30, re: [
    /\b(?:by mistake|wrongly (?:sent|transferred|credited)|galti se|accidentally (?:sent|transferred))\b/gi,
    /गलती से/g,
  ] },
  { id: "remote_app", kind: "remote", weight: 65, critical: true, guard: notNegated, re: [
    /\b(?:any ?desk|team ?viewer|quick ?support|rust ?desk|airdroid|screen ?shar(?:e|ing)|share (?:your|apni|apna) screen)\b/gi,
  ] },
  { id: "install_app", kind: "remote", weight: 30, re: [
    /\b(?:install|download)\b[^.!?\n]{0,30}?\b(?:app|apk|application|file)\b/gi,
    /\b[\w-]+\.apk\b/gi,
  ] },
  { id: "police_threat", kind: "police", weight: 65, critical: true, theme: true, re: [
    /\bdigital(?:ly)? (?:arrest|custody)\b/gi,
    /\b(?:arrest warrant|money laundering|drugs? (?:in|found in|inside) (?:your|the|a) (?:parcel|package|courier)|illegal (?:parcel|items|passports?)|under investigation)\b/gi,
    /\b(?:cbi|ncb|narcotics|customs (?:officer|department)|cyber ?(?:crime )?police|crime branch|enforcement directorate|trai|(?:mumbai|delhi) police)\b[^.!?\n]{0,80}?\b(?:arrest|warrant|case|fir|illegal|drugs|laundering|disconnect|blocked|video call|stay on (?:the )?call)/gi,
    /डिजिटल अरेस्ट|गिरफ्तार|गिरफ़्तार|वारंट|मनी लॉन्ड्रिंग/g,
  ] },
  { id: "recovery_offer", kind: "recovery", weight: 50, guard: (t, s) => notWarnedAgainst(t, s), re: [
    /\b(?:recover|get back|return|refund|wapas (?:dila|kara|la))\w*\b[^.!?\n]{0,40}?\b(?:lost|stolen|fraud|scam|scammed|cheated|frozen|blocked|hold)\b[^.!?\n]{0,25}?\b(?:money|amount|funds|paise|paisa|rakam)\b/gi,
    /\b(?:money|amount|funds|paise|paisa|rakam)\b[^.!?\n]{0,30}?\b(?:wapas|vapas)\b[^.!?\n]{0,25}?\b(?:dila|kara|mil|la)\w*/gi,
    /\b(?:lost|stolen|fraud|scammed|cheated|frozen|blocked|held)\b[^.!?\n]{0,15}?\b(?:money|amount|funds)\b[^.!?\n]{0,40}?\b(?:returned|refunded|recovered|released|credited back)\b/gi,
    /\b(?:recovery|refund|claim) (?:agents?|officers?|team|department|cell|specialists?|experts?)\b/gi,
    /(?:पैसे|रकम|राशि)[^।\n]{0,25}?(?:वापस)[^।\n]{0,25}?(?:दिला|करा|मिल)/g,
  ] },
  { id: "account_threat", kind: "kyc", weight: 45, theme: true,
    guard: (t, s, e) => !/as (?:per )?(?:your )?request|as requested|at your request/.test(around(t, s, e, 40, 40)), re: [
    /\b(?:kyc|pan|aadhaa?r|re-?kyc)\b[^.!?\n]{0,40}?\b(?:expire[ds]?|expiring|pending|suspend(?:ed)?|block(?:ed)?|deactivat(?:e|ed)|band|not (?:updated|linked|verified)|update (?:now|immediately|your|kare|karein|karo|kijiye|karne|karna|today)|will be)\b/gi,
    /\b(?:your|aapka|aapke|ur)\b[^.!?\n]{0,25}?\b(?:account|a\/c|card|wallet|sim|number|khata)\b[^.!?\n]{0,30}?\b(?:will be|has been|is being|is|ho jayega|ho jaega|hoga|kar diya jayega)\b[^.!?\n]{0,15}?\b(?:block(?:ed)?|suspend(?:ed)?|deactivat(?:ed)?|frozen|freeze|band|closed|disconnect(?:ed)?|terminated)\b/gi,
    /\b(?:aapka|aapke|apka|apke|tumhara)\b[^.!?\n]{0,25}?\b(?:account|khata|card|sim|number|wallet)\b[^.!?\n]{0,20}?\b(?:band|block|suspend|freeze)\b[^.!?\n]{0,10}?\b(?:ho jayega|ho jaega|kar diya jayega|kar diya jaega|hoga)\b/gi,
    /(?:केवाईसी|KYC|खाता|अकाउंट|सिम)[^।.!?\n]{0,40}?(?:बंद|ब्लॉक|निलंबित)/g,
  ] },
  { id: "bill_threat", kind: "bill", weight: 50, theme: true,
    guard: (t, s, e) => !/maintenance|scheduled|outage|shutdown|planned/.test(around(t, s, e, 60, 60)), re: [
    /\b(?:electricity|bijli|light|power|gas)\b[^.!?\n]{0,60}?\b(?:disconnect(?:ed|ion)?|cut|kat|kaat|band)\b/gi,
    /बिजली[^।\n]{0,40}?(?:काट|कट|बंद)/g,
  ] },
  { id: "prize", kind: "prize", weight: 50, theme: true, re: [
    /\b(?:you have won|you've won|you won(?!['’])|winner of|lottery|kbc|lucky draw|jackpot|prize money|inaam)\b/gi,
    /\bcongratulations\b[^.!?\n]{0,40}?\b(?:won|winner|selected|prize|lottery|gift)\b/gi,
    /\b(?:free money|free cash|easy money|money for free|free ka paisa|paisa free|free paisa)\b/gi,
    /इनाम|लॉटरी|मुफ़्त पैसे|मुफ्त पैसे|मुफ़्त पैसा|मुफ्त पैसा/g,
  ] },
  { id: "refund_bait", kind: "refund", weight: 30, re: [
    /\b(?:refund|cashback|reward points?|bonus|income tax refund)\b[^\n]{0,60}?\b(?:click|claim|redeem|link)\b/gi,
  ] },
  { id: "fee_first", kind: "fee", weight: 45, re: [
    /\b(?:pay|deposit|transfer|send|jama karo|jama kare|bhejo)\b[^.!?\n]{0,40}?\b(?:fee|fees|charge|charges|deposit|tax|gst|amount)\b[^.!?\n]{0,40}?\b(?:to|for|before|tabhi)\b[^.!?\n]{0,20}?\b(?:get|receive|release|claim|unlock|activate|process|withdraw|milega|milenge)\b/gi,
    /\b(?:registration|processing|release|clearance|verification|security|file|insurance|courier) (?:fee|fees|charge|charges|amount|deposit)\b/gi,
    /\b(?:verification|fee|charge|charges|processing|file|registration|release|clearance)\b[^.!?\n]{0,30}?\d[\d,]*\s*(?:rupaye|rupees|rupiya|rs)?\s*(?:bhejo|bhej do|bhejiye|jama karo|jama kare|pay karo|transfer karo)\b/gi,
    /(?:फीस|शुल्क)[^।\n]{0,25}?(?:जमा|भरें|भेजें)/g,
  ] },
  { id: "instant_loan", kind: "fee", weight: 20, re: [
    /\bloan\b[^.!?\n]{0,40}?\b(?:approved|sanctioned|pre-approved)\b[^.!?\n]{0,20}?\b(?:instantly|instant|today|now)\b/gi,
  ] },
  { id: "job_offer", kind: "job", weight: 55, theme: true, re: [
    /\b(?:part[- ]time (?:job|work)|work from home|ghar baithe|online job|daily (?:income|earning)|like (?:youtube )?videos|rate (?:hotels|products|movies)|prepaid task|telegram task|task based)\b/gi,
    /\bearn\b[^.!?\n]{0,30}?\b(?:daily|per day|a day|every day|weekly|per week|from home)\b/gi,
  ] },
  { id: "investment", kind: "invest", weight: 55, theme: true, re: [
    /\b(?:guaranteed (?:returns?|profit|income)|double your money|paisa double|\d+ ?% (?:daily|weekly|monthly|per day) (?:returns?|profit)|stock (?:tips|market) (?:group|class|vip)|ipo allotment|crypto (?:trading|profit|investment))\b/gi,
  ] },
  { id: "new_number", kind: "family", weight: 45, re: [
    /\b(?:this is my new number|my new number|(?:my|mera) (?:old )?(?:phone|mobile) (?:is )?(?:broke|broken|lost|not working|kharab)|mera naya number|naya number hai)\b/gi,
  ] },
  { id: "mobile_helpline", kind: null, weight: 25, re: [
    /\b(?:call|contact|whatsapp|customer care|helpline|support|officer|executive)\b[^0-9\n]{0,25}?(?:\+?91[\s-]?)?[6-9]\d{9}\b/gi,
  ] },
  { id: "chat_handle", kind: null, weight: 15, re: [
    /\b(?:telegram|whatsapp)\b[^.!?\n]{0,20}?@\w{3,}/gi,
    /\b(?:join|contact)\b[^.!?\n]{0,20}?\btelegram\b/gi,
  ] },
  { id: "secrecy", kind: null, weight: 20, guard: notNearSecret, re: [
    /\b(?:don'?t|do not|dont) (?:tell|inform) (?:anyone|anybody|your family|family|the bank|police)\b/gi,
    /\bkeep (?:this|it) (?:secret|confidential)\b/gi,
    /\bkisi ko (?:mat|na) bata\w*/gi,
  ] },
  { id: "urgency", kind: null, weight: 15, re: [
    /\b(?:within (?:24|48|2|12|1) ?(?:hours?|hrs?)|immediately|urgent(?:ly)?|today itself|last (?:chance|warning|reminder)|tonight|turant|abhi ke abhi|jaldi karo|warna|otherwise your)\b/gi,
    /तुरंत|आज ही|वरना/g,
  ] },
];

// Official domains. Wapas never says a message is safe: an official link only means
// the link itself raised no flag.
const OFFICIAL = [
  "gov.in", "nic.in", "bank.in", "sbi", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com", "axisbank.com",
  "kotak.com", "pnbindia.in", "bankofbaroda.in", "canarabank.com", "unionbankofindia.co.in", "idfcfirstbank.com",
  "yesbank.in", "indusind.com", "paytm.com", "phonepe.com", "pay.google.com", "npci.org.in", "bhimupi.org.in",
  "rbi.org.in", "irctc.co.in", "amazon.in", "amazon.com", "flipkart.com", "airtel.in", "jio.com", "bescom.co.in",
  "mahadiscom.in", "tatapower.com", "bsesdelhi.com", "indiapost.gov.in",
];
const BRANDS = /(?:sbi|hdfc|icici|axis|kotak|pnb|bankofbaroda|canara|paytm|phonepe|gpay|googlepay|npci|bhim|uidai|aadhaa?r|incometax|epfo|rbi|irctc|amazon|flipkart|airtel|jio|bescom|mahadiscom|msedcl|tneb|bses|tatapower|indiapost|india-post|cybercrime|customs)/;
const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "goo.gl", "t.ly", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "tiny.cc",
  "ow.ly", "s.id", "v.gd", "rebrand.ly", "t.co", "shorte.st", "bitly.com"]);
const RISKY_TLD = /\.(?:xyz|top|club|online|site|icu|buzz|live|vip|shop|tk|ml|ga|cf|gq|click|link|rest|cam|work|support|info|cyou|sbs|lol)$/;
const URL_RE = /(?<![@\w.-])(?:https?:\/\/[^\s<>"'()]+|www\.[^\s<>"'()]+|(?:[a-z0-9-]+\.)+(?:com|in|net|org|xyz|top|club|online|site|info|icu|buzz|live|link|vip|shop|co|me|app|io|ly|gl|gd|cc|tk|ml|ga|cf|gq|click|sbi|cyou|sbs|lol)(?:\/[^\s<>"'()]*)?)/gi;
const LINK_WEIGHT: Record<string, number> = { lookalike: 50, ip: 40, punycode: 40, apk: 60, shortener: 25, risky_tld: 25, plain_http: 10 };

function officialHost(host: string): boolean {
  return OFFICIAL.some((d) => host === d || host.endsWith(`.${d}`));
}

export function linkIssues(raw: string): ScamLink {
  const url = raw.replace(/[.,;:!?)]+$/, "");
  const withScheme = /^https?:\/\//i.test(url) ? url : `http://${url}`;
  let host = "";
  let path = "";
  try {
    const u = new URL(withScheme);
    host = u.hostname.toLowerCase();
    path = u.pathname.toLowerCase();
  } catch {
    host = url.toLowerCase();
  }
  const issues: string[] = [];
  const official = officialHost(host);
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) issues.push("ip");
  if (host.split(".").some((p) => p.startsWith("xn--"))) issues.push("punycode");
  if (SHORTENERS.has(host)) issues.push("shortener");
  if (!official && RISKY_TLD.test(host)) issues.push("risky_tld");
  if (!official && BRANDS.test(host.replace(/\./g, "-"))) issues.push("lookalike");
  if (path.endsWith(".apk")) issues.push("apk");
  if (!official && /^http:\/\//i.test(url) && !issues.length) issues.push("plain_http");
  return { url, host, issues };
}

// An awareness message names scam themes in order to warn about them.
const AWARENESS = /\b(?:beware|be aware|be careful|fraudsters?|scammers?|never asks?|will never|do not fall|don'?t fall|stay safe|stay alert|fraud alert|safety tip)\b|सावधान|सतर्क|धोखाधड़ी से बचें|कभी नहीं मांगता/i;

export function checkMessage(input: string): ScamResult {
  const text = String(input ?? "").slice(0, MAX_SCAM_TEXT);
  const warning = AWARENESS.test(text);
  const found: ScamHit[] = [];
  const ruleWeight = new Map<string, number>();
  const kindOf = new Map<string, ScamKind | null>();
  const critical = new Set<string>();

  for (const rule of RULES) {
    if (warning && rule.theme) continue;
    for (const re of rule.re) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const start = m.index ?? 0;
        const end = start + m[0].length;
        if (rule.guard && !rule.guard(text, start, end)) continue;
        found.push({ rule: rule.id, weight: rule.weight, start, end, text: m[0] });
        ruleWeight.set(rule.id, rule.weight);
        kindOf.set(rule.id, rule.kind);
        if (rule.critical) critical.add(rule.id);
      }
    }
  }

  const links: ScamLink[] = [];
  for (const m of text.matchAll(URL_RE)) {
    const link = linkIssues(m[0]);
    links.push(link);
    const start = m.index ?? 0;
    for (const issue of link.issues) {
      const id = `link_${issue}`;
      found.push({ rule: id, weight: LINK_WEIGHT[issue], start, end: start + link.url.length, text: link.url });
      ruleWeight.set(id, LINK_WEIGHT[issue]);
      kindOf.set(id, issue === "apk" ? "remote" : "link");
      if (issue === "apk") critical.add(id);
    }
  }

  const rules = [...ruleWeight.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id]) => id);
  const score = Math.min(100, [...ruleWeight.values()].reduce((a, b) => a + b, 0));
  const verdict: ScamVerdict = critical.size || score >= 55 ? "scam" : score >= 20 ? "suspicious" : "no_signs";
  // Advice follows what the message is about; a bad link only decides it when nothing else does.
  const strongest = rules.find((id) => kindOf.get(id) && kindOf.get(id) !== "link") ?? rules.find((id) => kindOf.get(id)) ?? null;
  const kind = strongest ? kindOf.get(strongest) ?? null : null;

  // Keep the strongest hit wherever spans overlap, then return them in reading order.
  const hits: ScamHit[] = [];
  for (const h of [...found].sort((a, b) => b.weight - a.weight || a.start - b.start)) {
    if (!hits.some((k) => h.start < k.end && k.start < h.end)) hits.push(h);
  }
  hits.sort((a, b) => a.start - b.start);
  return { verdict, score, rules, kind, hits, links, warning };
}
