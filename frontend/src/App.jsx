import { useEffect, useState } from 'react'
import Home from './components/Home'
import Lobby from './components/Lobby'
import Table from './components/Table'
import HelpDialog from './components/HelpDialog'
import SettingsDialog from './components/SettingsDialog'
import { useGameSocket } from './lib/socket'
import { usePrefs, useReducedMotionPref } from './lib/prefs'
import { unlockAudio } from './lib/sound'

function codeFromUrl() {
  const params = new URLSearchParams(window.location.search)
  return (params.get('room') || '').toUpperCase().slice(0, 4)
}

export default function App() {
  const { state, status, error, clearError, actions, reaction } = useGameSocket()
  const [prefs, setPrefs] = usePrefs()
  const reduced = useReducedMotionPref(prefs.motion)
  const [help, setHelp] = useState(false)
  const [settings, setSettings] = useState(false)

  // Audio can only start after a gesture; arm it on the first interaction.
  useEffect(() => {
    const arm = () => unlockAudio()
    window.addEventListener('pointerdown', arm, { once: true })
    window.addEventListener('keydown', arm, { once: true })
    return () => {
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
    }
  }, [])

  // Errors fade on their own so the toast never blocks the table.
  useEffect(() => {
    if (!error) return undefined
    const id = setTimeout(clearError, 4000)
    return () => clearTimeout(id)
  }, [error, clearError])

  // Keep the invite code in the address bar while seated.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (state?.code) url.searchParams.set('room', state.code)
    else url.searchParams.delete('room')
    window.history.replaceState({}, '', url)
  }, [state?.code])

  const leave = () => { actions.leaveTable() }
  const isHost = state?.hostId === state?.youId

  return (
    <>
      {!state && (
        <Home
          status={status} initialCode={codeFromUrl()} onHelp={() => setHelp(true)}
          onCreate={actions.createRoom} onJoin={actions.joinRoom}
        />
      )}
      {state && state.phase === 'lobby' && (
        <Lobby state={state} actions={actions} isHost={isHost} onLeave={leave} />
      )}
      {state && state.phase !== 'lobby' && (
        <Table
          state={state} actions={actions} prefs={prefs} setPrefs={setPrefs}
          status={status} reduced={reduced} error={error} reaction={reaction}
          onLeave={leave} onHelp={() => setHelp(true)} onSettings={() => setSettings(true)}
        />
      )}

      {state && state.phase === 'lobby' && (
        <div className="floating-actions">
          <button type="button" className="btn btn-icon" aria-label="How to play"
            onClick={() => setHelp(true)}>?</button>
          <button type="button" className="btn btn-icon" aria-label="Comfort and access settings"
            onClick={() => setSettings(true)}>⚙️</button>
        </div>
      )}

      {error && state?.phase === 'lobby' && (
        <p className="toast" role="alert">{error.message}</p>
      )}
      {error && !state && <p className="toast" role="alert">{error.message}</p>}

      <HelpDialog open={help} onClose={() => setHelp(false)} />
      <SettingsDialog open={settings} onClose={() => setSettings(false)}
        prefs={prefs} setPrefs={setPrefs} />
    </>
  )
}
