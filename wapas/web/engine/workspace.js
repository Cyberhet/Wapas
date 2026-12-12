// Recovery workspace logic. Pure functions over the engine: no I/O, no clock, no model.
// Every outcome shown in the workspace comes from assess(); this file only compares,
// orders and formats engine output and the user's confirmed facts.
import { assess, istDate, regimeFor } from "./index.js";
import { auditBankReply } from "./bank_reply.js";
                                                                                                        

                                                                                                
const SOURCES           = ["ocr", "text", "manual", "bank_reply", "ack", "sample", "report_log"];
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
                                                                    
                                                                                                                         
                                            
export const TXN_FIELDS             = ["amountPaise", "occurredAt", "bankAlertAt"];
export const CASE_FIELDS              = ["reportedToBankAt", "reportedToNcrpAt", "ncrpAckNumber", "recoveredPaise", "bankRespondedAt"];

/** A proposed value with its origin. Never applied to facts until the user accepts it. */
                            
             
                  
                                                              
                                                                           
                 
                                           
                      
 
                            
                  
                    
                         
                    
 
                                                                                  
                                                                                               
                                                                                         
                                                                                             

                            
       
                   
                                                                                                    
                                   
                          
                          
                                 
                                                                                        
                                             
                                                    
                                                                                      
                     
                                                                                                                  
 
                                                                                                       

/* Reporting log: the chronology of how the person reported, kept apart from the facts.
   opened / attempted / contacted are what the person did; they never mark a report as made.
   reported_at is the time the person states and confirms; acknowledgement is an official reference.
   loggedAt is this device's clock when the entry was saved: useful for the person's own memory,
   never proof that a bank or the government received anything. Documentary corroboration is not
   logged here: it is derived from evidence the person adds (SMS, receipt, acknowledgement). */
                                            
                                                                                                  
                                                                                                                                  
export const REPORT_LOG_LIMIT = 40;
const REPORT_KINDS               = ["opened", "attempted", "contacted", "reported_at", "acknowledgement"];
const REPORT_FIELD                                   = { ncrp: "reportedToNcrpAt", bank: "reportedToBankAt" };

export const HISTORY_LIMIT = 15;
const DAY_MS = 86400000;

/* ───────────────────────── value helpers ───────────────────────── */

export const provKey = (field          , txnId               ) => `${txnId ?? "case"}:${field}`;
export const normRef = (ref        ) => String(ref ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const isDateOnly = (v         ) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isInstantField = (f          ) => f === "occurredAt" || f === "bankAlertAt" || f === "reportedToBankAt" || f === "reportedToNcrpAt" || f === "bankRespondedAt";
const isMoneyField = (f          ) => f === "amountPaise" || f === "recoveredPaise";

/** Human label for a field key. Drafts and exports must never print the raw key. */
const FIELD_LABELS                                     = {
  amountPaise: ["Amount", "राशि"],
  occurredAt: ["Transaction time", "लेनदेन का समय"],
  bankAlertAt: ["Bank alert time", "बैंक अलर्ट समय"],
  reportedToBankAt: ["Reported to bank", "बैंक को रिपोर्ट"],
  reportedToNcrpAt: ["Reported to 1930", "1930 को रिपोर्ट"],
  ncrpAckNumber: ["Acknowledgement number", "पावती संख्या"],
  recoveredPaise: ["Recovered amount", "वापस मिली राशि"],
  bankRespondedAt: ["Bank replied", "बैंक ने जवाब दिया"],
};
export const fieldLabel = (field          , lang             )         => {
  const pair = FIELD_LABELS[field];
  return pair ? (lang === "hi" ? pair[1] : pair[0]) : field;
};

/** Comparable form. Instants compare to the minute in IST; date-only values compare by date. */
export function normalize(field          , value         )         {
  if (value === null || value === undefined || value === "") return "";
  if (isMoneyField(field)) return String(Math.round(Number(value)));
  if (field === "ncrpAckNumber") return String(value).replace(/\D/g, "");
  if (isInstantField(field)) {
    if (isDateOnly(value)) return String(value);
    const ms = Date.parse(String(value));
    if (!Number.isFinite(ms)) return String(value);
    return new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16);
  }
  return String(value);
}
export function sameValue(field          , a         , b         )          {
  const x = normalize(field, a), y = normalize(field, b);
  if (isInstantField(field) && (isDateOnly(a) || isDateOnly(b))) return x.slice(0, 10) === y.slice(0, 10);
  return x === y;
}

export function getField(facts           , field          , txnId               )          {
  if (txnId === null) return (facts                                      )[field];
  const t = facts.transactions.find(x => x.id === txnId);
  return t ? (t                                      )[field] : undefined;
}

/** Returns new facts with one field set. A date-only value keeps the existing time of day (or 12:00 IST). */
export function setField(facts           , field          , txnId               , value         )            {
  const current = getField(facts, field, txnId);
  let v          = value;
  if (isInstantField(field) && isDateOnly(value)) {
    const time = typeof current === "string" && current.length >= 16 ? normalize(field, current).slice(11, 16) : "12:00";
    v = `${value}T${time}:00+05:30`;
  }
  if (isMoneyField(field) && v !== null && v !== undefined && v !== "") v = Math.round(Number(v));
  if (v === "") v = null;
  if (txnId === null) return { ...facts, [field]: v };
  return { ...facts, transactions: facts.transactions.map(t => t.id === txnId ? { ...t, [field]: v } : t) };
}

/* ───────────────────────── evidence parsing ───────────────────────── */

const MONTHS                         = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
                                                                                                               

