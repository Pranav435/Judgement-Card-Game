"""Bot players.

Bidding uses Monte Carlo rollouts: the bot deals the unseen cards to its
opponents many times, plays each hand out with a fast policy, and bids the
average number of tricks it wins.  Card play uses a counting policy that tracks
every card played and every void it has seen, then decides whether it wants the
trick and which card is the cheapest one likely to hold.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from math import comb
from typing import Dict, List, Optional, Sequence, Set

from .cards import (FULL_DECK, RANK_VALUES, Card, beats, legal_moves,
                    trick_winner)

DIFFICULTIES = ("easy", "medium", "hard")

# A deliberately long pool so a regular player rarely sees the same table of
# opponents twice.  Indian-leaning, because the game is, but not exclusively.
BOT_NAMES = (
    "Aarav", "Aditi", "Advait", "Akash", "Alok", "Ameya", "Amrita", "Ananya",
    "Anika", "Anil", "Anjali", "Ankur", "Anusha", "Arjun", "Aruna", "Aryan",
    "Asha", "Ashwin", "Avani", "Bhavna", "Chandra", "Charu", "Chetan",
    "Darshan", "Deepa", "Dev", "Devika", "Dhruv", "Diya", "Esha", "Farhan",
    "Gauri", "Gita", "Gopal", "Harsh", "Hema", "Indra", "Ira", "Ishaan",
    "Ishita", "Jatin", "Jaya", "Kabir", "Kalpana", "Kamal", "Kanika", "Karan",
    "Kavya", "Keshav", "Kiran", "Kunal", "Lakshmi", "Lalita", "Latika",
    "Madhav", "Maya", "Meera", "Mira", "Mohan", "Mukesh", "Naina", "Nalini",
    "Nandini", "Naveen", "Neel", "Neha", "Nikhil", "Nisha", "Nitin", "Omkar",
    "Pallavi", "Parth", "Pooja", "Prakash", "Pranav", "Preeti", "Priya",
    "Raghav", "Rahul", "Raj", "Rajesh", "Rakesh", "Ramesh", "Rani", "Ravi",
    "Reena", "Rekha", "Rhea", "Rishi", "Riya", "Rohan", "Rohit", "Ruchi",
    "Sagar", "Sahil", "Sameer", "Sanjay", "Sarika", "Saroj", "Shalini",
    "Shanti", "Sharda", "Shreya", "Shruti", "Siddharth", "Simran", "Sneha",
    "Sonal", "Sudha", "Suman", "Sunita", "Suresh", "Swara", "Tanvi", "Tara",
    "Tarun", "Uma", "Usha", "Vaishali", "Varun", "Vasant", "Veena", "Vidya",
    "Vijay", "Vikram", "Vinay", "Vishal", "Yash", "Zara",
    "Adaeze", "Aiko", "Alba", "Aleksei", "Alma", "Amara", "Amelie", "Anders",
    "Andrea", "Anouk", "Antonio", "Aroha", "Astrid", "Ayla", "Beatriz",
    "Bilal", "Bruno", "Camila", "Carmen", "Cato", "Cecilia", "Chidi", "Chloe",
    "Clara", "Cormac", "Dario", "Delphine", "Dmitri", "Ebba", "Elena",
    "Elias", "Elif", "Emeka", "Enzo", "Esme", "Ewan", "Farida", "Felix",
    "Fiona", "Freya", "Gabriel", "Giulia", "Greta", "Hana", "Hassan", "Heidi",
    "Hugo", "Ines", "Ingrid", "Isla", "Ivan", "Jasmin", "Javier", "Joon",
    "Juno", "Kai", "Kaia", "Kenji", "Khalid", "Kofi", "Lars", "Layla",
    "Leila", "Lena", "Leo", "Lin", "Lorenzo", "Lucia", "Luka", "Mads",
    "Maeve", "Mai", "Malik", "Manon", "Mateo", "Mei", "Milena", "Mina",
    "Nadia", "Niamh", "Nico", "Nina", "Noor", "Nuri", "Odile", "Olga",
    "Omar", "Oscar", "Paloma", "Pedro", "Petra", "Pilar", "Rafael", "Renzo",
    "Rin", "Rosa", "Ruben", "Sana", "Sasha", "Selma", "Sergio", "Signe",
    "Simone", "Sofia", "Soren", "Stella", "Svea", "Tadeo", "Tamar", "Thandi",
    "Theo", "Tomas", "Ulla", "Valeria", "Vera", "Viktor", "Wren", "Xiomara",
    "Yara", "Yuki", "Yusuf", "Zainab", "Zoe",
)


@dataclass(frozen=True)
class BotProfile:
    """One bot's personality.

    Difficulty fixes how *well* a bot plays; the profile decides how it plays
    badly or well, so two mediums at the same table are still distinguishable
    opponents rather than the same engine wearing two names.
    """

    difficulty: str
    sims: int          # bidding rollouts; 0 falls back to the quick heuristic
    noise: float       # chance of abandoning the policy for a random legal card
    bid_bias: float    # habitual optimism (+) or caution (-), in tricks
    bid_jitter: float  # how far its bids wobble round to round
    boldness: float    # 0..1 appetite for contesting a trick it might lose


# Per-difficulty bands the traits are rolled from.  The bands do not overlap on
# the traits that decide strength (sims, noise), so a hard bot is still reliably
# harder than a medium one however the dice land.
_BANDS = {
    "easy":   {"sims": (0, 4), "noise": (0.22, 0.44), "bid_bias": (-0.7, 0.7),
               "bid_jitter": (0.45, 0.95), "boldness": (0.10, 0.90)},
    "medium": {"sims": (9, 22), "noise": (0.05, 0.18), "bid_bias": (-0.35, 0.35),
               "bid_jitter": (0.15, 0.40), "boldness": (0.25, 0.80)},
    "hard":   {"sims": (38, 62), "noise": (0.0, 0.03), "bid_bias": (-0.15, 0.15),
               "bid_jitter": (0.0, 0.10), "boldness": (0.38, 0.72)},
}


def make_profile(difficulty: str, rng: Optional[random.Random] = None) -> BotProfile:
    """Roll one bot's personality from the band its difficulty allows."""
    rng = rng or random.Random()
    band = _BANDS[difficulty]
    return BotProfile(
        difficulty=difficulty,
        sims=rng.randint(*band["sims"]),
        noise=round(rng.uniform(*band["noise"]), 3),
        bid_bias=round(rng.uniform(*band["bid_bias"]), 2),
        bid_jitter=round(rng.uniform(*band["bid_jitter"]), 2),
        boldness=round(rng.uniform(*band["boldness"]), 2),
    )


