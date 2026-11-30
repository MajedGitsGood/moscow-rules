# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.3.1] — 2026-11-30

### Fixed
- **"The night passes" now types out in full.** It used to be cut off halfway, because the screen moved
  on after half a second while the typing took 1.6. Each waiting line now types at a steady pace, the
  game waits for it to finish, and the line shrinks to fit a narrow phone instead of running off the edge.

## [1.3.0] — 2026-11-30

### Changed (speed)
- **Taps respond much faster, especially on phones.** The map (about 750 KB of drawing) is now drawn
  once per game, on its own layer; each tap only redraws the tokens and the panels, and the map is
  never repainted. On phones nothing animates constantly any more (the city lamps, the sea glints,
  the desk lamp's flicker and its swing during the morning, rings, pulses and glows), so the phone
  isn't busy repainting between taps.

### Fixed
- **The debrief can no longer hang.** A Claude call that stalls (a phone that locked mid-request, a
  dropped connection) now gives up after two minutes (30 seconds for report voices), and the game's own
  write-up, pros and cons included, shows instead. Karla's week falls back to the bot the same way.

### Changed
- **Phones: one menu button** in the top bar instead of four small tools. It opens How to play,
  Surrender and Abandon game. The agent counts read "9 ours  9 theirs", and the week plate is only as
  wide as it needs to be.
- **"Your orders so far" shows where each order was given:** the agent's city beside their name, and
  for a move the route ("Istanbul → London"). Games already under way get it too.

## [1.2.2] — 2026-11-29

### Fixed
- **Continue the operation works again** (and Leave and delete, and the guide's Back buttons). A style
  for the morning's fading tokens also switched off every outlined button.
- An agent's report no longer introduces its sender ("This is Ashby, your recruiter..."): if a voiced
  report names its sender or their role when the report itself doesn't, the plain report shows
  instead, in saved games too.

## [1.2.1] — 2026-11-29

### Changed (phones)
- The title screen's options get more room: clear space under the tagline and between the player,
  agent-count and Begin buttons.
- No "why?" note after giving an order on a phone (typing breaks the flow on a small screen). Tapping
  a queued order there reopens that agent's orders instead. Desktop still asks.

## [1.2.0] — 2026-11-29

### Changed (phones)
- **Playable on a phone.** The header is one slim row (scores, week, tools). The map sits at the top
  and is framed on the playing area, so cities are about 30% bigger. Reports, City, Ours and Theirs
  share a bottom sheet under the map: tap the open tab (or the handle) to fold it down to its tabs.
  An agent's orders open as a sheet from the bottom. The order slots and End week are slim strips,
  and the morning's telegrams stack full width under the map.
- On a phone, placement uses a compact two-row tray under the map, the title screen keeps the two
  spymasters small and clear of the buttons, the handoff stacks, and the guide's tabs scroll to the
  page you're on. Text boxes no longer make iPhones zoom in.

## [1.1.0] — 2026-11-29

### Added
- **Optional usage and error tracking**, the same setup as Hall of Mirrors: cookie-free GoatCounter
  counts (games started, finished by result, left, Claude going offline, JS errors) and Sentry crash
  reports (setup in docs/TELEMETRY.md). Local play is never counted,
  Do Not Track is respected, and nothing about a game's content is sent.

### Fixed
- A quick double tap on End week could run the night twice and throw an error.
- Leaving the debrief before its analysis finished could attach that analysis to the next game.

## [1.0.0] — 2026-11-28

### Added
- **Karla's journal at the debrief:** a button at the end opens Karla's private notes, one entry a
  week from placement on. Weeks the offline bot played are shown faintly.

### Changed (leaving a game)
- **Leaving and surrendering no longer look alike.** Leave is now a door icon, set apart from the
  surrender flag. Each has its own confirmation, with "Keep playing" or "Fight on" first and focused:
  leaving says the game is deleted with no debrief; surrendering, in red, says the other side wins
  and it counts as a loss.

### Changed (the guide)
- **How to play is now a six-page guide instead of one long page.** It opens on a short animated
  briefing (the lamp sweeps the map, a trusted agent's colours flip, another drops off the board) with
  the whole game in three numbers, then walks through The week, Agents, Orders, Reports, and Moles &
  tradecraft. Tabs jump between pages, Back/Next walk through them, the arrow keys turn pages, and it
  reopens where you left off.

### Changed (placement and the morning)
- **On the placement screen, drag an agent's token from one city to another** (as well as dragging
  cards from the tray). No more selecting and reselecting to move someone.
- **The morning plays out city by city:** tokens travel first, then the lamp swings to each city where
  something happened and you see it there: an agent who died stands in the light, flashes red, greys
  and fades; an agent we turned glows purple; agents our people watched or pitched glow gold as their
  roles fade in. Each telegram types out at reading pace while the lamp is on its city and stays up
  as the next one arrives. About 5 seconds for one event, no more than about 11 for three. A click or
  a key still skips it.
- Surveillance that names an agent's role now gets its own telegram in the morning.
- **A replay button** at the right of the week plate plays last night's morning again.

### Changed (crossfire)
- **Strikes on the same night land all at once.** An agent killed that night still gets their own
  strike off, so two agents who go for each other both die. A trap still catches an attacker before
  their shot lands, and a Counterspy killed that night still springs the trap they set.

### Changed (rules and safety)
- **A prepared attack expires.** It can be used the week after it's prepared and no other; strike then
  or lose it. (It used to last until the agent struck or moved.)
- **Tradecraft's first part is now Efficiency instead of Kept:** the share of your orders that paid off
  (attacks that killed, pitches that landed, surveillance that named someone new, plans followed by the
  attack, traps that caught someone, lying low on the night someone came, loyalty checks, and moves
  that led to one of those within two weeks). Unused orders count against you. Kept only repeated the
  final score.
- The debrief's Efficiency, Damage, Intel and Security labels show a short explanation the moment you hover
  over (or tab to) them.
- **Your orders so far:** a folded section under Earlier reports lists every order you gave in past
  weeks, newest first, with the reason you wrote for it.
- **Ending the week with orders to spare asks first:** "Send only 1 of 5 orders?", with Keep planning.

### Added (plans on the map)
- **Rings show what's under way:** a dashed orange ring around one of your agents who has prepared an
  attack, a dotted green ring around one who has set a trap, and a three-part purple ring around an
  enemy agent you are recruiting, one part lit per pitch. Each sits on a dark outline so it reads on
  land, sea and the KGB's red token rims; hover a token for the details ("Attack prepared on Gorev",
  "Pitched 2 of 3").

### Changed (speed)
- **The KGB plans while you do.** Its weekly orders start as soon as the morning arrives, and its
  placement as soon as a game is created, so End Week usually finds them ready: End Week to the map
  went from about 14 seconds to about 1. If you end the week before it has finished, you wait only for
  the remainder.
- **A brisker morning:** the lamp tour and telegrams take about 2.5 to 4 seconds instead of 10, a click
  or any key skips straight to the reports, and if you are in another window or tab the reports are
  simply there when you return.
- Report voices are written while the morning plays, instead of before it.

### Fixed
- After an update, a page still holding the old version used to lose Claude without saying why. It
  now says "Spymaster was updated: refresh the page to bring Claude back" (and the Offline Karla
  plate reads "Game updated · refresh the page").
- Voiced reports no longer sign off with the sender's name, role and city (the card already shows
  them); any sign-off is stripped, in saved games too.
