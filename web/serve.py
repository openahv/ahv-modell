"""Serve the built website (``web/dist/``) on this computer, for viewing and checking.

Usage::

    uv run python web/build.py
    uv run python web/serve.py            # http://127.0.0.1:8137/

Only the standard library; reachable from this computer only (127.0.0.1). The server sends the
same strict content security policy that the pages carry, so the browser refuses every file that
would come from another server, and it compresses text files as a real web server does.
"""

from __future__ import annotations

import argparse
import gzip
import sys
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIST_DIR = Path(__file__).resolve().parent / "dist"
POLICY = (
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; "
    "img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; "
    "base-uri 'none'; form-action 'none'"
)
COMPRESSED = (".html", ".css", ".js", ".mjs", ".json", ".csv", ".svg", ".wasm")
TYPES = {
    **SimpleHTTPRequestHandler.extensions_map,
    ".mjs": "text/javascript",
    ".js": "text/javascript",
    ".wasm": "application/wasm",
    ".whl": "application/zip",
    ".json": "application/json",
    ".csv": "text/csv; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
}
"""File ending -> type the server names; the browser runs ``.wasm`` and ``.mjs`` only with these."""


class Handler(SimpleHTTPRequestHandler):
    """Static files with the right types for the Python runtime and the security policy."""

    extensions_map = TYPES

    def end_headers(self) -> None:
        """Add the security headers to every answer."""
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self) -> None:
        """Send a file, compressed if it is text and the browser accepts gzip."""
        path = Path(self.translate_path(self.path))
        if path.is_dir():
            if not self.path.partition("?")[0].partition("#")[0].endswith("/"):
                # Without the final «/» the links of the page would point one folder too high:
                # the standard handler redirects to the address with «/», as a web server does.
                super().do_GET()
                return
            path = path / "index.html"
        accepts = "gzip" in self.headers.get("Accept-Encoding", "")
        if not (accepts and path.is_file() and path.suffix in COMPRESSED):
            super().do_GET()
            return
        content = gzip.compress(path.read_bytes(), compresslevel=5)
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def send_error(self, code: int, message: str | None = None, explain: str | None = None) -> None:
        """For an address that does not exist, send the page of the site, as the web server does."""
        page = Path(self.directory) / "404.html"
        if code != HTTPStatus.NOT_FOUND or not page.is_file():
            super().send_error(code, message, explain)
            return
        content = page.read_bytes()
        self.send_response(code)
        self.send_header("Content-Type", TYPES[".html"])
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(content)

    def log_message(self, format: str, *args: object) -> None:
        """Log only errors, so the terminal stays readable."""
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(format, *args)


def main() -> int:
    """Serve ``web/dist/`` until interrupted."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--port", type=int, default=8137)
    parser.add_argument("--dist", type=Path, default=DIST_DIR)
    arguments = parser.parse_args()
    if not (arguments.dist / "index.html").is_file():
        print("Die Seite ist noch nicht gebaut: uv run python web/build.py", file=sys.stderr)
        return 1
    handler = partial(Handler, directory=str(arguments.dist))
    with ThreadingHTTPServer(("127.0.0.1", arguments.port), handler) as server:
        print(f"OpenAHV-Webseite: http://127.0.0.1:{arguments.port}/  (Strg+C beendet)")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
