"""Export FlexFlow assets from the approved 1200×630 brand board."""
from pathlib import Path
import struct
import sys
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[2]
web = root / "public"
mobile = Path(__file__).parent / "assets"
source = Image.open(sys.argv[1]).convert("RGB")
assert source.size == (1200, 630)
ink, violet, mint = "#2D2B7E", "#6A5CFF", "#2EC4B6"


def trace(box, layers):
    rgb = np.array(source.crop(box))
    h, s, v = cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV))
    shapes = []
    for color, mask in layers(h, s, v):
        mask = mask.astype("uint8")
        contours, _ = cv2.findContours(mask, cv2.RETR_TREE, cv2.CHAIN_APPROX_SIMPLE)
        path = []
        for contour in contours:
            if cv2.contourArea(contour) < 2:
                continue
            points = cv2.approxPolyDP(contour, .32, True).reshape(-1, 2)
            path.append("M" + "L".join(f"{x},{y}" for x, y in points) + "Z")
        shapes.append((color, "".join(path), mask))
    return rgb.shape[1], rgb.shape[0], shapes


def logo_layers(h, s, v):
    teal = (h >= 72) & (h <= 103) & (s > 55) & (v > 100)
    purple = (s > 82) & (h > 103) & (v > 75)
    dark = purple & (v < 190)
    return [(ink, dark), (violet, purple & ~dark), (mint, teal)]


def icon_layers(h, s, v):
    ribbon = np.zeros(h.shape, dtype="uint8")
    cv2.fillPoly(ribbon, [np.array([
        (1, 89), (5, 77), (12, 68), (23, 62), (39, 56), (58, 51),
        (76, 44), (90, 35), (100, 22), (100, 40), (96, 54), (88, 63),
        (75, 69), (60, 73), (47, 77), (36, 84), (29, 99), (3, 101), (0, 98),
    ], dtype="int32")], 1)
    return [("#FFFFFF", (s < 55) & (v > 210)),
            (violet, (ribbon > 0) & (h > 108) & (v > 113) & (s > 75)),
            (mint, (h >= 72) & (h <= 104) & (s > 65) & (v > 105))]


def svg(result, destination):
    width, height, shapes = result
    paths = "".join(f'<path fill="{color}" fill-rule="evenodd" d="{path}"/>' for color, path, _ in shapes)
    destination.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{paths}</svg>\n', encoding="utf-8")


def raster(result, width):
    w, h, shapes = result
    size = (width, round(h * width / w))
    output = Image.new("RGBA", size)
    for color, _, mask in shapes:
        alpha = Image.fromarray(mask * 255).resize(size, Image.Resampling.LANCZOS)
        layer = Image.new("RGBA", size, color)
        layer.putalpha(alpha)
        output = Image.alpha_composite(output, layer)
    return output


logo = trace((277, 56, 937, 257), logo_layers)
symbol = trace((277, 56, 479, 257), logo_layers)
icon = trace((245, 337, 347, 439), icon_layers)
svg(logo, web / "flexflow-horizontal.svg")
svg(symbol, web / "flexflow.svg")
svg(icon, web / "flexflow-app-mark.svg")
raster(logo, 2640).save(web / "flexflow-horizontal.png")
raster(symbol, 1024).save(web / "flexflow-logo.png")
raster(logo, 1320).save(mobile / "brand-horizontal.png")


def framed(size, fill, ratio):
    image = Image.new("RGBA", (size, size), fill)
    mark = raster(icon, round(size * ratio))
    image.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return image


for name, size, ratio in [("icon-192.png", 192, .72), ("icon-512.png", 512, .72),
                          ("icon-512-maskable.png", 512, .62), ("apple-touch-icon.png", 180, .72)]:
    framed(size, ink, ratio).convert("RGB").save(web / name)
framed(1024, ink, .72).convert("RGB").save(mobile / "icon.png")
framed(1024, "#00000000", .61).save(mobile / "android-icon-foreground.png")
framed(1024, "#00000000", .82).save(mobile / "splash-icon.png")
mono = framed(1024, "#00000000", .61)
white = Image.new("RGBA", mono.size, "white")
white.putalpha(mono.getchannel("A"))
white.save(mobile / "android-icon-monochrome.png")
framed(192, ink, .72).save(root / "app/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
