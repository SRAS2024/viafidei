#!/usr/bin/env python3
"""Check the Via Fidei store listing drafts and write listings.json.

Usage: python3 -I tools/check_listings.py [store-folder]

Reads listings/<lang>.md. Each field is the ```text block under "### <Field>" inside
"## App Store", "## Google Play" or "## Screenshot captions". Prints every field's length and
exits 1 when a store limit or a house rule is broken. Standard library only.
"""

import json
import os
import re
import sys
import unicodedata
from datetime import date

STORE = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), ".."))
LISTINGS = os.path.join(STORE, "listings")

# Site language -> store languages. Latin is on neither store: its readers get English.
# Filipino (tl) is not an App Store language: the App Store shows English there.
STORES = {
    "en": {"appStore": ["en-US"], "googlePlay": ["en-US"]},
    "es": {"appStore": ["es-MX", "es-ES"], "googlePlay": ["es-419", "es-ES", "es-US"]},
    "fr": {"appStore": ["fr-FR", "fr-CA"], "googlePlay": ["fr-FR", "fr-CA"]},
    "it": {"appStore": ["it"], "googlePlay": ["it-IT"]},
    "de": {"appStore": ["de-DE"], "googlePlay": ["de-DE"]},
    "pt": {"appStore": ["pt-BR", "pt-PT"], "googlePlay": ["pt-BR", "pt-PT"]},
    "pl": {"appStore": ["pl"], "googlePlay": ["pl-PL"]},
    "tl": {"appStore": [], "googlePlay": ["fil"]},
    "vi": {"appStore": ["vi"], "googlePlay": ["vi"]},
    "ko": {"appStore": ["ko"], "googlePlay": ["ko-KR"]},
    "zh": {"appStore": ["zh-Hans"], "googlePlay": ["zh-CN"]},
}
ORDER = list(STORES)

# The app's name in each language (since 1.2, the owner's "Via Fidei - The Way of Faith"): "Via
# Fidei - " and the website's own tagline in that language (brand.tagline), where it fits the
# stores' 30 characters. German takes the short "Weg des Glaubens" (32 with "Der"); Filipino's
# tagline is 41 characters, so it keeps the English name. Latin is on neither store. The app's
# Profile shows the same name (profilePage.appName in src/i18n/app/parts/v12e). If App Store
# Connect refuses one (another app uses it), use the English name for that language.
NAMES = {
    "en": "Via Fidei - The Way of Faith",
    "es": "Via Fidei - El Camino de la Fe",
    "fr": "Via Fidei - La Voie de la Foi",
    "it": "Via Fidei - La Via della Fede",
    "de": "Via Fidei - Weg des Glaubens",
    "pt": "Via Fidei - O Caminho da Fé",
    "pl": "Via Fidei - Droga Wiary",
    "tl": "Via Fidei - The Way of Faith",
    "vi": "Via Fidei - Đường Đức Tin",
    "ko": "Via Fidei - 믿음의 길",
    "zh": "Via Fidei - 信仰之路",
}

# The last two lines of both descriptions since 1.4: the app's own words for its two legal pages
# (Profile > Account management; Create account), each with its page on the website.
LEGAL = {
    "en": ("Terms & Conditions", "Privacy Policy"),
    "es": ("Términos y condiciones", "Política de privacidad"),
    "fr": ("Conditions générales", "Politique de confidentialité"),
    "it": ("Termini e condizioni", "Informativa sulla privacy"),
    "de": ("Allgemeine Geschäftsbedingungen", "Datenschutzerklärung"),
    "pt": ("Termos e Condições", "Política de Privacidade"),
    "pl": ("Regulamin", "Polityka prywatności"),
    "tl": ("Mga Tuntunin at Kundisyon", "Patakaran sa Privacy"),
    "vi": ("Điều khoản và Điều kiện", "Chính sách quyền riêng tư"),
    "ko": ("약관", "개인정보 처리방침"),
    "zh": ("条款和条件", "隐私政策"),
}
# App Store search matches the name, the subtitle, the keywords and the primary category; Apple's
# page does not name the description. These two words stood in the name until 1.2 ("Via Fidei:
# Catholic Prayers"); after that, most languages had them in none of the three until 1.4.
SEARCHED = {
    "en": ("catholic", "prayer"),
    "es": ("católica", "oraciones"),
    "fr": ("catholique", "prière"),
    "it": ("cattolic", "preghier"),
    "de": ("katholisch", "gebete"),
    "pt": ("católica", "orações"),
    "pl": ("katolick", "modlitw"),
    "vi": ("công giáo", "kinh nguyện"),
    "ko": ("가톨릭", "기도문"),
    "zh": ("天主教", "祈祷文"),
}
NBSP = "\u00a0"  # the no-break space
COLON = {"fr": NBSP + ": ", "zh": "："}


