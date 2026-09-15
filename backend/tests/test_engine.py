import random

import pytest

from game.cards import Card
from game.engine import (PHASE_BIDDING, PHASE_GAME_OVER, PHASE_LOBBY,
                         PHASE_PLAYING, PHASE_ROUND_END, PHASE_TRICK_END, Game,
                         GameError)
from game.rules import MAX_PLAYERS


def make_game(n=4, cards=3, schedule="down", seed=42):
    g = Game("TEST", "p0", random.Random(seed))
    for i in range(n):
        g.add_player(f"p{i}", f"P{i}")
    g.update_settings(start_cards=cards, schedule=schedule)
    g.start_game()
    return g


def bid_everyone(g, bids=None):
    """Bid around the table, defaulting to a legal bid for each seat."""
    while g.phase == PHASE_BIDDING:
        p = g.active_player
        options = g.bid_options(p.id)
        want = (bids or {}).get(p.id)
        g.place_bid(p.id, want if want in options else options[0])


def play_round(g):
    while g.phase in (PHASE_PLAYING, PHASE_TRICK_END):
        if g.phase == PHASE_TRICK_END:
            g.resolve_trick()
            continue
        p = g.active_player
        g.play_card(p.id, g.playable_cards(p.id)[0].code)


def test_lobby_rules():
    g = Game("T", "p0")
    g.add_player("p0", "Ann")
    with pytest.raises(GameError, match="at least 2"):
        g.start_game()
    g.add_bot()
    g.start_game()
    assert g.phase == PHASE_BIDDING


def test_bot_tables_are_not_the_same_every_game():
    def table(seed):
        g = Game("T", "p0", random.Random(seed))
        for _ in range(4):
            g.add_bot("medium")
        return tuple((p.name, p.avatar) for p in g.players)

    assert len({table(seed) for seed in range(20)}) >= 19


def test_bot_personalities_stay_hidden_from_the_table():
    g = Game("T", "p0")
    g.add_player("p0", "Ann")
    g.add_bot("easy")
    blob = repr(g.serialize("p0"))
    assert "boldness" not in blob and "profile" not in blob
    assert "easy" in blob, "difficulty is still shown, only the profile is not"


def test_duplicate_names_are_disambiguated():
    g = Game("T", "p0")
    g.add_player("p0", "Ann")
    assert g.add_player("p1", "Ann").name == "Ann 2"
    assert g.add_player("p2", "ann").name == "ann 3"  # keeps their own casing


def test_table_capacity():
    g = Game("T", "p0")
    for i in range(MAX_PLAYERS):
        g.add_player(f"p{i}", f"P{i}")
    with pytest.raises(GameError, match="full"):
        g.add_player("spare", "Spare")


def test_a_full_table_still_gets_a_real_round():
    g = make_game(MAX_PLAYERS, cards=None)
    assert g.cards_this_round >= 4
    assert len({c for p in g.players for c in p.hand}) == \
        MAX_PLAYERS * g.cards_this_round


def test_deal_sizes_and_trump():
    g = make_game(4, 3)
    assert all(len(p.hand) == 3 for p in g.players)
    assert g.trump == "S"
    assert len({c for p in g.players for c in p.hand}) == 12


def test_bidding_starts_left_of_dealer_and_ends_with_dealer():
    g = make_game(4, 3)
    assert g.current_seat == (g.dealer_seat + 1) % 4
    seats = []
    while g.phase == PHASE_BIDDING:
        p = g.active_player
        seats.append(p.seat)
        g.place_bid(p.id, g.bid_options(p.id)[0])
    assert seats[-1] == g.dealer_seat
    assert len(seats) == 4


def test_dealer_cannot_balance_the_bids():
    g = make_game(3, 3)
    order = [(g.dealer_seat + 1 + i) % 3 for i in range(3)]
    g.place_bid(g.seat_player(order[0]).id, 1)
    g.place_bid(g.seat_player(order[1]).id, 1)
    dealer = g.seat_player(g.dealer_seat)
    with pytest.raises(GameError, match="add up"):
        g.place_bid(dealer.id, 1)
    assert 1 not in g.bid_options(dealer.id)
    g.place_bid(dealer.id, 0)
    assert g.phase == PHASE_PLAYING


def test_out_of_turn_moves_are_rejected():
    g = make_game(4, 3)
    other = g.seat_player(g.current_seat + 1)
    with pytest.raises(GameError, match="not your turn"):
        g.place_bid(other.id, 0)
    with pytest.raises(GameError, match="not bidding time|cannot play"):
        g.play_card(g.active_player.id, g.active_player.hand[0].code)


