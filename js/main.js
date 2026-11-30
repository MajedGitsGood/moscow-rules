// App shell for v2: screens, the war-room map, HUD panels, turn flow, hot-seat, persistence.
// The engine owns the rules; this file owns who is at the desk and what they may see.
import {
  newGame, placeAgents, validatePlacement, submitOrders, validateOrders, resolveWeek, viewFor, revealAll,
  addJournal, rescore, legalOrders, ordersPerWeek, executeAgent, surrender, describeOrder, setStance, trapWhen, FEEDABLE,
} from './engine.js';
import { SIDES, other, SIDE_LABEL, ARCHETYPES, ARCHETYPE_KEYS, RULES, HOME, LANDMARK } from './world.js';
import { randomSeed } from './rng.js';
import { voiceMorning, shownText } from './voices.js';
import { claudeOrders, claudePlacement } from './controllers/claude.js';
import { heuristicOrders, heuristicPlacement } from './controllers/heuristic.js';
import { checkLLM, llmStatus } from './llm.js';
import { mapBase, mapOverlay, mapLight, cityXY, tintCells, MAP_SIZE } from './ui/map.js';
import { playMorning } from './ui/replay.js';
import { portrait, SPYMASTER } from './ui/portraits.js';
import { ROLE_ICON, ORDER_ICON, UI_ICON, LANDMARK_ICON } from './ui/icons.js';
import { manualHTML, showManualPage, stepManual } from './ui/manual.js';
import { debriefHTML, journalHTML } from './ui/debrief.js';
import { analyze } from './analysis.js';
import { lexHTML, lex, lexMode, setLexMode, gameName, label, crest } from './lexicon.js';

const SAVE = 'mr-save-v2';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const roleLabel = (k) => ARCHETYPES[k]?.label || 'Unknown';
const ORDER_LABEL_SMILEY = { move: 'Move', surveil: 'Surveil', lielow: 'Lie low', prepare: 'Prepare strike', strike: 'Strike', trap: 'Set trap', approach: 'Approach', vet: 'Vet', feed: 'Feed', lie: 'Choose lie' };
const ORDER_LABEL_PLAIN = { approach: 'Recruit', vet: 'Check loyalty', feed: 'Fake order', prepare: 'Plan attack', strike: 'Attack', lie: 'Choose their lie' };
// Order names follow the vocabulary mode (Smiley mode keeps the trade's own words).
const ORDER_LABEL = new Proxy(ORDER_LABEL_SMILEY, { get: (o, k) => (lexMode() === 'smiley' ? o[k] : ORDER_LABEL_PLAIN[k] || o[k]) });
const ORDER_HINT = {
  move: 'Any city, arriving tomorrow. Everyone sees the move.',
  surveil: 'Report on this city. Lamplighters learn every role.',
  lielow: "Disappear for a week. Can't be found or reported on.",
  prepare: 'Study a target, so you can strike next week (next week only). Leaves footprints.',
  strike: 'Kill the target. Fails, fatally, if they have a trap here.',
  trap: 'Catches anyone who strikes here next week, one night only. Loud while it is set up.',
  trapTonight: 'Ferrets: catches anyone who strikes here tonight, one night only.',
  approach: 'One of three pitches needed to turn them; two Talent-spotters can pitch together. Unseen: looks like doing nothing.',
  vet: 'Find out if one of ours here is working for them.',
  feed: 'Give a fake order. They do nothing this week, but a mole (them, or one beside them) passes it on as real.',
  lie: 'Decide what this source tells their masters this week.',
};


let app = null;
// app = { game, mode, screen, active, queued:{side:[]}, notes:{side:{roles:{},trust:{}}}, sel:{city, agent}, pick, setup:{side:{id:city}}, panel }

// ---------- persistence ----------
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(app)); } catch {} };
const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } };
const clearSave = () => { try { localStorage.removeItem(SAVE); } catch {} };
const humanSides = () => (app.mode === 'hotseat' ? SIDES : ['control']);
const isHuman = (side) => humanSides().includes(side);

// ---------- flow ----------
// The KGB plans while you do. Orders are simultaneous and placement is blind, so its view never depends
// on yours: its placement starts as the game is created, and each week's orders start at the morning.
// End Week then usually finds them ready. Anything you do that it could see first (executing one of your
// own agents) changes the key, and End Week asks again.
let ahead = null, aheadPlacement = null;
const aheadKey = (g) => `${g.seed}:${g.week}:${Object.values(g.agents).filter((a) => a.alive).length}`;
function prefetchKarla() {
  const g = app?.game;
  if (!g || app.mode !== 'claude' || g.phase === 'over' || !g.placed.karla || g.pending.karla) return;
  const key = aheadKey(g);
  if (ahead?.key !== key) ahead = { key, promise: claudeOrders(g, 'karla', viewFor(g, 'karla')) };
}
function karlaOrders(g, side) {
  const p = ahead?.key === aheadKey(g) ? ahead.promise : claudeOrders(g, side, viewFor(g, side));
  ahead = null;
  return p;
}

function startNew(mode, size = 10) {
  const game = newGame(randomSeed(), { size });
  app = {
    game, mode, screen: 'setup', active: 'control',
    queued: { control: [], karla: [] },
    notes: { control: { roles: {}, trust: {} }, karla: { roles: {}, trust: {} } },
    sel: { city: null, agent: null }, pick: null, setup: {}, traffic: true,
  };
  app.setup.control = {};
  app.setupSel = Object.values(game.agents).find((a) => a.side === 'control').id;
  ahead = null;
  aheadPlacement = mode === 'claude' ? { seed: game.seed, promise: claudePlacement(game, 'karla', viewFor(game, 'karla')) } : null;
  track(`game-started-${mode}`, { size });
  save(); render();
}

async function confirmPlacement() {
  const side = app.active, g = app.game;
  placeAgents(g, side, app.setup[side]);
  const opp = other(side);
  if (!g.placed[opp]) {
    if (isHuman(opp)) { app.active = opp; app.setup[opp] = {}; app.setupSel = Object.values(g.agents).find((a) => a.side === opp).id; app.screen = 'handoff'; save(); render(); return; }
    busy('Moscow Centre is placing its networks');
    const v = viewFor(g, opp);
    const r = app.mode === 'claude' ? await (aheadPlacement?.seed === g.seed ? aheadPlacement.promise : claudePlacement(g, opp, v)) : { placement: heuristicPlacement(v, g.seed) };
    aheadPlacement = null;
    placeAgents(g, opp, r.placement);
    if (r.journal) addJournal(g, opp, r.journal);
  }
  await morning();
}

async function morning() {
  const g = app.game;
  // Hot-seat waits for both sides' voices behind the handoff screen; one player gets the map at once
  // and the voices land in the reports while the morning plays out.
  if (app.mode === 'hotseat') {
    busy(label('The morning traffic is coming in', 'The morning reports are coming in'));
    for (const side of humanSides()) await voiceMorning(g, side);
  }
  app.active = 'control';
  app.sel = { city: null, agent: null }; app.pick = null;
  app.tab = 'traffic'; app.stationCity = null; app.traffic = true; // each morning opens on the new traffic
  app.screen = app.mode === 'hotseat' ? 'handoff' : 'play';
  app.fresh = true;
  save(); render();
  if (app.mode !== 'hotseat') voiceMorning(g, 'control').then(() => { applyVoices(g); save(); });
  prefetchKarla();
}
// Put freshly voiced reports into the panel without re-rendering (which would cut the morning short).
function applyVoices(g) {
  if (app?.game !== g) return;
  for (const m of g.inbox.control.filter((x) => x.week === g.week && x.voiced)) {
    const p = document.querySelector(`.msg[data-mid="${m.id}"] p`);
    if (p) p.innerHTML = lexHTML(esc(shownText(g, m)));
  }
}

let ending = false; // a second tap on End during the dusk fade must not run the week twice
async function endWeek() {
  if (ending) return;
  ending = true;
  try { await runWeek(); } finally { ending = false; }
}

async function runWeek() {
  const g = app.game, side = app.active;
  app.whyFor = null;
  const orders = app.queued[side];
  const errors = validateOrders(g, side, orders);
  if (errors.length) { toast(errors[0]); return; }
  submitOrders(g, side, orders);
  app.queued[side] = [];
  await dusk();
  const opp = other(side);
  if (!g.pending[opp]) {
    if (isHuman(opp)) { app.active = opp; app.screen = 'handoff'; app.sel = { city: null, agent: null }; app.pick = null; app.tab = 'traffic'; app.stationCity = null; save(); render(); return; }
    busy("Moscow Centre's networks are at work"); // the wait is the night's work, not Karla reading
    const v = viewFor(g, opp);
    const r = app.mode === 'claude' ? await karlaOrders(g, opp) : { orders: heuristicOrders(g, v, g.seed), executions: [] };
    // Never fall back silently: if Claude couldn't play Karla this week, say so until it can again.
    if (app.mode === 'claude') {
      const was = app.karlaDown;
      app.karlaDown = r.via === 'bot' ? (r.error || 'Claude unavailable') : null;
      if (app.karlaDown && !was) track('claude-offline', { why: app.karlaDown });
      if (app.karlaDown && !was) setTimeout(() => toast(/refresh/i.test(app.karlaDown) ? `${app.karlaDown} The offline bot played this week.` : /refus/i.test(app.karlaDown) ? 'Claude declined to play Karla this week, so the offline bot did. Claude is asked again next week.' : `Karla lost his line to Claude (${app.karlaDown}). The offline bot played this week; Claude will be tried again each week.`, 8000), 600);
      if (!app.karlaDown && was) setTimeout(() => toast('Karla is back on Claude.'), 600);
    }
    if (r.journal) addJournal(g, opp, r.journal);
    if (r.resign) { surrender(g, opp); setTimeout(() => toast(`${SIDE_LABEL[opp]} has resigned.`, 6000), 300); app.screen = 'debrief'; save(); render(); return; }
    for (const id of r.executions || []) { try { executeAgent(g, opp, id); } catch {} }
    for (const x of r.stances || []) { try { setStance(g, opp, x.id, x.stance); } catch {} }
    if (g.phase === 'over') { app.screen = 'debrief'; save(); render(); return; }
    submitOrders(g, opp, r.orders.filter((o) => g.agents[o.agentId].alive));
  }
  busy('The night passes');
  await new Promise((res) => setTimeout(res, typingMs('The night passes') + 500)); // let it finish typing, then hold a beat
  app.prevPos = Object.fromEntries(Object.values(g.agents).map((a) => [a.id, a.city])); // for the morning replay
  resolveWeek(g);
  if (g.phase === 'over') { app.screen = 'debrief'; save(); render(); return; }
  await morning();
}

