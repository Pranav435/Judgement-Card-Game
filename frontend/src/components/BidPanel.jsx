import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { play as sfx } from '../lib/sound'
import { tricks } from '../lib/cards'

/**
 * The bidding controls.  Every legal bid is a button; the one the dealer is
 * forbidden to make is shown, disabled, with the reason - hiding it would make
 * the rule invisible to a player learning the game.
 */
export default function BidPanel({ state, onBid }) {
  const total = state.cardsThisRound
  const options = state.bidOptions || []
  const banned = Array.from({ length: total + 1 }, (_, i) => i).find((n) => !options.includes(n))
  const bidsIn = state.players.filter((p) => p.bid !== null && p.bid !== undefined)
  const soFar = bidsIn.reduce((sum, p) => sum + p.bid, 0)

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.matches?.('input, textarea, select')) return
      if (!/^[0-9]$/.test(e.key)) return
      const n = Number(e.key)
      if (options.includes(n)) { e.preventDefault(); sfx('bid', n); onBid(n) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options, onBid])

  return (
    <motion.section
      className="bid-panel card-panel"
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      aria-labelledby="bid-heading"
    >
      <div className="bid-head">
        <h2 id="bid-heading">Your bid</h2>
        <p className="bid-sub">
          {bidsIn.length} of {state.players.length} in · {soFar} bid for {tricks(total)} available
          {banned !== undefined && <> · you cannot bid <strong>{banned}</strong></>}
        </p>
      </div>
      <div className="bid-buttons" role="group" aria-labelledby="bid-heading">
        {Array.from({ length: total + 1 }, (_, n) => {
          const allowed = options.includes(n)
          return (
            <button
              key={n}
              type="button"
              className={`bid-btn${allowed ? '' : ' is-banned'}`}
              disabled={!allowed}
              aria-label={allowed
                ? `Bid ${n} ${n === 1 ? 'trick' : 'tricks'}`
                : `Cannot bid ${n}: as dealer your bid may not make the bids add up to ${total}`}
              onClick={() => { sfx('bid', n); onBid(n) }}
            >
              {n}
            </button>
          )
        })}
      </div>
      <p className="bid-tip">
        Press a number key to bid. Score {state.settings.scoring === 'bonus'
          ? '10 + your bid squared' : '10 + your bid'} for getting it exactly right.
      </p>
    </motion.section>
  )
}