/** Deterministic parse of an SMS, bank reply or acknowledgement. Proposals only. */
export function parseEvidenceText(text        )                 {
  const out                 = {};
  const s = String(text ?? "");
  const ack = s.match(/(?:ack(?:nowledg(?:e)?ment)?|complaint|पावती)\D{0,25}(\d{14})\b/i) ?? s.match(/\b(\d{14})\b/);
  if (ack) out.ackNumber = ack[1];
  const ref = s.match(/(?:UTR|UPI\s*Ref(?:erence)?(?:\s*No)?\.?|Ref(?:erence)?\s*No\.?|RRN)\s*[:#.]?\s*([A-Z0-9]{8,24})/i);
  if (ref && ref[1] !== out.ackNumber) out.reference = ref[1].toUpperCase();
  const amt = s.match(/(?:₹|Rs\.?|INR|रुपये|रुपए)\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (amt) {
    const rupees = Number(amt[1].replaceAll(",", ""));
    if (Number.isFinite(rupees) && rupees > 0 && rupees <= 10000000) out.amountPaise = Math.round(rupees * 100);
  }
  const iso = s.match(/\b(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  const dmy = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/);
  const named = s.match(/\b(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/i);
  const fmt = (y        , m        , d        , hh         , mm         ) => {
    const date = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return undefined;
    return hh ? `${date}T${hh.padStart(2, "0")}:${mm}:00+05:30` : date;
  };
  if (iso) out.when = fmt(iso[1], iso[2], iso[3], iso[4], iso[5]);
  else if (dmy) out.when = fmt(dmy[3], dmy[2], dmy[1], dmy[4], dmy[5]);
  else if (named) out.when = fmt(named[3], MONTHS[named[2].slice(0, 3).toLowerCase()], named[1], named[4], named[5]);
  if (!out.when) delete out.when;
  return out;
}

/** Which transaction a parsed message most likely refers to: same reference, else a unique same-amount match. */
export function matchTransaction(facts           , parsed                )                {
  if (parsed.reference) {
    const hit = facts.transactions.find(t => normRef(t.id) === normRef(parsed.reference ));
    if (hit) return hit.id;
  }
  if (parsed.amountPaise !== undefined) {
    const hits = facts.transactions.filter(t => t.amountPaise === parsed.amountPaise);
    if (hits.length === 1) return hits[0].id;
  }
  return facts.transactions.length === 1 ? facts.transactions[0].id : null;
}

/* ───────────────────────── assessment comparison ───────────────────────── */

                                
                                                               
                                                                      
                                                                                 
                                                                                                   
               
 
                                                                                                                                       
                                 
                            
                              
                      
                        
                                                           
                    
 

export function compareAssessments(a            , b            )                 {
  const pathways                  = [];
  const am = new Map(a.pathways.map(p => [p.id, p]));
  const bm = new Map(b.pathways.map(p => [p.id, p]));
  for (const p of b.pathways) {
    const o = am.get(p.id);
    if (!o) {
      // A newly applicable pathway explains itself through the conditions it does not (yet) meet.
      const unmet = p.conditions.filter(c => c.met !== true).map(c => ({ text: c.text, from: undefined, to: c.met }));
      pathways.push({ id: p.id, kind: p.kind, regime: p.regime, change: "added", toStatus: p.status, toAmount: p.amountPaise, conditions: unmet, cite: p.cite });
      continue;
    }
    const s = o.status !== p.status, m = o.amountPaise !== p.amountPaise;
    if (!s && !m) continue;
    const before = new Map(o.conditions.map(c => [c.text, c.met]));
    const conditions = p.conditions
      .filter(c => before.get(c.text) !== c.met)
      .map(c => ({ text: c.text, from: before.has(c.text) ? before.get(c.text) : undefined, to: c.met }));
    pathways.push({
      id: p.id, kind: p.kind, regime: p.regime, change: s && m ? "status+amount" : s ? "status" : "amount",
      fromStatus: o.status, toStatus: p.status, fromAmount: o.amountPaise, toAmount: p.amountPaise, conditions, cite: p.cite,
    });
  }
  for (const o of a.pathways) {
    if (!bm.has(o.id)) pathways.push({ id: o.id, kind: o.kind, regime: o.regime, change: "removed", fromStatus: o.status, fromAmount: o.amountPaise, conditions: [], cite: o.cite });
  }
  const deadlines                   = [];
  const ad = new Map(a.deadlines.map(d => [d.id, d]));
  const bd = new Map(b.deadlines.map(d => [d.id, d]));
  for (const d of b.deadlines) {
    const o = ad.get(d.id);
    if (!o || o.dueDate !== d.dueDate || o.state !== d.state) {
      deadlines.push({ id: d.id, label: d.label, fromDate: o?.dueDate, toDate: d.dueDate, fromState: o?.state, toState: d.state });
    }
  }
  for (const o of a.deadlines) if (!bd.has(o.id)) deadlines.push({ id: o.id, label: o.label, fromDate: o.dueDate, fromState: o.state });
  const ag = new Set(a.gaps.map(g => g.id)), bg = new Set(b.gaps.map(g => g.id));
  const gapsAdded = [...bg].filter(x => !ag.has(x));
  const gapsRemoved = [...ag].filter(x => !bg.has(x));
  const ar = new Map(a.regimes.map(r => [r.txnId, r.regime]));
  const br = new Map(b.regimes.map(r => [r.txnId, r.regime]));
  const regimes = [...new Set([...ar.keys(), ...br.keys()])]
    .filter(id => ar.get(id) !== br.get(id)).map(id => ({ txnId: id, from: ar.get(id), to: br.get(id) }));
  return { pathways, deadlines, gapsAdded, gapsRemoved, regimes, material: pathways.length > 0 || deadlines.length > 0 || gapsAdded.length > 0 || gapsRemoved.length > 0 || regimes.length > 0 };
}

/* ───────────────────────── evidence intelligence ───────────────────────── */

                                                                                     
                                                                                                                                             
                                
                                                     
                               
                                                                                                         
                                                                                                       
                              
                                                                                  
 

                                      
                                    
                  
                       
                       
                        
                                
                     
 

/** Checkpoints on both sides of every boundary the engine actually uses: each dated deadline's last minute and the first
 *  minute after it (IST, inclusive last day), and one minute either side of each debit. Bounded to [start, stop]. */
const probePoints = (facts           , deadlines            , start        , stop        )           => {
  const pts = new Set        ([start, stop]);
  for (const d of deadlines) {
    if (!d.dueDate) continue;
    for (const ms of [Date.parse(`${d.dueDate}T23:59:00+05:30`), Date.parse(`${addDays(d.dueDate, 1)}T00:01:00+05:30`)]) {
      if (Number.isFinite(ms) && ms > start && ms < stop) pts.add(ms);
    }
  }
  for (const t of facts.transactions) {
    const ms = Date.parse(t.occurredAt);
    if (!Number.isFinite(ms)) continue;
    for (const delta of [-60000, 0, 60000]) {
      if (ms + delta > start && ms + delta < stop) pts.add(ms + delta);
    }
  }
  return [...pts].sort((a, b) => a - b);
};

const diffRank = (d                ) => d.pathways.length * 100 + d.deadlines.length * 10 + d.regimes.length;

/** Rank unresolved material contradictions and missing timestamps using bounded rule-relevant checkpoints.
 *  Never invents actual reporting dates; always flags when urgent 1930/bank reporting comes first. */
export function prioritizeEvidence(facts           , asOf        , contradictions                  = [])                        {
  const requests                        = [];
  const end = Date.parse(asOf);
  const times = facts.transactions.map(t => Date.parse(t.occurredAt)).filter(t => Number.isFinite(t) && t <= end);
  if (!times.length) return requests;
  const urgentReportingFirst = !facts.reportedToBankAt || !facts.reportedToNcrpAt;
  const base = assess(facts, asOf);

  for (const c of contradictions) {
    if (c.impacts[0] === "none" || c.values.length < 2) continue;
    let best                        = null;
    const alts = c.values.map(v => assess(setField(facts, c.field, c.txnId, v.value), asOf));
    for (let i = 0; i < alts.length; i++) {
      for (let j = i + 1; j < alts.length; j++) {
        const d = compareAssessments(alts[i], alts[j]);
        if (!best || diffRank(d) > diffRank(best)) best = d;
      }
    }
    if (best && (best.pathways.length || best.deadlines.length || best.regimes.length)) {
      requests.push({ kind: "contradiction", field: c.field, txnId: c.txnId, diff: best, hypothetical: false, urgentReportingFirst, probeCount: alts.length });
    }
  }

  function compare(field          , txnId               , start        , stop        ) {
    if (!(start < stop) || getField(facts, field, txnId)) return;
    if (requests.some(r => r.field === field && r.txnId === txnId)) return;
    const probes = probePoints(facts, base.deadlines, start, stop);
    const replayed = probes.map(time => assess(setField(facts, field, txnId, new Date(time).toISOString()), asOf));
    let best                        = null;
    for (let i = 0; i < replayed.length; i++) {
      for (let j = i + 1; j < replayed.length; j++) {
        const d = compareAssessments(replayed[i], replayed[j]);
        if (!best || diffRank(d) > diffRank(best)) best = d;
      }
    }
    // Also compare against current baseline if no probe pair differed on deadlines alone.
    if (!best || (!best.pathways.length && !best.deadlines.length)) {
      for (const alt of replayed) {
        const d = compareAssessments(base, alt);
        if (!best || diffRank(d) > diffRank(best)) best = d;
      }
    }
    if (best && (best.pathways.length || best.deadlines.length || best.regimes.length)) {
      requests.push({ kind: "missing", field, txnId, diff: best, hypothetical: true, urgentReportingFirst, probeCount: probes.length });
    }
  }

  const firstDebit = Math.min(...times);
  compare("reportedToBankAt", null, firstDebit, end);
  compare("reportedToNcrpAt", null, firstDebit, end);
  for (const txn of facts.transactions) {
    compare("bankAlertAt", txn.id, Date.parse(txn.occurredAt), end);
  }
  return requests.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "contradiction" ? -1 : 1)
    || b.diff.pathways.length - a.diff.pathways.length
    || b.diff.deadlines.length - a.diff.deadlines.length
    || a.field.localeCompare(b.field)
    || (a.txnId ?? "").localeCompare(b.txnId ?? ""));
}

/** Cross-source comparison of every open candidate against the confirmed facts, ranked by decision impact. */
export function findContradictions(model           , asOf        )                  {
  const groups = new Map                     ();
  for (const c of model.candidates) {
    if (c.status === "rejected") continue;
    if (c.txnId !== null && !model.facts.transactions.some(t => t.id === c.txnId)) continue;
    const k = provKey(c.field, c.txnId);
    groups.set(k, [...(groups.get(k) ?? []), c]);
  }
  const out                  = [];
  for (const [key, cands] of groups) {
    const { field, txnId } = cands[0];
    const values                       = [];
    const confirmedValue = getField(model.facts, field, txnId);
    if (confirmedValue !== undefined && confirmedValue !== null && confirmedValue !== "") {
      values.push({ value: confirmedValue                   , sources: ["confirmed", ...(model.provenance[key] ? [model.provenance[key]] : [])], candidateIds: [], confirmed: true });
    }
    for (const c of cands) {
      const hit = values.find(v => sameValue(field, v.value, c.value));
      if (hit) { if (!hit.sources.includes(c.source)) hit.sources.push(c.source); hit.candidateIds.push(c.id); }
      else values.push({ value: c.value, sources: [c.source], candidateIds: [c.id], confirmed: false });
    }
    if (values.length < 2) continue;
    const results = values.map(v => assess(setField(model.facts, field, txnId, v.value), asOf));
    const affectedPathways = new Set        ();
    const affectedDeadlines = new Set        ();
    let pathway = false, deadline = false, amount = false, information = false;
    for (let i = 1; i < results.length; i++) {
      const d = compareAssessments(results[0], results[i]);
      for (const p of d.pathways) {
        affectedPathways.add(p.id);
        if (p.change === "amount") amount = true; else pathway = true;
        if (p.change === "status+amount") amount = true;
      }
      for (const x of d.deadlines) { affectedDeadlines.add(x.id); deadline = true; }
      if (d.gapsAdded.length || d.gapsRemoved.length || d.regimes.length) information = true;
    }
    if (field === "ncrpAckNumber") information = true;
    const impacts                = [];
    if (pathway) impacts.push("pathway");
    if (deadline) impacts.push("deadline");
    if (amount) impacts.push("amount");
    if (information) impacts.push("information");
    if (!impacts.length) impacts.push("none");
    out.push({ key, field, txnId, values, impacts, affectedPathways: [...affectedPathways], affectedDeadlines: [...affectedDeadlines], blocksDocuments: true });
  }
  const rank                              = { pathway: 0, deadline: 1, amount: 2, information: 3, none: 4 };
  return out.sort((x, y) => rank[x.impacts[0]] - rank[y.impacts[0]]);
}

/** Synchronous deterministic fingerprint for draft-staleness detection (never stored as authenticity proof). */
export function draftSignature(text        )         {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${text.length}:${(h >>> 0).toString(16).padStart(8, "0")}`;
}

function markDraftsOutdated(model           , reason        , at        )                                                    {
  const keys = Object.keys(model.drafts)               ;
  if (!keys.length) return model.draftMeta;
  const next                                        = { ...(model.draftMeta ?? {}) };
  for (const k of keys) {
    const prev = next[k];
    next[k] = { baseSig: prev?.baseSig ?? "", outdated: true, changedReason: reason, updatedAt: prev?.updatedAt ?? at };
  }
  return next;
}

/** Accept one value for a disputed field: facts updated, matching candidates accepted, others rejected. Preserves edited drafts and flags them outdated. */
export function resolveContradiction(model           , c               , chosen                    , at        )            {
  const facts = setField(model.facts, c.field, c.txnId, chosen.value);
  const candidates = model.candidates.map(x => provKey(x.field, x.txnId) !== c.key || x.status === "rejected" ? x
    : { ...x, status: (chosen.candidateIds.includes(x.id) ? "accepted" : "rejected")                        });
  const source = chosen.sources.find(s => s !== "confirmed")                      ;
  const provenance = { ...model.provenance };
  if (!chosen.confirmed && source) provenance[c.key] = source;
  return recordChange({ ...model, candidates, provenance }, facts, at, "resolved", `${c.field}${c.txnId ? `@${c.txnId}` : ""}`);
}

/** Add one reporting-log entry. A stated report time or a 1930 acknowledgement number flows into the facts
    only through the same rules as any other evidence: an empty fact is filled (the person typed and confirmed it),
    an equal fact is corroborated, a different fact becomes an open candidate and so a contradiction to resolve.
    Opening a link, trying to call or getting through never changes a fact. */
export function reportTimeIssue(facts           , iso                           , asOf        )                                               {
  const t = Date.parse(String(iso ?? ""));
  if (!iso || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso) || Number.isNaN(t)) return "invalid";
  if (t > Date.parse(asOf)) return "future";
  const first = earliestInstant(facts);
  if (first && t < Date.parse(first)) return "before_debit";
  return null;
}

export function logReport(model           , ev                         , at        )            {
  if (!REPORT_KINDS.includes(ev.kind) || !(ev.channel in REPORT_FIELD)) return model;
  // An impossible report time is refused outright: it never becomes a fact, a candidate or a log entry.
  if (ev.kind === "reported_at" && reportTimeIssue(model.facts, ev.at, at)) return model;
  const entry              = { id: `r${(model.reportLog?.length ?? 0) + 1}-${Date.parse(at).toString(36)}`, channel: ev.channel, kind: ev.kind, loggedAt: ev.loggedAt,
    ...(ev.at ? { at: ev.at } : {}), ...(ev.ref ? { ref: String(ev.ref).trim().slice(0, 40) } : {}) };
  const reportLog = [...(model.reportLog ?? []), entry].slice(-REPORT_LOG_LIMIT);
  let next            = { ...model, reportLog };
  const field                   = ev.kind === "reported_at" && ev.at ? REPORT_FIELD[ev.channel]
    : ev.kind === "acknowledgement" && ev.channel === "ncrp" && /^\d{14}$/.test(entry.ref ?? "") ? "ncrpAckNumber" : null;
  if (!field) return next;
  const value = field === "ncrpAckNumber" ? entry.ref  : ev.at ;
  const key = provKey(field, null);
  const current = getField(model.facts, field, null);
  if (current === undefined || current === null || current === "") {
    next = recordChange({ ...next, provenance: { ...next.provenance, [key]: "report_log" } }, setField(model.facts, field, null, value), at, "report_log", field);
  } else if (!sameValue(field, current, value)) {
    // Repeating the confirmed value adds nothing: the person's own note never corroborates itself.
    next = { ...next, candidates: [...next.candidates, { id: `c-${entry.id}`, field, txnId: null, value, source: "report_log", status: "open" }] };
  }
  return next;
}

/** What supports each reporting time: the person's own log, and documents (SMS, receipt, acknowledgement) that agree. */
export function reportChronology(model           )                                                                                                                     {
  return (["ncrp", "bank"]                   ).map(channel => {
    const field = REPORT_FIELD[channel];
    const key = provKey(field, null);
    const factAt = (getField(model.facts, field, null)                      ) ?? null;
    const live = model.candidates.filter(c => provKey(c.field, c.txnId) === key && c.status !== "rejected");
    const documented = Boolean(factAt) && (DOC_SOURCES.has(model.provenance[key]) || live.some(c => DOC_SOURCES.has(c.source) && sameValue(field, c.value, factAt)));
    const disputed = Boolean(factAt) && live.some(c => !sameValue(field, c.value, factAt));
    return { channel, events: (model.reportLog ?? []).filter(e => e.channel === channel), factAt, documented, disputed };
  });
}

/** Additional local checks the engine does not model (they never change a rule outcome). */
export function sanityIssues(facts           , asOf        )                                   {
  const issues                                   = [];
  const now = Date.parse(asOf);
  for (const t of facts.transactions) if (Date.parse(t.occurredAt) > now) issues.push({ id: "future.transaction", txnId: t.id });
  for (const f of ["reportedToBankAt", "reportedToNcrpAt", "bankRespondedAt"]         ) {
    const v = facts[f];
    if (v && Date.parse(v) > now) issues.push({ id: `future.${f}` });
  }
  if (facts.ncrpAckNumber && !/^\d{14}$/.test(facts.ncrpAckNumber)) issues.push({ id: "format.ncrpAckNumber" });
  return issues;
}

/* ───────────────────────── history ───────────────────────── */

export function recordChange(model           , facts           , at        , reason        , detail         )            {
  const history = [...model.history, { at, reason, ...(detail ? { detail } : {}), facts }].slice(-HISTORY_LIMIT);
  const draftMeta = reason === "created" ? model.draftMeta : markDraftsOutdated(model, detail ? `${reason}:${detail}` : reason, at);
  return { ...model, facts, history, ...(draftMeta ? { draftMeta } : {}) };
}

/* ───────────────────────── transaction investigation ───────────────────────── */

                         
                                                                                   
                                                                                     
 
                                
                 
                                                                   
                                                                       
                                 
                                                                                
 

export function investigate(model           , assessment            )                {
  const txns = [...model.facts.transactions].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt));
  const rows           = txns.map((t, i) => {
    const prev = i > 0 ? txns[i - 1] : null;
    const dupe = txns.find(o => o.id !== t.id && o.amountPaise === t.amountPaise &&
      Math.abs(Date.parse(o.occurredAt) - Date.parse(t.occurredAt)) <= 120000 &&
      Date.parse(o.occurredAt) <= Date.parse(t.occurredAt) && txns.indexOf(o) < i);
    return {
      txn: t, regime: regimeFor(t),
      group: model.txnMeta[t.id]?.group || "A",
      payee: model.txnMeta[t.id]?.payee ?? null,
      gapMinutes: prev ? Math.round((Date.parse(t.occurredAt) - Date.parse(prev.occurredAt)) / 60000) : null,
      pathways: assessment.pathways.filter(p => p.txnIds.includes(t.id) && p.status !== "guidance"),
      possibleDuplicateOf: dupe ? dupe.id : null,
    };
  });
  const byGroup = new Map                  ();
  for (const r of rows) byGroup.set(r.group, [...(byGroup.get(r.group) ?? []), r.txn.id]);
  // Same validity rule the engine uses for `invalid.amount`: positive whole paise only.
  const validAmount = (p         )              => typeof p === "number" && Number.isInteger(p) && p > 0;
  const amount = (id        ) => {
    const p = model.facts.transactions.find(t => t.id === id)?.amountPaise;
    return validAmount(p) ? p : 0;
  };
  const totalPaise = txns.reduce((s, t) => s + (validAmount(t.amountPaise) ? t.amountPaise : 0), 0);
  const recoveredPaise = Math.max(0, Math.round(model.facts.recoveredPaise ?? 0));
  const refs = new Map                  ();
  for (const t of txns) refs.set(normRef(t.id), [...(refs.get(normRef(t.id)) ?? []), t.id]);
  return {
    rows,
    groups: [...byGroup].map(([name, ids]) => ({ name, txnIds: ids, totalPaise: ids.reduce((s, id) => s + amount(id), 0) })),
    totalPaise, recoveredPaise, outstandingPaise: Math.max(0, totalPaise - recoveredPaise),
    regimes: [...new Set(rows.map(r => r.regime))],
    duplicateRefs: [...refs.values()].filter(v => v.length > 1),
  };
}

/** Add a transaction unless its normalised reference already exists (that would double count). */
export function addTransaction(model           , txn             , meta         , source        , at        )                                                                  {
  if (!txn.id || !normRef(txn.id) || !Number.isInteger(txn.amountPaise) || txn.amountPaise <= 0 || !Number.isFinite(Date.parse(txn.occurredAt))) return { model, error: "invalid" };
  if (model.facts.transactions.some(t => normRef(t.id) === normRef(txn.id))) return { model, error: "duplicate_reference" };
  const facts = { ...model.facts, transactions: [...model.facts.transactions, txn] };
  const provenance = { ...model.provenance };
  for (const f of TXN_FIELDS) if ((txn                                      )[f]) provenance[provKey(f, txn.id)] = source;
  return { model: recordChange({ ...model, provenance, txnMeta: { ...model.txnMeta, [txn.id]: meta } }, facts, at, "txn_added", txn.id) };
}

export function removeTransaction(model           , txnId        , at        )            {
  if (model.facts.transactions.length <= 1) return model;
  const facts = { ...model.facts, transactions: model.facts.transactions.filter(t => t.id !== txnId) };
  const txnMeta = { ...model.txnMeta }; delete txnMeta[txnId];
  const candidates = model.candidates.filter(c => c.txnId !== txnId);
  return recordChange({ ...model, txnMeta, candidates }, facts, at, "txn_removed", txnId);
}

/* ───────────────────────── recovery strategy ───────────────────────── */

                                                                                                       
                                 
                               
                      
                                                                                             
                                                                            
                                           
                                                                           
                             
 
                                                                                                                 

const pickDeadline = (a            , ids          ) => {
  const d = a.deadlines.find(x => ids.includes(x.id) && x.dueDate);
  return d ? { id: d.id, dueDate: d.dueDate, state: d.state, approximate: Boolean(d.approximate) } : undefined;
};

/** Deterministic action graph. Emergency reporting is never delayed or blocked. */
export function buildStrategy(model           , a            , input               )                   {
  const f = model.facts;
  const gaps = new Set(a.gaps.map(g => g.id));
  const today = istDate(input.asOf) ?? input.asOf.slice(0, 10);
  const disputed = (input.contradictions ?? []).filter(c => c.impacts[0] !== "none" || c.blocksDocuments);
  const actions                   = [];
  const done = (id        ) => Boolean(model.done[id]);
  const reply = input.bankReplyClass ?? null;
  const rejected = reply === "REJECTED_NEGLIGENCE" || reply === "REJECTED_NO_REASON" || reply === "REJECTED_WITH_REASON";

  actions.push({ id: "report_1930", cls: f.reportedToNcrpAt ? "done" : "now", dependsOn: [], module: "overview",
    deadline: pickDeadline(a, ["R2027.report_ncrp"]) });
  actions.push({ id: "report_bank", cls: f.reportedToBankAt ? "done" : "now", dependsOn: [], module: "overview",
    deadline: pickDeadline(a, ["R2027.report_bank", "R2017.report_bank"]) });

  if (f.reportedToNcrpAt) {
    actions.push({ id: "record_ack", cls: f.ncrpAckNumber ? "done" : "evidence", dependsOn: ["report_1930"], module: "evidence" });
    actions.push({ id: "money_restoration", cls: done("money_restoration") ? "done" : f.ncrpAckNumber ? "parallel" : "blocked",
      dependsOn: ["record_ack"], reason: f.ncrpAckNumber ? undefined : "needs_ack", module: "strategy" });
  } else {
    actions.push({ id: "money_restoration", cls: "blocked", dependsOn: ["report_1930"], reason: "needs_1930", module: "strategy" });
  }
  if (gaps.has("missing.bankAlertAt")) actions.push({ id: "find_alert", cls: "evidence", dependsOn: [], module: "evidence" });
  for (const g of ["missing.fault", "missing.accountType", "missing.holderType", "missing.compensationUsedBefore", "missing.bankCategory"]) {
    if (gaps.has(g)) actions.push({ id: `clarify:${g.slice(8)}`, cls: "clarify", dependsOn: [], module: "overview" });
  }
  for (const c of disputed) {
    actions.push({ id: `resolve:${c.key}`, cls: "clarify", dependsOn: [], module: "evidence", params: { field: c.field, impact: c.impacts[0] } });
  }
  const blockers = disputed.map(c => `resolve:${c.key}`);
  const written = done("written_complaint");
  actions.push({ id: "written_complaint", cls: written ? "done" : blockers.length ? "blocked" : "parallel",
    dependsOn: blockers, reason: blockers.length ? "disputed_facts" : undefined, module: "appeals" });

  const waiver = a.pathways.some(p => p.kind === "bank_waiver");
  if (waiver) actions.push({ id: "ask_waiver", cls: done("ask_waiver") ? "done" : blockers.length ? "blocked" : "parallel",
    dependsOn: ["written_complaint"], reason: blockers.length ? "disputed_facts" : undefined, module: "appeals" });

  const respDeadline = pickDeadline(a, ["R2027.bank_response", "R2017.resolution"]);
  const responded = Boolean(f.bankRespondedAt) || (reply !== null && reply !== "NO_REPLY_YET" && reply !== "SILENT_PAST_DEADLINE");
  const overdue = Boolean(respDeadline && !f.bankRespondedAt && today > respDeadline.dueDate);
  if (f.reportedToBankAt) {
    // Past the deadline the bank is no longer something to wait for: escalation (below) leads.
    actions.push({ id: "await_bank", cls: responded ? "done" : "waiting", dependsOn: ["report_bank"],
      deadline: respDeadline, module: "bank", reason: overdue ? "bank_overdue" : undefined });
    const sr = pickDeadline(a, ["R2027.cc_shadow_reversal", "R2017.shadow_reversal"]);
    if (sr && !responded) actions.push({ id: "shadow_reversal", cls: "waiting", dependsOn: ["report_bank"], deadline: sr, module: "deadlines" });
  }
  if (rejected) {
    actions.push({ id: "request_reasons", cls: done("request_reasons") ? "done" : "now", dependsOn: ["await_bank"], module: "appeals" });
    actions.push({ id: "respond_rejection", cls: done("respond_rejection") ? "done" : "parallel", dependsOn: ["await_bank"], module: "appeals" });
  }
  if (reply === "PARTIAL" || (f.recoveredPaise ?? 0) > 0) {
    const total = f.transactions.reduce((s, t) => s + t.amountPaise, 0);
    if ((f.recoveredPaise ?? 0) < total) actions.push({ id: "ask_balance", cls: done("ask_balance") ? "done" : "now", dependsOn: ["await_bank"], module: "appeals" });
  }
  // Ombudsman: only after the bank was approached and it replied unfavourably or its deadline passed.
  const ombudsmanReady = Boolean(f.reportedToBankAt) && (rejected || reply === "PARTIAL" || overdue || reply === "SILENT_PAST_DEADLINE");
  // No reply by the deadline: escalating is the most useful step. After a rejection or partial
  // credit, asking the bank for reasons / the balance comes first and escalation runs alongside.
  const silent = !responded && (overdue || reply === "SILENT_PAST_DEADLINE");
  actions.push({ id: "ombudsman", cls: done("ombudsman") ? "done" : ombudsmanReady ? (silent ? "now" : "parallel") : f.reportedToBankAt ? "waiting" : "blocked",
    dependsOn: ["report_bank", "await_bank"], reason: ombudsmanReady ? undefined : f.reportedToBankAt ? "after_bank_reply" : "needs_bank_report",
    module: "appeals", timingUnverified: true });
  return actions;
}

export const ACTION_ORDER                = ["now", "clarify", "evidence", "parallel", "waiting", "blocked", "done"];
export function nextAction(actions                  )                             {
  for (const cls of ACTION_ORDER.slice(0, 4)) { const a = actions.find(x => x.cls === cls); if (a) return a; }
  return undefined;
}

/* ───────────────────────── readiness (completeness, not probability) ───────────────────────── */

                                                          
export function readiness(model           , a            , contradictions                 )                                                          {
  const f = model.facts;
  const items                  = [
    { id: "transactions", ok: f.transactions.length > 0 && f.transactions.every(t => t.amountPaise > 0 && Boolean(t.occurredAt)) },
    { id: "references", ok: f.transactions.every(t => normRef(t.id).length >= 8 && model.txnMeta[t.id]?.noRef !== true) },
    { id: "reported_1930", ok: Boolean(f.reportedToNcrpAt) },
    { id: "ack_number", ok: Boolean(f.ncrpAckNumber && /^\d{14}$/.test(f.ncrpAckNumber)) },
    { id: "reported_bank", ok: Boolean(f.reportedToBankAt) },
    { id: "circumstances", ok: f.fault !== "unknown" && f.bankCategory !== "unknown" },
    // Only details the rules need for this case; an irrelevant unanswered question never counts against it.
    { id: "account_details", ok: !a.gaps.some(g => g.id === "missing.accountType" || g.id === "missing.holderType" || g.id === "missing.compensationUsedBefore") },
    { id: "no_contradictions", ok: contradictions.length === 0 && !a.gaps.some(g => g.id.startsWith("conflict.") || g.id.startsWith("invalid.")) },
  ];
  return { items, done: items.filter(i => i.ok).length, total: items.length };
}

/* ───────────────────────── digital twin ───────────────────────── */

                               
                                                                                                 
                                
                                                                                                          
                             
                                         
                                       
                          
                                                               
                                                                                                   
 

const shiftIso = (iso                           , years        ) => {
  if (!iso || !years) return iso ?? null;
  const y = Number(iso.slice(0, 4)) + years;
  let rest = iso.slice(4);
  if (rest.startsWith("-02-29")) rest = "-02-28" + rest.slice(6);
  return `${y}${rest}`;
};
export const earliestInstant = (facts           ) =>
  [...facts.transactions].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))[0]?.occurredAt ?? null;
export function dayOffset(facts           , instant                           )                {
  const first = earliestInstant(facts);
  if (!instant || !first) return null;
  return Math.round((Date.parse(`${istDate(instant)}T00:00:00Z`) - Date.parse(`${istDate(first)}T00:00:00Z`)) / DAY_MS);
}
function atDay(facts           , day        , existing                           )         {
  const first = earliestInstant(facts) ;
  const base = istDate(first) ;
  const date = new Date(Date.parse(`${base}T00:00:00Z`) + day * DAY_MS).toISOString().slice(0, 10);
  const fromExisting = existing ? normalize("reportedToBankAt", existing) : "";
  // A date-only report has no time of day; mirror setField's deterministic midday fallback.
  const time = /T\d{2}:\d{2}/.test(fromExisting) ? fromExisting.slice(11, 16) : existing ? "12:00" : normalize("occurredAt", first).slice(11, 16);
  const out = `${date}T${time}:00+05:30`;
  // Minute precision must never put a same-day report a few seconds before the money left.
  if (!existing && Date.parse(out) < Date.parse(first)) return new Date(Date.parse(first)).toISOString();
  return out;
}

/** Years needed so that every transaction falls under the 2027 Directions (0 if already there). */
export function yearsTo2027(facts           )         {
  let years = 0;
  while (years < 10 && facts.transactions.some(t => regimeFor({ ...t, occurredAt: shiftIso(t.occurredAt, years)  }) !== "R2027")) years++;
  return years;
}

/** Hypothetical facts. The confirmed facts object is never mutated. */
export function twinFacts(facts           , c              , asOf        )                                                           {
  let f            = JSON.parse(JSON.stringify(facts));
  if (!f.transactions.length) return { facts: f, asOf, shiftedYears: 0 };
  if (c.bankReportDay !== undefined) f.reportedToBankAt = c.bankReportDay === null ? null : atDay(f, c.bankReportDay, f.reportedToBankAt);
  if (c.ncrpReportDay !== undefined) f.reportedToNcrpAt = c.ncrpReportDay === null ? null : atDay(f, c.ncrpReportDay, f.reportedToNcrpAt);
  if (c.alertAvailable !== undefined) f.transactions = f.transactions.map(t => ({ ...t, bankAlertAt: c.alertAvailable ? (t.bankAlertAt ?? t.occurredAt) : null }));
  if (c.fault) f.fault = c.fault;
  if (c.accountType) f.accountType = c.accountType;
  if (c.holderType) f.holderType = c.holderType;
  if (c.recoveredPaise !== undefined) f.recoveredPaise = Math.max(0, Math.round(c.recoveredPaise));
  if (c.compensationUsedBefore !== undefined) f.compensationUsedBefore = c.compensationUsedBefore;
  let shiftedYears = 0;
  let at = asOf;
  if (c.future2027) {
    shiftedYears = yearsTo2027(f);
    if (shiftedYears) {
      f.transactions = f.transactions.map(t => ({ ...t, occurredAt: shiftIso(t.occurredAt, shiftedYears) , bankAlertAt: shiftIso(t.bankAlertAt, shiftedYears) }));
      for (const k of ["reportedToBankAt", "reportedToNcrpAt", "bankRespondedAt"]         ) f[k] = shiftIso(f[k], shiftedYears);
      at = shiftIso(asOf, shiftedYears) ;
    }
  }
  return { facts: f, asOf: at, shiftedYears };
}

/* ───────────────────────── what waiting costs ───────────────────────── */

                           
                                                                                            
                                                                  
                                                                                                     
                                                                                          
               
 
                              
                                                                      
                                                                                                                                           
 

const addDays = (date        , n        ) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** What the rules point back to the customer for one assessment. Supportive pathways only;
 *  a compensation pathway with a failed condition (e.g. a missed window) counts as nothing. */
export function moneyBack(a            , facts           )                                        {
  const byTxn = new Map(facts.transactions.map(t => [t.id, t.amountPaise]));
  const live = (p                                ) => p.status === "likely";
  let back = 0; const covered = new Set        (); let basis                    = "none"; let cite = "";
  for (const p of a.pathways.filter(p => p.kind === "zero_liability" && live(p))) {
    for (const id of p.txnIds) if (!covered.has(id)) { covered.add(id); back += byTxn.get(id) ?? 0; }
    basis = "zero_liability"; cite ||= p.cite;
  }
  for (const p of a.pathways.filter(p => p.kind === "limited_liability" && live(p) && p.amountPaise !== undefined)) {
    const ids = p.txnIds.filter(id => !covered.has(id));
    if (!ids.length) continue;
    ids.forEach(id => covered.add(id));
    back += Math.max(0, ids.reduce((s, id) => s + (byTxn.get(id) ?? 0), 0) - (p.amountPaise ?? 0));
    if (basis === "none") { basis = "limited_liability"; cite = p.cite; }
  }
  const comp = a.pathways.find(p => p.kind === "compensation" && (p.status === "likely" || p.status === "conditional")
    && p.amountPaise !== undefined && !p.conditions.some(c => c.met === false));
  if (comp && !covered.size) { back += comp.amountPaise ; basis = "compensation"; cite = comp.cite; }
  if (basis === "none") {
    const policy = a.pathways.find(p => p.kind === "bank_policy" && p.status === "likely");
    if (policy) return { backPaise: null, basis: "bank_policy", cite: policy.cite };
  }
  return { backPaise: back, basis, cite };
}

/** "What waiting costs": the same case, reported today, tomorrow, … Only the report dates that
 *  are still missing move. Returns null when nothing changes with the date (or nothing is pending). */
export function waitingCost(facts           , asOf        , horizonDays = 10)                     {
  if (!facts.transactions.length || facts.fault === "unknown") return null;
  const pending                      = [];
  if (!facts.reportedToBankAt) pending.push("bank");
  if (!facts.reportedToNcrpAt) pending.push("ncrp");
  const start = dayOffset(facts, asOf);
  const today = istDate(asOf);
  if (!pending.length || start === null || !today) return null;
  const totalPaise = facts.transactions.reduce((s, t) => s + t.amountPaise, 0);
  const assumedAlert = facts.transactions.some(t => !t.bankAlertAt);
  const steps             = [];
  for (let i = 0; i <= horizonDays; i++) {
    const day = start + i;
    const date = addDays(today, i);
    const twin = twinFacts(facts, { ...(pending.includes("bank") ? { bankReportDay: day } : {}), ...(pending.includes("ncrp") ? { ncrpReportDay: day } : {}), ...(assumedAlert ? { alertAvailable: true } : {}) }, asOf).facts;
    const v = moneyBack(assess(twin, `${date}T23:00:00+05:30`), twin);
    const last = steps[steps.length - 1];
    if (last && last.backPaise === v.backPaise && last.basis === v.basis) { last.toDate = date; continue; }
    if (last && !last.toDate) last.toDate = addDays(date, -1);
    steps.push({ fromDate: date, toDate: date, ...v });
  }
  if (steps.length < 2) return null;
  steps[steps.length - 1].toDate = null;
  return { pending, totalPaise, steps, assumedAlert };
}

/* ───────────────────────── appeal studio ───────────────────────── */

                               
                                                                            
                                                                       
 
                         
                    
                         
                                     
              
                      
                             
                                                             
                                
                                                                                               
 
                                                                                                                               
                              
             
                  
                      
                                       
                        
                    
                    
                
                   
                     
                                               
                       
                                                       
                              
                     
                             
                
              
                         
                                                               
                    
                            
 
                        
                                                                       
                                             
 
                                      
                    
                               
                                      
                           
 

/** Exact line-level comparison between freshly generated text and user-edited text (no unreliable semantic guessing). */
export function compareDraftLines(generatedText        , editedText        )                      {
  const clean = (t        ) => t.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const genLines = clean(generatedText);
  const edLines = clean(editedText);
  const genSet = new Set(genLines);
  const edSet = new Set(edLines);
  return {
    hasEdits: generatedText !== editedText,
    unchangedGenerated: genLines.filter(l => edSet.has(l)),
    changedOrRemovedGenerated: genLines.filter(l => !edSet.has(l)),
    userAddedLines: edLines.filter(l => !genSet.has(l)),
  };
}

const money = (p                           ) => p === undefined || p === null ? "—" : `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const when = (iso                           ) => iso ? `${istDate(iso)} ${normalize("occurredAt", iso).slice(11, 16)} IST` : "—";
const formatClaimValue = (field          , value         ) =>
  isMoneyField(field) ? money(Number(value)) : isInstantField(field) ? when(String(value)) : String(value ?? "—");

const DOC_SOURCES = new Set        (["ocr", "text", "bank_reply", "ack"]);
                                                             
function traceFieldSpecs(
  model           , specs             , contradictions                 , lang             ,
)   
                                          
                                                              
                                               
                       
                                                       
                                                                                                       
  {
  const hi = lang === "hi";
  const L = (en        , h        ) => hi ? h : en;
  const srcSet = new Set                                 ();
  const provSet = new Set        ();
  const rejectedSet = new Set        ();
  const refSet = new Set        ();
  const matchingDocSources = new Set        ();
  const conflicts                  = [];
  let hasOpenCandidateForMissing = false;
  let hasMissing = false;
  let hasUnverified = false;
  let hasAnyValue = false;

  for (const { field, txnId } of specs) {
    const key = provKey(field, txnId);
    const val = getField(model.facts, field, txnId);
    const present = val !== undefined && val !== null && val !== "";
    if (present) hasAnyValue = true; else hasMissing = true;
    const prov = model.provenance[key];
    if (prov) {
      srcSet.add(prov); provSet.add(prov);
      refSet.add(`fact:${key}`);
      if (DOC_SOURCES.has(prov) && present) matchingDocSources.add(prov);
    }

    const cands = model.candidates.filter(c => provKey(c.field, c.txnId) === key);
    let hadAcceptedMatching = false;
    let hadRejected = false;
    const acceptedSources = new Set        ();
    for (const c of cands) {
      if (c.status === "accepted") {
        // Accepted candidates only support the current fact if they actually match its displayed value.
        if (present && sameValue(field, c.value, val)) {
          srcSet.add(c.source); provSet.add(c.source);
          acceptedSources.add(c.source);
          hadAcceptedMatching = true;
          refSet.add(c.evidenceId ? `evidence:${c.evidenceId}` : `candidate:${c.id}`);
          if (DOC_SOURCES.has(c.source)) matchingDocSources.add(c.source);
        } else {
          rejectedSet.add(c.source);
          hadRejected = true;
        }
      } else if (c.status === "open") {
        srcSet.add(c.source);
        refSet.add(c.evidenceId ? `evidence:${c.evidenceId}` : `candidate:${c.id}`);
        if (!present) hasOpenCandidateForMissing = true;
        else if (sameValue(field, c.value, val) && DOC_SOURCES.has(c.source)) matchingDocSources.add(c.source);
      } else if (c.status === "rejected") {
        rejectedSet.add(c.source);
        hadRejected = true;
      }
    }
    if (hadAcceptedMatching && !hadRejected && present && model.history.some(h => {
      const prev = getField(h.facts, field, txnId);
      return prev !== undefined && prev !== null && prev !== "" && !sameValue(field, prev, val);
    })) {
      rejectedSet.add("manual");
    }
    if (txnId) refSet.add(`txn:${txnId}`);
    if (field === "ncrpAckNumber" && present && /^\d{14}$/.test(String(val))) refSet.add(`ack:${String(val)}`);
    if (field === "bankRespondedAt" && model.bankReplies.length) {
      const idx = model.bankReplies.length;
      const last = model.bankReplies[idx - 1];
      refSet.add(`bank_reply#${idx}${last.receivedOn ? ` (${last.receivedOn})` : ""}`);
    }
    const cHit = contradictions.find(c => c.key === key);
    if (cHit) {
      for (const v of cHit.values) {
        for (const s of v.sources) srcSet.add(s);
        for (const id of v.candidateIds) refSet.add(`candidate:${id}`);
      }
      conflicts.push({
        key: cHit.key, field: cHit.field, txnId: cHit.txnId,
        values: cHit.values.map(v => formatClaimValue(cHit.field, v.value)),
        impacts: cHit.impacts,
      });
    }
    if (present) {
      if (!prov && acceptedSources.size === 0) hasUnverified = true;
      if (field === "reportedToBankAt" && prov !== "bank_reply" && !acceptedSources.has("bank_reply") && !acceptedSources.has("ack")) {
        hasUnverified = true;
      }
      if (field === "reportedToNcrpAt") {
        const ackOk = Boolean(model.facts.ncrpAckNumber && /^\d{14}$/.test(model.facts.ncrpAckNumber));
        if (!ackOk && prov !== "ack" && !acceptedSources.has("ack")) hasUnverified = true;
      }
      if (field === "ncrpAckNumber" && !/^\d{14}$/.test(String(val))) hasUnverified = true;
      if (field === "bankRespondedAt" && prov !== "bank_reply" && !acceptedSources.has("bank_reply")) hasUnverified = true;
      if (txnId && model.txnMeta[txnId]?.noRef) hasUnverified = true;
    }
  }

  let status             ;
  if (conflicts.length) status = "disputed";
  else if (hasMissing) status = hasOpenCandidateForMissing ? "extracted_awaiting_confirmation" : "missing_evidence";
  else if (hasUnverified) status = "reported_unverified";
  else status = "user_confirmed";

  if (status === "user_confirmed") srcSet.add("confirmed");
  const corroborated = status === "user_confirmed" && (matchingDocSources.size >= 1 || provSet.size > 1 || (
    specs.some(s => s.field === "reportedToNcrpAt") && Boolean(model.facts.ncrpAckNumber && /^\d{14}$/.test(model.facts.ncrpAckNumber))
  ));
  const verificationLevel                    =
    status === "disputed" ? "disputed"
      : status === "missing_evidence" || status === "extracted_awaiting_confirmation" ? "missing"
      : status === "reported_unverified" ? "unverified"
      : corroborated ? "corroborated" : "user_confirmed_only";
  const provenance                                           =
    provSet.size > 1 ? "mixed" : provSet.size === 1 ? [...provSet][0] : hasAnyValue ? "unrecorded" : "none";
  const supersededSources = [...rejectedSet].filter(s => !srcSet.has(s));
  const fileNote = model.files.length
    ? L(
      `${model.files.length} local file hash record(s) saved (${model.files.map(f => f.name).join(", ")}); a hash tracks file integrity only and does not prove document authenticity.`,
      `${model.files.length} स्थानीय फ़ाइल हैश रिकॉर्ड सहेजे गए हैं (${model.files.map(f => f.name).join(", ")}); हैश केवल फ़ाइल बदलाव जाँचता है, दस्तावेज़ की प्रामाणिकता साबित नहीं करता।`,
    )
    : undefined;
  const authenticityNote = L(
    "Records reflect values you typed, extracted, or confirmed; Wapas does not independently authenticate documents.",
    "ये मान आपकी दर्ज, पढ़ी या पुष्टि की गई जानकारी दिखाते हैं; Wapas दस्तावेज़ों की स्वतंत्र प्रामाणिकता सत्यापित नहीं करता।",
  );

  return {
    status,
    confirmed: status === "user_confirmed",
    verificationLevel,
    corroborated,
    sources: [...srcSet],
    recordRefs: [...refSet],
    provenance,
    supersededSources,
    conflicts,
    fileNote,
    authenticityNote,
  };
}

/** Only citations that are verified for this case's bank category and regime are used. */
export function verifiedCitations(a            , kind           , facts           )           {
  const regimes = new Set(a.regimes.map(r => r.regime));
  const commercial = facts.bankCategory === "commercial";
  const cites = new Set        ();
  // Only provisions that support the customer's request; never the customer-liability rule against them.
  const supportive = new Set(["zero_liability", "limited_liability", "post_report_reversal", "compensation"]);
  for (const p of a.pathways) {
    if (!p.citeVerified) continue;
    if (supportive.has(p.kind) && (p.status === "likely" || p.status === "conditional")) cites.add(p.cite);
    if (p.kind === "bank_waiver") cites.add(p.cite);
  }
  if (regimes.has("R2027") && commercial) {
    cites.add("RBI (Commercial Banks – Responsible Business Conduct) Third Amendment Directions, 2026, para 76I (acknowledgement with complaint number) and para 76Q (response within 45 days; 60 for cross-border)");
    if (kind !== "complaint") cites.add("Para 76K (burden of proving customer liability lies on the bank) and para 76S (reasons and supporting details for rejection)");
  }
  if (regimes.has("R2017")) cites.add("RBI circular DBR.No.Leg.BC.78/09.07.005/2017-18, para 10 (resolution within 90 days)");
  return [...cites];
}

/* Indian-system amount in words, for the Annex II(1) "amount in words" line. */
const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const two = (n        ) => n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ""}`;
const three = (n        ) => [Math.floor(n / 100) ? `${ONES[Math.floor(n / 100)]} hundred` : "", n % 100 ? two(n % 100) : ""].filter(Boolean).join(" ");
export function rupeesInWords(paise        )         {
  const r = Math.floor(Math.max(0, paise) / 100); const ps = Math.max(0, paise) % 100;
  const parts = [[Math.floor(r / 1e7), "crore"], [Math.floor(r / 1e5) % 100, "lakh"], [Math.floor(r / 1000) % 100, "thousand"]]         ;
  const words = [...parts.filter(([n]) => n).map(([n, u]) => `${n >= 100 ? three(n) : two(n)} ${u}`), r % 1000 ? three(r % 1000) : ""].filter(Boolean).join(" ");
  return `Rupees ${words || (ps ? "" : "zero")}${ps ? `${words ? " and " : ""}${two(ps)} paise` : ""} only`;
}

const COMP_FORM_CITES = [
  "RBI RBC (CB) 3rd Amendment Directions 2026, para 76T(1) (85% of net loss, up to ₹25,000; once in a lifetime; report to the bank and 1930/NCRP within 5 calendar days)",
  "Para 76T(2) (funding: RBI 65%, your bank 10%, the receiving bank 10%; cross-border: RBI 65%, your bank 20%)",
  "Para 76T(4)–(5) and Annex II(1) (application form; the bank credits you within 5 calendar days of receiving it)",
  "Para 76Q (in eligible cases the bank's response must include details of the compensation mechanism)",
];

/** The compensation pathway when it can still pay: live status, an amount, and no failed condition. */
export function compensationClaim(a            )                 {
  return a.pathways.find(p => p.kind === "compensation" && (p.status === "likely" || p.status === "conditional")
    && p.amountPaise !== undefined && !p.conditions.some(c => c.met === false)) ?? null;
}

function buildDraftHints(
  status             , lang             , baseHint        ,
  conflicts                 , supersededSources          ,
)         {
  const hi = lang === "hi";
  const L = (en        , h        ) => hi ? h : en;
  if (status === "disputed") {
    const noRuleChange = conflicts.length > 0 && conflicts.every(c => c.impacts.every(i => i === "none"));
    return noRuleChange
      ? L("Values disagree, though your regulatory options stay the same. Confirm the accurate value in Evidence before sending.", "मान अलग हैं, हालांकि आपके नियम विकल्प वही रहते हैं। भेजने से पहले सबूत में सही मान की पुष्टि करें।")
      : L("This value is disputed and can change what you can claim or a deadline. Resolve it in Evidence before sending.", "यह मान विवादित है और इससे आपका दावा या समय सीमा बदल सकती है। भेजने से पहले इसे सबूत में सुलझाएँ।");
  }
  if (status === "extracted_awaiting_confirmation") {
    return L("An extracted record was found for this detail. Review and confirm it in Evidence before sending.", "इस विवरण के लिए एक पढ़ा गया रिकॉर्ड मिला है। भेजने से पहले सबूत में इसकी जाँच और पुष्टि करें।");
  }
  if (status === "missing_evidence") return baseHint;
  if (status === "reported_unverified") {
    return supersededSources.length
      ? L("Entered without matching bank/portal corroboration, and an earlier record was superseded. Attach or verify the receipt before sending.", "यह बिना बैंक/पोर्टल पावती मिलान के दर्ज है, और एक पुराना रिकॉर्ड बदला गया था। भेजने से पहले रसीद जाँचें।")
      : L("Recorded from your entry without a matching bank or 1930 acknowledgement yet. Verify against your receipt before sending.", "यह बिना बैंक या 1930 पावती मिलान के आपकी प्रविष्टि से दर्ज है। भेजने से पहले अपनी रसीद से मिलाएँ।");
  }
  if (status === "conditional_assessment") {
    return L("Depends on the confirmed facts above and the bank's verification under RBI rules. Wapas gives procedural information, not legal advice.", "ऊपर पुष्टि किए तथ्यों और RBI नियमों के तहत बैंक की जाँच पर निर्भर। Wapas प्रक्रियागत जानकारी देता है, कानूनी सलाह नहीं।");
  }
  return supersededSources.length
    ? L("Confirmed by you after superseding an earlier conflicting value. Review once before sending.", "एक पुराने विरोधी मान को बदलकर आपके द्वारा पुष्ट। भेजने से पहले एक बार जाँच लें।")
    : L("Confirmed in your case record. You can still update it if a newer receipt arrives.", "आपके केस रिकॉर्ड में पुष्ट। नई रसीद आने पर आप इसे अभी भी बदल सकते हैं।");
}

function buildFactClaims(
  kind           , ctx              , txLines          ,
  auditGaps                                                                    ,
  appropriate         ,
)                {
  const { model, assessment: a, contradictions, lang, bankReply } = ctx;
  const f = model.facts;
  const hi = lang === "hi";
  const L = (en        , h        ) => hi ? h : en;
  const claims                = [];
  const sortedTxns = [...f.transactions].sort((x, y) => Date.parse(x.occurredAt) - Date.parse(y.occurredAt));

  sortedTxns.forEach((t, i) => {
    const tr = traceFieldSpecs(model, [{ field: "amountPaise", txnId: t.id }, { field: "occurredAt", txnId: t.id }], contradictions, lang);
    const statement = txLines[i] ?? `${i + 1}. ${L("Reference", "संदर्भ")} ${t.id} · ${when(t.occurredAt)} · ${money(t.amountPaise)}`;
    const baseHint = L("Check the transaction amount, timestamp, and reference against your bank SMS or statement.", "अपने बैंक SMS या स्टेटमेंट से लेनदेन की राशि, समय और संदर्भ मिलाएँ।");
    claims.push({
      id: `txn:${t.id}`, kind: "factual", status: tr.status,
      verificationLevel: tr.verificationLevel, corroborated: tr.corroborated, statement,
      factLabel: `${fieldLabel("amountPaise", lang)} ${L("and", "और")} ${fieldLabel("occurredAt", lang)}`,
      value: `${money(t.amountPaise)} · ${when(t.occurredAt)}`,
      txnIds: [t.id], fields: ["amountPaise", "occurredAt"],
      sources: tr.sources, recordRefs: tr.recordRefs, provenance: tr.provenance, supersededSources: tr.supersededSources,
      confirmed: tr.confirmed, conflicts: tr.conflicts,
      cite: regimeFor(t) === "R2027" ? "RBI RBC (CB) 3rd Amendment Directions 2026" : "RBI circular DBR.No.Leg.BC.78/09.07.005/2017-18",
      why: L("Identifies the disputed debit, date, and applicable RBI rule window.", "यह विवादित कटौती, समय और लागू RBI नियम अवधि बताता है।"),
      correctionHint: buildDraftHints(tr.status, lang, baseHint, tr.conflicts, tr.supersededSources),
      fixModule: tr.status === "disputed" || tr.status === "extracted_awaiting_confirmation" ? "evidence" : "transactions",
      ...(tr.fileNote ? { fileNote: tr.fileNote } : {}),
      authenticityNote: tr.authenticityNote,
    });

    const alertConflict = contradictions.some(c => c.field === "bankAlertAt" && c.txnId === t.id);
    const alertOpen = model.candidates.some(c => c.field === "bankAlertAt" && c.txnId === t.id && c.status === "open");
    if ((!t.bankAlertAt && regimeFor(t) === "R2017") || alertConflict || alertOpen) {
      const atr = traceFieldSpecs(model, [{ field: "bankAlertAt", txnId: t.id }], contradictions, lang);
      claims.push({
        id: `alert:${t.id}`, kind: "factual", status: atr.status,
        verificationLevel: atr.verificationLevel, corroborated: atr.corroborated,
        statement: `${t.id}: ${L("Bank alert time", "बैंक अलर्ट समय")} — ${t.bankAlertAt ? when(t.bankAlertAt) : L("not recorded (timeline uses transaction time)", "दर्ज नहीं (समय लेनदेन के समय से)")}`,
        factLabel: fieldLabel("bankAlertAt", lang),
        value: t.bankAlertAt ? when(t.bankAlertAt) : L("Missing", "अनुपलब्ध"),
        txnIds: [t.id], fields: ["bankAlertAt"],
        sources: atr.sources, recordRefs: atr.recordRefs, provenance: atr.provenance, supersededSources: atr.supersededSources,
        confirmed: atr.confirmed, conflicts: atr.conflicts,
        why: L("Under 2017 RBI rules, the reporting clock runs from the bank's alert SMS/email.", "2017 RBI नियमों में रिपोर्टिंग की समय-सीमा बैंक के अलर्ट SMS/ईमेल से गिनी जाती है।"),
        correctionHint: buildDraftHints(atr.status, lang, L("Add the original bank SMS or email timestamp in Transactions or Evidence if you have it.", "यदि आपके पास मूल बैंक SMS या ईमेल का समय है तो लेनदेन या सबूत में जोड़ें।"), atr.conflicts, atr.supersededSources),
        fixModule: atr.status === "missing_evidence" ? "transactions" : "evidence",
        ...(atr.fileNote ? { fileNote: atr.fileNote } : {}),
        authenticityNote: atr.authenticityNote,
      });
    }
  });

  const bankTr = traceFieldSpecs(model, [{ field: "reportedToBankAt", txnId: null }], contradictions, lang);
  claims.push({
    id: "report:bank", kind: "factual", status: bankTr.status,
    verificationLevel: bankTr.verificationLevel, corroborated: bankTr.corroborated,
    statement: `${L("Reported to the bank", "बैंक को सूचना")}: ${when(f.reportedToBankAt)}`,
    factLabel: fieldLabel("reportedToBankAt", lang),
    value: when(f.reportedToBankAt),
    txnIds: sortedTxns.map(t => t.id), fields: ["reportedToBankAt"],
    sources: bankTr.sources, recordRefs: bankTr.recordRefs, provenance: bankTr.provenance, supersededSources: bankTr.supersededSources,
    confirmed: bankTr.confirmed, conflicts: bankTr.conflicts,
    why: L("Determines your reporting window and whether any later debit occurred after reporting.", "यह आपकी रिपोर्टिंग अवधि तय करता है और बताता है कि रिपोर्ट के बाद कोई कटौती हुई या नहीं।"),
    correctionHint: buildDraftHints(bankTr.status, lang, L("Report to your bank immediately and record the time and complaint number.", "तुरंत अपने बैंक को रिपोर्ट करें और समय व शिकायत संख्या दर्ज करें।"), bankTr.conflicts, bankTr.supersededSources),
    fixModule: bankTr.status === "missing_evidence" ? "overview" : "evidence",
    ...(bankTr.fileNote ? { fileNote: bankTr.fileNote } : {}),
    authenticityNote: bankTr.authenticityNote,
  });

  const ncrpTr = traceFieldSpecs(model, [{ field: "reportedToNcrpAt", txnId: null }], contradictions, lang);
  claims.push({
    id: "report:ncrp", kind: "factual", status: ncrpTr.status,
    verificationLevel: ncrpTr.verificationLevel, corroborated: ncrpTr.corroborated,
    statement: `${L("Reported to 1930 / cybercrime.gov.in", "1930 / cybercrime.gov.in पर रिपोर्ट")}: ${when(f.reportedToNcrpAt)}${f.ncrpAckNumber ? ` · ${L("acknowledgement", "पावती")} ${f.ncrpAckNumber}` : ""}`,
    factLabel: fieldLabel("reportedToNcrpAt", lang),
    value: when(f.reportedToNcrpAt),
    txnIds: [], fields: ["reportedToNcrpAt"],
    sources: ncrpTr.sources, recordRefs: ncrpTr.recordRefs, provenance: ncrpTr.provenance, supersededSources: ncrpTr.supersededSources,
    confirmed: ncrpTr.confirmed, conflicts: ncrpTr.conflicts,
    why: L("Records your cybercrime portal report timestamp for freezing and compensation checks.", "यह फ़्रीज़ और मुआवज़ा पात्रता के लिए साइबर अपराध पोर्टल रिपोर्ट समय दर्ज करता है।"),
    correctionHint: buildDraftHints(ncrpTr.status, lang, L("Call 1930 or report on cybercrime.gov.in and enter the timestamp.", "1930 पर कॉल करें या cybercrime.gov.in पर रिपोर्ट करें और समय दर्ज करें।"), ncrpTr.conflicts, ncrpTr.supersededSources),
    fixModule: ncrpTr.status === "missing_evidence" ? "overview" : "evidence",
    ...(ncrpTr.fileNote ? { fileNote: ncrpTr.fileNote } : {}),
    authenticityNote: ncrpTr.authenticityNote,
  });

  const ackConflict = contradictions.some(c => c.field === "ncrpAckNumber");
  const ackOpen = model.candidates.some(c => c.field === "ncrpAckNumber" && c.status === "open");
  if (f.reportedToNcrpAt || f.ncrpAckNumber || ackConflict || ackOpen || kind === "compensation") {
    const ackTr = traceFieldSpecs(model, [{ field: "ncrpAckNumber", txnId: null }], contradictions, lang);
    claims.push({
      id: "report:ack", kind: "factual", status: ackTr.status,
      verificationLevel: ackTr.verificationLevel, corroborated: ackTr.corroborated,
      statement: `${fieldLabel("ncrpAckNumber", lang)}: ${f.ncrpAckNumber || L("missing", "अनुपलब्ध")}`,
      factLabel: fieldLabel("ncrpAckNumber", lang),
      value: f.ncrpAckNumber || L("Missing", "अनुपलब्ध"),
      txnIds: [], fields: ["ncrpAckNumber"],
      sources: ackTr.sources, recordRefs: ackTr.recordRefs, provenance: ackTr.provenance, supersededSources: ackTr.supersededSources,
      confirmed: ackTr.confirmed, conflicts: ackTr.conflicts,
      why: L("The 14-digit acknowledgement number links your bank letter to your 1930 / portal report.", "14 अंकों की पावती संख्या आपके बैंक पत्र को 1930 / पोर्टल रिपोर्ट से जोड़ती है।"),
      correctionHint: buildDraftHints(ackTr.status, lang, L("Add your 14-digit 1930 acknowledgement number in Overview or Evidence.", "सारांश या सबूत में अपनी 14 अंकों की 1930 पावती संख्या जोड़ें।"), ackTr.conflicts, ackTr.supersededSources),
      fixModule: ackTr.status === "disputed" || ackTr.status === "extracted_awaiting_confirmation" ? "evidence" : "overview",
      ...(ackTr.fileNote ? { fileNote: ackTr.fileNote } : {}),
      authenticityNote: ackTr.authenticityNote,
    });
  }

  const recConflict = contradictions.some(c => c.field === "recoveredPaise");
  const recOpen = model.candidates.some(c => c.field === "recoveredPaise" && c.status === "open");
  if ((f.recoveredPaise ?? 0) > 0 || recConflict || recOpen) {
    const recTr = traceFieldSpecs(model, [{ field: "recoveredPaise", txnId: null }], contradictions, lang);
    claims.push({
      id: "fact:recovered", kind: "factual", status: recTr.status,
      verificationLevel: recTr.verificationLevel, corroborated: recTr.corroborated,
      statement: `${fieldLabel("recoveredPaise", lang)}: ${money(f.recoveredPaise ?? 0)}`,
      factLabel: fieldLabel("recoveredPaise", lang),
      value: money(f.recoveredPaise ?? 0),
      txnIds: [], fields: ["recoveredPaise"],
      sources: recTr.sources, recordRefs: recTr.recordRefs, provenance: recTr.provenance, supersededSources: recTr.supersededSources,
      confirmed: recTr.confirmed, conflicts: recTr.conflicts,
      why: L("Reduces the outstanding claim amount and recalculates any compensation cap.", "यह शेष दावा राशि घटाता है और मुआवज़े की गणना को अपडेट करता है।"),
      correctionHint: buildDraftHints(recTr.status, lang, L("Confirm the amount already credited back in My payments.", "मेरे भुगतान में पहले से वापस मिली राशि की पुष्टि करें।"), recTr.conflicts, recTr.supersededSources),
      fixModule: recTr.status === "disputed" ? "evidence" : "transactions",
      authenticityNote: recTr.authenticityNote,
    });
  }

  if (bankReply || contradictions.some(c => c.field === "bankRespondedAt") || model.candidates.some(c => c.field === "bankRespondedAt" && c.status === "open")) {
    const brTr = traceFieldSpecs(model, [{ field: "bankRespondedAt", txnId: null }], contradictions, lang);
    claims.push({
      id: "bank:reply", kind: "factual", status: brTr.status,
      verificationLevel: brTr.verificationLevel, corroborated: brTr.corroborated,
      statement: `${L("Bank reply", "बैंक का जवाब")}${bankReply?.receivedOn ? ` (${bankReply.receivedOn})` : ""}: ${bankReply ? `"${bankReply.text.slice(0, 120)}${bankReply.text.length > 120 ? "…" : ""}"` : when(f.bankRespondedAt)}`,
      factLabel: fieldLabel("bankRespondedAt", lang),
      value: bankReply?.receivedOn ?? when(f.bankRespondedAt),
      txnIds: [], fields: ["bankRespondedAt"],
      sources: brTr.sources.length ? brTr.sources : (bankReply ? ["bank_reply"] : []),
      recordRefs: brTr.recordRefs.length ? brTr.recordRefs : (bankReply ? [`bank_reply#${model.bankReplies.length}`] : []),
      provenance: brTr.provenance === "none" && bankReply ? "bank_reply" : brTr.provenance,
      supersededSources: brTr.supersededSources,
      confirmed: brTr.confirmed, conflicts: brTr.conflicts,
      why: L("Records what the bank wrote and when it replied, so rule checks apply to its actual text.", "यह बैंक का जवाब और प्राप्ति की तारीख़ दर्ज करता है ताकि नियम-जाँच उस पाठ पर लागू हो।"),
      correctionHint: buildDraftHints(brTr.status, lang, L("Paste the bank's reply and received date in Bank reply.", "बैंक का जवाब में बैंक का संदेश और तारीख़ दर्ज करें।"), brTr.conflicts, brTr.supersededSources),
      fixModule: "bank",
      authenticityNote: brTr.authenticityNote,
    });
  }

  for (const p of a.pathways.filter(x => x.kind === "post_report_reversal" && x.status !== "not_applicable")) {
    const after = f.transactions.filter(t => p.txnIds.includes(t.id)).map(t => `${t.id} (${money(t.amountPaise)}, ${when(t.occurredAt)})`).join(", ");
    claims.push({
      id: `pathway:${p.id}`, kind: "remedy", status: "conditional_assessment",
      verificationLevel: "conditional", corroborated: false,
      statement: `${L("Debited after I reported to the bank", "बैंक को सूचना देने के बाद कटे")}: ${after}. ${L("I request that this loss be borne by the bank", "मेरा अनुरोध है कि यह नुकसान बैंक वहन करे")}.`,
      factLabel: L("Post-report debit assessment", "रिपोर्ट के बाद कटौती आकलन"),
      value: money(p.amountPaise),
      txnIds: [...p.txnIds], fields: ["reportedToBankAt", "occurredAt"],
      sources: ["engine", ...bankTr.sources.filter(s => s !== "confirmed")],
      recordRefs: [`pathway:${p.id}`, ...bankTr.recordRefs],
      provenance: bankTr.provenance, supersededSources: bankTr.supersededSources,
      confirmed: false, conflicts: bankTr.conflicts, cite: p.cite,
      why: L("Derived by comparing each debit timestamp against your confirmed bank-report time; depends on the bank accepting the timeline.", "प्रत्येक कटौती के समय की तुलना बैंक को रिपोर्ट करने के समय से करके निकाला गया; बैंक द्वारा समयरेखा मानने पर निर्भर।"),
      correctionHint: bankTr.conflicts.length
        ? L("This request depends on the disputed bank-report timestamp. Confirm the bank acknowledgement time first.", "यह अनुरोध विवादित बैंक-रिपोर्ट समय पर निर्भर है। पहले बैंक पावती का समय पुष्ट करें।")
        : buildDraftHints("conditional_assessment", lang, "", [], []),
      fixModule: "evidence",
    });
  }

  if (kind === "complaint") {
    const waiver = a.pathways.find(x => x.kind === "bank_waiver");
    if (waiver) {
      claims.push({
        id: "pathway:bank_waiver", kind: "remedy", status: "conditional_assessment",
        verificationLevel: "conditional", corroborated: false,
        statement: L("If any liability is assessed on me, I request that the bank consider waiving it at its discretion.", "यदि मुझ पर कोई देयता तय होती है, तो कृपया बैंक अपने विवेक से उसे माफ़ करने पर विचार करे।"),
        factLabel: L("Discretionary waiver request", "विवेकाधीन छूट का अनुरोध"),
        value: L("Bank discretion", "बैंक का विवेक"),
        txnIds: [...waiver.txnIds], fields: [],
        sources: ["engine"], recordRefs: [`pathway:${waiver.id}`], provenance: "none", supersededSources: [],
        confirmed: false, conflicts: [], cite: waiver.cite,
        why: L("Requests board-policy consideration without asserting a guaranteed refund.", "बिना किसी पक्की वापसी का दावा किए बैंक की बोर्ड-नीति के तहत विचार का अनुरोध करता है।"),
        correctionHint: buildDraftHints("conditional_assessment", lang, "", [], []),
        fixModule: "overview",
      });
    }
    const primary = a.pathways.find(x => ["zero_liability", "limited_liability", "compensation"].includes(x.kind) && (x.status === "likely" || x.status === "conditional"));
    if (primary) {
      claims.push({
        id: `pathway:${primary.id}`, kind: "conditional", status: "conditional_assessment",
        verificationLevel: "conditional", corroborated: false,
        statement: L("Request examination and classification under the applicable RBI rules.", "लागू RBI नियमों के तहत जाँच व वर्गीकरण का अनुरोध।"),
        factLabel: L("Applicable RBI rule assessment", "लागू RBI नियम आकलन"),
        value: primary.amountPaise !== undefined ? money(primary.amountPaise) : L("Depends on classification", "वर्गीकरण पर निर्भर"),
        txnIds: [...primary.txnIds], fields: [],
        sources: ["engine"], recordRefs: [`pathway:${primary.id}`], provenance: "none", supersededSources: [],
        confirmed: false, conflicts: [], cite: primary.cite,
        why: L("Summarizes what the rules may provide if the bank accepts your confirmed facts.", "बताता है कि यदि बैंक आपके पुष्ट तथ्य स्वीकार करे तो नियमों में क्या संभव है।"),
        correctionHint: buildDraftHints("conditional_assessment", lang, "", [], []),
        fixModule: "overview",
      });
    }
  }

  for (const g of auditGaps) {
    claims.push({
      id: `audit:${g.id}`, kind: "conditional", status: "conditional_assessment",
      verificationLevel: "conditional", corroborated: false,
      statement: L(`Reply check (${g.id.replace("_", " ")}): flagged for bank follow-up`, `जवाब जाँच (${g.id}): बैंक से अनुवर्ती प्रश्न के लिए चिह्नित`),
      factLabel: L("Bank-reply rule check", "बैंक जवाब नियम-जाँच"),
      value: g.amountPaise ? money(g.amountPaise) : (g.due ?? L("Missing in reply", "जवाब में अनुपलब्ध")),
      txnIds: [], fields: ["bankRespondedAt"],
      sources: ["engine", "bank_reply"], recordRefs: [`audit:${g.id}`], provenance: "bank_reply", supersededSources: [],
      confirmed: false, conflicts: [], cite: g.cite,
      why: L("Checks what the bank's reply text omitted against RBI disclosure duties; the bank still decides.", "जाँचता है कि बैंक के जवाब में RBI द्वारा अपेक्षित कौन सी जानकारी छूटी; निर्णय बैंक का है।"),
      correctionHint: L("Verify the full text and received date of the bank's reply before sending.", "भेजने से पहले बैंक के जवाब का पूरा पाठ और प्राप्ति की तारीख़ मिलाएँ।"),
      fixModule: "bank",
    });
  }

  if (kind === "compensation") {
    const comp = compensationClaim(a);
    claims.push({
      id: "comp:amount", kind: "conditional", status: comp ? "conditional_assessment" : "missing_evidence",
      verificationLevel: comp ? "conditional" : "missing", corroborated: false,
      statement: `${L("Compensation request", "मुआवज़ा अनुरोध")}: ${money(comp?.amountPaise ?? 0)}`,
      factLabel: L("2027 small-value compensation", "2027 छोटी-राशि मुआवज़ा"),
      value: money(comp?.amountPaise ?? 0),
      txnIds: comp ? [...comp.txnIds] : sortedTxns.map(t => t.id),
      fields: ["reportedToBankAt", "reportedToNcrpAt", "ncrpAckNumber"],
      sources: ["engine"], recordRefs: comp ? [`pathway:${comp.id}`] : [], provenance: "none", supersededSources: [],
      confirmed: false, conflicts: [], cite: COMP_FORM_CITES[0],
      why: L("85% of net loss up to ₹25,000 when gross loss is ₹50,000 or less and both reports occur within 5 calendar days; bank verifies bona fides.", "कुल नुकसान ₹50,000 या कम होने और 5 कैलेंडर दिनों में दोनों रिपोर्ट होने पर शुद्ध नुकसान का 85% (अधिकतम ₹25,000); बैंक पात्रता जाँचता है।"),
      correctionHint: comp
        ? buildDraftHints("conditional_assessment", lang, "", [], [])
        : L("Not currently eligible on the confirmed facts. Check dates, amounts, and prior claims.", "पुष्ट तथ्यों पर अभी पात्र नहीं। तारीख़ें, राशियाँ और पूर्व दावा जाँचें।"),
      fixModule: "overview",
    });
  }

  if (kind === "ombudsman" && !appropriate) {
    claims.push({
      id: "ombudsman:gate", kind: "remedy", status: "missing_evidence",
      verificationLevel: "missing", corroborated: false,
      statement: L("Ombudsman escalation prerequisite not yet met.", "लोकपाल शिकायत की पूर्व-शर्त अभी पूरी नहीं हुई।"),
      factLabel: L("Ombudsman eligibility gate", "लोकपाल पात्रता शर्त"),
      value: L("Wait for bank reply or deadline", "बैंक के जवाब या समय सीमा की प्रतीक्षा करें"),
      txnIds: [], fields: ["reportedToBankAt", "bankRespondedAt"],
      sources: ["engine"], recordRefs: [], provenance: "none", supersededSources: [],
      confirmed: false, conflicts: [],
      why: L("RBI Integrated Ombudsman normally requires approaching the bank first and awaiting rejection, partial credit, or the response deadline.", "RBI एकीकृत लोकपाल के लिए पहले बैंक से शिकायत करना और अस्वीकृति, आंशिक वापसी या समय-सीमा बीतने की प्रतीक्षा ज़रूरी है।"),
      correctionHint: L("Record your bank complaint date and the bank's reply (or wait until its response window passes).", "अपनी बैंक शिकायत की तारीख़ और बैंक का जवाब दर्ज करें (या समय-सीमा बीतने तक प्रतीक्षा करें)।"),
      fixModule: f.reportedToBankAt ? "bank" : "overview",
    });
  }

  return claims;
}

