import pytest

from game.rules import (build_schedule, forbidden_bid, legal_bids,
                        max_cards_for, score_for, trump_for_round)


def test_max_cards_respects_deck_and_cap():
    assert max_cards_for(4) == 13
    assert max_cards_for(5) == 10
    assert max_cards_for(7) == 7
    assert max_cards_for(2) == 13   # capped, not 26
    with pytest.raises(ValueError):
        max_cards_for(1)


def test_down_up_schedule_is_symmetric():
    s = build_schedule(5)
    assert s[0] == 10 and s[-1] == 10 and min(s) == 1
    assert s == s[::-1]
    assert s.count(1) == 1
    assert len(s) == 19


def test_alternative_schedules():
    assert build_schedule(5, 4, "down") == [4, 3, 2, 1]
    assert build_schedule(5, 3, "up_down") == [1, 2, 3, 2, 1]
    assert build_schedule(5, 1) == [1]


def test_schedule_never_deals_more_than_the_deck_allows():
    for n in range(2, 8):
        assert max(build_schedule(n, 13)) * n <= 52


def test_trump_follows_kachuful_order():
    assert [trump_for_round(i) for i in range(5)] == ["S", "D", "C", "H", "S"]


def test_no_trump_house_rule():
    trumps = [trump_for_round(i, no_trump_every=5) for i in range(10)]
    assert trumps[4] is None and trumps[9] is None
    assert [t for t in trumps if t] == ["S", "D", "C", "H", "S", "D", "C", "H"]


def test_dealer_cannot_make_the_bids_add_up():
    assert forbidden_bid(5, [2, 1, 1], True) == 1
    assert forbidden_bid(5, [2, 1, 1], False) is None
    assert 1 not in legal_bids(5, [2, 1, 1], True)
    assert legal_bids(5, [2, 1, 1], True) == [0, 2, 3, 4, 5]


def test_dealer_is_unrestricted_when_the_table_has_overbid():
    assert forbidden_bid(3, [2, 2], True) is None
    assert legal_bids(3, [2, 2], True) == [0, 1, 2, 3]


def test_scoring_modes():
    assert score_for(0, 0) == 10
    assert score_for(3, 3) == 13
    assert score_for(3, 2) == 0
    assert score_for(3, 4) == 0
    assert score_for(3, 3, "bonus") == 19
    assert score_for(3, 1, "penalty") == -20
    assert score_for(2, 2, "penalty") == 12
    with pytest.raises(ValueError):
        score_for(1, 1, "nope")
