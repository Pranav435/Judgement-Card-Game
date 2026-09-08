"""In-memory room registry."""
from __future__ import annotations

import random
import threading
import time
from typing import Dict, List, Optional

from .engine import Game

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no ambiguous I/O/0/1
ROOM_TTL = 60 * 60 * 6  # rooms idle for six hours are swept away


class RoomManager:
    def __init__(self) -> None:
        self._rooms: Dict[str, Game] = {}
        self._touched: Dict[str, float] = {}
        self.lock = threading.RLock()

    def _new_code(self) -> str:
        while True:
            code = "".join(random.choice(ALPHABET) for _ in range(4))
            if code not in self._rooms:
                return code

    def create(self, host_id: str) -> Game:
        with self.lock:
            code = self._new_code()
            game = Game(code, host_id)
            self._rooms[code] = game
            self._touched[code] = time.time()
            return game

    def get(self, code: str) -> Optional[Game]:
        with self.lock:
            code = (code or "").strip().upper()
            game = self._rooms.get(code)
            if game:
                self._touched[code] = time.time()
            return game

    def all(self) -> List[Game]:
        with self.lock:
            return list(self._rooms.values())

    def drop(self, code: str) -> None:
        with self.lock:
            self._rooms.pop(code, None)
            self._touched.pop(code, None)

    def sweep(self) -> None:
        now = time.time()
        with self.lock:
            for code, ts in list(self._touched.items()):
                game = self._rooms.get(code)
                stale = now - ts > ROOM_TTL
                empty = game is not None and all(
                    p.is_bot or not p.connected for p in game.players)
                if stale or (empty and now - ts > 300):
                    self.drop(code)