function compensationDraft(ctx              )        {
  const { model, assessment: a, lang, today } = ctx;
  const f = model.facts; const hi = lang === "hi";
  const L = (en        , h        ) => hi ? h : en;
  const p = compensationClaim(a);
  let appropriate = true; let reason                    ;
  if (!f.reportedToBankAt) { appropriate = false; reason = "needs_bank_report"; }
  if (!p) { appropriate = false; reason = reason ?? "not_eligible_comp"; }
  const amount = p?.amountPaise ?? 0;
  const total = f.transactions.reduce((s, t) => s + t.amountPaise, 0);
  const net = Math.max(0, total - (f.recoveredPaise ?? 0));
  const cross = f.transactions.some(t => t.crossBorder === true);
  const blank = "____________";
  const unknown = (p?.conditions ?? []).filter(c => c.met === null).map(c => `- ${c.text}`);
  const lines = [
    L("To,", "प्रति,"), L("The Branch Manager,", "शाखा प्रबंधक,"), L("[Bank name], [Branch]", "[बैंक का नाम], [शाखा]"), "",
    `${L("Date", "दिनांक")}: ${today}`, "",
    `${L("Subject", "विषय")}: ${L("Application for Compensation for Small Value Fraudulent Electronic Banking Transactions", "छोटी राशि के धोखाधड़ी वाले इलेक्ट्रॉनिक बैंकिंग लेनदेन के लिए मुआवज़े का आवेदन")}`, "",
    L("Sir/Madam,", "महोदय/महोदया,"), "",
    `1. ${L("I have reported the fraudulent electronic banking transaction(s) on the National Cybercrime Reporting Portal / 1930, vide complaint/reference number", "मैंने धोखाधड़ी वाले इलेक्ट्रॉनिक बैंकिंग लेनदेन की रिपोर्ट राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल / 1930 पर की है, शिकायत/संदर्भ संख्या")} ${f.ncrpAckNumber || blank} ${L("(copy enclosed), relating to my account/card number", "(प्रति संलग्न), मेरे खाता/कार्ड संख्या")} ${blank}${L(".", " से संबंधित।")}`,
    `2. ${L("I declare that compensation under this mechanism is available only once, and that I have not availed of it before from any bank.", "मैं घोषणा करता/करती हूँ कि इस व्यवस्था के तहत मुआवज़ा केवल एक बार मिलता है, और मैंने पहले किसी भी बैंक से इसका लाभ नहीं लिया है।")}`,
    `3. ${L("As advised by the bank vide its communication dated", "बैंक के दिनांक")} ${blank}${L(", I request that compensation of", " के पत्र के अनुसार, मेरा अनुरोध है कि")} ${money(amount)} (${rupeesInWords(amount)}) ${L("be credited to my account.", "का मुआवज़ा मेरे खाते में जमा किया जाए।")}`,
    `4. ${L("I undertake to refund the compensation if my claim is found to be false or if I have availed of compensation before.", "यदि मेरा दावा झूठा पाया जाए या मैंने पहले मुआवज़ा लिया हो, तो मैं मुआवज़ा लौटाने का वचन देता/देती हूँ।")}`,
    `5. ${L("I authorise the bank to debit from my account any excess compensation if an amount is later recovered and credited to my account.", "यदि बाद में कोई राशि वसूल होकर मेरे खाते में आती है, तो मैं बैंक को अतिरिक्त मुआवज़ा मेरे खाते से काटने के लिए अधिकृत करता/करती हूँ।")}`,
    "", L("Yours faithfully,", "भवदीय,"), "",
    `${L("Signature", "हस्ताक्षर")}: ${blank}`, `${L("Name", "नाम")}: ${blank}`,
    `${L("Unique Customer Identification Code (UCIC)", "यूनिक कस्टमर आइडेंटिफिकेशन कोड (UCIC)")}: ${blank}`,
    `${L("Address", "पता")}: ${blank}`, `${L("Contact number", "संपर्क नंबर")}: ${blank}`, `${L("Email", "ईमेल")}: ${blank}`, "",
    `${L("Enclosure", "संलग्नक")}: ${L("Copy of the NCRP / 1930 complaint.", "NCRP / 1930 शिकायत की प्रति।")}`, "",
    "────────",
    L("Notes for you (remove before submitting):", "आपके लिए नोट (जमा करने से पहले हटा दें):"),
    `- ${L("Amount", "राशि")}: ${L("85% of your net loss of", "आपके शुद्ध नुकसान")} ${money(net)}${L(", capped at ₹25,000 (para 76T(1)). Gross loss must be at most ₹50,000.", " का 85%, अधिकतम ₹25,000 (पैरा 76T(1))। कुल नुकसान ₹50,000 से अधिक नहीं होना चाहिए।")}`,
    `- ${L("Reported to the bank", "बैंक को सूचना")}: ${when(f.reportedToBankAt)} · ${L("1930 / NCRP", "1930 / NCRP")}: ${when(f.reportedToNcrpAt)} ${L("(each must be within 5 calendar days of the transaction; para 76T(1))", "(दोनों लेनदेन के 5 कैलेंडर दिनों के भीतर होने चाहिए; पैरा 76T(1))")}`,
    `- ${L("The bank gives you this form when it finds the claim bona fide (para 76T(4)), and credits you within 5 calendar days of receiving it (para 76T(5)).", "दावा सही पाए जाने पर बैंक यह फ़ॉर्म देता है (पैरा 76T(4)), और इसे पाने के 5 कैलेंडर दिनों में राशि जमा करता है (पैरा 76T(5))।")}`,
    `- ${L("Who pays", "भुगतान कौन करता है")}: ${cross ? L("RBI 65%, your bank 20% (cross-border; para 76T(2)).", "RBI 65%, आपका बैंक 20% (सीमा-पार; पैरा 76T(2))।") : L("RBI 65%, your bank 10%, the receiving bank 10% (para 76T(2)).", "RBI 65%, आपका बैंक 10%, पैसा पाने वाला बैंक 10% (पैरा 76T(2))।")}`,
    `- ${L("If money is recovered later, the compensation is recalculated (para 76T(3)).", "बाद में पैसा वसूल होने पर मुआवज़े की दोबारा गणना होती है (पैरा 76T(3))।")}`,
    ...(unknown.length ? [L("- Still to confirm:", "- अभी पुष्टि करनी है:"), ...unknown] : []),
    `- ${L("Wapas follows the structure of Annex II(1). If the bank hands you its own copy, use that. Not legal advice; the bank decides.", "Wapas ने Annex II(1) का ढाँचा अपनाया है। यदि बैंक अपना फ़ॉर्म दे, तो वही भरें। यह कानूनी सलाह नहीं है; निर्णय बैंक का है।")}`,
  ];
  const claims = buildFactClaims("compensation", ctx, [], [], appropriate);
  return { kind: "compensation", text: lines.join("\n"), appropriate, reason, citations: p ? COMP_FORM_CITES : [], claims };
}

