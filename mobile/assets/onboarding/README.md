# The landing's cathedral (1.3)

Both files are made from the owner's own picture of a Gothic cathedral at night (the PNG he
sent on 2026-12-06, 850 x 1850) by `tools/make-cathedral-sketch.py`:

    uv run --with pillow --with numpy python3 -I tools/make-cathedral-sketch.py \
        <owner-cathedral.png> assets/onboarding

- `cathedral.jpg`: the picture itself, the whole frame (sky to cobbles), quality 88, no chroma
  subsampling. The entering colours the drawing into it, zooms toward its doors and swings them
  open (two leaves cut from this same picture).
- `cathedral-sketch.png`: the line drawing the landing shows at rest: the building and its
  stairs (the picture's rows 250–1489), black ink at 64 opacities (a palette PNG), 1.5 times
  that part's pixels. The app tints it with the theme's ink.

The numbers the app uses (the picture's size, the drawing's part, the doors' box) are in
`src/onboarding/cathedralArt.ts`; `__tests__/cathedral.test.ts` holds them to these two files
and to the script. Decorative: hidden from VoiceOver and TalkBack.
