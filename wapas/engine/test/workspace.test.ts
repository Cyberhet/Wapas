// Independent regression cases for the recovery workspace. Expected values are derived from
// the regulatory text (docs/ENGINE_CONTRACT.md), not from the implementation's output.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assess } from "../src/index.ts";
import type { CaseFacts } from "../src/types.ts";
import {
  prioritizeEvidence, newModel, normalize, sameValue, parseEvidenceText, matchTransaction, compareAssessments, findContradictions,
  resolveContradiction, buildStrategy, nextAction, investigate, addTransaction, removeTransaction, twinFacts,
  buildDraft, compareDraftLines, draftSignature, buildConditionalActionMap, verifiedCitations, readiness, storable, toStored, restoreModel, sanityIssues, dayOffset, HISTORY_LIMIT,
  type CaseModel, type Candidate,
} from "../src/workspace.ts";

const IST = (d: string, t = "10:00") => `${d}T${t}:00+05:30`;
// Synthetic "Meera" case: authorised UPI collect on 26 Nov 2026 (2017 circular), 1930 the same evening.
const meera = (): CaseFacts => ({
  transactions: [{ id: "UPI634100218893", occurredAt: IST("2026-11-26", "19:10"), amountPaise: 1840000, bankAlertAt: IST("2026-11-26", "19:10") }],
  bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer",
  reportedToNcrpAt: IST("2026-11-26", "21:00"), ncrpAckNumber: "31511260012345", compensationUsedBefore: false,
});
// Same structure under the 2027 Directions.
const r2027 = (bankDay: number | null, ncrpDay: number | null = bankDay): CaseFacts => ({
  transactions: [{ id: "UPIREF2027A1", occurredAt: IST("2027-01-10"), amountPaise: 1850000 }],
  bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer",
  reportedToBankAt: bankDay === null ? null : IST(`2027-01-${String(10 + bankDay).padStart(2, "0")}`, "11:00"),
  reportedToNcrpAt: ncrpDay === null ? null : IST(`2027-01-${String(10 + ncrpDay).padStart(2, "0")}`, "11:00"),
  ncrpAckNumber: ncrpDay === null ? null : "12345678901234", compensationUsedBefore: false,
});
const AS_OF_2026 = IST("2026-11-29", "09:00");
const AS_OF_2027 = IST("2027-01-22", "09:00");
const cand = (over: Partial<Candidate>): Candidate => ({ id: Math.random().toString(36).slice(2), field: "amountPaise", txnId: null, value: 0, source: "ocr", status: "open", ...over });

test("normalisation: date-only values match instants on the same IST date; amounts compare in paise", () => {
  assert.equal(sameValue("occurredAt", "2026-11-26", IST("2026-11-26", "23:59")), true);
  assert.equal(sameValue("occurredAt", "2026-11-27", IST("2026-11-26", "23:59")), false);
  assert.equal(sameValue("occurredAt", "2026-11-26T13:40:00Z", IST("2026-11-26", "19:10")), true);
  assert.equal(normalize("amountPaise", "1840000"), "1840000");
  assert.equal(sameValue("ncrpAckNumber", "3151 1260 0123 45", "31511260012345"), true);
});

test("evidence parser reads SMS, acknowledgement and bank-reply formats deterministically", () => {
  const sms = parseEvidenceText("Rs.18,400.00 debited from A/c XX1234 on 26-11-2026 19:10 to VPA kyc.update@ybl UPI Ref No 634100218893");
  assert.equal(sms.amountPaise, 1840000);
  assert.equal(sms.when, IST("2026-11-26", "19:10"));
  assert.equal(sms.reference, "634100218893");
  const ack = parseEvidenceText("Your complaint has been registered on NCRP. Acknowledgement No. 31511260012345 dated 26 Nov 2026");
  assert.equal(ack.ackNumber, "31511260012345");
  assert.equal(ack.when, "2026-11-26");
  assert.equal(ack.reference, undefined);
  const none = parseEvidenceText("hello");
  assert.deepEqual(none, {});
  const facts = meera();
  assert.equal(matchTransaction(facts, { amountPaise: 1840000 }), "UPI634100218893");
});

test("assessment diff explains a reporting-date change with condition-level reasons", () => {
  const third = (d: number): CaseFacts => ({ ...r2027(d), fault: "third_party" });
  const diff = compareAssessments(assess(third(2), AS_OF_2027), assess(third(7), AS_OF_2027));
  const zero = diff.pathways.find(p => p.id === "R2027.zero_liability.third_party");
  assert.ok(zero, "zero-liability pathway must change");
  assert.equal(zero!.fromStatus, "likely");
  assert.notEqual(zero!.toStatus, "likely");
  assert.ok(zero!.conditions.some(c => c.from === true && c.to === false), "the 5-day condition flips from met to unmet");
  assert.ok(diff.deadlines.some(d => d.id === "R2027.bank_response"), "bank response deadline moves with the report date");
  assert.equal(diff.material, true);
  assert.equal(compareAssessments(assess(third(2), AS_OF_2027), assess(third(2), AS_OF_2027)).material, false);
  const late = compareAssessments(assess(meera(), AS_OF_2026), assess(r2027(6, 0), AS_OF_2027)).pathways.find(p => p.id === "R2027.compensation");
  assert.equal(late!.change, "added");
  assert.equal(late!.toStatus, "window_closed");
  assert.ok(late!.conditions.some(c => /bank within 5 calendar days/.test(c.text) && c.to === false), "an added pathway carries its unmet condition as the reason");
});

test("contradiction impact: a disputed amount under 2017 customer fault changes no rule outcome", () => {
  const m = newModel(meera(), AS_OF_2026);
  m.candidates.push(cand({ field: "amountPaise", txnId: "UPI634100218893", value: 2000000, source: "manual" }));
  const [c] = findContradictions(m, AS_OF_2026);
  assert.equal(c.values.length, 2);
  assert.deepEqual(c.impacts, ["none"]);
  assert.equal(c.blocksDocuments, true);
});

test("contradiction impact: a disputed amount under 2027 compensation changes the money", () => {
  const m = newModel(r2027(2), AS_OF_2027);
  m.candidates.push(cand({ field: "amountPaise", txnId: "UPIREF2027A1", value: 2000000, source: "manual" }));
  const [c] = findContradictions(m, AS_OF_2027);
  assert.ok(c.impacts.includes("amount"));
  assert.ok(c.affectedPathways.includes("R2027.compensation"));
});

