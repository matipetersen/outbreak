# OUTBREAK for phones and browsers

`dist/outbreak.html` is the whole game in one file: no install, no network needed once the page is open
(the three web fonts are optional and fall back to system fonts). Open it in any modern mobile browser.

```
python3 web/build.py          # builds dist/outbreak.html (and dist/outbreak.fragment.html)
node web/test/run_all.js      # engine tests: world, interiors, full playthroughs, rules, save/load
```

## How it relates to the terminal game

The JavaScript engine in `src/*.js` is a port of the Python engine in `src/outbreak/engine`, with the same
function and field names so the two stay easy to compare. Game data (eras, zombie presets, scenarios, items,
perks, recipes, moral encounters, endings) is **exported from the Python packs by `build.py`**, so adding an era
or a zombie preset in Python shows up here after a rebuild. The two engines use different random number
generators, so the same seed does not give the same world in both.

The story briefing (three pages) opens when a new game starts; the menu has a **Briefing** tile to read it again.
The new-game screen has a *How it starts* choice (or *Surprise me*).

## The map: planned whole, painted by chunks (web only)

The web game's world is 360x240 by default (about 9 times the old 120x76; any size up to a few hundred tiles a side works),
planned in full at the start and painted lazily. Terrain is a pure function of `(seed, x, y)`, so the planner can place
every building, camp, the refuge and the extraction point up front (the quest needs to know where they are). Tiles,
zombies, raiders, camps and patrols are painted per 48x48 chunk the first time you get within 56 tiles of it, from a random
stream derived from `(seed, chunk)` alone and with uids from a range reserved for that chunk. So the result never depends on
the order or the moment you visit chunks (a test checks both). Every chunk owns its left column and top row as a highway (a bridge over water), so the world is connected by construction;
buildings never straddle a chunk and lanes lead from each building to the nearest highway. The start takes tens of milliseconds
even at 600x400. A save stores only the chunks you painted; the rest regenerates from the seed when you get there. Saves
from before this change still load (they keep their fixed 120x76 map).

## Real time in the hardcore modes (web only)

`normal` is turn-based. In hardcore (`living`) the world runs **live**: there
are no turns. A tick happens every `tick_ms` (700 ms by default), whatever you do.
An action takes effect at once and keeps you busy for the ticks it costs (a step is one tick, searching a crate two, forcing
a lock six), and the latest input you make while busy is queued and runs as soon as you are free. Menus, the bag and
the map do not stop the clock, and neither do events. Resting and sleeping are modes that pass in real time and stop
when something appears. A new survivor gets about 40 ticks of grace. You can pause (Settings).
While the page is away (a hidden tab, a closed phone) the world does not run: at most three seconds' worth of ticks are
played when you come back. The Python/terminal game is still turn-based in every mode.

## Dash and Endless are different here (web only)

`src/front.js` turns Dash into a pursuit: a tide of the dead rolls up the road behind you instead of a calendar, and the
finish is boarding a transport that is already loading, not a siege. `src/factions.js` and `src/saga.js` give the endless
world phases, factions that hold buildings as outposts, world events, people who live and work in your base, projects,
and three endings (cure, exodus, sanctuary). Both patch the scenario text exported from Python at load time, so the
terminal game keeps the old Dash and Endless. Everything is in the save (`front`, `saga`); older saves get a tide or a
city when they load. Tests: `test/tide.test.js`, `test/saga.test.js`.

## Battle: squads against the dead (web only)

A separate mode on the title screen (**Battle**), with its own setup and save (`outbreak.battle.v1`). It is WEGO: every
turn you give orders to four squads while nothing moves, then **EXECUTE** plays ten seconds of battle that you watch but
cannot change (x1, x2, x4 or skip). Engine: `src/battle.js` (pure, deterministic: the whole state, random stream included,
is plain JSON, so a saved battle goes on exactly as it would have). Front-end: `src/battle_ui.js`. Tests: `test/battle.test.js`.

