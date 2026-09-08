import { useCallback, useEffect, useState } from 'react'
import Home from './components/Home'
import Lobby from './components/Lobby'
import Table from './components/Table'
import HelpDialog from './components/HelpDialog'
import SettingsDialog from './components/SettingsDialog'
import Modal from './components/Modal'
import { OfflineBanner, UpdateBanner } from './components/StatusBanners'
import { useGameSocket } from './lib/socket'
import { usePrefs, useReducedMotionPref } from './lib/prefs'
import { useAppUpdate } from './lib/pwa'
import { connectionMessage, useNetwork } from './lib/online'
import { useBackStack } from './lib/backStack'
import { unlockAudio } from './lib/sound'

const IN_PLAY = ['bidding', 'playing', 'trick_end', 'round_end']

function clearRoomFromUrl() {
  const url = new URL(window.location.href)
  url.searchParams.delete('room')
  window.history.replaceState(window.history.state, '', url)
}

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
  const [showScores, setShowScores] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)

  const network = useNetwork()
  const connection = connectionMessage(network, status)
  const { updateReady, applyUpdate } = useAppUpdate()

  const seated = !!state
  const midGame = seated && IN_PLAY.includes(state.phase)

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

  // A new build installs itself as soon as it will not interrupt anything.
  // Mid-hand it waits, and the banner offers to do it now.
  useEffect(() => {
    if (updateReady && !midGame) {
      const id = setTimeout(applyUpdate, 400)
      return () => clearTimeout(id)
    }
    return undefined
  }, [updateReady, midGame, applyUpdate])

  const leave = useCallback(() => {
    setConfirmLeave(false)
    setShowScores(false)
    clearRoomFromUrl()
    actions.leaveTable()
  }, [actions])

  // Back out of a table you are only sitting at; ask first if cards are out.
  const requestLeave = useCallback(() => {
    if (midGame) setConfirmLeave(true)
    else leave()
  }, [midGame, leave])

  // Outermost first: Back closes the innermost thing that is open.
  useBackStack([
    { id: 'table', active: seated, onBack: requestLeave },
    { id: 'scores', active: showScores, onBack: () => setShowScores(false) },
    { id: 'help', active: help, onBack: () => setHelp(false) },
    { id: 'settings', active: settings, onBack: () => setSettings(false) },
    { id: 'confirm-leave', active: confirmLeave, onBack: () => setConfirmLeave(false) },
  ])

  // Stamp the invite code on the address bar *after* useBackStack has pushed
  // the table's history entry, so it lands on that entry and not on the home
  // one behind it - otherwise Back would return you to a URL still carrying a
  // room code, and the home screen would open asking you to join it again.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (state?.code) url.searchParams.set('room', state.code)
    else url.searchParams.delete('room')
    window.history.replaceState(window.history.state, '', url)
  }, [state?.code])

  const isHost = state?.hostId === state?.youId

  return (
    <>
      <OfflineBanner message={connection} />

      {!state && (
        <Home
          status={status} initialCode={codeFromUrl()} onHelp={() => setHelp(true)}
          onCreate={actions.createRoom} onJoin={actions.joinRoom}
          offline={!network}
        />
      )}
      {state && state.phase === 'lobby' && (
        <Lobby state={state} actions={actions} isHost={isHost} onLeave={requestLeave} />
      )}
      {state && state.phase !== 'lobby' && (
        <Table
          state={state} actions={actions} prefs={prefs} setPrefs={setPrefs}
          status={status} reduced={reduced} error={error} reaction={reaction}
          onLeave={requestLeave} onHelp={() => setHelp(true)}
          onSettings={() => setSettings(true)}
          showScores={showScores} onToggleScores={() => setShowScores((v) => !v)}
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

      {error && state?.phase === 'lobby' && <p className="toast" role="alert">{error.message}</p>}
      {error && !state && <p className="toast" role="alert">{error.message}</p>}

      <HelpDialog open={help} onClose={() => setHelp(false)} />
      <SettingsDialog open={settings} onClose={() => setSettings(false)}
        prefs={prefs} setPrefs={setPrefs} />

      <Modal
        open={confirmLeave}
        title="Leave this table?"
        labelledBy="leave-title"
        onClose={() => setConfirmLeave(false)}
        footer={
          <>
            <button type="button" className="btn" data-autofocus
              onClick={() => setConfirmLeave(false)}>Stay</button>
            <button type="button" className="btn btn-danger" onClick={leave}>
              Leave the game
            </button>
          </>
        }
      >
        <p className="modal-sub">
          The hand is still being played. A bot will take your seat, and you can
          come back to it with the same table code.
        </p>
      </Modal>

      <UpdateBanner show={updateReady} blocked={midGame} onApply={applyUpdate} />
    </>
  )
}
