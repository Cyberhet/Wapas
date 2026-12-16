"""Explicitly approved public frontend assets served by the API Gateway Lambda.

Only paths in ``PUBLIC_FILES`` can ever be returned. There is no directory
listing, no suffix guessing and no filesystem path derived from a request, so
traversal and backend-source disclosure are structurally impossible.
"""
from __future__ import annotations

import base64
import hashlib
import shutil
from pathlib import Path
from typing import Any

# request path -> (path relative to web/, MIME type)
PUBLIC_FILES: dict[str, tuple[str, str]] = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/emergency.html": ("emergency.html", "text/html; charset=utf-8"),
    "/network": ("network.html", "text/html; charset=utf-8"),
    "/network.html": ("network.html", "text/html; charset=utf-8"),
    "/network.js": ("network.js", "text/javascript; charset=utf-8"),
    "/network.css": ("network.css", "text/css; charset=utf-8"),
    "/net_link.js": ("net_link.js", "text/javascript; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/workspace.js": ("workspace.js", "text/javascript; charset=utf-8"),
    "/guide.js": ("guide.js", "text/javascript; charset=utf-8"),
    "/scam.js": ("scam.js", "text/javascript; charset=utf-8"),
    "/shelf.js": ("shelf.js", "text/javascript; charset=utf-8"),
    "/stage.js": ("stage.js", "text/javascript; charset=utf-8"),
    "/hero_fx.js": ("hero_fx.js", "text/javascript; charset=utf-8"),
    "/wapas-mark.svg": ("wapas-mark.svg", "image/svg+xml"),
    "/rest.css": ("rest.css", "text/css; charset=utf-8"),
    "/showcase.css": ("showcase.css", "text/css; charset=utf-8"),
    "/home.css": ("home.css", "text/css; charset=utf-8"),
    "/flow.css": ("flow.css", "text/css; charset=utf-8"),
    "/pages.css": ("pages.css", "text/css; charset=utf-8"),
    "/how.js": ("how.js", "text/javascript; charset=utf-8"),
    "/apps_band.js": ("apps_band.js", "text/javascript; charset=utf-8"),
    "/showcase.js": ("showcase.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/tests.html": ("tests.html", "text/html; charset=utf-8"),
    "/tests.js": ("tests.js", "text/javascript; charset=utf-8"),
    "/engine/index.js": ("engine/index.js", "text/javascript; charset=utf-8"),
    "/engine/bank_reply.js": ("engine/bank_reply.js", "text/javascript; charset=utf-8"),
    "/engine/types.js": ("engine/types.js", "text/javascript; charset=utf-8"),
    "/engine/workspace.js": ("engine/workspace.js", "text/javascript; charset=utf-8"),
    "/engine/guide.js": ("engine/guide.js", "text/javascript; charset=utf-8"),
    "/engine/scam_check.js": ("engine/scam_check.js", "text/javascript; charset=utf-8"),
    "/rules/packs.json": ("rules/packs.json", "application/json; charset=utf-8"),
    "/fixtures/cases.json": ("fixtures/cases.json", "application/json; charset=utf-8"),
}

BINARY_MIMES = ("image/", "font/", "application/octet-stream")
# OWASP secure-headers baseline, applied to every static response.
BASE_HEADERS = {
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    # Voice input needs the microphone on this origin; nothing else is ever used.
    "permissions-policy": "camera=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), "
                          "magnetometer=(), gyroscope=(), accelerometer=(), microphone=(self)",
}
SECURITY_HEADERS = {"cache-control": "public, max-age=300", **BASE_HEADERS}

# Scripts only from this origin, plus the pinned OCR library that reads a screenshot
# on the device (its worker, WebAssembly core and language data come from jsDelivr).
# Inline style attributes are allowed; inline script is not. No framing, no plugins.
CONTENT_SECURITY_POLICY = "; ".join([
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
    "worker-src 'self' blob: https://cdn.jsdelivr.net",
    "connect-src 'self' https://cdn.jsdelivr.net https://tessdata.projectnaptha.com",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
])


def stage(web_dir: Path, out_dir: Path) -> dict[str, str]:
    """Copy the allowlisted assets only. Returns a path -> sha256 manifest."""
    manifest: dict[str, str] = {}
    out_dir.mkdir(parents=True, exist_ok=True)
    for request_path, (relative, _mime) in PUBLIC_FILES.items():
        source = (web_dir / relative).resolve()
        if source.parent != web_dir.resolve() and web_dir.resolve() not in source.parents:
            raise SystemExit(f"asset outside web root: {relative}")
        if source.is_symlink() or not source.is_file():
            raise SystemExit(f"missing or non-regular public asset: {relative}")
        target = out_dir / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
        manifest[request_path] = hashlib.sha256(source.read_bytes()).hexdigest()
    (out_dir / "manifest.json").write_text(
        __import__("json").dumps(manifest, indent=2, sort_keys=True), encoding="utf-8")
    return manifest


def static_response(method: str, path: str, base_dir: Path) -> dict[str, Any] | None:
    """Return an API Gateway proxy response for public assets, else None."""
    if method not in ("GET", "HEAD"):
        return None
    entry = PUBLIC_FILES.get(path)
    if entry is None:
        return None
    relative, mime = entry
    source = base_dir / relative
    if not source.is_file() or source.is_symlink():
        return None
    raw = source.read_bytes()
    headers = {"content-type": mime, **SECURITY_HEADERS}
    if mime.startswith("text/html"):
        headers["content-security-policy"] = CONTENT_SECURITY_POLICY
    is_base64 = mime.startswith(BINARY_MIMES)
    body = base64.b64encode(raw).decode("ascii") if is_base64 else raw.decode("utf-8")
    return {
        "statusCode": 200,
        "headers": headers,
        "body": "" if method == "HEAD" else body,
        "isBase64Encoded": is_base64,
    }
