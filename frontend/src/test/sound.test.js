import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SOUND_FILES, SOUND_MANIFEST, SOUND_NAMES } from '../lib/sound'
import { makeSynth } from '../lib/soundSynth'

const DIR = path.resolve(__dirname, '../../public/sounds')

describe('sound manifest', () => {
  it('ships a file on disk for every sample it references', () => {
    const onDisk = fs.readdirSync(DIR).filter((f) => f.endsWith('.mp3'))
    for (const name of SOUND_FILES) {
      expect(onDisk, `${name}.mp3 is referenced but missing`).toContain(`${name}.mp3`)
    }
  })

  it('ships no samples that nothing plays', () => {
    const referenced = new Set(SOUND_FILES.map((n) => `${n}.mp3`))
    const orphans = fs.readdirSync(DIR)
      .filter((f) => f.endsWith('.mp3') && !referenced.has(f))
    expect(orphans, 'unused audio files are dead weight').toEqual([])
  })

  it('keeps every sample small enough to preload', () => {
    let total = 0
    for (const name of SOUND_FILES) {
      const { size } = fs.statSync(path.join(DIR, `${name}.mp3`))
      expect(size, `${name}.mp3 is empty`).toBeGreaterThan(500)
      expect(size, `${name}.mp3 is over 60 KB`).toBeLessThan(60_000)
      total += size
    }
    expect(total, 'the whole sound set should stay under 400 KB').toBeLessThan(400_000)
  })

  it('credits the source of the audio', () => {
    const credits = fs.readFileSync(path.join(DIR, 'CREDITS.txt'), 'utf8')
    expect(credits).toMatch(/CC0/)
    expect(credits).toMatch(/kenney\.nl/i)
    for (const name of SOUND_FILES) expect(credits).toContain(`${name}.mp3`)
  })

  it('has a synthesised fallback for every cue', () => {
    // A stub context is enough: makeSynth only builds the recipe table here.
    const noop = () => ({ connect: () => noop(), start: () => {}, stop: () => {},
      gain: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      frequency: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
      Q: {}, type: '', buffer: null })
    const ctx = { currentTime: 0, createOscillator: noop, createGain: noop,
      createBufferSource: noop, createBiquadFilter: noop }
    const synth = makeSynth(ctx, noop(), null)
    for (const cue of SOUND_NAMES) {
      expect(typeof synth[cue], `no fallback for "${cue}"`).toBe('function')
    }
  })

  it('gives every cue a sane gain', () => {
    for (const [cue, { files, gain }] of Object.entries(SOUND_MANIFEST)) {
      expect(files.length, `${cue} has no sample`).toBeGreaterThan(0)
      expect(gain, `${cue} gain out of range`).toBeGreaterThan(0)
      expect(gain).toBeLessThanOrEqual(2.5)
    }
  })
})