def test_bad_bid_values_rejected():
    g = make_game(4, 3)
    p = g.active_player
    for bad in (-1, 4, "x", None):
        with pytest.raises(GameError):
            g.place_bid(p.id, bad)


def test_leader_is_left_of_dealer_and_trick_winner_leads_next():
    g = make_game(4, 2)
    dealer = g.dealer_seat
    bid_everyone(g)
    assert g.current_seat == (dealer + 1) % 4
    for _ in range(4):
        p = g.active_player
        g.play_card(p.id, g.playable_cards(p.id)[0].code)
    assert g.phase == PHASE_TRICK_END
    winner = g.last_trick_winner
    g.resolve_trick()
    assert g.phase == PHASE_PLAYING
    assert g.current_seat == winner


def test_must_follow_suit():
    g = make_game(4, 5)
    bid_everyone(g)
    leader = g.active_player
    lead = leader.hand[0]
    g.play_card(leader.id, lead.code)
    nxt = g.active_player
    offsuit = [c for c in nxt.hand if c.suit != lead.suit]
    onsuit = [c for c in nxt.hand if c.suit == lead.suit]
    if onsuit and offsuit:
        with pytest.raises(GameError, match="follow suit"):
            g.play_card(nxt.id, offsuit[0].code)


def test_cannot_play_a_card_you_do_not_hold():
    g = make_game(4, 3)
    bid_everyone(g)
    p = g.active_player
    missing = next(c for c in [Card(r, s) for s in "SDCH" for r in "23456789TJQKA"]
                   if c not in p.hand)
    with pytest.raises(GameError, match="not in your hand"):
        g.play_card(p.id, missing.code)
    with pytest.raises(GameError, match="does not exist"):
        g.play_card(p.id, "ZZ")


def test_tricks_sum_to_the_cards_dealt():
    g = make_game(4, 5)
    bid_everyone(g)
    play_round(g)
    assert g.phase == PHASE_ROUND_END
    assert sum(p.tricks for p in g.players) == 5
    assert all(not p.hand for p in g.players)


def test_scoring_applied_at_round_end():
    g = make_game(4, 3)
    bid_everyone(g)
    play_round(g)
    for p in g.players:
        expected = 10 + p.bid if p.bid == p.tricks else 0
        assert p.score == expected
    assert g.round_results[0]["round"] == 1


def test_dealer_rotates_each_round():
    g = make_game(4, 2)
    first_dealer = g.dealer_seat
    bid_everyone(g)
    play_round(g)
    g.next_round()
    assert g.dealer_seat == (first_dealer + 1) % 4
    assert g.cards_this_round == 1
    assert g.trump == "D"


def test_full_game_completes_and_declares_a_winner():
    g = make_game(3, 3, schedule="down_up")
    total_rounds = len(g.schedule)
    guard = 0
    while g.phase != PHASE_GAME_OVER:
        guard += 1
        assert guard < 500, "game did not terminate"
        if g.phase == PHASE_BIDDING:
            bid_everyone(g)
        elif g.phase in (PHASE_PLAYING, PHASE_TRICK_END):
            play_round(g)
        elif g.phase == PHASE_ROUND_END:
            g.next_round()
    assert len(g.round_results) == total_rounds
    assert g.winner_ids
    top = max(p.score for p in g.players)
    assert all(g.player(pid).score == top for pid in g.winner_ids)


def test_play_again_returns_to_lobby():
    g = make_game(2, 1, schedule="down")
    bid_everyone(g)
    play_round(g)
    g.next_round()
    assert g.phase == PHASE_GAME_OVER
    g.play_again()
    assert g.phase == PHASE_LOBBY
    assert all(p.score == 0 and not p.hand for p in g.players)


def test_serialize_hides_other_hands():
    g = make_game(4, 5)
    view = g.serialize("p1")
    assert len(view["hand"]) == 5
    assert view["youId"] == "p1"
    assert all("hand" not in p for p in view["players"])
    assert all(p["cardsLeft"] == 5 for p in view["players"])
    spectator = g.serialize(None)
    assert spectator["hand"] == []


def test_serialize_marks_playable_cards_only_on_your_turn():
    g = make_game(4, 4)
    bid_everyone(g)
    active = g.active_player
    assert any(c["playable"] for c in g.serialize(active.id)["hand"])
    waiting = g.seat_player(g.current_seat + 1)
    assert not any(c["playable"] for c in g.serialize(waiting.id)["hand"])


def test_disconnect_mid_game_keeps_the_seat():
    g = make_game(3, 3)
    g.remove_player("p1")
    assert len(g.players) == 3
    assert g.player("p1").connected is False


def test_settings_locked_after_start():
    g = make_game(3, 3)
    with pytest.raises(GameError, match="locked"):
        g.update_settings(scoring="bonus")
