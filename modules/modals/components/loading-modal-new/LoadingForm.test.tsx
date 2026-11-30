import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LoadingForm } from './LoadingForm'
import { useLoadingModal, type LoadingFormData } from '../../hooks/useLoadingModal'

vi.mock('./EmployeeSelector', () => ({ EmployeeSelector: () => null }))
vi.mock('./MultiEmployeeSelector', () => ({ MultiEmployeeSelector: () => null }))
vi.mock('./RateInput', () => ({ RateInput: () => null }))
vi.mock('./DecompositionStageSelector', () => ({ DecompositionStageSelector: () => null }))

const formData: LoadingFormData = {
  employeeId: 'employee-1', employeeIds: ['employee-1'],
  startDate: '2026-10-27', endDate: '2026-10-30',
  rate: 0.5, comment: 'Работа', isProspective: false, decompositionStageId: '',
}

function FormHarness({ mode = 'edit', onSave }: {
  mode?: 'create' | 'edit'
  onSave: (data: LoadingFormData) => void
}) {
  const form = useLoadingModal({
    mode,
    initialEmployeeId: formData.employeeId,
    initialLoading: {
      id: 'loading-1', employee_id: formData.employeeId, section_id: 'section-1',
      start_date: formData.startDate, end_date: formData.endDate,
      rate: formData.rate, comment: formData.comment,
    },
    initialFormValues: formData,
  })
  return <>
    <LoadingForm mode={mode} formData={form.formData} onFieldChange={form.setFormField} errors={form.errors} />
    <button type="button" onClick={() => { if (form.validateForm()) onSave(form.formData) }}>Сохранить</button>
    <button type="button" onClick={form.resetForm}>Сбросить</button>
    <button type="button" onClick={() => {
      form.setFormField('startDate', '')
      form.setFormField('endDate', '')
    }}>Очистить период</button>
  </>
}

