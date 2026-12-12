import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { Modal } from '@/components/ui/Modal'

describe('Modal accessibility', () => {
  it('locks scroll, handles Escape, and closes via accessible button', () => {
    const onClose = vi.fn()
    const { rerender } = render(
      <Modal open={true} onClose={onClose} title="Confirm Action" subtitle="Review details">
        <button type="button">Inner Action</button>
      </Modal>,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /Close modal/i }))
    expect(onClose).toHaveBeenCalledTimes(2)

    rerender(
      <Modal open={false} onClose={onClose} title="Confirm Action">
        <button type="button">Inner Action</button>
      </Modal>,
    )
    expect(document.body.style.overflow).toBe('')
  })
})