# ---------------------------------------------------------------- fast policy
def _fast_choice(hand: List[Card], trick: List[tuple], trump: Optional[str],
                 want: bool, players_left: int, rng: random.Random) -> Card:
    """Cheap policy used inside rollouts: win cheaply when wanted, else duck."""
    led = trick[0][1].suit if trick else None
    moves = legal_moves(hand, led)
    if not trick:
        return max(moves, key=lambda c: (c.suit == trump, c.value)) if want else \
            min(moves, key=lambda c: (c.suit == trump, c.value))
    best = trick[0][1]
    for _, c in trick[1:]:
        if beats(c, best, led, trump):
            best = c
    winners = [c for c in moves if beats(c, best, led, trump)]
    if want and winners:
        # last to play: cheapest winner, otherwise a safer stronger one
        return min(winners, key=lambda c: c.value) if players_left <= 1 else \
            max(winners, key=lambda c: c.value) if len(winners) > 2 else \
            min(winners, key=lambda c: c.value)
    losers = [c for c in moves if c not in winners]
    pool = losers or moves
    return max(pool, key=lambda c: (c.suit != trump, c.value)) if not want else \
        min(pool, key=lambda c: (c.suit == trump, c.value))


def _rollout(hand: List[Card], others: List[List[Card]], trump: Optional[str],
             my_index: int, rng: random.Random) -> int:
    """Play one full simulated hand; return how many tricks ``hand`` wins."""
    hands = list(others)
    hands.insert(my_index, list(hand))
    n = len(hands)
    leader = rng.randrange(n)
    won = 0
    for _ in range(len(hand)):
        trick: List[tuple] = []
        for k in range(n):
            seat = (leader + k) % n
            card = _fast_choice(hands[seat], trick, trump, True, n - k - 1, rng)
            hands[seat].remove(card)
            trick.append((seat, card))
        leader = trick_winner(trick, trump)
        if leader == my_index:
            won += 1
    return won


