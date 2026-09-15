/** A realistic serialized game state, matching what the Flask server sends. */
export function makeState(patch = {}) {
  const players = patch.players || [
    { id: 'me', name: 'Ann', avatar: '🦊', seat: 0, isBot: false, difficulty: null,
      connected: true, isHost: true, isYou: true, cardsLeft: 4, bid: 2, tricks: 1,
      score: 23, roundScores: [12, 11], exactRounds: 2, isTurn: true },
    { id: 'b1', name: 'Ravi', avatar: '🐼', seat: 1, isBot: true, difficulty: 'hard',
      connected: true, isHost: false, isYou: false, cardsLeft: 4, bid: 1, tricks: 0,
      score: 10, roundScores: [10, 0], exactRounds: 1, isTurn: false },
    { id: 'b2', name: 'Meera', avatar: '🦉', seat: 2, isBot: true, difficulty: 'medium',
      connected: true, isHost: false, isYou: false, cardsLeft: 4, bid: 0, tricks: 1,
      score: 0, roundScores: [0, 0], exactRounds: 0, isTurn: false },
  ]
  return {
    code: 'ABCD', phase: 'playing', hostId: 'me', youId: 'me', players,
    minPlayers: 2, maxPlayers: 10,
    settings: { startCards: 5, schedule: 'down', scoring: 'classic',
      noTrumpEvery: 0, botSpeed: 1 },
    roundIndex: 2, totalRounds: 5, schedule: [5, 4, 3, 2, 1], cardsThisRound: 5,
    trump: 'S', dealerSeat: 2, currentSeat: 0, trickNumber: 1,
    trick: [], lastTrick: [], lastTrickWinner: null, ledSuit: null,
    hand: [
      { code: 'AS', rank: 'A', suit: 'S', name: 'Ace of Spades', playable: true },
      { code: 'TH', rank: 'T', suit: 'H', name: 'Ten of Hearts', playable: true },
      { code: '3D', rank: '3', suit: 'D', name: 'Three of Diamonds', playable: true },
      { code: '7C', rank: '7', suit: 'C', name: 'Seven of Clubs', playable: true },
    ],
    bidOptions: [], totalBid: 3,
    roundResults: [
      { round: 1, cards: 5, trump: 'S', rows: [
        { playerId: 'me', name: 'Ann', bid: 2, tricks: 2, points: 12, total: 12, made: true },
        { playerId: 'b1', name: 'Ravi', bid: 0, tricks: 0, points: 10, total: 10, made: true },
        { playerId: 'b2', name: 'Meera', bid: 3, tricks: 3, points: 13, total: 13, made: true },
      ] },
    ],
    log: [{ id: 'l1', text: 'Round 3 begins.', kind: 'round', ts: 0 }],
    winnerIds: [], deadline: null, version: 7,
    ...patch,
  }
}
