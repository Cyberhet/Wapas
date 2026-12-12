// Guided recovery: a deterministic orchestrator over the engine. No model, no I/O, no clock.
// It reads a short statement with fixed rules, treats everything it reads as a proposal,
// shows the engine's plan at once (provisional while facts are missing), asks the most
// urgent unanswered question, and builds the case from confirmed answers only.
import { assess, istDate } from "./index.ts";
import type { AccountType, Assessment, BankCategory, CaseFacts, CustomerAction, Fault, HolderType } from "./types.ts";
import {
  buildStrategy, findContradictions, newModel, nextAction, parseEvidenceText, provKey, sameValue,
} from "./workspace.ts";
import type { Candidate, CaseModel, Contradiction, Source, StrategyAction } from "./workspace.ts";

export type Intent = "lost_money" | "unauthorised_debit" | "bank_rejected" | "paid_scammer" | "partial_recovery" | "unknown";
export type QuestionId = "ncrp" | "bank" | "amount" | "when" | "how" | "recovered" | "bankName" | "accountType" | "holderType" | "compensationUsedBefore";
/** Plain facts about how the money left. The engine's fault category is derived, never asked. */
export type How = "paid_myself" | "forced" | "shared_otp" | "without_me" | "bank_error" | "unsure";
export type BankName = "sbi" | "hdfc" | "icici" | "axis" | "kotak" | "pnb" | "bob" | "canara" | "union" | "payments_bank" | "other";

export interface Ncrp { done: boolean; at?: string | null; ack?: string | null }
export interface BankReport { done: boolean; at?: string | null }
export interface Answers {
  ncrp?: Ncrp; bank?: BankReport; amount?: number;
  when?: string | null;               // null: the user does not remember yet
  how?: How; recovered?: number; bankName?: BankName;
  accountType?: AccountType; holderType?: HolderType; compensationUsedBefore?: boolean | null;
}
export interface Proposals {
  amount?: number;                    // exactly one amount was read as lost
  amountChoices?: number[];           // several different amounts: the user must pick, we never guess
  recovered?: number;                 // an amount described as coming back
  when?: string;
  whenUnknown?: boolean;              // "I don't know when it happened"
  reference?: string;
  ack?: string;
  bankName?: BankName;                // a bank named in the text; highlighted, never chosen
  how?: How;                          // e.g. "OTP nahi diya"; highlighted, never chosen
  debits?: number;                    // "do baar", "twice": more than one payment was described
  ai?: AiField[];                     // proposals that came from the optional AI reader, not the fixed rules
}
export type AiField = "amount" | "when" | "bankName" | "how" | "debits";
export interface GuideState {
  v: 2;
  text: string;                       // what the user wrote (trimmed, capped)
  intent: Intent;
  proposals: Proposals;               // read from the text; never facts until confirmed
  answers: Answers;
  extra: QuestionId[];                // questions the user opted into later ("I got money back")
  synced: Answers | null;             // answers last handed to the workspace
}
export interface Question {
  id: QuestionId;
  proposal?: string | number;         // value read from the user's own words, offered for confirmation
  choices?: number[];                 // several amounts read; pick one or enter another
  suggested?: string;                 // a reply the statement points to; highlighted only
  options?: string[];
}

export const MAX_TEXT = 2000;
const MAX_PAISE = 1_000_000_000; // ₹1 crore
export const HOW_OPTIONS: How[] = ["paid_myself", "forced", "shared_otp", "without_me", "bank_error", "unsure"];
const HOW_FAULT: Record<How, Fault> = { paid_myself: "customer", forced: "customer", shared_otp: "customer", without_me: "third_party", bank_error: "bank", unsure: "unknown" };
/** 2026 Directions para 4(15A): which customer-fault situations are named as "fraudulent EBTs". */
const HOW_ACTION: Partial<Record<How, CustomerAction>> = { paid_myself: "voluntary", forced: "coerced", shared_otp: "shared_credentials" };
export const BANK_OPTIONS: BankName[] = ["sbi", "hdfc", "icici", "axis", "kotak", "pnb", "bob", "canara", "union", "payments_bank", "other"];
const BANK_CATEGORY: Record<BankName, BankCategory> = {
  sbi: "commercial", hdfc: "commercial", icici: "commercial", axis: "commercial", kotak: "commercial", pnb: "commercial",
  bob: "commercial", canara: "commercial", union: "commercial", payments_bank: "payments", other: "unknown",
};
export const ACCOUNT_COMMON: AccountType[] = ["savings", "bsbd", "unknown"];
const ACCOUNTS: AccountType[] = ["unknown", "savings", "bsbd", "current_msme", "current_individual_le25l", "credit_card_le5l", "credit_card_gt5l", "current_other", "ppi"];
const HOLDERS: HolderType[] = ["individual", "sole_proprietor", "other", "unknown"];
const INTENTS: Intent[] = ["lost_money", "unauthorised_debit", "bank_rejected", "paid_scammer", "partial_recovery", "unknown"];
const QUESTIONS: QuestionId[] = ["ncrp", "bank", "amount", "when", "how", "recovered", "bankName", "accountType", "holderType", "compensationUsedBefore"];

/* ───────────── reading the statement ───────────── */

