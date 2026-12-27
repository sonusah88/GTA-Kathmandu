#!/usr/bin/env python3
"""No-cache local HTTP server with /_diag telemetry, /_radio_proxy CORS fallback, and PC browser launcher."""

from __future__ import annotations

import argparse
import http.server
import socket
import threading
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

WEB_DIR = Path(__file__).resolve().parent


class ReuseThreadingHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def do_GET(self) -> None:
        if self.path.startswith("/_radio_discover"):
            servers = [
                "https://de1.api.radio-browser.info",
                "https://nl1.api.radio-browser.info",
                "https://fi1.api.radio-browser.info",
            ]
            for base in servers:
                try:
                    req = urllib.request.Request(
                        f"{base}/json/stations/bycountrycodeexact/NP?hidebroken=true&order=clickcount&reverse=true&limit=120",
                        headers={"User-Agent": "GTAKathmandu/1.0"},
                    )
                    with urllib.request.urlopen(req, timeout=8) as resp:
                        data = resp.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(data)
                    return
                except Exception:
                    continue
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b"[]")
            return

        if self.path.startswith("/_radio_proxy?"):
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            target = (qs.get("url") or [""])[0]
            if not target.startswith(("http://", "https://")):
                self.send_error(400, "Invalid stream URL")
                return
            try:
                req = urllib.request.Request(target, headers={"User-Agent": "GTAKathmandu/1.0"})
                with urllib.request.urlopen(req, timeout=8) as resp:
                    ctype = resp.headers.get("Content-Type", "audio/mpeg")
                    self.send_response(resp.status or 200)
                    self.send_header("Content-Type", ctype)
                    self.end_headers()
                    while True:
                        chunk = resp.read(16384)
                        if not chunk:
                            break
                        try:
                            self.wfile.write(chunk)
                        except (BrokenPipeError, ConnectionResetError):
                            return
                        if "mpegurl" in ctype.lower() or "json" in ctype.lower():
                            continue
                return
            except (BrokenPipeError, ConnectionResetError):
                return
            except Exception as exc:
                try:
                    self.send_error(502, f"Proxy stream error: {exc}")
                except Exception:
                    pass
                return

        super().do_GET()

    def do_POST(self) -> None:
        if self.path.startswith("/_diag"):
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length).decode("utf-8", errors="replace")
            print(f"[BROWSER_DIAG] {body}", flush=True)
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true}')
            return
        self.send_error(404)


def pick_port(host: str, preferred_port: int, auto_port: bool) -> int:
    if not auto_port:
        return preferred_port
    for port in range(preferred_port, preferred_port + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex((host, port)) != 0:
                return port
    return preferred_port


def main() -> int:
    parser = argparse.ArgumentParser(description="GTA Kathmandu PC Web Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--open", action="store_true", help="Open game in default web browser")
    parser.add_argument("--auto-port", action="store_true", help="Pick next free port if preferred port is busy")
    args = parser.parse_args()

    port = pick_port(args.host, args.port, args.auto_port or args.open)
    server = ReuseThreadingHTTPServer((args.host, port), NoCacheHandler)
    url = f"http://{args.host}:{port}/"
    print(f"Serving web_twin (no-cache + /_diag + /_radio_proxy) on {url}", flush=True)

    if args.open:
        threading.Timer(0.6, lambda: webbrowser.open(url, new=2)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
