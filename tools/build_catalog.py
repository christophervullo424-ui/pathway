"""
Builds js/data/catalog.js from Kent State's 2026-2027 course listings
(docs/research/kent-2026-27-courses-raw.json) for every course PATHWAY's
majors and suggestions mention, plus the prerequisites those courses need.

Run from the project folder:  python3 tools/build_catalog.py
This is a one-off helper for keeping the data in sync; the site never runs it.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = json.loads((ROOT / 'docs/research/kent-2026-27-courses-raw.json').read_text())
CODE = re.compile(r'\b([A-Z]{2,4}) (\d{5})\b')

def codes_in(path):
    return set(' '.join(m) for m in CODE.findall((ROOT / path).read_text()))

wanted = codes_in('js/data/majors.js') | codes_in('js/data/suggestions.js')
missing = sorted(c for c in wanted if c not in RAW)
if missing:
    sys.exit(f'Not in Kent listings: {missing}')

SMALL = {'a', 'an', 'and', 'as', 'at', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with', 'through'}
KEEP = {'I', 'II', 'III', 'IV', 'U.S.', 'US', 'AI', 'CPA', 'HR'}
TAGS = re.compile(r'\s*\((KCMP|KMCR|KHUM|KFA|KSS|KBS|KLAB|KADL|ELR|WIC|CIV|DIVD|DIVG|OT36[^)]*)\)')

def nice_title(raw):
    words = TAGS.sub('', raw).strip().split()
    out = []
    for i, w in enumerate(words):
        lw = w.lower()
        if w.strip(',:') in KEEP:
            out.append(w)
        elif i > 0 and lw in SMALL and not out[-1].endswith(':'):
            out.append(lw)
        else:
            out.append('-'.join(p[:1].upper() + p[1:].lower() for p in w.split('-')))
    return ' '.join(out)

MAJOR_WORDS = [
    (r'general business major', 'general-business'),
    (r'marketing major', 'marketing'),
    (r'accounting major', 'accounting'),
    (r'finance major', 'finance'),
    (r'business management major', 'management'),
    (r'economics major', 'economics'),
]

def parse_prereq(text, known):
    """Turns Kent's prerequisite sentence into PATHWAY's structure. Drops courses PATHWAY doesn't list."""
    result = {'courses': []}
    dropped = []
    t = text.replace('(or ', 'or ').replace(')', '')
    low = t.lower()
    if 'special approval' in low:
        result['approval'] = True
    m = re.search(r'(sophomore|junior|senior) standing', low)
    if m:
        result['standing'] = m.group(1)
    g = re.search(r'(\d\.\d{3}) (?:overall )?gpa|overall (\d\.\d{3}) gpa|minimum gpa (\d\.\d{3})', low)
    if g:
        result['minGpa'] = float(next(x for x in g.groups() if x))
    # "not open to students declared in the Accounting major" excludes that major.
    excluded_text = ' '.join(re.findall(r'not open to[^;]*', low))
    not_majors = [mid for pat, mid in MAJOR_WORDS if re.search(pat, excluded_text)]
    if not_majors:
        result['notMajors'] = not_majors
    allowed_text = re.sub(r'not open to[^;]*', '', low)
    majors = [mid for pat, mid in MAJOR_WORDS if re.search(pat, allowed_text)]
    if majors:
        result['majors'] = majors
        if re.search(r'major (or|and) minor|or minor', allowed_text):
            result['orMinor'] = True
    for clause in re.split(r';', t):
        grade = re.search(r'minimum ([ABCD][+-]?) grade', clause, re.I)
        g = grade.group(1) if grade else None
        # Commas and "and" join required courses; "or" joins alternatives.
        for part in re.split(r'\band\b|,', clause):
            prefix = None
            alts = []
            # A bare 5-digit number continues the previous subject ("ECON 22060 and 22061").
            for tok in re.finditer(r'\b([A-Z]{2,4}) (\d{5})\b|\b(\d{5})\b', part):
                if tok.group(1):
                    prefix, num = tok.group(1), tok.group(2)
                elif prefix:
                    num = tok.group(3)
                else:
                    continue
                alts.append(f'{prefix} {num}')
            if not alts and re.search(r'\b(\d{5})\b', part) and result['courses']:
                last = result['courses'][-1][-1]['code'].split()[0]
                alts = [f'{last} {n}' for n in re.findall(r'\b(\d{5})\b', part)]
            keep = [a for a in alts if a in known]
            dropped += [a for a in alts if a not in known]
            if keep:
                result['courses'].append([{'code': a, **({'minGrade': g} if g else {})} for a in dict.fromkeys(keep)])
    if not result['courses']:
        del result['courses']
    return result, dropped

def attrs_of(raw_title, attr_text):
    tags = set(re.findall(r'\((KCMP|KMCR|KHUM|KFA|KSS|KBS|KLAB|KADL|ELR|WIC|CIV)\)', raw_title))
    if 'Experiential Learning' in attr_text: tags.add('ELR')
    if 'Writing Intensive' in attr_text: tags.add('WIC')
    return tags

known = set(wanted)
report = {}
entries = []
for code in sorted(known, key=lambda c: (c.split()[0], c.split()[1])):
    raw = RAW[code]
    pre, dropped = parse_prereq(raw['pre'], known)
    if dropped:
        report[code] = sorted(set(dropped))
    tags = attrs_of(raw['title'], raw['attrs'])
    kcore = next((k for k in ['KCMP', 'KMCR', 'KHUM', 'KFA', 'KSS', 'KBS', 'KADL'] if k in tags), None)
    e = {'code': code, 'title': nice_title(raw['title']), 'credits': int(raw['credits'].split('-')[0])}
    if pre: e['prereq'] = pre
    if kcore: e['kcore'] = kcore
    if 'KLAB' in tags: e['lab'] = True
    if 'WIC' in tags: e['wic'] = True
    if 'ELR' in tags: e['elr'] = True
    if 'CIV' in tags: e['civic'] = True
    entries.append(e)

def js(v):
    return json.dumps(v, ensure_ascii=False)

lines = [
    '/*',
    '  Course catalog: every course PATHWAY uses, with titles, credits and',
    '  prerequisites from the Kent State University Catalog 2026–2027',
    '  (catalog.kent.edu/coursesaz). Generated by tools/build_catalog.py.',
    '  Prerequisites only list courses PATHWAY includes; see the generator report.',
    '*/',
    '',
    'export const COURSES = [',
]
for e in entries:
    e.setdefault('visible', True)
    lines.append('  ' + js(e) + ',')
lines += ['];', '']
(ROOT / 'js/data/catalog.js').write_text('\n'.join(lines))
print(len(entries), 'courses written')
print('Prerequisite courses left out (not in PATHWAY):')
for code, d in report.items():
    print(' ', code, '->', ', '.join(d))
