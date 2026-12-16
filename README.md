# W.A.P.A.S. Network

**Check a message on Android. Get a warning in Chrome. Build a case on the web.**

Wapas helps people in India deal with UPI and card fraud. Check a suspicious message or link before acting on it. If money has already gone missing, the web workspace helps you gather the records, work out what to do next, and prepare a complaint for your bank.

**[Try the interactive demo](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/#product-demo)** · [Open Network](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network) · [Get the apps](#get-the-apps) · [Run locally](#run-locally)

> [!IMPORTANT]
> **Money just gone missing?** Contact your bank using the number in its app or on your card. Report financial cyber fraud by calling **1930** or visiting the [National Cyber Crime Reporting Portal](https://cybercrime.gov.in/).

![Wapas v2 homepage with options to check a suspicious message, start recovery, or run the interactive demo](docs/images/v2/home.png)

## Follow one suspicious message

The [homepage demo](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/#product-demo) takes one fake KYC message through four screens. It runs in the browser, so you can try it without installing either app.

| Step | What you’ll see |
| --- | --- |
| **Android · Check the text** | Run the sample through the message checker. The result points out the threat to close the account, the lookalike link, and the request for an OTP. |
| **Network · Add reports** | Add reports from simulated accounts and watch the link move from **Unverified report** to **Suspicious** to **High risk**. The tour keeps these reports in the page. |
| **Chrome · Open the sample link** | See the warning page and why it would appear. Wapas checks the sample URL without opening the destination. |
| **Web recovery · Pick up the case** | See the dashboard preview, then select **Open the sample case** to work through synthetic evidence in the recovery workspace. |

The message and URL checks use the same rules API as the clients. The report counter and dashboard feed are simulations. The sample case runs in the actual recovery workspace. [How to run the demo and pair real clients](docs/demo-guide.md)

<details>
<summary>Watch the four-step tour</summary>

![Wapas v2 tour showing the Android check, simulated Network reports, Chrome warning, and web dashboard](docs/images/v2/tour.gif)

</details>

## What each part does

### Android

Share a suspicious text or paste it into the app. You can also look up a phone number, URL, or UPI ID. The app can check messages offline using its local rules and saved feed. With call-screening and notification permissions, Wapas can warn about an incoming number while the call still rings. Save a message as an incident if you want to open it on the paired website. [Android setup and permissions](apps/android/README.md)

### Chrome extension

Open the popup to check the current site. A paired extension syncs warnings from Network and can intercept top-level requests to entries in its high-risk feed. Other warnings use best-effort URL checks. The warning explains what triggered it. If you’ve lost money, you can save the page as an incident and continue on the web. [Extension setup and permissions](apps/extension/README.md)

### Network

Check a message on the website without creating an account. Create an account and pair devices when you want their alerts and incidents in one dashboard. A report adds a claim about a link or another identifier. An incident is the record you keep for your own case. Corroborating reports can raise a shared warning level. [Network API and data model](docs/network/BACKEND.md)

![Network dashboard showing a paired phone, browser extension, and synthetic Android incident](docs/images/v2/network-dashboard.png)

### Web recovery

Use **Start recovery** to find the official reporting options. Then add what you know, such as the payment amount, transaction reference, bank alert, and complaint acknowledgement. You can check a screenshot in the browser, correct extracted text, and leave details unknown while you find them.

The rules engine compares the facts with the applicable RBI rules and shows possible next steps, reporting deadlines, and what evidence is missing. If the bank replies, review it alongside your case and prepare a follow-up. You can download a complaint and calendar reminders, or export an Evidence Capsule from a linked incident. You submit the complaint through the official channels. The bank decides the outcome. [Recovery workflow and rule packs](wapas/README.md)

![Wapas v2 web recovery workspace with a labelled synthetic case](docs/images/v2/web-recovery.png)

## Get the apps

| Client | How to start |
| --- | --- |
| **Android 10+** | Install the **0.6.1** APK. Open the app to check a sample message. [Download Android APK](https://github.com/ThatKJ/Wapas/releases/download/apps-2026-12-16/WAPAS-android-0.6.1.apk) |
| **Chrome** | Unzip **0.2.0**. Go to `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`. [Download Chrome extension](https://github.com/ThatKJ/Wapas/releases/download/apps-2026-12-16/wapas-extension-0.2.0.zip) |
| **Web and Network** | Open the web workspace or check a message in Network. To connect an installed client, create a Network account and choose **Connect a device**. Use a fresh, single-use code for each client. [Web workspace](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/) · [Network dashboard](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network) |

The published clients connect to the live service. The latest visual changes in the Android and extension source can be tried by building from the repo. The published APK and ZIP use their earlier client builds. [Downloads and checksums](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16) · [Deployment status](docs/network/STATUS.md)

## How it fits together

```mermaid
flowchart LR
    Android[Android app] --> API[API Gateway · Mumbai]
    Chrome[Chromium extension] <--> API
    Web[Web recovery and Network] <--> API
    API --> Lambda[Python Lambda]
    Lambda --> Data[DynamoDB · cases, devices and reports]
    Lambda --> Evidence[Private S3 · evidence]
    Lambda --> Logs[CloudWatch · logs]
```

Android, the extension, and the website use the same API. The TypeScript recovery engine runs in the browser, and the Python engine runs on the server. Both use the same rule fixtures. Screenshot OCR stays in the browser. Saving or sharing a case, generating shared warnings, and pairing devices use the backend. Evidence Capsule hashes let you check whether an export matches the records stored by Wapas. [API contract](packages/contracts/NETWORK_API.md) · [Recovery engine](wapas/docs/ENGINE_CONTRACT.md) · [AWS SAM template](wapas/infra/template.yaml)

## Run locally

With **Python 3.11+**, run the web and Network apps from the repository root:

```sh
cd wapas
python3 scripts/stage_public.py
python3 scripts/dev_server.py 8765
```

Use [Home](http://127.0.0.1:8765/) for the interactive demo or recovery, and [Network](http://127.0.0.1:8765/network) for message checks and pairing. The preview uses in-memory storage, which clears when the server restarts. The compiled browser engine is included.

From the repository root, run the cross-device API test:

```sh
python3 tests/integration/demo_flow.py
```

It starts its own local server, exercises the phone report, browser feed, web incident, recovery case and evidence export, and reports **26/26 checks passed** on a successful run. [Development commands](wapas/README.md) · [Client setup and verification](docs/demo-guide.md)

## Project status

The web and Network v2 experience is deployed on AWS. The deployment record reports **73/73 live API checks**, **16/16 feature checks**, **16/16 Network journey checks**, and **26/26 cross-device API checks**. These are engineering results on synthetic data. [Deployment and test evidence](docs/network/STATUS.md)

Built by **Team Caffeine** for Campus to Cloud, sponsored by AWS at Techfest, IIT Bombay. [Kirtan](https://github.com/ThatKJ) · [Ishan](https://github.com/ishan-one8) · [Het](https://github.com/Cyberhet) · [Aryan](https://github.com/aryangetsreal)
