"""Preserve native PDF line order and mark numbered headings using typography."""

import re
from collections import Counter
from contextlib import closing

import pypdfium2.raw as pdfium

NUMBER = re.compile(r"^\s*(?:>{1,3}\s*)?(\d{1,4})\s*[、．.)）]\s*(\S.*)")
CHAPTER = re.compile(r"^\s*\d+(?:\.\d+){1,4}[、．.)）\s]+\S")


def read_lines(page):
    lines = []
    with closing(page.get_textpage()) as text:
        letters = []
        sizes = Counter()

        def finish():
            value = "".join(letters).rstrip()
            if value.strip():
                lines.append([value, sizes.most_common(1)[0][0] if sizes else 0])
            letters.clear()
            sizes.clear()

        for i in range(text.count_chars()):
            char = chr(pdfium.FPDFText_GetUnicode(text, i))
            if char in "\r\n":
                finish()
            elif char not in ("\u200b", "\ufeff", "\x00"):
                letters.append(" " if ord(char) < 32 else char)
                if not char.isspace():
                    sizes[round(pdfium.FPDFText_GetFontSize(text, i), 1)] += 1
        finish()
    return lines


def body_size(lines):
    sizes = Counter()
    for value, size in lines:
        if size > 0:
            sizes[size] += len(value.strip())
    return sizes.most_common(1)[0][0] if sizes else 0


def mark_headings(lines, body):
    body = body or body_size(lines)
    marked = []
    for value, size in lines:
        if size > body * 1.12 and CHAPTER.match(value):
            value = "## " + value.strip()
        elif size > body * 1.045 and NUMBER.match(value):
            value = "### " + value.strip().lstrip(">").strip()
        marked.append(value)
    return "\n".join(marked)