// First match wins. Only these situations are recognised; anything else is "unknown"
// and the user is simply asked the questions.
const INTENT_RULES: [Intent, RegExp][] = [
  ["bank_rejected", /\b(reject\w*|declin\w*|denied|refused)\b|\bmy (own )?(fault|mistake)\b|\b(bank|they) (says?|said|told me|is saying)\b.{0,30}\b(fault|mistake|negligen\w*)|अस्वीकार|रिजेक्ट|मना कर|खारिज|ख़ारिज|\bkharij\b|meri galti|मेरी गलती/i],
  ["partial_recovery", /\b(partial\w*|part of|only (got|received|returned|refunded)|some of (my|the) money)\b|\b(got|received|get|getting)\b.{0,30}\bback\b|\b(got|received|get|getting) (a |my |some )?(partial )?refund\b|\brefunded\b|\bpartial refund\b|आंशिक|कुछ ही पैसे|आधे पैसे|वापस (मिल|आ)|wapas (mil|aa)/i],
  ["unauthorised_debit", /\bhack(ed|er|ers)?\b|\b(maine|mene) (nahi|nhi|nahin) kiya\b|without (my )?(permission|knowledge|consent)|\bsomeone (took|debited|withdrew|stole)\b|\bunauthori[sz]ed\b|\bdid ?n[o']t (make|do|authori[sz]e)\b|(जानकारी|अनुमति) के बिना|किसी ने|bina bataye|bina puche/i],
  ["paid_scammer", /\b(i|we) (paid|sent|transferred)\b|(?<!\b(?:never|not|n't|no)\s+)\bshared (my |the )?(otp|pin)\b|\b(paid|sent|transferred) (it |the money |the amount |money )?(myself|khud)\b|\bvoluntarily\b|\bapproved (a |the )?(collect )?request\b|मैंने .{0,30}(भेजे|भुगतान|पे किया)|ओटीपी (बताया|दिया)|maine .{0,30}(bheje|bhej diye|pay kiya)/i],
  ["lost_money", /\b(lost|scam\w*|fraud\w*|cheat\w*|thug\w*)\b|\bdigital(ly)? arrest\w*|डिजिटल अरेस्ट|ठगी|धोखा|फ्रॉड|गंवा|चले गए|कट गए|chale gaye|chala gaya|kat gaye|kat gaya|nikal gaye/i],
];
/** Which reply the statement points to. A hint only: the user always confirms. */
const HOW_HINT: Partial<Record<Intent, How>> = { paid_scammer: "paid_myself", unauthorised_debit: "without_me" };

export function detectIntent(text: string): Intent {
  const s = String(text ?? "").slice(0, MAX_TEXT);
  for (const [intent, re] of INTENT_RULES) if (re.test(s)) return intent;
  return "unknown";
}

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** today / yesterday / N days ago (also Hindi and Hinglish), relative to asOf. Date only. */
// A date right after "reported", "complained", "told the bank" or "replied" is about that event,
// not about when the money went, so it is not offered as the payment date.
const ABOUT_REPORT = /\b(report\w*|complain\w*|told|informed|repl\w*|said|says|wrote|rejected)\b[^.!?]{0,30}$|शिकायत[^.!?]{0,30}$|shikayat[^.!?]{0,30}$/i;
function relativeDate(text: string, asOf: string): string | undefined {
  const today = istDate(asOf);
  if (!today) return undefined;
  const rules: [RegExp, (m: RegExpMatchArray) => string][] = [
    [/\b(\d{1,2}) days? ago\b|(\d{1,2}) दिन पहले|\b(\d{1,2}) din pehle\b/i, m => addDays(today, -Number(m[1] ?? m[2] ?? m[3]))],
    // Checked before "yesterday", which it contains.
    [/\bday before yesterday\b|(?<![\u0900-\u097F\w])परसों(?![\u0900-\u097F\w])|\bparso[n]?\b/i, () => addDays(today, -2)],
    [/\byesterday\b|(?<![\u0900-\u097F\w])कल(?![\u0900-\u097F\w])|\bkal\b/i, () => addDays(today, -1)],
    [/\btoday\b|(?<![\u0900-\u097F\w])आज(?![\u0900-\u097F\w])|\baaj\b/i, () => today],
    // "on 15 Dec" with no year: this year, or last year if that date is still to come.
    [/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?!\s*,?\s*\d{2,4})/i, m => {
      const mon = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2].toLowerCase()) + 1;
      const day = Number(m[1]);
      let year = Number(today.slice(0, 4));
      const iso = (y: number) => `${y}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (iso(year) > today) year -= 1;
      const d = iso(year);
      return Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).getUTCDate() === day ? d : "";
    }],
  ];
  for (const [re, date] of rules) {
    const m = text.match(re);
    if (m && !ABOUT_REPORT.test(text.slice(0, m.index ?? 0))) { const d = date(m); if (d) return d; }
  }
  return undefined;
}

// A clock time counts as the payment time only when it is clearly tied to the payment date:
// it sits right next to a date phrase ("yesterday at 7 pm", "10 Dec 14:30", "7pm yesterday") that
// resolves to that same date, in a clause that is not about another event (a refund, an SMS, a call,
// the report). Any other clock time outside such clauses makes it ambiguous. Otherwise: date only.
const CLOCK = /\b(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?\s?m\b\.?|\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
const DATE_PHRASE = /\b(?:yesterday|today|kal|aaj|\d{1,2} days? ago|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s*,?\s*\d{4})?|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2})\b|(?<![\u0900-\u097F\w])(?:कल|आज)(?![\u0900-\u097F\w])/gi;
const OTHER_EVENT = /\b(refund\w*|returned|got\s+(?:it\s+|them\s+)?back|received|credited|call\w*|phoned|sms|messag\w*|report\w*|complain\w*|told|informed|replied)\b|वापस|शिकायत|wapas/i;
const CLAUSES = /[.!?;\n]+|,?\s+\b(?:and|but|then|after that|later)\b\s+/i;
const BEFORE_TIME = /^\s*,?\s*(?:at|around|about|by|@)?\s*$/i;
const BEFORE_DATE = /^\s*,?\s*(?:on)?\s*$/i;
function clockTime(text: string, date: string, asOf: string): string | undefined {
  let found: string | undefined;
  let count = 0;
  for (const clause of text.split(CLAUSES)) {
    if (!clause || OTHER_EVENT.test(clause)) continue;
    const dates = [...clause.matchAll(DATE_PHRASE)];
    for (const m of clause.matchAll(CLOCK)) {
      count += 1;
      const start = m.index ?? 0, end = start + m[0].length;
      const tied = dates.some(d => {
        const ds = d.index ?? 0, de = ds + d[0].length;
        const next = de <= start ? BEFORE_TIME.test(clause.slice(de, start)) : end <= ds && BEFORE_DATE.test(clause.slice(end, ds));
        return next && (parseEvidenceText(d[0]).when ?? relativeDate(d[0], asOf))?.slice(0, 10) === date;
      });
      if (!tied) continue;
      let h = Number(m[1] ?? m[4]);
      if (m[3]) {
        if (h < 1 || h > 12) continue;
        h = (h % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
      }
      found = `${String(h).padStart(2, "0")}:${m[2] ?? m[5] ?? "00"}`;
    }
  }
  return count === 1 ? found : undefined;
}

const UNIT: Record<string, number> = { k: 1e3, thousand: 1e3, hazar: 1e3, hazaar: 1e3, "हज़ार": 1e3, "हजार": 1e3, lakh: 1e5, lac: 1e5, "लाख": 1e5 };
// A number counts as money only with a currency word, a unit, or a money verb right before it.
// Dates, times, references and acknowledgement numbers are excluded by those rules.
const MONEY = /(₹|\brs\.?|\binr\b|\brupees?\b)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(k\b|thousand\b|hazaa?r\b|हज़ार|हजार|lakh\b|lac\b|लाख)?\s*(?:(rupees?\b|rupaye\b|rupay\b|rs\b|inr\b|रुपये|रुपए|रु\b)(?!\.?\s*\d))?/gi;
const MONEY_VERB = /\b(lost|paid|sent|took|taken|debited|transferred|stole|for|of|got|received|refunded|returned|invested|deposited|gaye|गए|गंवाए)\s*$/i;
// A plain number right before "kat gaye", "debited", "gone"... is money too ("mere account se 25000 kat gaye").
const MONEY_AFTER = /^\s*(?:(?:rs|rupees?|rupaye|rupay)\b\s*)?(?:(?:got|was|were|has been|have been|had been|ho|hogaye)\s+)?(kat\w*|cut|debit\w*|deduct\w*|gaye|gaya|gayi|gone|lost|chale|chala|nikal\w*|withdrawn|transferred|udd?\w*|कट|गए|गया|चले|निकल)/i;
const COUNT_AFTER = /^\s*(debits?|times|transactions?|payments?|baar|bar|बार|किश्तों|ट्रांजैक्शन)(?![\w\u0900-\u097F])/i;
const RANGE_UNIT = /^\s*(?:ya|or|to|se|या|से)\s+[\d,.]+\s*(k\b|thousand\b|hazaa?r\b|हज़ार|हजार|lakh\b|lac\b|लाख)/i;
const BACK_AFTER = /^\s*(\w+\s+){0,2}(back|refund\w*|returned)\b|^\s*(वापस|wapas)/i;
const BACK_BEFORE = /\b(got|received|refund(ed)?|returned|get)\s+(\w+\s+)?$/i;

export interface MoneyMention { paise: number; back: boolean; sure: boolean }
/**
 * Every amount in the text, with whether it was described as coming back. "sure" amounts
 * carry a currency word, a unit or a money verb; other plain 3-8 digit numbers are kept
 * as unsure so a second amount is never silently ignored.
 */
export function moneyMentions(text: string): MoneyMention[] {
  const out: MoneyMention[] = [];
  for (const m of text.matchAll(MONEY)) {
    const [whole, cur, num, ownUnit, suffix] = m;
    const start = m.index ?? 0;
    const before = text.slice(Math.max(0, start - 30), start);
    const after = text.slice(start + whole.length, start + whole.length + 30);
    if (/[\d:/.-]$/.test(before) || /^[:/.-]\d/.test(after)) continue; // part of a date, time or longer number
    if (COUNT_AFTER.test(after)) continue; // "3 debits", "do baar": a count, not money
    // "10 ya 15 hazar": the unit after the second number applies to the first too.
    const unit = ownUnit ?? after.match(RANGE_UNIT)?.[1];
    const digits = num.replaceAll(",", "");
    const sure = Boolean(cur || unit || suffix || MONEY_VERB.test(before) || MONEY_AFTER.test(after));
    if (!sure && (digits.length < 3 || digits.length > 8 || /^(19|20)\d\d$/.test(digits))) continue; // years, references
    if (sure && !cur && !suffix && !unit && digits.length > 8) continue;
    const rupees = Number(digits) * (unit ? UNIT[unit.toLowerCase()] ?? 1 : 1);
    if (!Number.isFinite(rupees) || rupees <= 0) continue;
    out.push({ paise: Math.round(rupees * 100), back: BACK_AFTER.test(after) || BACK_BEFORE.test(before), sure });
  }
  return out;
}

// Banks named in the text. Only unambiguous names: "Paytm" alone is an app, not a bank.
const BANK_HINTS: [BankName, RegExp][] = [
  ["payments_bank", /\b(paytm|airtel|india post) payments? bank\b|\bippb\b/i],
  ["sbi", /\bsbi\b|\bstate bank\b|एसबीआई|स्टेट बैंक/i],
  ["hdfc", /\bhdfc\b|एचडीएफसी/i], ["icici", /\bicici\b|आईसीआईसीआई/i], ["axis", /\baxis bank\b|एक्सिस/i],
  ["kotak", /\bkotak\b|कोटक/i], ["pnb", /\bpnb\b|punjab national|पंजाब नेशनल/i],
  ["bob", /\bbank of baroda\b|\bbaroda bank\b|बैंक ऑफ़? बड़ौदा/i], ["canara", /\bcanara\b|केनरा/i],
  ["union", /\bunion bank\b|यूनियन बैंक/i],
];
// How the money went, from plain words. Negations are checked first: "OTP nahi diya" is not "shared OTP".
const NO_OTP = /\b(otp|pin)\b.{0,12}\b(nahi|nahin|nhi|never|not)\b|\b(didn'?t|did not|never|not)\b.{0,10}\b(share[ds]?|sharing|give|given|gave|tell|told)\b.{0,15}\b(otp|pin)\b|\bno (otp|pin)\b|\bwithout (sharing |giving )?(an? |any |the )?(otp|pin)\b|(ओटीपी|otp|पिन).{0,8}नहीं/i;
const SHARED_OTP = /\b(shared|gave|told|entered|share kiya|bata diya|de diya)\b.{0,15}\b(otp|pin)\b|\b(otp|pin)\b.{0,12}\b(de diya|diya|bata diya|bataya|share kiya|shared|gave|told)\b|ओटीपी (बताया|दिया|बता दिया|दे दिया)/i;
const PAID_MYSELF = /\b(i|we|maine|mene) (paid|sent|transferred|approved|invested|deposited|bheje|bhej diye|pay kiya)\b|\b(paid|sent|transferred) (it|the money|the amount|money)?\s*(myself|ourselves|khud)\b|\bvoluntarily\b|\bapproved (a |the )?(collect )?request\b|\bscanned (a |the )?qr\b|मैंने .{0,30}(भेजे|भुगतान|पे किया)/i;
// Coercion / "digital arrest": threatened, fake police/CBI/customs, blackmail. Checked before OTP and payment hints.
const COERCED = /\bdigital(ly)? arrest\w*|\b(threat\w*|blackmail\w*|dhamk\w*|darr?a(ya|ke|kar)|dara diya)\b|\b(fake |nakli )?(police|cbi|customs|ed|narcotics|ncb|trai)\b.{0,25}\b(bankar|ban ?ke|banke|posing|pretend\w*|officer|wala|wale)\b|\b(arrest|giraftar|girftar|jail)\b.{0,30}\b(karne|kar denge|threat|dhamki|warrant|bola|said|told)\b|डिजिटल अरेस्ट|धमकी|धमका|डराकर|डरा कर|गिरफ्तार/i;
const BANK_ERROR = /\b(debited twice|double debit|deducted twice|failed (transaction|payment)|technical (error|glitch))\b|\bpaisa kat gaya (par|lekin) (payment )?(fail|nahi)\b/i;
const NOT_ME = /\bhack(ed|er|ers)?\b|\bsomeone (took|debited|withdrew|stole)\b|\b(maine|mene) (nahi|nhi|nahin) kiya\b|\bdid ?n[o']t (make|do|authori[sz]e)\b|without (my )?(permission|knowledge|consent)|\bunauthori[sz]ed\b|bina bataye|bina puche|(जानकारी|अनुमति) के बिना/i;
function howHint(s: string): How | undefined {
  if (BANK_ERROR.test(s)) return "bank_error";
  if (COERCED.test(s)) return "forced";
  const paid = PAID_MYSELF.test(s), notMe = NOT_ME.test(s);
  if (paid && notMe) return undefined; // both readings plausible: ask
  if (paid) return "paid_myself";
  if (notMe) return "without_me";
  // "never shared OTP" only rules out one way; on its own it does not mean the debit was unauthorised.
  if (!NO_OTP.test(s) && SHARED_OTP.test(s)) return "shared_otp";
  return undefined;
}
const COUNT_WORD: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5 };
function debitCount(s: string): number | undefined {
  if (/\btwice\b/i.test(s)) return 2;
  const m = s.match(/(?:^|[^\w\u0900-\u097F])(\d|two|three|four|five|do|teen|chaa?r|paanch|दो|तीन|चार|पांच|पाँच)\s*(baar|bar|times|transactions?|payments?|debits?|किश्तों|बार|ट्रांजैक्शन)/i);
  if (!m) return undefined;
  const n = /^\d$/.test(m[1]) ? Number(m[1]) : COUNT_WORD[m[1].toLowerCase()];
  return n && n > 1 && n <= 9 ? n : undefined;
}

/** Start a guide from a free-text statement. Nothing read here is a fact yet. */
export function startGuide(text: string, asOf: string): GuideState {
  const s = String(text ?? "").trim().slice(0, MAX_TEXT);
  const parsed = parseEvidenceText(s);
  const proposals: Proposals = {};
  const all = moneyMentions(s);
  // Plain numbers count only next to a clear amount; alone they could be anything.
  const mentions = (all.some(m => m.sure) ? all : []).filter(m => m.paise <= MAX_PAISE);
  const lost = [...new Set(mentions.filter(m => !m.back).map(m => m.paise))];
  const back = [...new Set(mentions.filter(m => m.back).map(m => m.paise))];
  if (lost.length === 1) proposals.amount = lost[0];
  else if (lost.length > 1) proposals.amountChoices = lost.slice(0, 5);
  if (back.length === 1) proposals.recovered = back[0];
  const explicit = parsed.when && !ABOUT_REPORT.test(s.slice(0, Math.max(0, s.search(/\d{1,4}[-/.]\d|\d{1,2}[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i)))) ? parsed.when : undefined;
  const when = explicit ?? relativeDate(s, asOf);
  if (when && when.slice(0, 10) <= (istDate(asOf) ?? "9999")) proposals.when = when;
  const clock = proposals.when?.length === 10 ? clockTime(s, proposals.when, asOf) : undefined;
  const timed = clock ? `${proposals.when}T${clock}:00+05:30` : undefined;
  if (timed && Date.parse(timed) <= Date.parse(asOf)) proposals.when = timed;
  if (/\b(don'?t|do not|can'?t|cannot|not sure)\b.{0,20}\b(know|remember|recall|sure)?\b.{0,15}\b(when|date|time|day)\b|pata nahi kab|याद नहीं/i.test(s)) proposals.whenUnknown = true;
  if (parsed.reference) proposals.reference = parsed.reference;
  if (parsed.ackNumber) proposals.ack = parsed.ackNumber;
  const bank = BANK_HINTS.find(([, re]) => re.test(s));
  if (bank) proposals.bankName = bank[0];
  const how = howHint(s);
  if (how) proposals.how = how;
  const debits = debitCount(s);
  if (debits) proposals.debits = debits;
  let intent = detectIntent(s);
  if (intent === "unknown" && (proposals.amount !== undefined || proposals.amountChoices) && /\b(kat|cut|debit|deduct|gaye|gone|nikal)|कट|निकल/i.test(s)) intent = "lost_money";
  if (proposals.recovered !== undefined && intent !== "bank_rejected") intent = "partial_recovery";
  return { v: 2, text: s, intent, proposals, answers: {}, extra: [], synced: null };
}

/* ───────────── choosing the next question ───────────── */

const is2027 = (when?: string | null) => typeof when === "string" && when >= "2027-01-01";
export const faultOf = (a: Answers): Fault => (a.how ? HOW_FAULT[a.how] : "unknown");

/**
 * The questions this case needs, most urgent first: the two reports that protect the
 * money, then what is needed to compute liability and deadlines, then refinements.
 * Questions the rules do not use for this case are never asked.
 */
export function plannedQuestions(state: GuideState): QuestionId[] {
  const a = state.answers;
  const qs: QuestionId[] = ["ncrp", "bank", "amount", "when", "how"];
  if (state.intent === "partial_recovery" || state.extra.includes("recovered")) qs.push("recovered");
  qs.push("bankName");
  const fault = faultOf(a);
  if (a.how !== undefined && (fault === "third_party" || fault === "unknown")) qs.push("accountType");
  if (is2027(a.when) && a.how !== undefined && (fault === "customer" || fault === "unknown")) qs.push("holderType", "compensationUsedBefore");
  return qs;
}

export function nextQuestion(state: GuideState): Question | null {
  const id = plannedQuestions(state).find(q => state.answers[q] === undefined);
  if (!id) return null;
  const p = state.proposals;
  const q: Question = { id };
  if (id === "amount") { if (p.amount !== undefined) q.proposal = p.amount; if (p.amountChoices) q.choices = p.amountChoices; }
  if (id === "recovered" && p.recovered !== undefined) q.proposal = p.recovered;
  if (id === "when") { if (p.when !== undefined) q.proposal = p.when; if (p.whenUnknown) q.suggested = "unknown"; }
  if (id === "how") { q.options = HOW_OPTIONS; const hint = p.how ?? HOW_HINT[state.intent]; if (hint) q.suggested = hint; }
  if (id === "ncrp" && p.ack !== undefined) { q.proposal = p.ack; q.suggested = "yes"; }
  if (id === "bank" && (state.intent === "bank_rejected" || state.intent === "partial_recovery")) q.suggested = "yes";
  if (id === "bankName") { q.options = BANK_OPTIONS; if (p.bankName) q.suggested = p.bankName; }
  if (id === "accountType") q.options = ACCOUNTS;
  if (id === "holderType") q.options = HOLDERS;
  return q;
}

export function progress(state: GuideState): { answered: number; total: number } {
  const qs = plannedQuestions(state);
  return { answered: qs.filter(q => state.answers[q] !== undefined).length, total: qs.length };
}

/* ───────────── recording answers ───────────── */

export type AnswerError = "invalid" | "future" | "before_txn" | "after_report" | "ack_format" | "needs_time" | "too_large";

const isInstant = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/.test(v) && Number.isFinite(Date.parse(v));
function checkInstant(v: unknown, asOf: string, notBefore?: string | null): AnswerError | null {
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return "needs_time";
  if (!isInstant(v) || v < "2000") return "invalid";
  if (Date.parse(v) > Date.parse(asOf)) return "future";
  if (notBefore && Date.parse(v) < Date.parse(notBefore)) return "before_txn";
  return null;
}

/** Validate and record one answer. Returns a new state; the input state is never changed. */
export function answer(state: GuideState, id: QuestionId, value: unknown, asOf: string): { state: GuideState } | { error: AnswerError } {
  const a = state.answers;
  if (!plannedQuestions(state).includes(id)) return { error: "invalid" };
  let v: unknown = value;
  switch (id) {
    case "amount":
    case "recovered": {
      if (typeof v !== "number" || !Number.isInteger(v) || v <= 0) return { error: "invalid" };
      if (v > MAX_PAISE) return { error: "too_large" };
      if (id === "recovered" && a.amount !== undefined && v > a.amount) return { error: "too_large" };
      if (id === "amount" && a.recovered !== undefined && v < a.recovered) return { error: "invalid" };
      break;
    }
    case "when": {
      if (v === null) break;
      const e = checkInstant(v, asOf);
      if (e) return { error: e };
      for (const r of [a.ncrp, a.bank]) if (r?.done && r.at && Date.parse(r.at) < Date.parse(v as string)) return { error: "after_report" };
      break;
    }
    case "how": if (!HOW_OPTIONS.includes(v as How)) return { error: "invalid" }; break;
    case "bankName": if (!BANK_OPTIONS.includes(v as BankName)) return { error: "invalid" }; break;
    case "accountType": if (!ACCOUNTS.includes(v as AccountType)) return { error: "invalid" }; break;
    case "holderType": if (!HOLDERS.includes(v as HolderType)) return { error: "invalid" }; break;
    case "compensationUsedBefore": if (v !== true && v !== false && v !== null) return { error: "invalid" }; break;
    case "ncrp":
    case "bank": {
      const r = v as { done?: unknown; at?: unknown; ack?: unknown } | null;
      if (!r || typeof r !== "object" || typeof r.done !== "boolean") return { error: "invalid" };
      if (!r.done) { v = { done: false }; break; }
      const e = checkInstant(r.at, asOf, a.when);
      if (e) return { error: e };
      if (id === "ncrp") {
        const ack = r.ack === undefined || r.ack === null || r.ack === "" ? null : String(r.ack).replace(/\D/g, "");
        if (ack !== null && ack.length !== 14) return { error: "ack_format" };
        v = { done: true, at: r.at, ack };
      } else v = { done: true, at: r.at };
      break;
    }
    default: return { error: "invalid" };
  }
  const answers: Answers = { ...a, [id]: v };
  // A changed answer can make later questions irrelevant; drop their stale answers.
  const keep = new Set(plannedQuestions({ ...state, answers }));
  for (const q of Object.keys(answers) as QuestionId[]) if (!keep.has(q)) delete answers[q];
  return { state: { ...state, answers } };
}

/** Go back one question: forget the most recent planned answer. */
export function undo(state: GuideState): GuideState {
  const answered = plannedQuestions(state).filter(q => state.answers[q] !== undefined);
  const last = answered[answered.length - 1];
  return last ? reopen(state, last) : state;
}

/** Ask a question again (e.g. "I have now told my bank"). Opt-in questions are added if needed. */
export function reopen(state: GuideState, id: QuestionId): GuideState {
  const answers = { ...state.answers };
  delete answers[id];
  const extra = id === "recovered" && !state.extra.includes(id) ? [...state.extra, id] : state.extra;
  return { ...state, answers, extra };
}

/* ───────────── building the case ───────────── */

/** Where each confirmed value came from. A value read from the text and accepted unchanged is "text". */
export function factSource(state: GuideState, id: "amount" | "when" | "ack" | "recovered"): "text" | "manual" | "disputed" | null {
  const a = state.answers;
  const confirmed = id === "ack" ? a.ncrp?.ack ?? undefined : a[id];
  if (confirmed === undefined || confirmed === null) return null;
  const proposed = state.proposals[id];
  if (id === "amount" && proposed === undefined && state.proposals.amountChoices?.includes(confirmed as number)) return "text";
  if (proposed === undefined) return "manual";
  const field = id === "amount" ? "amountPaise" : id === "when" ? "occurredAt" : id === "recovered" ? "recoveredPaise" : "ncrpAckNumber";
  return sameValue(field, proposed, confirmed) ? "text" : "disputed";
}

const txnRef = (state: GuideState) => state.proposals.reference ?? "PAYMENT-1";

/** Facts from answers alone. Without a confirmed amount and time there is no transaction yet. */
export function factsFrom(state: GuideState, answers: Answers = state.answers): CaseFacts {
  const a = answers;
  const facts: CaseFacts = {
    transactions: a.amount !== undefined && typeof a.when === "string"
      ? [{ id: txnRef(state), occurredAt: a.when, amountPaise: a.amount, bankAlertAt: null }] : [],
    bankCategory: a.bankName ? BANK_CATEGORY[a.bankName] : "unknown",
    accountType: a.accountType ?? "unknown",
    holderType: a.holderType ?? "unknown",
    fault: faultOf(a),
    ...(a.how && HOW_ACTION[a.how] ? { customerAction: HOW_ACTION[a.how] } : {}),
    compensationUsedBefore: a.compensationUsedBefore ?? null,
    reportedToNcrpAt: a.ncrp?.done ? a.ncrp.at ?? null : null,
    ncrpAckNumber: a.ncrp?.done ? a.ncrp.ack ?? null : null,
    reportedToBankAt: a.bank?.done ? a.bank.at ?? null : null,
  };
  if (a.recovered !== undefined) facts.recoveredPaise = a.recovered;
  return facts;
}

/** Confirmed answers → a workspace case. Requires amount and time; everything else may be unknown. */
export function toCase(state: GuideState, at: string): CaseModel | null {
  const facts = factsFrom(state);
  if (!facts.transactions.length) return null;
  const ref = txnRef(state);
  const model = newModel(facts, at);
  const prov: Record<string, Source> = {};
  const candidates: Candidate[] = [];
  const pairs: ["amount" | "when" | "ack" | "recovered", "amountPaise" | "occurredAt" | "ncrpAckNumber" | "recoveredPaise", string | null][] =
    [["amount", "amountPaise", ref], ["when", "occurredAt", ref], ["ack", "ncrpAckNumber", null], ["recovered", "recoveredPaise", null]];
  for (const [id, field, txnId] of pairs) {
    const src = factSource(state, id);
    if (src === null) continue;
    prov[provKey(field, txnId)] = src === "text" ? "text" : "manual";
    // The user typed something different from what they wrote: keep both, unresolved.
    if (src === "disputed") candidates.push({ id: `guide-${id}`, field, txnId, value: state.proposals[id]!, source: "text", status: "open" });
  }
  for (const k of ["reportedToNcrpAt", "reportedToBankAt"] as const) if (facts[k]) prov[provKey(k, null)] = "manual";
  model.provenance = prov;
  model.candidates = candidates;
  model.txnMeta = { [ref]: { group: "A", ...(state.proposals.reference ? {} : { noRef: true }) } };
  return model;
}

export interface Plan {
  model: CaseModel;
  assessment: Assessment;
  actions: StrategyAction[];
  next: StrategyAction | undefined;
  contradictions: Contradiction[];
  provisional: boolean;       // facts are missing, so the plan can still change
  missing: ("amount" | "when")[];
}

/**
 * The live plan, recomputed from the engine after every answer. Available from the first
 * moment: with no confirmed payment yet, the engine still knows the reporting steps, and it
 * gives no liability or deadline it cannot compute. Nothing missing is filled in.
 */
export function plan(state: GuideState, asOf: string): Plan {
  const model = toCase(state, asOf) ?? newModel(factsFrom(state), asOf);
  const assessment = assess(model.facts, asOf);
  const contradictions = findContradictions(model, asOf);
  const actions = buildStrategy(model, assessment, { asOf, contradictions, bankReplyClass: null });
  const missing: ("amount" | "when")[] = [];
  if (state.answers.amount === undefined) missing.push("amount");
  if (typeof state.answers.when !== "string") missing.push("when");
  return { model, assessment, actions, next: nextAction(actions), contradictions,
    provisional: missing.length > 0 || nextQuestion(state) !== null, missing };
}

/** Which workspace module fits the user's situation when they move to the full workspace. */
export function landingModule(state: GuideState): "overview" | "bank" {
  return state.intent === "bank_rejected" && state.answers.bank?.done ? "bank" : "overview";
}

/** 1930 guidance stays prominent until the user says the money was reported. */
export const showEmergency = (state: GuideState | null) => !state || state.answers.ncrp?.done !== true;

/**
 * Facts that changed since the last handoff, for applying to an existing workspace case
 * without discarding what the user did there. Only fields the guide owns are included.
 */
export function changedFacts(state: GuideState): { txn: Partial<Record<"amountPaise" | "occurredAt", unknown>>; caseFields: Partial<CaseFacts>; txnId: string } {
  const now = factsFrom(state), before = factsFrom(state, state.synced ?? {});
  const caseFields: Partial<CaseFacts> = {};
  for (const k of ["bankCategory", "accountType", "holderType", "fault", "customerAction", "compensationUsedBefore", "reportedToNcrpAt", "ncrpAckNumber", "reportedToBankAt", "recoveredPaise"] as const) {
    if (JSON.stringify(now[k] ?? null) !== JSON.stringify(before[k] ?? null)) (caseFields as Record<string, unknown>)[k] = now[k] ?? null;
  }
  const txn: Partial<Record<"amountPaise" | "occurredAt", unknown>> = {};
  const t = now.transactions[0], b = before.transactions[0];
  if (t && t.amountPaise !== b?.amountPaise) txn.amountPaise = t.amountPaise;
  if (t && t.occurredAt !== b?.occurredAt) txn.occurredAt = t.occurredAt;
  return { txn, caseFields, txnId: txnRef(state) };
}
export const markSynced = (state: GuideState): GuideState => ({ ...state, synced: { ...state.answers } });

/* ───────────── optional AI reader ───────────── */

export interface AiReading { amount_paise?: unknown; when?: unknown; bank?: unknown; how?: unknown; debits?: unknown }
/**
 * Fill gaps left by the fixed rules with values from the optional AI reader. Every value is
 * validated against the same allowlists the questions use, never overrides what the rules read,
 * and stays a proposal: the user still confirms each one. Rights are never computed from it.
 */
export function mergeProposals(state: GuideState, reading: AiReading | null | undefined, asOf: string): GuideState {
  if (!reading || typeof reading !== "object") return state;
  const p: Proposals = { ...state.proposals };
  const ai: AiField[] = [...(p.ai ?? [])];
  const amt = reading.amount_paise;
  if (p.amount === undefined && !p.amountChoices && typeof amt === "number" && Number.isInteger(amt) && amt > 0 && amt <= MAX_PAISE) { p.amount = amt; ai.push("amount"); }
  const when = reading.when;
  const today = istDate(asOf) ?? "0000";
  if (p.when === undefined && !p.whenUnknown && typeof when === "string" && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)?)?$/.test(when) && Number.isFinite(Date.parse(when.slice(0, 10))) && when.slice(0, 10) <= today && when >= "2000") {
    p.when = when.length === 10 ? when : (/([+-]\d{2}:\d{2}|Z)$/.test(when) ? when : `${when.slice(0, 16)}:00+05:30`);
    // A clock time must be real (00:00-23:59), or the proposal is dropped; a future time keeps only the date.
    if (p.when.length > 10 && !(/T([01]\d|2[0-3]):[0-5]\d/.test(p.when) && Number.isFinite(Date.parse(p.when)))) p.when = undefined;
    else { if (p.when.length > 10 && Date.parse(p.when) > Date.parse(asOf)) p.when = p.when.slice(0, 10); ai.push("when"); }
  }
  if (p.bankName === undefined && BANK_OPTIONS.includes(reading.bank as BankName) && reading.bank !== "other") { p.bankName = reading.bank as BankName; ai.push("bankName"); }
  if (p.how === undefined && HOW_OPTIONS.includes(reading.how as How) && reading.how !== "unsure") { p.how = reading.how as How; ai.push("how"); }
  const n = reading.debits;
  if (p.debits === undefined && typeof n === "number" && Number.isInteger(n) && n > 1 && n <= 9) { p.debits = n; ai.push("debits"); }
  if (!ai.length) return state;
  p.ai = [...new Set(ai)];
  let intent = state.intent;
  if (intent === "unknown" && p.amount !== undefined) intent = "lost_money";
  return { ...state, intent, proposals: p };
}
/** What the fixed rules could not read, so the AI reader is only asked when it can help. */
export function gaps(state: GuideState): AiField[] {
  const p = state.proposals;
  const out: AiField[] = [];
  if (p.amount === undefined && !p.amountChoices) out.push("amount");
  if (p.when === undefined && !p.whenUnknown) out.push("when");
  if (p.bankName === undefined) out.push("bankName");
  if (p.how === undefined) out.push("how");
  return out;
}

/* ───────────── persistence ───────────── */

function replay(base: GuideState, answers: unknown, asOf: string): GuideState | null {
  let state = base;
  const r = answers && typeof answers === "object" ? answers as Record<string, unknown> : {};
  for (const q of Object.keys(r)) if (!QUESTIONS.includes(q as QuestionId)) return null;
  // Replay until stable: later questions only become valid once earlier ones are answered.
  for (let pass = 0; pass < QUESTIONS.length; pass++) {
    let progressed = false;
    for (const q of QUESTIONS) {
      if (!(q in r) || state.answers[q] !== undefined || !plannedQuestions(state).includes(q)) continue;
      const out = answer(state, q, r[q], asOf);
      if ("error" in out) return null;
      state = out.state; progressed = true;
    }
    if (!progressed) break;
  }
  return Object.keys(r).every(q => state.answers[q as QuestionId] !== undefined) ? state : null;
}

/** Validate stored guide state. Anything malformed is discarded, never partly trusted. */
export function restoreGuide(raw: unknown, asOf: string): GuideState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 2 || typeof r.text !== "string" || !INTENTS.includes(r.intent as Intent)) return null;
  const extra = Array.isArray(r.extra) ? r.extra : [];
  if (!extra.every(q => q === "recovered")) return null;
  // Proposals are re-read from the text, never trusted from storage; answers are replayed through validation.
  const base: GuideState = { ...startGuide(r.text, asOf), intent: r.intent as Intent, extra: extra as QuestionId[] };
  const state = replay(base, r.answers, asOf);
  if (!state) return null;
  if (r.synced === null || r.synced === undefined) return state;
  const synced = replay(base, r.synced, asOf);
  return synced ? { ...state, synced: synced.answers } : null;
}
