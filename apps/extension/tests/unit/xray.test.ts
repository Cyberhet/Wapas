import assert from "node:assert/strict";
import { test } from "node:test";
import { domainInText, splitHost, textMismatch } from "../../src/lib/xray.ts";

test("splitHost names the real site", () => {
  assert.deepEqual(splitHost("onlinesbi.sbi.co.in"), { sub: "onlinesbi.", site: "sbi.co.in" });
  assert.deepEqual(splitHost("sbi.co.in.verify-login.xyz"), { sub: "sbi.co.in.", site: "verify-login.xyz" });
  assert.deepEqual(splitHost("example.com"), { sub: "", site: "example.com" });
  assert.deepEqual(splitHost("192.168.1.10"), { sub: "", site: "192.168.1.10" });
});

test("domainInText ignores file names and plain words", () => {
  assert.equal(domainInText("Visit www.sbi.co.in today"), "www.sbi.co.in");
  assert.equal(domainInText("https://hdfcbank.com/login"), "hdfcbank.com");
  assert.equal(domainInText("Open README.md"), null);
  assert.equal(domainInText("Click here"), null);
});

test("textMismatch flags a link whose text names another site", () => {
  assert.deepEqual(textMismatch("www.sbi.co.in", "sbi-kyc-update.example"), { shown: "sbi.co.in", real: "sbi-kyc-update.example" });
  assert.equal(textMismatch("Read on example.com", "www.example.com"), null);
  assert.equal(textMismatch("Download", "evil.example"), null);
});
