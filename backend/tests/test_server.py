"""End to end tests over the Socket.IO layer, driving the bot ticker by hand."""
import time

import pytest

import app as server


@pytest.fixture(autouse=True)
def clean_rooms():
    for g in server.rooms.all():
        server.rooms.drop(g.code)
    server.sid_index.clear()
    server.memories.clear()
    server.pending.clear()
    yield


def latest(client, event="state"):
    frames = [f for f in client.get_received() if f["name"] == event]
    return frames[-1]["args"][0] if frames else None


def connect(name="Ann", player_id="human-1"):
    c = server.socketio.test_client(server.app)
    c.get_received()
    return c


def make_table(bots=2, difficulty="hard"):
    host = connect()
    host.emit("create_room", {"playerId": "human-1", "name": "Ann"})
    state = latest(host)
    code = state["code"]
    for _ in range(bots):
        host.emit("add_bot", {"difficulty": difficulty})
    return host, code


def drain(seconds=6.0, step=0.05):
    """Run the ticker until every room settles or the budget runs out."""
    end = time.time() + seconds
    while time.time() < end:
        for g in server.rooms.all():
            if g.deadline:
                g.deadline = 1.0  # a past timestamp: skip the UI pauses
            server.pending[g.code] = 0
        server.tick()
        time.sleep(step)
        if all(g.phase in ("lobby", "game_over") for g in server.rooms.all()):
            return


def test_health_endpoint():
    client = server.app.test_client()
    assert client.get("/api/health").get_json()["status"] == "ok"


def test_create_and_join_a_room():
    host, code = make_table(bots=0)
    assert len(code) == 4
    guest = connect()
    guest.emit("join_room", {"code": code, "playerId": "human-2", "name": "Bob"})
    state = latest(guest)
    assert [p["name"] for p in state["players"]] == ["Ann", "Bob"]
    assert state["youId"] == "human-2"
    assert next(p for p in state["players"] if p["isYou"])["name"] == "Bob"
    info = server.app.test_client().get(f"/api/room/{code}").get_json()
    assert info["exists"] and info["players"] == 2


def test_joining_a_missing_room_reports_an_error():
    guest = connect()
    guest.emit("join_room", {"code": "ZZZZ", "playerId": "x", "name": "Bob"})
    err = latest(guest, "game_error")
    assert err and "ZZZZ" in err["message"]


def test_only_the_host_can_start():
    host, code = make_table(bots=1)
    guest = connect()
    guest.emit("join_room", {"code": code, "playerId": "human-2", "name": "Bob"})
    guest.get_received()
    guest.emit("start_game")
    assert "host" in latest(guest, "game_error")["message"]
    assert server.rooms.get(code).phase == "lobby"


def test_add_and_remove_bots():
    host, code = make_table(bots=3)
    game = server.rooms.get(code)
    assert sum(p.is_bot for p in game.players) == 3
    bot_id = next(p.id for p in game.players if p.is_bot)
    host.emit("remove_player", {"playerId": bot_id})
    assert len(server.rooms.get(code).players) == 3


def test_settings_round_trip():
    host, code = make_table(bots=1)
    host.emit("update_settings", {"startCards": 4, "schedule": "down",
                                  "scoring": "bonus", "botSpeed": 0.4})
    s = server.rooms.get(code).settings
    assert (s.start_cards, s.schedule, s.scoring) == (4, "down", "bonus")


def test_bots_bid_and_play_a_whole_game_by_themselves():
    host, code = make_table(bots=3)
    host.emit("update_settings", {"startCards": 3, "schedule": "down",
                                  "botSpeed": 0.2})
    host.emit("start_game")
    game = server.rooms.get(code)
    assert game.phase == "bidding"
    host.disconnect()   # the server now covers the empty seat too
    drain(12.0)
    assert game.phase == "game_over", f"stuck in {game.phase}"
    assert len(game.round_results) == 3
    assert game.winner_ids
    for row in game.round_results:
        assert sum(r["tricks"] for r in row["rows"]) == row["cards"]


def test_a_human_can_bid_and_play_against_bots():
    host, code = make_table(bots=2)
    host.emit("update_settings", {"startCards": 2, "schedule": "down",
                                  "botSpeed": 0.2})
    host.emit("start_game")
    game = server.rooms.get(code)
    host.get_received()

    deadline = time.time() + 8
    plays = 0
    while game.phase not in ("game_over",) and time.time() < deadline:
        me = game.player("human-1")
        if game.phase == "bidding" and game.current_seat == me.seat:
            host.emit("place_bid", {"bid": game.bid_options("human-1")[0]})
        elif game.phase == "playing" and game.current_seat == me.seat:
            host.emit("play_card", {"card": game.playable_cards("human-1")[0].code})
            plays += 1
        else:
            if game.deadline:
                game.deadline = 1.0
            server.pending[code] = 0
            server.tick()
            time.sleep(0.02)
    assert game.phase == "game_over"
    assert plays >= 2


def test_illegal_moves_are_rejected_over_the_wire():
    host, code = make_table(bots=2)
    host.emit("update_settings", {"startCards": 3, "schedule": "down"})
    host.emit("start_game")
    game = server.rooms.get(code)
    host.get_received()
    while game.phase == "bidding" and game.current_seat != game.player("human-1").seat:
        server.pending[code] = 0
        server.tick()
        time.sleep(0.02)
    host.emit("play_card", {"card": "AS"})
    assert latest(host, "game_error") is not None
    host.emit("place_bid", {"bid": 99})
    assert latest(host, "game_error") is not None


def test_disconnect_hands_the_seat_to_a_bot_and_the_game_continues():
    host, code = make_table(bots=2)
    guest = connect()
    guest.emit("join_room", {"code": code, "playerId": "human-2", "name": "Bob"})
    host.emit("update_settings", {"startCards": 2, "schedule": "down",
                                  "botSpeed": 0.2})
    host.emit("start_game")
    game = server.rooms.get(code)
    guest.disconnect()
    host.disconnect()
    assert game.player("human-2").connected is False
    drain(8.0)
    assert game.phase == "game_over"


def test_reconnecting_restores_your_seat_and_hand():
    host, code = make_table(bots=1)
    guest = connect()
    guest.emit("join_room", {"code": code, "playerId": "human-2", "name": "Bob"})
    host.emit("update_settings", {"startCards": 5, "schedule": "down"})
    host.emit("start_game")
    guest.disconnect()
    again = connect()
    again.emit("join_room", {"code": code, "playerId": "human-2", "name": "Bob"})
    state = latest(again)
    assert state["youId"] == "human-2"
    assert len(state["hand"]) == 5
    assert server.rooms.get(code).player("human-2").connected is True
    assert len(server.rooms.get(code).players) == 3


def test_state_never_leaks_another_players_hand():
    host, code = make_table(bots=2)
    host.emit("update_settings", {"startCards": 6, "schedule": "down"})
    host.emit("start_game")
    host.get_received()
    host.emit("request_state")
    state = latest(host)
    mine = {c["code"] for c in state["hand"]}
    game = server.rooms.get(code)
    for bot in [p for p in game.players if p.is_bot]:
        assert not mine & {c.code for c in bot.hand}
    assert all("cardsLeft" in p and "hand" not in p for p in state["players"])
