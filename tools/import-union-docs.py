"""Turn the LIUNA constitutions and the Local 1776 Operating Manual into text for their web pages (Ben, Dec 15 2026: "the same
thing ... that you did to each collective bargaining agreement"). Source of truth = the PDFs in site/files. Word for word: the only
change is that a word the printer split at the end of a line is joined again. The printed contents pages, page headers and
footers, and the constitutions' indexes are left out (the page has its own contents list and search).

Writes site/data/union-docs/<slug>.json
  { slug, articles: [{ id, n, title, intro: [para], sections: [{ id, n, title, head?, paras: [para] }] }] }
  para = { lv, t } plus k: h sub-heading | q quoted block | row { t, v } | term { t, v } | note | line blank to fill in | sig { cols, rows } | c centered

Run when a PDF changes:  python tools/import-union-docs.py      (needs PyMuPDF, already on Ben's PC)
It ends with the check: every word of the PDF is on the page, in the same order, or it says what is not.
"""
import json, os, re, sys
from collections import Counter
import pymupdf

sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES, OUT = os.path.join(ROOT, 'site', 'files'), os.path.join(ROOT, 'site', 'data', 'union-docs')
os.makedirs(OUT, exist_ok=True)
CONST = [('liuna-international-constitution', 'liuna-international-constitution-september-2021.pdf'),
         ('liuna-district-council-constitution', 'liuna-district-council-constitution-september-2021.pdf'),
         ('liuna-local-union-constitution', 'liuna-local-union-constitution-september-2021.pdf')]
MANUAL = ('operating-manual', 'liuna-local-1776-operating-manual-november-2026.pdf')
squeeze = lambda t: re.sub(r'\s+', ' ', t).strip()


def rows(page, top, bottom):
    """The printed lines of a page in reading order: (y, x, x2, bold, italic, text). Pieces on the same line are one line."""
    out = []
    for b in page.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(s['text'] for s in l['spans'])
            if not t.strip() or not top <= l['bbox'][1] <= bottom:
                continue
            fonts = [s['font'] for s in l['spans'] if s['text'].strip()]
            out.append([l['bbox'][1], l['bbox'][0], l['bbox'][2], all('Bold' in f for f in fonts), all('Italic' in f for f in fonts), t])
    out.sort(key=lambda r: (r[0], r[1]))
    lines = []
    for r in out:
        if lines and abs(lines[-1][0] - r[0]) < 2.5:
            p = lines[-1]
            if r[1] < p[1]:
                p, r = r, p
            lines[-1] = [p[0], p[1], max(p[2], r[2]), p[3] and r[3], p[4] and r[4], p[5] + (' ' if r[1] - p[2] > 1.5 else '') + r[5], (p[6] if len(p) > 6 else [(p[1], p[5])]) + [(r[1], r[5])]]
        else:
            lines.append(r)
    for l in lines:
        l[5] = squeeze(l[5])
        if len(l) < 7:
            l.append([(l[1], l[5])])
    lines.sort(key=lambda r: r[0])
    return lines


# ---------- words split at the end of a line ----------
vocab = Counter()
report = {}
KEEP = {'sergeant|at', 'two|thirds', 'twenty|one'}   # looked at by hand: these keep their hyphen ...
JOIN = {'enforce|ment'}                              # ... and this does not


def join(a, b, split=True):
    """a line and the one after it"""
    m = re.search(r"([A-Za-z’']+)-$", a)
    n = re.match(r"([A-Za-z’']+)", b)
    if not m or not n:
        return a + ('' if a.endswith(('-', '—', '/')) else ' ') + b
    w1, w2 = m.group(1).lower(), n.group(1).lower()
    if w1 + '|' + w2 in KEEP | JOIN:
        keep = w1 + '|' + w2 in KEEP
    elif not split or vocab[w1 + '-' + w2]:
        keep = True
    elif vocab[w1 + w2]:
        keep = False
    else:
        keep = bool(vocab[w1] and vocab[w2] and len(w1) > 3 and len(w2) > 3)
        report[w1 + '|' + w2] = 'kept the hyphen' if keep else 'joined'
    return a + b if keep else a[:-1] + b


