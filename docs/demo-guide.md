# Wapas v2 walkthrough

Use the [live homepage tour](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/#product-demo) to see the whole product in a browser. Use the installed clients when you want to exercise real pairing, alert sync, and incident handoff.

## Run the homepage tour

Select **See how it works** on the homepage, or use the four tabs in **Interactive demo**. You can let the tour play or move through it one step at a time.

| Tab | Action | Expected result |
| --- | --- | --- |
| **Android** | Select **Run the message check**. | The synthetic KYC message returns a risk level and the reasons behind it. [Screenshot](images/v2/tour-android.png) |
| **Network** | Select **Add a report** three times. | The example progresses from one unverified report to a high-risk status with three simulated accounts. [Screenshot](images/v2/tour-network.png) |
| **Chrome** | Select **Open the link**. | The preview shows a warning and its reasons. The demo checks the URL without visiting it. [Screenshot](images/v2/tour-chrome.png) |
| **Web recovery** | Select **Open the sample case**. | The actual recovery workspace opens with labelled synthetic data. [Dashboard preview](images/v2/tour-web.png) · [Recovery workspace](images/v2/web-recovery.png) |

The Android and Chrome tabs submit the predefined samples to the live rules API. The report counter and dashboard feed are simulated on the page. The sample recovery case is separate from a person's saved case. [Demo implementation](../wapas/web/showcase.js)

You can also open [Network](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network), select **Use a sample**, and run the message check without signing in. **Start recovery** opens the reporting checklist before you enter payment details. [Network result](images/v2/network-check.png) · [Reporting checklist](images/v2/start-recovery.png)

## Pair the installed apps

1. Download the **Android 0.6.0 APK** and **Chrome 0.2.0 ZIP** from the [client release](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16). Both published clients use the hosted API.
2. Install the APK on Android 10 or newer. For Chrome, unzip the bundle, open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. In [Network](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network), choose **Create network account**, then **Connect a device**. Make a separate code for the phone and extension. Codes are single-use and expire after ten minutes.
4. Enter the codes in the respective clients. Check that the dashboard lists both devices. In the phone app, check a sample message and choose **Save as incident**. Open the saved incident in the paired web dashboard. **Start recovery** opens a recovery case, and **Export Evidence Capsule** downloads the incident evidence and hashes.

The account is used for shared reports, alerts, and saved incidents. You can check a message without pairing. On Android, call warnings require call-screening and notification permissions. [Android guide](../apps/android/README.md) · [Extension guide](../apps/extension/README.md)

## Use a local backend

From the repository root:

```sh
cd wapas
python3 scripts/stage_public.py
python3 scripts/dev_server.py 8765
```

- **Website.** Open [the local homepage](http://127.0.0.1:8765/) or [the local Network dashboard](http://127.0.0.1:8765/network).
- **Android emulator.** Build with `./gradlew assembleDebug` from `apps/android/`. The debug app reaches the host at `http://10.0.2.2:8765`. A USB-connected phone can use `adb reverse tcp:8765 tcp:8765` and the debug app's Network API address set to `http://127.0.0.1:8765`.
- **Chrome.** Run `npm ci` and `npm run build` from `apps/extension/`. Load `dist/ext` unpacked. A development build defaults to `http://127.0.0.1:8765`.

Generate fresh codes on the local dashboard. The local server keeps data in memory. Restarting it resets cases, accounts, and reports.

### Verify the cross-device workflow

From the repository root:

```sh
python3 tests/integration/demo_flow.py
```

The test starts its own local server. It uses synthetic data to check device pairing, message analysis, reports, extension feed sync, web incident handoff, evidence hashes, and recovery. It cleans up its test accounts and case and reports **26/26** on success. The browser journey is available separately from `wapas/` with `python3 tests/network_journey.py` after installing Playwright and Chromium. [Backend and browser test setup](../wapas/README.md) · [Deployment evidence](network/STATUS.md)
