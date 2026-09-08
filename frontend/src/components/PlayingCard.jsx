import { memo } from 'react'
import { RANK_NAME, SUIT_COLOR, SUIT_SYMBOL, cardName, rankLabel } from '../lib/cards'

/**
 * Pip positions on the traditional 3 x 7 grid, per rank.
 * Pips below the middle row are drawn upside down, as on a real card.
 */
const PIPS = {
  2: [[2, 1], [2, 7]],
  3: [[2, 1], [2, 4], [2, 7]],
  4: [[1, 1], [3, 1], [1, 7], [3, 7]],
  5: [[1, 1], [3, 1], [2, 4], [1, 7], [3, 7]],
  6: [[1, 1], [3, 1], [1, 4], [3, 4], [1, 7], [3, 7]],
  7: [[1, 1], [3, 1], [2, 2], [1, 4], [3, 4], [1, 7], [3, 7]],
  8: [[1, 1], [3, 1], [2, 2], [1, 4], [3, 4], [2, 6], [1, 7], [3, 7]],
  9: [[1, 1], [3, 1], [1, 3], [3, 3], [2, 4], [1, 5], [3, 5], [1, 7], [3, 7]],
  T: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3], [1, 5], [3, 5], [2, 6], [1, 7], [3, 7]],
}

const COURT = { J: '♞', Q: '♛', K: '♚', A: null }

function Face({ rank, suit }) {
  const symbol = SUIT_SYMBOL[suit]
  const pips = PIPS[rank]
  return (
    <>
      <span className="pc-corner pc-corner-tl">
        <span className="pc-rank">{rankLabel(rank)}</span>
        <span className="pc-suit">{symbol}</span>
      </span>
      <span className="pc-corner pc-corner-br">
        <span className="pc-rank">{rankLabel(rank)}</span>
        <span className="pc-suit">{symbol}</span>
      </span>
      {pips ? (
        <span className="pc-pips">
          {pips.map(([col, row], i) => (
            <span
              key={i}
              className={`pc-pip${row > 4 ? ' pc-pip-flip' : ''}`}
              style={{ gridColumn: col, gridRow: row }}
            >
              {symbol}
            </span>
          ))}
        </span>
      ) : (
        <span className="pc-centre">
          <span className="pc-centre-mark">{COURT[rank] || symbol}</span>
          {rank !== 'A' && <span className="pc-centre-suit">{symbol}</span>}
        </span>
      )}
    </>
  )
}

/**
 * A single playing card.  Presentational only: it never handles input, so the
 * caller can wrap it in whatever interactive element the context needs.
 */
const PlayingCard = memo(function PlayingCard({
  code, faceDown = false, dimmed = false, highlight = false, className = '', style,
}) {
  const rank = code?.[0]
  const suit = code?.[1]
  const classes = [
    'pc',
    faceDown ? 'pc-back' : `pc-${SUIT_COLOR[suit] || 'black'}`,
    dimmed ? 'is-dimmed' : '',
    highlight ? 'is-highlight' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <span className={classes} style={style} aria-hidden="true" data-card={code || ''}>
      {faceDown ? <span className="pc-back-art" /> : <Face rank={rank} suit={suit} />}
    </span>
  )
})

export default PlayingCard
export { cardName, RANK_NAME }
