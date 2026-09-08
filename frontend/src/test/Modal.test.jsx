import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Modal from '../components/Modal'

describe('Modal', () => {
  it('is a labelled modal dialog', () => {
    render(<Modal open title="House rules" onClose={() => {}}><p>Body</p></Modal>)
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleName('House rules')
  })

  it('closes on Escape when it is dismissable', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Modal open title="Help" onClose={onClose}><p>Body</p></Modal>)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('ignores Escape when it must be answered', async () => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    render(<Modal open dismissable={false} title="Round over" onClose={onClose}>
      <button type="button">Next</button>
    </Modal>)
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /close dialog/i })).not.toBeInTheDocument()
  })

  it('keeps Tab inside the dialog', async () => {
    const user = userEvent.setup()
    render(
      <Modal open title="Two buttons" onClose={() => {}}>
        <button type="button">First</button>
        <button type="button">Last</button>
      </Modal>,
    )
    const first = screen.getByRole('button', { name: 'First' })
    const close = screen.getByRole('button', { name: /close dialog/i })
    close.focus()
    await user.tab({ shift: true })
    expect(document.activeElement).not.toBe(document.body)
    first.focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
  })
})
