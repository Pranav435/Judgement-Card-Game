export const SUIT_SYMBOL = { S: '♠', D: '♦', C: '♣', H: '♥' }
export const SUIT_NAME = { S: 'Spades', D: 'Diamonds', C: 'Clubs', H: 'Hearts' }
export const SUIT_COLOR = { S: 'black', C: 'black', D: 'red', H: 'red' }
export const RANK_NAME = {
  2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight',
  9: 'Nine', T: 'Ten', J: 'Jack', Q: 'Queen', K: 'King', A: 'Ace',
}
export const RANK_LABEL = { T: '10' }

export const rankLabel = (r) => RANK_LABEL[r] || r
export const cardName = (code) =>
  code ? `${RANK_NAME[code[0]]} of ${SUIT_NAME[code[1]]}` : 'a card'
export const suitName = (s) => (s ? SUIT_NAME[s] : 'No trump')

/** "3 tricks" / "1 trick" - used everywhere, including screen reader text. */
export const tricks = (n) => `${n} trick${n === 1 ? '' : 's'}`
export const cards = (n) => `${n} card${n === 1 ? '' : 's'}`

export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}
