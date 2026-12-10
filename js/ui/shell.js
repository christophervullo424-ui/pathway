/*
  The frame around every signed-in page: sidebar (a drawer on phones), top bar
  with breadcrumb, the advisor's notification bell and the account menu.
  Written once here so every page's frame stays identical.

  Each page calls startPage({ role, title, ... }) first. It checks access
  (sending people to sign-in or setup when needed), then draws the frame
  around the page's <main id="main">.
*/
import { ADMIN_NAME, ADVISOR_NAME, currentUserName, myStudentIsAssigned, store } from '../store.js';
import { adviseeRows } from '../pages/advisor-common.js';
import { describeActivity } from '../domain/activity.js';
import { suggestionsIn } from '../domain/suggestions.js';
import { formatDateTime, initials } from '../lib/format.js';
import { $, button, h, iconButton, render, setTitle } from './dom.js';
import { hydrateIcons, icon } from './icons.js';
import { hydrateLogos, logo } from './logo.js';
import { createMenu } from './menu.js';
import { openDialog } from './dialog.js';
import { showPendingToast, toast, toastNextPage } from './toast.js';
import { disclaimer } from './parts.js';

const WORKSPACE = {
  student: {
    label: 'Student workspace',
    section: 'Your workspace',
    home: 'overview.html',
    note: {
      title: 'Plan with confidence.',
      body: 'PATHWAY is a planning tool. Confirm requirements, class times and registration with Kent State’s official resources and your advisor.',
    },
  },
  advisor: {
    label: 'Advisor workspace',
    section: 'Advising',
    home: 'advisor.html',
    note: { title: 'Guest advisor view.', body: 'Apart from the plan made in the student workspace, every student here is fictional sample data.' },
  },
  admin: {
    label: 'Admin workspace',
    section: 'Catalog admin',
    home: 'admin.html',
    note: { title: 'Drafts first.', body: 'Edits stay as drafts until you publish them. Published changes reach every student plan.' },
  },
};

function navItems(role, state) {
  if (role === 'advisor') {
    const waiting = adviseeRows(state).filter((r) => r.advisee.review.status === 'needs-review').length;
    return [
      { href: 'advisor.html', label: 'My advisees', icon: 'users', badge: waiting, match: ['advisor', 'review'] },
      { href: 'insights.html', label: 'Insights', icon: 'chart-column', match: ['insights'] },
    ];
  }
  if (role === 'admin') {
    return [
      { href: 'admin.html', label: 'Curriculum catalog', icon: 'book-marked', badge: Object.keys(state.drafts).length, match: ['admin'] },
      { href: 'users.html', label: 'Users & roles', icon: 'users', match: ['users'] },
      { href: 'audit.html', label: 'Audit log', icon: 'history', match: ['audit'] },
    ];
  }
  return [
    { href: 'overview.html', label: 'Overview', icon: 'house', match: ['overview'] },
    { href: 'plan.html', label: 'My plan', icon: 'calendar-days', badge: suggestionsIn(state.review).length, match: ['plan'] },
    { href: 'courses.html', label: 'Course library', icon: 'library', match: ['courses', 'course'] },
    { href: 'requirements.html', label: 'Degree requirements', icon: 'list-checks', match: ['requirements'] },
  ];
}

function sidebar(role, page, state) {
  const ws = WORKSPACE[role];
  return h(
    'div',
    { class: 'sidebar on-indigo' },
    h('div', { class: 'ring-deco', 'aria-hidden': 'true' }),
    h(
      'div',
      { class: 'sidebar-top' },
      h('a', { href: ws.home, 'aria-label': 'PATHWAY home' }, logo({ size: 27, tone: 'yellow' })),
      role !== 'student' && h('div', {}, h('span', { class: 'role-badge' }, `${role === 'advisor' ? 'Advisor' : 'Admin'} · guest`)),
    ),
    h(
      'nav',
      { 'aria-label': ws.label },
      h('p', { class: 'eyebrow eyebrow-pale' }, ws.section),
      h(
        'ul',
        { class: 'nav-list' },
        navItems(role, state).map((item) =>
          h(
            'li',
            {},
            h(
              'a',
              { class: 'nav-link', href: item.href, 'aria-current': item.match.includes(page) ? 'page' : undefined },
              icon(item.icon),
              h('span', {}, item.label),
              item.badge ? h('span', { class: 'count-badge', 'aria-label': `${item.badge} waiting` }, item.badge) : null,
            ),
          ),
        ),
      ),
    ),
    h('div', { class: 'sidebar-note' }, icon('sparkles', 'icon-sm'), h('p', {}, ws.note.title), h('p', {}, ws.note.body)),
  );
}

