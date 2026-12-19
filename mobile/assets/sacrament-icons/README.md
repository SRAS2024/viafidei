# The sacrament medallions (1.5)

Nine drawings by the owner (one 3 x 3 sheet, 1254 x 1254, on pure black, sent on 2026-12-18), each
in a round black medallion with a thin liturgical-gold ring (#B68D40). They are made by
`tools/make-sacrament-icons.swift`:

    swift -O tools/make-sacrament-icons.swift <owner-sheet-3x3.webp> assets/sacrament-icons \
        [--preview <file.png>]

The sheet itself is kept with the release notes (`viafidei-apps/assets/sacrament-icons-2026-12-18/`),
not in the repo, as the cathedral's picture is.

| File | Drawing | Shown for |
|---|---|---|
| `baptism` | the font | Baptism |
| `confirmation` | the dove over the chrism | Confirmation |
| `eucharist` | the chalice and the host | First Holy Communion |
| `confession` | the crucifix with the purple stole | First Confession |
| `anointing` | the oil stock and the olive branch | Anointing of the Sick |
| `matrimony` | the two rings under the cross | Matrimony |
| `deacon` | the Book of the Gospels with the deacon's stole | Holy Orders: Deacon, and a Holy Orders with no degree |
| `priest` | the cassock with the Roman collar | Holy Orders: Priest |
| `bishop` | the zucchetto, mozzetta, pectoral cross and crosier | Holy Orders: Bishop |

- `<name>.png`, `@2x`, `@3x`: 96 pt (96, 192, 288 px) for Saved › Sacraments.
- `<name>-small.png`, `@2x`, `@3x`: 24 pt (24, 48, 72 px), the streak line's 🔥, for the line under
  the member's name in Profile. Its ring is 1 pt; the large one's is 1.5 pt.

Each is a palette PNG (256 colours, dithered) with transparency outside the circle; the 54 files come
to about 400 KB. The priest's black cassock is lifted to a dark charcoal with a warm light along its
shoulders, so it reads on the black medallion; the other eight are as drawn. The tool's header says
how each drawing is cut out of the sheet.

`src/sacraments/icons.ts` requires them; `__tests__/sacraments-received.test.ts` ("the owner's
medallions") holds the files to these names and sizes, and the 54 of them under 450 KB.
Decorative: the tile or line that shows them speaks for them.