test("contradiction impact: a disputed report date that crosses the 5-day window changes the pathway and deadlines", () => {
  const m = newModel(r2027(3), AS_OF_2027);
  m.candidates.push(cand({ field: "reportedToBankAt", value: "2027-01-16", source: "bank_reply" }));
  const [c] = findContradictions(m, AS_OF_2027);
  assert.equal(c.impacts[0], "pathway");
  assert.ok(c.impacts.includes("deadline"));
  assert.ok(c.affectedPathways.includes("R2027.compensation"));
});

test("contradiction impact: agreeing sources corroborate instead of conflicting; acknowledgement mismatch needs information", () => {
  const m = newModel(meera(), AS_OF_2026);
  m.candidates.push(cand({ field: "amountPaise", txnId: "UPI634100218893", value: 1840000, source: "text" }));
  assert.equal(findContradictions(m, AS_OF_2026).length, 0);
  m.candidates.push(cand({ field: "ncrpAckNumber", value: "31511260099999", source: "ack" }));
  const [c] = findContradictions(m, AS_OF_2026);
  assert.ok(c.impacts.includes("information"));
});

test("resolving a contradiction updates facts, candidate statuses, provenance and history", () => {
  let m = newModel(meera(), AS_OF_2026);
  m.candidates.push(cand({ id: "c1", field: "amountPaise", txnId: "UPI634100218893", value: 2000000, source: "manual" }));
  const [c] = findContradictions(m, AS_OF_2026);
  const chosen = c.values.find(v => !v.confirmed)!;
  m = resolveContradiction(m, c, chosen, AS_OF_2026);
  assert.equal(m.facts.transactions[0].amountPaise, 2000000);
  assert.equal(m.candidates.find(x => x.id === "c1")!.status, "accepted");
  assert.equal(m.provenance["UPI634100218893:amountPaise"], "manual");
  assert.equal(m.history.at(-1)!.reason, "resolved");
  assert.equal(m.history[0].facts.transactions[0].amountPaise, 1840000, "previous version preserved");
  assert.equal(findContradictions(m, AS_OF_2026).length, 0);
});

test("strategy: an unreported case puts emergency reporting first and never waits on anything", () => {
  const f = r2027(null);
  const s = buildStrategy(newModel(f, AS_OF_2027), assess(f, AS_OF_2027), { asOf: IST("2027-01-11") });
  assert.equal(s.find(a => a.id === "report_1930")!.cls, "now");
  assert.equal(s.find(a => a.id === "report_bank")!.cls, "now");
  assert.deepEqual(s.find(a => a.id === "report_1930")!.dependsOn, []);
  assert.equal(nextAction(s)!.id, "report_1930");
  assert.equal(s.find(a => a.id === "money_restoration")!.cls, "blocked");
  assert.equal(s.find(a => a.id === "ombudsman")!.cls, "blocked");
});

test("strategy: disputed facts block documents but never block emergency reporting", () => {
  const m = newModel(r2027(null), AS_OF_2027);
  m.candidates.push(cand({ field: "amountPaise", txnId: "UPIREF2027A1", value: 2000000, source: "manual" }));
  const c = findContradictions(m, AS_OF_2027);
  const s = buildStrategy(m, assess(m.facts, AS_OF_2027), { asOf: AS_OF_2027, contradictions: c });
  assert.equal(s.find(a => a.id === "report_1930")!.cls, "now");
  assert.equal(s.find(a => a.id === "written_complaint")!.cls, "blocked");
  assert.equal(s.find(a => a.id === "written_complaint")!.reason, "disputed_facts");
  assert.ok(s.some(a => a.id.startsWith("resolve:") && a.cls === "clarify"));
});

test("strategy: ombudsman becomes available only after a bank rejection or a missed bank deadline, timing marked unverified", () => {
  const f = r2027(2);
  const a = assess(f, AS_OF_2027);
  const waiting = buildStrategy(newModel(f, AS_OF_2027), a, { asOf: AS_OF_2027 });
  assert.equal(waiting.find(x => x.id === "ombudsman")!.cls, "waiting");
  assert.equal(waiting.find(x => x.id === "await_bank")!.cls, "waiting");
  assert.equal(waiting.find(x => x.id === "await_bank")!.deadline!.id, "R2027.bank_response");
  const rejected = buildStrategy(newModel(f, AS_OF_2027), a, { asOf: AS_OF_2027, bankReplyClass: "REJECTED_NEGLIGENCE" });
  assert.equal(rejected.find(x => x.id === "ombudsman")!.cls, "parallel");
  assert.equal(rejected.find(x => x.id === "ombudsman")!.timingUnverified, true);
  assert.equal(rejected.find(x => x.id === "request_reasons")!.cls, "now");
  const late = IST("2027-03-15");
  const overdue = buildStrategy(newModel(f, late), assess(f, late), { asOf: late });
  // Past the deadline with no reply: escalate now; "wait for the bank" is no longer the step.
  assert.equal(overdue.find(x => x.id === "await_bank")!.cls, "waiting");
  assert.equal(overdue.find(x => x.id === "await_bank")!.reason, "bank_overdue");
  assert.equal(overdue.find(x => x.id === "ombudsman")!.cls, "now");
});

test("strategy property sweep: invariants hold over 400 generated cases", () => {
  let seed = 7;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const faults = ["bank", "third_party", "customer", "unknown"] as const;
  const replies = [null, "NO_REPLY_YET", "REJECTED_NEGLIGENCE", "PARTIAL", "RESOLVED", "SILENT_PAST_DEADLINE"];
  for (let i = 0; i < 400; i++) {
    const year = rnd(2) ? "2026-11" : "2027-01";
    const bankDay = rnd(3) === 0 ? null : rnd(12);
    const ncrpDay = rnd(3) === 0 ? null : rnd(12);
    const f: CaseFacts = {
      transactions: [{ id: `T${i}AAAAAAAA`, occurredAt: IST(`${year}-05`), amountPaise: 100 * (1 + rnd(90000)) }],
      bankCategory: rnd(4) ? "commercial" : "unknown", accountType: "savings", holderType: "individual", fault: faults[rnd(4)],
      reportedToBankAt: bankDay === null ? null : IST(`${year}-${String(5 + bankDay).padStart(2, "0")}`),
      reportedToNcrpAt: ncrpDay === null ? null : IST(`${year}-${String(5 + ncrpDay).padStart(2, "0")}`),
      ncrpAckNumber: ncrpDay !== null && rnd(2) ? "12345678901234" : null,
    };
    const asOf = IST(`${year}-${String(18 + rnd(10)).padStart(2, "0")}`);
    const a = assess(f, asOf);
    const s = buildStrategy(newModel(f, asOf), a, { asOf, bankReplyClass: replies[rnd(replies.length)] });
    const ids = new Set(a.deadlines.map(d => d.id));
    for (const x of s) if (x.deadline) assert.ok(ids.has(x.deadline.id), `deadline ${x.deadline.id} must come from the engine`);
    const r1930 = s.find(x => x.id === "report_1930")!;
    assert.equal(r1930.cls, f.reportedToNcrpAt ? "done" : "now", "1930 is always now until done");
    assert.equal(s.find(x => x.id === "report_bank")!.cls, f.reportedToBankAt ? "done" : "now");
    const omb = s.find(x => x.id === "ombudsman")!;
    if (!f.reportedToBankAt) assert.equal(omb.cls, "blocked", "no ombudsman before the bank is approached");
    if (!f.ncrpAckNumber) assert.notEqual(s.find(x => x.id === "money_restoration")!.cls, "parallel");
    if (!f.reportedToNcrpAt) assert.equal(nextAction(s)!.id, "report_1930");
  }
});

