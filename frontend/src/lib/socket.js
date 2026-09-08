import { io } from 'socket.io-client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getPlayerId } from './playerId'

const URL = import.meta.env.VITE_SERVER_URL || undefined   // same origin by default

export function useGameSocket() {
  const socketRef = useRef(null)
  const [state, setState] = useState(null)
  const [status, setStatus] = useState('connecting')
  const [error, setError] = useState(null)
  const [reaction, setReaction] = useState(null)
  const playerId = useMemo(getPlayerId, [])
  const joinedRef = useRef(null)
  const lastName = useRef('')

  useEffect(() => {
    const socket = io(URL, { transports: ['websocket', 'polling'], reconnection: true })
    socketRef.current = socket

    socket.on('connect', () => {
      setStatus('online')
      // Re-take our seat automatically after a dropped connection.
      const code = joinedRef.current
      if (code) socket.emit('join_room', { code, playerId, name: lastName.current })
    })
    socket.on('disconnect', () => setStatus('offline'))
    socket.on('connect_error', () => setStatus('offline'))
    socket.on('state', (s) => { setState(s); if (s?.code) joinedRef.current = s.code })
    socket.on('joined', ({ code }) => { joinedRef.current = code })
    socket.on('game_error', ({ message }) => setError({ message, at: Date.now() }))
    socket.on('reaction', (r) => setReaction({ ...r, at: Date.now() }))

    return () => socket.close()
  }, [playerId])

  const emit = useCallback((event, payload) => {
    socketRef.current?.emit(event, payload)
  }, [])

  const actions = useMemo(() => ({
    createRoom: (name) => { lastName.current = name; emit('create_room', { playerId, name }) },
    joinRoom: (code, name) => {
      lastName.current = name
      emit('join_room', { code: String(code || '').toUpperCase(), playerId, name })
    },
    leaveTable: () => { joinedRef.current = null; setState(null); emit('leave_table') },
    addBot: (difficulty) => emit('add_bot', { difficulty }),
    removePlayer: (id) => emit('remove_player', { playerId: id }),
    updateSettings: (patch) => emit('update_settings', patch),
    startGame: () => emit('start_game'),
    placeBid: (bid) => emit('place_bid', { bid }),
    playCard: (card) => emit('play_card', { card }),
    continueRound: () => emit('continue_round'),
    playAgain: () => emit('play_again'),
    react: (emoji) => emit('react', { emoji }),
    refresh: () => emit('request_state'),
  }), [emit, playerId])

  const clearError = useCallback(() => setError(null), [])

  return { state, status, error, clearError, actions, playerId, reaction }
}
