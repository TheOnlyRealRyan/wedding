"""Rebuilds the link preview picture (docs/assets/share-photo.jpg). Needs Google Chrome and playwright.
Messaging apps remember a preview by its file name, so use a new name if you change the picture."""
import pathlib
from playwright.sync_api import sync_playwright
docs = pathlib.Path(__file__).resolve().parent.parent / 'docs'
page = '''<style>
@font-face{font-family:Gloock;src:url(assets/fonts/gloock-latin-400-normal.woff2)}
@font-face{font-family:Hanken;src:url(assets/fonts/hanken-grotesk-latin-wght-normal.woff2)}
body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:#3a2118;color:#fff}
.p{position:absolute;right:0;top:0;width:580px;height:630px;background:url(assets/us-1100.webp) -62px -118px/682px auto}
img{position:absolute;width:250px;left:496px;bottom:-104px}
h1{position:absolute;left:68px;top:128px;margin:0;font:400 138px/.94 Gloock;letter-spacing:-.015em}
p{position:absolute;left:74px;top:426px;margin:0;font:400 35px/1.4 Hanken;color:#f7d9de}
</style><div class="p"></div><img src="assets/flower-blush.webp"><h1>Micaela<br>&amp; Ryan</h1><p>25 September 2027<br>Royalston Lakehouse</p>'''
tmp = docs / '_share.html'; tmp.write_text(page)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = b.new_page(viewport={'width': 1200, 'height': 630}); pg.goto(tmp.as_uri()); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(400)
        pg.screenshot(path=str(docs / 'assets/share-photo.jpg'), type='jpeg', quality=86); b.close()
finally: tmp.unlink()
