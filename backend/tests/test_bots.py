import random

from game.bots import (BOT_NAMES, BotProfile, CardMemory, choose_bid,
                       choose_card, make_profile)
from game.cards import Card, legal_moves
from game.engine import PHASE_BIDDING, PHASE_PLAYING, PHASE_ROUND_END, Game
from game.rules import legal_bids


def steady(boldness=0.5):
    """A hard bot with the dice taken out, so a choice can be asserted exactly."""
    return BotProfile("hard", sims=48, noise=0.0, bid_bias=0.0,
                      bid_jitter=0.0, boldness=boldness)


# --------------------------------------------------------------- test harness
def run_round(difficulties, cards=5, seed=0, random_bidders=False):
    """Play one full round with the given per-seat difficulties.

    Returns ``[(bid, tricks), ...]`` per seat.
    """
    rng = random.Random(seed)
    g = Game("T", "p0", random.Random(seed))
    for i, _ in enumerate(difficulties):
        g.add_player(f"p{i}", f"P{i}", is_bot=True)
    g.update_settings(start_cards=cards, schedule="down")
    g.start_game()
    mem = CardMemory(len(difficulties))
    profiles = [make_profile(d, rng) if d in ("easy", "medium", "hard") else None
                for d in difficulties]

    while g.phase == PHASE_BIDDING:
        p = g.active_player
        allowed = legal_bids(g.cards_this_round,
                             [q.bid for q in g.players if q.bid is not None],
                             p.seat == g.dealer_seat)
        if random_bidders and difficulties[p.seat] == "random":
            g.place_bid(p.id, rng.choice(allowed))
            continue
        banned = next((b for b in range(g.cards_this_round + 1)
                       if b not in allowed), None)
        g.place_bid(p.id, choose_bid(p.hand, g.trump, len(g.players),
                                     g.cards_this_round, banned,
                                     profiles[p.seat], rng))

    while g.phase != PHASE_ROUND_END:
        if g.phase != PHASE_PLAYING:
            mem.note_trick(g.last_trick)
            g.resolve_trick()
            continue
        p = g.active_player
        if difficulties[p.seat] == "random":
            g.play_card(p.id, rng.choice(legal_moves(p.hand, g.led_suit)).code)
            continue
        n = len(g.players)
        leader = g.trick[0]["seat"] if g.trick else p.seat
        order = [(leader + i) % n for i in range(n)]
        card = choose_card(list(p.hand), g.trick, g.trump, p.seat, order,
                           {q.seat: len(q.hand) for q in g.players},
                           p.bid or 0, p.tricks, mem, profiles[p.seat], rng)
        g.play_card(p.id, card.code)
    return [(p.bid, p.tricks) for p in g.players]


def exact_rate(difficulty, opponents, rounds=60, cards=5, random_bidders=False):
    hits = 0
    for seed in range(rounds):
        seats = [difficulty] + opponents
        result = run_round(seats, cards=cards, seed=seed,
                           random_bidders=random_bidders)
        bid, tricks = result[0]
        hits += bid == tricks
    return hits / rounds


# -------------------------------------------------------------------- profiles
def test_the_name_pool_is_deep_and_has_no_twins():
    assert len(BOT_NAMES) > 200, "a small pool means the same table every game"
    assert len({n.lower() for n in BOT_NAMES}) == len(BOT_NAMES)


def test_two_bots_of_one_difficulty_get_different_personalities():
    rng = random.Random(7)
    rolls = {make_profile("medium", rng) for _ in range(20)}
    assert len(rolls) >= 19, "medium bots should not be clones of each other"


def test_difficulty_bands_do_not_overlap_on_strength():
    rng = random.Random(11)
    for _ in range(50):
        easy = make_profile("easy", rng)
        medium = make_profile("medium", rng)
        hard = make_profile("hard", rng)
        assert easy.sims < medium.sims < hard.sims
        assert easy.noise > medium.noise > hard.noise


def test_a_bold_bot_contests_a_trick_a_cautious_one_gives_up():
    # Needs one more trick and holds the king, but an opponent still to play
    # could have the ace or a trump: a coin flip the bold bot takes and the
    # cautious one passes up, hoping for a safer trick later.
    hand = [Card("K", "H"), Card("2", "H")]
    trick = [{"seat": 2, "card": Card("9", "H")}]

    def played(boldness):
        return choose_card(list(hand), trick, "S", 0, [2, 0, 1], {1: 2, 2: 1},
                           1, 0, CardMemory(3), steady(boldness), random.Random(0))

    assert played(0.95) == Card("K", "H")
    assert played(0.05) == Card("2", "H")


# --------------------------------------------------------------------- bidding
def test_bid_is_always_legal():
    rng = random.Random(1)
    for seed in range(40):
        rng.seed(seed)
        from game.cards import new_deck
        hand = new_deck(rng)[:6]
        banned = rng.randint(0, 6)
        for diff in ("easy", "medium", "hard"):
            bid = choose_bid(hand, "S", 4, 6, banned, make_profile(diff, rng), rng)
            assert 0 <= bid <= 6
            assert bid != banned