- **Agents' reports are voiced again.** A fact-check bug threw out every rewrite of a report from a
  named agent, so only headquarters messages were ever in Claude's voice.

### Added (hosting)
- **Public repo and a hosted setup:** the game is served from GitHub Pages, and a Cloudflare Worker
  (`worker/`) holds the API key and calls Claude for it. The Worker only accepts the game's own
  prompts, caps each visitor at 200k tokens a day (about two games) and the whole site at 1M (about ten games, at most ~$7 a day), and lets the owner token
  skip both. Without it, or once a budget is spent, the game plays offline. Deployment steps are in
  `worker/README.md`. Live at https://majedgitsgood.github.io/moscow-rules/, with the Worker at
  https://spymaster-api.moscow-rules.workers.dev.
- Model routing moved to `api/models.js`, shared by `server.js` and the Worker.

### Changed (Karla)
- **Karla hunts his moles properly:** each of his agents now carries a record of everything that bears
  on their loyalty across the whole game (a strike that "slipped away", a trap that failed on its
  night, a pitch that went silently nowhere, vetting verdicts, accusations), and he is told the
  arithmetic: executing a real mole costs him nothing and takes a point from Control.
- **Karla can resign** a game that is lost beyond recovery, which ends it and opens the debrief.

### Changed (the debrief: how each side played)
- **A Tradecraft rating out of 100 for each side**, worked out from the game record: Kept (your
  agents still loyal and alive), Damage (theirs removed or turned), Intel (their roles you identified)
  and Security (moles missed, loyal agents executed and attackers trapped count against you), 25 each.
