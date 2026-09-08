import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Hand from '../components/Hand'

const CARDS = [
  { code: 'AS', rank: 'A', suit: 'S', name: 'Ace of Spades', playable: true },
  { code: 'KH', rank: 'K', suit: 'H', name: 'King of Hearts', playable: false },
  { code: '3D', rank: '3', suit: 'D', name: 'Three of Diamonds', playable: true },
]

describe('Hand', () => {
  it('labels every card for a screen reader', () => {
    render(<Hand cards={CARDS} yourTurn ledSuit="S" onPlay={() => {}} trump="S" />)
    expect(screen.getByRole('group', { name: /your hand, 3 cards/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ace of Spades\. Playable\. Trump\./ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /King of Hearts\. Cannot play, you must follow Spades\./ }))
      .toBeInTheDocument()
  })

  it('is a single tab stop with a roving tabindex', () => {
    render(<Hand cards={CARDS} yourTurn ledSuit={null} onPlay={() => {}} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1)
    expect(buttons[0].tabIndex).toBe(0)
  })

  it('moves through the hand with the arrow keys and plays with Enter', async () => {
    const onPlay = vi.fn()
    const user = userEvent.setup()
    render(<Hand cards={CARDS} yourTurn ledSuit={null} onPlay={onPlay} />)
    await user.tab()
    expect(screen.getByRole('button', { name: /Ace of Spades/ })).toHaveFocus()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByRole('button', { name: /Three of Diamonds/ })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onPlay).toHaveBeenCalledWith('3D')
  })

  it('does not run off the ends of the hand', async () => {
    const user = userEvent.setup()
    render(<Hand cards={CARDS} yourTurn ledSuit={null} onPlay={() => {}} />)
    await user.tab()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('button', { name: /Ace of Spades/ })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('button', { name: /Three of Diamonds/ })).toHaveFocus()
  })

  it('explains a blocked card instead of silently ignoring the click', async () => {
    const onPlay = vi.fn()
    const onBlocked = vi.fn()
    const user = userEvent.setup()
    render(<Hand cards={CARDS} yourTurn ledSuit="S" onPlay={onPlay} onBlocked={onBlocked} />)
    await user.click(screen.getByRole('button', { name: /King of Hearts/ }))
    expect(onPlay).not.toHaveBeenCalled()
    expect(onBlocked).toHaveBeenCalledWith(expect.stringMatching(/follow suit/i))
  })

  it('keeps unplayable cards focusable so they stay discoverable', () => {
    render(<Hand cards={CARDS} yourTurn ledSuit="S" onPlay={() => {}} />)
    const blocked = screen.getByRole('button', { name: /King of Hearts/ })
    expect(blocked).toHaveAttribute('aria-disabled', 'true')
    expect(blocked).not.toBeDisabled()
  })

  it('refuses to play when it is not your turn', async () => {
    const onPlay = vi.fn()
    const onBlocked = vi.fn()
    const user = userEvent.setup()
    render(<Hand cards={CARDS} yourTurn={false} ledSuit={null} onPlay={onPlay}
      onBlocked={onBlocked} />)
    await user.click(screen.getByRole('button', { name: /Ace of Spades/ }))
    expect(onPlay).not.toHaveBeenCalled()
    expect(onBlocked).toHaveBeenCalledWith(expect.stringMatching(/not your turn/i))
  })
})
