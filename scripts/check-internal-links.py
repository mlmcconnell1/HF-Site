#!/usr/bin/env python3
"""Check local links in a static output tree without making network requests."""

from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
import sys


class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if values.get("id"):
            self.ids.add(values["id"])
        if values.get("name"):
            self.ids.add(values["name"])
        for key in ("href", "src", "action"):
            value = values.get(key)
            if value:
                self.links.append(value)

    handle_startendtag = handle_starttag


def output_file(root: Path, path: str, base: Path | None = None) -> Path:
    decoded = unquote(path)
    anchor = root if decoded.startswith("/") or base is None else base
    candidate = (anchor / decoded.lstrip("/") if decoded.startswith("/") else anchor / decoded).resolve()
    if candidate != root and root not in candidate.parents:
        raise ValueError(f"path escapes output directory: {path}")
    if candidate.is_dir():
        candidate = candidate / "index.html"
    elif not candidate.suffix:
        candidate = candidate / "index.html"
    return candidate


def main():
    if sys.argv[1:] == ["--document-links"]:
        parser = LinkParser()
        parser.feed(sys.stdin.buffer.read().decode("utf-8"))
        parser.close()
        print(json.dumps(parser.links))
        return 0
    root = Path(sys.argv[1] if len(sys.argv) > 1 else "dist").resolve()
    if not root.is_dir():
        raise SystemExit(f"internal link check: output directory does not exist: {root}")
    documents = {}
    for page in root.rglob("*.html"):
        parser = LinkParser()
        parser.feed(page.read_text(encoding="utf-8"))
        documents[page.resolve()] = parser

    errors = []
    for page, parser in documents.items():
        for raw in parser.links:
            parts = urlsplit(raw)
            if parts.scheme or parts.netloc or raw.startswith("//"):
                continue
            try:
                target = page if not parts.path else output_file(root, parts.path, page.parent)
            except ValueError as error:
                errors.append(f"{page.relative_to(root)}: {error}")
                continue
            if not target.is_file():
                errors.append(f"{page.relative_to(root)}: missing local target {raw}")
                continue
            fragment = unquote(parts.fragment)
            if fragment and target.suffix.lower() == ".html":
                target_parser = documents.get(target.resolve())
                if target_parser and fragment not in target_parser.ids:
                    errors.append(f"{page.relative_to(root)}: missing fragment {raw}")

    if errors:
        print("Internal link check failed:", file=sys.stderr)
        print("\n".join(f"- {error}" for error in errors), file=sys.stderr)
        return 1
    print(f"Internal link check passed: {len(documents)} HTML page(s), offline mode.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