// The light goes down on the map as the orders go out.
async function dusk() {
  const st = $('.stage');
  if (!st || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  st.classList.add('dusk');
  await new Promise((res) => setTimeout(res, 700));
}

// ---------- render ----------
let baseKey = null, baseSvg = '';
// Usage counts (js/telemetry.js; does nothing until configured). Event names carry the mode because
// GoatCounter counts names only.
const track = (event, props) => { try { window.track?.(event, props); } catch {} };
function trackEnd() {
  if (!app || app.screen !== 'debrief' || app.endTracked) return;
  app.endTracked = true;
  const w = app.game.outcome?.winner, sur = app.game.surrendered;
  const result = app.mode === 'hotseat' ? 'finished' : sur === 'control' ? 'surrendered' : w === 'control' ? 'won' : w ? 'lost' : 'drawn';
  track(`game-${result}-${app.mode}`, { week: app.game.week });
  save();
}

function render() {
  const root = $('#app');
  document.title = gameName();
  if (!app) { root.innerHTML = lexHTML(titleScreen()); return; }
  // Selecting a new city, however it happened, opens its Station tab.
  if (app.sel?.city && app.sel.city !== app.stationCity) { app.tab = 'station'; app.traffic = true; }
  if (app.sel) app.stationCity = app.sel.city;
  const screens = { setup: playScreen, play: playScreen, handoff: handoffScreen, busy: busyScreen, debrief: debriefScreen };
  // On the map screens, redraw only what changes (the tokens layer and the panels): the map itself is
  // ~750 KB of SVG, and rebuilding it on every tap is what made phones feel slow.
  const stage = (app.screen === 'play' || app.screen === 'setup') && root.querySelector(':scope > .stage');
  if (stage && stage.dataset.key === stageKey()) patchStage(stage, lexHTML(playScreen({ lite: true })));
  else root.innerHTML = lexHTML((screens[app.screen] || playScreen)());
  trackEnd();
  if (app.screen === 'play') {
    const v = viewFor(app.game, app.active);
    tintCells(root, v); placePop(); applyNavFocus(); $('#why-in')?.focus();
    if ($('.stage.replay')) { (app.replayed ||= {})[app.active] = app.game.week; playMorning(root, { prev: app.prevPos, inbox: v.inbox, week: app.game.week, view: v }); }
  }
  if (app.screen === 'setup') tintCells(root, setupView());
}
function busy(text) { app.screen = 'busy'; app.busyText = text; render(); }

function base(g) {
  const key = g.cities.join();
  if (key !== baseKey) { baseKey = key; baseSvg = mapBase(g.cities); }
  return baseSvg;
}

// What we know of an agent's role. Ours and our sources: certain. Theirs: a Lamplighter's report is
// certain (only loyal Lamplighters ever report roles, so it is never a lie) and fills in by itself;
// otherwise the player's own guess, shown as a guess.
function roleInfo(side) {
  return (a) => {
    if (a.side === side || a.asset || (a.turnedBy === side && a.side !== side)) return { role: a.archetype, sure: true };
    const rep = app.game.intel[side]?.[a.id]?.roles?.at(-1);
    if (rep) return { role: rep.archetype, sure: true, source: rep };
    const guess = app.notes[side].roles[a.id];
    return { role: guess || null, sure: false };
  };
}
const roleOf = (side) => (a) => roleInfo(side)(a).role;
const roleTag = (ri, cls = '') => ri.role ? `<span class="rtag r-${ri.role} ${ri.sure ? 'sure' : 'guess'} ${cls}" title="${roleLabel(ri.role)}${ri.sure ? '' : ' (your guess)'}">${ROLE_ICON[ri.role]}</span>` : `<span class="rtag unknown ${cls}" title="Role unknown">${ROLE_ICON.unknown}</span>`;

// ----- title -----
// Karla holds a gold lighter on the title screen (portraits.js): the hidden switch into le Carré's vocabulary.

// Title-screen choices, remembered between visits.
const PREFS = 'mr-prefs';
let prefs = (() => { try { return { players: '1', size: '10', ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { players: '1', size: '10' }; } })();
// A row of choices; `lead` is an icon naming the row, so the buttons themselves stay one word or one glyph.
const seg = (key, opts, { lead = '', name = '', cls = '' } = {}) => `<div class="seg ${lead ? 'has-lead' : ''} ${cls}" role="radiogroup" aria-label="${name}">${lead ? `<span class="seg-lead" title="${name}">${lead}</span>` : ''}${opts.map(([v, label, tip]) => `<button role="radio" aria-checked="${prefs[key] === v}" class="${prefs[key] === v ? 'on' : ''}" data-act="pref" data-key="${key}" data-val="${v}" ${tip ? `title="${tip}" aria-label="${tip}"` : ''}>${label}</button>`).join('')}</div>`;
const PERSON = '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.6-4.4 3.3-6.8 7-6.8s6.4 2.4 7 6.8z"/></svg>';
const PERSONS = '<svg class="ico wide" viewBox="0 0 36 24" fill="currentColor" aria-hidden="true"><circle cx="11" cy="8" r="3.6"/><path d="M4 20c.6-4.4 3.3-6.8 7-6.8s6.4 2.4 7 6.8z"/><circle cx="25" cy="8" r="3.6"/><path d="M18 20c.6-4.4 3.3-6.8 7-6.8s6.4 2.4 7 6.8z"/></svg>';

function titleScreen() {
  const saved = load();
  const st = llmStatus();
  return `<div class="title">
    <div class="title-figs"><div class="fig control">${SPYMASTER.control}<span>Control</span></div><div class="fig karla">${lexMode() === 'smiley' ? SPYMASTER.karla.replace('class="lighter-g"', 'class="lighter-g lit"') : SPYMASTER.karla}<span>Karla</span></div></div>
    <div class="title-text">
      <h1 class="${lexMode() === 'smiley' ? 'two-line' : ''}">${gameName().toUpperCase().split(' ').join('<br>')}</h1>
      <p class="tagline">Your best agent may already be theirs.</p>
      <div class="setup-opts">
        ${seg('players', [['1', PERSON, `One player, against ${label('Karla', 'Claude')}`], ['2', PERSONS, 'Two players on one device']], { name: 'Players' })}
        ${seg('size', [['6', '6', '6 agents a side'], ['8', '8', '8 agents a side'], ['10', '10', '10 agents a side']], { lead: 'Agents', name: 'Agents a side', cls: 'seg-size' })}
      </div>
      ${prefs.players === '2' ? '<small class="opt-note">Hot-seat: pass the device between turns</small>' : !st.llm ? '<small class="opt-note">Claude is offline: the bot will play</small>' : ''}
      <button class="btn gold begin" data-act="new">Begin</button>
      ${saved?.game?.version === 2 && saved.game.phase !== 'over' ? '<button class="btn ghost" data-act="continue">Continue the operation</button>' : ''}
    </div>
    <div id="toast" class="toast" hidden></div>
    <button class="link manual-link" data-act="manual">Field Manual</button>

  </div>`;
}

// ----- handoff / busy -----
function handoffScreen() {
  const side = app.active, setup = app.game.phase === 'setup';
  return `<div class="handoff ${side}">${SPYMASTER[side]}
    <div><div class="eyebrow">${side === 'control' ? 'Circus' : 'Moscow Centre'} · eyes only</div>
    <h1>${SIDE_LABEL[side]}'s desk</h1>
    <p>${setup ? 'Place your networks.' : `Week ${app.game.week}. The traffic is waiting.`} Make sure the other player isn't looking.</p>
    <button class="btn gold" data-act="take">I am ${SIDE_LABEL[side]}</button></div></div>`;
}
// The teleprinter types at a steady pace, one character every TYPE_MS, sized to fit the screen.
const TYPE_MS = 45;
const typingMs = (text) => lex(text || '').length * TYPE_MS;
function busyScreen() {
  const n = Math.max(1, lex(app.busyText || '').length);
  return `<div class="busy"><div class="teleprinter" style="--n:${n}; --ms:${n * TYPE_MS}ms"><span>${esc(app.busyText || '')}</span><i></i></div></div>`;
}

// ----- the play screen (setup and orders share the map) -----
// The fixed map depends only on the cities and on how it's framed (phones zoom in).
const stageKey = () => `${app.game.cities.join()}|${isPhone() ? PHONE_VIEW : 'full'}`;
// Swap a freshly rendered (lite) stage into the one on screen. The map is three stacked layers: the
// fixed chart (.map-base), the tokens (.map-top) and the desk light (.map-light). Only the tokens layer
// and what comes after the light (the panels) are replaced, so the costly chart is never repainted.
function patchStage(old, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  const neu = t.content.firstElementChild;
  old.className = neu.className;
  old.querySelector(':scope > .map-top').replaceWith(neu.querySelector(':scope > .map-top'));
  const light = old.querySelector(':scope > .map-light'), newLight = neu.querySelector(':scope > .map-light');
  while (light.nextSibling) light.nextSibling.remove();
  while (newLight.nextSibling) old.append(newLight.nextSibling);
}

// lite: leave out the map's fixed layers (coastlines, shading, the lamp), for patching a stage already on screen.
function playScreen({ lite = false } = {}) {
  const g = app.game, side = app.active;
  const setup = app.screen === 'setup';
  const v = setup ? setupView() : viewFor(g, side);
  const moveTargets = app.pick?.type === 'move' ? new Set(g.cities.filter((c) => c !== g.agents[app.pick.agentId].city)) : (setup && app.dragging ? new Set(g.cities) : null);
  const fresh = app.fresh && !setup; app.fresh = false;
  const replay = fresh && app.prevPos && app.replayed?.[side] !== g.week;
  const vb = isPhone() ? PHONE_VIEW : `0 0 ${MAP_SIZE.W} ${MAP_SIZE.H}`;
  return `<div class="stage ${fresh ? 'fresh' : ''} ${replay ? 'replay' : ''} ${side} ${setup ? 'is-setup' : ''} ${app.pick ? 'picking' : ''} ${!setup && app.traffic ? 'traffic-open' : ''}" data-key="${stageKey()}">
    <svg class="map map-base" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${lite ? '' : base(g)}</svg>
    <svg class="map map-top" viewBox="${vb}" preserveAspectRatio="xMidYMid meet"><g id="overlay">${mapOverlay({ view: v, selected: app.sel.city, orders: setup ? [] : app.queued[side], moveTargets, roleOf: roleInfo(side), trustOf: trustOf(side), numbers: null })}</g></svg>
    <svg class="map map-light" viewBox="${vb}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${lite ? '' : mapLight()}</svg>
    <div class="night"></div>
    ${hudTop(v, setup)}
    ${setup ? setupTray(v) : ''}
    ${!setup ? sidePanel(v) : ''}
    ${!setup && app.sel.agent ? orderPop(v) : ''}
    ${!setup ? queueStrip(v) + endTurn(v) : ''}
    ${app.pick?.type === 'move' ? `<div class="pick-hint">${pickHint()}<button class="btn small ghost" data-act="cancel-pick">Cancel</button></div>` : ''}
    <div id="toast" class="toast" hidden></div>
  </div>`;
}

// During setup the map shows our draft placement.
function setupView() {
  const g = app.game, side = app.active;
  const draft = app.setup[side] || {};
  const own = Object.values(g.agents).filter((a) => a.side === side).map((a) => ({ ...a, city: draft[a.id] || null }));
  return { side, cities: g.cities, own, enemies: [], traps: [], intel: {}, inbox: [] };
}

function hudTop(v, setup) {
  const side = app.active, g = app.game;
  const used = app.queued[side]?.length || 0;
  const pips = Array.from({ length: ordersPerWeek(app.game) }, (_, i) => `<i class="${i < used ? 'on' : ''}"></i>`).join('');
  const st = llmStatus();
  return `<header class="hud-top">
    <div class="plate who ${side}"><span class="crest">${crest(side)}</span><div><b>${SIDE_LABEL[side].toUpperCase()}</b><small>${side === 'control' ? 'The Circus, London' : 'Moscow Centre'}</small></div>
      ${setup ? '' : `<div class="tally"><span class="us" title="Our agents still alive">${v.score.ours}<small>ours</small></span><span class="them" title="Their agents still alive">${v.score.theirs}<small>theirs</small></span></div>`}</div>
    ${app.mode === 'claude' && app.karlaDown ? `<div class="plate karla-down" title="${esc(app.karlaDown)}"><b>OFFLINE KARLA</b><small>${/refresh/i.test(app.karlaDown) ? 'Game updated · refresh the page' : /refus/i.test(app.karlaDown) ? 'Claude declined last week · the bot played' : 'Claude unreachable · the bot is playing'}</small></div>` : ''}
    <div class="plate week">${setup ? '<b>PLACE YOUR NETWORKS</b><small>Pick an agent, then a city · three per city</small>' : `<b>WEEK ${Math.min(g.week, RULES.weeks)} <span>/ ${RULES.weeks}</span></b><div class="pips" title="Orders this week">${pips}<small>${ordersPerWeek(app.game) - used} orders left</small></div>${app.prevPos ? `<button class="icon-btn replay-btn" data-act="replay" title="Replay last night">${UI_ICON.replay}</button>` : ''}`}</div>
    <div class="plate tools">
      ${setup ? '' : `<button class="icon-btn ${app.traffic ? 'on' : ''}" data-act="traffic" title="Traffic">${UI_ICON.traffic}</button>`}
      <button class="icon-btn" data-act="manual" title="Field Manual">${UI_ICON.book}</button>
      <span class="tools-gap"></span>
      ${isHuman(side) && !setup ? `<button class="icon-btn surrender-btn" data-act="surrender" title="Surrender (the other side wins)">${UI_ICON.flag}</button>` : ''}
      <button class="icon-btn" data-act="quit" title="Leave game (deletes it)">${UI_ICON.door}</button>
      <span class="llm ${st.llm ? 'on' : ''}" title="${esc(st.reason || 'Claude is on')}"></span>
      <button class="icon-btn menu-btn ${app.menu ? 'on' : ''}" data-act="menu" title="Menu" aria-expanded="${!!app.menu}">${UI_ICON.menu}</button>
      ${app.menu ? `<div class="hud-menu" role="menu">
        <button role="menuitem" data-act="manual">${UI_ICON.book}<span>Field Manual</span></button>
        ${isHuman(side) && !setup ? `<button role="menuitem" class="danger" data-act="surrender">${UI_ICON.flag}<span>Surrender</span></button>` : ''}
        <button role="menuitem" class="danger" data-act="quit">${UI_ICON.door}<span>Abandon game</span></button>
      </div>` : ''}
    </div>
  </header>`;
}

// ----- setup -----
function setupTray(v) {
  const draft = app.setup[app.active] || {};
  const errs = validatePlacement(app.game, app.active, draft);
  const unplaced = v.own.filter((a) => !draft[a.id]);
  return `<div class="tray">
    <div class="tray-cards">${v.own.map((a) => `<div class="tcard ${draft[a.id] ? 'placed' : ''} ${app.setupSel === a.id ? 'sel' : ''}" data-drag="${a.id}">
        ${portrait(a, { size: 40 })}<div><b>${esc(a.name)}</b><span class="role">${ROLE_ICON[a.archetype]}${roleLabel(a.archetype)}</span><em>${draft[a.id] || '—'}</em></div></div>`).join('')}</div>
    <div class="tray-actions">
      <button class="btn" data-act="shuffle">${UI_ICON.shuffle} Shuffle</button>
      <button class="btn gold" data-act="place" ${errs.length ? 'disabled' : ''}>${unplaced.length ? `${unplaced.length} to place` : 'Deploy'}</button>
    </div>
  </div>`;
}

// ----- city panel: everyone in the selected city -----
// ----- the Station tab: everyone in the selected city -----
function stationView(v) {
  const c = app.sel.city, side = v.side;
  if (!c) return `<p class="empty station-empty">Pick a city on the map to see who is there.</p>`;
  const ours = v.own.filter((a) => a.alive && a.city === c);
  const theirs = v.enemies.filter((a) => a.alive && a.city === c);
  const trap = v.traps.find((t) => t.city === c);
  const row = (a) => {
    const mine = a.side === side;
    const ri = roleInfo(side)(a);
    const q = app.queued[side].find((o) => o.agentId === a.id);
    const target = app.pick?.targets?.includes(a.id);
    return `<button class="cp-row ${mine ? 'mine' : a.asset ? 'asset' : 'theirs'} ${app.sel.agent === a.id ? 'sel' : ''} ${target ? 'targetable' : ''}" data-act="${target ? 'target' : 'pick-agent'}" data-agent="${a.id}">
      ${portrait(a, { size: 38 })}<span class="cp-id"><b>${esc(a.first)} ${esc(a.name)}</b><small class="${ri.role ? `r-${ri.role}` : ''}">${ri.role ? `${roleLabel(ri.role)}${ri.sure ? '' : '?'}` : 'Unknown'}${a.asset ? ' · our source' : ''}${mine && trustOf(side)(a) !== 'trusted' ? ` <em class="tchip t-${trustOf(side)(a)}">${TRUST[trustOf(side)(a)].label}</em>` : ''}</small></span>
      ${roleTag(ri, 'cp-role')}
      ${q ? `<span class="cp-q" title="${esc(describeOrder(q, app.game))}">${ORDER_ICON[q.type]}</span>` : ''}</button>`;
  };
  return `<div class="stn">
    <div class="cp-head"><div class="cp-landmark">${LANDMARK_ICON[LANDMARK[c]]}</div><div><h2>${c}</h2><small>${HOME[c] ? (HOME[c] === 'control' ? 'Home of the Circus' : 'Home of Moscow Centre') : 'Open city'}${trap ? ` · our trap catches ${trap.active ? 'this week' : 'next week'}` : ''}</small></div></div>
    <div class="cp-list">
      <h3 class="ours">Ours · ${ours.length}</h3>${ours.map(row).join('') || '<p class="empty">No one here.</p>'}
      <h3 class="theirs">Theirs · ${theirs.length}</h3>${theirs.map(row).join('') || '<p class="empty">No one here.</p>'}
    </div></div>`;
}

// ----- the order popover: beside the agent's row in the city panel (or its token) -----
function chip(text, cls = '') { return `<span class="chip ${cls}">${text}</span>`; }
const ROLE_PICKS = ['unknown', ...ARCHETYPE_KEYS];

function orderPop(v) {
  const g = app.game, side = v.side, a = g.agents[app.sel.agent];
  if (!a || !a.alive || app.pick?.type === 'move') return '';
  const mine = a.side === side, asset = !mine && a.turnedBy === side;
  const stance = asset ? (g.stance?.[a.id] || 'sabotage') : null;
  const q = app.queued[side].find((o) => o.agentId === a.id);
  const chips = [];
  if (q) chips.push(chip(`${ORDER_ICON[q.type]}${esc(describeOrder(q, g))}`, 'queued'));
  if (mine && a.prep) chips.push(chip(`${ORDER_ICON.prepare}Ready to strike ${esc(g.agents[a.prep.targetId].name)}, this week only`));
  if (!mine && v.approachProgress[a.id]) chips.push(chip(`${ORDER_ICON.approach}Pitched ${v.approachProgress[a.id]}/${RULES.approachesToTurn}`, 'good'));
  if (asset) chips.push(chip('Our source', 'good'));
  const head = `<div class="pop-head">${portrait(a, { size: 40 })}<div class="pop-id"><b>${esc(a.first)} ${esc(a.name)}</b><small>${a.city}</small></div>
    <button class="icon-btn" data-act="close-agent" title="Close">${UI_ICON.close}</button></div>`;
  // An enemy agent: no orders, just your notes on who they are.
  if (!mine && !asset) {
    const ri = roleInfo(side)(a);
    const guess = app.notes[side].roles[a.id] || 'unknown';
    const body = ri.sure
      ? `<div class="pop-known r-${ri.role}">${roleTag(ri)}<div><b>${roleLabel(ri.role)}</b><small>${esc(ri.source.source)}, week ${ri.source.week}</small></div></div>`
      : `<div class="pop-label">Your guess</div>
      <div class="role-picks">${ROLE_PICKS.map((k) => `<button class="rp ${k !== 'unknown' ? `r-${k}` : ''} ${guess === k ? 'on' : ''}" data-act="setrole" data-agent="${a.id}" data-role="${k}" title="${k === 'unknown' ? 'No idea yet' : roleLabel(k)}">${ROLE_ICON[k]}</button>`).join('')}</div>`;
    return `<div class="pop theirs" id="pop">${head}${body}
      ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}</div>`;
  }
  const legal = legalOrders(g, side, a.id);
  const full = app.queued[side].length >= ordersPerWeek(app.game) && !q;
  // Orders in two groups: what only this role can do (its special), and what everyone can do.
  const instantStrike = a.archetype === 'scalphunter';
  const isSpecial = (l, when) => ['surveil', 'approach', 'vet'].includes(l.type) || (l.type === 'strike' && instantStrike) || when === 'tonight';
  const btn = (l, when) => {
    const on = q?.type === l.type && (!when || trapWhen(q, g) === when);
    const label = when === 'tonight' ? 'Instant trap' : when ? 'Trap next week' : l.type === 'strike' && instantStrike ? 'Instant strike' : ORDER_LABEL[l.type];
    const hint = when === 'tonight' ? ORDER_HINT.trapTonight : ORDER_HINT[l.type];
    return `<button class="ob ${on ? 'on' : ''} ${app.pick?.type === l.type ? 'picking' : ''}" data-act="order" data-type="${l.type}" ${when ? `data-when="${when}"` : ''} ${full ? 'disabled' : ''} title="${esc(hint)}">${ORDER_ICON[l.type]}<span>${label}</span></button>`;
  };
  const all = legal.flatMap((l) => (l.when ? l.when.map((w) => [l, w]) : [[l, undefined]]));
  const special = all.filter(([l, w]) => isSpecial(l, w)).map(([l, w]) => btn(l, w)).join('');
  const common = all.filter(([l, w]) => !isSpecial(l, w)).map(([l, w]) => btn(l, w)).join('');
  const btns = mine
    ? `${special ? `<div class="og special r-${a.archetype}"><span class="og-label">${roleLabel(a.archetype)}</span><div class="obs">${special}</div></div>` : ''}<div class="og"><span class="og-label">Everyone</span><div class="obs">${common}</div></div>`
    : `<div class="obs">${common}${special}</div>`;
  let sub = '';
  if (app.pick?.targets && app.pick.agentId === a.id) {
    sub = `<div class="pop-label">${ORDER_LABEL[app.pick.type]}: who?</div><div class="targets">${app.pick.targets.map((id) => {
      const t = g.agents[id]; const ri = roleInfo(side)({ ...t, asset: t.turnedBy === side && t.side !== side });
      return `<button class="tg" data-act="target" data-agent="${id}">${portrait(t, { size: 38 })}<span>${esc(t.name)}</span>${ri.role ? roleTag(ri, 'tg-role') : ''}</button>`;
    }).join('')}</div>`;
  }
  if (app.pick?.type === 'feed' && app.pick.agentId === a.id) {
    // Every fake order this agent could really be given: it has to read as genuine.
    const fakes = legal.filter((l) => FEEDABLE.includes(l.type)).flatMap((l) => l.targets ? l.targets.map((t) => ({ type: l.type, targetId: t }))
      : l.cities ? l.cities.map((c) => ({ type: l.type, city: c })) : l.when ? l.when.map((w) => ({ type: l.type, when: w })) : [{ type: l.type }]);
    sub = `<div class="pop-label">The order ${esc(a.name)} will be told, and won't carry out</div>
      <div class="inline feed-row"><select id="feed-fake">${fakes.map((f) => `<option value='${esc(JSON.stringify(f))}'>${esc(describeOrder({ ...f, agentId: a.id }, g))}</option>`).join('')}</select><button class="btn small gold" data-act="feed-ok">Feed</button></div>`;
  }
  if (app.pick?.type === 'lie' && app.pick.agentId === a.id) {
    const colleagues = v.enemies.filter((x) => x.alive && x.id !== a.id);
    sub = `<div class="pop-label">What do they tell ${SIDE_LABEL[a.side]}?</div><div class="inline">
      <button class="btn small" data-act="lie-ok" data-kind="hide">All quiet</button>
      <button class="btn small" data-act="lie-ok" data-kind="alarm">False alarm</button>
      <span>Frame <select id="lie-target">${colleagues.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select><button class="btn small" data-act="lie-ok" data-kind="frame" ${colleagues.length ? '' : 'disabled'}>Frame</button></span></div>`;
  }
  if (app.pick?.type === 'execute' && app.pick.agentId === a.id) {
    sub = `<div class="inline danger">${SIDE_LABEL[other(side)]} scores either way; you'll learn the truth at the debrief. <button class="btn small red" data-act="execute-ok">Execute</button></div>`;
  }
  return `<div class="pop ${asset ? 'asset' : ''}" id="pop">${head}
    <div class="pop-role">${ROLE_ICON[a.archetype]}${asset ? `Their ${roleLabel(a.archetype)} · our source` : roleLabel(a.archetype)}
      ${q ? `<button class="link" data-act="unqueue">Cancel order</button>` : ''}</div>
    ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
    ${asset ? `<div class="pop-label">When ${SIDE_LABEL[a.side]} gives them orders</div><div class="stance"><button class="${stance !== 'obey' ? 'on' : ''}" data-act="stance" data-stance="sabotage" title="Their strikes, traps, approaches and vetting quietly fail">Let them fail</button><button class="${stance === 'obey' ? 'on' : ''}" data-act="stance" data-stance="obey" title="They carry out their orders, keeping their cover">Carry them out</button></div><div class="pop-label">Their report home this week</div>` : ''}
    ${btns}${sub}
    ${mine ? `<div class="verdict">${trustPicker(a, side)}${trustOf(side)(a) === 'mole' ? `<button class="btn small red" data-act="execute">${ORDER_ICON.execute}Execute</button>` : ''}</div>` : ''}</div>`;
}
// Keep the popover next to its token, inside the screen.
// Screen boxes, relative to the stage.
const stageBox = (el, stage) => { const r = el.getBoundingClientRect(); return { l: r.left - stage.left, t: r.top - stage.top, r: r.right - stage.left, b: r.bottom - stage.top }; };
const overlap = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

const isPhone = () => matchMedia('(max-width: 640px)').matches;
// On phones the map frames just the playing area (every city in the pool, with room for its tokens), so
// cities come out about 30% bigger. Its shape is --map-h in style.css (580 / 780 = .744).
const PHONE_VIEW = '60 60 780 580';
matchMedia('(max-width: 640px)').addEventListener('change', () => { if (app) render(); });
function placePop() {
  const pop = $('#pop'); if (!pop) return;
  if (isPhone()) { pop.style.left = pop.style.top = ''; return; } // a bottom sheet on phones (style.css)
  const tok = document.querySelector(`.cp-row[data-agent="${app.sel.agent}"]`) || document.querySelector(`.token[data-agent="${app.sel.agent}"]`);
  const stage = $('.stage').getBoundingClientRect();
  const r = tok ? tok.getBoundingClientRect() : { left: stage.width / 2, right: stage.width / 2, top: stage.height / 2, bottom: stage.height / 2 };
  const pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 14, top = 80;
  const side = $('.panel.traffic')?.getBoundingClientRect();
  const limitR = side ? side.left - stage.left - 4 : stage.width - 12;
  // Open away from the city (tokens sit to its left or right), else above or below the token.
  const city = tok?.closest('.city')?.querySelector('.medal')?.getBoundingClientRect();
  const awayLeft = tok?.classList.contains('cp-row') ? false : (city ? r.left < city.left : false);
  const cx = (r.left + r.right) / 2;
  const options = [
    awayLeft ? [r.left - pw - gap, (r.top + r.bottom) / 2 - ph / 2] : [r.right + gap, (r.top + r.bottom) / 2 - ph / 2],
    [cx - pw / 2, r.top - ph - gap],
    [cx - pw / 2, r.bottom + gap],
    awayLeft ? [r.right + gap, (r.top + r.bottom) / 2 - ph / 2] : [r.left - pw - gap, (r.top + r.bottom) / 2 - ph / 2],
    ...[r.left - pw - gap, r.right + gap].flatMap((px) => [[px, r.top], [px, r.bottom - ph], [px, top], [px, stage.height - 96 - ph]]),
  ];
  const sel = document.querySelector(`.city[data-city="${app.sel.city || app.game.agents[app.sel.agent]?.city}"]`);
  const cityBox = sel && stageBox(sel, stage);
  const fits = ([px, py]) => px >= 12 && px + pw <= limitR && py >= top && py + ph <= stage.height - 12
    && !(cityBox && overlap({ l: px, t: py, r: px + pw, b: py + ph }, cityBox) > 0);
  // Prefer a spot that covers no city (and not the city panel); failing that, one that leaves this city clear.
  const cityBoxes = [...document.querySelectorAll('.city')].map((e) => stageBox(e, stage));
  const clear = (o) => fits(o) && !cityBoxes.some((b) => overlap({ l: o[0], t: o[1], r: o[0] + pw, b: o[1] + ph }, b) > 0);
  // If the spots beside the anchor all cover a city, search the map for the clear spot nearest to it.
  let pick = options.find(clear);
  if (!pick) {
    const ax = (r.left + r.right) / 2, ay = (r.top + r.bottom) / 2, grid = [];
    for (let gx = 12; gx + pw <= limitR; gx += 24) for (let gy = top; gy + ph <= stage.height - 12; gy += 24) grid.push([gx, gy]);
    pick = grid.filter(clear).sort((p, q) => Math.hypot(p[0] + pw / 2 - ax, p[1] + ph / 2 - ay) - Math.hypot(q[0] + pw / 2 - ax, q[1] + ph / 2 - ay))[0];
  }
  let [x, y] = pick || options.find(fits) || options[0];
  x = Math.max(12, Math.min(x, limitR - pw)); y = Math.max(top, Math.min(y, stage.height - ph - 12));
  pop.style.left = `${x}px`; pop.style.top = `${y}px`;
}
function pickHint() {
  const p = app.pick, a = app.game.agents[p.agentId];
  return p.type === 'move' ? `Where does ${a.name} go? Click a city.` : '';
}

// ----- right panel: traffic and notebook -----
function sidePanel(v) {
  const tab = { notes: 'theirs' }[app.tab] || app.tab || 'traffic';
  const t = (k, label) => `<button class="${tab === k ? 'on' : ''} tab-${k}" data-act="tab" data-tab="${k}">${label}</button>`;
  const body = { station: stationView, ours: oursList, theirs: theirsList }[tab] || traffic;
  // Closed, it is hidden on wide screens; on phones it folds down to its tabs (a bottom sheet).
  return `<aside class="panel traffic ${app.traffic ? '' : 'shut'}">
    <button class="sheet-grip" data-act="traffic" aria-label="${app.traffic ? 'Fold the panel down' : 'Open the panel'}"><i></i></button>
    <div class="tabs">${t('traffic', 'Traffic')}${t('station', label('Station', 'City'))}${t('ours', 'Ours')}${t('theirs', 'Theirs')}</div>
    <div class="tp-body">${body(v)}</div></aside>`;
}
function traffic(v) {
  const now = v.inbox.filter((m) => m.week === v.week);
  const earlier = v.inbox.filter((m) => m.week < v.week).reverse();
  const msg = (m) => {
    const a = m.from ? app.game.agents[m.from] : null;
    const who = a ? `${a.first} ${a.name}` : label('Station', 'HQ');
    const tag = !a ? label('Station', 'Headquarters') : a.side === v.side ? roleLabel(a.archetype) : 'Source inside their network';
    return `<article class="msg ${m.kind} ${m.tone || ''}" data-mid="${m.id}" data-act="goto" data-city="${m.city || ''}">
      <div class="msg-who">${a ? portrait(a, { size: 34 }) : `<span class="station">${UI_ICON.traffic}</span>`}<div><b>${esc(who)}</b><small>${esc(tag)}${m.city ? ` · ${m.city}` : ''}</small></div><em>wk ${m.week}</em></div>
      <p>${esc(shownText(app.game, m))}</p></article>`;
  };
  const group = (title, list, cls) => list.length ? `<h3 class="${cls}">${title}</h3>${list.map(msg).join('')}` : '';
  return `${group('What happened', now.filter((m) => m.kind === 'event' || m.kind === 'briefing'), 'h-event')}
    ${group('From our sources inside', now.filter((m) => m.kind === 'source'), 'h-source')}
    ${group('Reports from our people', now.filter((m) => m.kind === 'report'), 'h-report')}
    ${now.length ? '' : '<p class="empty">A quiet night. Nothing came in.</p>'}
    ${earlier.length ? `<details><summary>Earlier traffic</summary>${earlier.map(msg).join('')}</details>` : ''}
    ${pastOrders(v)}`;
}
// Your own orders from the weeks gone by, with the reasons you gave: kept apart from the reports, and
// folded away until you want them. Only your side's orders, newest week first.
function pastOrders(v) {
  const g = app.game, log = g.orderLog.filter((o) => o.side === v.side && o.week < v.week);
  if (!log.length) return '';
  const weeks = [...new Set(log.map((o) => o.week))].sort((a, b) => b - a);
  // Where the order was given: logged since v1.2.3; for older saves, where the agent ended the week before
  // (in week 1 that's only knowable if they didn't move).
  const origin = (o, a) => o.from || (o.week > 1 ? a.history.find((h) => h.week === o.week - 1)?.city : o.type !== 'move' ? a.history.find((h) => h.week === 1)?.city : null);
  const row = (o) => {
    const a = g.agents[o.agentId], from = origin(o, a);
    const where = from ? `<em class="po-city">${o.type === 'move' ? `${esc(from)} → ${esc(o.city)}` : esc(from)}</em>` : '';
    return `<div class="po-row">${portrait(a, { size: 26, mood: a.alive ? null : 'dead' })}<div><b>${esc(a.name)}</b>${where}<span>${ORDER_ICON[o.type] || ''}${esc(describeOrder(o, g))}</span>${o.why ? `<i>${esc(o.why)}</i>` : ''}</div></div>`;
  };
  return `<details class="past-orders"><summary>Your orders so far</summary>${weeks.map((w) => `<div class="po-week"><h4>Week ${w}</h4>${log.filter((o) => o.week === w).map(row).join('')}</div>`).join('')}</details>`;
}

// Your own verdict on each of your agents. Shown on their tokens so you don't have to remember.
const TRUST = { trusted: { label: 'Trusted', mark: '' }, suspect: { label: 'Suspect', mark: '?' }, mole: { label: 'Mole', mark: 'M' } };
const trustOf = (side) => (a) => (a.side === side ? app.notes[side].trust[a.id] || 'trusted' : null);
const trustPicker = (a, side) => `<div class="trust3" role="group" aria-label="Your verdict on ${esc(a.name)}">${Object.entries(TRUST).map(([k, t]) =>
  `<button class="t-${k} ${trustOf(side)(a) === k ? 'on' : ''}" data-act="trust" data-agent="${a.id}" data-trust="${k}">${t.label}</button>`).join('')}</div>`;

function theirsList(v) {
  const side = v.side, notes = app.notes[side];
  const rows = v.enemies.slice().sort((a, b) => b.alive - a.alive).map((e) => {
    const ri = roleInfo(side)(e);
    const guess = notes.roles[e.id] || 'unknown';
    return `<div class="nb-row ${e.alive ? '' : 'dead'}"><button class="nb-who" data-act="select" data-agent="${e.id}">${portrait(e, { size: 30, mood: e.alive ? null : 'dead' })}<span><b>${esc(e.name)}</b><small>${e.alive ? e.city : 'dead'}${e.asset ? ' · our source' : ''}</small></span></button>
      <div class="role-picks small">${ri.sure ? `${roleTag(ri)}<span class="nb-known r-${ri.role}">${roleLabel(ri.role)}</span>` : ROLE_PICKS.map((k) => `<button class="rp ${k !== 'unknown' ? `r-${k}` : ''} ${guess === k ? 'on' : ''}" data-act="setrole" data-agent="${e.id}" data-role="${k}" title="${k === 'unknown' ? 'No idea yet' : roleLabel(k)}">${ROLE_ICON[k]}</button>`).join('')}</div></div>`;
  }).join('');
  return `<div class="nb">${rows}</div><p class="empty">Roles your Lamplighters report fill in by themselves. Your guesses show dashed.</p>`;
}
function oursList(v) {
  const side = v.side;
  const rows = v.own.slice().sort((a, b) => b.alive - a.alive).map((a) => `<div class="nb-row ${a.alive ? '' : 'dead'} trust-${trustOf(side)(a)}"><button class="nb-who" data-act="select" data-agent="${a.id}">${portrait(a, { size: 30, mood: a.alive ? null : 'dead' })}<span><b>${esc(a.name)}</b><small>${roleTag({ role: a.archetype, sure: true }, 'mini')}${a.alive ? a.city : esc(a.eliminated?.how || 'lost')}</small></span></button>
      ${a.alive ? trustPicker(a, side) : ''}</div>`).join('');
  return `<div class="nb">${rows}</div><p class="empty">Suspects and moles are marked on the map.</p>`;
}

// The week's orders, always visible: click one to revisit the agent, ✕ to cancel it.
function queueStrip(v) {
  const g = app.game, q = app.queued[v.side];
  const slot = (o, i) => {
    if (!o) return `<div class="qslot empty"><span>${i + 1}</span></div>`;
    const a = g.agents[o.agentId];
    const ask = app.whyFor === a.id ? `<div class="why-ask"><input id="why-in" maxlength="${WHY_MAX}" autocomplete="off" placeholder="Why? One line, optional" value="${esc(o.why || '')}"><small>Enter to keep · for the debrief</small></div>` : '';
    return `<div class="qslot ${app.sel.agent === a.id ? 'sel' : ''} ${o.why ? 'has-why' : ''}">${ask}<button class="qbody" data-act="why" data-agent="${a.id}" title="${esc(`${a.first} ${a.name}: ${describeOrder(o, g)}${o.why ? `\nWhy: ${o.why}` : ''}`)}">${portrait(a, { size: 30 })}<span class="qtxt"><b>${esc(a.name)}</b><small>${ORDER_ICON[o.type]}${esc(describeOrder(o, g))}</small>${o.why ? `<i class="qwhy">${esc(o.why)}</i>` : ''}</span></button><button class="qx" data-act="unqueue-id" data-agent="${a.id}" title="Cancel this order">${UI_ICON.close}</button></div>`;
  };
  const slots = Array.from({ length: ordersPerWeek(app.game) }, (_, i) => slot(q[i], i)).join('');
  return `<div class="queue" style="--n:${ordersPerWeek(app.game)}">${slots}</div>`;
}

function endTurn() {
  const n = app.queued[app.active].length;
  return `<button class="end-turn" data-act="end">${n ? `Send ${n} order${n > 1 ? 's' : ''}` : 'End week'}<small>${n ? 'and wait for the night' : 'no orders this week'}</small></button>`;
}

// ----- debrief -----
let analyzing = false;
function debriefScreen() {
  // The analyst runs once per game; the page shows the facts at once and the story when it's ready.
  // A story saved in the older shape (pivotal without an exchange) is redone.
  if (app.story && (!('receiver' in (app.story.pivotal || {})) || !(app.story.play || app.story.lessons))) app.story = null;
  // A game finished under the old scoring is re-scored, and its story rewritten to match.
  if (app.game.outcome && !('recruited' in app.game.outcome.score.control)) { rescore(app.game); app.story = null; save(); }
  if (!app.story && !analyzing) {
    analyzing = true;
    const mine = app; // the player may leave or start another game before this lands
    analyze(app.game).then((story) => { analyzing = false; if (app !== mine) return; app.story = story; save(); if (app.screen === 'debrief') render(); });
  }
  if (!app.story) return analystsScreen();
  // The reveal plays once: a quiet win for Control, a dooming loss, or a neutral close (hot-seat, draws).
  const o = app.game.outcome;
  const mood = app.mode === 'hotseat' || !o.winner ? 'even' : o.winner === 'control' ? 'win' : 'lose';
  const html = debriefHTML(app.game, app.story, { mood, reveal: !app.revealed });
  if (!app.revealed) { app.revealed = true; save(); }
  return html;
}

// While Claude writes the after-action report: a quiet waiting room, not a half-built page.
function analystsScreen() {
  const lines = ['Pulling the files', 'Reading the night traffic', 'Working out who was really whose', 'Weighing the lies against the losses', 'Typing up the report'];
  return `<div class="analysts" role="status" aria-live="polite">
    <svg class="an-folder" viewBox="0 0 64 48" aria-hidden="true"><path d="M4 8h20l5 5h31v31H4z"/><path class="an-sheet" d="M12 4h34v30H12z"/><path d="M4 16h56v28H4z"/><path class="an-tab" d="M24 26h16"/></svg>
    <p class="an-head">After-action report</p>
    <p class="an-lines">${lines.map((l, i) => `<span style="--i:${i}">${l}</span>`).join('')}</p>
    <div class="an-bar"><i></i></div>
  </div>`;
}

// ---------- interaction ----------

const WHY_MAX = 90;
function queue(order) {
  const side = app.active;
  const prev = app.queued[side].find((o) => o.agentId === order.agentId);
  if (prev?.why) order.why = prev.why;
  app.queued[side] = app.queued[side].filter((o) => o.agentId !== order.agentId);
  app.queued[side].push(order);
  app.whyFor = isPhone() ? null : order.agentId; // ask for the reason now, while it's fresh (not on phones: typing breaks the flow)
  app.pick = null;
  app.sel = { city: app.game.agents[order.agentId].city, agent: null };
  save(); render();
}
function toast(text, ms = 2600) {
  const t = $('#toast'); if (!t) return;
  t.textContent = lex(text); t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, ms);
}

function onAct(el, ev) {
  const act = el.dataset.act, g = app?.game, side = app?.active;
  switch (act) {
    case 'smiley': {
      const on = lexMode() !== 'smiley';
      setLexMode(on ? 'smiley' : 'plain');
      render();
      if (on) toast('Smiley mode. Control, Karla and the Circus, in le Carré\'s own words.', 4200);
      else toast('Plain language: MI6, the KGB and their agents.', 3200);
      return;
    }
    case 'pref': { prefs[el.dataset.key] = el.dataset.val; try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch {} return render(); }
    case 'new': return startNew(prefs.players === '2' ? 'hotseat' : 'claude', Number(prefs.size)); // Claude, or the bot when Claude can't be reached
    case 'continue': app = load(); if (llmStatus().llm) app.karlaDown = null; /* Claude is reachable again: drop last week's "offline" label */ app.tab = 'traffic'; app.stationCity = null; if (app.sel) app.sel = { city: null, agent: null }; if (app.screen === 'busy') { app.game.pending = { control: null, karla: null }; app.screen = app.game.phase === 'setup' ? 'setup' : 'play'; app.active = 'control'; } render(); prefetchKarla(); return;
    case 'menu': app.menu = !app.menu; return render();
    case 'manual': if (app?.menu) { app.menu = false; render(); } openModal(manualHTML()); return showManualPage(document.querySelector('.manual')?.dataset.page);
    case 'man-tab': return showManualPage(el.dataset.page);
    case 'quit': if (app.menu) { app.menu = false; render(); } openModal(`<div class="confirm leave">${UI_ICON.door}<h2>Leave this game?</h2><p>It's deleted. No winner, no debrief.</p><div class="confirm-btns"><button class="btn gold" data-act="close-modal" autofocus>Keep playing</button><button class="btn ghost" data-act="quit-ok">Leave and delete</button></div></div>`); $('#modal-card [autofocus]')?.focus(); return;
    case 'quit-ok': track(`game-left-${app.mode}`, { week: app.game.week }); clearSave(); app = null; closeModal(); return render();
    case 'surrender': if (app.menu) { app.menu = false; render(); } openModal(`<div class="confirm give-up">${UI_ICON.flag}<h2>Surrender to ${SIDE_LABEL[other(side)]}?</h2><p>${SIDE_LABEL[other(side)]} wins now. It counts as a loss, and you go to the debrief.</p><div class="confirm-btns"><button class="btn gold" data-act="close-modal" autofocus>Fight on</button><button class="btn red" data-act="surrender-ok">Surrender</button></div></div>`); $('#modal-card [autofocus]')?.focus(); return;
    case 'surrender-ok': surrender(g, side); closeModal(); app.screen = 'debrief'; save(); return render();
    case 'close-modal': return closeModal();
    case 'journal': return openModal(journalHTML(g));
    case 'take': app.screen = g.phase === 'setup' ? 'setup' : 'play'; app.fresh = true; save(); return render();
    case 'shuffle': app.setup[side] = heuristicPlacement({ own: Object.values(g.agents).filter((a) => a.side === side), cities: g.cities }, Math.floor(Math.random() * 1e6)); save(); return render();
    case 'place': return confirmPlacement();
    case 'traffic': app.traffic = !app.traffic; return render();
    case 'replay': app.fresh = true; if (app.replayed) delete app.replayed[side]; return render();
    case 'tab': // on phones, tapping the open tab folds the sheet down to show the map
      if (isPhone() && app.traffic && (({ notes: 'theirs' })[app.tab] || app.tab || 'traffic') === el.dataset.tab) { app.traffic = false; return render(); }
      app.tab = el.dataset.tab; app.traffic = true; return render();
    case 'stance': setStance(g, side, app.sel.agent, el.dataset.stance); save(); return render();
    case 'why': { const a = g.agents[el.dataset.agent];
      if (isPhone()) { app.sel = { city: a.city, agent: a.id }; app.pick = null; return render(); } // on phones a queued order reopens that agent's orders
      app.whyFor = a.id; app.sel = { city: a.city, agent: null }; app.pick = null; return render(); }
    case 'pick-agent': { const a = g.agents[el.dataset.agent]; app.sel = { city: a.city, agent: app.sel.agent === a.id ? null : a.id }; app.pick = null; if (app.nav) { app.nav.orders = 0; app.nav.roles = 0; } return render(); }
    case 'select': { const a = g.agents[el.dataset.agent]; if (!a.alive) return; app.sel = { city: a.city, agent: a.id }; app.pick = null; return render(); }
    case 'setrole': { const r = el.dataset.role; if (r === 'unknown') delete app.notes[side].roles[el.dataset.agent]; else app.notes[side].roles[el.dataset.agent] = r; save(); return render(); }
    case 'city': {
      const c = el.dataset.city;
      if (app.screen === 'setup') return placeSel(c);
      if (app.pick?.type === 'move') { if (c !== g.agents[app.pick.agentId].city) queue({ agentId: app.pick.agentId, type: 'move', city: c }); return; }
      if (app.sel.city === c && app.tab === 'station') app.sel = { city: null, agent: null };
      else { app.sel = { city: c, agent: null }; app.tab = 'station'; app.traffic = true; }
      app.pick = null; return render();
    }
    case 'close-city': app.sel.city = null; app.sel.agent = null; app.pick = null; return render();
    case 'close-agent': app.sel.agent = null; app.pick = null; return render();
    case 'agent': {
      const a = g.agents[el.dataset.agent];
      if (app.screen === 'setup') return;
      if (a.side === side || (a.turnedBy === side)) { app.sel.agent = app.sel.agent === a.id ? null : a.id; app.sel.city = a.city; app.pick = null; }
      else { app.sel.city = a.city; }
      return render();
    }
    case 'token': {
      const a = g.agents[el.dataset.agent];
      if (app.screen === 'setup') { delete app.setup[side][a.id]; save(); return render(); }
      if (app.pick?.targets?.includes(a.id)) return queue({ agentId: app.pick.agentId, type: app.pick.type, targetId: a.id });
      app.sel = { city: a.city, agent: app.sel.agent === a.id ? null : a.id };
      app.pick = null; return render();
    }
    case 'target': return queue({ agentId: app.pick.agentId, type: app.pick.type, targetId: el.dataset.agent });
    case 'order': {
      const type = el.dataset.type, a = g.agents[app.sel.agent];
      const l = legalOrders(g, side, a.id).find((x) => x.type === type);
      if (app.nav) { app.nav.targets = 0; app.nav.city = a.city; }
      if (type === 'move') { app.pick = { type, agentId: a.id }; return render(); }
      if (l.targets) { app.pick = { type, agentId: a.id, targets: l.targets }; app.sel.city = a.city; return render(); }
      if (type === 'feed' || type === 'lie') { app.pick = { type, agentId: a.id }; return render(); }
      if (type === 'trap') return queue({ agentId: a.id, type, when: el.dataset.when || 'next' });
      return queue({ agentId: a.id, type });
    }
    case 'feed-ok': return queue({ agentId: app.pick.agentId, type: 'feed', fake: JSON.parse($('#feed-fake').value) });
    case 'lie-ok': {
      const kind = el.dataset.kind;
      return queue({ agentId: app.pick.agentId, type: 'lie', lie: kind === 'frame' ? { kind, targetId: $('#lie-target').value } : { kind } });
    }
    case 'unqueue-id': app.queued[side] = app.queued[side].filter((o) => o.agentId !== el.dataset.agent); save(); return render();
    case 'unqueue': app.queued[side] = app.queued[side].filter((o) => o.agentId !== app.sel.agent); save(); return render();
    case 'execute': app.pick = { type: 'execute', agentId: app.sel.agent }; return render();
    case 'execute-ok': {
      const id = app.pick.agentId;
      app.queued[side] = app.queued[side].filter((o) => o.agentId !== id);
      executeAgent(g, side, id); app.pick = null; app.sel.agent = null;
      if (g.phase === 'over') app.screen = 'debrief';
      save(); return render();
    }
    case 'cancel-pick': app.pick = null; return render();
    case 'trust': { ev.stopPropagation(); const t = app.notes[side].trust; if (el.dataset.trust === 'trusted') delete t[el.dataset.agent]; else t[el.dataset.agent] = el.dataset.trust; save(); return render(); }
    case 'guess': {
      ev.stopPropagation();
      const id = el.dataset.agent;
      openModal(`<h2>What is ${esc(g.agents[id].name)}?</h2><div class="guess-grid">${['unknown', ...ARCHETYPE_KEYS].map((k) => `<button class="guess-opt" data-act="guess-ok" data-agent="${id}" data-role="${k}">${ROLE_ICON[k]}<b>${k === 'unknown' ? 'No idea yet' : roleLabel(k)}</b></button>`).join('')}</div>`);
      return;
    }
    case 'guess-ok': { const r = el.dataset.role; if (r === 'unknown') delete app.notes[side].roles[el.dataset.agent]; else app.notes[side].roles[el.dataset.agent] = r; closeModal(); save(); return render(); }
    case 'accept': ev.stopPropagation(); app.notes[side].roles[el.dataset.agent] = el.dataset.role; save(); return render();
    case 'goto': if (el.dataset.city) { app.sel = { city: el.dataset.city, agent: null }; app.tab = 'station'; app.traffic = true; render(); } return;
    case 'end': {
      // Sending fewer orders than you could is easy to do by accident: ask first.
      const n = app.queued[side].length, v = viewFor(g, side);
      const free = v.own.filter((a) => a.alive && !app.queued[side].some((o) => o.agentId === a.id)).length;
      const left = Math.min(v.ordersPerWeek - n, free);
      if (left > 0) {
        openModal(`<h2>${n ? `Send only ${n} of ${v.ordersPerWeek} orders?` : 'End the week with no orders?'}</h2><p>You still have ${left} order${left > 1 ? 's' : ''} this week. Orders you don't use are lost.</p>
          <button class="btn gold" data-act="end-ok">${n ? `Send ${n}` : 'End the week'}</button> <button class="btn" data-act="close-modal">Keep planning</button>`);
        return;
      }
      return endWeek();
    }
    case 'end-ok': closeModal(); return endWeek();
    case 'again': clearSave(); app = null; return render();
    case 'casefile': { // the whole finished game, for later analysis
      const url = URL.createObjectURL(new Blob([JSON.stringify({ game: app.game, story: app.story, mode: app.mode }, null, 1)], { type: 'application/json' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: `moscow-rules-case-${app.game.seed}.json` });
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    case 'reanalyze': if (!analyzing) { app.story = null; checkLLM().then(render); } return;

  }
}

document.addEventListener('pointerdown', () => { if (app?.nav?.on) { app.nav.on = false; document.querySelectorAll('.kfocus').forEach((x) => x.classList.remove('kfocus')); } }, true);
function orderRoomFor(id) {
  const q = app.queued[app.active];
  if (q.length >= ordersPerWeek(app.game) && !q.some((o) => o.agentId === id)) { render(); toast(`All ${ordersPerWeek(app.game)} orders are used. Cancel one in the order bar first.`); return false; }
  return true;
}
document.addEventListener('click', (ev) => {
  if (justDragged) return;
  // Clicking anywhere outside the "why" bubble closes it (what was typed is already kept).
  if (app?.whyFor && !ev.target.closest('.why-ask, [data-act="why"]')) {
    app.whyFor = null;
    if (!ev.target.closest('[data-act], .token, .city, .cell')) return render();
  }
  // The phone menu closes on any click outside it; a click on something else still does its thing.
  if (app?.menu && !ev.target.closest('.hud-menu, [data-act="menu"]')) {
    app.menu = false;
    if (!ev.target.closest('[data-act], .token, .city, .cell')) return render();
  }
  const el = ev.target.closest('[data-act]');
  if (el && !el.disabled) { onAct(el, ev); return; }
  const tok = ev.target.closest('.token');
  if (tok) { onAct({ dataset: { act: 'token', agent: tok.dataset.agent } }, ev); return; }
  const city = ev.target.closest('.city, .cell');
  if (city && app) onAct({ dataset: { act: 'city', city: city.dataset.city } }, ev);
});
// ----- arrow-key navigation -----
// A highlight moves through whatever is on screen: cities on the map, then the people in a city,
// then an agent's orders, then targets. Enter chooses, Escape steps back. The level follows the UI
// state, so mouse and keyboard can be mixed freely.
function navLevel() {
  if (app.screen !== 'play' || !$('#modal').hidden) return null;
  if (app.pick?.type === 'move') return 'map';
  if (app.pick?.targets) return 'targets';
  if ($('#pop .obs')) return 'orders';
  if ($('#pop .role-picks')) return 'roles';
  if (app.sel.city) return 'list';
  return 'map';
}
const NAV_SEL = { list: '.cp-row', orders: '#pop .ob:not(:disabled)', targets: '#pop .tg', roles: '#pop .rp' };
function applyNavFocus() {
  document.querySelectorAll('.kfocus').forEach((x) => x.classList.remove('kfocus'));
  if (!app?.nav?.on) return;
  const lvl = navLevel();
  if (lvl === 'map') { if (app.nav.city) document.querySelector(`.city[data-city="${app.nav.city}"]`)?.classList.add('kfocus'); return; }
  const items = [...document.querySelectorAll(NAV_SEL[lvl] || '')];
  if (!items.length) return;
  const i = Math.min(app.nav[lvl] || 0, items.length - 1);
  app.nav[lvl] = i;
  items[i].classList.add('kfocus');
  items[i].scrollIntoView?.({ block: 'nearest' });
}
// The nearest city in the direction of the arrow.
function cityInDirection(from, key) {
  const [x0, y0] = cityXY(from);
  const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  let best = null, bs = Infinity;
  for (const c of app.game.cities) {
    if (c === from) continue;
    const [x, y] = cityXY(c), dx = x - x0, dy = y - y0;
    const along = dx * dir[0] + dy * dir[1];
    if (along <= 0) continue;
    const across = Math.abs(dx * dir[1] - dy * dir[0]);
    const score = along + across * 2;
    if (score < bs) { bs = score; best = c; }
  }
  return best;
}
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (!$('#modal').hidden) return closeModal();
    if (app?.pick) { app.pick = null; return render(); }
    if (app?.sel?.agent) { app.sel.agent = null; return render(); }
    if (app?.sel?.city) { app.nav = { ...(app.nav || {}), on: true, city: app.sel.city }; app.sel.city = null; return render(); }
    return;
  }
  if (!app || ev.metaKey || ev.ctrlKey || ev.altKey || ev.target.matches?.('input, select, textarea')) return;
  const lvl = navLevel();
  if (!lvl) return;
  const k = ev.key;
  const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  if (!arrows.includes(k) && k !== 'Enter') return;
  ev.preventDefault();
  const nav = (app.nav ||= {});
  if (!nav.on) { // first key press just shows the highlight
    nav.on = true;
    nav.city ||= app.sel.city || Object.values(app.game.agents).find((a) => a.alive && a.side === app.active)?.city || app.game.cities[0];
    return applyNavFocus();
  }
  if (lvl === 'map') {
    if (k === 'Enter') { if (nav.city) { nav.list = 0; onAct({ dataset: { act: 'city', city: nav.city } }, ev); } return; }
    const next = cityInDirection(nav.city || app.game.cities[0], k);
    if (next) nav.city = next;
    return applyNavFocus();
  }
  const items = [...document.querySelectorAll(NAV_SEL[lvl])];
  if (!items.length) return;
  const i = nav[lvl] || 0;
  if (k === 'Enter') { items[i]?.click(); return; }
  if (lvl === 'list' && k === 'ArrowLeft') { nav.city = app.sel.city; app.sel = { city: null, agent: null }; return render(); }
  if (lvl === 'list' && k === 'ArrowRight') { items[i]?.click(); return; }
  const cols = lvl === 'orders' ? 4 : lvl === 'list' ? 1 : items.length;
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[k];
  nav[lvl] = Math.max(0, Math.min(items.length - 1, i + step));
  applyNavFocus();
});
// Click-to-place: put the selected agent in a city, then select the next one still unplaced.
function placeSel(c) {
  const g = app.game, side = app.active, draft = app.setup[side], id = app.setupSel;
  if (!id) return;
  const n = Object.entries(draft).filter(([k, v]) => v === c && k !== id).length;
  if (n >= RULES.maxPerCityAtSetup) { toast(`${c} already has ${RULES.maxPerCityAtSetup} agents.`); return; }
  draft[id] = c;
  const own = Object.values(g.agents).filter((a) => a.side === side);
  app.setupSel = own.find((a) => !draft[a.id])?.id || null;
  save(); render();
}
// Notebook notes save as you type, without re-rendering (so focus stays in the field).
// The optional one-line reason for an order, typed into the bubble above its slot.
document.addEventListener('input', (ev) => {
  if (ev.target.id !== 'why-in' || !app) return;
  const o = app.queued[app.active].find((x) => x.agentId === app.whyFor);
  if (o) { const w = ev.target.value.replace(/\s+/g, ' ').slice(0, WHY_MAX); if (w.trim()) o.why = w; else delete o.why; save(); }
});
document.addEventListener('keydown', (ev) => {
  if (ev.target.id !== 'why-in' || !['Enter', 'Escape'].includes(ev.key)) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  app.whyFor = null; render();
}, true);
window.addEventListener('resize', () => { if (app?.screen === 'play') placePop(); });
// Debrief: a pin on the chart and its moment card light up together.
document.addEventListener('pointerover', (ev) => {
  const p = ev.target.closest?.('[data-pin]');
  document.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit'));
  if (p) document.querySelectorAll(`[data-pin="${p.dataset.pin}"]`).forEach((x) => x.classList.add('lit'));
});
// Territory highlight follows the hovered city.
document.addEventListener('pointerover', (ev) => {
  const c = ev.target.closest?.('.city, .cell, .msg');
  document.querySelectorAll('.cell.hot').forEach((x) => x.classList.remove('hot'));
  const name = c?.dataset.city;
  if (name) document.querySelector(`.cell[data-city="${name}"]`)?.classList.add('hot');
});

