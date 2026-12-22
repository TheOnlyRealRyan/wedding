"""Run before every push. Adds a content hash to the stylesheet, script and PDF links in docs/index.html,
so browsers never pair a new page with an old saved copy of those files."""
import hashlib, pathlib, re
docs = pathlib.Path(__file__).resolve().parent.parent / 'docs'
page = docs / 'index.html'; html = page.read_text()
for name in ('style.css', 'site.js', 'micaela-and-ryan-wedding-guide.pdf'):
    tag = hashlib.sha256((docs / name).read_bytes()).hexdigest()[:10]
    html, n = re.subn(rf'(["\']){re.escape(name)}(\?v=\w+)?\1', rf'\g<1>{name}?v={tag}\g<1>', html)
    print(name, tag, n)
page.write_text(html)