* **Objectives**: *Hold the refuge* (ten turns from dusk into the dark; the dead inside wear it down; squads inside at the
  end of a turn restock ammunition) and *Bring them out* (seven survivors hide in three houses across the north, two or three in each, so no single trip saves
  enough: bring at least four to the EXIT, one six-tile stretch of the south edge, in ten turns. A squad at a door brings that
  house out, and the noise of the barricade coming down draws the dead nearby and sends more down from the north after them.
  Survivors are slow and their escort waits for them; near the EXIT they run the last stretch, and an escort inside it brings
  out everyone close. Each is tethered to its escort on the map; each house shows how many are still inside) and *Take the town*
  (twelve turns: four buildings marked A to D, each infested; a base is yours after four seconds with your men inside and
  nobody else, living or dead; bases you hold restock ammunition. A rival faction of the era comes from the north for the
  same bases and shoots at you and at the dead: raiders, the military (with a machine gun) or a cult that does not break;
  four squads on normal, three on easy, five on hard. Wipe them out and a column of reinforcements, announced with an
  amber band on the north edge, arrives with what they had left behind, never more than they started with: half their
  starting squads two turns later on easy, three quarters the next turn on normal, all of them on hard; one column on easy,
  two on normal, three on hard. Holding every base through a whole turn wins early, for you only once they have nobody left to send; otherwise
  whoever holds more at the end). The map labels what matters: REFUGE, SURVIVORS, EXIT and the bases, coloured
  by owner.
