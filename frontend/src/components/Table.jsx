import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Announcer from './Announcer'
import BidPanel from './BidPanel'
import GameLog from './GameLog'
import GameOver from './GameOver'
import Hand from './Hand'
import RoundSummary from './RoundSummary'
import Scoreboard from './Scoreboard'
import Seat, { seatStatus } from './Seat'
import TopBar from './TopBar'
import TrickArea from './TrickArea'
import { SUIT_NAME, cards as cardsWord, tricks } from '../lib/cards'
import { isCrowded, seatStyle } from '../lib/layout'
import { play as sfx } from '../lib/sound'

const REACTIONS = ['👏', '😮', '😂', '🔥', '😭']

/** A sentence describing everything on the table, for the "read aloud" key. */
function describeTable(state) {
  const you = state.players.find((p) => p.isYou)
  const others = state.players.filter((p) => !p.isYou)
  const parts = [
    `Round ${state.roundIndex + 1} of ${state.totalRounds}, ${cardsWord(state.cardsThisRound)} each.`,
    state.trump ? `${SUIT_NAME[state.trump]} are trumps.` : 'No trump this round.',
  ]
  if (you) {
    parts.push(you.bid === null || you.bid === undefined
      ? 'You have not bid yet.'
      : `You bid ${you.bid} and have won ${tricks(you.tricks)}, ${seatStatus(you, state.phase)}.`)
    parts.push(`You hold ${cardsWord(you.cardsLeft)}.`)
  }
  others.forEach((p) => {
    parts.push(`${p.name}: ${p.bid === null || p.bid === undefined ? 'no bid yet'
      : `bid ${p.bid}, won ${p.tricks}`}, ${p.cardsLeft} cards, ${p.score} points.`)
  })
  if (state.trick.length) {
    parts.push('On the table: ' + state.trick.map((t) => {
      const who = state.players.find((p) => p.seat === t.seat)
      return `${who?.name} played the ${t.name}`
    }).join(', ') + '.')
  } else if (state.phase === 'playing') {
    parts.push('No cards played to this trick yet.')
  }
  const turn = state.players.find((p) => p.isTurn)
  if (turn) parts.push(turn.isYou ? 'It is your turn.' : `Waiting for ${turn.name}.`)
  return parts.join(' ')
}