def legal_lines(lang):
    terms, privacy = LEGAL[lang]
    sep = COLON.get(lang, ": ")
    return f"{terms}{sep}https://etviafidei.com/terms\n{privacy}{sep}https://etviafidei.com/privacy"


# (section, field) -> (limit, unit). Unit "bytes" = UTF-8 bytes.
LIMITS = {
    ("App Store", "Name"): (30, "chars"),
    ("App Store", "Subtitle"): (30, "chars"),
    ("App Store", "Promotional text"): (170, "chars"),
    ("App Store", "Description"): (4000, "chars"),
    ("App Store", "Keywords"): (100, "bytes"),
    ("App Store", "What's New"): (4000, "chars"),
    ("Google Play", "Title"): (30, "chars"),
    ("Google Play", "Short description"): (80, "chars"),
    ("Google Play", "Full description"): (4000, "chars"),
    ("Google Play", "Release notes"): (500, "chars"),
}
CAPTION_MAX = 40
JSON_KEYS = {
    "Name": "name",
    "Subtitle": "subtitle",
    "Promotional text": "promotionalText",
    "Description": "description",
    "Keywords": "keywords",
    "What's New": "whatsNew",
    "Title": "title",
    "Short description": "shortDescription",
    "Full description": "fullDescription",
    "Release notes": "releaseNotes",
}

# The apps never mention giving (owner, 2026-11-28 and 2026-12-04). Latin-script terms are
# matched as whole words (prefixes where a stem is given with *); CJK terms as substrings.
GIVING = [
    r"donat\w*", r"donar\w*", r"donaci\w*", r"donativ\w*", r"don", r"dons", r"donner", r"donnez",
    r"give", r"giving", r"gift\w*", r"tith\w*", r"tithe", r"contribut\w*", r"offering\w*",
    r"spende\w*", r"geschenk\w*", r"darowizn\w*", r"datk\w*", r"wesprzyj", r"wsparci\w*",
    r"doa[çc]\w*", r"doar", r"offert\w*", r"offrande\w*", r"ofrenda\w*", r"limosna\w*",
    r"abuloy", r"donasyon", r"handog", r"quyên góp", r"ủng hộ", r"stripe", r"/give",
]
GIVING_CJK = ["후원", "기부", "헌금", "捐", "奉献", "献金", "赞助"]
# "Favorite" is retired as the save action (1.5, the owner's decision): the stores say Save and
# Saved as the apps do, and an account keeps "saved content". Each language's word until 1.4, as
# mobile/__tests__/save-words.test.tsx has it. Every text is checked against all of them, because a
# word can come in from another language (Filipino borrows English ones).
RETIRED = {
    "en": [r"favou?rit\w*"],
    "es": [r"favorit\w*"],
    "fr": [r"favori\w*"],
    "it": [r"preferit\w*"],
    "de": [r"favorit\w*"],
    "pt": [r"favorit\w*"],
    "pl": [r"ulubion\w*"],
    "tl": [r"paborito\w*"],
    "vi": [r"yêu thích"],
    "ko": [],
    "zh": [],
}
RETIRED_CJK = {"ko": ["즐겨찾기"], "zh": ["收藏"]}
RETIRED_ALL = sorted({p for words in RETIRED.values() for p in words})
RETIRED_ALL_CJK = sorted({c for words in RETIRED_CJK.values() for c in words})
# Price or ranking words are not allowed in names, subtitles, keywords or screenshots
# (App Store Review Guideline 2.3.7; Google Play metadata policy, screenshots).
PROMO = [
    r"free", r"gratis", r"gratuit\w*", r"kostenlos", r"darmow\w*", r"bezpłatn\w*", r"libre",
    r"miễn phí", r"#1", r"best", r"top", r"no ads", r"sin anuncios", r"download now",
]
PROMO_CJK = ["무료", "免费", "最佳"]
COMPETITORS = ["hallow", "laudate", "ibreviary", "magnificat", "youversion", "universalis", "매일미사"]
# Each store names only its own platform (App Store Review Guideline 2.3.10: no other mobile
# platform in the metadata; on Google Play, Android's screen reader is TalkBack).
OTHER_PLATFORM = {
    "App Store": [r"talkback", r"android", r"google play", r"play store"],
    "Google Play": [r"voiceover", r"app store", r"iphone", r"ipad", r"ios"],
}