- **Both sides get a fair verdict on their whole game:** the habit that served each best and the one
  that cost it most, as patterns across the game rather than single weeks, replacing "where you went
  wrong". The offline analyst writes both too.
- **An MVP:** the one agent, from either side, who did most to decide the game, in a gold card among
  the moments. Claude picks and explains; without Claude, the agent with the most kills, traps and
  turnings to their name.
- **The debrief's moments are compact cards** with a side-coloured edge, the week and city on one
  line, smaller faces and one action icon (no duplicate icon by the city).
- Title screen: the agents row reads "Agents" with small 6 · 8 · 10 boxes instead of a hat icon.

### Changed (the morning)
- **Each morning plays out on the map before the reports:** agents who moved slide in, the desk
  lamp narrows and swings to each city where something happened overnight, then up to three
  telegrams type out on the corner of the sheet and slide into the Reports panel, which arrives with
  those reports briefly marked as new. Nothing stays on the map. The old pulses and flashes are gone.

### Added (the map as a printed chart)
- **Chart-maker's craft:** faint ripple lines trace out from every coast, the seas are named in spaced
  italics, and the sheet has a ticked double border, a scale bar and a "SECRET" stamp in the margin.
- **A desk lamp:** warm light falls across the map from the top left, the far corner sits in shadow,
  and the faint creases of a folded map cross the middle. The lamp flickers briefly about every
  twenty seconds (not when the system asks for reduced motion).

### Changed (balance)
- **6-agent games are more defensive:** each side now has 1 Assassin, 2 Watchers, 2 Counterspies and
  1 Recruiter (was 2 Assassins and 1 Counterspy). With one blade, most attacks need a week of
  planning, and turning one Counterspy no longer strips a side of every trap.
- **Turning takes three approaches** (was two), at every size.
- **Recruiters can double up:** two Recruiters pitching the same target in one week both count, so a
  pair can turn someone in two weeks. Blind strikes still always land unless they hit a trap.

### Changed (contrast and endings)
- **Debrief moments are pictures:** each shows the people involved (face, side ring, role badge, an
  M if they had been turned) with what passed between them, above a shorter caption.
- **A side whose only survivors are moles has lost.** The game ends there; you no longer have to
  hunt down the last turned agent.

### Added (a living map)
- **Each morning the night plays out on the map** before the reports slide in: agents who moved
  slide from their old city, a dark pulse marks a death, a gold flash a sprung trap, and a faint glow
  each city where one of your people noticed something. It shows only what your side knows.
- **Ambient life:** lamplight flickers on cities where agents are, soft glints drift across the sea,
  and the map dims to night as you send your orders, then dawns on the new week.
