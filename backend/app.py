"""Flask + Socket.IO server for Kachuful / Judgement."""
from __future__ import annotations

import os
import random
import socket
import sys
import threading
import time
from typing import Dict, Optional

from flask import Flask, jsonify, send_from_directory
from flask_socketio import SocketIO, emit, join_room, leave_room

from game.bots import CardMemory, choose_bid, choose_card
from game.engine import (PHASE_BIDDING, PHASE_GAME_OVER, PHASE_LOBBY,
                         PHASE_PLAYING, PHASE_ROUND_END, PHASE_TRICK_END, Game,
                         GameError)
from game.rules import legal_bids

STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

IS_PRODUCTION = os.environ.get("APP_ENV", "development").lower() == "production"

app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="")

_secret = os.environ.get("SECRET_KEY")
if not _secret:
    if IS_PRODUCTION:
        raise RuntimeError(
            "SECRET_KEY must be set in production. Render can generate one for "
            "you: see the `generateValue: true` entry in render.yaml.")
    _secret = "kachuful-dev-secret"
app.config["SECRET_KEY"] = _secret

app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0   # set per response instead, below

# Vite fingerprints these, so the name changes whenever the bytes do.
IMMUTABLE = ("/assets/", "/workbox-")
# These decide whether an update is ever noticed, so they must never be held by
# a browser, a proxy or a CDN.  A stale sw.js means an app that can never
# update itself again.
NEVER_CACHE = ("/sw.js", "/registerSW.js", "/manifest.webmanifest",
               "/index.html", "/")


@app.after_request
def cache_headers(response):
    from flask import request
    if not IS_PRODUCTION or request.path.startswith(("/api/", "/socket.io")):
        response.cache_control.no_store = True
        return response
    if request.path in NEVER_CACHE:
        response.cache_control.no_cache = True
        response.cache_control.max_age = 0
    elif request.path.startswith(IMMUTABLE):
        # send_file defaults to no-cache; clear it or it wins over max-age.
        response.cache_control.no_cache = None
        response.cache_control.public = True
        response.cache_control.max_age = 60 * 60 * 24 * 365
        response.cache_control.immutable = True
    else:
        # Icons and sounds keep their names between builds. The service worker
        # revisions them itself, so a day is plenty for the browser.
        response.cache_control.no_cache = None
        response.cache_control.public = True
        response.cache_control.max_age = 60 * 60 * 24
    return response

# The browser loads the game from this same server, so same-origin - the
# engineio default - is all we need.  ALLOWED_ORIGINS is there for the day the
# front end is served from somewhere else.
_origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]
CORS_ORIGINS = _origins if _origins else ([] if IS_PRODUCTION else "*")

socketio = SocketIO(app, cors_allowed_origins=CORS_ORIGINS, async_mode="threading",
                    ping_timeout=30, ping_interval=10)

from game.rooms import RoomManager  # noqa: E402

rooms = RoomManager()
sid_index: Dict[str, tuple] = {}          # socket id -> (room code, player id)
memories: Dict[str, tuple] = {}           # room code -> (round index, CardMemory, tricks noted)
pending: Dict[str, float] = {}            # room code -> earliest time for the next bot move
_rng = random.Random()


# --------------------------------------------------------------------- routes
@app.get("/api/health")
def health():
    return jsonify(status="ok", rooms=len(rooms.all()))


@app.get("/api/room/<code>")
def room_info(code):
    game = rooms.get(code)
    if not game:
        return jsonify(exists=False), 404
    return jsonify(exists=True, phase=game.phase, players=len(game.players),
                   names=[p.name for p in game.players])


def _spa():
    return send_from_directory(STATIC_DIR, "index.html")


@app.get("/")
def index():
    if os.path.exists(os.path.join(STATIC_DIR, "index.html")):
        return _spa()
    return ("<h1>Kachuful server is running</h1>"
            "<p>Start the Vite dev server, or run <code>npm run build</code> "
            "in <code>frontend/</code> to serve the app from here.</p>")


@app.errorhandler(404)
def spa_fallback(_e):
    if os.path.exists(os.path.join(STATIC_DIR, "index.html")):
        return _spa()
    return jsonify(error="not found"), 404