export function buildDraft(kind           , ctx              )        {
  if (kind === "compensation") return compensationDraft(ctx);
  const { model, assessment: a, contradictions, lang, today } = ctx;
  const f = model.facts;
  const hi = lang === "hi";
  const L = (en        , h        ) => hi ? h : en;
  const regimes = new Set(a.regimes.map(r => r.regime));
  const r2027Commercial = regimes.has("R2027") && f.bankCategory === "commercial";
  const reply = ctx.bankReply ?? null;
  const rejected = reply ? /^REJECTED/.test(reply.cls) : false;
  let appropriate = true;
  let reason                    ;
  if (kind !== "complaint" && !f.reportedToBankAt) { appropriate = false; reason = "needs_bank_report"; }
  if (kind === "rejection" && !rejected) { appropriate = false; reason = reason ?? "needs_rejection"; }
  if (kind === "ombudsman") {
    const due = a.deadlines.find(d => (d.id === "R2027.bank_response" || d.id === "R2017.resolution") && d.dueDate);
    const overdue = Boolean(due && !f.bankRespondedAt && today > due.dueDate);
    if (!(rejected || reply?.cls === "PARTIAL" || overdue)) { appropriate = false; reason = reason ?? "after_bank_reply"; }
  }
  const citations = verifiedCitations(a, kind, f);
  const txLines = [...f.transactions].sort((x, y) => Date.parse(x.occurredAt) - Date.parse(y.occurredAt)).map((t, i) =>
    `${i + 1}. ${L("Reference", "संदर्भ")} ${t.id} · ${when(t.occurredAt)} · ${money(t.amountPaise)} · ${regimeFor(t) === "R2027" ? L("2027 Directions", "2027 निर्देश") : L("2017 circular", "2017 परिपत्र")}`);
  const total = f.transactions.reduce((s, t) => s + t.amountPaise, 0);
  const recovered = f.recoveredPaise ?? 0;
  const open = contradictions.map(c => `- ${L("Disputed", "विवादित")}: ${fieldLabel(c.field, hi ? "hi" : "en")}${c.txnId ? ` (${c.txnId})` : ""} — ${c.values.map(v => isMoneyField(c.field) ? money(Number(v.value)) : String(v.value)).join(" / ")}`);
  const missing = a.gaps.filter(g => g.id.startsWith("missing.")).map(g => `- ${g.message}`);
  const header = [
    `${L("Date", "दिनांक")}: ${today}`,
    `${L("Subject", "विषय")}: ${({
      complaint: L("Complaint about fraudulent electronic banking transaction(s)", "धोखाधड़ी वाले इलेक्ट्रॉनिक बैंकिंग लेनदेन की शिकायत"),
      reasons: L("Request for written reasons and supporting details", "लिखित कारण और सहायक विवरण का अनुरोध"),
      rejection: L("Response to the rejection of my complaint", "मेरी शिकायत अस्वीकार किए जाने पर जवाब"),
      ombudsman: L("Complaint to the RBI Integrated Ombudsman (draft)", "RBI एकीकृत लोकपाल को शिकायत (मसौदा)"),
    }                          )[kind]}`,
    "",
  ];
  const to = kind === "ombudsman"
    ? L("To: RBI Integrated Ombudsman (file via the RBI Complaint Management System)", "प्रति: RBI एकीकृत लोकपाल (RBI शिकायत प्रबंधन प्रणाली के माध्यम से)")
    : L("To: The Grievance Redressal Officer, [bank name and branch]", "प्रति: शिकायत निवारण अधिकारी, [बैंक का नाम और शाखा]");
  const facts = [
    L("Transactions I dispute:", "जिन लेनदेन पर मुझे आपत्ति है:"), ...txLines,
    `${L("Total disputed", "कुल विवादित राशि")}: ${money(total)}${recovered ? ` · ${L("already recovered", "पहले से वापस")}: ${money(recovered)} · ${L("outstanding", "शेष")}: ${money(Math.max(0, total - recovered))}` : ""}`,
    `${L("Reported to the bank", "बैंक को सूचना")}: ${when(f.reportedToBankAt)}`,
    `${L("Reported to 1930 / cybercrime.gov.in", "1930 / cybercrime.gov.in पर रिपोर्ट")}: ${when(f.reportedToNcrpAt)}${f.ncrpAckNumber ? ` · ${L("acknowledgement", "पावती")} ${f.ncrpAckNumber}` : ""}`,
  ];
  // Only when the engine itself finds debits after the report: state them, never infer more.
  for (const p of a.pathways.filter(x => x.kind === "post_report_reversal" && x.status !== "not_applicable")) {
    const after = f.transactions.filter(t => p.txnIds.includes(t.id)).map(t => `${t.id} (${money(t.amountPaise)}, ${when(t.occurredAt)})`).join(", ");
    facts.push(`${L("Debited after I reported to the bank", "बैंक को सूचना देने के बाद कटे")}: ${after}. ${L("I request that this loss be borne by the bank", "मेरा अनुरोध है कि यह नुकसान बैंक वहन करे")} (${p.cite}).`);
  }
  const body           = [];
  if (kind === "complaint") {
    body.push(L("I report the transaction(s) below as fraudulent and request that you examine and classify my complaint, stop further debits, and reverse the amount where the applicable RBI rules provide for it.",
      "मैं नीचे दिए लेनदेन को धोखाधड़ी वाला बताते हुए अनुरोध करता/करती हूँ कि मेरी शिकायत की जाँच व वर्गीकरण करें, आगे के डेबिट रोकें, और लागू RBI नियमों के अनुसार राशि वापस करें।"));
    if (r2027Commercial) body.push(L("Please send the acknowledgement with the complaint number and the date and time of receipt (para 76I).", "कृपया शिकायत संख्या और प्राप्ति की तारीख़ व समय के साथ पावती भेजें (पैरा 76I)।"));
    if (a.pathways.some(p => p.kind === "bank_waiver")) body.push(L("If any liability is assessed on me, I request that the bank consider waiving it at its discretion.", "यदि मुझ पर कोई देयता तय होती है, तो कृपया बैंक अपने विवेक से उसे माफ़ करने पर विचार करे।"));
    body.push(L("If the complaint is rejected in whole or part, please give the reasons in writing.", "यदि शिकायत पूरी या आंशिक रूप से अस्वीकार हो, तो कृपया कारण लिखित में दें।"));
  } else if (kind === "reasons") {
    body.push(r2027Commercial
      ? L("Under para 76S, a bank that establishes customer liability must disclose the reason for rejection with supporting details. Under para 76K the burden of proving customer liability lies on the bank. Please send the reasons, the category under which the complaint was classified, and the supporting details you relied on.",
          "पैरा 76S के अनुसार ग्राहक-देयता तय करने पर बैंक को अस्वीकार का कारण सहायक विवरण के साथ बताना होगा। पैरा 76K के अनुसार ग्राहक-देयता साबित करने का दायित्व बैंक पर है। कृपया कारण, शिकायत का वर्गीकरण और जिन विवरणों पर आपने भरोसा किया, वे भेजें।")
      : L("Please send in writing the reasons for your decision, the category under which my complaint was classified, and the details you relied on.",
          "कृपया अपने निर्णय के कारण, मेरी शिकायत का वर्गीकरण और जिन विवरणों पर आपने भरोसा किया, लिखित में भेजें।"));
  } else if (kind === "rejection") {
    body.push(`${L("Your reply", "आपका जवाब")}${reply?.receivedOn ? ` (${reply.receivedOn})` : ""}: ${reply ? `"${reply.text.slice(0, 400)}"` : "—"}`);
    body.push(L("I do not accept this decision. My reporting timeline is set out above. Please review the complaint, share the evidence for any finding against me, and confirm the outcome in writing.",
      "मैं यह निर्णय स्वीकार नहीं करता/करती। मेरी रिपोर्टिंग की समयरेखा ऊपर दी है। कृपया शिकायत की समीक्षा करें, मेरे विरुद्ध किसी निष्कर्ष का सबूत साझा करें और परिणाम लिखित में पुष्टि करें।"));
    if (r2027Commercial) body.push(L("I note that the burden of proving customer liability lies on the bank (para 76K) and that reasons with supporting details are required (para 76S).", "ग्राहक-देयता साबित करने का दायित्व बैंक पर है (पैरा 76K) और सहायक विवरण सहित कारण आवश्यक हैं (पैरा 76S)।"));
  } else {
    body.push(L("I complained to my bank first. The bank has rejected the complaint, paid only part, or not replied within its deadline. I request the Ombudsman to examine the complaint.",
      "मैंने पहले अपने बैंक से शिकायत की। बैंक ने शिकायत अस्वीकार की, आंशिक भुगतान किया, या समय सीमा में जवाब नहीं दिया। मैं लोकपाल से शिकायत की जाँच का अनुरोध करता/करती हूँ।"));
    body.push(L("Check the current scheme's waiting period and eligibility before filing; Wapas does not verify them.", "दाखिल करने से पहले वर्तमान योजना की प्रतीक्षा अवधि और पात्रता जाँचें; Wapas इन्हें सत्यापित नहीं करता।"));
    if (reply) body.push(`${L("Bank reply", "बैंक का जवाब")}${reply.receivedOn ? ` (${reply.receivedOn})` : ""}: "${reply.text.slice(0, 400)}"`);
  }
  // What the bank's reply left out, each with the rule that asks for it (rejection / reasons letters only).
  let auditGaps                                                                     = [];
  if (reply && (kind === "rejection" || kind === "reasons")) {
    auditGaps = auditBankReply(reply.text, f, `${today}T12:00:00+05:30`, reply.receivedOn ?? null).checks.filter(c => c.status !== "ok");
    if (auditGaps.length) {
      body.push(L("Your reply does not meet the following requirements:", "आपका जवाब इन आवश्यकताओं को पूरा नहीं करता:"));
      for (const g of auditGaps) body.push(`- ${({
        on_time: L(`It was received after the deadline of ${g.due} (${g.cite}).`, `यह ${g.due} की समय सीमा के बाद मिला (${g.cite})।`),
        reasons: L(`It does not state the reason with supporting details (${g.cite}).`, `इसमें कारण और सहायक विवरण नहीं दिए गए (${g.cite})।`),
        evidence: L(`It does not set out the evidence for the finding that I was at fault. The burden of proving customer liability lies on the bank (${g.cite}).`, `इसमें मेरी गलती के निष्कर्ष का सबूत नहीं दिया गया। ग्राहक की देयता साबित करने का दायित्व बैंक पर है (${g.cite})।`),
        compensation: L(`It does not mention compensation. On the facts above my claim appears eligible for compensation of up to ${money(g.amountPaise)} under para 76T(1), and the response should include details of the compensation mechanism (${g.cite}). Please share them and the Annex II(1) application form.`, `इसमें मुआवज़े का ज़िक्र नहीं है। ऊपर दिए तथ्यों पर मेरा दावा पैरा 76T(1) के तहत ${money(g.amountPaise)} तक के मुआवज़े के योग्य लगता है, और जवाब में मुआवज़ा व्यवस्था का विवरण होना चाहिए (${g.cite})। कृपया वह विवरण और Annex II(1) आवेदन फ़ॉर्म दें।`),
      }                          )[g.id]}`);
    }
  }
  const deadlines = a.deadlines.filter(d => d.dueDate).map(d => `- ${d.label}: ${d.dueDate}${d.approximate ? L(" (approximate)", " (अनुमानित)") : ""} — ${d.cite}`);
  const parts = [
    ...header, to, "", ...body, "", ...facts, "",
    ...(deadlines.length ? [L("Relevant deadlines:", "संबंधित समय सीमाएँ:"), ...deadlines, ""] : []),
    ...(citations.length ? [L("References:", "संदर्भ:"), ...citations.map(c => `- ${c}`), ""] : []),
    ...(open.length || missing.length ? [L("To be confirmed before sending:", "भेजने से पहले पुष्टि करें:"), ...open, ...missing, ""] : []),
    L("Enclosures: transaction screenshots/SMS, 1930 acknowledgement, bank correspondence.", "संलग्नक: लेनदेन के स्क्रीनशॉट/SMS, 1930 पावती, बैंक पत्राचार।"),
    "", L("Name: ____________   Account (last 4 digits): ______   Registered mobile: ______", "नाम: ____________   खाता (अंतिम 4 अंक): ______   पंजीकृत मोबाइल: ______"),
    "", L("Prepared with Wapas from facts I confirmed. Not legal advice; the bank decides.", "मेरे द्वारा पुष्टि किए तथ्यों से Wapas के साथ तैयार। यह कानूनी सलाह नहीं है; निर्णय बैंक का है।"),
  ];
  const claims = buildFactClaims(kind, ctx, txLines, auditGaps, appropriate);
  return { kind, text: parts.join("\n"), appropriate, reason, citations, claims };
}