def test_bid_scales_with_hand_strength():
    rng = random.Random(5)
    monster = [Card(r, "S") for r in ("A", "K", "Q", "J", "T")]
    junk = [Card("2", "H"), Card("3", "H"), Card("4", "D"),
            Card("5", "D"), Card("6", "C")]
    strong = choose_bid(monster, "S", 4, 5, None, steady(), rng)
    weak = choose_bid(junk, "S", 4, 5, None, steady(), rng)
    assert strong >= 4, f"a solid trump run should bid high, got {strong}"
    assert weak <= 1, f"a junk hand should bid low, got {weak}"


def test_bid_respects_the_number_of_cards():
    rng = random.Random(9)
    hand = [Card("A", "S")]
    assert choose_bid(hand, "S", 4, 1, None, steady(), rng) in (0, 1)


# ------------------------------------------------------------------ card play
def test_bot_only_plays_legal_cards():
    rng = random.Random(2)
    mem = CardMemory(4)
    hand = [Card("2", "H"), Card("A", "S"), Card("9", "H")]
    trick = [{"seat": 3, "card": Card("K", "H")}]
    card = choose_card(list(hand), trick, "S", 0, [3, 0, 1, 2],
                       {1: 3, 2: 3, 3: 2}, 1, 0, mem, steady(), rng)
    assert card.suit == "H", "must follow the led suit"


def test_bot_ducks_once_it_has_made_its_bid():
    rng = random.Random(3)
    mem = CardMemory(4)
    hand = [Card("A", "H"), Card("2", "H")]
    trick = [{"seat": 3, "card": Card("5", "H")}]
    # bid 1, already won 1 -> it does not want this trick
    card = choose_card(list(hand), trick, "S", 0, [3, 0, 1, 2],
                       {1: 2, 2: 2, 3: 1}, 1, 1, mem, steady(), rng)
    assert card == Card("2", "H")


def test_bot_takes_the_trick_when_it_still_needs_one():
    rng = random.Random(3)
    mem = CardMemory(4)
    hand = [Card("A", "H"), Card("2", "H")]
    trick = [{"seat": 1, "card": Card("5", "H")},
             {"seat": 2, "card": Card("K", "H")},
             {"seat": 3, "card": Card("3", "H")}]
    card = choose_card(list(hand), trick, "S", 0, [1, 2, 3, 0],
                       {1: 1, 2: 1, 3: 1}, 1, 0, mem, steady(), rng)
    assert card == Card("A", "H"), "last to play and needs the trick"


def test_bot_trumps_in_when_it_needs_tricks():
    rng = random.Random(4)
    mem = CardMemory(4)
    hand = [Card("2", "S"), Card("3", "D"), Card("4", "D")]
    trick = [{"seat": 3, "card": Card("A", "H")}]
    card = choose_card(list(hand), trick, "S", 0, [3, 0, 1, 2],
                       {1: 3, 2: 3, 3: 2}, 2, 0, mem, steady(), rng)
    assert card.suit == "S", "void in hearts and needing tricks -> ruff"


def test_bot_does_not_waste_trump_when_it_wants_no_more_tricks():
    rng = random.Random(4)
    mem = CardMemory(4)
    hand = [Card("2", "S"), Card("K", "D"), Card("4", "D")]
    trick = [{"seat": 3, "card": Card("A", "H")}]
    card = choose_card(list(hand), trick, "S", 0, [3, 0, 1, 2],
                       {1: 3, 2: 3, 3: 2}, 0, 0, mem, steady(), rng)
    assert card.suit == "D", "should discard, not ruff"


def test_memory_records_plays_and_voids():
    mem = CardMemory(4)
    mem.note_trick([{"seat": 0, "card": Card("A", "H")},
                    {"seat": 1, "card": Card("2", "S")},
                    {"seat": 2, "card": Card("3", "H")}])
    assert Card("A", "H") in mem.played and len(mem.played) == 3
    assert mem.voids[1] == {"H"}
    assert mem.voids[0] == set() and mem.voids[2] == set()


# ------------------------------------------------------------------- strength
def test_bots_finish_rounds_consistently():
    for seed in range(15):
        result = run_round(["hard", "medium", "easy", "hard"], cards=6, seed=seed)
        assert sum(t for _, t in result) == 6
        assert all(0 <= b <= 6 for b, _ in result)


def test_hard_bot_beats_a_random_player_at_hitting_its_bid():
    smart = exact_rate("hard", ["hard", "hard", "hard"], rounds=40)
    chaos = exact_rate("random", ["hard", "hard", "hard"], rounds=40,
                       random_bidders=True)
    assert smart > chaos, f"hard={smart:.2f} random={chaos:.2f}"
    assert smart >= 0.4, f"hard bots should hit their bid often, got {smart:.2f}"


def test_hard_bot_is_stronger_than_the_easy_bot():
    hard = exact_rate("hard", ["medium", "medium", "medium"], rounds=40)
    easy = exact_rate("easy", ["medium", "medium", "medium"], rounds=40)
    assert hard > easy, f"hard={hard:.2f} easy={easy:.2f}"