# -------------------------------------------------------------- broadcasting
def broadcast(game: Game) -> None:
    """Send every connected member of the room their own view of the state."""
    for sid, (code, pid) in list(sid_index.items()):
        if code == game.code:
            socketio.emit("state", game.serialize(pid), to=sid)


def fail(message: str) -> None:
    emit("game_error", {"message": message})


def _room_for(sid: str) -> Optional[tuple]:
    entry = sid_index.get(sid)
    if not entry:
        return None
    game = rooms.get(entry[0])
    return (game, entry[1]) if game else None


# ------------------------------------------------------------------- lobby io
@socketio.on("connect")
def on_connect():
    emit("connected", {"sid": _sid()})


def _sid() -> str:
    from flask import request
    return request.sid


@socketio.on("disconnect")
def on_disconnect():
    entry = sid_index.pop(_sid(), None)
    if not entry:
        return
    code, pid = entry
    game = rooms.get(code)
    if not game:
        return
    with rooms.lock:
        game.remove_player(pid)
    broadcast(game)


@socketio.on("create_room")
def on_create(data):
    pid = (data or {}).get("playerId") or _sid()
    name = (data or {}).get("name") or "Player"
    game = rooms.create(pid)
    with rooms.lock:
        game.add_player(pid, name)
    join_room(game.code)
    sid_index[_sid()] = (game.code, pid)
    emit("joined", {"code": game.code, "playerId": pid})
    broadcast(game)


@socketio.on("join_room")
def on_join(data):
    data = data or {}
    code = (data.get("code") or "").strip().upper()
    pid = data.get("playerId") or _sid()
    name = data.get("name") or "Player"
    game = rooms.get(code)
    if not game:
        return fail(f"No table found with code {code or '----'}.")
    with rooms.lock:
        existing = next((p for p in game.players if p.id == pid), None)
        if existing:
            existing.connected = True          # reconnecting to a seat
            game._say(f"{existing.name} is back.", "join")
            game._bump()
        else:
            try:
                game.add_player(pid, name)
            except GameError as exc:
                return fail(str(exc))
    join_room(code)
    sid_index[_sid()] = (code, pid)
    emit("joined", {"code": code, "playerId": pid})
    broadcast(game)


@socketio.on("leave_table")
def on_leave():
    entry = sid_index.pop(_sid(), None)
    if not entry:
        return
    code, pid = entry
    game = rooms.get(code)
    if game:
        with rooms.lock:
            game.remove_player(pid)
        leave_room(code)
        broadcast(game)


def _host_action(handler):
    """Wrap a handler so only the host may run it."""
    def wrapped(data=None):
        found = _room_for(_sid())
        if not found:
            return fail("You are not at a table.")
        game, pid = found
        if pid != game.host_id:
            return fail("Only the host can do that.")
        try:
            with rooms.lock:
                handler(game, pid, data or {})
        except GameError as exc:
            return fail(str(exc))
        broadcast(game)
        schedule(game)
    wrapped.__name__ = handler.__name__
    return wrapped


socketio.on("add_bot")(_host_action(
    lambda game, pid, data: game.add_bot((data.get("difficulty") or "hard"))))
socketio.on("remove_player")(_host_action(
    lambda game, pid, data: game.remove_player(data.get("playerId"))))
socketio.on("update_settings")(_host_action(
    lambda game, pid, data: game.update_settings(
        start_cards=data.get("startCards"), schedule=data.get("schedule"),
        scoring=data.get("scoring"), no_trump_every=data.get("noTrumpEvery"),
        bot_speed=data.get("botSpeed"))))
socketio.on("play_again")(_host_action(lambda game, pid, data: game.play_again()))


@socketio.on("start_game")
def on_start(_data=None):
    found = _room_for(_sid())
    if not found:
        return fail("You are not at a table.")
    game, pid = found
    if pid != game.host_id:
        return fail("Only the host can start the game.")
    try:
        with rooms.lock:
            game.start_game()
            memories[game.code] = (game.round_index, CardMemory(len(game.players)), 0)
    except GameError as exc:
        return fail(str(exc))
    broadcast(game)
    schedule(game)