def _heuristic_expectation(hand: Sequence[Card], trump: Optional[str],
                           num_players: int) -> float:
    """Quick trick estimate: high cards and trump length, discounted by table size."""
    total = 0.0
    by_suit: Dict[str, List[Card]] = {}
    for c in hand:
        by_suit.setdefault(c.suit, []).append(c)
    for suit, cards in by_suit.items():
        cards = sorted(cards, key=lambda c: -c.value)
        is_trump = suit == trump
        for i, c in enumerate(cards):
            if c.rank == "A":
                p = 0.95 if is_trump else 0.85
            elif c.rank == "K":
                p = 0.8 if is_trump else 0.6 - 0.05 * num_players
            elif c.rank == "Q":
                p = 0.6 if is_trump else 0.35 - 0.04 * num_players
            elif c.rank == "J":
                p = 0.45 if is_trump else 0.18
            else:
                p = max(0.0, 0.35 - 0.05 * i) if is_trump else 0.03
            total += max(0.0, p)
        if is_trump and len(cards) > 3:
            total += 0.4 * (len(cards) - 3)
        if not is_trump and trump and len(cards) <= 1 and len(hand) > 4:
            total += 0.25  # short suit - a ruffing chance
    return total


def choose_bid(hand: Sequence[Card], trump: Optional[str], num_players: int,
               cards_each: int, banned: Optional[int] = None,
               profile: Optional[BotProfile] = None,
               rng: Optional[random.Random] = None,
               seen: Optional[Set[Card]] = None) -> int:
    rng = rng or random.Random()
    profile = profile or make_profile("hard", rng)
    sims = profile.sims
    if sims and cards_each > 0:
        unseen = [c for c in FULL_DECK if c not in set(hand) and
                  (seen is None or c not in seen)]
        totals = 0
        for _ in range(sims):
            rng.shuffle(unseen)
            others, i = [], 0
            for _ in range(num_players - 1):
                others.append(unseen[i:i + cards_each])
                i += cards_each
            totals += _rollout(list(hand), others, trump, rng.randrange(num_players), rng)
        estimate = totals / sims
    else:
        estimate = _heuristic_expectation(hand, trump, num_players)
        estimate *= cards_each / max(1, len(hand))

    estimate += profile.bid_bias
    if profile.bid_jitter:
        estimate += rng.uniform(-profile.bid_jitter, profile.bid_jitter)
    bid = int(round(max(0.0, min(float(cards_each), estimate))))
    if banned is not None and bid == banned:
        # Nudge toward the estimate's own bias rather than always going up.
        lower, upper = bid - 1, bid + 1
        if upper > cards_each:
            bid = max(0, lower)
        elif lower < 0:
            bid = min(cards_each, upper)
        else:
            bid = upper if estimate - bid >= 0 else lower
    return max(0, min(cards_each, bid))


# --------------------------------------------------------------- play policy
class CardMemory:
    """Tracks what has been played and which players are void in which suits."""

    def __init__(self, num_players: int):
        self.num_players = num_players
        self.played: Set[Card] = set()
        self.voids: Dict[int, Set[str]] = {i: set() for i in range(num_players)}

    def reset(self) -> None:
        self.played.clear()
        for s in self.voids.values():
            s.clear()

    def note_trick(self, plays: Sequence[dict]) -> None:
        if not plays:
            return
        led = plays[0]["card"].suit
        for entry in plays:
            card = entry["card"]
            self.played.add(card)
            if card.suit != led:
                self.voids.setdefault(entry["seat"], set()).add(led)


def _bar(threshold: float) -> float:
    """Keep a personality-shifted confidence threshold inside sane bounds."""
    return min(0.95, max(0.25, threshold))


def _p_no_higher(danger: int, unseen: int, hand_sizes: Sequence[int]) -> float:
    """Probability that none of the listed opponents holds a dangerous card."""
    if danger <= 0:
        return 1.0
    if unseen <= 0:
        return 1.0
    safe = unseen - danger
    p = 1.0
    remaining_unseen = unseen
    for size in hand_sizes:
        size = min(size, remaining_unseen)
        if size <= 0:
            continue
        if safe < size:
            return 0.0
        p *= comb(safe, size) / comb(remaining_unseen, size)
        # Approximate: keep the pool fixed per opponent (independence assumption).
    return max(0.0, min(1.0, p))


