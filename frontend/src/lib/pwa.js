/**
 * Service worker lifecycle.
 *
 * The worker is registered with `skipWaiting` off, so a new build sits and
 * waits rather than swapping itself in under a game in progress.  We check for
 * one every time the app comes to the foreground - for an installed PWA that is
 * the moment somebody opens it - and the app decides when to let it through.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

const CHECK_INTERVAL = 60 * 1000

export function useAppUpdate() {
  const [updateReady, setUpdateReady] = useState(false)
  const [offlineReady, setOfflineReady] = useState(false)
  const applyRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    const cleanups = []

    // Dynamic: `virtual:pwa-register` only exists in a Vite build, and this
    // module is also imported by unit tests running outside one.
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return
        applyRef.current = registerSW({
          immediate: true,
          onNeedRefresh: () => setUpdateReady(true),
          onOfflineReady: () => setOfflineReady(true),
          onRegisteredSW: (_url, registration) => {
            if (!registration) return
            const check = () => {
              if (navigator.onLine !== false) registration.update().catch(() => {})
            }
            const onVisible = () => {
              if (document.visibilityState === 'visible') check()
            }
            document.addEventListener('visibilitychange', onVisible)
            window.addEventListener('online', check)
            const timer = setInterval(check, CHECK_INTERVAL)
            cleanups.push(() => {
              document.removeEventListener('visibilitychange', onVisible)
              window.removeEventListener('online', check)
              clearInterval(timer)
            })
          },
        })
      })
      .catch(() => { /* no service worker here - nothing to update */ })

    return () => {
      cancelled = true
      cleanups.forEach((fn) => fn())
    }
  }, [])

  /** Let the waiting worker take over and reload onto the new build. */
  const applyUpdate = useCallback(() => {
    if (applyRef.current) applyRef.current(true)
    else window.location.reload()
  }, [])

  return { updateReady, offlineReady, applyUpdate }
}
