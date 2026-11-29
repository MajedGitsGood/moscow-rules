// The Field Manual: shown, not told. A briefing, then the week, agents, orders, reports, moles and tradecraft.
import { ARCHETYPES, ARCHETYPE_KEYS, RULES, TELLS, FOOTPRINTS } from '../world.js';
import { ROLE_ICON, ORDER_ICON, sized } from './icons.js';

// The footprint table, as one running example: Pell (ours) watches Halas (theirs) in Vienna.
const EX = { e: 'Halas', ours: 'Ashby', theirs: 'Novak', place: 'the Riesenrad' };
const ICON_FOR = { trapNext: 'trap', prepare: 'prepare', trapTonight: 'trap', surveil: 'surveil', vet: 'vet', arrive: 'move', idle: 'lielow' };
const odds = (p) => (p >= 1 ? 'always' : `1 in ${Math.round(1 / p)}`);
function footprintTable() {
  const row = ([k, t]) => {
    const target = k === 'vet' ? EX.theirs : EX.ours;
    const total = Object.values(t.signs).reduce((a, b) => a + b, 0);
    const chips = Object.entries(t.signs).sort((a, b) => b[1] - a[1]).map(([sign, wgt]) => {
      const text = FOOTPRINTS[sign].replace('{e}', EX.e).replace('{t}', target).replace('{place}', EX.place);
      return `<li><span class="fp-bar"><i style="width:${Math.round((wgt / total) * 100)}%"></i></span><span>${text}</span></li>`;
    }).join('');
    const label = k === 'prepare' ? `Prepared a strike on ${EX.ours}` : k === 'vet' ? `Vetted ${EX.theirs}, a colleague` : k === 'idle' ? `Nothing, or approached ${EX.ours}` : t.label;
    return `<div class="fp-row ${['trapNext', 'prepare', 'trapTonight'].includes(k) ? 'hostile' : ''}">
      <div class="fp-what">${ORDER_ICON[ICON_FOR[k]]}<b>${label}</b></div>
      <div class="fp-odds"><span class="fp-meter"><i style="width:${Math.round(t.notice * 100)}%"></i></span><small>${odds(t.notice)}</small></div>
      <ul class="fp-signs">${chips}</ul></div>`;
  };
  return `<div class="fp-cast"><span class="ours">Pell</span> watches <span class="theirs">Halas</span> in Vienna. <span class="ours">Ashby</span> is ours, <span class="theirs">Novak</span> is theirs.</div>
    <div class="fp-head"><span>What Halas did</span><span>Pell notices</span><span>What Pell might report</span></div>
    ${Object.entries(TELLS).map(row).join('')}
    <div class="fp-row"><div class="fp-what">${ORDER_ICON.lielow}<b>Lay low</b></div><div class="fp-odds"><span class="fp-meter"></span><small>never</small></div><ul class="fp-signs"><li class="none">nothing</li></ul></div>
    <div class="fp-row"><div class="fp-what">${ORDER_ICON.strike}<b>Struck ${EX.ours}</b></div><div class="fp-odds"><span class="fp-meter"><i style="width:${RULES.noticeChance * 100}%"></i></span><small>${odds(RULES.noticeChance)}</small></div><ul class="fp-signs"><li class="plain">It was Halas who killed Ashby.</li><li class="none">the same for every striker, prepared or not</li></ul></div>
    <p class="fp-ll">${ROLE_ICON.lamplighter}If Pell is a Lamplighter, the first four rows read plainly: <em>Halas is preparing to strike Ashby.</em></p>`;
}

const ORDERS = [
  ['move', 'Move', 'Any city by tomorrow'],
  ['surveil', 'Surveil', 'Lamplighters only: learn every role here'],
  ['lielow', 'Lie low', 'Vanish for a week'],
  ['prepare', 'Prepare', 'Study a target, strike next week (or lose it)'],
  ['strike', 'Strike', 'Kill, unless trapped that night. Strikes land at once: shoot each other and both die'],
  ['trap', 'Trap', 'One night. Ferrets: tonight. Others: next week (loud)'],
  ['approach', 'Approach', `${RULES.approachesToTurn} pitches turn them, unseen`],
  ['vet', 'Vet', 'Test one of ours'],
  ['feed', 'Feed', 'A fake order. Only a mole passes it on'],
];

// The guide is a short run of pages: a briefing first (the whole game in one look), then one idea per
// page, in the order you need them. Tabs to jump, Back/Next to walk through, arrow keys work too.
export const PAGES = [
  ['brief', 'Briefing'], ['week', 'The week'], ['agents', 'Agents'], ['orders', 'Orders'], ['reports', 'Reports'], ['moles', 'Moles & tradecraft'],
];
let lastPage = 'brief';

