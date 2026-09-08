import { AnimatePresence, motion } from 'framer-motion'
import PlayingCard from './PlayingCard'
import { SUIT_NAME, SUIT_SYMBOL, cardName } from '../lib/cards'
import { seatAngle, trickStyle } from '../lib/layout'

function TrumpBadge({ trump }) {
  return (
    <div className={`trump-badge${trump ? ` suit-${trump}` : ' is-none'}`}>
      <span className="trump-label">Trump</span>
      <span className="trump-mark" aria-hidden="true">{trump ? SUIT_SYMBOL[trump] : '∅'}</span>
      <span className="trump-name">{trump ? SUIT_NAME[trump] : 'None'}</span>
    </div>
  )
}

/**
 * The middle of the table: the trump badge, the cards on the current trick and
 * a ribbon naming the player who took the last one.
 */
export default function TrickArea({ state, players, mySeat, compact, reduced }) {
  const { trick, lastTrick, lastTrickWinner, phase, trump } = state
  const count = players.length
  const showing = phase === 'trick_end' && lastTrick.length ? lastTrick : trick
  const winnerSeat = phase === 'trick_end' ? lastTrickWinner : null
  const winner = winnerSeat !== null && winnerSeat !== undefined
    ? players.find((p) => p.seat === winnerSeat) : null
  const nameOf = (seat) => players.find((p) => p.seat === seat)?.name || 'Someone'

  return (
    <div className="trick-area">
      <TrumpBadge trump={trump} />

      <ul className="trick-cards" aria-label="Cards on the table">
        <AnimatePresence>
          {showing.map((entry, index) => {
            const isWinner = entry.seat === winnerSeat
            // Fly in from the direction of whoever played it.
            const a = seatAngle(entry.seat, mySeat, count, compact) * Math.PI / 180
            const reach = compact ? 150 : 240
            return (
              <li
                key={`${entry.card}-${entry.seat}`}
                className={`trick-card${isWinner ? ' is-winner' : ''}`}
                style={trickStyle(entry.seat, mySeat, count, compact)}
              >
                <motion.div
                  initial={reduced ? { opacity: 0 } : { opacity: 0, rotate: -25, scale: 0.6,
                    x: Math.cos(a) * reach, y: Math.sin(a) * reach }}
                  animate={{ opacity: 1, x: 0, y: 0, rotate: 0, scale: isWinner ? 1.12 : 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7, y: -20 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 24,
                    delay: reduced ? 0 : index * 0.02 }}
                >
                  <PlayingCard code={entry.card} highlight={isWinner} />
                </motion.div>
                <span className="sr-only">
                  {nameOf(entry.seat)} played the {cardName(entry.card)}
                  {isWinner ? ', winning the trick' : ''}
                </span>
              </li>
            )
          })}
        </AnimatePresence>
      </ul>

      <AnimatePresence>
        {winner && (
          <motion.p
            className="trick-ribbon"
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            aria-hidden="true"
          >
            <strong>{winner.name}</strong> takes it
          </motion.p>
        )}
      </AnimatePresence>

      {phase === 'bidding' && (
        <p className="trick-hint" aria-hidden="true">
          Bidding — how many tricks will you win?
        </p>
      )}
    </div>
  )
}