- All of it is skipped when the system asks for reduced motion.

### Changed (faces)
- Every agent now has **one** ordinary distinguishing feature (spectacles, a moustache, a beard, a hat,
  grey hair, a headscarf or a bald crown), spread across each side so colleagues differ. Drawn
  heavier so it reads on a map token, and the same face appears everywhere.
- The loading line in plain mode reads "The morning reports are coming in".

### Fixed (title)
- Karla's gold lighter could be hidden under the title column's padding at some window widths, so it
  sometimes couldn't switch Smiley mode back off. The column no longer catches clicks outside its buttons.

### Changed (plain language)
- The game is now **Spymaster**, in plain language: MI6 vs the KGB, Assassins, Watchers,
  Counterspies and Recruiters, Reports and City tabs, and orders such as Recruit, Plan attack,
  Fake order and Check loyalty. Everything on screen is translated, including Claude's reports and
  the debrief.
- **Smiley mode**: Karla holds a gold lighter on the title screen; click it to switch to le Carré's
  own words (Moscow Rules, Control and Karla, Scalphunters and Lamplighters, the Circus, morning
  traffic). In plain mode, Claude's reports and debriefs are written without insider slang, and role
  names are always capitalised (Counterspy, Recruiter) so they read as roles.
- The title-screen spymasters face each other in profile, their bodies turned three-quarters to the
  player, each drawn as one unbroken outline with a few lines: Smiley with gold spectacles and a broad
  tie reaching his waist; Karla with his collar up, a cigarette (smoke drifting up) and the gold lighter
  poking out of his hip pocket. No glow behind them. MI6 and KGB now sit above their heads.
- Title screen: "Moscow Rules" sits on two smaller lines so it never covers the names above the
  figures; the setting toggles and Begin are smaller; the "Claude plays…" line is gone (a note
  shows only for hot-seat or when Claude is offline).
- The title toggles are glyphs, not words: one or two people for the players, and a hat followed
  by 6 · 8 · 10 for agents a side (each has a tooltip).

- While the other side plays, the wait reads as the night's work ("The KGB's networks are at work"),
  not as the opponent reading reports.

### Removed
- The **Offline bot** choice on the title screen. One player always faces Claude; the bot still
  steps in on its own whenever Claude can't be reached.
- The shareable highlight page and X thread use the plain vocabulary and the Spymaster name.

### Fixed (Karla refusals)
- If Claude declines a Karla turn (a refusal, not an outage), the game asks once more before the
  offline bot steps in, and the warning says "declined" rather than "unreachable". The shared rules
  now state plainly that strikes and traps are moves in a fictional board game.

### Fixed
- Mole reports read as last week's news, which is when they were written: "Last week's orders from
  Karla: strike Fenwick, in Tangier. As you instructed, I let them come to nothing." Before, "this
  week" made an order look like a strike on someone who had since moved to another city.

### Added (debrief lessons)
- Below the key moments: "Where Control went wrong" and "Where Karla went wrong", each side's
  strategic lapse across the whole game and how it should have played, written by the analyst
  (a rules-based version offline). Older debriefs are re-analysed once to add them.

### Added (debrief reveal)
- While Claude writes the after-action report, a quiet waiting screen (a file being worked on,
  rotating lines: "Pulling the files…", "Working out who was really whose…").
- The debrief reveals itself once: a win brings up a warm desk-lamp light and a gold glow on your
  score; a loss opens in darkness and leaves a cold red edge on the page. Hot-seat games and draws
  get a neutral reveal. Reduced-motion settings skip the animation.
- The stamp speaks the trade: CHECKMATE (you won), BLOWN (you lost), STANDOFF (a draw), FILE
  CLOSED (hot-seat).
- Six-agent games are played on five cities (London, Moscow and three open cities), so agents share
  cities from the start, and allow four orders a week instead of five.

