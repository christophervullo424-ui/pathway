"""
Draws PATHWAY's use-case diagram as an SVG with a hand-placed layout, so lines
don't cross. Run: python3 docs/diagrams/draw_use_cases.py
Then convert to PNG with headless Chrome (see render step in the README note).
"""
import math, html, pathlib

W, H = 2400, 2370
OUT = pathlib.Path(__file__).with_name('PATHWAY_Use_Cases.svg')

# ---- palette ----
INK, MUTED, LINE = '#15122B', '#4E4870', '#3A3560'
FILL, STROKE = '#EEF0FB', '#200DAF'
SUP_FILL, SUP_STROKE = '#FFFFFF', '#6B63B5'      # supporting (included / extending) use cases
PKG_STROKE, PKG_FILL = '#B9B5D6', '#FBFAFF'

parts = []
def add(s): parts.append(s)
def esc(s): return html.escape(s, quote=True)

# ---------- shapes ----------
nodes = {}
def text_width(lines, size=15): return max(len(l) for l in lines) * size * 0.56

def usecase(key, x, y, label, primary=True):
    lines = label.split('\n')
    w = max(150, text_width(lines) + 44)
    h = 30 + 19 * len(lines)
    nodes[key] = dict(x=x, y=y, rx=w / 2, ry=h / 2)
    fill, stroke, sw = (FILL, STROKE, 1.6) if primary else (SUP_FILL, SUP_STROKE, 1.3)
    dash = '' if primary else ' stroke-dasharray="0"'
    add(f'<ellipse cx="{x}" cy="{y}" rx="{w/2}" ry="{h/2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{dash}/>')
    y0 = y - (len(lines) - 1) * 9.5
    for i, l in enumerate(lines):
        weight = '600' if (primary and i == 0) else '400'
        add(f'<text x="{x}" y="{y0 + i*19 + 5}" text-anchor="middle" font-size="15" font-weight="{weight}" fill="{INK}">{esc(l)}</text>')

def actor(key, x, y, label, stereo=None, label_above=False):
    nodes[key] = dict(x=x, y=y, rx=26, ry=48, actor=True)
    c = LINE
    add(f'<circle cx="{x}" cy="{y-34}" r="12" fill="#fff" stroke="{c}" stroke-width="2"/>')
    add(f'<line x1="{x}" y1="{y-22}" x2="{x}" y2="{y+10}" stroke="{c}" stroke-width="2"/>')
    add(f'<line x1="{x-20}" y1="{y-10}" x2="{x+20}" y2="{y-10}" stroke="{c}" stroke-width="2"/>')
    add(f'<line x1="{x}" y1="{y+10}" x2="{x-16}" y2="{y+34}" stroke="{c}" stroke-width="2"/>')
    add(f'<line x1="{x}" y1="{y+10}" x2="{x+16}" y2="{y+34}" stroke="{c}" stroke-width="2"/>')
    ly = y + 56
    if label_above:
        ly = y - 58 - 19 * (len(label.split('\n')) - 1)
    if stereo:
        add(f'<text x="{x}" y="{y-58}" text-anchor="middle" font-size="13" font-style="italic" fill="{MUTED}">«{esc(stereo)}»</text>')
    for i, l in enumerate(label.split('\n')):
        add(f'<text x="{x}" y="{ly + i*19}" text-anchor="middle" font-size="16" font-weight="700" fill="{INK}">{esc(l)}</text>')

def boundary(x, y, w, h, title):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="#fff" stroke="{INK}" stroke-width="2"/>')
    add(f'<text x="{x + w/2}" y="{y + 32}" text-anchor="middle" font-size="21" font-weight="700" fill="{INK}">{esc(title)}</text>')

def package(x, y, w, h, title):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{PKG_FILL}" stroke="{PKG_STROKE}" stroke-width="1.5"/>')
    add(f'<text x="{x + w - 18}" y="{y + 26}" text-anchor="end" font-size="15" font-weight="700" letter-spacing="0.08em" fill="{MUTED}">{esc(title.upper())}</text>')

def note(x, y, w, lines):
    h = 20 + 19 * len(lines)
    add(f'<path d="M{x},{y} h{w-14} l14,14 v{h-14} h-{w} z" fill="#FDF0D5" stroke="#E9A628" stroke-width="1.3"/>')
    for i, l in enumerate(lines):
        add(f'<text x="{x+12}" y="{y + 24 + i*19}" font-size="13.5" fill="{INK}">{esc(l)}</text>')
    return h

