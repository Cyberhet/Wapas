# 10 · When something fails

Have three things open before going on stage: **tab 1** and **tab 2** as in the [script](01-demo-script.md), and **tab 3**, the laptop copy at the comparison. Keep the video on both laptops and one phone.

| Failure | Do | Say |
|---|---|---|
| Wi-Fi drops | Phone hotspot. Meanwhile stay in the open tabs; the comparison and letter run in the browser | "The rules run in the browser, so this keeps working." |
| Save fails | **Do not refresh.** Go straight to Hindi. The case stays in the tab | "It tells her the save failed and keeps her work." |
| Live URL is down | Tab 3 | "The live site is not reachable, so this is the same idea on our laptop." |
| Wrong button clicked | Landing page, **Compare two versions of a payment** again. It resets the case | Keep talking |
| Laptop dies | Second laptop, same three tabs | Continue from the comparison |
| Projector is unreadable | Zoom to 125%, stay on the two times | Read the times aloud |
| Nothing works | The video, **only if the organizers allow it** | "This is a recording of the demo on our laptop." |

## Laptop copy

Set it up once while online. After that it needs no internet, except for reading screenshots.

```sh
git clone https://github.com/ThatKJ/Wapas.git && cd Wapas && git checkout rc-2026-12-13-final
cd wapas && npm ci && npm run build:engine && npm run stage:public
python3 scripts/dev_server.py 8765
```

On Kirtan's Mac this copy is already set up in `~/Hackathons/wapas-demo`.

Open http://127.0.0.1:8765/. Test it with Wi-Fi off before the day.

## Video

`wapas-demo-backup.mp4` is attached to the [GitHub release](https://github.com/ThatKJ/Wapas/releases/tag/rc-2026-12-13-final). It is silent, so the speaker talks over it. It is labelled on screen as a recording of the laptop build with made-up data.

## AWS

Do not deploy or roll back on 17 December. If a release was deployed earlier and is broken, the rollback is section 8 of [`../AWS_DEPLOY_PLAN.md`](../AWS_DEPLOY_PLAN.md).