* **Your company** is bought on the setup screen from 13 points, one to five squads: riflemen (or the era's line) 3,
  shield squad 3, heavy weapon 4, scouts 2. Each objective offers a standard company to start from; the choice is kept for
  the next battle and stored in the save. The first squads take the posts nearest the danger.
* **Orders**: tap a squad (or its card), then tap a tile or drag a route; *Fire at will* / *Hold fire*; *Walk* / *Run*
  (nobody shoots while running); two hand-to-hand stances instead of shooting (no ammunition, no shots, and blows count even
  against the head-shot dead): *Charge* (with no route the squad closes in on the nearest enemy it can see, and each man
  goes for the closest one, formation or not) and *Hold ground* (nobody leaves the line; a man in his place strikes first,
  with a longer reach, a quarter harder, and the dead land a fifth fewer bites on a squad standing still); *Retreat* (the squad
  runs back to the refuge, else the nearest base you hold, else your own edge of the map, and turns to face what it left;
  Walk after it makes it a fighting withdrawal); one special action: shield squads build a barricade (four quiet seconds, four per
  battle; it stops the dead until they break it, and the living climb over it slowly, so it never walls your own men in), scouts throw a lure that calls the dead for two turns. Orders carry over between turns.
* **Squads** come from the era (longbowmen and Greek fire in 1348, M16s and an M60 in 1986, pulse rifles in the station).
  Every shot is noise and noise brings the dead; accuracy falls with range; in the dark you see and shoot five tiles.
  Morale falls with losses and when the dead swarm a squad; a broken squad runs for safety until it rallies.
* **The dead** come from the zombie preset: speed, sight, hearing, smell, how a bite spreads and how fast it turns a man,
  head-shot-only killing, the dead rising, fences that only the swarm climbs, the sun-shy dead that hide in buildings by
  day and burn in the open, spores in closed rooms, mutations that get worse each turn, and the specials (brutes break
  barricades, screamers call the horde, bloaters burst, leapers pounce, clickers hunt by sound).
* **Windows**: buildings have them (not the survivors' boarded-up house; the refuge's are shuttered and stronger). Sight and
  shots go through, people do not; someone inside behind one is hard to hit. The dead smash them in, and a broken window
  can be climbed through or barricaded.
* **Sneak** (a third pace with Walk and Run): half speed, and nobody notices the squad until it is close or opens fire
  (then for two seconds). Fire from hiding at a zombie that has noticed no one gets more head shots; in close combat
  such a zombie goes down quietly (triple damage). A rival squad shot from behind (its chevron shows where it looks) or
  from hiding loses morale more than three times as fast, and a squad standing still turns to face whoever shoots it.
* **Face**: tap the side a squad should watch (a squad on the move turns that way when it arrives); an arrow at each of
  your squads shows it. **The rivals play the same game**: they act only on what their men can see; their lookouts always
  sneak, and when they spot your men holding a base they want, one squad (two if they have three or more) sneaks round
  behind them, holding its fire until it is close.
* **Snipers**: scouts that stay still for two seconds in brush or inside a building are set up: longer range, better aim,
  and nobody (the dead or the rivals) notices them until close. Moving gives them away.
* **What you see while planning**: the next wave and where it comes in (red marks on the edge), and a red arrow on every
  zombie you can see, pointing where it is going.
* **The guide** (`BT_COACH`, `bt_coach`): the first battle (once in English, once in the campaign's castellano) shows six
  steps over the squad cards: pick a squad, give it a route, what the stances do, run the turn, how to read the status line
  and the report, and what the objective asks. A step waits for what it asks, for an OK, or for the turn to move on without
  it; the × closes it for good, and the battle menu brings it back.

## Campaign: Zona Norte (web only)

**Campaña: Zona Norte** on the title screen: the northern suburbs of Buenos Aires in 2026, fought with the Battle mode. Its
screens, events and names are in Rioplatense Spanish, and so are its battles: the campaign sets `cfg.lang: 'es'`, and the battle engine (`bt_L`, `BT_ES`) and screen (`T`) write every report, result, summary, order, hint and help line in castellano. Skirmishes stay in English, like the rest of the game. A test plays campaign battles of every kind to the end and fails on any English line.
Every district's clear/assault/defence battles are fought on a drawn map of it (`layout` in `CP_ZONES`, painted by
`bt_paint_layout`): the river where it is, the avenues, the rail lines, parks, and only its four places as the buildings
A to D (Puerto de Olivos and Estación Maipú with the Tren de la Costa in Olivos, the cathedral and the Hipódromo above the
barrancas in San Isidro, Tigre split by its river with one bridge, the Ford plant in Pacheco...). Hordes and rescues use
the generated maps.
Engine: `src/campaign.js` (pure and deterministic like a battle, saved under `outbreak.campaign.v1`); front-end:
`src/campaign_ui.js`; tests: `test/campaign.test.js`.

* **The map**: twenty districts linked as their real neighbours are, closely enough to play (Olivos, Florida, Villa
  Martelli, Munro, Martínez, San Isidro, Boulogne, San Fernando, Tigre, General Pacheco, Campo de Mayo, Nordelta, Escobar,
  Pilar, and to the west Carapachay, Villa Adelina, Villa Ballester, San Miguel, Don Torcuato and Benavídez), the river and
  the Delta to the east. You start in Florida with four squads named for barrios of Vicente López. Los Segadores hold Boulogne and
  General Pacheco on the Panamericana, los Milicos (the Fuerza de Tareas Conjunta) Campo de Mayo, Pilar and San Miguel, los Renacidos the
  cathedral in San Isidro; los del Unicenter in Martínez trade, and join you once their goodwill reaches four.
* **A day**: one operation on a district next to yours, fought as a battle with the district's own places as its buildings:
  *clear* it of the dead (Take the town with no rivals), *assault* a faction (their company and their reinforcements grow with
  the districts they hold), *rescue* survivors who signalled, *defend* a district under threat (a night Hold against a horde,
  or a defence starting inside your buildings against a faction), or *rest*. Abandoning a threatened district, trading with
  the Unicenter folk and refitting do not take the day.
* **The dead of a place** (`CP_LOCALS`): the drowned crawl out of the river in Olivos, San Isidro, Tigre and Nordelta (a
  third of the waves come up the bank), armoured soldiers walk Campo de Mayo, screaming patients San Fernando and San
  Miguel, bloated ones the plants of Pacheco and Pilar, leapers the open ground of Don Torcuato, Escobar and Benavídez. The
  district's panel says which.
* **Weather**: the sky of the day shows on the map's top bar and every battle that day is fought under it (clear six days
  in ten, rain a quarter, fog the rest; `BT_WEATHER`). Rain covers noise (the dead hear 40% less) and spoils the aim; fog
  cuts everyone's sight, the living's and the dead's (to 70%: four tiles in the dark instead of five). The first night of a
  campaign is always clear. Tuned on a night defence by a company worn down the day before (passive bot, normal): clear
  24/24, rain 24/24, fog 22/24; at the first cut (fog 55% sight, rain 85% aim) fog was 13/24 and rain 18/24. Standalone
  battles let you pick it, or draw it from the seed.