### Changed (playtest 3 round)
- **Ferrets no longer block approaches.** They trap, notice surveillance and vet.
- **Title screen:** toggles for players (one or two), opponent (Karla or the offline bot) and agents
  per side (6, 8 or 10), then Begin. New tagline. Field Manual sits at the bottom; the Owner token
  link is gone (open the game once with `?owner=<token>` instead).
- **Agents per side:** 6 (2 Scalphunters, 2 Lamplighters, 1 Ferret, 1 Talent-spotter), 8 (two of
  each) or 10 (as before).
- **Station tab:** the city view is now a tab in the right panel: Traffic, Station, Ours, Theirs.
  Clicking a city, or a traffic item, opens its Station. The floating city panel is gone.
- **Orders, grouped:** the role's special first, in its colour (Instant strike, Instant trap and
  Vet, Surveil, Approach), then what everyone can do.
- **Execute** appears only beside an agent you've marked Mole.
- Notices (such as "will go to Rome. ✕ in the order bar to undo") now appear at the top of the
  screen, so they no longer cover the "why" box above the order bar.
- **Debrief:** the score shows just "own + turned"; moments are marked by their week; the decisive
  exchange shows only the people it names (everyone else is a dot); people columns lead with each
  fate (how, week, city), mark defectors "Turned wk N" in their original side's colour, and show
  the role as a coloured icon on the right.

### Changed (scoring)
- The winner is the side with the most agents **working for it** at the end: its own still loyal,
  plus enemy agents it has turned who are still alive. Turning an agent is a two-agent swing.
- The debrief shows the arithmetic ("2 own + 4 turned") and lists people by allegiance: the
  Russians you turned appear among your people, the Brits Karla turned among his, each marked
  with where they came from. Games saved under the old rule are re-scored when opened.

### Added
- If Karla's Claude call fails, a red "Offline Karla" plate shows in the HUD and a notice explains
  that the offline bot played the week; Claude is tried again each week.
- Save case file (debrief): downloads the finished game for later analysis.

### Changed (Feed, moles and approaches)
- Brief is now **Feed**: give an agent a fake order (any order they could really be given). They
  do nothing that week, but a mole who hears of it passes it on word for word like a real order,
  so the other side can't tell it apart. It costs one of the five orders.
- Moles are far more valuable: each week a mole also reports what every colleague in its city has
  been ordered, and what role they are. Fed orders to those colleagues leak the same way.
- Karla, and the offline bot, act on leaked orders: a named target runs or lies low, and they avoid
  striking where a trap is being set. Karla is told a leak may be bait.
- The debrief spots taken bait: a fed target who ran gives the mole away.
- Two approaches on the same agent must come in different weeks; a second pitch the same week
  doesn't count.

### Changed (notebook and reasons)
- The right-hand panel has three tabs: Traffic, Theirs and Ours. Free-text notes are gone.
- Mark each of your agents Trusted, Suspect or Mole in one click (in the Ours tab or their
  popover); suspects and moles carry a "?" or "M" on their map token and in the city panel.
- After giving an order, a one-line "why?" box opens above it. It's optional, and the debrief
  uses your reasons, and Karla's (he now gives one for every order), to tell the story.

### Fixed
- Karla's weekly orders now come from Claude. The order format Karla answers in was rejected by
  the API, so every week silently fell back to the offline bot (only his opening placement used
  Claude). The server window now prints any failed Claude call.

### Changed (panels)
- The city panel opens beside its city, over open sea where it can, and never covers the city
  itself or any other city. On smaller windows, where there's no clear sea nearby, it docks over
  the right-hand column instead. It's narrower too.
- An agent's order popover avoids covering any city or the city panel.
- The Notebook has two tabs, Theirs (first) and Ours.

### Changed (roles at a glance)
- A role your Lamplighter reports is filled in for you everywhere (map, city panel, notebook).
  These reports are always true, so there's nothing to confirm. You only mark your own guesses,
  which show as dashed badges.
