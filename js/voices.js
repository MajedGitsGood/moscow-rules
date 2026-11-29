// Agent voices for the morning traffic (Haiku, template fallback). Claude only rewrites what the
// engine already reported; factsCheck makes sure no rewrite adds, drops or changes a fact.
import { callClaude, LLMUnavailable } from './llm.js';
import { VOICE, VOICE_PLAIN } from './prompts.js';
import { lexMode, TERMS } from './lexicon.js';
import { ARCHETYPES } from './world.js';

// Guard against invented intelligence. Text Claude writes for an agent may only mention the cities
// and agents that appear in its source (the cable, or the engine's template), and may not describe
// a place as quiet/empty/etc. unless the source already does. Anything else falls back to template.
const OBSERVATION = /\b(quiet|calm|empty|deserted|nothing (to report|stirring|doing)|no sign|no one|nobody|all clear|clean|no opposition|nothing here)\b/i;
// Footprints are ambiguous on purpose: a rewrite may not turn one into a verdict (a strike, a trap,
// surveillance) unless the source already names it.
const VERDICT = /\b(prepar\w*|trap\w*|strik\w*|surveil\w*|hunt\w*|kill\w*|target\w*|assassin\w*|ambush\w*|stak\w* out|casing)\b/i;
// With `preserve`, every name, city and role in the source must also survive into the candidate.
export function factsCheck(game, source, candidate, { preserve = false } = {}) {
  if (!candidate) return false;
  // Key facts: cities, surnames, roles. First names may be dropped but never invented.
  const key = [...game.cities, ...Object.values(game.agents).map((a) => a.name),
    ...Object.values(ARCHETYPES).map((a) => a.label.replace('-', '.?'))];
  const firsts = Object.values(game.agents).map((a) => a.first);
  const has = (t, w, f = 'i') => new RegExp(`\\b${w}\\b`, f).test(t);
  for (const w of key) if (has(candidate, w) && !has(source, w)) return false;
  // First names are case-sensitive so "Guy" the agent doesn't trip on "a guy".
  for (const w of firsts) if (has(candidate, w, '') && !has(source, w, '')) return false;
  if (preserve) for (const w of key) if (has(source, w) && !has(candidate, w)) return false;
  if (OBSERVATION.test(candidate) && !OBSERVATION.test(source)) return false;
  if (VERDICT.test(candidate) && !VERDICT.test(source)) return false;
  return true;
}

const VOICE_SCHEMA = {
  type: 'object',
  properties: {
    messages: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, text: { type: 'string' } }, required: ['id', 'text'], additionalProperties: false } },
  },
  required: ['messages'],
  additionalProperties: false,
};

// A rewrite that ends by signing off ("... Max Marsh, Counterspy, Lisbon.") or opens by announcing the
// sender ("Marsh reporting from Lisbon.") loses that part:
// the card already shows who sent it. Only a final sentence that is the sender's name followed by short
// comma-separated tags goes; a real sentence about them ("Marsh has been asking about ...") stays.
export function withoutSignoff(game, m, text) {
  const a = m?.from && game.agents[m.from];
  if (!a || !text) return text;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const signoff = new RegExp(`(^|[.!?])\\s*[—–-]?\\s*(?:${esc(a.first)}\\s+)?${esc(a.name)}(?:\\s*,\\s*[^.,!?]{1,40}){0,3}\\s*\\.?\\s*$`);
  // ...and an opening that only announces the sender ("Marsh reporting from Lisbon." / "Marsh here:").
  const opener = new RegExp(`^\\s*(?:${esc(a.first)}\\s+)?${esc(a.name)}\\s*[,—–-]?\\s*(?:here|reporting|reports)(?:\\s+(?:from|in)\\s+[A-Z][\\p{L} ]{1,30})?\\s*[.:,—–-]\\s*`, 'u');
  const out = text.replace(signoff, (all, end) => end).replace(opener, '').trim();
  return out ? out[0].toUpperCase() + out.slice(1) : text;
}

// Does a rewrite still introduce its own sender ("This is Ashby, your recruiter...") after the sign-off is
// stripped? The card already shows the name and role, so naming either when the report itself doesn't is
// noise. Checks the role in both vocabularies (Talent-spotter on the inside, Recruiter on screen).
export function introducesSender(game, m, text) {
  const a = m?.from && game.agents[m.from];
  if (!a || !text) return false;
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const label = ARCHETYPES[a.archetype]?.label || '';
  const roles = [label, ...TERMS.filter(([from]) => from.toLowerCase() === label.toLowerCase()).map(([, to]) => to)].filter(Boolean);
  const named = (t, w, f) => new RegExp(`\\b${esc(w)}\\b`, f).test(t);
  const role = (t, w) => new RegExp(`\\b${esc(w).replace('-', '.?')}`, 'i').test(t); // "recruiter", "recruiters"
  return [a.name, a.first].some((w) => named(text, w, '') && !named(m.text, w, ''))
    || roles.some((w) => role(text, w) && !role(m.text, w));
}

// What a report card shows: the voiced text without any sign-off, or the plain report if the voice still
// introduces its sender (covers reports saved before this check too).
export function shownText(game, m) {
  if (!m.voiced) return m.text;
  const v = withoutSignoff(game, m, m.voiced);
  return introducesSender(game, m, v) ? m.text : v;
}

// Rewrites this week's incoming messages for one side in character. Stores msg.voiced; the
// template msg.text stays the source of truth.
export async function voiceMorning(game, side) {
  const fresh = game.inbox[side].filter((m) => m.week === game.week && !m.voiced && m.kind !== 'briefing');
  if (!fresh.length) return;
  const senderOf = (m) => {
    const a = m.from ? game.agents[m.from] : null;
    if (!a) return { label: 'Station (headquarters staff)', facts: '' };
    const what = a.side === side ? `our ${ARCHETYPES[a.archetype].label}` : 'their agent, secretly working for us';
    // The reader knows their own agent's role, so naming it in the rewrite isn't a new fact.
    return { label: `${a.first} ${a.name}, ${what}, in ${m.city}`, facts: `${a.first} ${a.name} ${m.city || ''} ${a.side === side ? ARCHETYPES[a.archetype].label : ''}` };
  };
  try {
    const user = JSON.stringify({
      reader: side === 'control' ? 'Control, head of the Circus' : 'Karla, head of Moscow Centre',
      messages: fresh.map((m) => ({ id: m.id, kind: m.kind, from: senderOf(m).label, text: m.text })),
    });
    const r = await callClaude('voice', { system: lexMode() === 'smiley' ? VOICE : VOICE_PLAIN, user, schema: VOICE_SCHEMA, maxTokens: 2000 });
    for (const v of r.messages) {
      const m = fresh.find((x) => x.id === v.id);
      if (!m) continue;
      v.text = withoutSignoff(game, m, v.text);
      if (introducesSender(game, m, v.text)) { console.warn('voice rewrite dropped (introduces its sender):', v.text); continue; }
      const extra = senderOf(m).facts;
      // Nothing new beyond the report and its sender; and every fact in the report survives (the sender's
      // own details count on both sides, since the reader already knows them).
      if (factsCheck(game, `${m.text} ${extra}`, v.text) && factsCheck(game, `${m.text} ${extra}`, `${v.text} ${extra}`, { preserve: true })) m.voiced = v.text;
      else console.warn('voice rewrite dropped (changed facts):', v.text);
    }
  } catch (e) {
    if (!(e instanceof LLMUnavailable)) console.warn('voices fell back:', e.message);
  }
}