def length(text, unit):
    return len(text.encode("utf-8")) if unit == "bytes" else len(text)


def dump(value, indent=0, prefix_len=0):
    """JSON as Prettier prints it (printWidth 100): objects expanded, an array on one line when
    it fits, else one item per line. Keeps listings.json clean under `prettier --check`."""
    pad = "  " * indent
    if isinstance(value, dict):
        if not value:
            return "{}"
        items = [
            f'{pad}  {json.dumps(k, ensure_ascii=False)}: '
            + dump(v, indent + 1, len(pad) + 4 + len(json.dumps(k, ensure_ascii=False)))
            for k, v in value.items()
        ]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    if isinstance(value, list):
        flat = "[" + ", ".join(json.dumps(v, ensure_ascii=False) for v in value) + "]"
        simple = all(not isinstance(v, (dict, list)) for v in value)
        if simple and prefix_len + len(flat) + 1 <= 100:
            return flat
        items = [f"{pad}  " + dump(v, indent + 1, len(pad) + 2) for v in value]
        return "[\n" + ",\n".join(items) + f"\n{pad}]"
    return json.dumps(value, ensure_ascii=False)


def utf16_units(text):
    return len(text.encode("utf-16-le")) // 2


def typography(lang, text):
    """What a typesetter would mark. No store text has a straight quote or apostrophe. French has a
    no-break space before : ; ! ? », after « and between a number's thousands, so that no line on a
    narrow screen starts with a colon or ends with an opening quotation mark."""
    found = []
    if re.search(r"[\"']", text):
        found.append("a straight quote or apostrophe")
    if re.search(NBSP + " | " + NBSP + "|" + NBSP * 2, text):
        found.append("two spaces together, one of them no-break")
    if lang == "fr":
        words = re.sub(r"https?://\S+", "", text)
        if re.search(rf"[^{NBSP}][:;!?»]|«[^{NBSP}]", words):
            found.append("French punctuation without its no-break space")
        if re.search(r"\d \d{3}(?!\d)", words):
            found.append("a plain space inside a number")
    return found


def parse(path):
    """{section: {field: text}} from one listing file."""
    out, section, field = {}, None, None
    lines = open(path, encoding="utf-8").read().split("\n")
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("## "):
            section, field = line[3:].strip(), None
            out.setdefault(section, {})
        elif line.startswith("### "):
            field = line[4:].strip()
        elif line.strip() == "```text" and section and field:
            j = i + 1
            block = []
            while j < len(lines) and lines[j].strip() != "```":
                block.append(lines[j])
                j += 1
            if j == len(lines):
                raise SystemExit(f"{path}: unclosed ```text block under {section} › {field}")
            out[section][field] = "\n".join(block)
            i = j
        i += 1
    return out


def words_in(text, patterns, cjk):
    found = []
    low = text.lower()
    for p in patterns:
        if re.search(r"(?<![\w])" + p + r"(?![\w])", low, flags=re.UNICODE):
            found.append(p)
    for c in cjk:
        if c in text:
            found.append(c)
    return found


