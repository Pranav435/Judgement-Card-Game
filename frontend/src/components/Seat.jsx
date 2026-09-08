import { motion } from 'framer-motion'
import { tricks } from '../lib/cards'

function TrickPips({ bid, won }) {
  if (bid === null || bid === undefined) return null
  const total = Math.max(bid, won)
  if (total === 0) {
    return <span className={`pips pips-nil${won === 0 ? ' is-made' : ' is-over'}`}>nil</span>
  }
  return (
    <span className="pips" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`pip${i < won ? ' is-won' : ''}${i >= bid ? ' is-extra' : ''}`}
        />
      ))}
    </span>
  )
}

export function seatStatus(p, phase) {
  if (p.bid === null || p.bid === undefined) {
    return phase === 'bidding' ? 'still to bid' : 'no bid'
  }
  const need = p.bid - p.tricks
  if (need === 0) return 'exactly on bid'
  if (need < 0) return `${Math.abs(need)} over`
  return `needs ${need} more`
}

export default function Seat({ player, phase, trump, position, reaction }) {
  const active = player.isTurn
  const label = [
    player.name,
    player.isYou ? '(you)' : '',
    player.isBot ? `bot, ${player.difficulty}` : '',
    !player.connected ? 'disconnected, played by the computer' : '',
    player.bid === null || player.bid === undefined
      ? (phase === 'bidding' ? 'has not bid yet' : '')
      : `bid ${player.bid}, won ${tricks(player.tricks)}, ${seatStatus(player, phase)}`,
    `${player.cardsLeft} cards in hand`,
    `score ${player.score}`,
    active ? 'their turn now' : '',
  ].filter(Boolean).join(', ')

  // The outer element owns the position (a CSS transform centres it on its
  // point); the inner one owns the animation.  Framer writes its own transform,
  // so the two must never live on the same element or the seat drifts off its
  // seat by half its own size.
  return (
    <div className={`seat${active ? ' is-active' : ''}${player.isYou ? ' is-you' : ''}`}
      style={position}>
      <p className="sr-only">{label}</p>
      <motion.div
        className="seat-motion"
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.8 }}
      >
      <div className="seat-body" aria-hidden="true">
        <div className="seat-avatar">
          <span className="seat-emoji">{player.avatar}</span>
          {active && <span className="seat-ring" />}
          {player.cardsLeft > 0 && (
            <span className="seat-count" title={`${player.cardsLeft} cards left`}>
              {player.cardsLeft}
            </span>
          )}
        </div>
        <div className="seat-info">
          <span className="seat-name">
            {player.name}
            {player.isBot && <span className="seat-badge">BOT</span>}
            {!player.connected && <span className="seat-badge seat-badge-off">AFK</span>}
          </span>
          <span className="seat-line">
            <TrickPips bid={player.bid} won={player.tricks} />
            {player.bid !== null && player.bid !== undefined && (
              <span className="seat-bid">{player.tricks}/{player.bid}</span>
            )}
            {phase === 'bidding' && (player.bid === null || player.bid === undefined) && (
              <span className="seat-thinking">thinking…</span>
            )}
          </span>
        </div>
        <span className="seat-score">{player.score}</span>
      </div>
      {reaction && (
        <motion.span
          className="seat-reaction"
          key={reaction.at}
          initial={{ opacity: 0, y: 0, scale: 0.5 }}
          animate={{ opacity: 1, y: -34, scale: 1.2 }}
          exit={{ opacity: 0 }}
          aria-hidden="true"
        >
          {reaction.emoji}
        </motion.span>
      )}
      </motion.div>
    </div>
  )
}