# ---------- edges ----------
def edge_point(n, tx, ty):
    """Where a line from node n toward (tx, ty) leaves n's outline."""
    dx, dy = tx - n['x'], ty - n['y']
    if dx == 0 and dy == 0: return n['x'], n['y']
    if n.get('actor'):
        k = min(n['rx'] / abs(dx) if dx else 1e9, n['ry'] / abs(dy) if dy else 1e9)
        return n['x'] + dx * k, n['y'] + dy * k
    a, b = n['rx'], n['ry']
    t = 1 / math.sqrt((dx * dx) / (a * a) + (dy * dy) / (b * b))
    return n['x'] + dx * t, n['y'] + dy * t

def link(a, b, kind='assoc', label=None, bend=0, label_at=0.5, label_dy=-6):
    na, nb = nodes[a], nodes[b]
    # control point for an optional gentle curve
    mx, my = (na['x'] + nb['x']) / 2, (na['y'] + nb['y']) / 2
    dx, dy = nb['x'] - na['x'], nb['y'] - na['y']
    L = math.hypot(dx, dy) or 1
    cx, cy = mx - dy / L * bend, my + dx / L * bend
    x1, y1 = edge_point(na, cx, cy)
    x2, y2 = edge_point(nb, cx, cy)
    dash = ' stroke-dasharray="8 6"' if kind in ('include', 'extend') else ''
    marker = {'assoc': 'arrow', 'include': 'open', 'extend': 'open', 'general': 'hollow'}[kind]
    width = 1.6 if kind == 'assoc' else 1.4
    color = LINE if kind != 'general' else INK
    add(f'<path d="M{x1:.1f},{y1:.1f} Q{cx:.1f},{cy:.1f} {x2:.1f},{y2:.1f}" fill="none" stroke="{color}" stroke-width="{width}"{dash} marker-end="url(#{marker})"/>')
    text = label or ({'include': '«include»', 'extend': '«extend»'}.get(kind))
    if text:
        # point on the quadratic curve
        t = label_at
        px = (1 - t) ** 2 * x1 + 2 * (1 - t) * t * cx + t * t * x2
        py = (1 - t) ** 2 * y1 + 2 * (1 - t) * t * cy + t * t * y2
        for i, l in enumerate(text.split('\n')):
            add(f'<text x="{px:.1f}" y="{py + label_dy + i*15:.1f}" text-anchor="middle" font-size="12.5" font-style="italic" fill="{MUTED}" paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round">{esc(l)}</text>')

# ================= layout =================
add(f'<rect width="{W}" height="{H}" fill="#fff"/>')
add(f'<text x="40" y="44" font-size="26" font-weight="700" fill="{INK}">PATHWAY · Use Case Diagram</text>')
add(f'<text x="40" y="70" font-size="15" fill="{MUTED}">Degree planning for Kent State’s College of Business. UC numbers match the test cases in Part 6.</text>')

SX, SY, SW, SH = 360, 96, 1690, 2250
boundary(SX, SY, SW, SH, 'PATHWAY Degree Planner (Kent State College of Business)')

L, M, R = 640, 1150, 1640     # columns: primary use cases, extensions, included steps
STEP = 66

# Access
package(SX + 30, 150, SW - 60, 185, 'Access (all users)')
usecase('UC01', L, 220, 'UC-01 Sign In with\nKent Email')
usecase('UC02', L, 295, 'UC-02 Sign Out /\nSwitch Workspace')
usecase('VEmail', R, 190, 'Verify @kent.edu\nEmail', False)
usecase('VRole', R, 295, 'Check Role &\nAdvisor Assignment', False)

# Degree planning: lookups first, then the plan-changing use cases next to the rules they include
package(SX + 30, 360, SW - 60, 830, 'Degree Planning (Student)')
y = 415
order = ['UC03', 'UC04', 'UC05', 'UC06', 'UC09', 'UC11', 'UC13', 'UC10', 'UC07', 'UC08', 'UC12']
labels = {
    'UC03': 'UC-03 Set Up Plan', 'UC04': 'UC-04 View Degree Progress\n(Earned vs. Mapped)', 'UC05': 'UC-05 View Degree\nRequirements',
    'UC06': 'UC-06 Browse & Search\nCourse Library', 'UC09': 'UC-09 Update Course\nStatus & Grade', 'UC11': 'UC-11 Compare Majors\n(What carries over?)',
    'UC13': 'UC-13 Start Over Plan', 'UC10': 'UC-10 Generate\nSuggested Route', 'UC07': 'UC-07 Add Course\nto Semester', 'UC08': 'UC-08 Move or Drop\nCourse',
    'UC12': 'UC-12 Set Academic Goals',
}
rows = {}
for k in order:
    rows[k] = y
    usecase(k, L, y, labels[k])
    y += 70
