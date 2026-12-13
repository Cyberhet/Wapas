# Wapas: finals playbook · Team Caffeine (Campus to Cloud × Techfest, IIT Bombay, 17 Dec 2026)

> **SUPERSEDED on 13 Dec 2026. Do not use.** The finale package is [`competition/`](competition/README.md). This file wrongly describes Nova and Polly as working, promises "₹25,000 back" and claims no competitor does this. It is kept only as history.

Top 35 finalist. Reporting at 8:30 AM IST on 17 December. All four entry passes and student verifications are complete. For the stage run, use the [live demo storyboard](DEC10_PODIUM_AUDIT/13_LIVE_DEMO_STORYBOARD.md) and refresh it once the release is selected. The 8 December notes below are kept for reference; numbers in them (test counts, dates) predate the 12 December release.

## December 8 planning notes

**Format:** 3-minute live demo, then 2-minute Q&A, in person, before AWS and Techfest judges.
**Rubric (same as R1):** Bharat Impact 30 · Working AWS Build 25 · Innovation 25 · Demo & Storytelling 20.
**Written:** 8 Dec 2026. Nine days left. Code changes are on branch `finals-upgrade`; see `wapas/docs/FINALS_UPGRADE_DEPLOY.md`.

---

## 1. The one-line identity (memorise it)

> **"Wapas is the 5-day clock for fraud victims. Tell it what happened, in Hindi or English, by voice or text. AI reads it, RBI rules decide it, and you get the next right action, your deadlines and a cited complaint. Before the window closes."**

Hook to open with, because no other team has it:

> "On 1 January, fifteen days from today, RBI's new rules give digital-fraud victims zero liability, or up to ₹25,000 compensation, **but only if they report to 1930 *and* their bank within 5 days.** Almost nobody knows. Wapas is that clock."

Differentiator to say in the first 30 seconds of Q&A, because every other finalist can't:

> **"Every team here can tell a victim to call 1930. Wapas tells you what waiting one more day costs, in rupees, from the RBI paragraph. And when the bank replies, Wapas checks the reply against what RBI says it had to contain, then fills in RBI's own compensation form."**

(Verified 8 Dec: the RBI 24 Jun 2026 Amendment Directions apply to EBTs on or after **1 Jan 2027**. No deferral found. Para 76T: 85% of net loss, capped at ₹25,000, gross loss up to ₹50,000, once in a lifetime, both reports within 5 days.)

---

## 2. Where we stand against the rubric

