"""Round schedules, trump rotation and scoring for Kachuful / Judgement."""
from __future__ import annotations

from typing import List, Optional

from .cards import SUITS

MIN_PLAYERS = 2
# Ten still deals five cards each from one deck, which is a real round.  Past
# that the hands get too thin for bidding to mean much.
MAX_PLAYERS = 10
DECK_SIZE = 52

# Trump rotation is the game's name: Ka(ri)-Chu(kat)-Fu(li)-L(al)
# = Spades, Diamonds, Clubs, Hearts, repeating every round.
TRUMP_CYCLE = SUITS

SCORING_MODES = ("classic", "bonus", "penalty")
SCHEDULES = ("down_up", "down", "up_down")


def max_cards_for(num_players: int, cap: int = 13) -> int:
    """Largest hand size that can be dealt to everyone from one 52 card deck."""
    if num_players < MIN_PLAYERS:
        raise ValueError("Need at least two players")
    return max(1, min(cap, DECK_SIZE // num_players))


def build_schedule(num_players: int, start_cards: Optional[int] = None,
                   schedule: str = "down_up") -> List[int]:
    """Cards dealt in each round.

    ``down_up``  13,12,...,2,1,2,...,13   (the full traditional game)
    ``down``     13,12,...,2,1
    ``up_down``  1,2,...,13,...,2,1
    """
    if schedule not in SCHEDULES:
        raise ValueError(f"Unknown schedule {schedule!r}")
    top = max_cards_for(num_players)
    if start_cards is not None:
        top = max(1, min(top, int(start_cards)))
    if schedule == "down":
        return list(range(top, 0, -1))
    if schedule == "up_down":
        if top == 1:
            return [1]
        return list(range(1, top + 1)) + list(range(top - 1, 0, -1))
    if top == 1:
        return [1]
    return list(range(top, 0, -1)) + list(range(2, top + 1))


def trump_for_round(round_index: int, no_trump_every: int = 0) -> Optional[str]:
    """Trump suit for a zero-based round index.

    When ``no_trump_every`` is > 0 every Nth round is played without a trump
    suit - a popular house rule. ``None`` means no trump.
    """
    if no_trump_every and (round_index + 1) % no_trump_every == 0:
        return None
    cycle_pos = round_index - (round_index // no_trump_every if no_trump_every else 0)
    return TRUMP_CYCLE[cycle_pos % len(TRUMP_CYCLE)]


def forbidden_bid(cards_in_round: int, bids_so_far: List[int], is_last_bidder: bool) -> Optional[int]:
    """The bid the last bidder (the dealer) may not make.

    A hand must always be over- or under-bid, never exactly bid, so the final
    bidder cannot choose the value that would make the totals match.
    """
    if not is_last_bidder:
        return None
    remaining = cards_in_round - sum(bids_so_far)
    if 0 <= remaining <= cards_in_round:
        return remaining
    return None


def legal_bids(cards_in_round: int, bids_so_far: List[int], is_last_bidder: bool) -> List[int]:
    banned = forbidden_bid(cards_in_round, bids_so_far, is_last_bidder)
    return [b for b in range(cards_in_round + 1) if b != banned]


def score_for(bid: int, tricks: int, mode: str = "classic") -> int:
    """Points for one player in one round.

    ``classic``  exact bid -> 10 + bid, otherwise 0 (the standard Kachuful rule)
    ``bonus``    exact bid -> 10 + bid * bid, otherwise 0
    ``penalty``  exact bid -> 10 + bid, otherwise -10 per trick of difference
    """
    if mode not in SCORING_MODES:
        raise ValueError(f"Unknown scoring mode {mode!r}")
    if bid == tricks:
        return 10 + (bid * bid if mode == "bonus" else bid)
    if mode == "penalty":
        return -10 * abs(tricks - bid)
    return 0
