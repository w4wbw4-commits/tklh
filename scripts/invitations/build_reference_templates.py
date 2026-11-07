#!/usr/bin/env python3
"""
Builds the 15 reference invitation templates for «إنشاء دعوة».

Input : scripts/invitations/source/<slug>.html   (original pages, owner-licensed)
        src/assets/invitation-templates/**.asset.json  (CDN pointers of every media/font file)
Output: public/invite-templates/<slug>.html       (same page, media on TKLH CDN,
                                                    TKLH bridge instead of the original server scripts,
                                                    every text node tagged data-tk for the editor)
        src/lib/invitations/referenceManifest.ts   (generated catalogue data)

The page markup, styles and scripts are otherwise left byte-for-byte as they are.
Run:  python3 scripts/invitations/build_reference_templates.py
"""
import html.parser, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "scripts/invitations/source")
ASSETS = os.path.join(ROOT, "src/assets/invitation-templates")
OUT = os.path.join(ROOT, "public/invite-templates")
MANIFEST = os.path.join(ROOT, "src/lib/invitations/referenceManifest.ts")

# ── CDN map: original path -> CDN url ───────────────────────────────────────
CDN = {}
for dp, _, files in os.walk(ASSETS):
    for f in files:
        if not f.endswith(".asset.json"):
            continue
        full = os.path.join(dp, f)
        rel = os.path.relpath(full, ASSETS)[: -len(".asset.json")]
        host, path = rel.split("/", 1)
        CDN[(host, "/" + path)] = json.load(open(full))["url"]

def cdn(host_url, path):
    host = "agency" if (host_url and "invitations-agency" in host_url) or path.startswith("/template-") else "maison"
    return CDN.get((host, path))

URL_RE = re.compile(
    r"(https://invitations-agency\.netlify\.app|https://invite-only-maison\.netlify\.app)?"
    r"(/(?:tfonts|invitation-assets|template-\d+|fonts|templates)/[A-Za-z0-9_.\-/]+?\.(?:mp4|webm|jpe?g|png|webp|m4a|mp3|woff2|ttf|json|gif|svg|js))"
    r"(\?[A-Za-z0-9=._\-]*)?"
)

# ── text tagging (positions only; markup untouched) ────────────────────────
VOID = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}
SKIP = {"script","style","title","head","noscript","template","textarea"}
LETTER = re.compile(r"[^\W_]", re.U)