def choose_card(hand: List[Card], trick: Sequence[dict], trump: Optional[str],
                my_seat: int, order: Sequence[int], hand_sizes: Dict[int, int],
                bid: int, tricks_won: int, memory: CardMemory,
                profile: Optional[BotProfile] = None,
                rng: Optional[random.Random] = None) -> Card:
    """Pick a card.  ``order`` is the seat order for this trick, in play order."""
    rng = rng or random.Random()
    profile = profile or make_profile("hard", rng)
    led = trick[0]["card"].suit if trick else None
    moves = legal_moves(hand, led)
    if len(moves) == 1:
        return moves[0]

    if profile.noise and rng.random() < profile.noise:
        return rng.choice(moves)

    # A bold bot will chase a trick it only probably wins; a cautious one waits
    # for a near-certainty.  Every threshold below shifts by this one number.
    edge = (profile.boldness - 0.5) * 0.3

    remaining = len(hand)
    need = bid - tricks_won
    want = need > 0
    desperate = need >= remaining and remaining > 0

    played_after = order[order.index(my_seat) + 1:] if my_seat in order else []
    unseen = [c for c in FULL_DECK
              if c not in memory.played and c not in hand
              and not any(c == t["card"] for t in trick)]
    unseen_count = len(unseen)

    def survives(card: Card, cur_led: Optional[str]) -> float:
        """Probability ``card`` still wins after everyone left to play has played."""
        eff_led = cur_led or card.suit
        sizes, danger_per_seat = [], []
        for seat in played_after:
            size = hand_sizes.get(seat, 0)
            if size <= 0:
                continue
            voids = memory.voids.get(seat, set())
            # Someone void in the led suit can only take the trick by trumping.
            threats = [c for c in unseen if beats(c, card, eff_led, trump)
                       and not (c.suit in voids)]
            sizes.append(size)
            danger_per_seat.append(len(threats))
        if not sizes:
            return 1.0
        return _p_no_higher(max(danger_per_seat), unseen_count, sizes)

    # ------------------------------------------------------------- leading
    if not trick:
        scored = [(survives(c, None), c) for c in moves]
        if want or desperate:
            # Strongest sure winner; if nothing is safe, lead low and keep power.
            best_p, best_c = max(scored, key=lambda t: (t[0], t[1].value))
            if best_p >= _bar((0.55 if desperate else 0.7) - edge):
                return best_c
            trumps = [c for c in moves if trump and c.suit == trump]
            if trumps and len(trumps) >= (2 if profile.boldness >= 0.65 else 3) and need >= 2:
                return max(trumps, key=lambda c: c.value)
            return min(moves, key=lambda c: (c.suit == trump, c.value))
        # Avoiding tricks: lead the card least likely to win.
        return min(scored, key=lambda t: (t[0], t[1].value))[1]

    # ------------------------------------------------------------ following
    best_card = trick[0]["card"]
    best_seat = trick[0]["seat"]
    for entry in trick[1:]:
        if beats(entry["card"], best_card, led, trump):
            best_card, best_seat = entry["card"], entry["seat"]

    winners = [c for c in moves if beats(c, best_card, led, trump)]
    losers = [c for c in moves if c not in winners]

    if want or desperate:
        if winners:
            scored = [(survives(c, led), c) for c in winners]
            sure = [(p, c) for p, c in scored if p >= _bar(0.85 - edge * 0.5)]
            if sure:
                return min(sure, key=lambda t: (t[1].suit == trump, t[1].value))[1]
            if desperate:
                return max(scored, key=lambda t: (t[0], t[1].value))[1]
            best_p = max(p for p, _ in scored)
            cheapest = min(winners, key=lambda c: (c.suit == trump, c.value))
            if best_p >= _bar(0.5 - edge):
                cands = [c for p, c in scored if p >= best_p - 0.08]
                return min(cands, key=lambda c: (c.suit == trump, c.value))
            # The trick is a long shot.  Take it anyway when tricks are running
            # out or when the winning card costs nothing; otherwise keep the
            # high cards back for a better chance later.
            pressure = need / max(1, remaining)
            if not losers or pressure >= 0.5 - edge or cheapest.value <= 6 + edge * 12:
                return cheapest
            return min(losers, key=lambda c: (c.suit == trump, c.value))
        return min(moves, key=lambda c: (c.suit == trump, c.value))

    # Ducking: shed the biggest card that will not win the trick.
    if losers:
        return max(losers, key=lambda c: (c.suit != trump, c.value))
    return min(winners, key=lambda c: (c.suit == trump, c.value))
