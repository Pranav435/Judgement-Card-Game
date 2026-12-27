# Kachuful · Judgement

The classic Indian trick-taking game (also called Judgement, Kachu Ful, or Oh Hell)
as an online multiplayer web game — Flask + Socket.IO on the back, React on the
front, with card-counting bots to fill empty seats.

```bash
./run.sh              # builds the UI and serves everything, printing the URL
```

It listens on port 5001 by default, and if that is busy it moves to the next free
port and tells you which one.

Open the link, create a table, share the four-letter code (or the invite link) with
your friends, and top up the table with bots.

There's more about Judgement on [Pranav Bhaven Savla's website](https://blindiephoenix.com/work/judgement).

---

## The rules it implements

| | |
|---|---|
| **Players** | 2–10 |
| **Deal** | 13 cards each, then 12, 11 … down to 1, and back up to 13. Fewer with more players, and the pattern is configurable. |
| **Trump** | Rotates with the name of the game — **Ka**ri ♠, **Chu**kat ♦, **Fu**li ♣, **L**al ♥ — one suit per round, repeating. |
| **Bidding** | Starts left of the dealer and goes clockwise. The dealer bids last and **may not** make the bids add up to the number of tricks, so somebody always misses. |
| **Play** | Left of the dealer leads. Follow the led suit if you can; if not, play anything, trumps included. Highest trump takes it, else highest card of the led suit. The winner leads next. |
| **Scoring** | Exactly your bid → **10 + bid** (so nil is worth 10). Miss it either way → nothing. |
| **Dealer** | Rotates one seat each round. |

House rules you can switch on in the lobby: *bonus* scoring (10 + bid²), *penalty*
scoring (−10 per trick off), a no-trump round every 4th or 5th hand, a shorter
down-only round pattern, and the starting hand size.

## The bots

Three difficulties, all of them playing a real game rather than picking at random.

**Bidding** is a Monte Carlo rollout. The bot deals the unseen cards to its
opponents dozens of times, plays each hand out with a fast policy, and bids the
average number of tricks it took. A hard bot runs 38–62 simulations, a medium one
9–22, and an easy one falls back to a hand-strength heuristic plus noise.

**Every bot is its own player.** Difficulty fixes how *well* a seat plays; a
personality rolled from that difficulty's band decides how. One medium bot is a
habitual over-bidder, another hedges; one chases a trick it only probably wins,
another waits for a certainty. The bands never overlap on the traits that decide
strength, so a hard bot is still reliably harder than a medium one however the dice
land — and none of it is shown to the table, because reading an opponent is the
game. Names and avatars are drawn at random from a pool of 252, so a regular player
rarely sees the same table twice.

**Card play** is a counting policy. It remembers every card played and every void it
has seen (a player who failed to follow suit can only ever ruff), works out the
probability that a candidate card survives everyone still to play, and then plays to
its bid: it takes the cheapest trick that will hold while it still needs tricks, and
sheds its highest safe loser once it has enough. Overbid and it starts ducking on
purpose — going over is just as costly as coming up short.

Measured over 60 rounds against medium opponents, hard bots hit their bid exactly
**~57%** of the time against **~23%** for random play.

If a human drops out mid-game the server plays their seat with a hard bot so the
table keeps moving, and hands the seat back the moment they reconnect.

## Accessibility

The game is built to be played without sight and without a mouse.

- **Screen readers** — two live regions: everything at the table is narrated
  politely, and anything needing action interrupts. Every card, seat and score
  carries a text label ("Ten of Hearts. Cannot play, you must follow Spades."), and
  <kbd>T</kbd> reads the whole table state aloud on demand.
- **Keyboard** — the hand is one tab stop with a roving tabindex: <kbd>←</kbd>
  <kbd>→</kbd> to move, <kbd>Enter</kbd> to play. <kbd>0</kbd>–<kbd>9</kbd> place a
  bid, <kbd>S</kbd> mutes, <kbd>?</kbd> opens help, <kbd>Esc</kbd> closes dialogs.
  Dialogs trap focus and give it back where it came from.
- **Never colour alone** — suits carry symbols and names, made and missed bids carry
  shape and text, and there is a high-contrast mode.
- **Motion** — respects `prefers-reduced-motion`, with a manual override.
- **Targets** — 44px minimum, and a larger-cards option.
- Unplayable cards stay focusable and *explain* themselves rather than vanishing
  from the tab order.

## Sound

Seventeen recorded samples from [Kenney](https://kenney.nl)'s **Casino Audio**,
**Interface Sounds** and **Music Jingles** packs — real riffled shuffles, cards
snapping onto the table, a pizzicato lift when you take a trick, a steel-drum
flourish when you win. All CC0 (public domain, no attribution required), trimmed,
loudness-matched by RMS, downmixed to mono and encoded as 80 kbps MP3: **204 KB for
the lot**. Provenance and processing are recorded in
[`public/sounds/CREDITS.txt`](frontend/public/sounds/CREDITS.txt).

They play through the Web Audio API rather than `<audio>` elements, so cues can
overlap without clipping or restart latency, and the files download the moment the
page loads and decode as soon as a gesture lets a context open. Dealing and playing
each have four variants picked at random so a long round never sounds like a loop,
and a bid's pitch rises with its size.

If a sample has not arrived — a cold first click, a flaky connection, an offline tab —
a [synthesised fallback](frontend/src/lib/soundSynth.js) stands in, so the table is
never unexpectedly silent. Both paths are covered by
[browser tests](frontend/e2e/sound.spec.js).

## Layout

One responsive table layout from a 360px phone to a widescreen desktop. Seats are
placed around an ellipse with *you* always at the bottom, so the table reads the same
with two players or ten — a full table flattens the ellipse, zig-zags its seats onto
two arcs on a phone, and trims the chips to what changes during a hand. The
scoreboard is a side panel on desktop and a full-screen
sheet on mobile; card size, fan spread and chrome all scale down, and short landscape
screens drop the extras to keep the hand visible.

---

## Installable app (PWA)

The game installs to a phone home screen or a desktop dock — Chrome offers "Install",
Safari on iOS uses Share → Add to Home Screen — and opens standalone, without browser
chrome.

**Offline.** The shell is precached, so the app opens with no connection instead of
showing a dinosaur. It cannot deal a hand offline — every game is played against
people and bots on the server — so it says so plainly and disables the buttons that
would fail. It distinguishes two situations that look the same to most apps and feel
very different to a player: *you* have no connection (`navigator.onLine`), and *the
server* is not answering though your connection is fine. `navigator.onLine` is only
trusted when it says no; a laptop on wifi with no route out still reports true, so
the socket's own state answers the second question.

**Live updates.** The service worker registers with `skipWaiting` off, so a new build
never swaps itself in under a hand in progress. The app checks for one whenever it
comes to the foreground — for an installed PWA, the moment somebody opens it — and
then decides:

- **Not mid-game** → it installs and reloads immediately, within a second of opening.
  This is the "open it and it is up to date" case.
- **Mid-game** → it waits, tells you a new version is ready, and offers *Update now*
  if you would rather not finish the hand.

**Back button and back gesture.** Both go through the same `popstate`, and
[`backStack.js`](frontend/src/lib/backStack.js) keeps one history entry per open
layer. Back closes the innermost thing: a dialog, then the scoreboard drawer, then
the table. Backing out of a hand in play asks first — a bot takes your seat and you
can return with the same code, but it should not happen by accident. Back on the bare
home screen leaves the app, the way a native one would.

The hook holds a single invariant — *history entries owned == active layers* — and
reconciles to it rather than tracking deltas. That is what keeps it correct when Back
closes nothing and opens something instead, which is exactly what the leave
confirmation does.

## Deploying to Render

**You do not need a database.** Nothing here is persisted: rooms, hands and scores
live in the web service's memory for the half hour a game lasts and are gone when it
ends. There are no accounts, no history, nothing that survives a restart. A Postgres
instance would sit there empty.

What actually matters is the opposite constraint — everything being in memory means
**one instance, one worker**. Two workers would deal two different games to players
who think they are at the same table. The Dockerfile pins `--workers 1` and gets its
concurrency from threads, which share that memory, and there is a
[test](backend/tests/test_production.py) that fails if anyone changes it.

### Deploy

```bash
git remote add origin git@github.com:<you>/kachuful.git
git push -u origin main
```

Then on Render: **New → Blueprint**, pick the repo. [`render.yaml`](render.yaml)
describes the whole service — Docker runtime, health check on `/api/health`, and a
generated `SECRET_KEY`. Nothing to fill in by hand.

The [`Dockerfile`](Dockerfile) is two stages: Node builds the React app, then a slim
Python image serves it. The runtime image has no Node in it.

### The server

`gunicorn --worker-class gthread --workers 1 --threads 24`. Not gevent or eventlet:
`simple-websocket` pulls the raw socket out of `gunicorn.socket`, so **gthread gives
real WebSockets with no monkey-patching** — and eventlet does not support Python
3.13 at all. Verified by running the entire Playwright suite against gunicorn in
production mode, and by checking the browser actually opens
`transport=websocket` rather than falling back to long-polling.

### Free plan caveat

Free instances **sleep after 15 minutes with no traffic**, and a sleeping instance
forgets every game in progress. In practice a game in play keeps itself awake — the
Socket.IO connection pings every 10 seconds, which counts as traffic — so the risk is
a table sitting idle in the lobby, plus a ~50 second cold start for the first visitor
after a quiet spell. If you are playing with friends regularly, the **$7 Starter
plan** removes both problems. Change `plan: free` to `plan: starter` in
[`render.yaml`](render.yaml).

### Configuration on Render

| Variable | | |
|---|---|---|
| `APP_ENV` | `production` | set by the blueprint; turns on the checks below |
| `SECRET_KEY` | generated | **required** in production — the app refuses to boot without it |
| `PORT` | set by Render | gunicorn binds it |
| `ALLOWED_ORIGINS` | unset | only needed if you ever serve the front end from another domain |

In production the app also refuses cross-origin socket connections (the browser
loads the game from the same server, so it never needs them), caches hashed assets
for a year, and never caches `index.html` — otherwise a deploy would not reach
anyone who already had the page open.

### If you outgrow one instance

You would need two things, not one: a Redis message queue so Socket.IO can fan events
between processes, **and** somewhere shared to keep the games themselves, because the
`Game` objects live in one process's heap. That is a real piece of work, not a config
change. One instance comfortably handles far more tables than a game you play with
friends will ever need.

## Development

```bash
./dev.sh              # Flask on :5001 + Vite with hot reload on :5173
```

```bash
.venv/bin/python -m pytest backend/tests   # 84 tests: cards, rules, engine, bots, sockets, ports, deploy config
cd frontend && npx vitest run              # 24 component and asset tests
cd frontend && npx playwright test         # 32 end-to-end, desktop and mobile
```

The Playwright suite needs the server running (`./run.sh` in another terminal). It
plays a whole game through the real UI, plays a hand using only the keyboard, sits
two browsers at one table, checks the live regions and labels, and asserts nothing
on the table drifts off screen — that last one caught a real bug where
framer-motion's transform quietly defeated the CSS centring on the bid panel, the
seats and every card played. A separate [sound suite](frontend/e2e/sound.spec.js)
checks every file loads, that a played card really uses the recording rather than
the fallback, that muting works, and that blocking the files falls back to synthesis.

### Layout

```
backend/
  app.py             Socket.IO server, room plumbing, the bot ticker
  game/
    cards.py         cards, dealing, who wins a trick, what is legal to play
    rules.py         round schedule, trump rotation, the dealer's hook, scoring
    engine.py        the game state machine - pure, no sockets or timers
    bots.py          Monte Carlo bidding and the counting play policy
    rooms.py         room registry
  tests/             pytest
Dockerfile           two stage build: Node builds the UI, Python serves it
render.yaml          the Render blueprint
frontend/
  src/
    components/      Home, Lobby, Table, Hand, Seat, TrickArea, BidPanel, …
    lib/             socket, sound, layout maths, preferences
    styles/          design tokens, base, card, layout
  public/sounds/     the CC0 audio, with credits
  public/icons/      app icons, rendered from HTML in Chromium
  e2e/update.spec.js a stand-in deployment, to test auto-update for real
  e2e/               Playwright
```

The engine never touches the network, so the whole rulebook is testable in
milliseconds; `app.py` is the only place that knows about sockets, threads and the
pauses that make the table feel like a table.

### Configuration

| Variable | Default | |
|---|---|---|
| `PORT` | `5001` | preferred port — if it is taken the server walks up to the next free one and prints where it landed |
| `STRICT_PORT` | | set to `1` to refuse to move off `PORT` and fail loudly instead |
| `HOST` | `0.0.0.0` | interface to bind |
| `SECRET_KEY` | dev value | set this in production |
| `REBUILD=1` | | force `run.sh` to rebuild the UI |

Port 5000 is worth avoiding on a Mac: AirPlay Receiver holds it (System Settings →
General → AirDrop & Handoff). `PORT=5000 ./run.sh` will step over it rather than
fail, but 5001 is the saner default. `dev.sh` resolves the API port before starting
Vite and pins it with `STRICT_PORT=1`, so the dev proxy can never end up pointing at
the wrong place.