def main():
    problems, warnings, report, data = [], [], [], {}
    files = sorted(f for f in os.listdir(LISTINGS) if f.endswith(".md"))
    langs = [f[:-3] for f in files]
    for lang in ORDER:
        if lang not in langs:
            problems.append(f"{lang}: listings/{lang}.md is missing")
    for lang in langs:
        if lang not in STORES:
            problems.append(f"{lang}: not a site language with a store mapping")
            continue
        doc = parse(os.path.join(LISTINGS, f"{lang}.md"))
        entry = {"stores": STORES[lang]}
        for (section, field), (limit, unit) in LIMITS.items():
            if section == "App Store" and not STORES[lang]["appStore"]:
                if doc.get(section, {}).get(field) is not None:
                    warnings.append(f"{lang}: has App Store text but the App Store has no such language")
                continue
            text = doc.get(section, {}).get(field)
            where = f"{lang} › {section} › {field}"
            if text is None:
                problems.append(f"{where}: missing")
                continue
            if text != unicodedata.normalize("NFC", text):
                problems.append(f"{where}: not NFC-normalized")
            if "\t" in text or "\r" in text or any(l != l.rstrip() for l in text.split("\n")):
                problems.append(f"{where}: tab, carriage return or trailing space")
            for flaw in typography(lang, text):
                problems.append(f"{where}: {flaw}")
            n = length(text, unit)
            u16 = utf16_units(text)
            report.append((lang, section, field, n, limit, unit, u16))
            if n > limit or (unit == "chars" and u16 > limit):
                problems.append(f"{where}: {n} {unit} (UTF-16 {u16}) > {limit}")
            # "Via Fidei" alone is taken on the App Store. Since 1.2 the owner's name for the app
            # is "Via Fidei - The Way of Faith", with the tagline in each language (NAMES).
            if field in ("Name", "Title") and text != NAMES.get(lang):
                problems.append(f"{where}: the name must be '{NAMES.get(lang)}'")
            if field in ("Description", "Full description") and not text.endswith(
                "\n\n" + legal_lines(lang)
            ):
                problems.append(f"{where}: must end with the two legal pages: {legal_lines(lang)!r}")
            hits = words_in(text, GIVING, GIVING_CJK)
            if hits:
                problems.append(f"{where}: mentions giving ({', '.join(hits)})")
            retired = words_in(text, RETIRED_ALL, RETIRED_ALL_CJK)
            if retired:
                problems.append(f"{where}: a retired word, Save replaced it ({', '.join(retired)})")
            if field in ("Name", "Subtitle", "Keywords", "Title"):
                promo = words_in(text, PROMO, PROMO_CJK)
                if promo:
                    problems.append(f"{where}: price or ranking words ({', '.join(promo)})")
            comp = [c for c in COMPETITORS if c in text.lower()]
            if comp:
                problems.append(f"{where}: names another app ({', '.join(comp)})")
            other = words_in(text, OTHER_PLATFORM[section], [])
            if other:
                problems.append(f"{where}: names another platform ({', '.join(other)})")
            if re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", text):
                problems.append(f"{where}: contains an email address")
            entry.setdefault("appStore" if section == "App Store" else "googlePlay", {})[
                JSON_KEYS[field]
            ] = text
        # Keywords: comma-separated, each longer than two characters, no repeats, no name words.
        kw = doc.get("App Store", {}).get("Keywords")
        if kw is not None and STORES[lang]["appStore"]:
            parts = kw.split(",")
            if any(p != p.strip() for p in parts):
                warnings.append(f"{lang}: keywords have spaces around commas (wasted bytes)")
            clean = [p.strip() for p in parts]
            for p in clean:
                if len(p) <= 2:
                    problems.append(f"{lang}: keyword '{p}' is two characters or fewer")
            if len(set(x.lower() for x in clean)) != len(clean):
                problems.append(f"{lang}: a keyword is repeated")
            for p in clean:
                if p.lower() in ("via", "fidei", "via fidei", "averentium"):
                    problems.append(f"{lang}: keyword '{p}' repeats the app or company name")
            sub = " ".join(
                (doc.get("App Store", {}).get(f) or "") for f in ("Name", "Subtitle")
            ).lower()
            # Also in another number ("parish", "parishes") or with a space (Korean).
            dup = [p for p in clean if p.lower().replace(" ", "") in sub.replace(" ", "")]
            if dup:
                warnings.append(f"{lang}: keywords already in the name or subtitle: {', '.join(dup)}")
            lost = [w for w in SEARCHED[lang] if w not in sub + " " + kw.lower()]
            if lost:
                problems.append(f"{lang}: not in the name, subtitle or keywords: {', '.join(lost)}")
        # One name per language on both stores.
        name = doc.get("App Store", {}).get("Name")
        title = doc.get("Google Play", {}).get("Title")
        if STORES[lang]["appStore"] and name is not None and title is not None and name != title:
            problems.append(f"{lang}: the App Store name and the Google Play title differ")
        caps = doc.get("Screenshot captions", {}).get("Captions")
        if caps is None:
            problems.append(f"{lang}: screenshot captions missing")
        else:
            items = [re.sub(r"^\d+\.\s*", "", c) for c in caps.split("\n") if c.strip()]
            if len(items) != 10:
                problems.append(f"{lang}: {len(items)} captions, expected 10")
            for c in items:
                if len(c) > CAPTION_MAX:
                    problems.append(f"{lang}: caption over {CAPTION_MAX} chars: {c}")
                for flaw in typography(lang, c):
                    problems.append(f"{lang}: caption with {flaw}: {c}")
                bad = words_in(c, PROMO + GIVING, PROMO_CJK + GIVING_CJK)
                if bad:
                    problems.append(f"{lang}: caption has price, ranking or giving words: {c}")
                if words_in(c, RETIRED_ALL, RETIRED_ALL_CJK):
                    problems.append(f"{lang}: caption has a retired word, Save replaced it: {c}")
            entry["captions"] = items
            # Google Play's own captions (by scene number) replace these there.
            play_caps = doc.get("Screenshot captions", {}).get("Google Play captions")
            play = {}
            for line in (play_caps or "").split("\n"):
                m = re.match(r"(\d+)\.\s*(.+)", line.strip())
                if m:
                    play[m.group(1)] = m.group(2)
            for n, c in play.items():
                if not 1 <= int(n) <= len(items):
                    problems.append(f"{lang}: Google Play caption {n} has no scene")
                if len(c) > CAPTION_MAX:
                    problems.append(f"{lang}: caption over {CAPTION_MAX} chars: {c}")
                if words_in(
                    c,
                    PROMO + GIVING + RETIRED_ALL + OTHER_PLATFORM["Google Play"],
                    PROMO_CJK + GIVING_CJK + RETIRED_ALL_CJK,
                ):
                    problems.append(f"{lang}: Google Play caption breaks a rule: {c}")
                for flaw in typography(lang, c):
                    problems.append(f"{lang}: Google Play caption with {flaw}: {c}")
            # Every caption is the App Store's; on Google Play its own replace them.
            for i, c in enumerate(items, 1):
                if STORES[lang]["appStore"] and words_in(c, OTHER_PLATFORM["App Store"], []):
                    problems.append(f"{lang}: App Store caption {i} names another platform: {c}")
                shown = play.get(str(i), c)
                if words_in(shown, OTHER_PLATFORM["Google Play"], []):
                    problems.append(f"{lang}: Google Play caption {i} names another platform: {shown}")
            if play:
                entry["googlePlayCaptions"] = play
        a = doc.get("App Store", {}).get("Description")
        b = doc.get("Google Play", {}).get("Full description")
        # The same text but for each platform's own screen reader.
        same = lambda t: re.sub(r"(VoiceOver|TalkBack)(를|을|과|와)?", "SR", t).replace(
            "Reduce Motion", "reduced motion"
        )
        if a is not None and b is not None and same(a) != same(b):
            warnings.append(f"{lang}: Play full description differs from the App Store description")
        data[lang] = entry

    width = max(len(f"{r[0]} › {r[1]} › {r[2]}") for r in report) if report else 40
    for lang, section, field, n, limit, unit, u16 in report:
        flag = "OVER" if n > limit else "ok"
        print(f"{(lang + ' › ' + section + ' › ' + field).ljust(width)}  {str(n).rjust(4)} / {limit} {unit}  {flag}")
    out = {
        "generated": date.today().isoformat(),
        "note": "Generated by tools/check_listings.py from listings/*.md. Edit the .md files, not this file.",
        "latin": "Latin (la) is on neither store: Latin readers see the English (en) listing.",
        "languages": {k: data[k] for k in ORDER if k in data},
    }
    with open(os.path.join(STORE, "listings.json"), "w", encoding="utf-8") as fh:
        fh.write(dump(out) + "\n")
    json.loads(open(os.path.join(STORE, "listings.json"), encoding="utf-8").read())
    for w in warnings:
        print("WARNING", w)
    for p in problems:
        print("PROBLEM", p)
    print(f"{len(data)} languages, {len(report)} fields, {len(problems)} problems, {len(warnings)} warnings")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