- Role badges are bigger, sit on the outside of each token, and are colour-coded: orange
  Scalphunter, yellow Lamplighter, green Ferret, purple Talent-spotter.
- Cover jobs (journalist, banker…) are gone from the screen; they were flavour that cost attention.

### Changed (cities)
- Rome, Belgrade and Tangier replace Paris, Bern and Athens, each with its own landmark. Paris sat
  so close to London that the two cities' agents overlapped.
- Lisbon and Tangier, and Vienna and Belgrade, never appear in the same game, so no two cities'
  agents crowd each other.

### Changed (footprints)
- Every order leaves footprints, drawn from one shared pool: "asking about Ashby", "keeps turning up
  where Ashby goes", "a room overlooking the Riesenrad", "unfamiliar faces", "met someone off the
  night train", "keeps regular hours". A preparation, a vet and surveillance can all look alike, so
  a footprint is a clue, not a verdict. Approaches look like doing nothing.
- Lamplighters see preparations, traps and surveillance in their city for what they are.
- Traps catch on one night only. Ferrets can trap tonight or next week; anyone else's trap is set up
  over a loud week (always noticed) and catches the following night.
- Scalphunters may prepare first, so their strike doesn't come out of nowhere. Once a strike lands,
  a prepared strike and an instant one produce the same news.
- More traffic: about 7 messages a morning, mostly footprints, one report per agent at most.
- Mole cover stories blend in: "all quiet" becomes a harmless footprint, a false alarm becomes
  someone asking about a colleague.
- Claude's rewrites of reports can't turn a footprint into a verdict ("preparing", "trap").

### Added (footprints)
- Field Manual: a footprint table with the odds of noticing each order and what it can look like,
  told through one recurring example (Pell watching Halas in Vienna).
- The simulator reports traffic per morning by kind.

### Changed
- Winning is now about agents standing: the most agents still alive and still loyal at the end.
  Lost and turned are shown as substats. The HUD shows how many of each side are still alive.
- The debrief tells the story: Claude's analysis of the key moments (recruitments, intelligence that
  mattered, mistakes) pinned to the week-by-week chart. The rosters list who's standing first. The
  replay map and order strip are gone.
- The debrief's map section is now the decisive exchange: what one side heard (a planted lie, a
  leak through a mole, or an honest report), what it did because of it, and what that cost.
- The debrief is sparer: colour shows which side a moment favoured, numbered pins match the moments
  below, fates are icons and a mole chip, and every text Claude writes is a line or two.
- The debrief's moments run down columns, left to right, so they line up with the chart's weeks.
- A debrief written by the rules engine has an "Ask the analyst" link to try Claude again.


### Added
- Order bar: the week's five orders across the bottom of the screen, each cancellable with ✕.
- Arrow-key navigation: move between cities, the people in a city, an agent's orders and targets;
  Enter chooses, Escape steps back.
- Drag a token onto a city to move it, or onto an enemy agent for the obvious action.
- A new debrief: who was ahead week by week (with the turning point marked), a replay map of each
  week showing true roles, moles and moves, and both sides' orders side by side.

### Removed
- Karla's diary from the debrief (he still keeps it privately, for his own continuity).


### Changed (playtest 2 follow-up)
- Ten agents a side: three Lamplighters, three Ferrets, two Scalphunters, two Talent-spotters.
- No suspicion tags anywhere: spotting moles is up to you.
- Moles you run can frame anyone on their side, other moles included, and take a standing
  instruction: carry out their own side's orders (to keep their cover) or quietly let them fail.
  Every leaked order says which they're doing.
- Clicking a city opens a compact panel with everyone there, ours and theirs; click a row to give
  orders (or mark a role) from a popover beside it.
- Setup: click an agent then a city, or drag; the tray is a compact grid with no scrolling, and the
  map stays clear of it.


### Changed (after playtest 2)
- No more sleepers: both sides start with clean networks.
- Two approaches turn an agent, and approaches are never reported. A loyal Ferret in the target's
  city quietly blocks them.
