import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { play as sfx } from '../lib/sound'
import { SUIT_NAME, SUIT_SYMBOL, cards as cardsWord } from '../lib/cards'

const SCORING = {
  classic: '10 + your bid when you are exact, otherwise nothing',
  bonus: '10 + your bid squared — rewards ambitious bids',
  penalty: '10 + your bid when exact, minus 10 per trick when you miss',
}
const SCHEDULES = {
  down_up: 'Down and back up (the full game)',
  down: 'Down only — a shorter game',
  up_down: 'Up then down',
}

function maxCards(n) { return Math.max(1, Math.min(13, Math.floor(52 / Math.max(2, n)))) }

function preview(n, start, schedule) {
  const top = Math.min(start || maxCards(n), maxCards(n))
  if (schedule === 'down') return Array.from({ length: top }, (_, i) => top - i)
  if (schedule === 'up_down') {
    const up = Array.from({ length: top }, (_, i) => i + 1)
    return [...up, ...up.slice(0, -1).reverse()]
  }
  const down = Array.from({ length: top }, (_, i) => top - i)
  return [...down, ...down.slice(0, -1).reverse()]
}

export default function Lobby({ state, actions, isHost, onLeave }) {
  const [copied, setCopied] = useState(false)
  const n = state.players.length
  const cap = maxCards(n)
  const start = Math.min(state.settings.startCards || cap, cap)
  const rounds = useMemo(
    () => preview(n, start, state.settings.schedule), [n, start, state.settings.schedule])

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.code}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareUrl) } catch { /* denied */ }
    setCopied(true); sfx('tick'); setTimeout(() => setCopied(false), 2200)
  }

  return (
    <main className="lobby" id="main">
      <div className="lobby-grid">
        <section className="card-panel lobby-players" aria-labelledby="players-title">
          <header className="lobby-head">
            <div>
              <h1 id="players-title">Table {state.code}</h1>
              <p className="lobby-sub">
                {n} of {state.maxPlayers} seats taken · you need at least{' '}
                {state.minPlayers} to start
              </p>
            </div>
            <button type="button" className="btn btn-sm" onClick={copy}>
              {copied ? 'Link copied ✓' : 'Copy invite link'}
            </button>
          </header>

          <ul className="player-list" aria-label="Players at this table">
            <AnimatePresence initial={false}>
              {state.players.map((p) => (
                <motion.li
                  key={p.id} layout
                  initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className={`player-row${p.isYou ? ' is-you' : ''}`}
                >
                  <span className="player-avatar" aria-hidden="true">{p.avatar}</span>
                  <span className="player-name">
                    {p.name}
                    {p.isYou && <span className="tag">you</span>}
                    {p.isHost && <span className="tag">host</span>}
                    {p.isBot && <span className="tag">bot · {p.difficulty}</span>}
                  </span>
                  {isHost && !p.isYou && (
                    <button
                      type="button" className="btn btn-sm btn-ghost btn-danger"
                      aria-label={`Remove ${p.name} from the table`}
                      onClick={() => { sfx('leave'); actions.removePlayer(p.id) }}
                    >Remove</button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          {isHost && (
            <div className="bot-adder" role="group" aria-label="Add a bot player">
              <span className="bot-adder-label">Add a bot:</span>
              {['easy', 'medium', 'hard'].map((d) => (
                <button
                  key={d} type="button" className="btn btn-sm"
                  disabled={n >= state.maxPlayers}
                  onClick={() => { sfx('join'); actions.addBot(d) }}
                >{d}</button>
              ))}
            </div>
          )}

          <div className="lobby-actions">
            <button type="button" className="btn btn-ghost" onClick={onLeave}>Leave</button>
            {isHost ? (
              <button
                type="button" className="btn btn-primary btn-lg"
                disabled={n < state.minPlayers}
                onClick={() => { sfx('shuffle'); actions.startGame() }}
              >
                Deal the first round
              </button>
            ) : (
              <p className="lobby-wait" role="status">Waiting for the host to deal…</p>
            )}
          </div>
        </section>

        <section className="card-panel lobby-settings" aria-labelledby="house-rules-title">
          <h2 id="house-rules-title">House rules</h2>
          <fieldset disabled={!isHost} className="settings-fieldset">
            <legend className="sr-only">Game settings, host only</legend>

            <div className="field">
              <label htmlFor="start-cards">Cards in the first round</label>
              <input
                id="start-cards" type="range" min="1" max={cap} value={start}
                aria-valuetext={cardsWord(start)}
                onChange={(e) => actions.updateSettings({ startCards: Number(e.target.value) })}
              />
              <p className="field-help">{cardsWord(start)} each · {rounds.length} rounds</p>
            </div>

            <div className="field">
              <label htmlFor="schedule">Round pattern</label>
              <select id="schedule" className="select" value={state.settings.schedule}
                onChange={(e) => actions.updateSettings({ schedule: e.target.value })}>
                {Object.entries(SCHEDULES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>

            <div className="field">
              <label htmlFor="scoring">Scoring</label>
              <select id="scoring" className="select" value={state.settings.scoring}
                onChange={(e) => actions.updateSettings({ scoring: e.target.value })}>
                <option value="classic">Classic</option>
                <option value="bonus">Bonus (bid squared)</option>
                <option value="penalty">With penalties</option>
              </select>
              <p className="field-help">{SCORING[state.settings.scoring]}</p>
            </div>

            <div className="field">
              <label htmlFor="notrump">No-trump rounds</label>
              <select id="notrump" className="select" value={state.settings.noTrumpEvery}
                onChange={(e) => actions.updateSettings({ noTrumpEvery: Number(e.target.value) })}>
                <option value={0}>Never — always a trump suit</option>
                <option value={5}>Every 5th round</option>
                <option value={4}>Every 4th round</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="botspeed">Bot thinking time</label>
              <input
                id="botspeed" type="range" min="0.2" max="2" step="0.2"
                value={state.settings.botSpeed}
                aria-valuetext={`${state.settings.botSpeed} seconds`}
                onChange={(e) => actions.updateSettings({ botSpeed: Number(e.target.value) })}
              />
              <p className="field-help">
                {state.settings.botSpeed <= 0.4 ? 'Snappy' :
                  state.settings.botSpeed >= 1.6 ? 'Leisurely' : 'Natural'}
              </p>
            </div>
          </fieldset>

          <div className="round-preview">
            <span className="round-preview-label" id="rounds-label">Rounds</span>
            <ol className="round-chips" aria-labelledby="rounds-label">
              {rounds.map((c, i) => {
                const every = state.settings.noTrumpEvery
                const noTrump = every > 0 && (i + 1) % every === 0
                // The trump cycle skips the no-trump rounds rather than
                // burning a suit on them.
                const suit = noTrump ? null
                  : 'SDCH'[(i - (every ? Math.floor((i + 1) / every) : 0) + 4) % 4]
                return (
                  <li key={i}>
                    <span className={`round-chip suit-${suit || 'none'}`}>
                      <span className="round-chip-n">{c}</span>
                      <span className="round-chip-s" aria-hidden="true">
                        {suit ? SUIT_SYMBOL[suit] : '∅'}
                      </span>
                      <span className="sr-only">
                        {` card${c === 1 ? '' : 's'}, ${suit ? SUIT_NAME[suit] : 'no'} trump`}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>
      </div>
    </main>
  )
}
