/**
 * Fallback sound synthesis.
 *
 * The game normally plays the recorded samples in `public/sounds`.  These
 * Web Audio recipes stand in when a sample has not arrived yet - the very first
 * click of a cold load, a flaky connection, an offline tab - so the table is
 * never silent when it should not be.
 */
const NOTES = { C3: 130.81, E3: 164.81, G3: 196.0, A3: 220.0, C4: 261.63,
  D4: 293.66, E4: 329.63, G4: 392.0, A4: 440.0, C5: 523.25, D5: 587.33,
  E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5 }

export function makeSynth(ctx, destination, noiseBuffer) {
  const tone = (freq, { at = 0, dur = 0.2, type = 'sine', gain = 0.2,
    attack = 0.008, glide = 0 } = {}) => {
    const t = ctx.currentTime + at
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + glide), t + dur)
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(gain, t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(env).connect(destination)
    osc.start(t)
    osc.stop(t + dur + 0.05)
  }

  const noise = ({ at = 0, dur = 0.12, gain = 0.2, freq = 2400, q = 0.8,
    sweep = 0 } = {}) => {
    const t = ctx.currentTime + at
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(freq, t)
    filter.Q.value = q
    if (sweep) filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq + sweep), t + dur)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(gain, t + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(filter).connect(env).connect(destination)
    src.start(t)
    src.stop(t + dur + 0.05)
  }

  /** A soft wooden mallet - the basis of most of the musical cues. */
  const mallet = (freq, at = 0, gain = 0.22, dur = 0.5) => {
    tone(freq, { at, dur, type: 'triangle', gain })
    tone(freq * 2.01, { at, dur: dur * 0.4, type: 'sine', gain: gain * 0.35 })
    noise({ at, dur: 0.03, gain: gain * 0.2, freq: freq * 4, q: 1.5 })
  }

  return {
    deal: () => noise({ dur: 0.09, gain: 0.16, freq: 3200, q: 0.7, sweep: -2200 }),
    play: () => {
      noise({ dur: 0.07, gain: 0.22, freq: 2600, q: 0.6, sweep: -1800 })
      tone(180, { dur: 0.06, type: 'triangle', gain: 0.12, glide: -60 })
    },
    shuffle: () => {
      for (let i = 0; i < 7; i += 1) {
        noise({ at: i * 0.045, dur: 0.05, gain: 0.1,
          freq: 2000 + Math.random() * 2200, q: 0.5 })
      }
    },
    bid: (n = 0) => mallet(NOTES.C5 * Math.pow(1.06, Math.min(n, 8)), 0, 0.2, 0.35),
    turn: () => { mallet(NOTES.A5, 0, 0.14, 0.4); mallet(NOTES.E5, 0.07, 0.1, 0.4) },
    trickWin: () => [NOTES.C5, NOTES.E5, NOTES.G5]
      .forEach((f, i) => mallet(f, i * 0.06, 0.2, 0.45)),
    trickLose: () => { mallet(NOTES.G3, 0, 0.13, 0.35); mallet(NOTES.E3, 0.05, 0.1, 0.4) },
    made: () => [NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6]
      .forEach((f, i) => mallet(f, i * 0.075, 0.22, 0.6)),
    missed: () => {
      tone(NOTES.A3, { dur: 0.4, type: 'triangle', gain: 0.16, glide: -60 })
      tone(NOTES.A3 * 0.94, { at: 0.09, dur: 0.45, type: 'triangle', gain: 0.13, glide: -50 })
    },
    roundEnd: () => [NOTES.C4, NOTES.G4, NOTES.C5]
      .forEach((f, i) => mallet(f, i * 0.05, 0.16, 0.8)),
    fanfare: () => [[NOTES.C5, 0], [NOTES.E5, 0.11], [NOTES.G5, 0.22], [NOTES.C6, 0.33]]
      .forEach(([f, at]) => mallet(f, at, 0.26, 0.9)),
    gameOver: () => [NOTES.G4, NOTES.E4, NOTES.C4]
      .forEach((f, i) => mallet(f, i * 0.14, 0.18, 0.9)),
    join: () => { mallet(NOTES.E5, 0, 0.13, 0.3); mallet(NOTES.A5, 0.08, 0.11, 0.3) },
    leave: () => { mallet(NOTES.A4, 0, 0.12, 0.3); mallet(NOTES.D4, 0.08, 0.1, 0.35) },
    error: () => {
      tone(160, { dur: 0.16, type: 'square', gain: 0.09 })
      tone(120, { at: 0.09, dur: 0.18, type: 'square', gain: 0.08 })
    },
    tick: () => noise({ dur: 0.025, gain: 0.09, freq: 5000, q: 2 }),
    trump: () => {
      noise({ dur: 0.18, gain: 0.12, freq: 900, q: 0.5, sweep: 2600 })
      mallet(NOTES.D5, 0.1, 0.2, 0.7)
    },
  }
}
