import { useEffect, useRef } from 'react'

const ICONS = { bid: '✋', play: '🃏', trick: '🏆', round: '🎴', score: '📊',
  join: '👋', leave: '🚪', start: '🎬', gameover: '👑', phase: '⏱', info: 'ℹ️' }

/**
 * The visible history.  It is not a live region itself - announcements go
 * through the Announcer - so a screen reader user is not told everything twice.
 */
export default function GameLog({ log }) {
  const list = useRef(null)
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log])

  return (
    <div className="game-log">
      <h2 className="panel-title">Table talk</h2>
      <ul className="log-list" ref={list} tabIndex={0} aria-label="Game history, scrollable">
        {log.map((entry) => (
          <li key={entry.id} className={`log-item log-${entry.kind}`}>
            <span className="log-icon" aria-hidden="true">{ICONS[entry.kind] || '·'}</span>
            <span>{entry.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
