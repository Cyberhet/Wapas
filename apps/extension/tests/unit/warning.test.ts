import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assessLocal } from "../../src/lib/assess.ts";
import { combinedRiskLevel, decideWarning, statusMessageKey } from "../../src/lib/warning.ts";
import { MESSAGES } from "../../scripts/messages.mjs";

const contract = JSON.parse(readFileSync(new URL("../../../../packages/contracts/network.json", import.meta.url), "utf8"));
const tokens = JSON.parse(readFileSync(new URL("../../../../packages/design-tokens/tokens.json", import.meta.url), "utf8"));

test("status → action mapping", () => {
  assert.equal(decideWarning("unknown", "none_found").action, "none");
  assert.equal(decideWarning("no_known_reports", "low").action, "none");
  assert.equal(decideWarning("unverified_report", "medium").action, "none");
  const s = decideWarning("suspicious", "none_found");
  assert.deepEqual([s.action, s.overrideAllowed, s.preRequest], ["interstitial", true, false]);
  const h = decideWarning("high_risk", "none_found");
  assert.deepEqual([h.action, h.overrideAllowed, h.preRequest], ["interstitial", true, true]);
  const v = decideWarning("verified_malicious", "none_found");
  assert.deepEqual([v.action, v.overrideAllowed, v.preRequest], ["block", false, true]);
  const d = decideWarning("unknown", "high");
  assert.deepEqual([d.action, d.overrideAllowed, d.preRequest], ["interstitial", true, false]);
});

test("financial banner only for suspicious+ or deterministic high", () => {
  assert.equal(decideWarning("unknown", "medium").financialBanner, false);
  assert.equal(decideWarning("unverified_report", "medium").financialBanner, false);
  assert.equal(decideWarning("suspicious", "none_found").financialBanner, true);
  assert.equal(decideWarning("no_known_reports", "high").financialBanner, true);
});

test("high_risk/verified_malicious force risk level high (contract)", () => {
  assert.equal(combinedRiskLevel("high_risk", "none_found"), "high");
  assert.equal(combinedRiskLevel("verified_malicious", "low"), "high");
  assert.equal(combinedRiskLevel("unknown", "medium"), "medium");
});

test("every contract status has en+hi labels matching tokens, and unknown/no_known_reports never say safe", () => {
  for (const st of contract.statuses) {
    const [en, hi] = MESSAGES[statusMessageKey(st)];
    assert.equal(en, tokens.risk.status[st].label);
    assert.equal(hi, tokens.risk.status[st].label_hi);
    assert.ok(!/safe|सुरक्षित/i.test(en + hi), st);
  }
  for (const lvl of contract.risk_levels) assert.equal(MESSAGES[`level_${lvl}`][0], tokens.risk.level[lvl].label);
  assert.equal(MESSAGES.note_not_safe[0], tokens.terminology.noReports);
});

test("assessLocal: cached domain match covers subdomains and URL variants; example.com untouched", () => {
  const items = {
    "domain|sbi-kyc-update.example": { type: "domain", value: "sbi-kyc-update.example", status: "high_risk" as const, report_count: 3 },
  };
  const a = assessLocal(items, "https://SBI-KYC-UPDATE.example/login?ref=9");
  assert.equal(a.status, "high_risk");
  assert.equal(a.decision.action, "interstitial");
  assert.equal(assessLocal(items, "https://m.sbi-kyc-update.example/").status, "high_risk");
  const legit = assessLocal(items, contract.demo.legit_url);
  assert.equal(legit.status, "unknown");
  assert.equal(legit.decision.action, "none");
});

test("every message has both English and Hindi", () => {
  for (const [k, v] of Object.entries(MESSAGES)) {
    assert.equal((v as string[]).length, 2, k);
    assert.ok((v as string[])[0] && (v as string[])[1], k);
  }
});