| Criterion | R1 position | Gap judges will see | What we changed or must do |
|---|---|---|---|
| **Bharat Impact (30)** | Strong problem with real stakes; Hindi toggle; helper mode | No user evidence ("20 friends, informal"). Voice and WhatsApp absent. Hindi typed input was read badly (`कल` was never read as yesterday) | ✅ Hindi/English **voice input** · ✅ **Polly read-aloud** · ✅ **WhatsApp plan share** · ✅ Hinglish/Hindi reader fixes · ⏳ **Run a timed 8–10 person test before 14 Dec** (§7). This is the cheapest big jump left |
| **Working AWS Build (25)** | Live on API Gateway, Lambda, DynamoDB, S3, CloudWatch; 56/56 live checks | "Bedrock/Transcribe denied" reads as *AWS AI not used*. Competitors show Nova, Polly and Textract | ✅ Bedrock **Nova Micro** reader + **Polly** voice, both capped and with fallbacks · ✅ IAM fixed for the APAC inference profile (likely cause of the denial) · ⏳ **Deploy and run the live checks** (owner's account) · ⏳ Show a CloudWatch dashboard and Budget alarm on stage |
| **Innovation (25)** | Deterministic RBI engine; decision-changing evidence conflict | Some judges may still call it a "letter generator" | Pitch **"AI reads, rules decide"**: Nova can only *propose* allowlisted values, and it cannot invent a right. Lead with the signature conflict (₹6,000 changes with one timestamp) |
| **Demo & Storytelling (20)** | Polished 2:55 video script | Live is riskier than video; the R1 script opens with statistics | New live script (§5) opens on the deadline hook, then voice in Hindi. Statistics come in only once. Backup video ready |

---

## 3. Who we're up against (public R1 repos; none confirmed as finalists)

About 50 public "Campus to Cloud" repos exist on GitHub. The common pattern: SAM IaC, a live URL in ap-south-1, a deterministic rules core with optional Nova Lite, English/Hindi/Marathi, "honest limits" sections, and test counts. **Our differentiation has to be explicit.**

| Team / repo | What it does | How we beat it in one sentence |
|---|---|---|
| **PayRakshak** (vishesh-017/payrakshak) | Scam-wave clustering, mule graph, "1930 Victim Recovery Desk" checklist | "A checklist tells everyone the same thing. Wapas computes *your* liability and *your* deadlines from RBI paragraphs, per transaction." |
| **SatarkAI** (RameshwariS/SatarkAI) | Investment-scam checker plus first-hour help; Textract, Nova, Translate, Polly | "They check *before* you pay. Wapas is for *after*: the 5-day window, the bank's 45-day clock, the ombudsman." |
| **ScamShield**, **Kagaz Saathi**, **FRAUDGRAPH** | Message/link checkers, mule graphs, alerts | Same line: prevention vs. recovery. We're the only one modelling the 2017 and 2027 liability regimes |
| **ClaimKavach** and other "rules engine + letter" entries | IRDAI bill audit, scholarships, etc. | Deeper: per-transaction regime switch, evidence-conflict detection that shows *which* disagreement changes money, 170+ engine tests, TS↔Python parity |

### What the field looks like (31 public R1 repos we could read, 8 Dec)

Every entry runs on Lambda (31/31); most add DynamoDB (26), API Gateway (24) and S3 (21). 17 use Bedrock, 9 name Nova, 7 use Polly. 19 support Hindi, 12 have voice, 8 WhatsApp. 23 ship IaC, 18 have a live URL, 13 show tests, 13 describe a deterministic core. **So "serverless + Bedrock + Hindi + voice" is the baseline, not a differentiator.** Judges will see it 35 times.

| What judges will see from most finalists | What only Wapas shows |
|---|---|
| A checker or advisor that answers a question | A **case** that runs from the first hour to the bank's reply and the compensation form |
| "Report within the deadline" as advice | **What waiting costs:** the same facts run once per day, so the person sees "₹25,000 until 10 Dec, ₹10,000 until 16 Dec, then bank policy", each step cited |
| A complaint letter | A **rule check of the bank's reply**: on time (76Q), reasons (76S), evidence for "your fault" (76K / 2017 para 12), and the 76Q duty to explain compensation in eligible cases |
| A generic form or none | **RBI's own Annex II(1) compensation application**, filled, with the amount in words, who pays (76T(2)) and the 5-day credit (76T(5)) |
| An LLM verdict | "AI reads, rules decide": the model proposes allowlisted values only; 187 engine tests, TS == Python parity, frozen holdout |

**Line to use if asked about competitors:** "Most fraud tools stop at *don't get scammed* or *call 1930*. The hard part starts after the call: the bank's rules, the windows, the written complaint. That's the part nobody automates, and it's where money is actually won or lost."

---

## 4. What past AWS-backed winners had in common, and our proof for each

Sources: AWS AI for Bharat (BimaSathi, 1st Student Track; Kisan Mitra; Content Room), AWS 10,000 AIdeas (NeuroVoice, AgriNexus, MaatriSahayak), WeMakeDevs × AWS First Commit judging notes.

| Winner pattern | Our proof on stage |
|---|---|
| A concrete underserved user, not "everyone" | "Riya, a student in Pune" (synthetic) and her parents; low-literacy users via voice and read-aloud |
| Vernacular / voice / WhatsApp channel | 🎙 Speak in Hindi → plan; 🔊 Polly reads the next step; WhatsApp plan share |
| End-to-end workflow ending in an artifact | Plan → cited complaint → evidence index → `.ics` reminders → helper link |
| "Decision support, not decision" framing | "The bank decides." Nova only proposes; the person confirms every value |
| Measured system numbers plus cost per user | 56/56 live checks, 16/16 concurrent writes, ~118 ms median; cost per case well under ₹1 (Nova Micro + Lambda + DynamoDB) |
| "Working beats polished; one flow that runs beats five that almost do" | One victim, one journey, live |

**Ways teams lose (avoid all of these):** opening with market size; no one-line identity; demoing parts that half-work; talking about stack choices; slides instead of the product; going over 3:00; no offline backup.

---

## 5. Live 3-minute script (finals version)

Phone (Chrome, mic permission already granted) mirrored to the projector. Desktop tab pre-opened on "See a conflict change the plan". **One speaker** owns the script; a second drives the device.

| Time | Screen | Say |
|---|---|---|
| 0:00–0:20 | Wapas landing on phone, first screen (**Money gone? Start here.**), scrolled just enough to show the calculator under **What changes if you wait?**, already showing ₹25,000 / yesterday | The hook from §1, pointing at the screen: "Report today: ₹25,000 back. Wait four days: you can lose ₹15,000. That's the RBI rule, worked out before she types a word." Tap **From 1 Jan 2027**, then pick "I was threatened into paying": "Digital arrest victim: up to ₹21,250, gone on day 6." |
| 0:20–0:30 | Tap through the day steps under **What changes if you wait?**, then scroll to **Stop the next debit.** and tick "Block your card and UPI": the card turns to **Card blocked** | Say nothing for two seconds while the amount drops step by step: ₹25,000 falls to ₹10,000, then to the bank's own policy. "That's the same fraud, reported one day later each time." |
| 0:30–0:40 | (The 1930 card now shows **What to say on the 1930 call**, filled from her words; point at it for one second) Tap **हिन्दी** → 🎙 **बोलकर बताएँ** → speak: *"कल रात SBI कस्टमर केयर बनकर किसी ने कॉल किया, मेरे खाते से पच्चीस हज़ार कट गए, मैंने कोई OTP नहीं दिया"* → **मेरी योजना दिखाएँ** | "She just talks. Before a single question, Wapas shows the one thing that matters: call 1930." Tap 🔊: Polly reads it aloud |
| 0:40–1:00 | Answer the questions; point at the highlighted ₹25,000, "yesterday", SBI, "without me sharing anything" | "It read the amount, the date, the bank, and that she shared no OTP. It only *highlights*; Riya confirms. **AI reads, rules decide.**" |
| 1:00–1:25 | Recovery home → **What waiting costs** card | "This is the part nobody else shows. Same facts, only the day she tells her bank changes. Today to the 10th: all ₹25,000 back, paragraph 6(b). From the 11th: ₹10,000. From the 17th: the bank's own policy. *That's* what waiting costs." Tap **WhatsApp**: "and her family gets the plan." |
| 1:25–2:10 | Desktop (pre-opened demo case) → **Understand bank reply** → **Fill sample reply** → **Classify** | "Two weeks later the bank writes: *'rejected, you shared the OTP.'* Most apps stop here. Wapas checks the reply against what RBI says it **had** to contain. No evidence for 'your fault': the bank must prove it, paragraph 12. And from January, if it's her fault, the bank **must** tell her about compensation, paragraph 76Q. It didn't. On her facts that's ₹15,640." Click **See the 2027 compensation form** → "One click: RBI's own Annex II form, amount in words, ready to sign." |
| 2:10–2:30 | Architecture strip | "Serverless in Mumbai: API Gateway, Lambda, DynamoDB with conditional writes, private S3 that deletes evidence in a day, **Bedrock Nova** to read, **Polly** to speak. Every AI step is capped and has a fallback; the rules engine also runs offline in the browser." |
| 2:30–2:48 | Proof slide | "194 engine tests, an exact Python port, 19 security red-team gates, 2,470 visual checks. *[If §7 is done:]* We tested with N people: median X to a complete plan." |
| 2:48–3:00 | Close | "From 1 January, five days decide whether the money comes back. Wapas makes sure people don't lose those days, and that the bank follows the rules after. *Wapas* means *back*." |

The ₹6,000 evidence-conflict moment moves to Q&A ("show me something clever"): desktop → **See a conflict change the plan**.

Three visuals on the home page, if you have the seconds:
- **The receipt** (first screen): a sample debit slip prints into view. Tap **Inspect the receipt**, then **Reference**, **Time** or **Amount**: "This is exactly what to save from the bank alert before you report."
- **The shelf** (under "Five steps from panic to a plan"): if a judge asks "what does she actually get?", point at it. Eight documents, grouped by step. Open **Compensation claim** and drag the page to turn it.
- **The close**: on "*Wapas* means *back*", be scrolled to the last section. The giant gold **वापस** sits behind the final button.

**Rehearse to 2:45.** Hard stop at 3:00. If voice fails, type the same sentence: the reader handles it. Say "voice works on most phones; here's the typed path" and keep moving.

### The stand-out moment (use it the second a judge leans in)
Hand the phone over and ask: **"Pick any amount, and any day it happened."** Type exactly what they say into the calculator. The rupees change in front of them, with the RBI paragraph, under today's rules and the 2027 rules. No other team can let a judge choose the input and still show a cited, rupee-exact answer.

Then, if time allows: tap **A fake police call** under **Check it first**. "After the fraud, the scammers come back as police or recovery agents. Wapas marks the exact words that give it away, on the phone, nothing sent." Honest numbers if asked: 21 written rules; on a holdout written afterwards and scored once, 31 of 36 verdicts were exactly right and all 20 scams were flagged; one genuine message was wrongly flagged; we fixed those, so the holdout is no longer unseen.

### If a judge wants to try it (Q&A)
Hand over the phone: "Type or say what happened, any way you like." Reader coverage now includes "25k", "do baar" (twice), "OTP nahi diya", "8,000 got debited", "कल", "15 Dec", bank names and "hacked". If something isn't read, say: "It falls back to plain questions by design. It never guesses."

---

## 6. Q&A bank: additions for the finals

0. **"What about 'digital arrest' scams? The victim paid."** RBI's 2026 directions, para 4(15A), count an approval given "under coercion or duress" as a fraudulent transaction, so the victim is in the 76N/76T compensation route, not simply "at fault". Wapas asks the question, cites the paragraph, and still never promises: the bank classifies under 76K. A payment made freely (a fake seller) is not named in 4(15A), so we show no amount there.

0a. **"How do you know the bank must mention compensation?"** Para 76Q: in cases where the customer is liable (76N), the bank's response "shall include details regarding the compensation mechanism" in eligible cases. Wapas only flags that the reply doesn't mention it, and shows the paragraph. The bank still decides.
0b. **"Isn't the reply check just keyword matching?"** Yes, on purpose. It looks for what a reply *leaves out* (a reason, evidence, compensation, the deadline) and says which rule asks for it. No model reads the bank's letter, so it can't be talked into a verdict. A false "missing" costs the person one polite follow-up question; a missed compensation costs them up to ₹25,000.
0c. **"Why does the waiting ladder count from when the money left?"** The 2017 clock starts at the bank's alert. If we don't know when the SMS came, we use the earliest possible time, which gives the shortest window, and say so on the card. A later alert can only give more time.

The 50 core answers are in `wapas/submission/final-package/06_JUDGE_Q_AND_A.md`. New ones:

1. **"You said AI isn't in the decision. Then why Bedrock at all?"** People don't write "₹25,000 on 2026-12-07 22:30". They say "kal raat 25 hazaar kat gaye". Nova turns that into proposed values. The server and the browser both drop anything outside an allowlist. Every value is shown for confirmation, and the rules compute rights from confirmed facts only. A prompt-injection test is in `backend/test_understand.py`.
2. **"Does data leave India?"** The app, DynamoDB and S3 are in ap-south-1. Nova in Mumbai runs through AWS's APAC cross-Region inference profile, so the *text of the statement* may be processed in another APAC Region. Nothing is stored by Bedrock. That's why it's optional and off by default, and why we send only the statement, never identifiers. Production path: an India-only model when one is available in-Region.
3. **"Why browser speech for voice input, not Transcribe?"** Transcribe is Paid-plan only and the rules require Free Tier. Browser speech is instant and free, the text stays editable, and a Transcribe hi-IN path is already written (`backend/voice.py`).
4. **"How is this different from PayRakshak / SatarkAI / a 1930 checklist?"** §3 line.
5. **"What breaks first?"** (Name real weaknesses; it earns credibility.)
   - The reader handles one payment at a time; multiple debits are flagged, not merged.
   - Bank discretion on "customer negligence" after day 5.
   - 76T compensation only covers frauds up to one year after 1 Jan 2027.
   - RBI amendments need a new rule-pack version; packs are versioned and fingerprinted.
6. **"RBI just proposed a Stop Switch and a Trusted Person (draft Fifth Amendment, comments due 14 Dec)?"** Our helper mode is already a scoped, read-only, revocable trusted person. If the draft is notified, the Trusted Person maps directly onto it. A Stop Switch would become step 1 in "Do this now". *(Source: MediaNama, Nov 2026. Check the RBI draft before quoting.)*
7. **"Who pays for this at scale?"** Running cost per case is far below ₹1. Natural partners: banks (fewer complaints to the ombudsman, and the 2027 rules put the burden of proof on them), state cyber cells, CSCs. The core rules engine is open.
8. **"Is it legal advice?"** No. Procedural information with citations. The person files. The bank decides.
9. **"What about the I4C Money Restoration Module?"** It restores *frozen* money after police and bank verification; under ₹50,000 needs no FIR. Wapas points people there after 1930. We don't replace official channels; we sequence them.

---

## 7. The single most valuable thing left: a real timed test (by 14 Dec)

**Ready to run:** printable case cards, the results table and the honest-reporting rules are in `wapas/docs/USER_TEST_KIT.md`. Open the app with `#study` and a local timer shows "first step shown" and "full plan ready" for each person.

Judges discount "20 friends said it's good". A small, honest, timed test is concrete Bharat-Impact evidence and costs one afternoon.

- **Who:** 8–10 people. Include at least 3 non-engineers, 2 who prefer Hindi, and 1 aged 45 or over (parents, mess staff, a security guard, with consent).
- **Task:** hand them a **synthetic** case card ("You lost ₹12,000 yesterday after a call from 'SBI'. You didn't share an OTP.") and say "Use Wapas to find out what to do."
- **Measure:**
  1. Seconds until they see "Call 1930".
  2. Minutes to a complete plan.
  3. Whether they could name their bank-reporting deadline afterwards (yes/no).
  4. One sentence of feedback.
- **Report honestly:** "n = 9, median 2 min 40 s to a full plan, 8 of 9 could state their deadline." No extrapolation. No real victim data.
- Log it in `wapas/docs/HUMAN_FEEDBACK.md` with the date and consent note. Put one line on the proof slide.

Optional extra if anyone has a contact: a 10-minute call with a college or district **cyber-cell** officer or a bank branch grievance officer. Even one sentence ("this is the information people ask us for") is gold. Never claim a partnership that doesn't exist.

---

## 8. Nine-day plan

| Date | Must happen | Owner (assign) |
|---|---|---|
| **8–9 Dec** | Review and merge `finals-upgrade`. Account owner runs the Bedrock/Polly checks and deploys (`docs/FINALS_UPGRADE_DEPLOY.md`). Re-run `verify_live.py`. Ask the Techfest **Doubt** section if Bedrock needs a Paid plan | Lead + AWS owner |
| 9–10 Dec | Rehearse the §5 script 5 times with a stopwatch. Record a **backup video** of the same flow on the deployed URL | Speaker + driver |
| 10–13 Dec | Timed user test (§7). Update the proof slide | Two members |
| 11 Dec | ~~Legal check 4(15A)~~ done and built (§10.1). Rehearse the "digital arrest" line, and Q&A 0a–0c (reply check, waiting ladder) | Rules owner |
| 12–14 Dec | Polish: phone hotspot plan, mic permission, Chrome on the demo phone, printed synthetic case cards, one-slide architecture, one-slide proof | Everyone |
| 15 Dec | Freeze. No deploys after this. Budget alert confirmed. URL checked from mobile data | AWS owner |
| 16 Dec | Travel. Two full rehearsals at the venue if possible. Check `/health` that night | Everyone |
| **17 Dec** | Check `/health` and load the guide once on the venue network an hour before. Keep the backup video and screenshots offline on two devices | Everyone |

## 9. Demo-day risk checklist

- [ ] Live URL loads on mobile data (not only venue Wi-Fi). Phone hotspot charged.
- [ ] Mic permission granted for the site in Chrome on the demo phone. Tested in the room (noise).
- [ ] Polly and Nova on (`/health` shows `"understand": true, "speak": true`). If not, the browser voice and rules reader still work: rehearse that path too.
- [ ] `sessionStorage` cleared before going on stage (or use a fresh incognito tab).
- [ ] Backup video (≤ 3:00) on a laptop **and** a phone, offline.
- [ ] AWS Budget alarm on; no deploys after 15 Dec; the R1 commit noted for rollback.
- [ ] Every member's Builder Center and SheerID verification is done (required to *win*).
- [ ] Never say: "guaranteed refund", "AI decides", "world's first", invented user numbers.

## 10. Open items to verify (don't quote until checked)

1. ✅ **Coercion clause, RBI 2026 directions, 4(15A): verified and built.** The notified text (RBI/2026-27/167, 24 Jun 2026) defines a "fraudulent EBT" as one executed with credentials "obtained from the customer through fraudulent means" or "by granting approval under coercion or duress", and/or an unauthorised EBT (4(26B)). Those fall under 76N and are eligible for 76T compensation. A payment approved *freely* is not named. Wapas now asks how it happened ("I was threatened or forced", "I shared an OTP", "I paid myself"), cites 4(15A) on the compensation pathway, and **never shows a compensation amount for a freely approved payment**: it tells the person the bank classifies it under 76K. This is our strongest new finals line: *"From 1 January, a 'digital arrest' victim isn't just negligent in RBI's eyes. Wapas is the only tool that knows that."* No paragraph expressly gives coerced or deceived customers zero liability, so we don't claim it.
2. Cyber-fraud loss figures conflict (₹22,495 cr NCRP 2025 per ThePrint vs ₹19,813 cr I4C per Indian Express). Say "about ₹20,000 crore in 2025" or use the Lok Sabha UPI figure: **FY25: 12.64 lakh UPI fraud incidents, ₹981 crore** (FY26 to Nov: 10.64 lakh, ₹805 crore).
3. Bedrock on the Free plan: the doc says "cross-region features not supported", but other teams report Nova Lite working from ap-south-1. Test on our account (step 1 of the deploy doc).
4. No public finalist list yet. Re-check LinkedIn and techfest.org around 12–16 Dec and update §3.

---

*Prize: ₹1.5 lakh pool for the top 3 per Unstop/Internshala listings (not in the official problem statement). Research sources are listed in the session report; the key ones are the RBI notification (Id 13543), RBI press release prid 63011, the AWS Bedrock Region table, the AWS Free plan supported-services list, YourStory's AI for Bharat winners and AWS Builder Center's AIdeas winners.*
