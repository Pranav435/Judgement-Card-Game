import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BidPanel from '../components/BidPanel'
import { makeState } from './state'

const bidding = (extra = {}) => makeState({
  phase: 'bidding', cardsThisRound: 3, bidOptions: [0, 1, 3], ...extra,
})

describe('BidPanel', () => {
  it('offers every bid and disables the one the dealer may not make', () => {
    render(<BidPanel state={bidding()} onBid={() => {}} />)
    expect(screen.getByRole('button', { name: 'Bid 0 tricks' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Bid 1 trick' })).toBeEnabled()
    const banned = screen.getByRole('button', { name: /Cannot bid 2/ })
    expect(banned).toBeDisabled()
    expect(banned).toHaveAccessibleName(/may not make the bids add up to 3/)
  })

  it('sends the chosen bid', async () => {
    const onBid = vi.fn()
    const user = userEvent.setup()
    render(<BidPanel state={bidding()} onBid={onBid} />)
    await user.click(screen.getByRole('button', { name: 'Bid 3 tricks' }))
    expect(onBid).toHaveBeenCalledWith(3)
  })

  it('accepts number keys as a shortcut but ignores illegal ones', async () => {
    const onBid = vi.fn()
    const user = userEvent.setup()
    render(<BidPanel state={bidding()} onBid={onBid} />)
    await user.keyboard('2')
    expect(onBid).not.toHaveBeenCalled()
    await user.keyboard('1')
    expect(onBid).toHaveBeenCalledWith(1)
  })

  it('shows how the bids are stacking up', () => {
    render(<BidPanel state={bidding()} onBid={() => {}} />)
    expect(screen.getByText(/3 of 3 in · 3 bid for 3 tricks available/)).toBeInTheDocument()
  })
})
