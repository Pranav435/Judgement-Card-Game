import { useCallback, useEffect, useRef, useState } from 'react'
import PlayingCard from './PlayingCard'
import { SUIT_NAME } from '../lib/cards'
import { play as sfx } from '../lib/sound'

/**
 * The player's fanned hand.
 *
 * Keyboard: the hand is a single tab stop (roving tabindex).  Left/Right (and
 * Up/Down) move between cards, Home/End jump to the ends, Enter or Space plays
 * the focused card.  Unplayable cards stay focusable and explain themselves
 * rather than disappearing from the tab order.
 */
export default function Hand({ cards, yourTurn, ledSuit, onPlay, onBlocked, trump }) {
  const [active, setActive] = useState(0)
  const refs = useRef([])
  const focusWanted = useRef(false)

  useEffect(() => {
    if (active > cards.length - 1) setActive(Math.max(0, cards.length - 1))
  }, [cards.length, active])

  useEffect(() => {
    if (focusWanted.current) {
      refs.current[active]?.focus()
      focusWanted.current = false
    }
  }, [active])

  const move = useCallback((delta) => {
    focusWanted.current = true
    setActive((i) => {
      const next = Math.min(cards.length - 1, Math.max(0, i + delta))
      if (next !== i) sfx('tick')
      return next
    })
  }, [cards.length])

  const attempt = useCallback((card) => {
    if (!yourTurn) { onBlocked?.('It is not your turn yet.'); sfx('error'); return }
    if (!card.playable) {
      onBlocked?.(`You must follow suit - play a ${SUIT_NAME[ledSuit] || 'led suit'} card.`)
      sfx('error')
      return
    }
    onPlay(card.code)
  }, [yourTurn, ledSuit, onPlay, onBlocked])

  const onKeyDown = (event, index, card) => {
    const keys = {
      ArrowLeft: () => move(-1), ArrowDown: () => move(-1),
      ArrowRight: () => move(1), ArrowUp: () => move(1),
      Home: () => { focusWanted.current = true; setActive(0) },
      End: () => { focusWanted.current = true; setActive(cards.length - 1) },
      Enter: () => attempt(card), ' ': () => attempt(card),
    }
    const handler = keys[event.key]
    if (handler) { event.preventDefault(); setActive(index); handler() }
  }

  if (!cards.length) {
    return <p className="hand-empty">Your hand is empty - the round is over.</p>
  }

  const mid = (cards.length - 1) / 2
  const spread = Math.min(7, 46 / cards.length)
  // Never overlap by half a card or more, or a card's centre would sit
  // underneath the next one and clicks would land on the wrong card.
  const overlap = Math.min(0.44, 0.1 + cards.length * 0.028)
  // Cards pivot on their bottom edge, so the outermost one's lower corner
  // swings below the row of card bottoms - half a card's width times the sine
  // of its angle, plus however far the arc has already pushed it down.  The
  // fan has to reserve that strip, or a short screen clips the ends off it.
  const tilt = (mid * spread * Math.PI) / 180
  const drop = `calc(${(mid ** 1.7 * 1.1 * Math.cos(tilt)).toFixed(2)}px`
    + ` + var(--card-w) * ${(Math.sin(tilt) / 2).toFixed(4)})`

  return (
    <div
      className={`hand${yourTurn ? ' is-active' : ''}`}
      role="group"
      aria-label={`Your hand, ${cards.length} card${cards.length === 1 ? '' : 's'}`}
      style={{ '--fan-count': cards.length, '--fan-overlap': overlap, '--fan-drop': drop }}
    >
      {cards.map((card, i) => {
        const angle = (i - mid) * spread
        const lift = Math.abs(i - mid) ** 1.7 * 1.1
        const label = `${card.name}.${
          yourTurn ? (card.playable ? ' Playable.' : ` Cannot play, you must follow ${SUIT_NAME[ledSuit]}.`) : ''
        }${card.suit === trump ? ' Trump.' : ''}`
        return (
          <button
            key={card.code}
            ref={(el) => { refs.current[i] = el }}
            type="button"
            className={`hand-slot${yourTurn && card.playable ? ' is-playable' : ''}${
              yourTurn && !card.playable ? ' is-blocked' : ''}`}
            style={{ '--i': i, '--angle': `${angle}deg`, '--lift': `${lift}px` }}
            tabIndex={i === active ? 0 : -1}
            aria-label={label}
            aria-disabled={yourTurn && !card.playable ? 'true' : undefined}
            onClick={() => { setActive(i); attempt(card) }}
            onFocus={() => setActive(i)}
            onKeyDown={(e) => onKeyDown(e, i, card)}
          >
            <PlayingCard code={card.code} dimmed={yourTurn && !card.playable} />
          </button>
        )
      })}
    </div>
  )
}