- Only Lamplighters can surveil. Everyone else reports only preparations, traps and attacks, and a
  witness to a killing can name the killer. Kills no longer reveal roles (no more interrogation).
- Karla plays to win: he hunts named killers, keeps standing traps, surveils every week and strikes
  on good odds. He also sees what each British agent has been witnessed doing.
- Orders are given from a compact popover beside the agent's token: two or three clicks per order.
  Clicking an enemy token lets you mark their role in one click.
- The debrief explains every fate, including moles who died (scored as kills, not turns).

### Added
- The Notebook is back, as a tab beside Traffic: role marks and notes for every agent, on both sides.
- If Karla's Claude call ever fails, his journal says the offline bot played that week.


### Changed: v2, a different game
- Orders are clicks, not typed cables. Click an agent on the map, pick one of their orders, pick a
  target or a city. Five orders a week.
- Everyone's position is public; roles and loyalty are hidden, like Stratego.
- New roles: Scalphunters interrogate, Lamplighters surveil, Ferrets trap and vet, Talent-spotters
  turn agents over three approaches (no per-game cap).
- Strikes must be prepared (except by Scalphunters) and are countered by traps; preparing, trapping
  and approaching can be seen by the other side; lying low hides an agent completely.
- Moles: your orders to a turned agent reach the other side; you choose the lies an enemy mole
  reports home; Brief feeds a plan to a suspect; Vet tests one; Execute removes one.
- Scoring: every dead enemy agent is a point, plus every enemy agent you turned who's still alive.
- Surrender button for human players.

### Added
- The war room: an illustrated map of Europe (Natural Earth) with territories tinted by who holds
  each city, landmark medallions, generated noir portraits for every agent, a strategy-game HUD,
  drag-and-drop setup, grouped and attributed morning traffic, a visual Field Manual, and a debrief
  with every agent's true role and loyalty.

### Removed
- Free-text cables, the cable interpreter, and its eval set.


### Fixed
- Agents read cables generously. Questions ("Who's in your city?"), coded phrasing ("Paris. Usual
  arrangement.") and cables asking for several things now become orders instead of "unclear". When a
  cable names another city, the agent goes there first.
- Agents no longer invent intelligence in their replies ("London is quiet" from an agent in Moscow who
  never looked). Text Claude writes for an agent is fact-checked against what the game actually
  produced; anything that adds a city, a person, a role or a description falls back to the plain report.

### Added
- Every cable Claude reads is logged to `logs/cables.jsonl` and printed in the server window, with
  the order it became. `node tools/eval-cables.js [--live]` checks 17 sample cables against both readers.
- `.env` support: put your API key in `.env` (copy `.env.example`) and run `npm start`.
- First playable build: setup on six cities, eight agents a side (Scalphunter, Lamplighter, Ferret,
  Talent-spotter) in a rock-paper-scissors cycle, free-text cables, Watch / Move / Strike / Expose /
  Recruit / Lie low, turned agents that leak, lie and sabotage, a 12-week end with an elimination count.
- Three modes: against Karla (Claude), against an offline bot, two-player hot-seat.
- Board with automatic last-seen positions, a notebook for roles and loyalty, a debrief that reveals
  every agent, every leaked cable and Karla's journal.
- Claude integration through a local proxy (`server.js`): Opus 5.5 for Karla, Haiku 5.5 for cable
  interpretation and agent voices, per-session token budgets, owner bypass, offline fallbacks throughout.
- Field Manual (in game) and `STRATEGY.md`; rule checks (`npm test`) and balance simulation (`npm run simulate`).

[1.2.2]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.2.2
[1.2.1]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.2.1
[1.2.0]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.2.0
[1.1.0]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.1.0
[1.0.0]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.0.0
[1.3.0]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.3.0
[1.3.1]: https://github.com/MajedGitsGood/moscow-rules/releases/tag/v1.3.1
