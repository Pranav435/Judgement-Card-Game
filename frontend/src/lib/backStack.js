import { useEffect, useRef } from 'react'

/**
 * Wires the platform Back button - and the Android back gesture, which fires
 * the same `popstate` - to a stack of dismissible things.
 *
 * Each entry is `{ id, active, onBack }`, ordered outermost first; Back
 * dismisses the innermost active one.
 *
 * The hook holds one invariant: **the number of history entries we own equals
 * the number of active layers.** So the number of times Back can be pressed
 * always matches the number of things there are to close, and pressing Back on
 * the bare home screen leaves the app the way a native one would. Reconciling
 * to an invariant rather than tracking deltas is what keeps it honest when a
 * layer closes and opens another in the same breath - Back on the table, for
 * instance, which dismisses nothing and raises a confirmation instead.
 */
export function useBackStack(stack) {
  const stackRef = useRef(stack)
  stackRef.current = stack

  const depth = useRef(0)      // history entries this hook owns
  const selfPop = useRef(0)    // pops we asked for, to ignore when they arrive

  const activeCount = stack.filter((entry) => entry.active).length

  useEffect(() => {
    if (activeCount > depth.current) {
      while (depth.current < activeCount) {
        window.history.pushState({ kachuful: depth.current + 1 }, '')
        depth.current += 1
      }
    } else if (activeCount < depth.current) {
      const pops = depth.current - activeCount
      selfPop.current += pops
      depth.current = activeCount
      window.history.go(-pops)
    }
  }, [activeCount])

  useEffect(() => {
    const onPop = () => {
      if (selfPop.current > 0) { selfPop.current -= 1; return }
      // The browser has just removed one of our entries.
      if (depth.current > 0) depth.current -= 1
      const active = stackRef.current.filter((entry) => entry.active)
      const innermost = active[active.length - 1]
      innermost?.onBack()
      // Whatever that did to the stack, the effect above reconciles the count.
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
}
