/**
 * Sound.
 *
 * Recorded samples from Kenney's CC0 packs (see public/sounds/CREDITS.txt),
 * played through the Web Audio API so several cues can overlap without the
 * clipping and restart latency of HTML <audio> elements.
 *
 * The files are fetched as soon as this module loads - no AudioContext needed
 * for that - and decoded the moment a user gesture lets us open one.  Until a
 * cue's buffer is ready, or if the network never delivers it, the synthesised
 * fallback in soundSynth.js stands in, so the table is never unexpectedly
 * silent.
 */
import { makeSynth } from './soundSynth'

const BASE = `${import.meta.env.BASE_URL || '/'}sounds/`

/**
 * Every cue, its samples, and a gain that brings the recording to a sensible
 * place in the mix.  The files are loudness-matched to about -22 dB RMS, but
 * transient card sounds read quieter than sustained jingles at the same RMS,
 * so the card cues are lifted and the musical ones pulled back.
 */
const MANIFEST = {
  deal:      { files: ['card-deal-1', 'card-deal-2', 'card-deal-3', 'card-deal-4'], gain: 1.2 },
  play:      { files: ['card-place-1', 'card-place-2', 'card-place-3', 'card-place-4'], gain: 1.7 },
  shuffle:   { files: ['card-shuffle'], gain: 2.0 },
  trump:     { files: ['trump-reveal'], gain: 1.1 },
  bid:       { files: ['bid'], gain: 0.7 },
  turn:      { files: ['your-turn'], gain: 0.7 },
  tick:      { files: ['tick'], gain: 0.35 },
  join:      { files: ['join'], gain: 0.6 },
  leave:     { files: ['leave'], gain: 0.6 },
  error:     { files: ['error'], gain: 0.7 },
  trickWin:  { files: ['trick-win'], gain: 0.75 },
  trickLose: { files: ['trick-lose'], gain: 0.7 },
  made:      { files: ['bid-made'], gain: 0.8 },
  missed:    { files: ['bid-missed'], gain: 0.75 },
  roundEnd:  { files: ['round-end'], gain: 0.7 },
  fanfare:   { files: ['fanfare'], gain: 0.85 },
  gameOver:  { files: ['game-over'], gain: 0.75 },
}

const FILES = [...new Set(Object.values(MANIFEST).flatMap((c) => c.files))]

let ctx = null
let master = null
let synth = null
let enabled = true
let volume = 0.6

const encoded = new Map()   // name -> Promise<ArrayBuffer>
const buffers = new Map()   // name -> AudioBuffer
const lastVariant = new Map()
const lastPlayed = {}

/** Start downloading immediately; decoding waits for a user gesture. */
function prefetch() {
  if (encoded.size || typeof fetch !== 'function') return
  FILES.forEach((name) => {
    encoded.set(name, fetch(`${BASE}${name}.mp3`)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.status))))
      .catch(() => null))
  })
}
prefetch()

function decodeAll() {
  encoded.forEach((promise, name) => {
    promise.then((data) => {
      if (!data || !ctx || buffers.has(name)) return undefined
      // decodeAudioData detaches the buffer, so hand it a copy.
      return ctx.decodeAudioData(data.slice(0)).then(
        (audio) => buffers.set(name, audio),
        () => {},
      )
    })
  })
}

function ensure() {
  if (typeof window === 'undefined') return null
  const AudioCtor = window.AudioContext || window.webkitAudioContext
  if (!AudioCtor) return null
  if (!ctx) {
    ctx = new AudioCtor()
    master = ctx.createGain()
    master.gain.value = volume
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -8
    limiter.ratio.value = 12
    master.connect(limiter).connect(ctx.destination)

    const len = Math.floor(ctx.sampleRate * 0.6)
    const noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1
    synth = makeSynth(ctx, master, noiseBuffer)

    prefetch()
    decodeAll()
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

/** Browsers require a gesture before audio may start. Call this from a click. */
export function unlockAudio() { ensure() }

export function setSoundEnabled(on) { enabled = !!on }

export function setVolume(v) {
  volume = Math.max(0, Math.min(1, v))
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02)
}

/** Pick a variant, never the same one twice running. */
function pickVariant(name, files) {
  if (files.length === 1) return files[0]
  const previous = lastVariant.get(name)
  const choices = files.filter((f) => f !== previous)
  const chosen = choices[Math.floor(Math.random() * choices.length)]
  lastVariant.set(name, chosen)
  return chosen
}

/**
 * Play a cue.  `arg` varies by cue: `bid` uses it to raise the pitch a little
 * with the size of the bid, so a bold call sounds bolder.
 */
export function play(name, arg) {
  if (!enabled) return
  const cue = MANIFEST[name]
  if (!cue) return

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (now - (lastPlayed[name] || 0) < 45) return   // never stack identical hits
  lastPlayed[name] = now

  const c = ensure()
  if (!c) return

  try {
    const buffer = buffers.get(pickVariant(name, cue.files))
    if (!buffer) {
      synth?.[name]?.(arg)          // sample not ready - synthesise instead
      return
    }
    const source = c.createBufferSource()
    source.buffer = buffer
    if (name === 'bid') source.playbackRate.value = 1 + Math.min(arg || 0, 8) * 0.035
    const gain = c.createGain()
    gain.gain.value = cue.gain
    source.connect(gain).connect(master)
    source.start()
  } catch { /* audio is a nicety, never a failure */ }
}

export const SOUND_NAMES = Object.keys(MANIFEST)
export const SOUND_FILES = FILES
export { MANIFEST as SOUND_MANIFEST }
