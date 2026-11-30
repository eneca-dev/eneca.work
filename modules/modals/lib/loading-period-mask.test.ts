import { describe, expect, it } from 'vitest'
import { editLoadingPeriodMask, normalizeLoadingPeriodMask } from './loading-period-mask'

describe('period mask editing', () => {
  it('formats sixteen pasted digits and finishes at the last year', () => {
    expect(editLoadingPeriodMask('', 0, 0, 'insert', '2012202628022027')).toEqual({
      text: '20.12.2026 - 28.02.2027', selectionStart: 23, selectionEnd: 23,
    })
  })

  it('deletes a selected month without moving digits from the year or end date', () => {
    expect(editLoadingPeriodMask('20.12.2026 - 28.02.2027', 3, 5, 'delete')).toMatchObject({
      text: '20.__.2026 - 28.02.2027', selectionStart: 3,
    })
  })

  it('clears a full selection and never truncates overflowing input', () => {
    expect(editLoadingPeriodMask('20.12.2026 - 28.02.2027', 0, 23, 'backspace')?.text).toBe('')
    expect(editLoadingPeriodMask('', 0, 0, 'insert', '20122026280220270')).toBeNull()
  })

  it('normalizes pasted separators while keeping incomplete date slots', () => {
    expect(normalizeLoadingPeriodMask(' 20.12.2026 — __.__.____ ')).toBe('20.12.2026 - __.__.____')
    expect(normalizeLoadingPeriodMask('20.12.2026 - 28.02.2027 trailing')).toBeNull()
  })
})
