"""Local preview: the same Lambda handler (allowlisted static files + JSON API), on loopback only.

Usage: python3 scripts/dev_server.py [port]   (run `npm run stage:public` first)
Cases live in this process's memory, exactly like the backend's local mode.
WAPAS_GZIP=1 mimics API Gateway MinimumCompressionSize=1024 (gzip when the browser accepts it),
to measure the proposed compression change before it is deployed.
"""
from __future__ import annotations

import base64
import gzip
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app import MAX_BODY, handle_event  # noqa: E402


class PreviewServer(ThreadingHTTPServer):
    # Module imports arrive in bursts when a browser opens or restores tabs.
    request_queue_size = 128

    def handle_error(self, request, client_address) -> None:
        # A browser that closes an idle keep-alive connection is not a server fault.
        if isinstance(sys.exc_info()[1], (ConnectionResetError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _dispatch(self) -> None:
        length = int(self.headers.get("content-length", "0") or 0)
        if length > MAX_BODY:
            self.send_error(413)
            return
        raw = self.rfile.read(length).decode() if length else ""
        parsed = urlparse(self.path)
        event = {
            "httpMethod": self.command, "path": parsed.path, "body": raw, "isBase64Encoded": False,
            "headers": dict(self.headers.items()),
            "queryStringParameters": {k: v[0] for k, v in parse_qs(parsed.query).items()} or None,
        }
        out = handle_event(event)
        body = base64.b64decode(out["body"]) if out.get("isBase64Encoded") else str(out["body"]).encode()
        gz = (os.environ.get("WAPAS_GZIP") == "1" and len(body) >= 1024
              and "gzip" in self.headers.get("accept-encoding", ""))
        if gz:
            body = gzip.compress(body)
        self.send_response(out["statusCode"])
        for k, v in (out.get("headers") or {}).items():
            self.send_header(k, "no-store" if k.lower() == "cache-control" else v)
        if gz:
            self.send_header("content-encoding", "gzip")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = _dispatch

    def log_message(self, fmt: str, *args) -> None:
        pass


def serve(port: int = 0, host: str = "127.0.0.1") -> ThreadingHTTPServer:
    return PreviewServer((host, port), Handler)


if __name__ == "__main__":
    # Loopback only by default. WAPAS_HOST=0.0.0.0 lets a phone on the same Wi-Fi reach it
    # (demo use; anyone on that network can then reach the dev server too).
    host = os.environ.get("WAPAS_HOST", "127.0.0.1")
    server = serve(int(sys.argv[1]) if len(sys.argv) > 1 else 8765, host)
    display_host = "localhost" if host == "127.0.0.1" else host
    print(f"Wapas local preview on http://{display_host}:{server.server_port}/", flush=True)
    server.serve_forever()
