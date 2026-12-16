# Wapas v2 release and verification

The current product is the Android app, Chrome extension, and web recovery workspace connected through Wapas Network. [Product overview](../../README.md) · [Current walkthrough](../demo-guide.md)

| Surface | Current release |
| --- | --- |
| **Web and Network** | The four-step homepage tour, signed-out message check, linked-device dashboard, and redesigned recovery screens are live on AWS in Mumbai. The deployment includes the Network navigation fix for the AWS stage prefix. [Web](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/) · [Network](https://p26f7xi088.execute-api.ap-south-1.amazonaws.com/dev/network) · [Deployment log](https://github.com/ThatKJ/Wapas/commit/fe1773c0e600f27741ae40ddb9504b1511a52a2d) |
| **Android** | The published Android 0.6.0 APK connects to the hosted API and supports Android 10 or newer. The refreshed Android UI is in source. The published APK is the earlier build. [APK and checksums](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16) · [Build instructions](../../apps/android/README.md) |
| **Chrome extension** | The published extension 0.2.0 ZIP connects to the hosted API and loads unpacked. The refreshed popup and warning UI are in source. The published ZIP is the earlier build. [ZIP and checksums](https://github.com/ThatKJ/Wapas/releases/tag/apps-2026-12-16) · [Build instructions](../../apps/extension/README.md) |

## Verification recorded on 16 December 2026

| Check | Result and scope |
| --- | --- |
| Live AWS checks | **73/73** API checks, **16/16** feature checks, **16/16** Network journey checks, and **26/26** cross-device API checks after the stage link fix. [Deployment log](https://github.com/ThatKJ/Wapas/commit/fe1773c0e600f27741ae40ddb9504b1511a52a2d) |
| Web | The live four-step tour was checked in English and Hindi. The check recorded two analysis calls and no page errors. Navigation was checked at desktop and mobile widths. [Deployment log](https://github.com/ThatKJ/Wapas/commit/fe1773c0e600f27741ae40ddb9504b1511a52a2d) |
| Android source build | Debug and release APKs built. The Home and Check screens were exercised on an emulator. [Source verification log](../../finals/DEVELOPMENT_LOG.md#16-december-2026-evening--finale-polish-across-web-network-extension-and-android) |
| Chrome source build | **26/26** unit tests, manifest and type checks, and **14/14** end-to-end checks against a local backend. [Source verification log](../../finals/DEVELOPMENT_LOG.md#16-december-2026-evening--finale-polish-across-web-network-extension-and-android) |

The homepage tour uses synthetic inputs. Its Android and Chrome previews invoke the rules API, while its report counter and dashboard cards simulate network activity. A separate API integration test verifies real pairing, reports, alert sync, case handoff, and evidence export. [Integration test](../../tests/integration/demo_flow.py)

The published app packages are sideloaded or loaded unpacked. Android call warnings depend on the permissions and role granted on the device. The documented Android verification used an emulator. Community reports are claims, and the checks can miss scams or flag genuine messages. Neither the demo nor these test counts measures real-world recovery outcomes. [Demo scope](../demo-guide.md) · [Backend contract](BACKEND.md)