function openDrawer(role, page) {
  const drawer = h('dialog', { class: 'drawer on-indigo', 'aria-label': 'Menu' });
  const close = () => {
    drawer.close();
    drawer.remove();
    document.body.classList.remove('no-scroll');
  };
  drawer.append(iconButton('x', 'Close menu', { class: 'drawer-close', onClick: close }), sidebar(role, page, store.getState()));
  drawer.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) close();
  });
  document.body.append(drawer);
  document.body.classList.add('no-scroll');
  drawer.showModal();
  drawer.querySelector('.nav-link')?.focus();
}

/** The "Start over?" confirmation, shared by the account menu and the Overview page. */
export function openStartOver() {
  const list = (items, mark) => h('ul', { class: 'stack small', style: { '--gap': '6px' } }, items.map((t) => h('li', { class: 'row', style: { '--gap': '8px', flexWrap: 'nowrap', alignItems: 'flex-start' } }, icon(mark, 'icon-sm'), t)));
  openDialog({
    title: 'Start over?',
    description: 'This clears your plan so you can set PATHWAY up again. It can’t be undone.',
    size: 'sm',
    body: h(
      'div',
      { class: 'start-over-grid' },
      h('div', { class: 'start-over-box is-removed' }, h('p', { class: 'eyebrow' }, 'Removed'), list(['Your semester roadmap', 'Completed and in-progress courses', 'Your major', 'Advisor review and messages'], 'x')),
      h('div', { class: 'start-over-box is-kept' }, h('p', { class: 'eyebrow' }, 'Kept'), list(['The course catalog', 'Your sign-in on this browser'], 'check')),
    ),
    footer: (close) => [
      button({ variant: 'secondary', label: 'Keep my plan', onClick: () => close() }),
      button({
        variant: 'danger',
        label: 'Clear plan and course history',
        onClick: () => {
          close();
          toastNextPage('Your plan was cleared. Let’s set things up again.');
          store.startOver();
          location.href = 'setup.html';
        },
      }),
    ],
  });
}

function accountMenu(role, state) {
  const name = role === 'student' ? state.plan?.name ?? 'Student' : currentUserName(state, role === 'advisor' ? ADVISOR_NAME : ADMIN_NAME);
  const subtitle = state.session?.email ?? (role === 'student' ? 'Student' : role === 'advisor' ? 'Advisor' : 'Catalog admin');
  return createMenu({
    label: `Account menu for ${name}`,
    triggerClass: 'account-btn',
    trigger: [h('span', { class: 'avatar', 'aria-hidden': 'true' }, initials(name)), h('span', { class: 'account-name' }, name), icon('chevron-down', 'icon-sm')],
    header: h('div', {}, h('p', { class: 'small', style: { fontWeight: 700 } }, name), h('p', { class: 'tiny muted' }, subtitle)),
    items: [
      { label: 'Switch workspace', icon: 'repeat', onSelect: () => (location.href = 'sign-in.html') },
      ...(role === 'student' ? [{ label: 'Start over…', icon: 'rotate-ccw', danger: true, onSelect: openStartOver }] : []),
      'divider',
      {
        label: 'Sign out',
        icon: 'log-out',
        onSelect: () => {
          store.signOut();
          location.href = 'index.html';
        },
      },
    ],
  });
}

/** The advisor's bell: adds, drops, messages and submissions from their student. */
function notificationBell() {
  const wrap = h('div', { class: 'menu bell' });
  const btn = h('button', { type: 'button', class: 'icon-btn', 'aria-expanded': 'false' });
  let panel = null;
  const SHOWN = 8;

  const close = () => {
    panel?.remove();
    panel = null;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('mousedown', onDown);
    document.removeEventListener('keydown', onKey);
  };
  const onDown = (e) => {
    if (!wrap.contains(e.target)) close();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      close();
      btn.focus();
    }
  };

  const activityOf = (state) => (myStudentIsAssigned(state) ? state.activity : []);
  function drawButton(state) {
    const unread = activityOf(state).filter((a) => !a.read).length;
    btn.setAttribute('aria-label', `Notifications, ${unread ? `${unread} unread` : 'none unread'}`);
    render(btn, icon('bell', 'icon-lg'), unread > 0 && h('span', { class: 'bell-count', 'aria-hidden': 'true' }, unread > 9 ? '9+' : unread));
  }

  function drawPanel(state) {
    const name = state.plan?.name ?? 'Your student';
    const activity = activityOf(state);
    const unread = activity.filter((a) => !a.read).length;
    return h(
      'div',
      { class: 'menu-panel bell-panel', id: 'bell-panel' },
      h(
        'div',
        { class: 'bell-head' },
        h('p', {}, 'Notifications'),
        unread > 0 && h('button', { type: 'button', onClick: () => store.markActivityRead() }, icon('check-check', 'icon-sm'), 'Mark all as read'),
      ),
      activity.length === 0
        ? h('p', { class: 'bell-empty' }, 'No updates yet. You’ll see a note here when a student adds or drops a course, sends a message or submits a plan.')
        : h(
            'ul',
            { class: 'bell-list', 'aria-label': 'Notifications' },
            activity.slice(0, SHOWN).map((a) =>
              h(
                'li',
                {},
                h(
                  'a',
                  { href: 'review.html?student=me', class: a.read ? '' : 'is-unread' },
                  h('span', { class: 'unread-dot', 'aria-hidden': 'true' }),
                  h('span', { class: 'grow' }, h('span', { class: 'bell-text' }, describeActivity(a, name)), h('span', { class: 'bell-time' }, formatDateTime(a.at), !a.read && h('span', { class: 'sr-only' }, ' · unread'))),
                ),
              ),
            ),
          ),
    );
  }

  btn.addEventListener('click', () => {
    if (panel) return close();
    panel = drawPanel(store.getState());
    wrap.append(panel);
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', 'bell-panel');
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
  });

  let newest = activityOf(store.getState())[0]?.id;
  const update = (state) => {
    drawButton(state);
    if (panel) {
      const fresh = drawPanel(state);
      panel.replaceWith(fresh);
      panel = fresh;
    }
    // Announce changes that arrive while the advisor is looking (for example from the student's tab).
    const top = activityOf(state)[0];
    if (top && top.id !== newest && !top.read) toast(describeActivity(top, state.plan?.name ?? 'Your student'));
    newest = top?.id;
  };
  drawButton(store.getState());
  store.subscribe(update);
  wrap.append(btn);
  return wrap;
}