# -------------------------------------------------------------------- moves
@socketio.on("place_bid")
def on_bid(data):
    found = _room_for(_sid())
    if not found:
        return fail("You are not at a table.")
    game, pid = found
    try:
        with rooms.lock:
            game.place_bid(pid, (data or {}).get("bid"))
    except GameError as exc:
        return fail(str(exc))
    broadcast(game)
    schedule(game)


@socketio.on("play_card")
def on_play(data):
    found = _room_for(_sid())
    if not found:
        return fail("You are not at a table.")
    game, pid = found
    try:
        with rooms.lock:
            game.play_card(pid, (data or {}).get("card"))
    except GameError as exc:
        return fail(str(exc))
    broadcast(game)
    schedule(game)


@socketio.on("continue_round")
def on_continue(_data=None):
    found = _room_for(_sid())
    if not found:
        return
    game, pid = found
    with rooms.lock:
        if game.phase == PHASE_TRICK_END:
            game.resolve_trick()
        elif game.phase == PHASE_ROUND_END:
            game.next_round()
            memories[game.code] = (game.round_index, CardMemory(len(game.players)), 0)
    broadcast(game)
    schedule(game)


@socketio.on("request_state")
def on_request_state(_data=None):
    found = _room_for(_sid())
    if found:
        emit("state", found[0].serialize(found[1]))


@socketio.on("react")
def on_react(data):
    found = _room_for(_sid())
    if not found:
        return
    game, pid = found
    emoji = str((data or {}).get("emoji", ""))[:2]
    if emoji:
        socketio.emit("reaction", {"playerId": pid, "emoji": emoji}, to=game.code)


# ------------------------------------------------------------- the bot driver
def _memory_for(game: Game) -> CardMemory:
    entry = memories.get(game.code)
    if not entry or entry[0] != game.round_index or \
            entry[1].num_players != len(game.players):
        mem = CardMemory(len(game.players))
        memories[game.code] = (game.round_index, mem, 0)
        return mem
    return entry[1]


def _sync_memory(game: Game) -> None:
    """Feed completed tricks into the room's shared card memory."""
    entry = memories.get(game.code)
    mem = _memory_for(game)
    noted = entry[2] if entry and entry[0] == game.round_index else 0
    if game.last_trick and game.trick_number > noted:
        mem.note_trick(game.last_trick)
        memories[game.code] = (game.round_index, mem, game.trick_number)


def schedule(game: Game, delay: Optional[float] = None) -> None:
    """Ask the ticker to look at this room soon."""
    speed = max(0.2, game.settings.bot_speed)
    if delay is None:
        delay = _rng.uniform(0.55, 1.15) * speed
    pending[game.code] = time.time() + delay


def _auto_player(game: Game):
    """The seat that the server should play for: a bot, or an absent human."""
    p = game.active_player
    if p and (p.is_bot or not p.connected):
        return p
    return None


def take_bot_turn(game: Game) -> bool:
    """Play one bot move.  Returns True when the state changed."""
    p = _auto_player(game)
    if not p:
        return False
    difficulty = p.difficulty if p.is_bot else "hard"
    mem = _memory_for(game)
    if game.phase == PHASE_BIDDING:
        allowed = legal_bids(game.cards_this_round, [q.bid for q in game.players
                                                     if q.bid is not None],
                             p.seat == game.dealer_seat)
        banned = next((b for b in range(game.cards_this_round + 1)
                       if b not in allowed), None)
        bid = choose_bid(p.hand, game.trump, len(game.players),
                         game.cards_this_round, banned, difficulty, _rng,
                         seen=mem.played)
        game.place_bid(p.id, bid)
        return True
    if game.phase == PHASE_PLAYING:
        n = len(game.players)
        leader = game.trick[0]["seat"] if game.trick else p.seat
        order = [(leader + i) % n for i in range(n)]
        sizes = {q.seat: len(q.hand) for q in game.players}
        card = choose_card(list(p.hand), game.trick, game.trump, p.seat, order,
                           sizes, p.bid or 0, p.tricks, mem, difficulty, _rng)
        game.play_card(p.id, card.code)
        return True
    return False