usecase('RecCompleted', M, rows['UC03'], 'Record Completed\nCourses & Grades', False)
usecase('CourseDetail', M, rows['UC06'], 'View Course Details', False)
usecase('Retake', M, rows['UC09'], 'Plan a Retake', False)
usecase('SwitchMajor', M, rows['UC11'], 'Switch Major', False)
usecase('VRules', R, rows['UC10'] - 30, 'Validate Plan Rules\n(prerequisites, standing,\nmajor limits, GPA)', False)
usecase('VCredits', R, rows['UC08'] - 10, 'Enforce 21-Credit\nSemester Limit', False)

# Advising & messaging
AY = 1215
package(SX + 30, AY, SW - 60, 690, 'Advising & Messaging')
usecase('UC14', L, AY + 60, 'UC-14 Message Advisor')
usecase('UC15', L, AY + 125, 'UC-15 Submit Plan\nfor Review')
usecase('Notify', R, AY + 70, 'Notify Advisor\n(bell + live update)', False)
adv = ['UC17', 'UC16', 'UC18', 'UC19', 'UC20', 'UC21', 'UC22']
advl = {'UC17': 'UC-17 View\nNotifications', 'UC16': 'UC-16 View Advisees &\nReview Queue', 'UC18': 'UC-18 Review Student\nRoadmap', 'UC19': 'UC-19 Comment on\nRoadmap or Course', 'UC20': 'UC-20 Request\nChanges', 'UC21': 'UC-21 Approve\nRoadmap', 'UC22': 'UC-22 View Advisee\nInsights'}
y = AY + 205
for k in adv:
    rows[k] = y
    usecase(k, L, y, advl[k])
    y += 72
usecase('ExportAdvisees', M, rows['UC16'], 'Export Advisee\nList (CSV)', False)
usecase('Checklist', M, rows['UC18'], 'View Degree\nChecklist', False)

# Administration
DY = 1930
package(SX + 30, DY, SW - 60, 400, 'Catalog & User Administration')
r1, r2, r3, r4, r5 = DY + 60, DY + 130, DY + 210, DY + 290, DY + 360
usecase('UC24', L, r1, 'UC-24 Edit Course\nDrafts')
usecase('UC25', L, r2, 'UC-25 Import Courses\nvia CSV')
usecase('VCourse', M, (r1 + r2) / 2, 'Validate Course Data\n(code, credits, prereqs, no loops)', False)
usecase('UC28', R, (r1 + r2) / 2, 'UC-28 Scheduled Import\n(Catalog & Records)')
usecase('UC23', L, r3, 'UC-23 Manage Users\n& Roles')
usecase('Assign', M, r3, 'Assign Student\nto Advisor', False)
usecase('Audit', R, r4 + 10, 'Record in\nAudit Log', False)
usecase('UC26', L, r4, 'UC-26 Publish\nCatalog Edits')
usecase('UC27', L, r5, 'UC-27 View Audit Log')
usecase('ExportAudit', M, r5, 'Export Audit\nLog (CSV)', False)

# Actors, each beside its own area
actor('User', 90, 250, 'Kent State\nUser', label_above=True)
actor('Student', 230, rows['UC09'] + 30, 'Student')
actor('Advisor', 230, rows['UC19'], 'Advisor')
actor('Admin', 230, r3, 'Catalog\nAdmin')
actor('SSO', 2230, 250, 'Kent State\nFlashLine SSO', 'external system')
actor('Records', 2230, (r1 + r2) / 2, 'Kent State\nRecords', 'external system')

# ---- generalization ----
link('Student', 'User', 'general')
link('Advisor', 'User', 'general', bend=-30)
link('Admin', 'User', 'general', bend=-50)

# ---- associations ----
link('User', 'UC01')
link('User', 'UC02')
for k in order:
    link('Student', k)
link('Student', 'UC14', bend=150)
link('Student', 'UC15', bend=150)
for k in adv:
    link('Advisor', k)
for k in ['UC24', 'UC25', 'UC23', 'UC26', 'UC27']:
    link('Admin', k)
link('UC01', 'SSO', label='authenticates via', label_at=0.86)
link('Records', 'UC28')

# ---- include ----
link('UC01', 'VEmail', 'include', label_at=0.55)
link('UC01', 'VRole', 'include', label_at=0.55)
for k in ['UC10', 'UC07', 'UC08']:
    link(k, 'VRules', 'include', label_at=0.35)
    link(k, 'VCredits', 'include', label_at=0.7)