test("investigation: chronological sequence, totals without double counting, mixed regimes, duplicate guard", () => {
  let m = newModel(meera(), AS_OF_2026);
  const at = AS_OF_2026;
  m = addTransaction(m, { id: "UPI634100219001", occurredAt: IST("2026-11-26", "19:14"), amountPaise: 500000 }, { group: "A" }, "manual", at).model;
  const dup = addTransaction(m, { id: "upi-6341-0021-9001", occurredAt: IST("2026-11-26", "19:20"), amountPaise: 1 }, { group: "A" }, "manual", at);
  assert.equal(dup.error, "duplicate_reference");
  assert.equal(dup.model.facts.transactions.length, 2);
  assert.equal(addTransaction(m, { id: "X", occurredAt: "nope", amountPaise: 5 }, { group: "A" }, "manual", at).error, "invalid");
  m = { ...m, facts: { ...m.facts, recoveredPaise: 300000 } };
  const inv = investigate(m, assess(m.facts, at));
  assert.equal(inv.totalPaise, 2340000);
  assert.equal(inv.outstandingPaise, 2040000);
  assert.equal(inv.rows[1].gapMinutes, 4);
  assert.deepEqual(inv.regimes, ["R2017"]);
  const mixed = addTransaction(m, { id: "UPI700000000001", occurredAt: IST("2027-01-02"), amountPaise: 100000 }, { group: "B" }, "manual", at).model;
  const inv2 = investigate(mixed, assess(mixed.facts, IST("2027-01-05")));
  assert.deepEqual(inv2.regimes.sort(), ["R2017", "R2027"]);
  assert.equal(inv2.groups.length, 2);
  const removed = removeTransaction(mixed, "UPI700000000001", at);
  assert.equal(removed.facts.transactions.length, 2);
  assert.equal(removed.history.at(-1)!.reason, "txn_removed");
  const lone = newModel(meera(), at);
  assert.equal(removeTransaction(lone, "UPI634100218893", at).facts.transactions.length, 1, "last transaction cannot be removed");
});

test("investigation flags a probable duplicate entry (same amount within two minutes, different reference)", () => {
  let m = newModel(meera(), AS_OF_2026);
  m = addTransaction(m, { id: "SMSREF00000001", occurredAt: IST("2026-11-26", "19:11"), amountPaise: 1840000 }, { group: "A" }, "text", AS_OF_2026).model;
  const inv = investigate(m, assess(m.facts, AS_OF_2026));
  assert.equal(inv.rows[1].possibleDuplicateOf, "UPI634100218893");
});

test("digital twin: hypothetical facts never mutate confirmed facts; future simulation moves every transaction to 2027", () => {
  const f = meera();
  const before = JSON.stringify(f);
  const t = twinFacts(f, { bankReportDay: 1, future2027: true }, AS_OF_2026);
  assert.equal(JSON.stringify(f), before);
  assert.equal(t.shiftedYears, 1);
  assert.ok(t.facts.transactions.every(x => x.occurredAt.startsWith("2027-11-26")));
  assert.equal(dayOffset(t.facts, t.facts.reportedToBankAt), 1);
  assert.equal(dayOffset(t.facts, t.facts.reportedToNcrpAt), 0);
  const sim = assess(t.facts, t.asOf);
  const comp = sim.pathways.find(p => p.id === "R2027.compensation")!;
  assert.equal(comp.status, "likely");
  assert.equal(comp.amountPaise, Math.floor(1840000 * 85 / 100));
  assert.equal(twinFacts(f, { ncrpReportDay: null }, AS_OF_2026).facts.reportedToNcrpAt, null);
  assert.equal(twinFacts(r2027(2), { future2027: true }, AS_OF_2027).shiftedYears, 0);
});

test("appeal drafts: citations respect regime and bank category; disputed facts are listed, not asserted", () => {
  const m26 = newModel({ ...meera(), reportedToBankAt: IST("2026-11-27") }, AS_OF_2026);
  const a26 = assess(m26.facts, AS_OF_2026);
  const reasons26 = buildDraft("reasons", { model: m26, assessment: a26, contradictions: [], lang: "en", today: "2026-11-29" });
  assert.ok(!/76S|76K|76I/.test(reasons26.text), "2017 cases must not cite 2027 paragraphs");
  const cites26 = verifiedCitations(a26, "complaint", m26.facts);
  assert.ok(!cites26.some(c => /para 7\(i\)$|para 76N/.test(c)), "the customer-liability rule is never cited against the customer");
  assert.ok(cites26.some(c => /para 9/.test(c)), "the discretionary waiver is cited when the engine offers it");
  assert.ok(reasons26.text.includes("UPI634100218893"));
  const m27 = newModel(r2027(2), AS_OF_2027);
  const a27 = assess(m27.facts, AS_OF_2027);
  const reasons27 = buildDraft("reasons", { model: m27, assessment: a27, contradictions: [], lang: "en", today: "2027-01-22" });
  assert.ok(reasons27.text.includes("76S") && reasons27.text.includes("76K"));
  const sfb = newModel({ ...r2027(2), bankCategory: "small_finance" }, AS_OF_2027);
  const sfbDraft = buildDraft("reasons", { model: sfb, assessment: assess(sfb.facts, AS_OF_2027), contradictions: [], lang: "en", today: "2027-01-22" });
  assert.ok(!/76S|76K|76I/.test(sfbDraft.text), "paragraph numbers are verified for commercial banks only");
  assert.ok(verifiedCitations(assess(sfb.facts, AS_OF_2027), "reasons", sfb.facts).every(c => !/76/.test(c)));
  m27.candidates.push(cand({ field: "amountPaise", txnId: "UPIREF2027A1", value: 2000000, source: "manual" }));
  const disputed = findContradictions(m27, AS_OF_2027);
  const complaint = buildDraft("complaint", { model: m27, assessment: a27, contradictions: disputed, lang: "en", today: "2027-01-22" });
  assert.ok(complaint.text.includes("To be confirmed before sending"));
  assert.ok(complaint.text.includes("₹18,500") && complaint.text.includes("₹20,000"));
  assert.ok(complaint.text.includes("Disputed: Amount (UPIREF2027A1)"), "the disputed line uses a human label");
  assert.ok(!complaint.text.includes("amountPaise"), "the internal field key never reaches the letter");
  const hindiDispute = buildDraft("complaint", { model: m27, assessment: a27, contradictions: disputed, lang: "hi", today: "2027-01-22" });
  assert.ok(hindiDispute.text.includes("विवादित: राशि (UPIREF2027A1)"), "the disputed label is localized");
  assert.ok(!hindiDispute.text.includes("amountPaise"));
  const hindi = buildDraft("complaint", { model: m27, assessment: a27, contradictions: [], lang: "hi", today: "2027-01-22" });
  assert.ok(hindi.text.includes("शिकायत"));
});

