# 1 · Demo script

Three minutes live, two minutes of questions. Finish at **2:45**. One person speaks, one drives. The case is made up and the screen says so.

## The one idea

> **One disputed timestamp can change a victim's potential liability by ₹6,000. Wapas identifies the evidence that matters, explains both outcomes and prepares a complaint based on the facts the victim can establish.**

## Set up

- Laptop at 1280 × 720, zoom 100%, English, private window, notifications off.
- **Tab 1:** the landing page.
- **Tab 2:** the same site, already opened with **Compare two versions of a payment** and scrolled until both report times show.
- Press **Delete saved case** after every rehearsal, so no old case is waiting on the landing page.
- **The dates on screen move with the calendar.** On 17 December the case shows 14 and 15 December. Say "that evening" and "the next day", and read the times, never the dates.

## Script

| Time | Driver | Speaker |
|---|---|---|
| 0:00–0:18 | Tab 1, landing page. Point at **Call 1930**, do not click | "Money disappears from your account. You call 1930, then your bank. Wapas puts both first. But then the bank writes back, and its version of what happened is not the same as yours." |
| 0:18–0:36 | Click **Compare two versions of a payment** | "This is Riya, a made-up case. One evening ₹18,400 leaves her account by UPI. The next morning, at 11:05, another ₹6,000." |
| 0:36–1:00 | Scroll until both times show. Point at 21:20, then 14:00 | "Riya remembers telling her bank at 9:20 that evening. The bank's reply says 2 pm the next day. RBI's rules protect you from loss after you report. So the earlier time supports a claim for the ₹6,000. The later one does not." |
| 1:00–1:22 | Click **Use … 14:00**. Point at the first line of **What changed** | "Suppose she accepts the bank's time. Wapas shows what that changes before she signs anything: the ₹6,000 claim no longer applies, and two dates move." |
| 1:22–1:44 | Switch to tab 2. Click **Use … 21:20**, then **Open my complaint** | "Now suppose she checks her phone and finds the bank's own receipt. It says 9:20 pm. Same case, one different fact. She chooses. We never choose for her." |
| 1:44–2:08 | Scroll to the line **Debited after I reported to the bank** | "Now the complaint asks the bank to bear the ₹6,000, and names the RBI paragraph. It also lists an amount that still disagrees and tells her to settle it first. She sends this herself." |
| 2:08–2:32 | Click **Save case securely** and wait for **Saved**. Refresh the page, click **Resume my case**, then switch to **हिन्दी** | "Watch: I save, I refresh, and her case comes back. It went through API Gateway and Lambda into DynamoDB in Mumbai, and it expires after 30 days. Tested rules decide, so the same facts always give the same answer. And it all works in Hindi." |
| 2:32–2:45 | Stay still | "Wapas does not promise a refund. The bank decides. Wapas shows Riya which record matters, and helps her ask the bank to bear the ₹6,000 if that record supports her. *Wapas* means *back*." |

The refresh is the AWS proof: **Resume my case** reads the case back from the server. Make that claim only on the live URL. On the laptop copy say: "On the live site this comes back from DynamoDB in Mumbai." If the save fails, skip the refresh.

**If you are cut short.** One minute left: tab 2, choose 21:20, show the complaint line, close. Thirty seconds left: point at both times and say "Only the earlier time supports her claim for this ₹6,000. She needs that receipt, and the bank decides."

**Never say:** the bank must pay, guaranteed refund, recovered money, won back ₹6,000, AI decides, the only tool, real users, or any study result we do not have.

## Which build to show

| Situation | Show | Say |
|---|---|---|
| New release deployed and verified | Live URL | "This is live on AWS in Mumbai." |
| Not deployed | Live URL, which is the Round 1 build | The same script, with the changes below |

**On the Round 1 build** (read-only check on the live site, 13 December):
- The landing link is called **See a conflict change the plan**.
- There is no **What changed** box. At 1:00, do not click. Point at the line under each time: the earlier one says **Money taken after you reported is the bank's · ₹6,000**, the later one does not. That label is the app's wording; say "supports a claim" aloud.
- At 1:22, stay in tab 1, click **Use … 21:20**, then open **Write a complaint** from the menu.
- Stop scrolling at the ₹6,000 line. The end of that letter prints the internal name `amountPaise`, fixed in the new release.
- The language button in the header switches straight to Hindi.

To show the newer build as well, open the laptop copy and say "this is our newer build running on this laptop, not deployed".

## Practise

Run it five times with a stopwatch and write the times here. No timed run has been recorded yet.

| Run | How | Pass when | Time | What went wrong |
|---|---|---|---|---|
| 1 | Live site, reading from the script | Every click lands | | |
| 2 | Live site, script closed | Under 2:50 | | |
| 3 | Laptop copy, Wi-Fi turned off at 1:30 | Nobody stops talking | | |
| 4 | Ishan speaks, Het drives | Under 2:50 | | |
| 5 | Live site, then two minutes of questions from a friend | Under 2:45, and each answer under 20 seconds | | |

Write the real time even when a run fails. If run 5 is over 2:45, cut the sentence about the second amount first.