# ---------- list depth: the order list styles appear in a section ----------
def kind(t, last):
    if re.match(r'\(\d+\)', t): return 'pn'
    if re.match(r'\((ii|iii|iv|vi|vii|viii|ix)\)', t) or (re.match(r'\(i\)', t) and last != 'h') or (re.match(r'\(v\)', t) and last != 'u') or (re.match(r'\(x\)', t) and last != 'w'): return 'pr'
    if re.match(r'\((?:[a-z]{1,2}|a-[ivx]+)\)', t): return 'pa'          # after (z) the International goes on with (a-i), (a-ii) ...
    if re.match(r'\([A-Z]\)', t): return 'pA'
    if re.match(r'\d+\.\s', t): return 'n'
    return None


def depth(paras):
    stack, last = [], ''
    for p in paras:
        if p.get('k') == 'h':
            stack, last = [], ''
            continue
        if p.get('k'):
            continue
        k = kind(p['t'], last)
        if not k:
            continue
        if k == 'pa':
            last = re.match(r'\(([a-z])', p['t']).group(1)
        stack = stack[:stack.index(k) + 1] if k in stack else stack + [k]
        p['lv'] = min(len(stack), 4)


# ---------- the three constitutions ----------
def roman(s):
    v = {'I': 1, 'V': 5, 'X': 10, 'L': 50}
    return sum(-v[c] if i + 1 < len(s) and v[s[i + 1]] > v[c] else v[c] for i, c in enumerate(s))


def constitution(slug, pdf):
    d = pymupdf.open(os.path.join(FILES, pdf))
    pages = []
    for i in range(1, len(d)):
        ls = rows(d[i], 28, 392)
        if ls and re.match(r'Art\. ?Sec\. ?Page', ls[0][5]):   # the index
            break
        pages.append(ls)
    for p in pages:
        for l in p:
            for w in re.findall(r"[A-Za-z’']+(?:-[A-Za-z’']+)*", re.sub(r"[A-Za-z’']+-$", '', l[5])):
                vocab[w.lower()] += 1
    return pages


