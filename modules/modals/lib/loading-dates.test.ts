import { describe, expect, it } from 'vitest'
import { parseLoadingPeriodInput } from './loading-dates'

describe('loading period text', () => {
  it.each(['-', '–', '—'])('accepts the %s separator and surrounding spaces', (separator) => {
    expect(parseLoadingPeriodInput(` 01.12.2026 ${separator} 28.02.2027 `)).toEqual({
      startDate: '2026-12-01', endDate: '2027-02-28',
    })
  })

  it('accepts a one-day leap-year period', () => {
    expect(parseLoadingPeriodInput('29.02.2028 - 29.02.2028')).toEqual({
      startDate: '2028-02-29', endDate: '2028-02-29',
    })
  })

  it.each([
    '29.02.2026 - 01.03.2026',
    '30.02.2028 - 01.03.2028',
    '01.12.2026 - ',
    '01.12.2026 - 28.02.2027 extra',
    '2026-12-01 - 2027-02-28',
  ])('clears canonical dates for malformed or impossible input: %s', (text) => {
    const parsed = parseLoadingPeriodInput(text)
    expect(parsed).toMatchObject({ startDate: '', endDate: '' })
    expect(parsed.error).toBeTruthy()
  })

  it('reports a reversed period instead of silently swapping it', () => {
    expect(parseLoadingPeriodInput('02.12.2026 - 01.12.2026')).toEqual({
      startDate: '2026-12-02', endDate: '2026-12-01',
      error: 'Дата окончания не может быть раньше даты начала',
    })
  })
})
