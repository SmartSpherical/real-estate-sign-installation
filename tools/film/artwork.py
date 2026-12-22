"""Draws the flat artwork used on the sign in the hero film (needs Pillow).
   python3 artwork.py "FOR SALE" """
import sys, os
from PIL import Image, ImageDraw, ImageFont
here = os.path.dirname(os.path.abspath(__file__))
F = "/System/Library/Fonts/Supplemental/"
text = sys.argv[1] if len(sys.argv) > 1 else "FOR SALE"
def font(n, s, i=0): return ImageFont.truetype(F + n, s, index=i)
def spaced(d, xy, s, f, fill, gap):
    w = sum(d.textlength(c, font=f) for c in s) + gap * (len(s) - 1); x = xy[0] - w / 2
    for c in s: d.text((x, xy[1]), c, font=f, fill=fill, anchor="lm"); x += d.textlength(c, font=f) + gap
def panel(bg, fg):
    im = Image.new("RGB", (2048, 1366), bg); d = ImageDraw.Draw(im)
    d.rectangle([62, 62, 1986, 1304], outline=fg, width=10); d.rectangle([90, 90, 1958, 1276], outline=fg, width=3)
    spaced(d, (1024, 300), "EXCLUSIVE LISTING", font("Baskerville.ttc", 74), fg, 22)
    d.line([700, 385, 1348, 385], fill=fg, width=4)
    s = 400
    while d.textlength(text, font=font("Baskerville.ttc", s)) > 1640: s -= 6
    d.text((1024, 660), text, font=font("Baskerville.ttc", s), fill=fg, anchor="mm")
    d.line([600, 915, 1448, 915], fill=fg, width=4)
    spaced(d, (1024, 1060), "BY APPOINTMENT", font("Baskerville.ttc", 84), fg, 26)
    return im
def rider(t, bg, fg):
    im = Image.new("RGB", (1536, 384), bg); d = ImageDraw.Draw(im)
    d.rectangle([28, 28, 1508, 356], outline=fg, width=6)
    s = 250
    while sum(d.textlength(c, font=font("Baskerville.ttc", s)) for c in t) + 24 * len(t) > 1360: s -= 4
    spaced(d, (768, 196), t, font("Baskerville.ttc", s), fg, 24)
    return im
o = os.path.join(here, "art"); os.makedirs(o, exist_ok=True)
panel((13, 24, 46), (214, 176, 104)).save(o + "/panel.png"); panel((0, 0, 0), (255, 255, 255)).save(o + "/panel_mask.png")
rider("SOLD", (150, 22, 26), (250, 246, 238)).save(o + "/sold.png")
rider("OPEN HOUSE", (13, 24, 46), (240, 232, 214)).save(o + "/open.png")
im = Image.new("RGB", (1200, 800), (13, 24, 46)); d = ImageDraw.Draw(im)
spaced(d, (600, 190), "OPEN", font("Baskerville.ttc", 190), (240, 232, 214), 14); spaced(d, (600, 380), "HOUSE", font("Baskerville.ttc", 190), (240, 232, 214), 14)
d.polygon([(250, 560), (780, 560), (780, 490), (960, 615), (780, 740), (780, 670), (250, 670)], fill=(214, 176, 104)); im.save(o + "/arrow.png")
