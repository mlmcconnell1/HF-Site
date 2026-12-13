from html.parser import HTMLParser
from pathlib import Path

class ExternalAssets(HTMLParser):
    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'style' or 'style' in attrs or any(name.startswith('on') for name in attrs):
            raise ValueError('inline style or event handler')
        if tag == 'script' and not attrs.get('src'):
            mime = (attrs.get('type') or '').split(';', 1)[0].strip().lower()
            if not mime or mime in {'module', 'importmap', 'speculationrules'} or 'javascript' in mime or 'ecmascript' in mime:
                raise ValueError('inline executable script')

for path in Path('dist').rglob('*.html'):
    try:
        ExternalAssets().feed(path.read_text(encoding='utf-8'))
    except ValueError as exc:
        raise SystemExit(f'{path}: {exc} is incompatible with the preview CSP')