class Tagger(html.parser.HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.text = text
        self.line_starts = [0]
        for m in re.finditer("\n", text):
            self.line_starts.append(m.end())
        self.stack = []          # [tag, start_offset, raw_len]
        self.text_tags = []      # offsets of start tags owning direct text, in order
        self.seen = set()
        self.ph_tags = []        # offsets of inputs with placeholder
        self.in_body = False

    def off(self):
        l, c = self.getpos()
        return self.line_starts[l - 1] + c

    def handle_starttag(self, tag, attrs):
        o = self.off(); raw = self.get_starttag_text()
        if tag == "body":
            self.in_body = True
        d = dict(attrs)
        if tag in ("input", "textarea") and d.get("placeholder"):
            self.ph_tags.append((o, len(raw)))
        if tag not in VOID:
            self.stack.append([tag, o, len(raw)])

    def handle_startendtag(self, tag, attrs):
        o = self.off(); raw = self.get_starttag_text(); d = dict(attrs)
        if tag in ("input", "textarea") and d.get("placeholder"):
            self.ph_tags.append((o, len(raw)))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                del self.stack[i:]
                return

    def handle_data(self, data):
        if not self.in_body or not self.stack:
            return
        if any(t[0] in SKIP for t in self.stack):
            return
        if not data.strip() or not LETTER.search(data):
            return
        top = self.stack[-1]
        if top[1] not in self.seen:
            self.seen.add(top[1]); self.text_tags.append((top[1], top[2]))

def insert_attr(raw):
    """Return the insertion index inside a raw start tag (before '>' or '/>')."""
    return len(raw) - (2 if raw.endswith("/>") else 1)

def tag_text(s):
    t = Tagger(s); t.feed(s); t.close()
    inserts = []
    for n, (o, ln) in enumerate(t.text_tags):
        inserts.append((o + insert_attr(s[o:o + ln]), f' data-tk="{n}"'))
    for n, (o, ln) in enumerate(t.ph_tags):
        inserts.append((o + insert_attr(s[o:o + ln]), f' data-tk-ph="{n}"'))
    for pos, ins in sorted(inserts, reverse=True):
        s = s[:pos] + ins + s[pos:]
    return s, len(t.text_tags)

def end_of_object(s, start):
    """index just after the '}' closing the object literal opened at s[start]=='{'."""
    depth, i, q = 0, start, None
    while i < len(s):
        ch = s[i]
        if q:
            if ch == "\\": i += 2; continue
            if ch == q: q = None
        elif ch in "'\"`": q = ch
        elif ch == "/" and s[i + 1] == "/":
            i = s.index("\n", i); continue
        elif ch == "{": depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0: return i + 1
        i += 1
    raise ValueError("unbalanced EVENT object")

MADE = '<small class="made" dir="rtl" lang="ar">صُممت عبر <a href="https://tklh.sa" target="_blank" rel="noopener">تِكله</a></small>'

def build(slug):
    s = open(os.path.join(SRC, slug + ".html"), encoding="utf-8").read()
    missing = set()

    # 1. original server scripts -> TKLH bridge (decides RSVP visibility itself)
    s = re.sub(r'<style>\[data-block="rsvp"\][^<]*</style>', "", s, count=1)
    s = re.sub(r"<script>window\.INVITE_CONFIG=.*?</script>", "", s, count=1, flags=re.S)
    s = s.replace('<script src="/invite-rsvp.js"></script>', "", 1)
    s = s.replace('<script src="/invite-calendar.js"></script>', "", 1)
    s = s.replace("<head>", '<head><script src="/invite-templates/_runtime/tk-bridge.js"></script>'
                  '<script src="/invite-templates/_runtime/invite-calendar.js"></script>', 1)

    # 2. reference demo bar / credits -> TKLH credit
    s = re.sub(r"<style>\.demo-bar\{.*?</style>\s*<aside class=\"demo-bar\".*?</aside>", "", s, count=1, flags=re.S)
    s = re.sub(r'<small class="made">.*?</small>', MADE, s, count=1, flags=re.S)
    s = s.replace('href="https://invite-only-maison.netlify.app/"', 'href="https://tklh.sa"')

    # 3. media + fonts -> TKLH CDN
    def repl(m):
        host, path = m.group(1), m.group(2)
        if path.endswith("laser.js"):
            return "/invite-templates/_runtime/t27-laser.js"
        url = cdn(host, path)
        if not url:
            missing.add((host or "") + path); return m.group(0)
        return url
    s = URL_RE.sub(repl, s)

    # 3b. runtime-built media paths go through the bridge resolver
    dyn = {}
    if "'/invitation-assets/template-27/media/'+name" in s:
        s = s.replace("fetch('/invitation-assets/template-27/media/'+name+'.json')", "fetch(TKA('/invitation-assets/template-27/media/'+name+'.json'))")
        s = s.replace("fetch('/invitation-assets/template-27/media/'+name+'.mp4')", "fetch(TKA('/invitation-assets/template-27/media/'+name+'.mp4'))")
        for (h, p), u in CDN.items():
            if h == "maison" and p.startswith("/invitation-assets/template-27/media/"):
                dyn[p] = u
    if dyn:
        s = s.replace("<head>", "<head><script>window.__TKA=" + json.dumps(dyn, separators=(",", ":")) + "</script>", 1)

    # 4. editable text
    s, n_text = tag_text(s)

    # 5. overrides land before the template script reads the page
    body = s.index("<body")
    first = s.index("<script", body)
    s = s[:first] + "<script>window.TKB&&TKB.apply()</script>\n" + s[first:]
    ev = s.index("var EVENT=")
    end = end_of_object(s, s.index("{", ev))
    if s[end] == ";": end += 1
    s = s[:end] + "\nif(window.TKB)TKB.event(EVENT);" + s[end:]

    open(os.path.join(OUT, slug + ".html"), "w", encoding="utf-8").write(s)
    return n_text, missing

SLUGS = ["opaline","vows","the-show","carmin","soiree","the-mirror","bordeaux-lace","love-simulator",
         "behind-the-curtain","scarlet-soiree","ruby-hour","mis-xv","azure-birthday","starlight-vows","candlelight"]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    bad = False
    for slug in SLUGS:
        n, miss = build(slug)
        print(f"{slug:20s} texts={n:4d} missing={len(miss)}")
        for m in sorted(miss):
            print("    MISSING", m); bad = True
    sys.exit(1 if bad else 0)
