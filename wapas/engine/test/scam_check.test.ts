import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkMessage, linkIssues } from "../src/scam_check.ts";

const data = JSON.parse(readFileSync(new URL("./fixtures/scam_messages.json", import.meta.url), "utf8"));

for (const split of ["dev", "holdout"]) {
  test(`scam check: every ${split} message gets the expected verdict and advice`, () => {
    for (const m of data[split]) {
      const r = checkMessage(m.text);
      if (m.label === "scam") {
        assert.equal(r.verdict, "scam", `${m.text} -> ${r.verdict} ${r.rules}`);
        if (m.kind) assert.equal(r.kind, m.kind, `${m.text} -> kind ${r.kind}`);
      } else {
        assert.equal(r.verdict, "no_signs", `${m.text} -> ${r.verdict} ${r.rules}`);
      }
    }
  });
}

test("scam check: highlights point at the exact words and never overlap", () => {
  const text = "Your KYC has expired. Share the OTP now: http://sbi-kyc-update.xyz";
  const r = checkMessage(text);
  for (const h of r.hits) assert.equal(text.slice(h.start, h.end), h.text);
  for (let i = 1; i < r.hits.length; i++) assert.ok(r.hits[i].start >= r.hits[i - 1].end);
});

test("scam check: links", () => {
  assert.deepEqual(linkIssues("https://onlinesbi.sbi/login").issues, []);
  assert.deepEqual(linkIssues("https://www.uidai.gov.in").issues, []);
  assert.ok(linkIssues("http://sbi.co.in.verify-kyc.com").issues.includes("lookalike"));
  assert.ok(linkIssues("bit.ly/x").issues.includes("shortener"));
  assert.ok(linkIssues("http://10.2.3.4/a").issues.includes("ip"));
  assert.ok(linkIssues("http://x.top/app.apk").issues.includes("apk"));
});

test("scam check: empty and oversized input are safe", () => {
  assert.equal(checkMessage("").verdict, "no_signs");
  assert.equal(checkMessage("a".repeat(100000)).verdict, "no_signs");
});

test("scam check: free-money bait is a prize signal, plain 'free' is not", () => {
  for (const t of ["GET FREE MONEY", "Free cash for everyone, click now", "मुफ़्त पैसे पाएं"]) {
    assert.ok(checkMessage(t).rules.includes("prize"), t);
  }
  for (const t of ["Are you free tomorrow?", "Money transferred to your account", "Free delivery on your order"]) {
    assert.ok(!checkMessage(t).rules.includes("prize"), t);
  }
});
