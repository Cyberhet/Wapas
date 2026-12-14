"""Workspace journey: real Chromium against the real local handler (static allowlist + case API).

Covers intake provenance, decision-aware contradictions, change history, the Digital Twin,
bank-reply auditing, appeal drafts, multi-transaction investigation, save/resume, helper
isolation and revocation, Hindi, deletion and responsive layout. Expected outcomes are the
regulatory ones (2017 circular, customer fault; 2027 85% compensation), not UI snapshots.
"""
from __future__ import annotations

import json
import subprocess
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
subprocess.run([sys.executable, str(ROOT / "scripts" / "stage_public.py")], check=True, capture_output=True)
from dev_server import serve  # noqa: E402

ART = ROOT / "artifacts" / "workspace"
ART.mkdir(parents=True, exist_ok=True)
issues: list[str] = []
checks = 0


def check(cond: bool, label: str) -> None:
    global checks
    checks += 1
    if not cond:
        issues.append(label)
        print("FAIL:", label)


def main() -> int:
    server = serve(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        # The authorization probes below deliberately provoke 401/403/404 responses.
        expected = ("status of 401", "status of 403", "status of 404")
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and not any(x in m.text for x in expected) else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base, wait_until="networkidle")

        check(page.locator("#screen-act").is_visible(), "landing visible first")
        check(not page.locator("#wsBottomNav").is_visible(), "no workspace nav on landing")
        check(page.locator(".emergency-strip").is_visible(), "emergency reporting visible")

        comparison = ctx.new_page()
        comparison.goto(base, wait_until="networkidle")
        comparison.locator('[data-go="demo-contradiction"]').first.click()
        check("changes the assessment" in comparison.inner_text("#gapList"), "material dispute shown beside field checks")
        route = comparison.locator(".ev-card").filter(has=comparison.locator('[data-resolve="case:reportedToBankAt"]'))
        check("UPI634100219104" in route.inner_text() and "₹6,000" in route.inner_text(), "report time identifies the affected debit and conditional amount")
        comparison.locator('[data-resolve="case:reportedToBankAt"][data-value="1"]').click()
        receipt = comparison.inner_text(".ev-receipt")
        check("No longer applies" in receipt and "UPI634100219104" in receipt and "₹6,000" in receipt,
              "receipt names the route the chosen report time removes")
        check("Date moves" in receipt and "point(s) rebuilt" in receipt, "receipt lists moved dates and rebuilt complaint points")
        check("before sending your complaint" in comparison.inner_text("#gapList"), "remaining amount dispute still needs confirmation")
        comparison.click('#wsNav [data-module="appeals"]')
        check("Disputed — fix before sending" in comparison.inner_text("#claimTraceability"), "unresolved amount dispute surfaced on its complaint claim")
        comparison.click('#wsNav [data-module="evidence"]')
        check(comparison.locator(".ev-receipt").count() == 0, "receipt is shown once, not after leaving the panel")
        comparison.locator('[data-resolve]').first.click()
        check("Nothing else changes" in comparison.inner_text(".ev-receipt"), "a harmless dispute says nothing else changes")
        check("disputed detail" not in comparison.inner_text("#gapList"), "resolved disputes clear their warning")
        comparison.click('#wsNav [data-module="appeals"]')
        check("Disputed — fix before sending" not in comparison.inner_text("#claimTraceability"), "resolving contradiction regenerates complaint claims cleanly")
        comparison.close()

        # Intake: labelled synthetic sample, suggestions, then the user states a different amount.
        page.click("#toIntake")
        page.click("#loadSynthetic")
        page.wait_for_selector("#uploadPreview:not([hidden])")
        page.click("#extractFields")
        page.wait_for_selector("#confirmFields")
        check(page.input_value('[data-extract-field="utr"]') == "UPI634100218893", "sample suggestion shown")
        page.click("#confirmFields")
        page.click('[data-intake-mode="manual"]')
        check(page.input_value("#inAmount") == "18400", "confirmed suggestion copied to the form")
        page.fill("#inAmount", "20000")
        when = page.input_value("#inDate")
        page.click("#toQuestions")
        check(page.locator("#screen-questions").is_visible(), "questions screen")
        page.check('input[name="fault"][value="customer"]')
        page.check('input[name="didNcrp"][value="yes"]')
        page.fill("#inNcrpAt", when[:11] + "21:05")
        page.fill("#inAck", "123")
        page.click("#toWorkspace")
        check(page.locator("#questionsError").is_visible(), "malformed acknowledgement rejected")
        page.fill("#inAck", "31511260012345")
        page.click("#toWorkspace")
        page.wait_for_selector("#wsPanel .ws-hero")
        check("You bear the loss until you tell the bank" in page.inner_text("#verdict"), "2017 customer-fault outcome from the engine")
        check(page.locator(".ws-badges").inner_text().find("Synthetic") >= 0, "synthetic case labelled")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-overview.png"), full_page=True)

        # Evidence intelligence: the amount disagreement is shown with its real decision impact.
        page.click('#wsNav [data-module="evidence"]')
        priority = page.inner_text("#nextEvidence")
        check("Original bank alert" in priority and "UPI634100218893" in priority and "3 working days" in priority,
              "missing alert evidence names the affected debit and reporting window")
        card = page.locator(".ev-card").first
        check(card.count() == 1, "contradiction detected between sample and manual amount")
        check("Your options stay the same" in card.inner_text(), "impact classified as no rule change (2017 customer fault)")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-evidence.png"), full_page=True)
        # Privacy Shield: local masking, downloaded copy, fingerprint added to the evidence index.
        from PIL import Image, ImageDraw
        shot_png = ART / "shield-input.png"
        img = Image.new("RGB", (480, 200), "white")
        ImageDraw.Draw(img).text((16, 20), "SYNTHETIC  Phone 9876543210  Ref UPI634100218893", fill="black")
        img.save(shot_png)
        page.set_input_files("#shFile", str(shot_png))
        page.wait_for_selector("#shCanvas")
        page.locator("#shCanvas").scroll_into_view_if_needed()
        box = page.locator("#shCanvas").bounding_box()
        page.mouse.move(box["x"] + 20, box["y"] + 15)
        page.mouse.down()
        page.mouse.move(box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.3, steps=4)
        page.mouse.up()
        check("1 mask" in page.inner_text("#shCount"), "drag creates a mask")
        with page.expect_download() as dl:
            page.click("#shDownload")
        check(dl.value.suggested_filename.startswith("masked-"), "masked copy downloaded")
        page.wait_for_timeout(300)
        check("masked-shield-input.png" in page.inner_text("#wsPanel .ws-files"), "masked copy fingerprint in the evidence index")
        page.click('#wsNav [data-module="strategy"]')
        check("Resolve disputed facts first" in page.inner_text("#wsPanel"), "documents blocked by disputed facts")
        check("Do this now" in page.inner_text("#wsPanel"), "emergency action still available")
        page.click('#wsNav [data-module="evidence"]')
        page.click('.ev-card [data-value="1"]')  # the screenshot's ₹18,400 over the remembered ₹20,000
        check(page.locator(".ev-card").count() == 0, "contradiction resolved")
        page.click('#wsNav [data-module="overview"]')
        check("Disputed fact resolved" in page.inner_text("#wsPanel"), "change history records the resolution")

        # Record the bank report: history + strategy change.
        page.fill('[data-record="report_bank"]', when[:11] + "22:00")
        page.click('[data-record-save="report_bank"]')
        text = page.inner_text("#wsPanel")
        check("Bank report recorded" in text, "bank report recorded in history")
        check("Bank complaint" in page.inner_text(".ws-atlas"), "atlas shows bank leg")

        # Digital Twin: future 2027 simulation; confirmed facts unchanged.
        page.click('#wsNav [data-module="twin"]')
        page.select_option('[data-twin-field="holderType"]', "individual")
        page.select_option('[data-twin-field="compensationUsedBefore"]', "false")
        page.check('[data-twin-field="future2027"]')
        twin = page.inner_text("#wsPanel")
        check("Part-compensation" in twin, "2027 simulation shows the compensation pathway")
        check("₹15,640" in twin, "85% of the confirmed ₹18,400 loss computed by the engine")
        check("Not your current legal position" in twin, "future simulation clearly labelled")
        confirmed_col = page.inner_text(".tw-outcome:not(.hypo)")
        check("You bear the loss until you tell the bank" in confirmed_col and "Current RBI rules" in confirmed_col, "confirmed column stays the real current-law case during a simulation")
        check("now shown" in page.inner_text(".tw-changes"), "simulation lists the 2027 pathways as changes")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-twin-2027.png"), full_page=True)
        page.click('[data-move="bank"]')
        page.click('.tw-day[data-day="6"]')
        changes = page.inner_text(".tw-changes")
        hypo_col = page.inner_text(".tw-outcome.hypo")
        check("Time limit passed" in page.inner_text("#wsPanel") and "Reported to the bank within 5 calendar days" in changes,
              "day-6 bank report closes the 2027 compensation window, with the reason shown")
        check("₹15,640" not in hypo_col, "hypothetical no longer shows compensation after the window closes")
        page.click('#wsNav [data-module="overview"]')
        check("You bear the loss until you tell the bank" in page.inner_text("#verdict"), "twin never modifies confirmed facts")

        # Bank reply auditor → strategy and appeals.
        page.click('#wsNav [data-module="bank"]')
        page.click("#bankSample")
        page.click("#analyseReply")
        check("your fault" in page.inner_text("#bankReplyOut"), "rejection classified")
        page.click('#wsNav [data-module="evidence"]')
        check("dated in the future" not in page.inner_text("#gapList"), "a reply received today is not flagged as future-dated")
        page.click('#wsNav [data-module="strategy"]')
        check("Ask for written reasons" in page.inner_text("#wsPanel"), "strategy reacts to rejection")
        page.click('#wsNav [data-module="appeals"]')
        page.click('[data-kind="reasons"]')
        draft = page.input_value("#draftText")
        check("UPI634100218893" in draft and "76S" not in draft, "2017 reasons draft cites no 2027 paragraph")
        check("para 7(i)" not in draft, "customer-liability rule not cited against the customer")
        page.click('[data-kind="ombudsman"]')
        check("Ready to review" in page.inner_text(".ap-status"), "ombudsman draft appropriate after rejection")
        page.click('[data-kind="complaint"]')
        check(page.locator("#claimTraceability .ap-claim").count() >= 3, "complaint draft renders claim-level traceability cards")
        first_claim = page.locator("#claimTraceability .ap-claim").first
        first_claim.locator("summary").click()
        claim_text = first_claim.inner_text()
        check("Why this appears" in claim_text and "What to check before sending" in claim_text, "expanded claim shows origin, why, and correction hint")
        check("Earlier conflicting source replaced" in claim_text and "does not prove document authenticity" in claim_text, "claim notes superseded evidence and truthful hash limit")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-appeals.png"), full_page=True)
        page.locator("#langToggle").select_option("hi")
        check("आपके पुष्ट केस के मुख्य तथ्य और अनुरोध" in page.inner_text("#claimTraceability"), "claim traceability translated in Hindi")
        hindi_letter = page.locator("#wsPanel textarea").first.input_value()
        check("बैंक को रिपोर्ट (उसके अलर्ट से 3 कार्यदिवस)" in hindi_letter and "Report to the bank" not in hindi_letter and "resolution deadline" not in hindi_letter, "Hindi complaint lists its deadlines in Hindi")
        page.wait_for_timeout(250); page.screenshot(path=str(ART / "desktop-appeals-hi.png"), full_page=True)
        page.locator("#langToggle").select_option("en")
        # User custom complaint edits are preserved when facts change and marked outdated with compare/rebuild.
        page.fill("#draftText", draft + "\nCustom note added by user.")
        page.wait_for_timeout(750)
        page.click('#wsNav [data-module="transactions"]')
        page.fill("#nRef", "upi-6341-0021-8893")
        page.fill("#nWhen", when[:11] + "19:14")
        page.fill("#nAmount", "5000")
        page.click("#nAdd")
        check("counted twice" in page.inner_text("#wsPanel"), "duplicate reference rejected")
        page.fill("#nRef", "UPI634100219001")
        page.fill("#nWhen", when[:11] + "19:14")
        page.fill("#nAmount", "5000")
        page.click("#nAdd")
        check("₹23,400" in page.inner_text(".wide-ledger"), "total = 18,400 + 5,000 with no double counting")
        check("UPI634100219001" in page.inner_text("#txConditionalMap") and "different accounts" in page.inner_text("#txConditionalMap"), "conditional multi-debit map shows transactions and single-report limitation")
        map_text = page.inner_text("#txConditionalMap")
        check("Whole case" in page.inner_text("#txMapCase") and map_text.count("Send a written complaint") == 1,
              "case-wide steps appear once at case level, not repeated on every payment")
        check(page.locator("#txConditionalMap .map-fork-head .mono").count() >= 1, "per-payment missing-record checks name their payment")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-transactions.png"), full_page=True)
        page.click('#wsNav [data-module="strategy"]')
        check("How steps connect across your payments" in page.inner_text("#stConditionalMap"), "strategy module surfaces compact multi-debit action map")
        page.click('#wsNav [data-module="appeals"]')
        page.click('[data-kind="complaint"]')
        check(page.locator("#apOutdated").is_visible(), "edited draft preserved and marked outdated after adding a payment")
        check("Custom note added by user." in page.input_value("#draftText"), "user custom wording not discarded")
        page.click("#apCompareBtn")
        check(page.locator("#apCompareBox").is_visible() and "UPI634100219001" in page.inner_text("#apCompareBox"), "compare view shows updated generated draft alongside custom edit")
        page.click("#apRegen")
        check("UPI634100219001" in page.input_value("#draftText"), "rebuild updates draft from confirmed facts")
        page.click('#wsNav [data-module="transactions"]')
        page.locator('[data-remove="UPI634100219001"]').click()
        check("₹18,400" in page.inner_text(".wide-ledger"), "removal updates totals")

        # Save → reload → resume.
        page.click("#wsSaveBtn")
        page.wait_for_selector(".ws-saved")
        history_before = page.evaluate("JSON.parse(localStorage.getItem('wapas-case'))")
        check(bool(history_before and history_before.get("caseId")), "case reference stored locally")
        page.wait_for_timeout(700)
        page.reload(wait_until="networkidle")
        check(page.locator("#resumeBanner").is_visible(), "resume offered after reload")
        page.click("#resumeCase")
        page.wait_for_selector("#wsPanel .ws-hero")
        check("Bank reply recorded" in page.inner_text("#wsPanel"), "history restored from the case store")

        # Family assist: read-only helper, isolation, revocation.
        page.click('#wsNav [data-module="family"]')
        page.click("#fmCreate")
        page.wait_for_selector("#fmUrl")
        link = page.input_value("#fmUrl")
        helper_ctx = browser.new_context(viewport={"width": 390, "height": 844})
        hp = helper_ctx.new_page()
        hp.on("pageerror", lambda e: errors.append(f"helper: {e}"))
        hp.goto(link, wait_until="networkidle")
        hp.wait_for_selector("#wsPanel .ws-hero")
        check("Read-only helper view" in hp.inner_text("#wsHead"), "helper sees read-only badge")
        check(hp.locator("#dFault").is_disabled(), "helper cannot change facts")
        check("#helper=" not in hp.url, "invite removed from the address bar")
        hp.click('#wsNav [data-module="appeals"]')
        check(hp.locator("#claimTraceability .ap-claim").count() >= 3, "helper can inspect claim traceability")
        hp.locator("#claimTraceability .ap-claim summary").first.click()
        check("Why this appears" in hp.locator("#claimTraceability .ap-claim").first.inner_text(), "helper can expand claim details")
        check(hp.locator("#claimTraceability [data-fix-module]").first.is_disabled(), "helper cannot trigger edit navigation buttons")
        hp.click('#wsNav [data-module="transactions"]')
        check(hp.locator("#txConditionalMap").is_visible(), "helper can inspect conditional multi-debit map")
        check(hp.locator("#nAdd").is_disabled(), "helper cannot add transactions")
        hp.click('#wsNav [data-module="overview"]')
        scope = page.evaluate("""async () => {
          const ref = JSON.parse(localStorage.getItem('wapas-case'));
          const auth = { 'content-type': 'application/json', authorization: `Bearer ${ref.token}` };
          const inv = await (await fetch(`cases/${ref.caseId}/helpers`, { method: 'POST', headers: auth, body: '{"scope":"read"}' })).json();
          const invite = new URLSearchParams(inv.helper_url.split('#')[1]).get('helper');
          const ex = await (await fetch(`cases/${ref.caseId}/helper-exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ invite }) })).json();
          const h = { 'content-type': 'application/json', authorization: `Bearer ${ex.token}` };
          const read = (await fetch(`cases/${ref.caseId}`, { headers: h })).status;
          const write = (await fetch(`cases/${ref.caseId}`, { method: 'PATCH', headers: h, body: '{"fault":"bank"}' })).status;
          return { read, write };
        }""")
        check(scope == {"read": 200, "write": 403}, f"helper token can read but not write ({scope})")
        hp.screenshot(path=str(ART / "mobile-helper.png"), full_page=True)
        page.click("#fmRevoke")
        page.wait_for_timeout(300)
        hp.reload(wait_until="networkidle")
        check(not hp.locator("#screen-workspace").is_visible(), "revoked helper link no longer opens the case")
        helper_ctx.close()

        # Authorization: no token, wrong token → refused.
        case_id = history_before["caseId"]
        unauth = page.evaluate(f"""async () => (await fetch('cases/{case_id}')).status""")
        check(unauth == 401, "case read without a token is refused")
        wrong = page.evaluate(f"""async () => (await fetch('cases/{case_id}', {{ headers: {{ authorization: 'Bearer nope' }} }})).status""")
        check(wrong == 401, "case read with a wrong token is refused")

        # Hindi.
        page.click('#wsNav [data-module="overview"]')
        page.locator("#langToggle").select_option("hi")
        check("अगर ऐसा हो तो?" in page.inner_text("#wsNav"), "workspace navigation translated")
        check("बैंक को बताने तक नुकसान आपका" in page.inner_text("#verdict"), "engine outcome translated")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "desktop-overview-hi.png"), full_page=True)
        page.locator("#langToggle").select_option("en")

        # Mobile layout.
        page.set_viewport_size({"width": 390, "height": 844})
        page.click('#wsNav [data-module="overview"]')
        check(page.locator("#wsBottomNav").is_visible(), "bottom navigation on mobile workspace")
        overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(overflow <= 0, f"no horizontal overflow on mobile ({overflow}px)")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "mobile-overview.png"), full_page=True)
        page.click('#wsNav [data-module="twin"]')
        overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(overflow <= 0, f"no horizontal overflow on mobile twin ({overflow}px)")
        page.wait_for_timeout(350); page.screenshot(path=str(ART / "mobile-twin.png"), full_page=True)
        page.set_viewport_size({"width": 1440, "height": 900})
        check(not page.locator("#wsBottomNav").is_visible(), "no bottom navigation on desktop")

        # Delete saved case.
        page.click("#wsDeleteBtn")
        page.wait_for_timeout(300)
        gone = page.evaluate(f"""async () => (await fetch('cases/{case_id}', {{ headers: {{ authorization: 'Bearer {history_before["token"]}' }} }})).status""")
        check(gone == 404, "deleted case is gone from the store")
        browser.close()
    server.shutdown()
    check(not errors, f"no console/page errors: {errors[:3]}")
    report = {"checks": checks, "issues": issues}
    (ROOT / "artifacts" / "workspace_journey.json").write_text(json.dumps(report, indent=2))
    print(f"workspace journey: {checks} checks, {len(issues)} issues")
    return 1 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())
