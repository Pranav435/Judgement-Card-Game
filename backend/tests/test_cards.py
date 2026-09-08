import random

import pytest

from game.cards import (FULL_DECK, Card, beats, deal, legal_moves, new_deck,
                        sort_key, trick_winner)


def test_deck_is_complete_and_unique():
    assert len(FULL_DECK) == 52
    assert len(set(FULL_DECK)) == 52
    assert len(set(c.suit for c in FULL_DECK)) == 4


def test_card_parsing_and_naming():
    assert Card.from_code("as").name == "Ace of Spades"
    assert Card.from_code("TD").code == "TD"
    assert Card("2", "H").color == "red"
    for bad in ("", "X", "1S", "AX", "ASD", None):
        with pytest.raises(ValueError):
            Card.from_code(bad)


def test_deal_gives_everyone_distinct_cards():
    deck = new_deck(random.Random(1))
    hands = deal(deck, 5, 8)
    assert [len(h) for h in hands] == [8] * 5
    flat = [c for h in hands for c in h]
    assert len(set(flat)) == 40
    for hand in hands:
        assert hand == sorted(hand, key=sort_key)


def test_deal_rejects_impossible_deals():
    with pytest.raises(ValueError):
        deal(new_deck(), 5, 11)


def test_highest_of_led_suit_wins_without_trump():
    plays = [(0, Card("9", "H")), (1, Card("K", "H")), (2, Card("A", "D"))]
    assert trick_winner(plays, "S") == 1


def test_trump_beats_led_suit():
    plays = [(0, Card("A", "H")), (1, Card("2", "S")), (2, Card("K", "H"))]
    assert trick_winner(plays, "S") == 1


def test_higher_trump_beats_lower_trump():
    plays = [(0, Card("A", "H")), (1, Card("2", "S")), (2, Card("5", "S"))]
    assert trick_winner(plays, "S") == 2


def test_off_suit_discard_never_wins():
    plays = [(0, Card("2", "H")), (1, Card("A", "D")), (2, Card("A", "C"))]
    assert trick_winner(plays, "S") == 0


def test_no_trump_round():
    plays = [(0, Card("2", "H")), (1, Card("A", "S")), (2, Card("3", "H"))]
    assert trick_winner(plays, None) == 2


def test_beats_is_antisymmetric():
    a, b = Card("K", "H"), Card("Q", "H")
    assert beats(a, b, "H", "S") and not beats(b, a, "H", "S")
    assert not beats(a, a, "H", "S")


def test_must_follow_suit_when_able():
    hand = [Card("2", "H"), Card("A", "S"), Card("9", "H")]
    assert set(legal_moves(hand, "H")) == {Card("2", "H"), Card("9", "H")}
    assert set(legal_moves(hand, "D")) == set(hand)
    assert set(legal_moves(hand, None)) == set(hand)


def test_empty_trick_is_an_error():
    with pytest.raises(ValueError):
        trick_winner([], "S")
