"""Generate original fixtures and exercise the native PDF and CPU OCR paths."""

from io import BytesIO
import subprocess
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from reportlab.pdfgen import canvas
from backend.imports import parse


def check():
    font = ImageFont.truetype(
        subprocess.check_output(["fc-match", "-f", "%{file}", "Noto Sans CJK SC"]).decode(), 44
    )
    image = Image.new("RGB", (1100, 170), "white")
    draw = ImageDraw.Draw(image)
    draw.text((24, 24), "1. 什么是线程？", fill="black", font=font)
    draw.text((24, 92), "2. Linux TCP 连接", fill="black", font=font)

    def encode(im, fmt):
        out = BytesIO()
        im.save(out, format=fmt)
        return out.getvalue()

    text = BytesIO()
    c = canvas.Canvas(text)
    c.drawString(90, 730, "1. Explain threads")
    c.showPage()
    c.drawString(90, 730, "2. Describe TCP")
    c.save()
    fixtures = [
        ("native PDF", text.getvalue(), "application/pdf"),
        ("mixed PNG", encode(image, "PNG"), "image/png"),
        ("scanned PDF", encode(image, "PDF"), "application/pdf"),
        ("soft focus", encode(image.filter(ImageFilter.GaussianBlur(1)), "PNG"), "image/png"),
    ]
    for name, data, mime in fixtures:
        pages = list(parse(data, mime))
        print(name, [(p["method"], p["text"]) for p in pages])
        assert len(pages) == (2 if name == "native PDF" else 1)
        if name != "native PDF":
            assert "Linux" in pages[0]["text"] and "线程" in pages[0]["text"]

    original = list(parse(text.getvalue(), "application/pdf"))
    rerun = list(parse(text.getvalue(), "application/pdf", force_page=2, previous=original))
    assert rerun[0] == original[0] and rerun[1]["method"] == "ocr"
    assert "TCP" in rerun[1]["text"]
    print("selected page OCR:", rerun[1]["text"])


if __name__ == "__main__":
    check()