describe('LoadingForm: manual period', () => {
  it('selects a date part when clicked so new digits replace that part', async () => {
    const user = userEvent.setup()
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    input.setSelectionRange(1, 1)
    fireEvent.click(input)
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2])
    input.focus()
    await user.keyboard('20')
    expect(input).toHaveValue('20.10.2026 - 30.10.2026')
  })

  it('advances from day to month to year and then the end date using digits only', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    await user.clear(input)
    await user.keyboard('20')
    expect(input).toHaveValue('20.__.____ - __.__.____')
    expect([input.selectionStart, input.selectionEnd]).toEqual([3, 5])
    await user.keyboard('12')
    expect([input.selectionStart, input.selectionEnd]).toEqual([6, 10])
    await user.keyboard('2026')
    expect([input.selectionStart, input.selectionEnd]).toEqual([13, 15])
    await user.keyboard('28022027')
    expect(input).toHaveValue('20.12.2026 - 28.02.2027')
    expect(onSave).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...formData, startDate: '2026-12-20', endDate: '2027-02-28' })
  })

  it('replaces a selected date part and backspaces across a separator without shifting other parts', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    await user.click(input)
    input.setSelectionRange(0, 2)
    await user.keyboard('20')
    expect(input).toHaveValue('20.10.2026 - 30.10.2026')
    input.setSelectionRange(3, 3)
    await user.keyboard('{Backspace}')
    expect(input).toHaveValue('2_.10.2026 - 30.10.2026')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).not.toHaveBeenCalled()
    input.focus()
    input.setSelectionRange(1, 1)
    await user.keyboard('0')
    expect(input).toHaveValue('20.10.2026 - 30.10.2026')
  })

  it('accepts pasted periods and does not retain old dates after malformed paste', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ })
    await user.click(input)
    await user.paste('01.12.2026 — 28.02.2027')
    expect(input).toHaveValue('01.12.2026 - 28.02.2027')
    await user.paste('01.12.2026 — ')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(input).toHaveAccessibleDescription('Введите период в формате дд.мм.гггг — дд.мм.гггг')
  })

  it('pastes a year into the selected part without replacing the whole period', async () => {
    const user = userEvent.setup()
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    await user.click(input)
    input.setSelectionRange(6, 10)
    await user.paste('2025')
    expect(input).toHaveValue('27.10.2025 - 30.10.2026')
  })

  it.each(['deleteContentBackward', 'deleteContentForward'])('uses native caret for %s between repeated digits', (inputType) => {
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '11.11.2026 - 30.11.2026' } })
    input.focus()
    fireEvent.input(input, {
      target: { value: '1.11.2026 - 30.11.2026', selectionStart: 0, selectionEnd: 0 },
      inputType,
    })
    expect(input).toHaveValue('_1.11.2026 - 30.11.2026')
    expect(input.selectionStart).toBe(0)
  })

  it('handles native input events without a preceding keyboard event', () => {
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.input(input, { target: { value: '2' }, inputType: 'insertText', data: '2' })
    expect(input).toHaveValue('2_.__.____ - __.__.____')
    fireEvent.input(input, { target: { value: '20_.__.____ - __.__.____', selectionStart: 2, selectionEnd: 2 }, inputType: 'insertText', data: '0' })
    expect(input).toHaveValue('20.__.____ - __.__.____')
  })

  it('backspaces over an automatic separator in a native input event', () => {
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '11.11.2026 - 30.11.2026' } })
    input.focus()
    fireEvent.input(input, {
      target: { value: '1111.2026 - 30.11.2026', selectionStart: 2, selectionEnd: 2 },
      inputType: 'deleteContentBackward',
    })
    expect(input).toHaveValue('1_.11.2026 - 30.11.2026')
    expect(input.selectionStart).toBe(1)
  })

  it('can edit just the end of the period without losing the beginning or the caret', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ }) as HTMLInputElement
    await user.click(input)
    input.setSelectionRange(13, input.value.length)
    await user.keyboard('{Backspace}28.02.2027')
    expect(input).toHaveValue('27.10.2026 - 28.02.2027')
    await user.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...formData, endDate: '2027-02-28' })
  })

  it('forgets incomplete text after an external reset even if the range is cleared again', () => {
    render(<FormHarness onSave={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ })
    fireEvent.change(input, { target: { value: '01.12.2026 — ' } })
    expect(input).toHaveValue('01.12.2026 — ')
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }))
    expect(input).not.toHaveValue('01.12.2026 — ')
    fireEvent.click(screen.getByRole('button', { name: 'Очистить период' }))
    expect(input).toHaveValue('')
  })

  it.each(['create', 'edit'] as const)('types a complete period in %s and only applies it on Save', async (mode) => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<FormHarness mode={mode} onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ })
    await user.clear(input)
    await user.type(input, '01.12.2026 — 28.02.2027')
    expect(input).toHaveValue('01.12.2026 - 28.02.2027')
    expect(screen.queryByText('Пн')).not.toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...formData, startDate: '2026-12-01', endDate: '2027-02-28',
    })
  })

  it('opens at the manually entered month and reflects calendar changes in the same field', () => {
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ })
    fireEvent.change(input, { target: { value: '01.03.2027 - 31.03.2027' } })
    fireEvent.click(screen.getByRole('button', { name: 'Открыть календарь периода загрузки' }))
    expect(screen.getByText(/^март 2027/)).toBeInTheDocument()
    fireEvent.click(screen.getAllByText('2', { exact: true })[0])
    fireEvent.click(screen.getAllByText('4', { exact: true })[0])
    expect(input).toHaveValue('02.03.2027 - 04.03.2027')
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalledWith({ ...formData, startDate: '2027-03-02', endDate: '2027-03-04' })
  })

  it('blocks empty, incomplete, impossible and reversed periods without saving old dates', () => {
    const onSave = vi.fn()
    render(<FormHarness onSave={onSave} />)
    const input = screen.getByRole('textbox', { name: /Период загрузки/ })
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(input).toHaveAccessibleDescription('Укажите дату начала')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    fireEvent.change(input, { target: { value: '01.12.2026 — ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(input).toHaveValue('01.12.2026 — ')
    expect(input).toHaveAccessibleDescription('Введите период в формате дд.мм.гггг — дд.мм.гггг')
    fireEvent.change(input, { target: { value: '30.02.2026 — 01.03.2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(input).toHaveAccessibleDescription('Укажите существующие даты начала и окончания')
    fireEvent.change(input, { target: { value: '02.12.2026 — 01.12.2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(input).toHaveAccessibleDescription('Дата окончания не может быть раньше даты начала')
    expect(onSave).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '01.12.2026 — 01.12.2026' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ ...formData, startDate: '2026-12-01', endDate: '2026-12-01' })
  })

  it('disables manual fields and the calendar trigger while read-only or saving', async () => {
    const user = userEvent.setup()
    const onFieldChange = vi.fn()
    render(<LoadingForm formData={formData} onFieldChange={onFieldChange} errors={{}} disabled />)
    expect(screen.getByRole('textbox', { name: /Период загрузки/ })).toBeDisabled()
    const calendar = screen.getByRole('button', { name: 'Открыть календарь периода загрузки' })
    expect(calendar).toBeDisabled()
    await user.click(calendar)
    expect(screen.queryByText('Пн')).not.toBeInTheDocument()
    expect(onFieldChange).not.toHaveBeenCalled()
  })
})

describe('LoadingForm: prospective work', () => {
  it('exposes an accessible switch and sends only the changed flag', async () => {
    const user = userEvent.setup()
    const onFieldChange = vi.fn()
    render(<LoadingForm formData={formData} onFieldChange={onFieldChange} errors={{}} />)
    const toggle = screen.getByRole('switch', { name: 'Перспективная работа' })
    expect(toggle).not.toBeChecked()
    expect(toggle).toHaveAccessibleDescription('Предварительное планирование. Работа пока не подтверждена.')
    await user.click(toggle)
    expect(onFieldChange).toHaveBeenCalledExactlyOnceWith('isProspective', true)
  })

  it('lets the editor clear an existing annotation using its label', async () => {
    const user = userEvent.setup()
    const onFieldChange = vi.fn()
    render(<LoadingForm mode="edit" formData={{ ...formData, isProspective: true }} onFieldChange={onFieldChange} errors={{}} />)
    expect(screen.getByRole('switch', { name: 'Перспективная работа' })).toBeChecked()
    await user.click(screen.getByText('Перспективная работа'))
    expect(onFieldChange).toHaveBeenCalledExactlyOnceWith('isProspective', false)
  })

  it('does not allow a read-only or saving form to change the annotation', async () => {
    const user = userEvent.setup()
    const onFieldChange = vi.fn()
    render(<LoadingForm mode="edit" disabled formData={{ ...formData, isProspective: true }} onFieldChange={onFieldChange} errors={{}} />)
    const toggle = screen.getByRole('switch', { name: 'Перспективная работа' })
    expect(toggle).toBeDisabled()
    await user.click(toggle)
    expect(onFieldChange).not.toHaveBeenCalled()
  })
})