def build_constitution(slug, pages):
    arts, art, sec, words, cur, title_next = [], None, None, [], None, False
    front, noted, held = [], None, None

    def add(p):
        (sec['paras'] if sec else art['intro']).append(p)

    for pg in pages:
        left = min((l[1] for l in pg if l[2] > 200), default=23)
        for y, x, x2, bold, ital, t, parts in pg:
            words += [(t,)]
            m = re.match(r'ARTICLE ([IVXL]+)$', t)
            if m or t == 'PREAMBLE':
                n = m.group(1) if m else None
                art = {'id': 'a%d' % roman(n) if n else 'preamble', 'n': n or '', 'title': '' if n else 'Preamble', 'intro': [], 'sections': []}
                arts.append(art); sec = cur = None; title_next = bool(n)
                continue
            if title_next:
                art['title'] = t; title_next = False
                continue
            ind = x - left
            # the first page of each constitution ends with a note about the whole document (the International's Policies; "he" means
            # "she" too). It is printed at the foot of the page, in the middle of a section: on the web it stands by itself at the top.
            if t.startswith('Governance of the Laborers') and not front:
                cur = {'lv': 0, 't': t}; front.append(cur); noted = pg
                continue
            if noted is pg:
                if 6 < ind < 14: cur = {'lv': 0, 't': t}; front.append(cur)
                else: cur['t'] = join(cur['t'], t)
                continue
            if noted: cur, noted = held, False
            held = cur
            m = re.match(r'Section (\d+)\. ?(.*)$', t)
            if m and 6 < ind < 14:
                sec_ = {'id': 's%d-%s' % (roman(art['n']), m.group(1)), 'n': m.group(1), 'title': '', 'paras': []}
                if int(m.group(1)) != len(art['sections']) + 1:
                    print('  !! section out of order', slug, art['n'], t[:50])
                if cur and cur.get('k') == 'h' and cur.get('center'):
                    (sec['paras'] if sec else art['intro']).pop(); sec_['head'] = cur['t']
                art['sections'].append(sec_); sec = sec_
                cur = {'lv': 0, 't': m.group(2)}; sec['paras'].append(cur)
                continue
            if bold and ind > 20:                                   # a centered heading inside an article
                cur = {'lv': 0, 'k': 'h', 't': t, 'center': 1}; add(cur)
            elif bold and 6 < ind < 14:                             # "B—VICE PRESIDENT"
                if cur and re.search(r'(^|: )[A-Z]—$', cur['t']): cur['t'] += t          # "DUTIES OF OFFICERS: A—" + "PRESIDENT"
                else: cur = {'lv': 0, 'k': 'h', 't': t}; add(cur)
            elif re.search(r'\.{6,}', t):
                a, b = re.split(r'\s*\.{6,}\s*', t, 1)
                cur = None; add({'lv': 0, 'k': 'row', 't': a, 'v': re.sub(r'\$ ', '$', b)})
            elif art['id'] == 'preamble':                           # one paragraph, set in on both sides
                if cur: cur['t'] = join(cur['t'], t)
                else: cur = {'lv': 0, 'k': 'q', 't': t}; add(cur)
            elif re.match(r'“(By assuming office|As a member)', t):  # the oaths
                cur = {'lv': 0, 'k': 'q', 't': t}; add(cur)
            elif cur and re.match('Committee on', cur['t']) and not re.match('Committee on ', t):   # a committee's name that runs on
                cur['t'] = join(cur['t'], t)
            elif 6 < ind < 14 and not (cur and cur.get('k') == 'q' and x2 < 238 and cur['t'][-1] not in '”"'):
                cur = {'lv': 0, 't': t}; add(cur)
            elif cur:
                cur['t'] = join(cur['t'], t)
            else:
                cur = {'lv': 0, 't': t}; add(cur)
    for a in arts:
        for s in a['sections']:
            # "Section 1. OBJECTS:" the words in capitals are the section's title; the rest of the line is its text
            m = re.match(r"([A-Z][A-Z ,;&’'\-]{3,}[A-Z])(: ?|$)(.*)$", s['paras'][0]['t'])
            if m:
                s['title'] = m.group(1)
                rest = m.group(3)
                h = re.match(r'([A-Z]—[A-Z\- ]+)$', rest)
                if rest and h: s['paras'][0] = {'lv': 0, 'k': 'h', 't': rest}
                elif rest: s['paras'][0]['t'] = rest
                else: s['paras'].pop(0)
            depth(s['paras'])
            if s['paras'][0]['t'].startswith('The seal of this International Union shall be'):
                s['paras'].insert(1, {'lv': 0, 'k': 'img', 't': '', 'src': '/img/liuna-seal-1.png', 'alt': 'The seal of the Laborers’ International Union of North America'})
        depth(a['intro'])
        for ps in [a['intro']] + [s['paras'] for s in a['sections']]:
            for p in ps: p.pop('center', None)
    return {'slug': slug, 'front': front, 'articles': arts}, ' '.join(w[0] for w in words)


