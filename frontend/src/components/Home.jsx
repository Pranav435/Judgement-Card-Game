import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import PlayingCard from './PlayingCard'
import { unlockAudio, play as sfx } from '../lib/sound'

const SHOWCASE = ['AS', 'KD', 'QC', 'JH']

export default function Home({ onCreate, onJoin, initialCode, status, onHelp, offline }) {
  const [name, setName] = useState(() => {
    try { return localStorage.getItem('kachuful:name') || '' } catch { return '' }
  })
  const [code, setCode] = useState(initialCode || '')
  const [mode, setMode] = useState(initialCode ? 'join' : null)
  const nameRef = useRef(null)
  const codeRef = useRef(null)

  useEffect(() => { nameRef.current?.focus() }, [])
  useEffect(() => {
    try { if (name) localStorage.setItem('kachuful:name', name) } catch { /* ignore */ }
  }, [name])

  const go = (event) => {
    event.preventDefault()
    if (offline) return          // nothing to connect to
    unlockAudio()
    const who = name.trim() || 'Player'
    if (mode === 'join') {
      if (code.trim().length !== 4) { codeRef.current?.focus(); return }
      sfx('join')
      onJoin(code.trim().toUpperCase(), who)
    } else {
      sfx('shuffle')
      onCreate(who)
    }
  }

  return (
    <main className="home" id="main">
      <div className="home-art" aria-hidden="true">
        {SHOWCASE.map((c, i) => (
          <motion.span
            key={c}
            className="home-card"
            initial={{ y: 60, opacity: 0, rotate: -12 + i * 8 }}
            animate={{ y: 0, opacity: 1, rotate: -12 + i * 8 }}
            transition={{ delay: 0.08 * i, type: 'spring', stiffness: 200, damping: 18 }}
            style={{ '--i': i }}
          >
            <PlayingCard code={c} />
          </motion.span>
        ))}
      </div>

      <motion.div className="home-panel card-panel"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}>
        <p className="home-eyebrow">Ka · Chu · Fu · L</p>
        <h1 className="home-title">Kachuful <span>Judgement</span></h1>
        <p className="home-blurb">
          Bid exactly the tricks you will take. No more, no fewer. Play with friends
          online, or fill the table with bots that count cards.
        </p>

        <form className="home-form" onSubmit={go}>
          <div className="field">
            <label htmlFor="player-name">Your name</label>
            <input
              id="player-name" ref={nameRef} className="input" value={name} maxLength={16}
              autoComplete="nickname" placeholder="e.g. Pranav"
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          {mode === 'join' && (
            <div className="field">
              <label htmlFor="room-code">Table code</label>
              <input
                id="room-code" ref={codeRef} className="input code-input" value={code}
                maxLength={4} placeholder="ABCD" autoCapitalize="characters"
                autoComplete="off" spellCheck="false" inputMode="text"
                aria-describedby="room-code-help"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
              <p id="room-code-help" className="field-help">
                Four letters from whoever created the table.
              </p>
            </div>
          )}

          {offline && (
            <p className="home-offline" role="status">
              You are offline. Kachuful is played against other people and bots on
              the server, so there is nothing to deal until you are back.
            </p>
          )}

          <div className="home-actions">
            {mode !== 'join' ? (
              <>
                <button type="submit" className="btn btn-primary btn-lg" disabled={offline}>
                  Create a table
                </button>
                <button type="button" className="btn" disabled={offline}
                  onClick={() => { setMode('join'); setTimeout(() => codeRef.current?.focus(), 40) }}>
                  Join with a code
                </button>
              </>
            ) : (
              <>
                <button type="submit" className="btn btn-primary btn-lg" disabled={offline}>
                  Join table
                </button>
                <button type="button" className="btn" onClick={() => setMode(null)}>Back</button>
              </>
            )}
          </div>
        </form>

        <button type="button" className="btn btn-ghost btn-sm home-help" onClick={onHelp}>
          How do you play?
        </button>

        <p className={`home-status status-${status}`} role="status">
          {status === 'online' ? 'Connected' : status === 'offline'
            ? 'Reconnecting to the server…' : 'Connecting…'}
        </p>
      </motion.div>
    </main>
  )
}
