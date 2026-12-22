"""Exports the artwork to docs/assets as WebP. Needs Google Chrome, playwright and pillow."""
import pathlib, subprocess, sys, io
from playwright.sync_api import sync_playwright
from PIL import Image
here = pathlib.Path(__file__).parent; out = here.parent / 'docs/assets'
sizes = {'back': (1120,1560), 'berry': (900,900), 'rose': (900,900), 'blush': (900,900)}
save = {'back': 1000, 'berry': 560, 'rose': 820, 'blush': 900}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for layer, (w, h) in sizes.items():
        svg = subprocess.run([sys.executable, here/'bouquet.py', layer], capture_output=True, text=True, check=True).stdout
        pg = b.new_page(viewport={'width': w, 'height': h}); pg.set_content('<body style="margin:0;background:transparent">'+svg)
        im = Image.open(io.BytesIO(pg.screenshot(omit_background=True))); pg.close()
        im = im.resize((save[layer], round(h*save[layer]/w)), Image.LANCZOS)
        im.save(out / f'flower-{layer}.webp', quality=80, method=6)
    b.close()
