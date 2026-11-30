'use client'

import { useLayoutEffect, useRef, type ComponentProps } from 'react'
import { editLoadingPeriodMask, getLoadingPeriodPart, normalizeLoadingPeriodMask, type PeriodMaskEdit } from '../../lib/loading-period-mask'

interface LoadingPeriodInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  value: string
  onValueChange: (value: string) => void
}

export function LoadingPeriodInput({ value, onValueChange, onKeyDown, onClick, ...props }: LoadingPeriodInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingSelection = useRef<PeriodMaskEdit | null>(null)

  useLayoutEffect(() => {
    const selection = pendingSelection.current
    if (selection && document.activeElement === inputRef.current) {
      inputRef.current?.setSelectionRange(selection.selectionStart, selection.selectionEnd)
    }
    pendingSelection.current = null
  })

  const apply = (edit: PeriodMaskEdit) => {
    pendingSelection.current = edit
    onValueChange(edit.text)
  }

  return <input
    {...props}
    ref={inputRef}
    value={value}
    inputMode="numeric"
    onClick={(event) => {
      onClick?.(event)
      const input = event.currentTarget
      if (!event.defaultPrevented && normalizeLoadingPeriodMask(value) && input.selectionStart === input.selectionEnd) {
        const [start, end] = getLoadingPeriodPart(input.selectionStart ?? 0)
        input.setSelectionRange(start, end)
      }
    }}
    onKeyDown={(event) => {
      onKeyDown?.(event)
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return
      const input = event.currentTarget
      const start = input.selectionStart ?? 0
      const end = input.selectionEnd ?? start
      const action = /^\d$/.test(event.key) ? 'insert'
        : event.key === 'Backspace' ? 'backspace' : event.key === 'Delete' ? 'delete' : null
      if (action) {
        const edit = editLoadingPeriodMask(value, start, end, action, action === 'insert' ? event.key : '')
        if (edit) { event.preventDefault(); apply(edit) }
      } else if (/^[.\s–—-]$/.test(event.key) && (!value || normalizeLoadingPeriodMask(value))) {
        // Separators are already present and the next part is already selected.
        event.preventDefault()
      }
    }}
    onChange={(event) => {
      const text = event.currentTarget.value
      if (!text) { onValueChange(''); return }
      // Native/mobile input events may arrive without a keyboard event.
      let start = 0
      while (start < value.length && start < text.length && value[start] === text[start]) start++
      let oldEnd = value.length
      let newEnd = text.length
      while (oldEnd > start && newEnd > start && value[oldEnd - 1] === text[newEnd - 1]) { oldEnd--; newEnd-- }
      let inserted = text.slice(start, newEnd)
      const native = event.nativeEvent as InputEvent
      const caret = event.currentTarget.selectionStart ?? text.length
      let deletionAction: 'backspace' | 'delete' = 'delete'
      // Text diffs are ambiguous for repeated digits; native caret identifies the edited slot.
      if (native.inputType?.startsWith('delete') && text.length < value.length) {
        start = caret
        oldEnd = start + value.length - text.length
        inserted = ''
        if (!/\d/.test(value.slice(start, oldEnd))) {
          oldEnd = start
          deletionAction = native.inputType === 'deleteContentBackward' ? 'backspace' : 'delete'
        }
      } else if (native.inputType?.startsWith('insert') && native.data && /^\d+$/.test(native.data)) {
        inserted = native.data
        start = caret - inserted.length
        oldEnd = start + Math.max(0, value.length + inserted.length - text.length)
      }
      const edit = /^\d+$/.test(inserted)
        ? editLoadingPeriodMask(value, start, oldEnd, 'insert', inserted)
        : inserted === '' ? editLoadingPeriodMask(value, start, oldEnd, deletionAction) : null
      if (edit) apply(edit)
      else onValueChange(normalizeLoadingPeriodMask(text) ?? text)
    }}
    onPaste={(event) => {
      event.preventDefault()
      const text = event.clipboardData.getData('text').trim()
      const formatted = normalizeLoadingPeriodMask(text)
      const digits = /^\d+$/.test(text)
        ? text.length === 16 ? editLoadingPeriodMask('', 0, 0, 'insert', text)
          : editLoadingPeriodMask(value, event.currentTarget.selectionStart ?? 0, event.currentTarget.selectionEnd ?? 0, 'insert', text)
        : null
      if (digits) { apply(digits); return }
      // Preserve malformed pasted text as invalid instead of silently keeping old dates.
      const next = formatted ?? text
      apply({ text: next, selectionStart: next.length, selectionEnd: next.length })
    }}
  />
}
