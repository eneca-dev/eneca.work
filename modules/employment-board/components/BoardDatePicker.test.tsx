import { createElement } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BoardDatePicker } from './BoardDatePicker'

describe('BoardDatePicker', () => {
  it('navigates across the year boundary without selecting a date, then selects a day in the new month', async () => {
    const user = userEvent.setup()
    const onSelectDate = vi.fn()
    render(createElement(BoardDatePicker, {
      selectedDate: '2026-12-07',
      currentMinskDate: '2026-11-30',
      followsToday: false,
      onSelectDate,
      onSelectToday: vi.fn(),
    }))

    await user.click(screen.getByRole('button', { name: /Выбрать дату занятости/ }))
    const navigation = screen.getByRole('navigation')
    const [previous, next] = navigation.querySelectorAll('button')
    expect(screen.getByRole('grid')).toHaveAttribute('aria-label', 'декабрь 2026')

    await user.click(next)
    expect(screen.getByRole('grid')).toHaveAttribute('aria-label', 'январь 2027')
    await user.click(previous)
    expect(screen.getByRole('grid')).toHaveAttribute('aria-label', 'декабрь 2026')
    expect(onSelectDate).not.toHaveBeenCalled()

    await user.click(next)
    await user.click(screen.getByRole('button', { name: /^пятница, 8 января 2027 г\.$/i }))
    expect(onSelectDate).toHaveBeenCalledExactlyOnceWith('2027-01-08')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the selected date and returns to today', () => {
    const onSelectToday = vi.fn()
    render(createElement(BoardDatePicker, {
      selectedDate: '2026-10-08',
      currentMinskDate: '2026-10-07',
      followsToday: false,
      onSelectDate: vi.fn(),
      onSelectToday,
    }))

    fireEvent.click(screen.getByRole('button', { name: /Выбрать дату занятости/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }))

    expect(onSelectToday).toHaveBeenCalledOnce()
  })

  it('returns a single selected calendar date', () => {
    const onSelectDate = vi.fn()
    render(createElement(BoardDatePicker, {
      selectedDate: '2026-10-08',
      currentMinskDate: '2026-10-07',
      followsToday: false,
      onSelectDate,
      onSelectToday: vi.fn(),
    }))

    fireEvent.click(screen.getByRole('button', { name: /Выбрать дату занятости/ }))
    fireEvent.click(screen.getByRole('button', { name: /^пятница, 9 октября 2026 г\.$/i }))

    expect(onSelectDate).toHaveBeenCalledWith('2026-10-09')
  })
})
