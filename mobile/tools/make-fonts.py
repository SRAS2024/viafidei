"""Make the app's static font files from the official google/fonts variable fonts.

The apps need TTF files (iOS and Android cannot load the website's WOFF2 subsets), and
React Native picks a weight reliably only from a static file whose PostScript name is the
family name the app asks for. This script takes the FULL variable fonts (every glyph:
Latin, Latin Extended, Cyrillic, Vietnamese; EB Garamond and Inter also Greek) and pins
each weight the app uses. Nothing is subset or redrawn. All three families are SIL OFL 1.1
with no Reserved Font Name, so the names are kept; each licence ships beside the fonts.

Usage (needs fontTools; run it with an isolated interpreter):
  python3 -I tools/make-fonts.py <folder with the downloaded google/fonts files> assets/fonts/

Sources (google/fonts main, sha256 of the files used on 2026-11-28) are listed in
assets/fonts/README.md.
"""

import sys

from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

JOBS = [
    ("CormorantGaramond[wght].ttf", "Cormorant Garamond", "Medium", {"wght": 500}, False),
    ("CormorantGaramond[wght].ttf", "Cormorant Garamond", "SemiBold", {"wght": 600}, False),
    ("CormorantGaramond-Italic[wght].ttf", "Cormorant Garamond", "MediumItalic", {"wght": 500}, True),
    ("Inter[opsz,wght].ttf", "Inter", "Regular", {"wght": 400, "opsz": 14}, False),
    ("Inter[opsz,wght].ttf", "Inter", "Medium", {"wght": 500, "opsz": 14}, False),
    ("Inter[opsz,wght].ttf", "Inter", "SemiBold", {"wght": 600, "opsz": 14}, False),
    ("EBGaramond[wght].ttf", "EB Garamond", "Medium", {"wght": 500}, False),
]
WEIGHT = {"Regular": 400, "Medium": 500, "SemiBold": 600, "MediumItalic": 500}


def main(src: str, out: str) -> None:
    for file, family, style, location, italic in JOBS:
        font = instancer.instantiateVariableFont(TTFont(src + file), location)
        postscript = family.replace(" ", "") + "-" + style
        legacy_family = family if style == "Regular" else f"{family} {style.replace('Italic', '')}"
        typographic_style = style.replace("MediumItalic", "Medium Italic")
        names = font["name"]
        for nid in (1, 2, 3, 4, 6, 16, 17, 25):
            names.removeNames(nameID=nid)
        for nid, value in [
            (1, legacy_family),
            (2, "Italic" if italic else "Regular"),
            (3, f"{postscript};viafidei-static"),
            (4, f"{family} {typographic_style}"),
            (6, postscript),
            (16, family),
            (17, typographic_style),
        ]:
            names.setName(value, nid, 3, 1, 0x409)
            names.setName(value, nid, 1, 0, 0)
        font["OS/2"].usWeightClass = WEIGHT[style]
        font.save(out + postscript + ".ttf")
        print(postscript)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