test("appeal drafts: ombudsman and rejection drafts are marked not yet appropriate until their prerequisites exist", () => {
  const m = newModel(r2027(2), AS_OF_2027);
  const a = assess(m.facts, AS_OF_2027);
  const ctx = { model: m, assessment: a, contradictions: [], lang: "en" as const, today: "2027-01-22" };
  assert.equal(buildDraft("ombudsman", ctx).appropriate, false);
  assert.equal(buildDraft("rejection", ctx).appropriate, false);
  const reply = { receivedOn: "2027-01-20", text: "We reject the claim because the OTP was shared.", cls: "REJECTED_NEGLIGENCE" };
  assert.equal(buildDraft("ombudsman", { ...ctx, bankReply: reply }).appropriate, true);
  assert.equal(buildDraft("rejection", { ...ctx, bankReply: reply }).appropriate, true);
  const unreported = newModel(r2027(null), AS_OF_2027);
  assert.equal(buildDraft("reasons", { ...ctx, model: unreported, assessment: assess(unreported.facts, AS_OF_2027) }).reason, "needs_bank_report");
});

test("readiness measures completeness only and storage round-trips without floats or duplicated facts", () => {
  const m = newModel(meera(), AS_OF_2026);
  const r = readiness(m, assess(m.facts, AS_OF_2026), []);
  assert.equal(r.total, 8);
  assert.equal(r.items.find(i => i.id === "reported_bank")!.ok, false);
  const irrelevant = newModel({ ...meera(), holderType: "unknown", accountType: "unknown", compensationUsedBefore: null }, AS_OF_2026);
  assert.equal(readiness(irrelevant, assess(irrelevant.facts, AS_OF_2026), []).items.find(i => i.id === "account_details")!.ok, true,
    "2017 customer-fault case: holder, account type and prior compensation are not needed");
  const noRef = { ...newModel(meera(), AS_OF_2026), txnMeta: { UPI634100218893: { group: "A", noRef: true } } };
  assert.equal(readiness(noRef, assess(noRef.facts, AS_OF_2026), []).items.find(i => i.id === "references")!.ok, false);
  assert.equal(storable(m), true);
  const stored = toStored(m);
  assert.equal((stored.ws as Record<string, unknown>).facts, undefined);
  const back = restoreModel(JSON.parse(JSON.stringify(stored)))!;
  assert.deepEqual(back.facts.transactions, m.facts.transactions);
  assert.equal(back.facts.ncrpAckNumber, m.facts.ncrpAckNumber);
  assert.equal(restoreModel({ transactions: [] }), null);
  assert.equal(storable({ ...m, facts: { ...m.facts, recoveredPaise: 1.5 } } as CaseModel), false);
  let big = m;
  for (let i = 0; i < 30; i++) big = { ...big, history: [...big.history, { at: AS_OF_2026, reason: "x", facts: m.facts }].slice(-HISTORY_LIMIT) };
  assert.equal(big.history.length, HISTORY_LIMIT);
});

test("sanity checks flag future dates and malformed acknowledgements without touching rule outcomes", () => {
  const f = { ...meera(), ncrpAckNumber: "123" };
  const issues = sanityIssues({ ...f, transactions: [{ ...f.transactions[0], occurredAt: IST("2026-12-30") }] }, AS_OF_2026).map(i => i.id);
  assert.ok(issues.includes("future.transaction"));
  assert.ok(issues.includes("format.ncrpAckNumber"));
});

/* ───────── what waiting costs · compensation application ───────── */
import { waitingCost, rupeesInWords, compensationClaim } from "../src/workspace.ts";
import { auditBankReply } from "../src/bank_reply.ts";