/* ───────────────────────── conditional multi-debit action map ───────────────────────── */

                                                                                                              

                                   
                
                     
                      
                            
                
                       
                                     
                                      
                                      
                                                                     
                       
                                                                 
                                                                        
                                               
      
                         
                            
                                
                                                                                                            
                                    
 

                               
                                                                                             
                            
                                                                                                                               
                                                                                                                        
                                                  
                         
 

                                    
                
                                                     
                     
                        
                             
                           
                            
 

                                  
             
                  
                       
                                 
                           
                            
                                
 

                                       
                             
                          
                                
                           
                
                          
                                         
                                      
                              
                                      
    
                                                               
                             
                       
 

function instantRelation(txnIso        , reportIso                           , disputed         )                {
  if (disputed) return "disputed_report";
  if (!reportIso) return "unreported";
  const tx = Date.parse(txnIso), rp = Date.parse(reportIso);
  if (!Number.isFinite(tx) || !Number.isFinite(rp)) return "unreported";
  return tx > rp ? "after_report" : tx === rp ? "at_report" : "before_report";
}

const REPORT_WINDOW_DEADLINE_IDS = new Set(["R2017.report_bank", "R2017.limited_window", "R2027.report_bank", "R2027.report_ncrp"]);

/** Debits the engine anchors a regime's reporting window on (mirrors buildR2017/buildR2027 in index.ts):
 *  2017 counts from the earliest alert date, else the earliest debit date; 2027 counts from the earliest debit date. */