* **Ammunition is the campaign's real clock**: nothing restocks by itself, a company that fires at will empties every
  squad in one battle, a full reload of four squads costs about eight supplies, and the districts pay two or three a day.
  The map warns (`cp_company_ammo`) when the company is under 40%. Measured with a bot that fires at will and reloads to
  70% when it can: easy wins 5 of 6 (three through the last night, days 16 to 33); normal loses half its campaigns by day
  five, every one of them fought with empty magazines (the same defence of Florida with full ones: 12/12, in any weather).
* **Pace**: turns (as designed) or real time with pause, chosen when the campaign starts and switchable from its menu.
* **The company persists**: the men a squad loses stay lost (some are only wounded, below). Recruits fill the gaps; a new squad costs a recruit a man and
  supplies; machine-gun teams need the armoury at Campo de Mayo. Pacheco (the Ford plant) is a depot, San Fernando's hospital
  gives recruits.
* **Veterans** (`CP_RANKS`): a squad earns experience for every kill and every fight it comes back from (four for a win, two
  for a loss). Verdes, Fogueados (12), Veteranos (35), Curtidos (70): each rank aims 7% better, hits 10% harder hand to hand
  and holds 8 more morale, shown as stars on its cards. Recruits sent to fill its gaps water the experience down in proportion.
