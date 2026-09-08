"""Cards, suits, ranks and deck handling for Kachuful / Judgement."""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Iterable, List, Optional

# Kachuful trump cycle: Ka(ri)=Spades, Chu(kat)=Diamonds, Fu(lli)=Clubs, L(al)=Hearts
SUITS = ("S", "D", "C", "H")
SUIT_NAMES = {"S": "Spades", "D": "Diamonds", "C": "Clubs", "H": "Hearts"}
SUIT_SYMBOLS = {"S": "♠", "D": "♦", "C": "♣", "H": "♥"}
SUIT_COLORS = {"S": "black", "C": "black", "D": "red", "H": "red"}

RANKS = ("2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A")
RANK_VALUES = {r: i + 2 for i, r in enumerate(RANKS)}
RANK_NAMES = {
    "2": "Two", "3": "Three", "4": "Four", "5": "Five", "6": "Six",
    "7": "Seven", "8": "Eight", "9": "Nine", "T": "Ten",
    "J": "Jack", "Q": "Queen", "K": "King", "A": "Ace",
}


@dataclass(frozen=True, order=False)
class Card:
    """An immutable playing card. ``code`` is e.g. ``"AS"`` (Ace of Spades)."""

    rank: str
    suit: str

    @property
    def code(self) -> str:
        return f"{self.rank}{self.suit}"

    @property
    def value(self) -> int:
        return RANK_VALUES[self.rank]

    @property
    def name(self) -> str:
        return f"{RANK_NAMES[self.rank]} of {SUIT_NAMES[self.suit]}"

    @property
    def color(self) -> str:
        return SUIT_COLORS[self.suit]

    @classmethod
    def from_code(cls, code: str) -> "Card":
        code = (code or "").strip().upper()
        if len(code) != 2 or code[0] not in RANK_VALUES or code[1] not in SUIT_NAMES:
            raise ValueError(f"Invalid card code: {code!r}")
        return cls(code[0], code[1])

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"<Card {self.code}>"

    def __str__(self) -> str:
        return self.code


FULL_DECK: tuple = tuple(Card(r, s) for s in SUITS for r in RANKS)


def new_deck(rng: Optional[random.Random] = None) -> List[Card]:
    """Return a freshly shuffled 52 card deck."""
    deck = list(FULL_DECK)
    (rng or random).shuffle(deck)
    return deck


def deal(deck: List[Card], num_players: int, cards_each: int) -> List[List[Card]]:
    """Deal ``cards_each`` cards to ``num_players`` hands, round-robin as at a table."""
    if num_players * cards_each > len(deck):
        raise ValueError("Not enough cards in the deck for this deal")
    hands: List[List[Card]] = [[] for _ in range(num_players)]
    idx = 0
    for _ in range(cards_each):
        for p in range(num_players):
            hands[p].append(deck[idx])
            idx += 1
    for hand in hands:
        hand.sort(key=sort_key)
    return hands


def sort_key(card: Card) -> tuple:
    """Sort cards by suit group then descending rank - how a human fans a hand."""
    return (SUITS.index(card.suit), -card.value)


def beats(challenger: Card, incumbent: Card, led_suit: str, trump: Optional[str]) -> bool:
    """True when ``challenger`` beats ``incumbent`` given the led suit and trump."""
    if trump and challenger.suit == trump and incumbent.suit != trump:
        return True
    if trump and incumbent.suit == trump and challenger.suit != trump:
        return False
    if challenger.suit == incumbent.suit:
        return challenger.value > incumbent.value
    # A card that is neither trump nor the led suit can never win.
    return challenger.suit == led_suit and incumbent.suit != led_suit


def trick_winner(plays: Iterable[tuple], trump: Optional[str]) -> int:
    """Given ``[(seat, card), ...]`` in play order, return the winning seat index."""
    plays = list(plays)
    if not plays:
        raise ValueError("Cannot resolve an empty trick")
    led_suit = plays[0][1].suit
    best_seat, best_card = plays[0]
    for seat, card in plays[1:]:
        if beats(card, best_card, led_suit, trump):
            best_seat, best_card = seat, card
    return best_seat


def legal_moves(hand: List[Card], led_suit: Optional[str]) -> List[Card]:
    """Cards that may legally be played: must follow the led suit when able."""
    if led_suit is None:
        return list(hand)
    same = [c for c in hand if c.suit == led_suit]
    return same if same else list(hand)
