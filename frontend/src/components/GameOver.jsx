import { useEffect } from 'react'
import confetti from 'canvas-confetti'
import Modal from './Modal'
import { play as sfx } from '../lib/sound'

export default function GameOver({ state, onPlayAgain, onLeave, isHost, reduced }) {
  const winners = state.players.filter((p) => state.winnerIds.includes(p.id))
  const youWon = winners.some((p) => p.isYou)
  const ranked = [...state.players].sort((a, b) => b.score - a.score)

  useEffect(() => {
    sfx(youWon ? 'fanfare' : 'gameOver')
    if (!youWon || reduced) return undefined
    const end = Date.now() + 1800
    const tick = () => {
      confetti({ particleCount: 4, angle: 60, spread: 70, origin: { x: 0, y: 0.7 },
        colors: ['#f2c94c', '#ffe9a8', '#4ade80', '#fdfbf4'] })
      confetti({ particleCount: 4, angle: 120, spread: 70, origin: { x: 1, y: 0.7 },
        colors: ['#f2c94c', '#ffe9a8', '#4ade80', '#fdfbf4'] })
      if (Date.now() < end) requestAnimationFrame(tick)
    }
    tick()
    return () => confetti.reset()
  }, [youWon, reduced])

  const title = winners.length > 1
    ? `It's a tie: ${winners.map((w) => w.name).join(' & ')}`
    : `${winners[0]?.name || 'Nobody'} wins!`

  return (
    <Modal
      open
      dismissable={false}
      labelledBy="game-over-title"
      title={title}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onLeave}>Leave table</button>
          {isHost ? (
            <button type="button" className="btn btn-primary" data-autofocus onClick={onPlayAgain}>
              Play again
            </button>
          ) : (
            <p className="modal-note" data-autofocus tabIndex={-1}>
              Waiting for the host to start another game…
            </p>
          )}
        </>
      }
    >
      <p className="modal-sub">
        {youWon ? 'You took it. Beautifully judged.' : 'Good game — the cards will fall your way next time.'}
      </p>
      <ol className="podium">
        {ranked.map((p, i) => {
          // On a tie every player on top wears the crown, not just the first row.
          const won = state.winnerIds.includes(p.id)
          return (
          <li key={p.id} className={`podium-row${won ? ' is-first' : ''}${p.isYou ? ' is-you' : ''}`}>
            <span className="podium-pos">
              {won ? <span aria-hidden="true">👑</span> : i + 1}
              {won && <span className="sr-only">Winner,</span>}
            </span>
            <span className="podium-avatar" aria-hidden="true">{p.avatar}</span>
            <span className="podium-name">{p.name}{p.isBot ? ' (bot)' : ''}</span>
            <span className="podium-exact">{p.exactRounds} exact</span>
            <span className="podium-score">{p.score}</span>
          </li>
          )
        })}
      </ol>
    </Modal>
  )
}
