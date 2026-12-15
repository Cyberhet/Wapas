import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { domainCandidates, normalizeDomain, normalizeUrl } from "../../src/lib/normalize.ts";

const contract = JSON.parse(readFileSync(new URL("../../../../packages/contracts/network.json", import.meta.url), "utf8"));

test("url: lowercase scheme+host, drop query/fragment/default port, strip trailing slash", () => {
  assert.equal(normalizeUrl("HTTPS://SBI-KYC-Update.Example/login?ref=9123#x"), "https://sbi-kyc-update.example/login");
  assert.equal(normalizeUrl("https://example.com:443/a/b/"), "https://example.com/a/b");
  assert.equal(normalizeUrl("http://example.com:80/"), "http://example.com");
  assert.equal(normalizeUrl("http://example.com:8080/x"), "http://example.com:8080/x");
  assert.equal(normalizeUrl("https://example.com/Path/Case"), "https://example.com/Path/Case");
  assert.equal(normalizeUrl("https://example.com///"), "https://example.com");
});

test("url: IDNA host becomes punycode", () => {
  assert.equal(normalizeUrl("https://bücher.example/x"), "https://xn--bcher-kva.example/x");
});

test("url: only http/https; scheme-less treated as http like the server", () => {
  assert.equal(normalizeUrl("ftp://example.com/x"), null);
  assert.equal(normalizeUrl("javascript:alert(1)"), null);
  assert.equal(normalizeUrl("chrome://settings"), null);
  assert.equal(normalizeUrl("example.com/x/"), "http://example.com/x");
  assert.equal(normalizeUrl(""), null);
});

test("domain: host lowercased, punycode, leading www. removed", () => {
  assert.equal(normalizeDomain("https://WWW.Example.com/x?y"), "example.com");
  assert.equal(normalizeDomain("sbi-kyc-update.example"), "sbi-kyc-update.example");
  assert.equal(normalizeDomain("https://bücher.example"), "xn--bcher-kva.example");
  assert.equal(normalizeDomain("http://www.a.b.example:8080/"), "a.b.example");
  assert.equal(normalizeDomain("localhost"), null);
  assert.equal(normalizeDomain("http://10.0.0.1/"), "10.0.0.1");
});

test("contract demo fixtures normalise as documented", () => {
  assert.equal(normalizeUrl(contract.demo.phish_url), contract.demo.phish_url);
  assert.equal(normalizeDomain(contract.demo.phish_url), contract.demo.phish_domain);
  assert.equal(normalizeUrl("https://sbi-kyc-update.example/login?ref=9123"), contract.demo.phish_url);
  assert.equal(normalizeDomain(contract.demo.legit_url), "example.com");
});

test("domainCandidates walks parents", () => {
  assert.deepEqual(domainCandidates("a.b.example"), ["a.b.example", "b.example"]);
});
