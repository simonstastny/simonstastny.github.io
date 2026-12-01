#!/usr/bin/env python3
"""Local server for Okreska. It serves the whole site (the parent folder),
like the live site, so /analytics.js and /credit.js load, and tells browsers
not to use stale copies of edited files.

Usage:  python3 serve.py [port]     (default port 8768), then open
        http://localhost:8768/okreska/
"""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Browser may keep a copy but must revalidate it (cheap 304 if unchanged).
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8768
    handler = partial(NoCacheHandler, directory=str(Path(__file__).resolve().parent.parent))
    print(f"Serving on http://localhost:{port}/okreska/")
    ThreadingHTTPServer(("", port), handler).serve_forever()
