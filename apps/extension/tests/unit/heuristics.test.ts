import assert from "node:assert/strict";
import { test } from "node:test";
import { assessUrl, levelForScore } from "../../src/lib/heuristics.ts";

const ids = (u: string) => assessUrl(u).signals.map((s) => s.id).sort();

test("level thresholds follow the contract (0 none, 1–29 low, 30–59 medium, ≥60 high)", () => {
  assert.equal(levelForScore(0), "none_found");
  assert.equal(levelForScore(1), "low");
  assert.equal(levelForScore(29), "low");
  assert.equal(levelForScore(30), "medium");
  assert.equal(levelForScore(59), "medium");
  assert.equal(levelForScore(60), "high");
});

test("legit test destination has no signals", () => {
  assert.deepEqual(ids("https://example.com/"), []);
  assert.equal(assessUrl("https://example.com/").level, "none_found");
});

test("official bank domains are not lookalikes", () => {
  assert.deepEqual(ids("https://www.onlinesbi.sbi/"), []);
  assert.deepEqual(ids("https://netbanking.hdfcbank.com/login"), []);
});

test("brand lookalike", () => {
  assert.deepEqual(ids("https://sbi-kyc-update.example/login"), ["lookalike"]);
  assert.equal(assessUrl("https://sbi-kyc-update.example/login").level, "medium");
});

test("brand in subdomain + risky TLD is high", () => {
  const a = assessUrl("https://sbi.co.in.verify-account.xyz/");
  assert.deepEqual(a.signals.map((s) => s.id).sort(), ["brand_in_subdomain", "lookalike", "risky_tld"]);
  assert.equal(a.level, "high");
});

test("punycode host", () => {
  assert.ok(ids("https://xn--sb-pmc.example/").includes("punycode"));
  assert.ok(ids("https://раураl.example/").includes("punycode")); // Cyrillic letters
});

test("IP host, userinfo @, shortener, apk, plain http", () => {
  assert.ok(ids("http://203.0.113.9/login").includes("ip_host"));
  const at = assessUrl("https://www.onlinesbi.sbi@203.0.113.9/login");
  assert.deepEqual(at.signals.map((s) => s.id).sort(), ["at_in_url", "ip_host"]);
  assert.equal(at.level, "high");
  assert.deepEqual(ids("https://bit.ly/abc"), ["shortener"]);
  assert.ok(ids("https://files.example/app.apk").includes("apk"));
  assert.equal(assessUrl("https://files.example/app.apk").level, "high");
  assert.deepEqual(ids("http://plain.example/"), ["plain_http"]);
});

test("loopback/private hosts and non-web schemes are ignored", () => {
  assert.equal(assessUrl("http://127.0.0.1:8765/").score, 0);
  assert.equal(assessUrl("http://192.168.1.1/").score, 0);
  assert.equal(assessUrl("chrome://extensions").score, 0);
});
