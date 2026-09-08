import { SUIT_NAME, SUIT_SYMBOL } from '../lib/cards'

/**
 * Full score history as a real data table, so a screen reader can walk it
 * column by column and read the row and column headers.
 */
export default function Scoreboard({ state }) {
  const { players, roundResults, schedule, roundIndex, phase } = state
  const ranked = [...players].sort((a, b) => b.score - a.score)
  const leader = ranked[0]?.score

  return (
    <div className="scoreboard">
      <h2 className="panel-title">Scores</h2>

      <ol className="rank-list">
        {ranked.map((p, i) => (
          <li key={p.id} className={`rank-row${p.isYou ? ' is-you' : ''}`}>
            <span className="rank-pos">{i + 1}</span>
            <span className="rank-avatar" aria-hidden="true">{p.avatar}</span>
            <span className="rank-name">
              {p.name}{p.isYou && <span className="sr-only"> (you)</span>}
            </span>
            <span className="rank-exact" title={`${p.exactRounds} rounds made exactly`}>
              <span aria-hidden="true">✓{p.exactRounds}</span>
              <span className="sr-only">{p.exactRounds} rounds made exactly</span>
            </span>
            <span className={`rank-score${p.score === leader ? ' is-leader' : ''}`}>{p.score}</span>
          </li>
        ))}
      </ol>

      <div className="score-table-wrap">
        <table className="score-table">
          <caption className="sr-only">
            Round by round scores. Each cell shows tricks won out of the bid, then the
            points scored.
          </caption>
          <thead>
            <tr>
              <th scope="col">Round</th>
              <th scope="col"><abbr title="Trump suit">Tr</abbr></th>
              {players.map((p) => (
                <th scope="col" key={p.id}>
                  <span aria-hidden="true">{p.avatar}</span>
                  <span className="th-name">{p.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roundResults.map((r) => (
              <tr key={r.round}>
                <th scope="row">{r.round}<span className="cell-dim"> · {r.cards}c</span></th>
                <td className={`cell-trump suit-${r.trump || 'none'}`}>
                  <span aria-hidden="true">{r.trump ? SUIT_SYMBOL[r.trump] : '∅'}</span>
                  <span className="sr-only">{r.trump ? SUIT_NAME[r.trump] : 'No trump'}</span>
                </td>
                {players.map((p) => {
                  const row = r.rows.find((x) => x.playerId === p.id)
                  if (!row) return <td key={p.id}>—</td>
                  return (
                    <td key={p.id} className={row.made ? 'is-made' : 'is-missed'}>
                      <span className="cell-bid">{row.tricks}/{row.bid}</span>
                      <span className="cell-pts">{row.points > 0 ? `+${row.points}` : row.points}</span>
                    </td>
                  )
                })}
              </tr>
            ))}
            {phase !== 'game_over' && phase !== 'lobby' && (
              <tr className="row-current">
                <th scope="row">
                  {roundIndex + 1}<span className="cell-dim"> · {schedule[roundIndex]}c</span>
                </th>
                <td className={`cell-trump suit-${state.trump || 'none'}`}>
                  <span aria-hidden="true">{state.trump ? SUIT_SYMBOL[state.trump] : '∅'}</span>
                </td>
                {players.map((p) => (
                  <td key={p.id} className="is-live">
                    <span className="cell-bid">
                      {p.bid === null || p.bid === undefined ? '–' : `${p.tricks}/${p.bid}`}
                    </span>
                    <span className="cell-pts">now</span>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>Total</th>
              {players.map((p) => <td key={p.id} className="cell-total">{p.score}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
