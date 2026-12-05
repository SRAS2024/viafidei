import hashlib, json, os, sys
# Regenerates src/lib/content-shared/calendar/tz-country.json from this Mac's tz database:
#   python3 -I scripts/calendars/tz-country.py /tmp/tz.json  (then minify into that file)
root = "/usr/share/zoneinfo"
version = open(os.path.join(root, "+VERSION")).read().strip()
zones = {}
for line in open(os.path.join(root, "zone.tab")):
    if line.startswith("#") or not line.strip(): continue
    cc, _coord, tz = line.split("\t")[:3]
    zones[tz.strip()] = cc
def digest(name):
    p = os.path.join(root, name)
    return hashlib.sha256(open(p, "rb").read()).hexdigest() if os.path.isfile(p) else None
by_hash = {}
for tz, cc in zones.items():
    h = digest(tz)
    if h: by_hash.setdefault(h, set()).add(cc)
links = {}
for dirpath, _d, files in os.walk(root):
    for f in files:
        name = os.path.relpath(os.path.join(dirpath, f), root)
        if name in zones or "/" not in name or name.startswith(("posix/", "right/", "Etc/")): continue
        h = digest(name)
        ccs = by_hash.get(h)
        if ccs and len(ccs) == 1: links[name] = next(iter(ccs))
# Older names that ICU/CLDR (Chromium, Node) still report as canonical, whose zone file is
# shared with other countries (so the hash match above cannot place them): tzdb renames.
RENAMES = {
    "Africa/Asmera": "Africa/Asmara",
    "Asia/Rangoon": "Asia/Yangon",
    "Pacific/Ponape": "Pacific/Pohnpei",
    "Pacific/Truk": "Pacific/Chuuk",
    "America/Coral_Harbour": "America/Atikokan",
    "Asia/Katmandu": "Asia/Kathmandu",
    "Asia/Calcutta": "Asia/Kolkata",
    "Asia/Saigon": "Asia/Ho_Chi_Minh",
    "Europe/Kiev": "Europe/Kyiv",
    "Atlantic/Faeroe": "Atlantic/Faroe",
    "America/Godthab": "America/Nuuk",
    "Asia/Ulan_Bator": "Asia/Ulaanbaatar",
    "Pacific/Enderbury": "Pacific/Kanton",
    "Asia/Dacca": "Asia/Dhaka",
    "Asia/Thimbu": "Asia/Thimphu",
    "Asia/Ujung_Pandang": "Asia/Makassar",
    "Asia/Macao": "Asia/Macau",
    "Asia/Chungking": "Asia/Chongqing",
    "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
    "America/Indianapolis": "America/Indiana/Indianapolis",
    "America/Louisville": "America/Kentucky/Louisville",
    "Pacific/Samoa": "Pacific/Pago_Pago",
}
for old, new in RENAMES.items():
    cc = zones.get(new) or links.get(new)
    if cc and old not in zones: links[old] = cc
out = {"tzdb": version, "source": "IANA tz database zone.tab (one country per zone); older names whose rules are identical to exactly one country's zone", "zones": dict(sorted({**links, **zones}.items()))}
json.dump(out, open(sys.argv[1], "w"), indent=0, sort_keys=False)
print(version, len(zones), len(links))