export default function Table({ state, actions, prefs, setPrefs, status, reduced,
  onLeave, onHelp, onSettings, error, reaction, showScores, onToggleScores }) {
  const you = state.players.find((p) => p.isYou)
  const mySeat = you?.seat ?? 0
  const others = state.players.filter((p) => p.seat !== mySeat)
  const compact = useCompact()
  const [polite, setPolite] = useState('')
  const [assertive, setAssertive] = useState('')
  const [countdown, setCountdown] = useState(0)
  const seenLog = useRef(new Set())
  const prevPhase = useRef(state.phase)
  const prevTrickCount = useRef(0)

  const yourTurnToPlay = state.phase === 'playing' && !!you?.isTurn
  const yourTurnToBid = state.phase === 'bidding' && !!you?.isTurn

  /* -------------------------------------------------- announcements + sound */
  useEffect(() => {
    const fresh = state.log.filter((e) => !seenLog.current.has(e.id))
    if (!fresh.length) return
    fresh.forEach((e) => seenLog.current.add(e.id))
    setPolite(fresh.map((e) => e.text).join(' '))
    fresh.forEach((e) => {
      if (e.kind === 'trick') sfx(e.playerId === you?.id ? 'trickWin' : 'trickLose')
      else if (e.kind === 'bid' && e.playerId !== you?.id) sfx('bid', e.bid)
      else if (e.kind === 'join') sfx('join')
      else if (e.kind === 'leave') sfx('leave')
    })
  }, [state.log, you?.id])

  useEffect(() => {
    if (state.trick.length > prevTrickCount.current) sfx('play')
    prevTrickCount.current = state.trick.length
  }, [state.trick.length])

  useEffect(() => {
    if (prevPhase.current === state.phase) return
    if (state.phase === 'bidding') { sfx('shuffle'); setTimeout(() => sfx('trump'), 420) }
    if (state.phase === 'round_end') {
      const row = state.roundResults.at(-1)?.rows.find((r) => r.playerId === you?.id)
      sfx(row?.made ? 'made' : 'missed')
    }
    prevPhase.current = state.phase
  }, [state.phase, state.roundResults, you?.id])

  useEffect(() => {
    if (yourTurnToBid) { setAssertive(`Your turn to bid. Choose 0 to ${state.cardsThisRound}.`); sfx('turn') }
    else if (yourTurnToPlay) {
      const playable = state.hand.filter((c) => c.playable)
      setAssertive(`Your turn to play. ${playable.length} of ${state.hand.length} cards are legal.`)
      sfx('turn')
    } else setAssertive('')
  }, [yourTurnToBid, yourTurnToPlay, state.cardsThisRound, state.hand])

  useEffect(() => { if (error) { sfx('error'); setAssertive(error.message) } }, [error])

  /* ------------------------------------------------------------- countdown */
  useEffect(() => {
    if (!state.deadline) { setCountdown(0); return undefined }
    const id = setInterval(() => {
      setCountdown(Math.max(0, Math.ceil(state.deadline * 1000 - Date.now()) / 1000 | 0))
    }, 250)
    return () => clearInterval(id)
  }, [state.deadline])

  /* -------------------------------------------------------------- shortcuts */
  const readTable = useCallback(() => setPolite(describeTable(state)), [state])
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target.matches?.('input, textarea, select')) return
      if (e.key === '?') { e.preventDefault(); onHelp() }
      else if (e.key.toLowerCase() === 's') setPrefs({ sound: !prefs.sound })
      else if (e.key.toLowerCase() === 't') { e.preventDefault(); readTable() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onHelp, prefs.sound, setPrefs, readTable])

  const playCard = useCallback((code) => { sfx('play'); actions.playCard(code) }, [actions])

  const seatPositions = useMemo(
    () => Object.fromEntries(others.map((p) =>
      [p.id, seatStyle(p.seat, mySeat, state.players.length, compact)])),
    [others, mySeat, state.players.length, compact])

  return (
    <div className="game">
      <a className="skip-link" href="#your-hand">Skip to your hand</a>
      <TopBar
        state={state} prefs={prefs} setPrefs={setPrefs} status={status}
        onHelp={onHelp} onSettings={onSettings} onLeave={onLeave}
        showScores={showScores} onToggleScores={onToggleScores}
      />

      <main className="table-wrap" id="main">
        <h1 className="sr-only">
          Kachuful, round {state.roundIndex + 1} of {state.totalRounds}
        </h1>

        <div className="felt">
          <div className={`felt-inner${isCrowded(state.players.length) ? ' is-crowded' : ''}`}>
            {others.map((p) => (
              <Seat
                key={p.id} player={p} phase={state.phase} trump={state.trump}
                position={seatPositions[p.id]}
                reaction={reaction?.playerId === p.id ? reaction : null}
              />
            ))}
            <TrickArea state={state} players={state.players} mySeat={mySeat}
              compact={compact} reduced={reduced} />
          </div>
        </div>

        <AnimatePresence>
          {yourTurnToBid && <BidPanel state={state} onBid={actions.placeBid} />}
        </AnimatePresence>

        <section className="you-area" aria-label="Your seat">
          <div className="you-bar">
            <div className="you-id">
              <span className="you-avatar" aria-hidden="true">{you?.avatar}</span>
              <span className="you-name">{you?.name}</span>
              {state.dealerSeat === mySeat && <span className="tag">dealer</span>}
            </div>
            <p className="you-stats">
              {you && you.bid !== null && you.bid !== undefined ? (
                <>
                  <strong>{you.tricks}</strong> of <strong>{you.bid}</strong>
                  <span className="you-status"> · {seatStatus(you, state.phase)}</span>
                </>
              ) : <span className="you-status">no bid yet</span>}
              <span className="you-score">{you?.score ?? 0} pts</span>
            </p>
            <div className="reactions" role="group" aria-label="Send a reaction">
              {REACTIONS.map((emoji) => (
                <button key={emoji} type="button" className="reaction-btn"
                  aria-label={`React with ${emoji}`}
                  onClick={() => { sfx('tick'); actions.react(emoji) }}>{emoji}</button>
              ))}
            </div>
          </div>

          <div id="your-hand" tabIndex={-1}>
            <Hand
              cards={state.hand} yourTurn={yourTurnToPlay} ledSuit={state.ledSuit}
              trump={state.trump} onPlay={playCard} onBlocked={setAssertive}
            />
          </div>

          <button type="button" className="btn btn-sm btn-ghost read-table" onClick={readTable}>
            Read the table aloud
          </button>
        </section>
      </main>

      <AnimatePresence>
        {showScores && (
          <motion.aside
            className="side-panel card-panel"
            initial={{ x: '105%' }} animate={{ x: 0 }} exit={{ x: '105%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 32 }}
            aria-label="Scores and history"
          >
            <button type="button" className="btn btn-icon btn-ghost side-close"
              onClick={onToggleScores} aria-label="Close the scoreboard">✕</button>
            <Scoreboard state={state} />
            <GameLog log={state.log} />
          </motion.aside>
        )}
      </AnimatePresence>

      {state.phase === 'round_end' && (
        <RoundSummary state={state} onContinue={actions.continueRound} secondsLeft={countdown} />
      )}
      {state.phase === 'game_over' && (
        <GameOver state={state} reduced={reduced} isHost={state.hostId === state.youId}
          onPlayAgain={actions.playAgain} onLeave={onLeave} />
      )}

      <AnimatePresence>
        {error && (
          <motion.p className="toast" role="presentation"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {error.message}
          </motion.p>
        )}
      </AnimatePresence>

      <Announcer polite={polite} assertive={assertive} />
    </div>
  )
}

function useCompact() {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 760)
  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 760)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return compact
}