function windowAnchors(rows                                                   , regime                   )           {
  const txns = rows.filter(r => r.regime === regime).map(r => r.txn);
  const alertDates = regime === "R2017" ? txns.map(t => istDate(t.bankAlertAt)).filter((d)              => !!d).sort() : [];
  if (alertDates.length) return txns.filter(t => istDate(t.bankAlertAt) === alertDates[0]).map(t => t.id);
  const first = txns.map(t => istDate(t.occurredAt)).filter((d)              => !!d).sort()[0];
  return txns.filter(t => istDate(t.occurredAt) === first).map(t => t.id);
}

/** Deterministic multi-debit conditional action map over real engine outputs.
 *  Never invents reporting dates, never sums mutually exclusive routes, never double-counts duplicates,
 *  and keeps current law strictly separate from future 2027 simulations. */
export function buildConditionalActionMap(
  model           , assessment            , contradictions                 ,
  input                                                  ,
)                       {
  const f = model.facts;
  const inv = investigate(model, assessment);
  const strategy = buildStrategy(model, assessment, { asOf: input.asOf, contradictions, bankReplyClass: input.bankReplyClass ?? null });
  const bankContra = contradictions.find(c => c.field === "reportedToBankAt");
  const ncrpContra = contradictions.find(c => c.field === "reportedToNcrpAt");
  const disputedPathwayIds = new Set(contradictions.filter(c => c.impacts[0] !== "none").flatMap(c => c.affectedPathways));
  const openActionIds = new Set(strategy.filter(a => a.cls !== "done").map(a => a.id));
  const txnScopedResolveIds = new Set(contradictions.filter(c => c.txnId !== null).map(c => `resolve:${c.key}`));
  const caseActionIds = strategy.filter(a => a.cls !== "done" && a.id !== "find_alert" && !txnScopedResolveIds.has(a.id)).map(a => a.id);
  const caseDeadlines                 = assessment.deadlines
    .filter((d)                                                => Boolean(d.dueDate) && (d.regime === "R2017" || d.regime === "R2027"))
    .map(d => {
      const windowed = REPORT_WINDOW_DEADLINE_IDS.has(d.id);
      return {
        id: d.id, label: d.label, dueDate: d.dueDate, state: d.state, approximate: Boolean(d.approximate), regime: d.regime,
        scope: windowed ? "reporting_window"          : "after_bank_report"         ,
        anchorTxnIds: windowed ? windowAnchors(inv.rows, d.regime) : [],
      };
    });
  const asOfMs = Date.parse(input.asOf);

  const debits                     = inv.rows.map(r => {
    const t = r.txn;
    const relationToBankReport = instantRelation(t.occurredAt, f.reportedToBankAt, Boolean(bankContra));
    const relationToNcrpReport = instantRelation(t.occurredAt, f.reportedToNcrpAt, Boolean(ncrpContra));
    const alertContra = contradictions.some(c => c.field === "bankAlertAt" && c.txnId === t.id);
    const bankAlertStatus                                      = alertContra ? "disputed" : t.bankAlertAt ? "recorded" : "missing_uses_txn_time";
    const applicablePathways = r.pathways
      .filter(p => p.status !== "not_applicable")
      .map(p => ({
        id: p.id, kind: p.kind, status: p.status, amountPaise: p.amountPaise,
        isAggregate: p.txnIds.length > 1,
        coveredTxnCount: p.txnIds.length,
        cite: p.cite,
        dependsOnUnresolved: disputedPathwayIds.has(p.id),
      }));

    // Transaction-specific actions vs case-shared actions (never conflated).
    const txnActionIds           = [];
    if (!t.bankAlertAt && r.regime === "R2017" && openActionIds.has("find_alert")) txnActionIds.push("find_alert");
    for (const c of contradictions) {
      if (c.impacts[0] === "none" && !c.blocksDocuments) continue;
      if (c.txnId === t.id) {
        const rid = `resolve:${c.key}`;
        if (openActionIds.has(rid)) txnActionIds.push(rid);
      }
    }

    const sharedActionIds           = [];
    for (const id of ["report_1930", "record_ack", "money_restoration"]) {
      if (openActionIds.has(id)) sharedActionIds.push(id);
    }
    if (relationToBankReport !== "after_report" && openActionIds.has("report_bank")) sharedActionIds.push("report_bank");
    for (const c of contradictions) {
      if (c.impacts[0] === "none" && !c.blocksDocuments) continue;
      if (c.txnId === null) {
        const rid = `resolve:${c.key}`;
        const affectsDebit = applicablePathways.some(p => c.affectedPathways.includes(p.id)) ||
          c.field === "reportedToBankAt" || c.field === "reportedToNcrpAt" || c.field === "ncrpAckNumber";
        if (affectsDebit && openActionIds.has(rid)) sharedActionIds.push(rid);
      }
    }
    for (const id of ["written_complaint", "await_bank", "request_reasons", "respond_rejection", "ask_balance", "ombudsman"]) {
      if (openActionIds.has(id)) sharedActionIds.push(id);
    }

    // A deadline belongs to a debit only when the engine counts its window from that debit.
    const relevantDeadlines = caseDeadlines.filter(d => d.regime === r.regime && d.anchorTxnIds.includes(t.id) &&
      relationToBankReport !== "after_report");

    return {
      txnId: t.id, occurredAt: t.occurredAt, amountPaise: t.amountPaise, regime: r.regime,
      group: r.group, payee: r.payee, possibleDuplicateOf: r.possibleDuplicateOf,
      relationToBankReport,
      relationToNcrpReport,
      bankAlertStatus,
      applicablePathways,
      txnActionIds: [...new Set(txnActionIds)],
      sharedActionIds: [...new Set(sharedActionIds)],
      applicableActionIds: [...new Set([...txnActionIds, ...sharedActionIds])],
      relevantDeadlines,
    };
  });

  const forks                    = [];
  // A same-amount debit within two minutes is only a *possible* duplicate: it has its own reference, so it stays in every
  // branch and count. Exact reference duplicates are already refused by addTransaction.
  const uniqueTxns = inv.rows.map(r => r.txn);
  const knownIds = new Set(uniqueTxns.map(t => t.id));
  const branchFor = (
    value        , sources                                           , confirmed         ,
    hypothetical         , altAssess            ,
  )                    => {
    const d = compareAssessments(assessment, altAssess);
    const postReportTxnIds = altAssess.pathways
      .filter(p => p.kind === "post_report_reversal" && p.status !== "not_applicable")
      .flatMap(p => p.txnIds.filter(id => knownIds.has(id)));
    return {
      value, sources, confirmed, hypothetical,
      postReportTxnIds: [...new Set(postReportTxnIds)],
      pathwayChanges: d.pathways.map(p => `${p.id}:${p.change}:${p.toStatus ?? p.fromStatus ?? ""}`),
      deadlineChanges: d.deadlines.map(dl => `${dl.id}:${dl.toDate ?? dl.toState ?? ""}`),
    };
  };

  for (const c of contradictions) {
    if (c.impacts[0] === "none") continue;
    const affectedTxnIds = c.txnId ? [c.txnId] : uniqueTxns.map(t => t.id);
    const branches                      = c.values.map(v => {
      const altAssess = assess(setField(f, c.field, c.txnId, v.value), input.asOf);
      return branchFor(formatClaimValue(c.field, v.value), v.sources, v.confirmed, false, altAssess);
    });
    forks.push({
      id: `fork:${c.key}`, field: c.field, txnId: c.txnId, status: "disputed",
      affectedTxnIds, resolvingActionId: `resolve:${c.key}`, branches,
    });
  }

  // Bounded missing-evidence forks using rule-relevant intermediate checkpoints (never invented as confirmed facts).
  const missingPriority = prioritizeEvidence(f, input.asOf, contradictions).filter(p => p.kind === "missing");
  for (const m of missingPriority) {
    const affectedTxnIds = m.txnId ? [m.txnId] : uniqueTxns.map(t => t.id);
    const first = uniqueTxns.map(t => Date.parse(t.occurredAt)).filter(Number.isFinite);
    const startMs = m.txnId ? Date.parse(uniqueTxns.find(t => t.id === m.txnId)?.occurredAt ?? input.asOf) : (first.length ? Math.min(...first) : Date.parse(input.asOf));
    const endMs = Date.parse(input.asOf);
    const probes = startMs < endMs ? probePoints(f, assessment.deadlines, startMs, endMs) : [endMs];
    // Consecutive checkpoints with the same routes, post-report debits and deadline set collapse into one branch,
    // labelled with the latest time that still gives that outcome: each branch is a decision boundary, not a sample.
    const branches                      = [];
    let prevKey = "";
    for (const ms of probes) {
      const iso = new Date(ms).toISOString();
      const altAssess = assess(setField(f, m.field, m.txnId, iso), input.asOf);
      const br = branchFor(when(iso), ["hypothetical"], false, true, altAssess);
      const key = JSON.stringify([br.postReportTxnIds, br.pathwayChanges, br.deadlineChanges.map(x => x.split(":")[0])]);
      if (key === prevKey) branches[branches.length - 1] = br; else branches.push(br);
      prevKey = key;
    }
    forks.push({
      id: `fork:${provKey(m.field, m.txnId)}`, field: m.field, txnId: m.txnId, status: "missing",
      affectedTxnIds,
      resolvingActionId: m.field === "reportedToBankAt" ? "report_bank" : m.field === "reportedToNcrpAt" ? "report_1930" : "find_alert",
      branches,
    });
  }

  const groups = new Set(inv.rows.map(r => r.group));
  const duplicateTxnCount = inv.rows.filter(r => r.possibleDuplicateOf !== null).length + inv.duplicateRefs.length;
  const regimeScope                                      =
    inv.regimes.length > 1 ? "mixed_2017_2027" : inv.regimes[0] === "R2027" ? "r2027_only" : "r2017_only";
  const hasFutureDatedTxn = Number.isFinite(asOfMs) && inv.rows.some(r => Date.parse(r.txn.occurredAt) > asOfMs);
  return {
    debits,
    caseActionIds: [...new Set(caseActionIds)],
    caseDeadlines,
    forks,
    limitations: {
      mixedRegimes: inv.regimes.length > 1,
      unattributedPartialRecovery: (f.recoveredPaise ?? 0) > 0 && inv.rows.length > 1,
      singleAccountReportModel: inv.rows.length > 1 || groups.size > 1,
      duplicateTxnCount,
      hasNoDecisionUncertainty: forks.length === 0 && !contradictions.some(c => c.impacts[0] !== "none"),
    },
    regimeScope,
    hasFutureDatedTxn,
    currentLawOnly: true,
  };
}

