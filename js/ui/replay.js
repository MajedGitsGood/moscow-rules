// The morning, played out on the map before the reports (mocked in docs/mocks/map-alive.html):
//   1. tokens slide from last week's city to this week's;
//   2. the desk lamp narrows and swings to each city where something happened overnight, and what
//      happened there shows: the dead flash and fade, turned or watched agents light up;
//   3. each event types out as a telegram slip at reading pace while the lamp is there;
//   4. the slips slide into the Reports panel, which then appears with those reports marked as new.
// Nothing stays on the map. It only uses what this side can see (public positions and its own
// inbox), so it never leaks through the fog of war. Any re-render simply cuts it short.
import { cityXY, MAP_SIZE } from './map.js';
import { lex } from '../lexicon.js';
import { portraitBody } from './portraits.js';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const LAMP_REST = [MAP_SIZE.W * 0.22, MAP_SIZE.H * 0.18, 850]; // cx, cy, r of the desk lamp at rest
const MAX_WIRES = 3;

// The night's telegrams: what happened first (deaths, traps, turnings), then certain sightings.
export function nightWires(inbox, week) {
  const now = inbox.filter((m) => m.week === week && m.city);
  const found = (m) => m.facts?.activities?.length || m.facts?.roles?.length;
  const ranked = [...now.filter((m) => m.kind === 'event'), ...now.filter((m) => m.kind !== 'event' && found(m))];
  return ranked.slice(0, MAX_WIRES).map((m) => {
    const first = String(lex(m.voiced || m.text)).split(/(?<=[.!?])\s/)[0];
    return { id: m.id, city: m.city, text: first.toUpperCase() };
  });
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (x) => Math.max(0, Math.min(1, x));
const tween = (keys, t) => {
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [t0, a] = keys[i - 1], [t1, b] = keys[i], k = ease(clamp((t - t0) / (t1 - t0 || 1)));
    return a.map((v, j) => v + (b[j] - v) * k);
  }
  return keys.at(-1)[1];
};

// What the night did in each city, as this side can see it: agents who died there (everyone sees a token
// vanish), enemies we turned, and agents our people watched or pitched.
function nightMarks(view, inbox, week) {
  const marks = {}; // city -> { dead: [{agent, side}], turned: [id], seen: [id] }
  const at = (c) => (marks[c] ||= { dead: [], turned: [], seen: [] });
  for (const [list, sideCls] of [[view.own, 'ours'], [view.enemies, 'theirs']]) {
    for (const a of list) if (a.eliminated?.week === week - 1 && a.eliminated.city) at(a.eliminated.city).dead.push({ agent: a, side: sideCls });
  }
  for (const m of inbox.filter((x) => x.week === week && x.city && x.facts)) {
    const f = m.facts;
    if (f.turned) at(m.city).turned.push(f.turned);
    if (f.approach) at(m.city).seen.push(f.approach);
    for (const x of [...(f.roles || []), ...(f.activities || [])]) if (x.id) at(m.city).seen.push(x.id);
  }
  return marks;
}

const SVGNS = 'http://www.w3.org/2000/svg';
const READ_CPS = 32; // telegrams type at a readable pace (characters a second)