function topbar(role, title) {
  const ws = WORKSPACE[role];
  const state = store.getState();
  return h(
    'header',
    { class: 'topbar' },
    h(
      'div',
      { class: 'wrap topbar-inner' },
      iconButton('menu', 'Open menu', { class: 'menu-toggle', onClick: () => openDrawer(role, document.body.dataset.page) }),
      h('a', { href: ws.home, class: 'topbar-logo', 'aria-label': 'PATHWAY home' }, logo({ size: 20 })),
      h('nav', { class: 'breadcrumb', 'aria-label': 'Breadcrumb' }, h('ol', {}, h('li', {}, ws.label), h('li', { 'aria-hidden': 'true' }, '/'), h('li', { 'aria-current': 'page', id: 'crumb' }, title))),
      h(
        'div',
        { class: 'topbar-end' },
        h('span', { class: 'saved-note', title: 'Everything you do is saved in this browser only.' }, icon('hard-drive', 'icon-sm'), role === 'student' ? 'Saved in this browser' : 'Guest session'),
        role === 'advisor' && notificationBell(),
        h('div', { id: 'account-slot' }, accountMenu(role, state)),
      ),
    ),
  );
}

/** Changes the breadcrumb and tab title after the page knows its real title. */
export function setPageTitle(title) {
  setTitle(title);
  const crumb = $('#crumb');
  if (crumb) crumb.textContent = title;
}

/**
 * Checks access and draws the frame. Returns the current state, or null when
 * the visitor is being sent elsewhere.
 */
export function startPage({ role, title, needsPlan = false, noPlan = false }) {
  const state = store.getState();
  const redirect = state.session?.role !== role ? 'sign-in.html' : needsPlan && !state.plan ? 'setup.html' : noPlan && state.plan ? 'overview.html' : null;
  if (redirect) {
    location.replace(redirect);
    return null;
  }
  const page = document.body.dataset.page;
  setTitle(title);
  const main = $('#main');
  const shell = h('div', { class: 'shell' });
  main.replaceWith(shell);
  const dock = h('aside', { class: 'sidebar-dock' }, sidebar(role, page, state));
  shell.append(
    h(
      'a',
      {
        href: '#main',
        class: 'skip-link',
        onClick: (e) => {
          e.preventDefault();
          $('#main').focus();
        },
      },
      'Skip to content',
    ),
    dock,
    topbar(role, title),
    main,
    h('footer', { class: 'wrap app-footer' }, h('div', {}, disclaimer())),
  );
  main.classList.add('wrap', 'app-main');
  main.tabIndex = -1;

  // Keep the sidebar badges and account name current, and leave if access ends in another tab.
  store.subscribe((s) => {
    if (needsPlan && !s.plan) {
      location.replace('setup.html');
      return;
    }
    dock.replaceChildren(sidebar(role, page, s));
    const slot = $('#account-slot');
    if (slot && !slot.querySelector('.menu-panel')) slot.replaceChildren(accountMenu(role, s));
  });

  hydrateIcons();
  hydrateLogos();
  showPendingToast();
  return state;
}

/** For public pages (landing, sign-in, 404): fills in icons and logos. */
export function startPublicPage(title) {
  if (title !== undefined) setTitle(title);
  hydrateIcons();
  hydrateLogos();
  showPendingToast();
}
