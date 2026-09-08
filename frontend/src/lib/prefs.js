import { useCallback, useEffect, useState } from 'react'
import { setSoundEnabled, setVolume } from './sound'

const KEY = 'kachuful:prefs'
const DEFAULTS = {
  sound: true,
  volume: 0.6,
  motion: 'auto',      // 'auto' follows the system, 'off' disables animation
  contrast: false,     // high contrast card faces and table
  bigCards: false,
  name: '',
}

function read() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } }
  catch { return { ...DEFAULTS } }
}

export function usePrefs() {
  const [prefs, setPrefs] = useState(read)

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
    setSoundEnabled(prefs.sound)
    setVolume(prefs.volume)
    const root = document.documentElement
    root.dataset.contrast = prefs.contrast ? 'high' : 'normal'
    root.dataset.motion = prefs.motion
    root.dataset.cardSize = prefs.bigCards ? 'big' : 'normal'
  }, [prefs])

  const set = useCallback((patch) => setPrefs((p) => ({ ...p, ...patch })), [])
  return [prefs, set]
}

/** True when animation should be suppressed (system setting or user toggle). */
export function useReducedMotionPref(motion) {
  const [system, setSystem] = useState(
    () => typeof matchMedia === 'function'
      && matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setSystem(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  return motion === 'off' || (motion === 'auto' && system)
}
