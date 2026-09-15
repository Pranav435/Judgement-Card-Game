"""The Kachuful / Judgement game state machine.

The engine is pure and synchronous: it validates and applies moves and knows
nothing about sockets, threads or timers.  The server layer drives it.
"""
from __future__ import annotations

import itertools
import random
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from .bots import BOT_NAMES, DIFFICULTIES, BotProfile, make_profile
from .cards import (Card, SUIT_NAMES, deal, legal_moves, new_deck, sort_key,
                    trick_winner)
from .rules import (MAX_PLAYERS, MIN_PLAYERS, build_schedule, legal_bids,
                    score_for, trump_for_round)

PHASE_LOBBY = "lobby"
PHASE_BIDDING = "bidding"
PHASE_PLAYING = "playing"
PHASE_TRICK_END = "trick_end"
PHASE_ROUND_END = "round_end"
PHASE_GAME_OVER = "game_over"

AVATARS = ["🦊", "🐼", "🦉", "🐯", "🐧", "🦁", "🐸", "🐙", "🦄", "🐝", "🐨", "🐢",
           "🦌", "🦢", "🐬", "🦩", "🦔", "🐺", "🐴", "🦜", "🐞", "🦕", "🦦", "🐳",
           "🦇", "🐿️", "🦥", "🦚", "🐊", "🦭"]


class GameError(Exception):
    """A move the rules do not allow.  The message is shown to the player."""


@dataclass
class Player:
    id: str
    name: str
    is_bot: bool = False
    difficulty: str = "hard"
    # Humans carry a profile too: it is what covers their seat if they drop out,
    # so an absent player is replaced by one consistent opponent, not a new one
    # every turn.  Never serialised - the table should not read like a tell.
    profile: BotProfile = field(default_factory=lambda: make_profile("hard"))
    avatar: str = "🦊"
    seat: int = 0
    connected: bool = True
    hand: List[Card] = field(default_factory=list)
    bid: Optional[int] = None
    tricks: int = 0
    score: int = 0
    round_scores: List[int] = field(default_factory=list)
    exact_rounds: int = 0


@dataclass
class Settings:
    start_cards: Optional[int] = None
    schedule: str = "down_up"
    scoring: str = "classic"
    no_trump_every: int = 0
    bot_speed: float = 1.0


