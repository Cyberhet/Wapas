import { test } from "node:test";
import assert from "node:assert/strict";
import { assess } from "../src/index.ts";
import { newModel, findContradictions, buildStrategy, nextAction } from "../src/workspace.ts";
const IST = (d: string, t = "00:00") => `${d}T${t}:00+05:30`;
const asOf = IST("2026-12-12", "12:00");
const t1 = { id: "UPI634100218893", occurredAt: IST("2026-12-12", "10:10"), amountPaise: 1840000 };
const t1old = { id: "UPI634100218893", occurredAt: IST("2026-11-20", "19:10"), amountPaise: 1840000 };
const t2 = { id: "UPI634100219104", occurredAt: IST("2026-12-12", "10:40"), amountPaise: 600000 };
const base: any = { bankCategory: "commercial", accountType: "savings", holderType: "individual", fault: "third_party" };
const ack = "31511260012345";
// Expected first action for each situation; urgent reporting always leads.
const EXPECT: Record<string, string> = {"fresh debit, nothing reported": "report_1930", "1930 only, bank not told": "report_bank", "bank only, 1930 not told": "report_1930", "multiple debits, both reported": "find_alert", "1930 reported, ack missing": "record_ack", "conflicting bank times": "resolve:case:reportedToBankAt", "partial recovery": "ask_balance", "bank rejected": "request_reasons", "bank deadline near (old case, no reply)": "find_alert", "bank overdue (2017, reported 100 days ago)": "ombudsman", "uncertain info (fault/bank unknown)": "report_1930"};
const cases: [string, any, any?][] = [
  ["fresh debit, nothing reported", { ...base, transactions: [t1] }],
  ["1930 only, bank not told", { ...base, transactions: [t1], reportedToNcrpAt: IST("2026-12-12", "10:30"), ncrpAckNumber: ack }],
  ["bank only, 1930 not told", { ...base, transactions: [t1], reportedToBankAt: IST("2026-12-12", "10:30") }],
  ["multiple debits, both reported", { ...base, transactions: [t1, t2], reportedToNcrpAt: IST("2026-12-12", "10:30"), reportedToBankAt: IST("2026-12-12", "10:35"), ncrpAckNumber: ack }],
  ["1930 reported, ack missing", { ...base, transactions: [t1], reportedToNcrpAt: IST("2026-12-12", "10:30"), reportedToBankAt: IST("2026-12-12", "10:35") }],
  ["conflicting bank times", { ...base, transactions: [t1, t2], reportedToNcrpAt: IST("2026-12-12", "10:30"), reportedToBankAt: IST("2026-12-12", "10:35"), ncrpAckNumber: ack }, [{ id: "c1", field: "reportedToBankAt", txnId: null, value: IST("2026-12-12", "11:00"), source: "bank_reply", status: "open" }]],
  ["partial recovery", { ...base, transactions: [t1], reportedToNcrpAt: IST("2026-12-12", "10:30"), reportedToBankAt: IST("2026-12-12", "10:35"), ncrpAckNumber: ack, recoveredPaise: 500000 }],
  ["bank rejected", { ...base, transactions: [t1old], reportedToNcrpAt: IST("2026-11-20", "21:00"), reportedToBankAt: IST("2026-11-20", "21:10"), ncrpAckNumber: ack, bankRespondedAt: IST("2026-12-05") }, "rejected"],
  ["bank deadline near (old case, no reply)", { ...base, transactions: [{ ...t1old, occurredAt: IST("2026-12-01", "19:10") }], reportedToNcrpAt: IST("2026-12-01", "21:00"), reportedToBankAt: IST("2026-12-01", "21:10"), ncrpAckNumber: ack }],
  ["bank overdue (2017, reported 100 days ago)", { ...base, transactions: [{ ...t1old, occurredAt: IST("2026-09-01", "19:10") }], reportedToNcrpAt: IST("2026-09-01", "21:00"), reportedToBankAt: IST("2026-09-01", "21:10"), ncrpAckNumber: ack }],
  ["uncertain info (fault/bank unknown)", { transactions: [t1], bankCategory: "unknown", accountType: "unknown", holderType: "unknown", fault: "unknown" }],
];
for (const [name, f, extra] of cases) test(`next action: ${name}`, () => {
  const m: any = newModel(f, asOf);
  let cls: string | null = null;
  if (Array.isArray(extra)) m.candidates = extra; else if (extra === "rejected") { m.bankReplies = [{ receivedOn: "2026-12-05", text: "rejected", cls: "REJECTED_NO_REASON" }]; cls = "REJECTED_NO_REASON"; }
  const st = buildStrategy(m, assess(m.facts, asOf), { asOf, contradictions: findContradictions(m, asOf), bankReplyClass: cls as any });
  assert.equal(nextAction(st)?.id, EXPECT[name]);
  if (!f.reportedToNcrpAt || !f.reportedToBankAt) assert.equal(nextAction(st)?.cls, "now");
});