# ---------- the operating manual ----------
def manual(slug, pdf):
    d = pymupdf.open(os.path.join(FILES, pdf))
    arts, art, sec, cur, raw, seam, form, forms = [], None, None, None, [], [], None, []

    def add(p):
        (sec['paras'] if sec else art['intro']).append(p); return p

    for i in range(1, len(d)):
        ls = rows(d[i], 45, 715)
        if any('Table of Contents' in l[5] for l in ls) or any(re.search(r'…{4,}', l[5]) for l in ls):
            continue
        prev, pend = None, None
        if form == 'table': form = None                              # the table is the last thing on its page
        for k, (y, x, x2, bold, ital, t, parts) in enumerate(ls):
            if re.match(r'November 14, 2026\s+[ivx\d]+ of', t) or (art and t in ('LIUNA Local 1776', 'LIUNA Local 1776 Operating Manual') and y < 80 and not bold and not (art['id'] == 'aG' and k == 0)):
                continue                                             # the running header and footer
            # the forms' signature blocks and the table in Appendix B: read by column, checked word by word instead of in order
            if art and art['id'] == 'aB' and t == 'Certification Record': form = 'table'
            if form == 'table': forms.append(t); prev = y; continue
            if len(parts) == 2 and bold and parts[1][0] > 300: form = {'lv': 0, 'k': 'sig', 't': '', 'cols': [squeeze(q[1]) for q in parts], 'rows': []}; add(form)
            if isinstance(form, dict):
                if not t.startswith('__') and not bold: form['rows'].append(squeeze(parts[0][1]))
                forms.append(re.sub('_', '', t)); prev = y
                if len(form['rows']) == 3: form = None
                continue
            raw.append(t)
            gap = y - prev if prev is not None else None
            prev = y
            mark = re.match(r'(\d{1,2}|[a-z]|[A-Z]|[ivx]{1,5})\.\s', t)
            # chapter / appendix / glossary headings and their titles
            m = re.match(r'(Chapter (\d+)|Appendix ([AB])|Glossary)( \(\dQ \d{4}\))?$', t)
            if m and bold:
                art = {'id': 'a' + (m.group(2) or m.group(3) or 'G'), 'n': m.group(2) or m.group(3) or '', 'label': m.group(1), 'title': '', 'mark': (m.group(4) or '').strip(), 'intro': [], 'sections': []}
                if t.startswith('Glossary'): art['title'] = 'Glossary'; art['label'] = ''
                arts.append(art); sec = cur = None; pend = None if art['title'] else 'title'
                continue
            if pend == 'title':
                art['title'] = t; pend = None
                continue
            if art is None:                                          # the cover page: Summary, Compliance, Applicability ...
                art = {'id': 'summary', 'n': '', 'label': '', 'title': t, 'mark': '', 'intro': [], 'sections': []}; arts.append(art)
                continue
            m = re.match(r'(\d+-\d+)\. (.*)$', t)
            if m and bold:
                sec = {'id': 's' + m.group(1), 'n': m.group(1), 'title': m.group(2), 'paras': []}; art['sections'].append(sec); cur = None
                continue
            if bold and sec and not sec['paras'] and gap and gap < 18:   # a section title that runs onto a second line
                sec['title'] += ' ' + t
                continue
            if bold or re.match(r'(STATEMENT OF UNDERSTANDING|AGREEMENT|LU TRAVEL CARD PROGRAM|LU STEWARD PROGRAM)\b', t):
                if cur and cur.get('k') == 'h' and gap and gap < 18 and (re.match(r'Section [I\d]+$', cur['t']) or cur['t'].isupper()):
                    cur['n'] = cur['t']; cur['t'] = t              # "Section I" over "Abbreviations": one heading with a label
                    continue
                cur = add({'lv': 0, 'k': 'h', 't': t}); cur['_x'] = x
                continue
            lv = max(0, min(4, round((x - 72) / 36) + 1)) if mark else 0
            fresh = gap is None or gap > 18 or bool(re.match(r'_{4,}', t))
            if gap is None and cur:                                  # the top of a page: a new paragraph, or the rest of the last one?
                fresh = bool(mark) or cur.get('k') == 'h' or bool(re.search(r'[.;:?!)]$|; and,$|and,$', cur['t'])) or abs(cur['_x'] - x) > 3
                seam.append((i + 1, 'new' if fresh else 'goes on', cur['t'][-45:], t[:45]))
            if fresh or not cur or cur.get('k') == 'h':
                cur = add({'lv': lv, 't': t}); cur['_x'] = x
                if not mark and x > 80: cur['in'] = max(1, min(4, round((x - 72) / 36)))
            else:
                cur['t'] = join(cur['t'], t, split=False)
    for a in arts:
        for ps in [a['intro']] + [s['paras'] for s in a['sections']]:
            i = 0
            while i < len(ps):
                p = ps[i]; p.pop('_x', None)
                if a['id'] == 'aG' and p.get('k') == 'h' and not p.get('n') and i + 1 < len(ps) and not ps[i + 1].get('k'):
                    p['k'] = 'term'; p['v'] = ps.pop(i + 1)['t']
                elif re.match(r'[_ .]+$', p['t']): p['k'] = 'fill'
                elif re.match(r'_{4,} (Electronic|Date)', p['t']): p['k'] = 'one'
                elif re.match(r'_{4,} ', p['t']): p['k'] = 'line'
                if a['id'] == 'aB' and p['lv'] == 2: p['lv'] = 1
                i += 1
        if a['id'] == 'aB':                                          # the form repeats its title under the appendix's own title: once is enough
            assert [p['t'] for p in a['intro'][:2]] == ['LIUNA Local 1776 Standards of Conduct Certification', 'Statement of Understanding']
            assert a['title'] == ' '.join(p['t'] for p in a['intro'][:2]); del a['intro'][:2]
            raw = ' '.join(raw).replace(a['title'] + ' ' + a['title'], a['title'])
            cols = ['Date', 'Type (Initial, Refresher, or Post-Election)', 'App Confirmation Emailed to Business Manager']
            a['intro'] += [{'lv': 0, 'k': 'table', 't': 'Certification Record', 'cols': cols}]
    words = lambda t: Counter(re.findall(r'\S+', t))
    shown = [p for a in arts for ps in [a['intro']] + [s['paras'] for s in a['sections']] for p in ps if p.get('k') in ('sig', 'table')]
    want = ' '.join(' '.join([p['t']] + p['cols'] + [x for x in p.get('rows', []) for _ in p['cols']]) for p in shown)
    assert words(want) == words(' '.join(forms)), (words(want) - words(' '.join(forms)), words(' '.join(forms)) - words(want))
    return {'slug': slug, 'articles': arts}, raw, seam


