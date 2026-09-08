import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Scoreboard from '../components/Scoreboard'
import { makeState } from './state'

describe('Scoreboard', () => {
  it('renders a real table with row and column headers', () => {
    render(<Scoreboard state={makeState()} />)
    const table = screen.getByRole('table', { name: /round by round scores/i })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent))
      .toEqual(expect.arrayContaining([expect.stringContaining('Ann')]))
  })

  it('ranks players by score with the leader first', () => {
    render(<Scoreboard state={makeState()} />)
    const names = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(names[0]).toContain('Ann')
    expect(names[2]).toContain('Meera')
  })

  it('shows tricks over bid and the points for each finished round', () => {
    render(<Scoreboard state={makeState()} />)
    expect(screen.getByText('2/2')).toBeInTheDocument()
    expect(screen.getAllByText('+12').length).toBeGreaterThan(0)
  })
})