def tick() -> None:
    now = time.time()
    for game in rooms.all():
        try:
            changed = False
            with rooms.lock:
                if game.phase == PHASE_TRICK_END:
                    _sync_memory(game)
                    if game.deadline and now >= game.deadline:
                        game.resolve_trick()
                        changed = True
                elif game.phase == PHASE_ROUND_END:
                    _sync_memory(game)
                    if game.deadline and now >= game.deadline:
                        game.next_round()
                        changed = True
                elif game.phase in (PHASE_BIDDING, PHASE_PLAYING):
                    due = pending.get(game.code)
                    if _auto_player(game):
                        if due is None:
                            schedule(game)
                        elif now >= due:
                            pending.pop(game.code, None)
                            changed = take_bot_turn(game)
                            if _auto_player(game):
                                schedule(game)
                    else:
                        pending.pop(game.code, None)
            if changed:
                broadcast(game)
        except Exception as exc:  # pragma: no cover - keep the ticker alive
            app.logger.exception("tick failed for room %s: %s", game.code, exc)


def ticker_loop() -> None:  # pragma: no cover - background thread
    sweep_at = time.time() + 300
    while True:
        tick()
        if time.time() > sweep_at:
            rooms.sweep()
            sweep_at = time.time() + 300
        time.sleep(0.12)


_ticker_lock = threading.Lock()
_ticker_started = False


def start_ticker() -> None:
    """Start the background driver exactly once. Safe to call repeatedly."""
    global _ticker_started
    with _ticker_lock:
        if _ticker_started:
            return
        _ticker_started = True
        threading.Thread(target=ticker_loop, daemon=True, name="bot-ticker").start()


# A WSGI server - gunicorn in production - imports this module and never calls
# main(), so the driver has to start on import or the bots would sit there
# forever and no trick would ever resolve.  The tests drive tick() by hand, so
# they turn it off to avoid racing against it.
if os.environ.get("BOT_TICKER", "on").lower() != "off" and "pytest" not in sys.modules:
    start_ticker()


DEFAULT_PORT = 5001


def port_is_free(port: int, host: str = "0.0.0.0") -> bool:
    """True when we can actually bind this port right now."""
    if not 1 <= port <= 65535:
        return False
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind((host, port))
        except OSError:
            return False
    return True


def find_port(preferred: int = DEFAULT_PORT, host: str = "0.0.0.0",
              attempts: int = 20) -> int:
    """The first free port at or above ``preferred``.

    Ports get taken - macOS listens on 5000 for AirPlay Receiver, and an old
    copy of this server may still be running - so rather than dying with
    "address already in use" we walk up until something is free.  If the whole
    range is busy we let the operating system hand us any free port.
    """
    for port in range(preferred, preferred + max(1, attempts)):
        if port_is_free(port, host):
            return port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.bind((host, 0))
        return probe.getsockname()[1]


def main() -> None:  # pragma: no cover
    host = os.environ.get("HOST", "0.0.0.0")
    preferred = int(os.environ.get("PORT", DEFAULT_PORT))
    # STRICT_PORT=1 refuses to move - for when something downstream (a proxy,
    # a dev server) has been told exactly where to find us.
    strict = os.environ.get("STRICT_PORT") == "1"
    port = preferred if strict else find_port(preferred, host)

    start_ticker()
    if port != preferred:
        why = (" (on macOS that is usually AirPlay Receiver: "
               "System Settings > General > AirDrop & Handoff)"
               if preferred == 5000 else "")
        print(f"\n  Port {preferred} is already in use{why}.")
        print(f"  Using port {port} instead.")
    print(f"\n  Kachuful Judgement -> http://localhost:{port}\n")

    try:
        socketio.run(app, host=host, port=port, debug=False,
                     allow_unsafe_werkzeug=True)
    except OSError as exc:
        print(f"\n  Could not start on port {port}: {exc}")
        if strict:
            print("  STRICT_PORT=1 is set, so no other port was tried. "
                  "Unset it or choose a free port.")
        raise SystemExit(1)


if __name__ == "__main__":  # pragma: no cover
    main()