link('UC10', 'Notify', 'include', bend=-45, label_at=0.42)
link('UC07', 'Notify', 'include', bend=-30, label_at=0.56)
link('UC08', 'Notify', 'include', bend=-20, label_at=0.7)
link('UC12', 'Notify', 'include', label_at=0.84)
link('UC14', 'Notify', 'include', label_at=0.5)
link('UC15', 'Notify', 'include', label_at=0.5)
link('Notify', 'UC17', 'include', label_at=0.5)
link('UC20', 'UC19', 'include', bend=330, label_at=0.5, label_dy=4)
link('UC24', 'VCourse', 'include', label_at=0.6)
link('UC25', 'VCourse', 'include', label_at=0.6)
link('UC28', 'VCourse', 'include', label_at=0.5)
link('UC23', 'Audit', 'include', label_at=0.62)
link('UC26', 'Audit', 'include', label_at=0.62)

# ---- extend (arrow points to the base use case) ----
link('RecCompleted', 'UC03', 'extend', label='«extend»\n[returning or transfer student]', label_dy=-14)
link('CourseDetail', 'UC06', 'extend', label='«extend»\n[student opens a course]', label_dy=-14)
link('Retake', 'UC09', 'extend', label='«extend»\n[grade below the minimum]', label_dy=-14)
link('SwitchMajor', 'UC11', 'extend', label='«extend»\n[student confirms]', label_dy=-14)
link('ExportAdvisees', 'UC16', 'extend', label_dy=-8)
link('Checklist', 'UC18', 'extend', label_dy=-8)
link('Assign', 'UC23', 'extend', label='«extend»\n[user is a student]', label_dy=-14)
link('ExportAudit', 'UC27', 'extend', label_dy=-8)

# ---- notes and legend ----
note(2085, 360, 300, ['Prototype: sign-in accepts only', 'a @kent.edu address. Production:', 'FlashLine SSO issues the token.'])
note(2085, 2110, 300, ['Production only: nightly import', 'of the official catalog and', 'student records.'])
lx, ly = 2085, 560
add(f'<rect x="{lx}" y="{ly}" width="300" height="250" rx="8" fill="#fff" stroke="{PKG_STROKE}"/>')
add(f'<text x="{lx+16}" y="{ly+28}" font-size="15" font-weight="700" fill="{INK}">Legend</text>')
add(f'<ellipse cx="{lx+46}" cy="{ly+58}" rx="30" ry="14" fill="{FILL}" stroke="{STROKE}" stroke-width="1.6"/><text x="{lx+90}" y="{ly+63}" font-size="13.5" fill="{INK}">Use case (UC-## is tested)</text>')
add(f'<ellipse cx="{lx+46}" cy="{ly+96}" rx="30" ry="14" fill="{SUP_FILL}" stroke="{SUP_STROKE}" stroke-width="1.3"/><text x="{lx+90}" y="{ly+101}" font-size="13.5" fill="{INK}">Supporting use case</text>')
add(f'<line x1="{lx+16}" y1="{ly+132}" x2="{lx+76}" y2="{ly+132}" stroke="{LINE}" stroke-width="1.6" marker-end="url(#arrow)"/><text x="{lx+90}" y="{ly+137}" font-size="13.5" fill="{INK}">Actor uses</text>')
add(f'<line x1="{lx+16}" y1="{ly+166}" x2="{lx+76}" y2="{ly+166}" stroke="{LINE}" stroke-width="1.4" stroke-dasharray="8 6" marker-end="url(#open)"/><text x="{lx+90}" y="{ly+171}" font-size="13.5" fill="{INK}">«include» / «extend»</text>')
add(f'<line x1="{lx+16}" y1="{ly+200}" x2="{lx+76}" y2="{ly+200}" stroke="{INK}" stroke-width="1.6" marker-end="url(#hollow)"/><text x="{lx+90}" y="{ly+205}" font-size="13.5" fill="{INK}">Generalization (is a)</text>')
add(f'<text x="{lx+16}" y="{ly+234}" font-size="12.5" fill="{MUTED}">Extend arrows point to the base.</text>')

defs = f'''<defs>
<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{LINE}"/></marker>
<marker id="open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0,0 L11,6 L0,12" fill="none" stroke="{LINE}" stroke-width="1.6"/></marker>
<marker id="hollow" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="15" markerHeight="15" orient="auto-start-reverse"><path d="M0,0 L13,7 L0,14 z" fill="#fff" stroke="{INK}" stroke-width="1.5"/></marker>
</defs>'''
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica, Arial, sans-serif">{defs}' + ''.join(parts) + '</svg>'
OUT.write_text(svg)
print('wrote', OUT)