# ---------- the check: every word of the PDF, in order ----------
def said(doc, const):
    show = lambda p: [] if p.get('k') in ('sig', 'table') else [p.get('n', ''), p['t'], p.get('v', '')]
    out = []
    for a in doc['articles']:
        if const: out += ['ARTICLE ' + a['n'] if a['n'] else '', a['title']]
        else: out += [a.get('label', ''), a.get('mark', ''), a['title']]
        for p in a['intro']: out += show(p)
        for s in a['sections']:
            out += [s.get('head', ''), ('Section ' + s['n'] + '.') if const else s['n'] + '.', s['title'] + (':' if const and s['title'] else '')]
            for p in s['paras']: out += show(p)
    return ' '.join(out)


def check(name, doc, raw, const):
    f = lambda t: re.sub(r'[\s\-]|\.{4,}|[:](?= |$)', '', re.sub(r':(?=\s|$)', '', t))
    a, b = f(raw).lower(), f(said(doc, const)).lower()
    for p in doc.get('front', []):                                   # the note from the foot of page one, checked by itself
        x = f(p['t']).lower()
        if a.count(x) != 1: print('   note not found:', p['t'][:60]); return False
        a = a.replace(x, '')
    a = a.replace('glossary(4q2026)', '(4q2026)glossary')             # (the mark is kept beside the title)
    if a == b:
        print(f'   word for word: yes ({len(a):,} characters)')
        return True
    i = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    print(f'   NOT the same at {i}:\n     PDF : {a[max(0, i - 60):i + 60]}\n     page: {b[max(0, i - 60):i + 60]}')
    return False


if __name__ == '__main__':
    pages = {s: constitution(s, p) for s, p in CONST}
    docs = {}
    seal = pymupdf.open(os.path.join(FILES, CONST[0][1]))
    px = pymupdf.Pixmap(seal, seal[8].get_images()[0][0]); px = px if px.n < 4 else pymupdf.Pixmap(pymupdf.csRGB, px)
    px.save(os.path.join(ROOT, 'site', 'img', 'liuna-seal-1.png'))
    for s, p in CONST:
        docs[s] = build_constitution(s, pages[s])
    m = manual(*MANUAL)
    docs[MANUAL[0]] = m[:2]
    if '--look' in sys.argv:
        print('\n'.join(f'{k}: {v}' for k, v in sorted(report.items(), key=lambda x: x[1])))
        for s in m[2]: print(s)
    ok = True
    for s, (doc, raw) in docs.items():
        json.dump(doc, open(os.path.join(OUT, s + '.json'), 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)
        print(s, len(doc['articles']), 'articles', sum(len(a['sections']) for a in doc['articles']), 'sections')
        ok = check(s, doc, raw, s != MANUAL[0]) and ok
    sys.exit(0 if ok else 1)
