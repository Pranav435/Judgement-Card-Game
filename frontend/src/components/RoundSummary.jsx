import { motion } from 'framer-motion'
import Modal from './Modal'
import { SUIT_NAME } from '../lib/cards'

export default function RoundSummary({ state, onContinue, secondsLeft }) {
  const result = state.roundResults[state.roundResults.length - 1]
  if (!result) return null
  const last = state.roundIndex + 1 >= state.totalRounds

  return (
    <Modal
      open
      dismissable={false}
      labelledBy="round-summary-title"
      title={`Round ${result.round} results`}
      footer={
        <button type="button" className="btn btn-primary" data-autofocus onClick={onContinue}>
          {last ? 'See the final scores' : 'Next round'}
          {secondsLeft > 0 && <span className="btn-count" aria-hidden="true">{secondsLeft}</span>}
        </button>
      }
    >
      <p className="modal-sub">
        {result.cards} card{result.cards === 1 ? '' : 's'} each ·{' '}
        {result.trump ? `${SUIT_NAME[result.trump]} were trumps` : 'No trumps'}
      </p>
      <ul className="summary-list">
        {[...result.rows].sort((a, b) => b.total - a.total).map((row, i) => (
          <motion.li
            key={row.playerId}
            className={`summary-row${row.made ? ' is-made' : ' is-missed'}`}
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.07 }}
          >
            <span className="summary-name">{row.name}</span>
            <span className="summary-detail">
              bid {row.bid}, won {row.tricks}
            </span>
            <span className="summary-points">
              {row.made ? `+${row.points}` : row.points === 0 ? '0' : row.points}
            </span>
            <span className="summary-total">{row.total}</span>
            <span className="sr-only">
              {row.name} bid {row.bid} and won {row.tricks}.{' '}
              {row.made ? `Made it, scoring ${row.points}.` : 'Missed the bid.'}{' '}
              Total {row.total}.
            </span>
          </motion.li>
        ))}
      </ul>
    </Modal>
  )
}
