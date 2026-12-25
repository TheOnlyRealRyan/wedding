"""Run before every push. Adds a content hash to the stylesheet, script and PDF links in each page,
so browsers never pair a new page with an old saved copy of those files."""
import hashlib, pathlib, re
docs = pathlib.Path(__file__).resolve().parent.parent / 'docs'
pages = {'index.html': ('style.css', 'site.js', 'micaela-and-ryan-wedding-guide.pdf'),
         'venueDesigner/index.html': ('planner.css', '../admin/session.js', 'planner.js'),
         'admin/index.html': ('admin.css', 'session.js', 'admin.js')}
for path, names in pages.items():
    page = docs / path; html = page.read_text()
    for name in names:
        tag = hashlib.sha256((page.parent / name).read_bytes()).hexdigest()[:10]
        html, n = re.subn(rf'(["\']){re.escape(name)}(\?v=\w+)?\1', rf'\g<1>{name}?v={tag}\g<1>', html)
        print(path, name, tag, n)
    page.write_text(html)
