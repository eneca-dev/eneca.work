import { isValid, parseISO } from 'date-fns'

/** Canonical calendar dates accepted by the loading form and its dated queries. */
export function isValidLoadingDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000-') && isValid(parseISO(value))
}

/** Parse the visible period explicitly; never let Date normalize impossible days. */
export function parseLoadingPeriodInput(text: string): {
  startDate: string
  endDate: string
  error?: string
} {
  const empty = { startDate: '', endDate: '' }
  if (!text.trim()) return empty
  const match = /^\s*(\d{2})\.(\d{2})\.(\d{4})\s*[-–—]\s*(\d{2})\.(\d{2})\.(\d{4})\s*$/.exec(text)
  if (!match) return { ...empty, error: 'Введите период в формате дд.мм.гггг — дд.мм.гггг' }

  const startDate = `${match[3]}-${match[2]}-${match[1]}`
  const endDate = `${match[6]}-${match[5]}-${match[4]}`
  if (!isValidLoadingDate(startDate) || !isValidLoadingDate(endDate)) {
    return { ...empty, error: 'Укажите существующие даты начала и окончания' }
  }
  return {
    startDate,
    endDate,
    ...(startDate > endDate ? { error: 'Дата окончания не может быть раньше даты начала' } : {}),
  }
}