/* ───────────────────────── model helpers ───────────────────────── */

export function newModel(facts           , at        , synthetic = false)            {
  return { v: 1, facts, provenance: {}, txnMeta: {}, candidates: [], history: [{ at, reason: "created", facts }], bankReplies: [], done: {}, drafts: {}, files: [], synthetic };
}

/** Rejects floats and oversized payloads before they reach DynamoDB. */
export function storable(model           )          {
  const json = JSON.stringify(model);
  if (json.length > 300000) return false;
  let ok = true;
  JSON.parse(json, (_k, v) => { if (typeof v === "number" && !Number.isInteger(v)) ok = false; return v; });
  return ok;
}

const CUSTOMER_ACTIONS                            = ["shared_credentials", "coerced", "voluntary"];
const FACT_KEYS = ["transactions", "bankCategory", "accountType", "holderType", "fault", "customerAction", "reportedToBankAt",
  "reportedToNcrpAt", "ncrpAckNumber", "recoveredPaise", "compensationUsedBefore", "bankRespondedAt"]         ;

/** API payload: engine facts stay top-level (the server assesses them); workspace state rides in `ws` without a second copy of the facts. */
export function toStored(model           )                          {
  const { facts, ...ws } = model;
  const out                          = {};
  for (const k of FACT_KEYS) out[k] = (facts                                      )[k] ?? null;
  out.ws = ws;
  return out;
}

