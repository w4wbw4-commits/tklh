"""Builds src/styles/replica.css from the owner's approved final model (tklh-final-reference.html).
Rules are copied as they are and only scoped under .tkr, so nothing outside the replica sections inherits them.
Usage: python3 scripts/replica/build_replica_css.py /path/to/tklh-final-reference.html /path/to/flow.css"""
import re, sys

KEEP = re.compile(r'^(:root|html|body|\*|h[1-4]|p|figure|ul|ol|button|a|:focus-visible)$|'
                  r'^\[data-(tk-rv|mag)|'
                  r'\.(pk|pkt|pkt-wrap|pkt-th|pkt-pg|pkt-pp|basis|hd|hpill|hp-th|hp-it|hp-we|rv-mask|wrap|btn|tg|logo|logo-s|sh|kick|ltr|sar|num|stamp|emb|illus|hero|rot|oval|hstats|why|clock|vs2|mess3|pains?|plan2|'
                  r'inv-seal|seal|prov|tiles?|soon|ways?|way-to|bnpl|slots|pay|pay-m|dots12|msg|ft|ft-ct)(?![\w-])')
DROP = re.compile(r'\.(ocard|pcard|ocpic|dd|vs |owords|p-rcpt|pc\b|nt\b|str\b|tangle|mess2|dv|inv li|track|map|plan |occs|sov)|html\.|:root\.intro|\.tk-intro|\.jx|view-transition')
KEYFRAMES = {'rw', 'grain', 'upIn', 'fdIn', 'maskIn', 'ovIn', 'irisIn', 'mvPush', 'mvPull', 'mvPanR', 'mvPanL', 'mvTilt', 'painJig', 'hpPop', 'hpChair', 'hdIn'}
URLS = {'a/tklh-logo-light.png': '/tklh-logo-light.png', 'a/tklh-chair-mark.png': '/tklh-chair-mark.png', 'a/tklh-chair-mark-s.png': '/tklh-chair-mark-s.png'}
TOK = '.tkr,.tkr .tk-store.prov'


def split_rules(s):
    out, i, n = [], 0, len(s)
    while i < n:
        j = s.find('{', i)
        if j < 0: break
        pre = re.sub(r'/\*.*?\*/', '', s[i:j], flags=re.S).strip()
        d, k = 1, j + 1
        while k < n and d:
            d += (s[k] == '{') - (s[k] == '}'); k += 1
        out.append((pre, s[j + 1:k - 1])); i = k
    return out


def parts(sel):
    out, d, cur = [], 0, ''
    for ch in sel:
        if ch == '(': d += 1
        if ch == ')': d -= 1
        if ch == ',' and d == 0: out.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out


def scope(p):
    """One selector of the model -> the same selector inside .tkr (None = not part of the replica)."""
    if ':root:not(' in p or DROP.search(p): return None
    dark = ltr = False
    m = re.match(r':root\[data-theme="dark"\](\[dir="ltr"\])?\s*', p)
    if m: dark, ltr, p = True, bool(m.group(1)), p[m.end():]
    if p.startswith('[dir="ltr"] '): ltr, p = True, p[12:]
    if p in ('html', 'body'): p = ''
    if p in (':root',): base = None
    elif p == '': base = ''
    elif not KEEP.search(p): return None
    else: base = p
    root = ('.dark ' if dark else '') + '.tkr' + ('[dir="ltr"]' if ltr else '')
    if base is None:
        return root if ltr else ','.join(('.dark ' if dark else '') + t for t in TOK.split(','))
    return (root + ' ' + base).strip()


def decls(body):
    out, d, q, cur = [], 0, '', ''
    for ch in body:
        if q: q = '' if ch == q else q
        elif ch in '"\'': q = ch
        elif ch == '(': d += 1
        elif ch == ')': d -= 1
        if ch == ';' and d == 0 and not q: out.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return [x for x in out if ':' in x]


def settle(rules):
    """Same selector written several times: keep each declaration only where it wins the cascade
    (last !important, else last), so a build step that merges equal selectors cannot change the result."""
    win = {}
    for i, (sel, ds) in enumerate(rules):
        for dcl in ds:
            prop = dcl.split(':', 1)[0].strip(); imp = dcl.rstrip().endswith('!important'); cur = win.get((sel, prop))
            if cur is None or imp or not cur[1]: win[(sel, prop)] = (i, imp)
    return [sel + '{' + ';'.join(d for d in ds if win[(sel, d.split(':', 1)[0].strip())][0] == i) + '}' for i, (sel, ds) in enumerate(rules)
            if any(win[(sel, d.split(':', 1)[0].strip())][0] == i for d in ds)]


def rule(pre, body):
    sels = [s for s in (scope(p) for p in parts(pre)) if s]
    if not sels: return None
    for a, b in URLS.items(): body = body.replace(a, b)
    return (','.join(sels), decls(' '.join(body.split())))


def _weave(out, top_src):
    """Replace the top-level (selector, declarations) pairs by their settled text, keeping their place among the at-rules."""
    win = {}
    for i, (sel, ds) in enumerate(top_src):
        for dcl in ds:
            prop = dcl.split(':', 1)[0].strip(); imp = dcl.rstrip().endswith('!important'); cur = win.get((sel, prop))
            if cur is None or imp or not cur[1]: win[(sel, prop)] = (i, imp)
    res, i = [], 0
    for r in out:
        if not isinstance(r, tuple): res.append(r); continue
        sel, ds = r; keep = [d for d in ds if win[(sel, d.split(':', 1)[0].strip())][0] == i]; i += 1
        if keep: res.append(sel + '{' + ';'.join(keep) + '}')
    return res


def main(path, flow=None):
    html = open(path, encoding='utf-8').read()
    blocks = re.findall(r'<style>(.*?)</style>', html, flags=re.S)
    # Same cascade order as the model's page: the first inline block, then flow.css, then the main inline block.
    css = blocks[0][blocks[0].find('/* v17.1'):] + '\n' + (open(flow, encoding='utf-8').read() if flow else '') + '\n' + blocks[1]
    out = ['/* GENERATED by scripts/replica/build_replica_css.py from the approved final model. Do not edit by hand:',
           '   put additions in replica-extra.css. Every rule is scoped under .tkr. */']
    for pre, body in split_rules(css):
        if pre.startswith('@font-face'): continue
        if pre.startswith('@keyframes'):
            if pre.split()[1] in KEYFRAMES: out.append(pre.replace('@keyframes ', '@keyframes tkr-') + '{' + ' '.join(body.split()) + '}')
            continue
        if pre.startswith('@'):
            if 'prefers-color-scheme' in pre: continue
            inner = settle([r for r in (rule(p, b) for p, b in split_rules(body)) if r])
            if inner: out.append(pre + '{\n  ' + '\n  '.join(inner) + '\n}')
            continue
        r = rule(pre, body)
        if r: out.append(r)
    out = _weave(out, [r for r in out if isinstance(r, tuple)])
    text = '\n'.join(out) + '\n'
    text = re.sub(r'animation(-name)?:\s*(%s)\b' % '|'.join(KEYFRAMES), lambda m: 'animation%s:tkr-%s' % (m.group(1) or '', m.group(2)), text)
    open('src/styles/replica.css', 'w', encoding='utf-8').write(text)
    print(len(text), 'bytes,', len(out), 'rules')


main(*sys.argv[1:3])
