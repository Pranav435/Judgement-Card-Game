import { useEffect, useState } from 'react'

/**
 * Two different questions, and the difference matters to a player:
 *
 *   `network`  does this device have a connection at all?
 *   `server`   can we reach the game, whatever the device thinks?
 *
 * `navigator.onLine` answers the first and is only trustworthy when it says
 * *no*; a laptop on a wifi network with no route out still reports true.  The
 * socket's own connection state answers the second honestly.
 */
export function useNetwork() {
  const [network, setNetwork] = useState(
    () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))

  useEffect(() => {
    const up = () => setNetwork(true)
    const down = () => setNetwork(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  return network
}

/**
 * What to tell the player, if anything.  `socketStatus` comes from the game
 * connection: 'online' | 'offline' | 'connecting'.
 */
export function connectionMessage(network, socketStatus) {
  if (!network) {
    return {
      tone: 'offline',
      title: 'You are offline',
      detail: 'Kachuful needs a connection to deal - the game is played against '
        + 'other people and bots on the server. We will pick up where you left '
        + 'off as soon as you are back.',
    }
  }
  if (socketStatus === 'offline') {
    return {
      tone: 'unreachable',
      title: 'Cannot reach the game server',
      detail: 'Your device is online but the game is not answering. Trying again…',
    }
  }
  if (socketStatus === 'connecting') {
    return { tone: 'connecting', title: 'Connecting…', detail: null }
  }
  return null
}