/* Shape guards for untrusted stored payloads. Unknown keys are ignored, but malformed
   known fields and prototype-pollution keys are rejected rather than carried into a model. */
const isPlainObject = (v         )                               =>
  typeof v === "object" && v !== null && !Array.isArray(v) &&
  (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const isText = (v         ) => typeof v === "string";
const isNullableText = (v         ) => v === null || isText(v);
const optionalArray = (v         , ok                         ) => v === undefined || (Array.isArray(v) && v.every(ok));
const optionalMap = (v         , ok                         ) => v === undefined || (isPlainObject(v) && Object.values(v).every(ok));

function safeShape(v         , path = new Set        ())          {
  if (Array.isArray(v)) {
    if (path.has(v) || Object.keys(v).some(k => UNSAFE_KEYS.has(k))) return false;
    path.add(v);
    const ok = v.every(x => safeShape(x, path));
    path.delete(v);
    return ok;
  }
  if (!isPlainObject(v)) return true;
  if (path.has(v)) return false;
  path.add(v);
  const ok = Object.keys(v).every(k => !UNSAFE_KEYS.has(k) && safeShape(v[k], path));
  path.delete(v);
  return ok;
}
function validStoredTxn(v         )          {
  return isPlainObject(v) && isText(v.id) && isText(v.occurredAt) &&
    typeof v.amountPaise === "number" && Number.isFinite(v.amountPaise) &&
    (v.bankAlertAt === undefined || isNullableText(v.bankAlertAt)) &&
    (v.crossBorder === undefined || v.crossBorder === null || typeof v.crossBorder === "boolean");
}
function validCandidate(v         )          {
  return isPlainObject(v) && isText(v.id) &&
    [...TXN_FIELDS, ...CASE_FIELDS].includes(v.field            ) &&
    (v.txnId === null || isText(v.txnId)) &&
    (isText(v.value) || (typeof v.value === "number" && Number.isFinite(v.value))) &&
    SOURCES.includes(v.source          ) &&
    ["open", "accepted", "rejected"].includes(v.status          ) &&
    (v.evidenceId === undefined || isText(v.evidenceId));
}
function validDraftMeta(v         )          {
  return isPlainObject(v) && isText(v.baseSig) && typeof v.outdated === "boolean" &&
    (v.changedReason === undefined || isText(v.changedReason)) && isText(v.updatedAt);
}
function validHistory(v         )          {
  return isPlainObject(v) && isText(v.at) && isText(v.reason) &&
    (v.detail === undefined || isText(v.detail)) && (v.facts === undefined || isPlainObject(v.facts));
}
function validBankReply(v         )          {
  return isPlainObject(v) && isNullableText(v.receivedOn) && isText(v.text) && isText(v.cls);
}
function validFile(v         )          {
  return isPlainObject(v) && isText(v.name) && isText(v.sha256) && isText(v.at) &&
    (v.kind === undefined || v.kind === "screenshot" || v.kind === "text");
}
function validReportEvent(v         )          {
  return isPlainObject(v) && isText(v.id) && (v.channel === "ncrp" || v.channel === "bank") &&
    REPORT_KINDS.includes(v.kind              ) && isText(v.loggedAt) &&
    (v.at === undefined || isText(v.at)) && (v.ref === undefined || isText(v.ref));
}
function validTxnMeta(v         )          {
  return isPlainObject(v) && isText(v.group) &&
    (v.payee === undefined || isNullableText(v.payee)) && (v.noRef === undefined || typeof v.noRef === "boolean");
}

/** Restores a model from stored case facts. Malformed or corrupt shapes are rejected. */
export function restoreModel(stored                         )                   {
  if (!isPlainObject(stored) || !safeShape(stored) || !Array.isArray(stored.transactions) || !stored.transactions.every(validStoredTxn)) return null;
  for (const k of ["bankCategory", "accountType", "holderType", "fault", "customerAction", "reportedToBankAt", "reportedToNcrpAt", "ncrpAckNumber", "bankRespondedAt"]         ) {
    if (stored[k] !== undefined && stored[k] !== null && !isText(stored[k])) return null;
  }
  if (stored.recoveredPaise !== undefined && stored.recoveredPaise !== null &&
    !(typeof stored.recoveredPaise === "number" && Number.isFinite(stored.recoveredPaise))) return null;
  if (stored.compensationUsedBefore !== undefined && stored.compensationUsedBefore !== null && typeof stored.compensationUsedBefore !== "boolean") return null;
  const ws = stored.ws;
  if (!isPlainObject(ws) || ws.v !== 1) return null;
  if (!optionalMap(ws.provenance, isText) ||
      !optionalMap(ws.txnMeta, validTxnMeta) || !optionalArray(ws.candidates, validCandidate) ||
      !optionalArray(ws.history, validHistory) || !optionalArray(ws.bankReplies, validBankReply) ||
      !optionalMap(ws.done, isText) || !optionalMap(ws.drafts, isText) ||
      !optionalMap(ws.draftMeta, validDraftMeta) ||
      !optionalArray(ws.files, validFile) || !optionalArray(ws.reportLog, validReportEvent) ||
      (ws.synthetic !== undefined && typeof ws.synthetic !== "boolean")) return null;
  const facts = {}                           ;
  for (const k of FACT_KEYS) if (stored[k] !== undefined && stored[k] !== null) facts[k] = stored[k];
  // customerAction feeds the 2027 compensation rule; an unrecognised label is dropped rather than guessed.
  if (facts.customerAction !== undefined && !CUSTOMER_ACTIONS.includes(facts.customerAction                  )) delete facts.customerAction;
  // Unknown source labels are untrusted data, not a reason to lose the case.
  // They become a plain "manual" label before any markup interpolation.
  const provenance                         = {};
  for (const [key, source] of Object.entries(ws.provenance ?? {})) {
    provenance[key] = SOURCES.includes(source          ) ? source           : "manual";
  }
  return {
    v: 1, facts: facts                        , provenance,
    txnMeta: (ws.txnMeta ?? {})                           ,
    candidates: (ws.candidates ?? [])               , history: ((ws.history ?? [])                  ).slice(-HISTORY_LIMIT),
    bankReplies: (ws.bankReplies ?? [])                     , done: (ws.done ?? {})                          ,
    drafts: (ws.drafts ?? {})                                      ,
    ...(ws.draftMeta ? { draftMeta: ws.draftMeta                                          } : {}),
    files: (ws.files ?? [])                  ,
    synthetic: ws.synthetic === true,
    ...(Array.isArray(ws.reportLog) && ws.reportLog.length ? { reportLog: (ws.reportLog                 ).slice(-REPORT_LOG_LIMIT) } : {}),
  };
}
