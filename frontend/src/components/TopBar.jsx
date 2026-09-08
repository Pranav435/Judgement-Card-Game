import { SUIT_NAME, SUIT_SYMBOL, cards as cardsWord } from '../lib/cards'

export default function TopBar({ state, prefs, setPrefs, onHelp, onSettings, onLeave,
  onToggleScores, showScores, status }) {
  const turn = state.players.find((p) => p.isTurn)
  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="brand" aria-hidden="true">♠</span>
        <div className="topbar-round">
          <span className="topbar-round-main">
            Round {state.roundIndex + 1}<span className="dim">/{state.totalRounds}</span>
          </span>
          <span className="topbar-round-sub">
            {cardsWord(state.cardsThisRound)} each
          </span>
        </div>
        <span className={`trump-chip suit-${state.trump || 'none'}`}>
          <span aria-hidden="true">{state.trump ? SUIT_SYMBOL[state.trump] : '∅'}</span>
          <span className="sr-only">Trump suit: </span>
          {state.trump ? SUIT_NAME[state.trump] : 'No trump'}
        </span>
      </div>

      <p className="topbar-turn" role="status">
        {state.phase === 'bidding' && turn && (turn.isYou ? 'Your bid' : `${turn.name} is bidding`)}
        {state.phase === 'playing' && turn && (turn.isYou ? 'Your turn' : `${turn.name} to play`)}
        {state.phase === 'trick_end' && 'Trick complete'}
        {state.phase === 'round_end' && 'Round complete'}
      </p>

      <div className="topbar-right">
        {status !== 'online' && <span className="tag tag-warn">offline</span>}
        <button type="button" className="btn btn-icon btn-ghost"
          aria-pressed={showScores} aria-label="Toggle the scoreboard"
          onClick={onToggleScores}>📊</button>
        <button type="button" className="btn btn-icon btn-ghost"
          aria-pressed={prefs.sound}
          aria-label={prefs.sound ? 'Mute sound' : 'Unmute sound'}
          onClick={() => setPrefs({ sound: !prefs.sound })}>{prefs.sound ? '🔊' : '🔇'}</button>
        <button type="button" className="btn btn-icon btn-ghost" aria-label="Comfort and access settings"
          onClick={onSettings}>⚙️</button>
        <button type="button" className="btn btn-icon btn-ghost" aria-label="How to play"
          onClick={onHelp}>?</button>
        <button type="button" className="btn btn-sm btn-ghost topbar-leave" onClick={onLeave}>
          <span aria-hidden="true" className="leave-icon">🚪</span>
          <span className="leave-word">Leave</span>
        </button>
      </div>
    </header>
  )
}