class Game:
    def __init__(self, code: str, host_id: str, rng: Optional[random.Random] = None):
        self.code = code
        self.host_id = host_id
        self.rng = rng or random.Random()
        self.players: List[Player] = []
        self.settings = Settings()
        self.phase: str = PHASE_LOBBY
        self.schedule: List[int] = []
        self.round_index: int = 0
        self.dealer_seat: int = 0
        self.trump: Optional[str] = None
        self.current_seat: int = 0
        self.trick: List[Dict[str, Any]] = []          # [{"seat": int, "card": Card}]
        self.led_suit: Optional[str] = None
        self.last_trick: List[Dict[str, Any]] = []
        self.last_trick_winner: Optional[int] = None
        self.trick_number: int = 0
        self.round_results: List[Dict[str, Any]] = []
        self.log: List[Dict[str, Any]] = []
        self.version: int = 0
        self.deadline: Optional[float] = None          # auto-advance timestamp
        self.winner_ids: List[str] = []
        self.created_at = time.time()

    # ------------------------------------------------------------------ utils
    def _bump(self) -> None:
        self.version += 1

    def _say(self, text: str, kind: str = "info", **extra: Any) -> None:
        self.log.append({"id": uuid.uuid4().hex[:8], "text": text, "kind": kind,
                         "ts": time.time(), **extra})
        del self.log[:-200]

    def player(self, player_id: str) -> Player:
        for p in self.players:
            if p.id == player_id:
                return p
        raise GameError("You are not in this game.")

    def seat_player(self, seat: int) -> Player:
        return self.players[seat % len(self.players)]

    @property
    def cards_this_round(self) -> int:
        if not self.schedule:
            return 0
        return self.schedule[min(self.round_index, len(self.schedule) - 1)]

    @property
    def active_player(self) -> Optional[Player]:
        if self.phase in (PHASE_BIDDING, PHASE_PLAYING) and self.players:
            return self.seat_player(self.current_seat)
        return None

    # ------------------------------------------------------------------ lobby
    def add_player(self, player_id: str, name: str, is_bot: bool = False,
                   difficulty: str = "hard") -> Player:
        if self.phase != PHASE_LOBBY:
            raise GameError("The game has already started.")
        if len(self.players) >= MAX_PLAYERS:
            raise GameError(f"This table is full ({MAX_PLAYERS} players max).")
        name = (name or "Player").strip()[:16] or "Player"
        taken = {p.name.lower() for p in self.players}
        if name.lower() in taken:
            for n in itertools.count(2):
                if f"{name} {n}".lower() not in taken:
                    name = f"{name} {n}"
                    break
        used = {p.avatar for p in self.players}
        avatar = self.rng.choice([a for a in AVATARS if a not in used])
        p = Player(id=player_id, name=name, is_bot=is_bot, difficulty=difficulty,
                   profile=make_profile(difficulty, self.rng),
                   avatar=avatar, seat=len(self.players))
        self.players.append(p)
        self._say(f"{p.name} joined the table.", "join")
        self._bump()
        return p

    def add_bot(self, difficulty: str = "hard") -> Player:
        if difficulty not in DIFFICULTIES:
            difficulty = "hard"
        taken = {p.name.lower() for p in self.players}
        name = self.rng.choice([n for n in BOT_NAMES if n.lower() not in taken])
        return self.add_player(f"bot-{uuid.uuid4().hex[:8]}", name, True, difficulty)

    def remove_player(self, player_id: str) -> None:
        p = next((x for x in self.players if x.id == player_id), None)
        if p is None:
            return
        if self.phase == PHASE_LOBBY:
            self.players = [x for x in self.players if x.id != player_id]
            for i, q in enumerate(self.players):
                q.seat = i
            self._say(f"{p.name} left the table.", "leave")
            if self.host_id == player_id and self.players:
                human = next((x for x in self.players if not x.is_bot), None)
                if human:
                    self.host_id = human.id
        else:
            p.connected = False
            self._say(f"{p.name} disconnected - a bot is covering their seat.", "leave")
        self._bump()

    def update_settings(self, **kwargs: Any) -> None:
        if self.phase != PHASE_LOBBY:
            raise GameError("Settings are locked once the game starts.")
        for key, value in kwargs.items():
            if not hasattr(self.settings, key) or value is None:
                continue
            if key == "schedule" and value not in ("down_up", "down", "up_down"):
                continue
            if key == "scoring" and value not in ("classic", "bonus", "penalty"):
                continue
            if key in ("start_cards", "no_trump_every"):
                value = int(value)
            if key == "bot_speed":
                value = max(0.2, min(3.0, float(value)))
            setattr(self.settings, key, value)
        self._bump()

    # ------------------------------------------------------------------- game
    def start_game(self) -> None:
        if self.phase != PHASE_LOBBY:
            raise GameError("The game is already running.")
        if len(self.players) < MIN_PLAYERS:
            raise GameError("You need at least 2 players - add a bot or two.")
        self.schedule = build_schedule(len(self.players), self.settings.start_cards,
                                       self.settings.schedule)
        self.round_index = 0
        self.dealer_seat = self.rng.randrange(len(self.players))
        for p in self.players:
            p.score = 0
            p.round_scores = []
            p.exact_rounds = 0
        self.round_results = []
        self._say("Game on! " + " vs ".join(p.name for p in self.players), "start")
        self.start_round()

    def start_round(self) -> None:
        n = len(self.players)
        cards = self.cards_this_round
        deck = new_deck(self.rng)
        hands = deal(deck, n, cards)
        for p in self.players:
            p.hand = hands[p.seat]
            p.bid = None
            p.tricks = 0
        self.trump = trump_for_round(self.round_index, self.settings.no_trump_every)
        self.trick = []
        self.last_trick = []
        self.last_trick_winner = None
        self.led_suit = None
        self.trick_number = 0
        self.current_seat = (self.dealer_seat + 1) % n
        self.phase = PHASE_BIDDING
        self.deadline = None
        trump_txt = f"{SUIT_NAMES[self.trump]} are trumps" if self.trump else "No trumps this round"
        self._say(
            f"Round {self.round_index + 1}: {cards} card{'s' if cards != 1 else ''} each. "
            f"{trump_txt}. {self.seat_player(self.dealer_seat).name} deals.", "round")
        self._bump()

    # ---------------------------------------------------------------- bidding
    def bid_options(self, player_id: str) -> List[int]:
        p = self.player(player_id)
        if self.phase != PHASE_BIDDING or p.seat != self.current_seat:
            return []
        return legal_bids(self.cards_this_round, self._bids_so_far(), self._is_last_bidder())

    def _bids_so_far(self) -> List[int]:
        return [p.bid for p in self.players if p.bid is not None]

    def _is_last_bidder(self) -> bool:
        return self.current_seat == self.dealer_seat

    def place_bid(self, player_id: str, bid: int) -> None:
        p = self.player(player_id)
        if self.phase != PHASE_BIDDING:
            raise GameError("It is not bidding time.")
        if p.seat != self.current_seat:
            raise GameError("It is not your turn to bid.")
        try:
            bid = int(bid)
        except (TypeError, ValueError):
            raise GameError("That is not a number.")
        allowed = legal_bids(self.cards_this_round, self._bids_so_far(), self._is_last_bidder())
        if bid not in allowed:
            if 0 <= bid <= self.cards_this_round:
                raise GameError(
                    f"As the dealer you cannot bid {bid} - the bids would add up to "
                    f"exactly {self.cards_this_round}.")
            raise GameError(f"Bid between 0 and {self.cards_this_round}.")
        p.bid = bid
        self._say(f"{p.name} bids {bid}.", "bid", playerId=p.id, bid=bid)
        if self._is_last_bidder():
            self.phase = PHASE_PLAYING
            self.current_seat = (self.dealer_seat + 1) % len(self.players)
            total = sum(self._bids_so_far())
            self._say(
                f"Bids are in: {total} bid for {self.cards_this_round} trick"
                f"{'s' if self.cards_this_round != 1 else ''}. "
                f"{self.seat_player(self.current_seat).name} leads.", "phase")
        else:
            self.current_seat = (self.current_seat + 1) % len(self.players)
        self._bump()

    # ------------------------------------------------------------------- play
    def playable_cards(self, player_id: str) -> List[Card]:
        p = self.player(player_id)
        if self.phase != PHASE_PLAYING or p.seat != self.current_seat:
            return []
        return legal_moves(p.hand, self.led_suit)

    def play_card(self, player_id: str, code: str) -> None:
        p = self.player(player_id)
        if self.phase != PHASE_PLAYING:
            raise GameError("You cannot play a card right now.")
        if p.seat != self.current_seat:
            raise GameError("It is not your turn.")
        try:
            card = Card.from_code(code) if isinstance(code, str) else code
        except ValueError:
            raise GameError("That card does not exist.")
        if card not in p.hand:
            raise GameError("That card is not in your hand.")
        allowed = legal_moves(p.hand, self.led_suit)
        if card not in allowed:
            raise GameError(f"You must follow suit - play a {SUIT_NAMES[self.led_suit]}.")
        p.hand.remove(card)
        if not self.trick:
            self.led_suit = card.suit
        self.trick.append({"seat": p.seat, "card": card})
        self._say(f"{p.name} plays the {card.name}.", "play",
                  playerId=p.id, card=card.code)
        if len(self.trick) == len(self.players):
            self._close_trick()
        else:
            self.current_seat = (self.current_seat + 1) % len(self.players)
        self._bump()

    def _close_trick(self) -> None:
        winner_seat = trick_winner([(t["seat"], t["card"]) for t in self.trick], self.trump)
        winner = self.seat_player(winner_seat)
        winner.tricks += 1
        self.trick_number += 1
        self.last_trick = list(self.trick)
        self.last_trick_winner = winner_seat
        need = winner.bid if winner.bid is not None else 0
        state = ("hits their bid" if winner.tricks == need
                 else "is over their bid" if winner.tricks > need
                 else f"needs {need - winner.tricks} more")
        self._say(f"{winner.name} wins trick {self.trick_number} with the "
                  f"{self.trick[[t['seat'] for t in self.trick].index(winner_seat)]['card'].name} "
                  f"- {winner.tricks}/{need}, {state}.", "trick",
                  playerId=winner.id, winnerSeat=winner_seat)
        self.phase = PHASE_TRICK_END
        self.current_seat = winner_seat
        self.deadline = time.time() + 2.0

    def resolve_trick(self) -> None:
        """Clear the finished trick and continue (called after the UI pause)."""
        if self.phase != PHASE_TRICK_END:
            return
        self.trick = []
        self.led_suit = None
        self.deadline = None
        if all(not p.hand for p in self.players):
            self._end_round()
        else:
            self.phase = PHASE_PLAYING
        self._bump()

    # -------------------------------------------------------------- scoring
    def _end_round(self) -> None:
        mode = self.settings.scoring
        rows = []
        for p in self.players:
            bid = p.bid or 0
            pts = score_for(bid, p.tricks, mode)
            p.score += pts
            p.round_scores.append(pts)
            if bid == p.tricks:
                p.exact_rounds += 1
            rows.append({"playerId": p.id, "name": p.name, "bid": bid,
                         "tricks": p.tricks, "points": pts, "total": p.score,
                         "made": bid == p.tricks})
        self.round_results.append({
            "round": self.round_index + 1,
            "cards": self.cards_this_round,
            "trump": self.trump,
            "rows": rows,
        })
        made = [r["name"] for r in rows if r["made"]]
        self._say(
            f"Round {self.round_index + 1} over. "
            + (f"Made their bid: {', '.join(made)}." if made else "Nobody made their bid!"),
            "score")
        self.phase = PHASE_ROUND_END
        self.deadline = time.time() + 7.0
        self._bump()

    def next_round(self) -> None:
        if self.phase != PHASE_ROUND_END:
            return
        if self.round_index + 1 >= len(self.schedule):
            self._end_game()
            return
        self.round_index += 1
        self.dealer_seat = (self.dealer_seat + 1) % len(self.players)
        self.start_round()

    def _end_game(self) -> None:
        top = max(p.score for p in self.players)
        self.winner_ids = [p.id for p in self.players if p.score == top]
        names = [p.name for p in self.players if p.id in self.winner_ids]
        self.phase = PHASE_GAME_OVER
        self.deadline = None
        self._say(("It's a tie between " + " and ".join(names) if len(names) > 1
                   else f"{names[0]} wins the game") + f" with {top} points!", "gameover")
        self._bump()

    def play_again(self) -> None:
        if self.phase != PHASE_GAME_OVER:
            raise GameError("The game is still in progress.")
        self.phase = PHASE_LOBBY
        self.winner_ids = []
        self.round_results = []
        self.trick = []
        self.last_trick = []
        self.log = []
        self.players = [p for p in self.players if p.connected]
        for i, p in enumerate(self.players):
            p.seat = i
            p.hand = []
            p.bid = None
            p.tricks = 0
            p.score = 0
            p.round_scores = []
        self._say("Back to the lobby - ready for another game.", "info")
        self._bump()

    # ------------------------------------------------------------ serialising
    def _public_player(self, p: Player, viewer_id: Optional[str]) -> Dict[str, Any]:
        return {
            "id": p.id,
            "name": p.name,
            "avatar": p.avatar,
            "seat": p.seat,
            "isBot": p.is_bot,
            "difficulty": p.difficulty if p.is_bot else None,
            "connected": p.connected,
            "isHost": p.id == self.host_id,
            "isYou": p.id == viewer_id,
            "cardsLeft": len(p.hand),
            "bid": p.bid,
            "tricks": p.tricks,
            "score": p.score,
            "roundScores": p.round_scores,
            "exactRounds": p.exact_rounds,
            "isTurn": (self.phase in (PHASE_BIDDING, PHASE_PLAYING)
                       and p.seat == self.current_seat),
        }

    def serialize(self, viewer_id: Optional[str] = None) -> Dict[str, Any]:
        viewer = next((p for p in self.players if p.id == viewer_id), None)
        hand: List[Dict[str, Any]] = []
        if viewer:
            playable = {c.code for c in legal_moves(viewer.hand, self.led_suit)} \
                if (self.phase == PHASE_PLAYING and viewer.seat == self.current_seat) else set()
            for c in sorted(viewer.hand, key=sort_key):
                hand.append({"code": c.code, "rank": c.rank, "suit": c.suit,
                             "name": c.name, "playable": c.code in playable})
        return {
            "code": self.code,
            "phase": self.phase,
            "hostId": self.host_id,
            "youId": viewer_id,
            "players": [self._public_player(p, viewer_id) for p in self.players],
            "minPlayers": MIN_PLAYERS,
            "maxPlayers": MAX_PLAYERS,
            "settings": {
                "startCards": self.settings.start_cards,
                "schedule": self.settings.schedule,
                "scoring": self.settings.scoring,
                "noTrumpEvery": self.settings.no_trump_every,
                "botSpeed": self.settings.bot_speed,
            },
            "roundIndex": self.round_index,
            "totalRounds": len(self.schedule),
            "schedule": self.schedule,
            "cardsThisRound": self.cards_this_round,
            "trump": self.trump,
            "dealerSeat": self.dealer_seat,
            "currentSeat": self.current_seat if self.phase in
                           (PHASE_BIDDING, PHASE_PLAYING) else None,
            "trickNumber": self.trick_number,
            "trick": [{"seat": t["seat"], "card": t["card"].code,
                       "name": t["card"].name} for t in self.trick],
            "lastTrick": [{"seat": t["seat"], "card": t["card"].code,
                           "name": t["card"].name} for t in self.last_trick],
            "lastTrickWinner": self.last_trick_winner,
            "ledSuit": self.led_suit,
            "hand": hand,
            "bidOptions": self.bid_options(viewer_id) if viewer_id else [],
            "totalBid": sum(b for b in self._bids_so_far()),
            "roundResults": self.round_results,
            "log": self.log[-60:],
            "winnerIds": self.winner_ids,
            "deadline": self.deadline,
            "version": self.version,
        }
