const TEMPLATE = '__.__.____ - __.__.____'
const PARTS = [[0, 2], [3, 5], [6, 10], [13, 15], [16, 18], [19, 23]] as const
const SLOTS = PARTS.flatMap(([start, end]) => Array.from({ length: end - start }, (_, index) => start + index))
const SHAPE = /^([\d_]{2})\.([\d_]{2})\.([\d_]{4})\s*[-–—]\s*([\d_]{2})\.([\d_]{2})\.([\d_]{4})$/

export interface PeriodMaskEdit {
  text: string
  selectionStart: number
  selectionEnd: number
}

export function getLoadingPeriodPart(position: number): readonly [number, number] {
  return PARTS.find(([, end]) => position < end) ?? PARTS[PARTS.length - 1]
}

export function normalizeLoadingPeriodMask(value: string): string | null {
  const match = SHAPE.exec(value.trim())
  return match ? `${match[1]}.${match[2]}.${match[3]} - ${match[4]}.${match[5]}.${match[6]}` : null
}

/** Fixed slots keep editing one date from shifting digits in the other date. */
export function editLoadingPeriodMask(
  value: string,
  start: number,
  end: number,
  action: 'insert' | 'backspace' | 'delete',
  digits = '',
): PeriodMaskEdit | null {
  const mask = !value || (start === 0 && end === value.length) ? TEMPLATE : normalizeLoadingPeriodMask(value)
  if (!mask || (action === 'insert' && !/^\d+$/.test(digits))) return null
  const characters = mask.split('')
  let caret = start

  if (end > start) {
    SLOTS.filter(position => position >= start && position < end).forEach(position => { characters[position] = '_' })
  } else if (action !== 'insert') {
    const position = action === 'backspace'
      ? SLOTS.findLast(position => position < start)
      : SLOTS.find(position => position >= start)
    if (position !== undefined) {
      characters[position] = '_'
      caret = position
    }
  }

  let nextSlot = SLOTS.findIndex(position => position >= start)
  if (action === 'insert') {
    if (nextSlot < 0 || digits.length > SLOTS.length - nextSlot) return null
    for (const digit of digits) characters[SLOTS[nextSlot++]] = digit
    caret = SLOTS[nextSlot] ?? TEMPLATE.length
  }

  if (SLOTS.every(position => characters[position] === '_')) {
    return { text: '', selectionStart: 0, selectionEnd: 0 }
  }
  const nextPart = action === 'insert' ? PARTS.find(([partStart]) => partStart === caret) : undefined
  return { text: characters.join(''), selectionStart: caret, selectionEnd: nextPart?.[1] ?? caret }
}