const TOK = (x, y, side, extra = '') => `<g class="mh-tok ${side} ${extra}" transform="translate(${x},${y})"><circle r="11"/><circle r="4.5" class="dot"/></g>`;
function briefing() {
  const cities = [[120, 150], [300, 90], [470, 170], [640, 100]];
  const links = cities.slice(1).map(([x, y], i) => `<path d="M${cities[i][0]},${cities[i][1]} L${x},${y}"/>`).join('');
  return `<div class="man-hero">
    <svg viewBox="0 0 760 240" class="mh-map" aria-hidden="true">
      <defs><radialGradient id="mh-lamp"><stop offset="0" stop-color="#f6dfa0" stop-opacity=".34"/><stop offset="1" stop-color="#f6dfa0" stop-opacity="0"/></radialGradient></defs>
      <g class="mh-links">${links}</g>
      ${cities.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="17" class="mh-city"/>`).join('')}
      ${TOK(95, 176, 'ours')}${TOK(145, 176, 'theirs')}
      ${TOK(276, 116, 'ours', 'mole')}${TOK(324, 116, 'theirs')}
      ${TOK(446, 196, 'ours')}${TOK(494, 196, 'theirs', 'down')}
      ${TOK(616, 126, 'ours')}${TOK(664, 126, 'theirs')}
      <circle r="150" class="mh-lamp" fill="url(#mh-lamp)"/>
    </svg>
    <div class="mh-copy">
      <div class="eyebrow">Field Manual</div>
      <h2>Everyone is on the map.<br><span>No one is what they seem.</span></h2>
      <p>You run the Circus. Karla runs Moscow Centre. Same map, same rules, no idea who is really on whose side.</p>
    </div>
  </div>
  <div class="mh-stats">
    <div>${ORDER_ICON.lielow}<b>${RULES.weeks}</b><span>weeks</span></div>
    <div>${ORDER_ICON.move}<b>4–5</b><span>orders a week</span></div>
    <div>${ORDER_ICON.approach}<b>Most agents</b><span>yours, plus theirs you've turned</span></div>
  </div>
  <button class="btn gold man-go" data-act="man-tab" data-page="week">How a week works →</button>`;
}

function weekPage() {
  const step = (n, icon, title, text) => `<div class="mw-step"><div class="mw-ico">${icon}<i>${n}</i></div><b>${title}</b><span>${text}</span></div>`;
  return `<div class="mw-loop">
    ${step(1, ORDER_ICON.move, 'Orders', 'Click an agent, pick an order. Karla plans at the same time.')}
    <div class="mw-arrow">→</div>
    ${step(2, ORDER_ICON.lielow, 'Night', 'Every order plays out at once. Nobody sees the other side\'s.')}
    <div class="mw-arrow">→</div>
    ${step(3, UI_TRAFFIC, 'Morning', 'Reports come in. Clues, not verdicts.')}
  </div>
  <div class="man-h">Winning</div>
  <div class="mw-score">
    <div class="mw-sum">${TOK_HTML('ours')}${TOK_HTML('ours')}${TOK_HTML('ours')}<em>+</em>${TOK_HTML('theirs turned')}<em>=</em><b>4</b></div>
    <p>After ${RULES.weeks} weeks, count your agents still loyal plus theirs you've turned. Lose every loyal agent and the game ends early.</p>
  </div>`;
}
const TOK_HTML = (cls) => `<span class="mtok ${cls}"></span>`;
const UI_TRAFFIC = '<svg viewBox="0 0 24 24" class="ico" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M7 9h10M7 13h10M7 17h6"/></svg>';

function agentsPage() {
  return `<p class="man-sub">Each side has the same four kinds of agent. Nobody knows which is which until they find out.</p>
  <div class="man-roles">${ARCHETYPE_KEYS.map((k) => `<div class="man-role">${ROLE_ICON[k]}<b>${ARCHETYPES[k].label}</b><span>${ARCHETYPES[k].power}</span></div>`).join('')}</div>`;
}

function exchange() {
  const g = (x, y, icon, color) => `<g transform="translate(${x},${y})"><circle r="26" fill="#0a0f14" stroke="${color}" stroke-width="2.5"/><g color="#ecc978">${sized(icon, 28)}</g></g>`;
  return `<div class="man-flow"><svg viewBox="0 0 760 150" role="img" aria-label="Prepare, they spot it and trap, you spot the trap and call it off">
    <path d="M90 60 H330 M370 60 H610" stroke="#c9a24e" stroke-width="2" stroke-dasharray="6 5"/>
    ${g(60, 60, ORDER_ICON.prepare, '#4a8bd1')}${g(350, 60, ORDER_ICON.trap, '#cf4234')}${g(640, 60, ORDER_ICON.strike, '#4a8bd1')}
    <text x="60" y="112" text-anchor="middle" font-size="14" font-weight="600">You prepare</text><text x="60" y="130" text-anchor="middle" font-size="12" fill="#9fa7ad">their people may notice</text>
    <text x="350" y="112" text-anchor="middle" font-size="14" font-weight="600">They set a trap</text><text x="350" y="130" text-anchor="middle" font-size="12" fill="#9fa7ad">loud: your people will notice</text>
    <text x="640" y="112" text-anchor="middle" font-size="14" font-weight="600">Strike, or call it off</text><text x="640" y="130" text-anchor="middle" font-size="12" fill="#9fa7ad">into a trap, you lose them</text>
    <text x="205" y="48" text-anchor="middle" font-size="12" fill="#9fa7ad">week 1</text><text x="490" y="48" text-anchor="middle" font-size="12" fill="#9fa7ad">week 2</text>
  </svg></div>`;
}
function ordersPage() {
  return `<div class="man-orders">${ORDERS.map(([k, n, d]) => `<div class="man-order">${ORDER_ICON[k]}<div><b>${n}</b>${d}</div></div>`).join('')}</div>
  <div class="man-h">The exchange</div>
  ${exchange()}
  <p class="man-note">${ROLE_ICON.scalphunter}Scalphunters strike without preparing: no warning at all.</p>`;
}

function reportsPage() {
  return `<p class="man-sub">Your agents report what they notice. The same sign can mean different things: an agent "asking about" yours might be planning a strike, or just vetting a colleague. Only a Lamplighter sees plainly.</p>
  <div class="man-fp">${footprintTable()}</div>`;
}

function molesPage() {
  return `<div class="man-orders wide">
    <div class="man-order">${ORDER_ICON.lie}<div><b>Their mole, your voice</b>Pick the lie they report home: all quiet, a false alarm, or framing a colleague. Tell them whether to carry out their own side's orders or quietly let them fail.</div></div>
    <div class="man-order">${ORDER_ICON.vet}<div><b>Your mole, their ears</b>A mole passes on its own orders, and the orders and roles of everyone beside it. A Ferret can vet them.</div></div>
    <div class="man-order">${ORDER_ICON.execute}<div><b>Execute</b>Free. The other side scores either way. You'll know if you were right at the debrief.</div></div>
  </div>
  <div class="man-h">Tradecraft</div>
  <div class="tips">
    <div><b>Sequencing</b>Surveil first. Strike only what you know, where no one is setting a trap.</div>
    <div><b>Go quiet</b>Someone asking about your agent? Lie low and any strike finds no one.</div>
    <div><b>Read the dead</b>When one of yours dies, a witness may name the killer. Trap that city, or send a Scalphunter.</div>
    <div><b>Out of nowhere</b>A kill with no footprints the week before smells of a Scalphunter.</div>
    <div><b>Canary trap</b>Feed two suspects fake strikes on different targets. Whichever target runs names the mole.</div>
    <div><b>Feint</b>Feed a known mole a fake trap or a fake strike. Karla guards the wrong street.</div>
    <div><b>Moles are silent</b>No one reports an approach. Watch for reports that never match what happens.</div>
    <div><b>Read twice</b>Asking about a colleague can be a vet. A room with a view can be a watcher.</div>
  </div>`;
}

const BODY = { brief: briefing, week: weekPage, agents: agentsPage, orders: ordersPage, reports: reportsPage, moles: molesPage };

export function manualHTML(page = lastPage) {
  return `<div class="manual" data-page="${page}">
    <nav class="man-tabs" role="tablist">${PAGES.map(([k, n], i) => `<button role="tab" class="man-tab" data-act="man-tab" data-page="${k}" aria-selected="${k === page}"><i>${i + 1}</i>${n}</button>`).join('')}</nav>
    ${PAGES.map(([k, n], i) => `<section class="man-page" data-page="${k}" role="tabpanel" ${k === page ? '' : 'hidden'}>
      ${k === 'brief' ? '' : `<h2 class="man-title">${n}</h2>`}
      ${BODY[k]()}
      ${k === 'brief' ? '' : `<footer class="man-nav">
        <button class="btn ghost" data-act="man-tab" data-page="${PAGES[i - 1][0]}">← ${PAGES[i - 1][1]}</button>
        ${PAGES[i + 1] ? `<button class="btn gold" data-act="man-tab" data-page="${PAGES[i + 1][0]}">${PAGES[i + 1][1]} →</button>` : '<button class="btn gold" data-act="close-modal">To work</button>'}
      </footer>`}
    </section>`).join('')}
  </div>`;
}

// Switch page in place (no re-render, so the modal keeps its scroll position reset to the top).
export function showManualPage(page) {
  const m = document.querySelector('.manual'); if (!m || !BODY[page]) return;
  lastPage = page; m.dataset.page = page;
  m.querySelectorAll('.man-tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.page === page)));
  m.querySelectorAll('.man-page').forEach((p) => { p.hidden = p.dataset.page !== page; });
  document.querySelector('#modal')?.scrollTo({ top: 0 });
  // On a phone the tabs scroll sideways: keep the open one in view.
  const tab = m.querySelector(`.man-tab[data-page="${page}"]`), row = tab?.parentElement;
  if (row && row.scrollWidth > row.clientWidth) {
    const r = row.getBoundingClientRect(), t = tab.getBoundingClientRect();
    row.scrollTo({ left: row.scrollLeft + t.left - r.left - (r.width - t.width) / 2 });
  }
}
export function stepManual(dir) {
  const i = PAGES.findIndex(([k]) => k === document.querySelector('.manual')?.dataset.page);
  const next = PAGES[i + dir]; if (next) showManualPage(next[0]);
}