* **The wounded**: of the men a battle costs, half were only hurt if you held the field, three in ten if you did not. They
  come back to their squad in two days (one with San Fernando's hospital), or at once on a rest day; a squad that is gone
  sends them to the recruits.
* **Fortifying** a district you hold (`CP_FORT`: three supplies and a recruit, two levels, one a day, does not take the day):
  the next defence there starts with every window of the refuge (or the bases) boarded up at level one, so the dead come
  at the doors where you shoot, and two doors as well at level two, stronger the higher, with two more barricades to build
  per level. A boarded window does not let the living through either (the dead break the boards, then the glass). Measured
  with a passive bot on the last night: normal 8/12 unfortified, 11/12 at level two; hard 5/12 and 9/12; a faction picking one of your districts to come for passes over a fortified one more
  often. The dead do not care. A district lost loses its walls.
* **The night**: districts pay, the dead spread from the worst districts (and can overrun a faction's), and each faction
  acts on its plan (`CP_AI`): a plan drawn at random from what the faction is like, kept for a few days (Segadores one or
  two and fickle, Milicos three or four and steady, Renacidos in between), with a rumour when one that borders you changes
  it. *Expand* into an empty barrio (the Renacidos also into infested ones), *raid* one of yours, *feud* with another faction
  for a barrio (the Unicenter can fall), *loot* your supply runs (Segadores), *dig in* (clean their streets, maybe gather
  people), *regroup* (gather people: a squad more, up to two, the next time you meet them, shown on their districts; spent in
  that fight), *convert* (the Renacidos let the dead into a neighbour's streets). A threat nobody answers is a district lost. Then an encounter asks you to decide:
  refugees off the Mitre tracks, a Task Force truce for one of your districts, the Reapers' toll on the Panamericana, the
  Reborn's preachers, medicine for the Unicenter, a horde coming down Libertador that you can meet, block or lead into a
  rival's district, a signal from a rooftop, deserters, a police armoury. Each choice moves something on the map.
* **Hard from the first night** (`CP_DIFF`; normal is meant to be hard, easy is the gentler first version): a horde comes for
  Florida the first night; every battle costs a supply of fuel and food (without it nobody goes out; resting is free); you start with six supplies and
  two recruits; districts away from Florida start more infested and the empty ones get worse every five days; clearing a
  district is a real fight (bigger waves from three sides, more dead inside); factions come back after a day, and the company a faction fields grows with
  the barrios it holds (in an assault, one squad plus one for every two barrios; one fewer on easy, one more on hard), so a
  big faction is worn down before it is attacked: a measured sensible player wins an assault on normal about two times in
  five against a faction of two or three barrios and almost never against one of six; easy almost always, hard rarely. Losing a defence of Florida does not end it: home is sacked (half the supplies and recruits) and scarred (one
  level of the dead; a rest day cleans one).
* **A night held is graded**: a Hold that reaches the last turn is won, but how it was won follows you. *Clean* (no dead
  inside, the refuge at 60% or more) costs nothing. *Costly* (the dead got in, or the refuge is under 60%) costs two supplies
  of repairs and, if the dead were inside, one recruit. *By a hair* (the dead inside would have finished the refuge within
  one more turn, or it is under 25%) costs three supplies, a third of the recruits, a level of the dead in the district
  (never past 2: a night that held never loses the barrio by itself) and the spoils of victory. The battle screen says
  "The night held, barely" and how many seconds were left.
* **Ammunition is the squad's own**: what it does not fire comes back to the campaign with it, and goes into the next fight;
  reloading between battles (Reorganizar) costs one supply for half a load. A squad with none left fights hand to hand.
* **Restocking in the field is paid and optional**: in a campaign battle nothing restocks by itself. A squad inside the
  refuge or a base you hold can *Reabastecer* during the plan phase, once a turn: half its ammunition for one of the
  campaign's supplies (what is left after the day's cost travels with the battle, and what you spend is taken off after it).
* **The story** (`CP_STORY`): at three, six and eight districts the night brings a chapter instead of an encounter, each with
  a choice: the radio says Capital is lost and the General Paz is closing (tell everyone: +3 recruits, or keep it quiet: +3
  supplies); a deserter says what is behind it (Florida fortified a level, or +2 recruits); the General Paz falls (+4
  recruits or +5 supplies).
* **The last night** (`CP_FINALE`): ten districts no longer win by themselves. The next night it comes up Av. Maipú for
  Florida: a ten-turn hold at density 0.85 / 0.75 / 0.6 (easy / normal / hard, on top of the difficulty's own numbers),
  with whatever fortification Florida has. Hold it and the campaign is won. Lose it and the tide goes past the gym:
  two of your other districts fall to the dead, half the supplies go, Florida takes a scar, and it comes again once you
  hold ten. Left unanswered, Florida is sacked like any undefended threat.
* **The end**: the last night held, or five districts once the Segadores, the Milicos and the Renacidos hold nothing, wins.
  Florida overrun (three scars), or the whole company gone with fewer than four recruits to raise another, loses.
* **Campaign companies** are not held to the skirmish points budget: five squads of any kind take the field (a fifth
  line squad used to put a company over 13 points and the battle refused to start).

## Touch controls

* **Pad** (bottom left): hold to keep moving. The centre dot waits; hold it to rest.
* **Tap a tile** to walk there, enemies in view or not; you stop when you arrive, when you are hurt, or when you tap again. Something in the way gets walked around. Tap an enemy out of reach to walk up to it. Tap an adjacent enemy to hit it, a far enemy to
  shoot it (ranged weapon equipped). Long-press a tile to see what it is. Pinch to zoom.
* **ACT** changes with context: pick up, search, talk, sleep, unlock, rest.
* **FIRE**, **BAG**, **MENU**. The menu holds craft, documents, skills, places, throw, sneak, run, light, settings.
* A red **CUT IT OFF** button appears when an arm or leg bite can still be amputated.
* Settings: left-handed layout, zoom, tap-to-travel, vibration.
* **Apple Pencil**: once the pen has touched the screen, a palm resting on it is ignored (no stray taps, presses or pinch zoom) while the pen is down and for a moment after.

The run autosaves to the browser's local storage (every 100 turns, when the page is hidden, and from the
menu). If the browser blocks storage the game tells you and plays without saving.

## GitHub Pages (play from your phone)

`.github/workflows/pages.yml` builds the game, runs the engine tests and publishes `web/_site` (made by `web/pages.py`:
`index.html`, a real web manifest, icons and a service worker) on every push to `main`. One-time setup: repo
**Settings -> Pages -> Source: GitHub Actions**. Then open `https://<user>.github.io/outbreak/` on the phone and use
"Add to Home Screen" for a fullscreen, offline app. Saves live in that browser's local storage.
