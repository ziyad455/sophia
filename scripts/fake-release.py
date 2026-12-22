"""Serves a folder like GitHub Releases so the install scripts can be tested offline.

Usage: fake-release.py FOLDER PORT [TAG]. Without TAG there is no published release.
"""
import functools
import http.server
import sys


class Handler(http.server.SimpleHTTPRequestHandler):
    tag = sys.argv[3] if len(sys.argv) > 3 else None

    def do_GET(self):
        if self.path == "/latest":
            self.send_response(302)
            self.send_header("Location", "/tag/" + self.tag if self.tag else "/")
            self.end_headers()
        elif self.path == "/" or self.path.startswith("/tag/"):
            self.send_response(200)
            self.end_headers()
        else:
            super().do_GET()

    do_HEAD = do_GET

    def log_message(self, *args):
        pass


handler = functools.partial(Handler, directory=sys.argv[1])
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[2])), handler).serve_forever()