// ----- setup: click a card then a city, or drag a card onto a city -----
let drag = null;
let justDragged = false;
document.addEventListener('pointerdown', (ev) => {
  if (app?.screen === 'play') {
    // Drag one of our tokens: onto a city to move, onto an enemy token for the obvious action.
    const tok = ev.target.closest('.token');
    const a = tok && app.game.agents[tok.dataset.agent];
    if (a && a.side === app.active && ev.button === 0) drag = { id: a.id, x: ev.clientX, y: ev.clientY, ghost: null, play: true };
    return;
  }
  if (app?.screen !== 'setup' || ev.button !== 0) return;
  // A card in the tray, or one of our tokens already on the map (to move it to another city).
  const card = ev.target.closest('[data-drag]'), tok = ev.target.closest('.token');
  const id = card?.dataset.drag || (tok && app.game.agents[tok.dataset.agent]?.side === app.active ? tok.dataset.agent : null);
  if (!id) return;
  ev.preventDefault();
  drag = { id, x: ev.clientX, y: ev.clientY, ghost: null };
});
function moveGhost(ev) { if (drag?.ghost) { drag.ghost.style.left = `${ev.clientX}px`; drag.ghost.style.top = `${ev.clientY}px`; } }
document.addEventListener('pointermove', (ev) => {
  if (!drag) return;
  if (!drag.ghost && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 6) {
    drag.ghost = document.createElement('div');
    drag.ghost.className = 'drag-ghost';
    drag.ghost.innerHTML = portrait(app.game.agents[drag.id], { size: 56 });
    document.body.appendChild(drag.ghost);
  }
  if (!drag.ghost) return;
  moveGhost(ev);
  document.querySelectorAll('.city.drop, .token.drop').forEach((x) => x.classList.remove('drop'));
  const enemy = drag.play && enemyUnder(ev);
  if (enemy) document.querySelector(`.token[data-agent="${enemy}"]`)?.classList.add('drop');
  else { const c = nearestCity(ev); if (c) document.querySelector(`.city[data-city="${c}"]`)?.classList.add('drop'); }
});
function enemyUnder(ev) {
  const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.token');
  const a = t && app.game.agents[t.dataset.agent];
  return a && a.side !== app.active ? a.id : null;
}
// What dragging an agent onto an enemy means: strike if possible, else approach, else prepare.
function dragAction(agentId, targetId) {
  const legal = legalOrders(app.game, app.active, agentId);
  for (const type of ['strike', 'approach', 'prepare']) {
    const l = legal.find((x) => x.type === type);
    if (l?.targets?.includes(targetId)) return type;
  }
  return null;
}
document.addEventListener('pointerup', (ev) => {
  if (!drag) return;
  if (drag.play) {
    const { id, ghost } = drag; drag = null;
    if (!ghost) return; // a plain click: the click handler deals with it
    ghost.remove(); justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    const g = app.game, a = g.agents[id];
    const enemy = enemyUnder(ev);
    if (enemy) {
      const type = dragAction(id, enemy);
      if (!type) { render(); toast(`${a.name} can't act against ${g.agents[enemy].name} from here.`); return; }
      if (orderRoomFor(id)) { queue({ agentId: id, type, targetId: enemy }); toast(`${a.name}: ${describeOrder({ type, targetId: enemy }, g)}. ✕ in the order bar to undo.`); }
      return;
    }
    const c = nearestCity(ev);
    if (c && c !== a.city && orderRoomFor(id)) { queue({ agentId: id, type: 'move', city: c }); toast(`${a.name} will go to ${c}. ✕ in the order bar to undo.`); return; }
    render(); return;
  }
  const { id, ghost } = drag; drag = null;
  if (!ghost) { app.setupSel = app.setupSel === id ? null : id; render(); return; } // a click: select
  ghost.remove(); justDragged = true; setTimeout(() => { justDragged = false; }, 0);
  const c = nearestCity(ev);
  if (c) { app.setupSel = id; placeSel(c); return; }
  render();
});
function nearestCity(ev) {
  const svg = $('.map'); if (!svg) return null;
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  let best = null, bd = 70;
  for (const c of app.game.cities) { const [x, y] = cityXY(c); const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = c; } }
  return best;
}

// The guide: left and right arrows turn its pages.
document.addEventListener('keydown', (ev) => {
  if ($('#modal').hidden || !$('.manual') || !['ArrowLeft', 'ArrowRight'].includes(ev.key) || ev.target.matches?.('input, textarea')) return;
  ev.preventDefault(); ev.stopImmediatePropagation();
  stepManual(ev.key === 'ArrowRight' ? 1 : -1);
}, true);

// ---------- modal ----------
function openModal(html) { $('#modal-card').innerHTML = lexHTML(`<button class="icon-btn modal-x" data-act="close-modal">${UI_ICON.close}</button>${html}`); $('#modal').hidden = false; }
function closeModal() { $('#modal').hidden = true; }
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

// ---------- boot ----------
window.MR = { get app() { return app; }, startNew, endWeek, render, confirmPlacement };
checkLLM().finally(() => {
  const saved = load();
  if (saved?.game?.version === 2 && saved.screen === 'debrief') app = saved;
  render();
});
