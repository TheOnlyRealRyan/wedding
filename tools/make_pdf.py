"""Rebuilds the guest guide PDF from docs/index.html. Needs Google Chrome and playwright."""
import functools, http.server, pathlib, threading
from playwright.sync_api import sync_playwright
docs = pathlib.Path(__file__).resolve().parent.parent / 'docs'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=docs))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg = b.new_page()
    pg.goto(f'http://127.0.0.1:{srv.server_port}/', wait_until='networkidle')
    pg.emulate_media(media='print'); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(500)
    pg.pdf(path=str(docs / 'micaela-and-ryan-wedding-guide.pdf'), prefer_css_page_size=True, print_background=True)
    b.close()
