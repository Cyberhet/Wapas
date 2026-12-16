// Zips dist/ext into dist/wapas-extension.zip (manifest at the archive root, as the Chrome Web Store expects).
import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ext = join(root, "dist", "ext");
const zip = join(root, "dist", "wapas-extension.zip");
execFileSync(process.execPath, [join(root, "scripts", "validate-manifest.mjs"), ext], { stdio: "inherit" });
if (existsSync(zip)) rmSync(zip);
execFileSync("python3", ["-I", "-c", `
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for d, _, files in sorted(os.walk(src)):
        for f in sorted(files):
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, src))
`, ext, zip], { stdio: "inherit" });
console.log(`wrote ${zip}`);
