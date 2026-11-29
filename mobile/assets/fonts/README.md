# Fonts

The same two families as the website (Cormorant Garamond for titles, reading and prayer text at
weight 500; Inter for controls), plus EB Garamond, a Greek-capable Garamond used only for Greek
text (Cormorant has no Greek glyphs).

All three are SIL Open Font License 1.1 with no Reserved Font Name; each licence is beside the
fonts (`OFL-*.txt`) and ships inside the app.

The `.ttf` files are static weights made by `tools/make-fonts.py` from the full variable fonts in
the official google/fonts repository (no subsetting; every glyph kept). The PostScript name of each
file equals its file name, which is the `fontFamily` the app uses on iOS and Android.

| Source (github.com/google/fonts, branch main) | sha256 |
| --- | --- |
| `ofl/cormorantgaramond/CormorantGaramond[wght].ttf` | `b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0` |
| `ofl/cormorantgaramond/CormorantGaramond-Italic[wght].ttf` | `0f48ea6abb2084537854f7174c470991a463b13036309e3b50a81511611c530d` |
| `ofl/inter/Inter[opsz,wght].ttf` | `29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031` |
| `ofl/ebgaramond/EBGaramond[wght].ttf` | `ef9512f92f6d579e5dc75af59a5a4b1b8b47d2eda89e00b954d44520e5369027` |

Downloaded 2026-11-28. Instances: Cormorant Garamond 500, 600, 500 italic; Inter 400, 500, 600
(optical size 14); EB Garamond 500.