{ const it = (n: string, f: () => void) => test(`waiting cost ladder: ${n}`, f);
  const one = (y: string, fault: string, extra: Record<string, unknown> = {}) => ({
    transactions: [{ id: "T1", occurredAt: `${y}-01-10T14:00:00+05:30`, amountPaise: 2000000, bankAlertAt: `${y}-01-10T14:00:00+05:30` }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault, compensationUsedBefore: false, ...extra,
  }) as never;
  it("2017 third party: full → capped → bank policy, by date", () => {
    const w = waitingCost(one("2026", "third_party"), "2026-01-11T10:00:00+05:30")!;
    assert.deepEqual(w.steps.map(s => [s.fromDate, s.toDate, s.backPaise, s.basis]), [
      ["2026-01-11", "2026-01-14", 2000000, "zero_liability"],
      ["2026-01-15", "2026-01-19", 1000000, "limited_liability"],
      ["2026-01-20", null, null, "bank_policy"],
    ]);
  });
  it("2027 coerced payment: compensation until day 5, then nothing", () => {
    const w = waitingCost(one("2027", "customer", { customerAction: "coerced" }), "2027-01-11T10:00:00+05:30")!;
    assert.deepEqual(w.pending, ["bank", "ncrp"]);
    assert.deepEqual(w.steps.map(s => [s.toDate, s.backPaise, s.basis]), [["2027-01-15", 1700000, "compensation"], [null, 0, "none"]]);
  });
  it("no alert time: counts from when the money left and says so", () => {
    const noAlert = { ...(one("2026", "third_party") as object), transactions: [{ id: "T1", occurredAt: "2026-01-10T14:00:00+05:30", amountPaise: 2000000, bankAlertAt: null }] } as never;
    const w = waitingCost(noAlert, "2026-01-11T10:00:00+05:30")!;
    assert.equal(w.assumedAlert, true);
    assert.equal(w.steps[0].basis, "zero_liability");
    assert.equal(waitingCost(one("2026", "third_party"), "2026-01-11T10:00:00+05:30")!.assumedAlert, false);
  });
  it("only missing reports move; nothing shown when the date changes nothing", () => {
    const reported = waitingCost(one("2027", "customer", { reportedToBankAt: "2027-01-10T15:00:00+05:30" }), "2027-01-11T10:00:00+05:30")!;
    assert.deepEqual(reported.pending, ["ncrp"]);
    assert.equal(waitingCost(one("2027", "customer", { customerAction: "voluntary" }), "2027-01-11T10:00:00+05:30"), null);
    assert.equal(waitingCost(one("2027", "unknown"), "2027-01-11T10:00:00+05:30"), null);
    assert.equal(waitingCost(one("2027", "third_party", { reportedToBankAt: "2027-01-10T15:00:00+05:30", reportedToNcrpAt: "2027-01-10T15:00:00+05:30" }), "2027-01-11T10:00:00+05:30"), null);
  });
}

{ const it = (n: string, f: () => void) => test(`compensation application: ${n}`, f);
  const facts = {
    transactions: [{ id: "UPI1", occurredAt: "2027-01-10T14:00:00+05:30", amountPaise: 1850000 }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer", customerAction: "coerced",
    reportedToBankAt: "2027-01-11T10:00:00+05:30", reportedToNcrpAt: "2027-01-11T10:00:00+05:30", ncrpAckNumber: "31201270012345", compensationUsedBefore: false,
  } as never;
  const draft = (f: never, lang: "en" | "hi" = "en") => buildDraft("compensation", { model: newModel(f, "2027-01-12T10:00:00+05:30"), assessment: assess(f, "2027-01-12T10:00:00+05:30"), contradictions: [], lang, today: "2027-01-12" });
  it("amount in words uses the Indian system", () => {
    assert.equal(rupeesInWords(1572500), "Rupees fifteen thousand seven hundred twenty-five only");
    assert.equal(rupeesInWords(1234567890), "Rupees one crore twenty-three lakh forty-five thousand six hundred seventy-eight and ninety paise only");
  });
  it("fills the form fields in Annex order with the computed amount", () => {
    const d = draft(facts);
    assert.equal(d.appropriate, true);
    const order = ["Application for Compensation for Small Value Fraudulent Electronic Banking Transactions", "31201270012345", "available only once", "₹15,725 (Rupees fifteen thousand seven hundred twenty-five only)", "undertake to refund", "debit from my account any excess", "Unique Customer Identification Code", "Copy of the NCRP / 1930 complaint", "para 76T(2)"];
    let at = -1;
    for (const part of order) { const i = d.text.indexOf(part); assert.ok(i > at, part); at = i; }
    assert.ok(d.citations.some(c => c.includes("76T(4)–(5)")));
    assert.match(draft(facts, "hi").text, /मुआवज़/);
  });
  it("is not offered for a freely approved payment or a missed window", () => {
    const voluntary = { ...(facts as object), customerAction: "voluntary" } as never;
    assert.equal(draft(voluntary).appropriate, false);
    assert.equal(draft(voluntary).reason, "not_eligible_comp");
    const late = { ...(facts as object), reportedToNcrpAt: "2027-01-20T10:00:00+05:30" } as never;
    assert.equal(compensationClaim(assess(late, "2027-01-21T10:00:00+05:30")), null);
  });
  it("bank-reply check flags a fault finding that hides the compensation", () => {
    const r = auditBankReply("We reject the claim because the OTP was shared.", facts, "2027-01-20T10:00:00+05:30", "2027-01-20");
    const comp = r.checks.find(c => c.id === "compensation")!;
    assert.equal(comp.status, "missing");
    assert.equal(comp.amountPaise, 1572500);
    assert.equal(r.checks.find(c => c.id === "evidence")!.status, "missing");
  });
}

test("rejection letter quotes what the bank's reply left out, with the rule", () => {
  const facts = {
    transactions: [{ id: "UPI1", occurredAt: "2027-01-10T14:00:00+05:30", amountPaise: 1850000 }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer", customerAction: "coerced",
    reportedToBankAt: "2027-01-11T10:00:00+05:30", reportedToNcrpAt: "2027-01-11T10:00:00+05:30", compensationUsedBefore: false,
  } as never;
  const reply = { receivedOn: "2027-01-20", text: "We reject the claim because the OTP was shared.", cls: "REJECTED_NEGLIGENCE" };
  const draft = (kind: "rejection" | "complaint", r: typeof reply | null) => buildDraft(kind, { model: newModel(facts, "2027-01-21T10:00:00+05:30"), assessment: assess(facts, "2027-01-21T10:00:00+05:30"), contradictions: [], lang: "en", today: "2027-01-21", bankReply: r as never });
  const t = draft("rejection", reply).text;
  assert.match(t, /does not meet the following requirements/);
  assert.match(t, /compensation of up to ₹15,725 under para 76T\(1\)/);
  assert.match(t, /burden of proving customer liability lies on the bank \(.*76K\)/);
  assert.doesNotMatch(t, /does not state the reason/);
  assert.doesNotMatch(draft("complaint", reply).text, /does not meet the following requirements/);
  const full = { ...reply, text: "We reject the claim because the OTP was shared; device logs attached. You may apply for compensation under para 76T." };
  assert.doesNotMatch(draft("rejection", full).text, /does not meet the following requirements/);
});

test("waiting cost: a fraud that happened seconds ago is still fully recoverable today", () => {
  const now = "2026-12-08T14:04:34.465Z";
  const facts = { transactions: [{ id: "T", occurredAt: now, amountPaise: 2500000, bankAlertAt: now }],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "third_party",
    compensationUsedBefore: false, reportedToBankAt: null, reportedToNcrpAt: null } as any;
  const w = waitingCost(facts, now)!;
  assert.equal(w.steps[0].fromDate, "2026-12-08");
  assert.equal(w.steps[0].basis, "zero_liability");
  assert.equal(w.steps[0].backPaise, 2500000);
});

test("missing report evidence takes priority when a later debit changes route", () => {
  const facts = meera();
  facts.transactions.push({ ...facts.transactions[0], id: "later", occurredAt: IST("2026-11-27"), bankAlertAt: IST("2026-11-27") });
  const before = structuredClone(facts);
  const [request] = prioritizeEvidence(facts, AS_OF_2026);
  assert.equal(request.field, "reportedToBankAt");
  assert.ok(request.diff.pathways.some(p => p.kind === "post_report_reversal"));
  assert.deepEqual(facts, before);
  facts.reportedToBankAt = IST("2026-11-27");
  assert.deepEqual(prioritizeEvidence(facts, AS_OF_2026), []);
});

test("claim traceability: tracks all six states, multi-debit, superseded evidence, and regeneration without hardcoding", () => {
  const facts: CaseFacts = {
    transactions: [
      { id: "UPI881001112233", occurredAt: IST("2026-11-26", "14:00"), amountPaise: 950000, bankAlertAt: null },
      { id: "UPI881001112244", occurredAt: IST("2026-11-27", "10:15"), amountPaise: 420000, bankAlertAt: IST("2026-11-27", "10:16") },
    ],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer",
    reportedToBankAt: IST("2026-11-26", "20:00"),
    reportedToNcrpAt: IST("2026-11-26", "21:00"),
    ncrpAckNumber: null,
    compensationUsedBefore: false,
  };
  let model: CaseModel = newModel(facts, AS_OF_2026);
  model.provenance = {
    "UPI881001112233:amountPaise": "ocr",
    "UPI881001112233:occurredAt": "ocr",
    "UPI881001112244:amountPaise": "text",
    "UPI881001112244:occurredAt": "text",
    "case:reportedToBankAt": "manual",
    "case:reportedToNcrpAt": "manual",
  };
  model.files = [{ name: "masked-sms.png", sha256: "a".repeat(64), kind: "screenshot", at: AS_OF_2026 }];
  model.candidates = [
    cand({ id: "c_report_conflict", field: "reportedToBankAt", txnId: null, value: IST("2026-11-27", "12:30"), source: "bank_reply" }),
    cand({ id: "c_amt_harmless", field: "amountPaise", txnId: "UPI881001112233", value: 980000, source: "text" }),
    cand({ id: "c_ack_extracted", field: "ncrpAckNumber", txnId: null, value: "99887766554433", source: "ack" }),
  ];

  const a1 = assess(model.facts, AS_OF_2026);
  const c1 = findContradictions(model, AS_OF_2026);
  const draft1 = buildDraft("complaint", { model, assessment: a1, contradictions: c1, lang: "en", today: "2026-11-29" });

  // Multi-debit: each debit has its own claim linked to its transaction reference.
  const tx1 = draft1.claims.find(c => c.id === "txn:UPI881001112233")!;
  const tx2 = draft1.claims.find(c => c.id === "txn:UPI881001112244")!;
  assert.equal(tx1.status, "disputed", "disputed amount on first debit");
  assert.deepEqual(tx1.conflicts[0].impacts, ["none"], "harmless amount conflict still tracked without overstating impact");
  assert.equal(tx2.status, "user_confirmed", "second debit confirmed from text");
  assert.deepEqual(tx2.txnIds, ["UPI881001112244"]);

  // File hash note must explicitly state it does not prove document authenticity.
  assert.ok(tx1.fileNote && /does not prove document authenticity/i.test(tx1.fileNote));

  // Missing bankAlertAt on first debit, extracted unconfirmed ack, unverified manual 1930 report, disputed bank report.
  const alertMissing = draft1.claims.find(c => c.id === "alert:UPI881001112233")!;
  assert.equal(alertMissing.status, "missing_evidence");
  const ackExtracted = draft1.claims.find(c => c.id === "report:ack")!;
  assert.equal(ackExtracted.status, "extracted_awaiting_confirmation");
  const ncrpUnverified = draft1.claims.find(c => c.id === "report:ncrp")!;
  assert.equal(ncrpUnverified.status, "reported_unverified");
  const bankDisputed = draft1.claims.find(c => c.id === "report:bank")!;
  assert.equal(bankDisputed.status, "disputed");

  // Conditional assessment / remedy linked to the post-report debit.
  const postRev = draft1.claims.find(c => c.id.startsWith("pathway:R2017.post_report_reversal"))!;
  assert.equal(postRev.kind, "remedy");
  assert.equal(postRev.status, "conditional_assessment");
  assert.deepEqual(postRev.txnIds, ["UPI881001112244"]);
  assert.ok(postRev.cite && postRev.conflicts.length > 0, "carries citation and flags open report-time dispute");

  // No raw field keys or secret hashes leak into draft text.
  assert.ok(!draft1.text.includes("amountPaise") && !draft1.text.includes("a".repeat(64)));

  // Resolving report-time contradiction preserves custom draft edits, marks them outdated, and keeps decision history.
  model.drafts = { complaint: "stale edited draft" };
  model.draftMeta = { complaint: { baseSig: draftSignature(draft1.text), outdated: false, updatedAt: "2026-11-29T09:30:00+05:30" } };
  const bankContra = c1.find(c => c.field === "reportedToBankAt")!;
  const bankReceiptVal = bankContra.values.find(v => v.sources.includes("bank_reply"))!;
  model = resolveContradiction(model, bankContra, bankReceiptVal, "2026-11-29T10:00:00+05:30");
  assert.equal(model.drafts.complaint, "stale edited draft", "user-edited draft preserved across contradiction resolution");
  assert.equal(model.draftMeta?.complaint?.outdated, true, "outdated flag set when facts change");
  assert.ok(model.history.length >= 2, "previous decision history preserved");

  // Accept extracted ack and resolve harmless amount dispute.
  model = { ...model, facts: { ...model.facts, ncrpAckNumber: "99887766554433" }, provenance: { ...model.provenance, "case:ncrpAckNumber": "ack" } };
  const c2 = findContradictions(model, AS_OF_2026);
  const amtContra = c2.find(c => c.field === "amountPaise")!;
  model = resolveContradiction(model, amtContra, amtContra.values[0], "2026-11-29T10:05:00+05:30");

  const a2 = assess(model.facts, AS_OF_2026);
  const c3 = findContradictions(model, AS_OF_2026);
  const draft2 = buildDraft("complaint", { model, assessment: a2, contradictions: c3, lang: "en", today: "2026-11-29" });
  const bankConfirmed = draft2.claims.find(c => c.id === "report:bank")!;
  assert.equal(bankConfirmed.status, "user_confirmed");
  assert.ok(bankConfirmed.supersededSources.includes("manual"), "superseded manual source retained in metadata");
  assert.equal(draft2.claims.find(c => c.id === "report:ncrp")!.status, "user_confirmed");
  assert.equal(draft2.claims.find(c => c.id === "report:ack")!.status, "user_confirmed");
  assert.equal(draft2.claims.some(c => c.id.startsWith("pathway:R2017.post_report_reversal")), false, "post-report remedy removed after later bank report confirmed");

  // Hindi traceability + compensation draft traceability.
  const hiDraft = buildDraft("complaint", { model, assessment: a2, contradictions: c3, lang: "hi", today: "2026-11-29" });
  assert.ok(hiDraft.claims.every(c => c.why.length > 0 && c.correctionHint.length > 0));
  const m27 = newModel(r2027(2, 2), AS_OF_2027);
  m27.provenance = { "UPIREF2027A1:amountPaise": "ocr", "UPIREF2027A1:occurredAt": "ocr", "case:reportedToBankAt": "bank_reply", "case:reportedToNcrpAt": "ack", "case:ncrpAckNumber": "ack" };
  const compDraft = buildDraft("compensation", { model: m27, assessment: assess(m27.facts, AS_OF_2027), contradictions: [], lang: "en", today: "2027-01-22" });
  assert.equal(compDraft.claims.find(c => c.id === "comp:amount")!.status, "conditional_assessment");
  assert.equal(compDraft.claims.find(c => c.id === "report:bank")!.status, "user_confirmed");
});

test("provenance & draft comparison: stale accepted candidate is not treated as supporting current fact; line diff is exact", () => {
  const m = newModel(meera(), AS_OF_2026);
  m.provenance = { "UPI634100218893:amountPaise": "manual", "UPI634100218893:occurredAt": "manual", "case:reportedToNcrpAt": "ack", "case:ncrpAckNumber": "ack" };
  // Accepted OCR candidate had 1900000, but user later changed facts to 1840000 manually -> stale candidate must NOT corroborate 1840000.
  m.candidates = [
    cand({ id: "cand-old-amt", evidenceId: "EV-101", field: "amountPaise", txnId: "UPI634100218893", value: 1900000, source: "ocr", status: "accepted" }),
  ];
  const d = buildDraft("complaint", { model: m, assessment: assess(m.facts, AS_OF_2026), contradictions: [], lang: "en", today: "2026-11-29" });
  const tx = d.claims.find(c => c.id === "txn:UPI634100218893")!;
  assert.equal(tx.verificationLevel, "user_confirmed_only");
  assert.equal(tx.corroborated, false);
  assert.ok(tx.supersededSources.includes("ocr"));
  assert.ok(!tx.recordRefs.includes("evidence:EV-101"));

  const edited = d.text.replace("Total disputed: ₹18,400", "Total disputed: ₹18,400 (reviewed)") + "\nCustom user note added.";
  const cmp = compareDraftLines(d.text, edited);
  assert.equal(cmp.hasEdits, true);
  assert.ok(cmp.userAddedLines.includes("Custom user note added."));
  assert.ok(cmp.changedOrRemovedGenerated.includes("Total disputed: ₹18,400"));
});

test("prioritizeEvidence: probes bounded boundaries, surfaces contradictions, and flags urgent reporting first", () => {
  // 10-day span under 2027 third-party: day 3 (within 5-day window) vs day 7 (outside 5-day window) vs day 10.
  const f27: CaseFacts = { ...r2027(null), fault: "third_party" };
  const reqs = prioritizeEvidence(f27, IST("2027-01-20", "09:00"));
  assert.equal(reqs[0].field, "reportedToBankAt");
  assert.equal(reqs[0].urgentReportingFirst, true);
  assert.equal(reqs[0].hypothetical, true);
  assert.ok(reqs[0].probeCount >= 3);
  assert.ok(reqs[0].diff.pathways.length > 0);
});

test("buildConditionalActionMap: covers single/multi/reordered debits, exact boundaries, duplicates, partial recovery, mixed regimes, and uncertainty", () => {
  // 1. Single debit, no decision uncertainty.
  const f1: CaseFacts = { ...meera(), reportedToBankAt: IST("2026-11-26", "20:00") };
  const m1 = newModel(f1, AS_OF_2026);
  const map1 = buildConditionalActionMap(m1, assess(f1, AS_OF_2026), [], { asOf: AS_OF_2026 });
  assert.equal(map1.debits.length, 1);
  assert.equal(map1.debits[0].relationToBankReport, "before_report");
  assert.equal(map1.limitations.hasNoDecisionUncertainty, true);
  assert.equal(map1.limitations.singleAccountReportModel, false);
  assert.equal(map1.currentLawOnly, true);

  // 2. Reordered multi-debit + exact report boundary + duplicate debit + mixed 2017/2027 regimes + partial recovery + missing alert + multiple conflicts.
  const reportAt = IST("2027-01-02", "11:00");
  const mixedFacts: CaseFacts = {
    transactions: [
      { id: "TXN_AFTER", occurredAt: IST("2027-01-03", "09:00"), amountPaise: 700000, bankAlertAt: IST("2027-01-03", "09:01") },
      { id: "TXN_EXACT", occurredAt: reportAt, amountPaise: 500000, bankAlertAt: null },
      { id: "TXN_2017_A", occurredAt: IST("2026-12-31", "22:00"), amountPaise: 400000, bankAlertAt: null },
      { id: "TXN_2017_DUP", occurredAt: IST("2026-12-31", "22:01"), amountPaise: 400000, bankAlertAt: null },
    ],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "customer",
    reportedToBankAt: reportAt,
    reportedToNcrpAt: IST("2027-01-02", "12:00"),
    ncrpAckNumber: "12345678901234",
    recoveredPaise: 250000,
    compensationUsedBefore: false,
  };
  const mm = newModel(mixedFacts, IST("2027-01-05", "09:00"));
  mm.candidates = [
    cand({ id: "c-rep", field: "reportedToBankAt", txnId: null, value: IST("2027-01-04", "10:00"), source: "bank_reply" }),
    cand({ id: "c-alert", field: "bankAlertAt", txnId: "TXN_2017_A", value: IST("2027-01-01", "09:00"), source: "text" }),
  ];
  const cons = findContradictions(mm, IST("2027-01-05", "09:00"));
  const assessM = assess(mm.facts, IST("2027-01-05", "09:00"));
  const mapM = buildConditionalActionMap(mm, assessM, cons, { asOf: IST("2027-01-05", "09:00") });

  // Chronological order preserved despite input order.
  assert.deepEqual(mapM.debits.map(d => d.txnId), ["TXN_2017_A", "TXN_2017_DUP", "TXN_EXACT", "TXN_AFTER"]);
  assert.equal(mapM.debits[1].possibleDuplicateOf, "TXN_2017_A");
  assert.equal(mapM.debits[2].bankAlertStatus, "missing_uses_txn_time");
  assert.equal(mapM.limitations.mixedRegimes, true);
  assert.equal(mapM.limitations.unattributedPartialRecovery, true);
  assert.equal(mapM.limitations.singleAccountReportModel, true);
  assert.ok(mapM.limitations.duplicateTxnCount >= 1);
  assert.equal(mapM.limitations.hasNoDecisionUncertainty, false);
  // Disputed report time creates a fork whose earlier branch includes TXN_AFTER in postReportTxnIds and later branch removes it.
  const bankFork = mapM.forks.find(f => f.field === "reportedToBankAt")!;
  assert.equal(bankFork.status, "disputed");
  assert.equal(bankFork.branches[0].postReportTxnIds.includes("TXN_AFTER"), true);
  assert.equal(bankFork.branches[1].postReportTxnIds.includes("TXN_AFTER"), false);
  assert.ok(!bankFork.branches[0].postReportTxnIds.includes("TXN_EXACT"), "exact boundary is not post-report");

  // Confirm exact boundary without contradiction -> at_report relation.
  const cleanMap = buildConditionalActionMap(newModel(mixedFacts, IST("2027-01-05", "09:00")), assessM, [], { asOf: IST("2027-01-05", "09:00") });
  assert.equal(cleanMap.debits.find(d => d.txnId === "TXN_EXACT")!.relationToBankReport, "at_report");
  assert.equal(cleanMap.debits.find(d => d.txnId === "TXN_AFTER")!.relationToBankReport, "after_report");
  assert.equal(cleanMap.debits.find(d => d.txnId === "TXN_2017_A")!.relationToBankReport, "before_report");

  // Storage check documents 12-key CaseFacts schema including customerAction + draftMeta round-trip.
  const stored = toStored(mm);
  assert.ok("customerAction" in stored);
  assert.ok(restoreModel(stored) !== null);
});

test("Sprint 05 action map: case vs debit scope, anchored deadlines, aggregate routes, boundary branches, distinct near-duplicates", () => {
  const asOf = IST("2026-12-01", "09:00");
  const facts: CaseFacts = {
    transactions: [
      { id: "UPI_A", occurredAt: IST("2026-11-20", "18:00"), amountPaise: 1000000, bankAlertAt: IST("2026-11-20", "18:00") },
      { id: "UPI_B", occurredAt: IST("2026-11-24", "10:00"), amountPaise: 600000, bankAlertAt: null },
      { id: "UPI_C", occurredAt: IST("2026-11-24", "10:01"), amountPaise: 600000, bankAlertAt: null },
    ],
    bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "third_party",
    reportedToBankAt: IST("2026-11-23", "12:00"), reportedToNcrpAt: IST("2026-11-23", "12:30"), ncrpAckNumber: "31511260012345",
    recoveredPaise: 300000, compensationUsedBefore: false,
  };
  const m = newModel(facts, asOf);
  const map = buildConditionalActionMap(m, assess(facts, asOf), [], { asOf });
  const byId = Object.fromEntries(map.debits.map(d => [d.txnId, d]));

  // Reporting windows are counted from UPI_A's alert: only UPI_A carries them; later debits never inherit them.
  const reportBank = map.caseDeadlines.find(d => d.id === "R2017.report_bank")!;
  assert.equal(reportBank.scope, "reporting_window");
  assert.deepEqual(reportBank.anchorTxnIds, ["UPI_A"]);
  assert.deepEqual(byId.UPI_A.relevantDeadlines.map(d => d.id).sort(), ["R2017.limited_window", "R2017.report_bank"]);
  assert.deepEqual(byId.UPI_B.relevantDeadlines, []);
  assert.deepEqual(byId.UPI_C.relevantDeadlines, []);
  assert.ok(map.caseDeadlines.filter(d => d.scope === "after_bank_report").every(d => d.anchorTxnIds.length === 0));

  // Case-wide actions are listed once at case level; debit-level actions are only transaction-specific.
  assert.ok(map.caseActionIds.includes("written_complaint"));
  assert.ok(!map.caseActionIds.includes("find_alert"));
  for (const d of map.debits) assert.ok(d.txnActionIds.every(id => !map.caseActionIds.includes(id)), d.txnId);

  // Routes covering several debits are flagged as one aggregate, never as each debit's own recoverable amount.
  const prr = byId.UPI_B.applicablePathways.find(p => p.kind === "post_report_reversal")!;
  assert.equal(prr.isAggregate, true);
  assert.equal(prr.coveredTxnCount, 2);
  assert.equal(prr.amountPaise, 1200000);
  for (const d of map.debits) assert.equal(d.amountPaise, facts.transactions.find(t => t.id === d.txnId)!.amountPaise, "recovery never allocated to a debit");
  assert.equal(map.limitations.unattributedPartialRecovery, true);

  // UPI_C is a possible duplicate of UPI_B (same amount, 1 minute) but has its own reference: it stays in the route.
  assert.equal(byId.UPI_C.possibleDuplicateOf, "UPI_B");
  assert.ok(prr && byId.UPI_C.applicablePathways.some(p => p.id === prr.id));

  // Missing bank-report time: branches are the engine's own decision boundaries, each with a distinct outcome.
  const m2 = newModel({ ...facts, reportedToBankAt: null }, asOf);
  const fork = buildConditionalActionMap(m2, assess(m2.facts, asOf), [], { asOf }).forks.find(f => f.field === "reportedToBankAt")!;
  assert.equal(fork.status, "missing");
  assert.ok(fork.branches.every(b => b.hypothetical && !b.confirmed));
  assert.deepEqual(fork.affectedTxnIds, ["UPI_A", "UPI_B", "UPI_C"], "near-duplicate stays in the fork");
  assert.deepEqual(fork.branches.map(b => b.postReportTxnIds), [["UPI_B", "UPI_C"], ["UPI_C"], [], [], []]);
  assert.deepEqual(fork.branches.map(b => b.value), [
    "2026-11-24 09:59 IST", "2026-11-24 10:00 IST", "2026-11-24 23:59 IST", "2026-11-30 23:59 IST", "2026-12-01 09:00 IST",
  ]);
  const keys = fork.branches.map(b => JSON.stringify([b.postReportTxnIds, b.pathwayChanges]));
  assert.equal(new Set(keys).size, keys.length, "no two branches share an outcome");

  // Current law only: no 2027 regime appears for 2026 debits, and no future-dated payment is assumed.
  assert.equal(map.regimeScope, "r2017_only");
  assert.equal(map.hasFutureDatedTxn, false);
  assert.equal(map.currentLawOnly, true);
});

test("customerAction is stored independently: valid labels round-trip, unknown labels are dropped without losing the case", () => {
  for (const action of ["shared_credentials", "coerced", "voluntary"] as const) {
    const m = newModel({ ...r2027(1), customerAction: action }, AS_OF_2027);
    const back = restoreModel(JSON.parse(JSON.stringify(toStored(m))))!;
    assert.equal(back.facts.customerAction, action);
  }
  const plain = toStored(newModel(r2027(1), AS_OF_2027));
  assert.equal(plain.customerAction, null);
  assert.equal(restoreModel(JSON.parse(JSON.stringify(plain)))!.facts.customerAction, undefined);
  const bad = restoreModel({ ...JSON.parse(JSON.stringify(plain)), customerAction: "made_up" })!;
  assert.ok(bad, "case kept");
  assert.equal(bad.facts.customerAction, undefined);
  assert.equal(restoreModel({ ...JSON.parse(JSON.stringify(plain)), customerAction: 7 }), null, "non-text still rejected");
});
