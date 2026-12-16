import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDnrRules, buildOverrideRule, OVERRIDE_PRIORITY, urlRegex } from "../../src/lib/rules.ts";
import type { FeedIndicator } from "../../src/lib/types.ts";

const ORIGIN = "chrome-extension://abcdefghijklmnop";
const feed: FeedIndicator[] = [
  { type: "domain", value: "sbi-kyc-update.example", status: "high_risk", report_count: 3 },
  { type: "domain", value: "verified-bad.example", status: "verified_malicious", report_count: 0 },
  { type: "domain", value: "maybe.example", status: "suspicious", report_count: 2 },
  { type: "url", value: "https://evil.example/pay", status: "high_risk", report_count: 3 },
  { type: "url", value: "https://meh.example/x", status: "suspicious", report_count: 2 },
  { type: "phone", value: "+919876543210", status: "high_risk", report_count: 3 },
];

test("only high_risk/verified_malicious domains and URLs become redirect rules", () => {
  const rules = buildDnrRules(feed, ORIGIN);
  assert.equal(rules.length, 2);
  const [dom, url] = rules;
  assert.deepEqual(dom.condition.requestDomains, ["sbi-kyc-update.example", "verified-bad.example"]);
  assert.deepEqual(dom.condition.resourceTypes, ["main_frame"]);
  assert.equal(dom.action.type, "redirect");
  assert.equal(dom.action.redirect?.regexSubstitution, `${ORIGIN}/interstitial.html#\\1`);
  assert.ok(url.condition.regexFilter);
  const ids = rules.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((i) => Number.isInteger(i) && i > 0));
});

test("domain rule regex captures the full requested URL", () => {
  const [dom] = buildDnrRules(feed, ORIGIN);
  const re = new RegExp(dom.condition.regexFilter!);
  assert.equal("https://sbi-kyc-update.example/login?x=1".replace(re, "$1"), "https://sbi-kyc-update.example/login?x=1");
});

test("URL rule matches query/trailing-slash variants but not other paths", () => {
  const re = new RegExp(urlRegex("https://evil.example/pay")!, "i");
  assert.ok(re.test("https://evil.example/pay"));
  assert.ok(re.test("https://evil.example/pay/"));
  assert.ok(re.test("https://evil.example/pay?amount=1"));
  assert.ok(!re.test("https://evil.example/payroll"));
  assert.ok(!re.test("https://evil.example.attacker.example/pay"));
  assert.ok(!re.test("https://example.com/"));
});

test("legit example.com is never in rules", () => {
  const rules = buildDnrRules(feed, ORIGIN);
  for (const r of rules) {
    assert.ok(!(r.condition.requestDomains ?? []).includes("example.com"));
    if (r.condition.regexFilter && !r.condition.requestDomains) assert.ok(!new RegExp(r.condition.regexFilter).test("https://example.com/"));
  }
});

test("empty feed → no rules", () => {
  assert.deepEqual(buildDnrRules([], ORIGIN), []);
});

test("override rule is a tab-scoped allow with higher priority", () => {
  const r = buildOverrideRule(7, 42, "sbi-kyc-update.example");
  assert.equal(r.action.type, "allow");
  assert.deepEqual(r.condition.tabIds, [42]);
  assert.deepEqual(r.condition.requestDomains, ["sbi-kyc-update.example"]);
  assert.ok(r.priority === OVERRIDE_PRIORITY && r.priority > buildDnrRules(feed, ORIGIN)[0].priority);
});
