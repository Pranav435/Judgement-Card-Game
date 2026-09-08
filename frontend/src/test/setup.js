import '@testing-library/jest-dom/vitest'

// jsdom has no Web Audio; the sound module already guards for it, but silence
// any noise from framer-motion's matchMedia use too.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })
}