export function playMorning(root, { prev, inbox, week, view }) {
  if (reduced()) return;
  const stage = root.querySelector('.stage'), overlay = root.querySelector('#overlay');
  if (!stage || !overlay) return;
  const anims = []; // Web Animations, finished early on a skip
  const TRAVEL = 1.6;

  // 1. Tokens slide in from last week's city.
  for (const tok of overlay.querySelectorAll('.token')) {
    const from = prev?.[tok.dataset.agent], city = tok.closest('.city')?.dataset.city;
    if (!from || !city || from === city) continue;
    const [fx, fy] = cityXY(from), [cx, cy] = cityXY(city);
    const m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(tok.getAttribute('transform') || '');
    const tx = m ? +m[1] : 0, ty = m ? +m[2] : 0;
    tok.classList.add('travelling');
    tok.parentNode.parentNode.appendChild(tok.parentNode); // draw the destination city on top while it lands
    anims.push(tok.animate([
      { transform: `translate(${tx + fx - cx}px,${ty + fy - cy}px)`, opacity: 0.35 },
      { transform: `translate(${tx}px,${ty}px)`, opacity: 1 },
    ], { duration: TRAVEL * 1000, delay: 150, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' }));
  }

  const wires = nightWires(inbox, week);
  const panel = stage.querySelector('.panel');
  // A hidden tab pauses animation, so a morning that started while you were away would make you sit
  // through it on your return: skip it and show the reports straight away.
  if (!wires.length || document.hidden) { if (panel) panel.style.animationDelay = document.hidden ? '0s' : `${TRAVEL}s`; return; }

  // 2. One beat per telegram: the lamp swings to its city (unless it's already there), what happened
  //    there shows on the map, and the telegram types out at reading pace and stays up while the next
  //    one comes in. About 5 s for one event, never much over 11 s for three; long telegrams type a
//    little faster to fit.
  const SWING = 0.7, LINGER = 0.7;
  const totalChars = wires.reduce((n, w) => n + w.text.length, 0);
  const cps = Math.max(READ_CPS, totalChars / Math.max(3, 11 - (TRAVEL + 0.9) - wires.length * (SWING + LINGER)));
  const lampKeys = [[0, LAMP_REST], [TRAVEL - 0.3, LAMP_REST]];
  let t = TRAVEL - 0.3, last = null;
  const beats = wires.map((w) => {
    if (w.city !== last) { lampKeys.push([t += SWING, [...cityXY(w.city), 230]]); last = w.city; }
    const at = t, type = w.text.length / cps;
    t += type + LINGER;
    lampKeys.push([t, [...cityXY(w.city), 230]]);
    return { at, type };
  });
  lampKeys.push([t += 0.6, LAMP_REST]);
  const flyAt = t - 0.3, FLY = 0.5, end = flyAt + FLY + 0.1;
  if (panel) panel.style.animationDelay = `${(flyAt + 0.3).toFixed(2)}s`; // the panel arrives as the slips do

  // 3. What happened in each city, unveiled as the lamp reaches it.
  const marks = nightMarks(view, inbox, week);
  const firstAt = {};
  wires.forEach((w, i) => { if (!(w.city in firstAt)) firstAt[w.city] = beats[i].at; });
  const ghosts = [];
  for (const [city, when] of Object.entries(firstAt)) {
    const mk = marks[city]; if (!mk) continue;
    const g = overlay.querySelector(`.city[data-city="${city}"]`); if (!g) continue;
    const delay = when * 1000;
    // The dead: still standing when the lamp arrives, then a flash and they are gone.
    mk.dead.forEach(({ agent, side }, i) => {
      const x = (side === 'ours' ? -1 : 1) * (40 + i * 22), y = 4;
      const el = document.createElementNS(SVGNS, 'g');
      el.setAttribute('class', `token ghost ${side}`);
      el.setAttribute('transform', `translate(${x},${y})`);
      el.innerHTML = `<circle r="12.5" class="ring"/><svg x="-11" y="-11" width="22" height="22" viewBox="0 0 64 64" clip-path="url(#tok)">${portraitBody(agent)}</svg><circle r="12.5" class="ghost-burst"/>`;
      g.appendChild(el); ghosts.push(el);
      const burst = el.querySelector('.ghost-burst');
      anims.push(burst.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'scale(1.1)', offset: 0.25 }, { opacity: 0, transform: 'scale(2.2)' }], { duration: 1200, delay: delay + 150, easing: 'ease-out', fill: 'both' }));
      anims.push(el.animate([{ opacity: 1, filter: 'none' }, { opacity: 1, filter: 'grayscale(1) brightness(.6)', offset: 0.35 }, { opacity: 0, filter: 'grayscale(1) brightness(.4)' }], { duration: 1800, delay: delay + 150, easing: 'ease-in', fill: 'both' }));
    });
    // Turned, watched or pitched: the token slowly lights up, and any role we learned fades in.
    const glow = (id, cls) => {
      const tok = g.querySelector(`.token[data-agent="${id}"] .tok-inner`); if (!tok) return;
      const ring = document.createElementNS(SVGNS, 'circle');
      ring.setAttribute('r', '15'); ring.setAttribute('class', `unveil ${cls}`);
      tok.insertBefore(ring, tok.firstChild); ghosts.push(ring);
      anims.push(ring.animate([{ opacity: 0 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], { duration: 2600, delay: delay + 200, easing: 'ease-in-out', fill: 'both' }));
      const badge = tok.querySelector('.badge');
      if (badge) anims.push(badge.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1400, delay: delay + 400, easing: 'ease-in', fill: 'backwards' }));
    };
    for (const id of new Set(mk.turned)) glow(id, 'u-turned');
    for (const id of new Set(mk.seen)) if (!mk.turned.includes(id)) glow(id, 'u-seen');
  }

  // The lamp (map.js mapLight) and the slips.
  // On phones the lamp stays put: moving it repaints the whole map every frame.
  const still = matchMedia('(max-width: 640px)').matches;
  const lamp = still ? null : stage.querySelector('#desklamp'), dark = still ? null : stage.querySelector('#deskdark');
  const box = document.createElement('div');
  box.className = 'wires';
  box.innerHTML = wires.map(() => '<div class="slip"></div>').join('');
  stage.appendChild(box);
  const slips = [...box.children];

  let start = performance.now();
  const skip = () => { start = performance.now() - end * 1000; anims.forEach((a) => { try { a.finish(); } catch {} }); if (panel) panel.style.animationDelay = '0s'; };
  const onHide = () => { if (document.hidden) skip(); };
  stage.addEventListener('pointerdown', skip, { once: true, capture: true });
  addEventListener('keydown', skip, { once: true });
  document.addEventListener('visibilitychange', onHide);
  // The stage and its lamp stay on screen between renders (main.js patches the stage), so a morning
  // that ends, or is cut short by a re-render, puts the lamp back and drops its listeners.
  const restLamp = () => { if (!lamp || !dark) return; const [x, y, r] = LAMP_REST; for (const g of [lamp, dark]) { g.setAttribute('cx', x); g.setAttribute('cy', y); } lamp.setAttribute('r', r); dark.setAttribute('r', 950); }; // as drawn in map.js
  const done = () => { removeEventListener('keydown', skip); stage.removeEventListener('pointerdown', skip, { capture: true }); document.removeEventListener('visibilitychange', onHide); ghosts.forEach((x) => x.remove()); restLamp(); };
  const frame = (now) => {
    if (!box.isConnected) { done(); return; } // re-rendered: cut short
    const s = (now - start) / 1000;
    const [x, y, r] = tween(lampKeys, s);
    if (lamp && dark) {
      for (const g of [lamp, dark]) { g.setAttribute('cx', x.toFixed(1)); g.setAttribute('cy', y.toFixed(1)); }
      lamp.setAttribute('r', r.toFixed(1)); dark.setAttribute('r', (r * 1.25 + 60).toFixed(1));
    }
    const pr = panel?.getBoundingClientRect(), br = box.getBoundingClientRect();
    const reach = pr ? pr.left - br.left : innerWidth;
    slips.forEach((el, i) => {
      const w = wires[i], { at: tin, type } = beats[i], slide = ease(clamp((s - tin) / 0.35));
      const typed = Math.floor(clamp((s - tin - 0.25) / type) * w.text.length);
      const fly = ease(clamp((s - flyAt - (wires.length - 1 - i) * 0.12) / FLY));
      el.innerHTML = `<small>WEEK ${week} · ${w.city.toUpperCase()}</small>${w.text.slice(0, typed)}${s > tin && typed < w.text.length ? '<i class="caret"></i>' : ''}`;
      el.style.opacity = s < tin ? 0 : (1 - clamp((fly - 0.35) / 0.65)).toFixed(3);
      el.style.transform = `translateX(${(-115 * (1 - slide)).toFixed(1)}%) translateX(${(reach * fly).toFixed(1)}px) rotate(${((i % 2 ? 1.5 : -2) * (1 - fly)).toFixed(2)}deg) scale(${(1 - 0.3 * fly).toFixed(3)})`;
    });
    if (s < end) { requestAnimationFrame(frame); return; }
    box.remove();
    done();
    // The night's reports, just landed, are marked as new for a moment.
    for (const w of wires) stage.querySelector(`.msg[data-mid="${w.id}"]`)?.classList.add('landed');
  };
  requestAnimationFrame(frame);
}
