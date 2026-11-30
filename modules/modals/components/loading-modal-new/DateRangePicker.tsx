"use client"

import React, { useEffect, useId, useMemo, useRef, useState } from "react"
import { createPortal } from 'react-dom'
import { cn } from "@/lib/utils"
import { CalendarDays, Info } from "lucide-react"
import { parseISO } from 'date-fns'
import { parseLoadingPeriodInput } from '../../lib/loading-dates'
import { LoadingPeriodInput } from './LoadingPeriodInput'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip"

export type DateRange = { from: Date | null; to: Date | null }

function formatRangeValue(value: DateRange | null): string {
  if (value?.from && value.to) {
    return `${value.from.toLocaleDateString('ru-RU')} - ${value.to.toLocaleDateString('ru-RU')}`
  }
  if (value?.from) return `${value.from.toLocaleDateString('ru-RU')} - …`
  if (value?.to) return `… - ${value.to.toLocaleDateString('ru-RU')}`
  return ''
}

interface DateRangePickerProps {
  value: DateRange | null
  onChange: (range: DateRange) => void
  placeholder?: string
  calendarWidth?: string
  inputWidth?: string
  inputClassName?: string
  renderToBody?: boolean
  hideSingleDateActions?: boolean
  disabled?: boolean
  inputId?: string
  error?: string
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  placeholder = "Выберите период",
  calendarWidth = "500px",
  inputWidth = "100%",
  inputClassName,
  renderToBody = true,
  hideSingleDateActions = false,
  disabled = false,
  inputId,
  error,
}) => {
  const generatedId = useId()
  const fieldId = inputId ?? generatedId
  const [inputDraft, setInputDraft] = useState<{ text: string; rangeKey: string } | null>(null)
  const [showInputError, setShowInputError] = useState(false)
  const inputValue = formatRangeValue(value)
  // Keep partially typed text only for the range it produced; external resets win.
  const activeDraft = inputDraft?.rangeKey === inputValue ? inputDraft : null
  const inputError = activeDraft ? parseLoadingPeriodInput(activeDraft.text).error : undefined
  const visibleError = inputError && (showInputError || error) ? inputError : error

  useEffect(() => {
    if (inputDraft && inputDraft.rangeKey !== inputValue) {
      setInputDraft(null)
      setShowInputError(false)
    }
  }, [inputDraft, inputValue])
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [draggedBoundary, setDraggedBoundary] = useState<'from' | 'to' | null>(null)
  const [dragOverDate, setDragOverDate] = useState<Date | null>(null)
  const autoScrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const [recalcKey, setRecalcKey] = useState(0)

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      const inWrapper = wrapperRef.current?.contains(target)
      const inPopup = popupRef.current?.contains(target)
      if (!inWrapper && !inPopup) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  useEffect(() => {
    if (!open || !renderToBody) return
    const handler = () => setRecalcKey((k) => k + 1)
    window.addEventListener('scroll', handler, true)
    window.addEventListener('resize', handler)
    return () => {
      window.removeEventListener('scroll', handler, true)
      window.removeEventListener('resize', handler)
    }
  }, [open, renderToBody])

  useEffect(() => {
    if (!open) {
      setSelectedDate(null)
      setDraggedBoundary(null)
      setDragOverDate(null)
      // Очищаем автопрокрутку при закрытии календаря
      if (autoScrollIntervalRef.current) {
        clearInterval(autoScrollIntervalRef.current)
        autoScrollIntervalRef.current = null
      }
    }
  }, [open])

  // Очистка интервала при размонтировании
  useEffect(() => {
    return () => {
      if (autoScrollIntervalRef.current) {
        clearInterval(autoScrollIntervalRef.current)
      }
    }
  }, [])

  const handleInputClick = () => {
    if (disabled) return
    if (!open) {
      const anchor = value?.from ?? value?.to
      if (anchor && !isNaN(anchor.getTime())) {
        setCurrentMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
      }
    }
    if (!open && wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      const calendarHeight = 280
      setOpenUpward(spaceBelow < calendarHeight && spaceAbove > calendarHeight)
    }
    setOpen(!open)
  }

  const [currentMonth, setCurrentMonth] = useState(() => {
    const today = new Date()
    return new Date(today.getFullYear(), today.getMonth(), 1)
  })

  const handlePrev = (e: React.MouseEvent<HTMLButtonElement>) => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
    e.currentTarget.blur()
  }

  const handleNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
    e.currentTarget.blur()
  }

  const normalizedRange = useMemo(() => {
    const from = value?.from ? new Date(value.from.getFullYear(), value.from.getMonth(), value.from.getDate()) : null
    const to = value?.to ? new Date(value.to.getFullYear(), value.to.getMonth(), value.to.getDate()) : null
    return { from, to }
  }, [value])

  const applyCalendarRange = (range: DateRange) => {
    setInputDraft(null)
    setShowInputError(false)
    onChange(range)
  }

  const handleTextChange = (text: string) => {
    const parsed = parseLoadingPeriodInput(text)
    const range = {
      from: parsed.startDate ? parseISO(parsed.startDate) : null,
      to: parsed.endDate ? parseISO(parsed.endDate) : null,
    }
    setInputDraft({ text, rangeKey: formatRangeValue(range) })
    setShowInputError(false)
    setOpen(false)
    // Incomplete input clears the form dates so Save cannot reuse a previous period.
    onChange(range)
  }

  const onSelectDate = (d: Date) => {
    const clicked = new Date(d.getFullYear(), d.getMonth(), d.getDate())

    // Первый клик — начинаем НОВЫЙ выбор (скрываем старый диапазон визуально)
    if (!selectedDate) {
      setSelectedDate(clicked)
      return
    }

    // Второй клик — автосохраняем полный диапазон и закрываем календарь
    const fromTime = Math.min(selectedDate.getTime(), clicked.getTime())
    const toTime = Math.max(selectedDate.getTime(), clicked.getTime())
    applyCalendarRange({ from: new Date(fromTime), to: new Date(toTime) })
    setSelectedDate(null)
    setOpen(false)
  }

  const saveAsStartDate = () => {
    if (!selectedDate) return
    applyCalendarRange({ from: selectedDate, to: null })
    setSelectedDate(null)
    setOpen(false)
  }

  const saveAsEndDate = () => {
    if (!selectedDate) return
    applyCalendarRange({ from: null, to: selectedDate })
    setSelectedDate(null)
    setOpen(false)
  }

  // Drag and Drop handlers
  const handleDragStart = (e: React.DragEvent, boundary: 'from' | 'to') => {
    setDraggedBoundary(boundary)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', boundary)
  }

  const handleDragEnd = () => {
    setDraggedBoundary(null)
    setDragOverDate(null)
    // Останавливаем автопрокрутку при завершении drag
    if (autoScrollIntervalRef.current) {
      clearInterval(autoScrollIntervalRef.current)
      autoScrollIntervalRef.current = null
    }
  }

  const handleDragOver = (e: React.DragEvent, date: Date) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverDate(date)
  }

  const handleDragLeave = () => {
    setDragOverDate(null)
  }

  const handleDrop = (e: React.DragEvent, targetDate: Date) => {
    e.preventDefault()

    if (!draggedBoundary || !normalizedRange) return

    const newDate = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate())

    if (draggedBoundary === 'from') {
      // Перетаскиваем начальную дату
      const newTo = normalizedRange.to
      // Проверяем, что новая начальная дата не позже конечной
      if (newTo && newDate.getTime() > newTo.getTime()) {
        // Можно поменять местами или просто отменить
        applyCalendarRange({ from: newTo, to: newDate })
      } else {
        applyCalendarRange({ from: newDate, to: newTo })
      }
    } else {
      // Перетаскиваем конечную дату
      const newFrom = normalizedRange.from
      // Проверяем, что новая конечная дата не раньше начальной
      if (newFrom && newDate.getTime() < newFrom.getTime()) {
        // Можно поменять местами или просто отменить
        applyCalendarRange({ from: newDate, to: newFrom })
      } else {
        applyCalendarRange({ from: newFrom, to: newDate })
      }
    }

    setDraggedBoundary(null)
    setDragOverDate(null)
    // Останавливаем автопрокрутку и закрываем календарь после применения диапазона
    if (autoScrollIntervalRef.current) {
      clearInterval(autoScrollIntervalRef.current)
      autoScrollIntervalRef.current = null
    }
    setOpen(false)
  }

  // Функции для автопрокрутки календаря при drag
  const startAutoScroll = (direction: 'prev' | 'next') => {
    // Запускаем автопрокрутку только если идет drag операция
    if (!draggedBoundary) {
      return
    }

    // Останавливаем предыдущий интервал если есть
    if (autoScrollIntervalRef.current) {
      clearInterval(autoScrollIntervalRef.current)
    }

    // Запускаем новый интервал (1 секунда = 1000ms)
    autoScrollIntervalRef.current = setInterval(() => {
      if (direction === 'prev') {
        setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
      } else {
        setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
      }
    }, 1000)
  }

  const stopAutoScroll = () => {
    if (autoScrollIntervalRef.current) {
      clearInterval(autoScrollIntervalRef.current)
      autoScrollIntervalRef.current = null
    }
  }

  const renderMonth = (date: Date, showNavigation: 'left' | 'right' | 'none' = 'none', hintIcon?: React.ReactNode) => {
    const year = date.getFullYear()
    const month = date.getMonth()
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const weeks: (Date | null)[][] = []
    let day = 1

    for (let w = 0; w < 6; w++) {
      const week: (Date | null)[] = []
      for (let d = 0; d < 7; d++) {
        if ((w === 0 && d < firstDayIndex) || day > daysInMonth) {
          week.push(null)
        } else {
          week.push(new Date(year, month, day++))
        }
      }
      weeks.push(week)
    }

    // Если выбран одиночный день, скрываем предыдущий диапазон визуально,
    // чтобы начать новый выбор с чистого состояния
    const from = selectedDate ? null : normalizedRange.from
    const to = selectedDate ? null : normalizedRange.to

    return (
      <div className="flex-1" key={`${year}-${month}`}>
        <div className={cn("grid items-center mb-1", hintIcon ? "grid-cols-[28px_1fr_auto]" : "grid-cols-[28px_1fr_28px]")}>
          {showNavigation === 'left' ? (
            <button
              className="cursor-pointer border-none bg-transparent text-sm text-foreground rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-600 transition-colors"
              onClick={handlePrev}
              onDragEnter={(e) => {
                if (draggedBoundary) {
                  e.preventDefault()
                  startAutoScroll('prev')
                }
              }}
              onDragLeave={(e) => {
                if (draggedBoundary) {
                  e.preventDefault()
                  stopAutoScroll()
                }
              }}
              onDragOver={(e) => {
                if (draggedBoundary) {
                  e.preventDefault()
                }
              }}
            >
              ←
            </button>
          ) : (
            <span className="w-[28px] h-[24px]" />
          )}
          <div className="text-center font-bold text-foreground text-sm">
            {date.toLocaleString("ru-RU", { month: "long", year: "numeric" })}
          </div>
          {showNavigation === 'right' ? (
            <div className="flex items-center gap-0.5">
              <button
                className="cursor-pointer border-none bg-transparent text-sm text-foreground rounded p-1 hover:bg-gray-100 dark:hover:bg-slate-600 transition-colors"
                onClick={handleNext}
                onDragEnter={(e) => {
                  if (draggedBoundary) {
                    e.preventDefault()
                    startAutoScroll('next')
                  }
                }}
                onDragLeave={(e) => {
                  if (draggedBoundary) {
                    e.preventDefault()
                    stopAutoScroll()
                  }
                }}
                onDragOver={(e) => {
                  if (draggedBoundary) {
                    e.preventDefault()
                  }
                }}
              >
                →
              </button>
              {hintIcon}
            </div>
          ) : (
            <span className="w-[28px] h-[24px]" />
          )}
        </div>
        <div className="grid grid-cols-7 text-center">
          {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
            <div key={d} className="w-6 h-6 flex items-center justify-center rounded font-bold text-xs text-muted-foreground m-0.5">
              {d}
            </div>
          ))}
          {weeks.flat().map((cellDate, idx) => {
            if (!cellDate) {
              return (
                <div key={idx} className="w-6 h-6 flex items-center justify-center rounded cursor-default m-0.5" />
              )
            }

            const currentDate = new Date(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate())
            const isFrom = from && currentDate.getTime() === from.getTime()
            const isTo = to && currentDate.getTime() === to.getTime()
            const isBetween = from && to && currentDate.getTime() > from.getTime() && currentDate.getTime() < to.getTime()
            const isTempSelected = selectedDate && currentDate.getTime() === selectedDate.getTime()
            const isDragOver = dragOverDate && currentDate.getTime() === dragOverDate.getTime()
            const isDragging = draggedBoundary && ((isFrom && draggedBoundary === 'from') || (isTo && draggedBoundary === 'to'))

            return (
              <div
                key={idx}
                draggable={!!(isFrom || isTo)}
                className={cn(
                  "w-6 h-6 flex items-center justify-center rounded-full border border-transparent text-xs m-0.5 transition-all",
                  // Обычные состояния
                  "cursor-pointer hover:bg-accent/50",
                  // Активные даты
                  (isFrom || isTo) && "bg-primary text-primary-foreground border-primary shadow-sm",
                  // Диапазон между датами
                  isBetween && "bg-primary/10 text-primary border-primary/20",
                  // Временно выбранная дата
                  !from && !to && isTempSelected && "bg-accent/50",
                  // Drag and drop состояния
                  (isFrom || isTo) && "cursor-grab active:cursor-grabbing",
                  isDragging && "opacity-50 cursor-grabbing",
                  isDragOver && "ring-2 ring-primary ring-opacity-50 bg-primary/20",
                )}
                onClick={() => onSelectDate(cellDate)}
                onDragStart={(e) => {
                  if (isFrom) handleDragStart(e, 'from')
                  if (isTo) handleDragStart(e, 'to')
                }}
                onDragEnd={handleDragEnd}
                onDragOver={(e) => handleDragOver(e, currentDate)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, currentDate)}
              >
                {cellDate.getDate()}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="relative" ref={wrapperRef} style={{ width: inputWidth }}>
      <div className="relative">
        <LoadingPeriodInput
          id={fieldId}
          type="text"
          disabled={disabled}
          aria-label={inputId ? undefined : 'Период загрузки'}
          aria-required="true"
          aria-invalid={!!visibleError}
          aria-describedby={visibleError ? `${fieldId}-error` : undefined}
          autoComplete="off"
          value={activeDraft?.text ?? inputValue}
          placeholder={placeholder}
          onValueChange={handleTextChange}
          onBlur={() => setShowInputError(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && !open) {
              event.preventDefault()
              handleInputClick()
            } else if (event.key === 'Escape') {
              setOpen(false)
            }
          }}
          className={cn(
            inputClassName
              ? "w-full"
              : "w-full p-2 border border-input rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 placeholder:text-muted-foreground text-sm disabled:cursor-not-allowed disabled:opacity-50",
            inputClassName,
            'min-w-0 pr-10',
            visibleError && 'border-red-500'
          )}
        />
        <button
          type="button"
          aria-label="Открыть календарь периода загрузки"
          aria-expanded={open}
          disabled={disabled}
          onClick={handleInputClick}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CalendarDays className="h-4 w-4" />
        </button>
      </div>
      {visibleError && <p id={`${fieldId}-error`} role="alert" className="mt-1 text-xs text-red-500">{visibleError}</p>}
      {open && !disabled && (!renderToBody ? (
        <div
          ref={popupRef}
          className="absolute left-0 z-50 shadow-lg rounded-lg bg-background border border-input"
          style={openUpward ? { bottom: '100%', marginBottom: '4px' } : { top: '100%', marginTop: '4px' }}
        >
          <div className="font-sans bg-background rounded-lg p-2" style={{ width: calendarWidth }}>
            <div className="flex gap-4">
              {renderMonth(currentMonth, 'left')}
              {renderMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1), 'right', (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button className="p-0.5 rounded text-muted-foreground hover:text-foreground transition-colors" type="button">
                        <Info className="w-3.5 h-3.5" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="max-w-[240px] text-xs leading-relaxed z-[3000]">
                      <p className="font-semibold mb-1">Как изменить только одну дату периода:</p>
                      <p className="mb-1">Перетащите начало или конец на нужную дату</p>
                      <p>Для смены месяца — перетащите на стрелку (← →)</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ))}
            </div>
            {selectedDate && !hideSingleDateActions && (
              <div className="flex gap-2 mt-3 pt-2 border-t border-input">
                <button
                  onClick={saveAsStartDate}
                  className="flex-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded hover:bg-muted/80 transition-colors"
                >
                  Сохранить как дату начала
                </button>
                <button
                  onClick={saveAsEndDate}
                  className="flex-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded hover:bg-muted/80 transition-colors"
                >
                  Сохранить как дату окончания
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        (() => {
          if (typeof document === 'undefined' || !wrapperRef.current) return null
          const rect = wrapperRef.current.getBoundingClientRect()
          const calWidth = typeof calendarWidth === 'string' ? parseInt(calendarWidth) || 500 : 500
          const calendarHeight = 280
          let top = openUpward ? rect.top - calendarHeight - 4 : rect.bottom + 4
          // Центрируем относительно инпута
          let left = rect.left + rect.width / 2 - calWidth / 2
          // clamp horizontally
          const minX = 8
          const maxX = Math.max(minX, window.innerWidth - calWidth - 8)
          left = Math.min(maxX, Math.max(minX, left))

          const node = (
            <div
              key={recalcKey}
              ref={popupRef}
              className="fixed z-[2000] shadow-lg rounded-lg bg-background border border-input"
              style={{ left, top, width: calendarWidth as any, pointerEvents: 'auto' }}
            >
              <div className="font-sans bg-background rounded-lg p-2" style={{ width: calendarWidth }}>
                <div className="flex gap-4">
                  {renderMonth(currentMonth, 'left')}
                  {renderMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1), 'right', (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button className="p-0.5 rounded text-muted-foreground hover:text-foreground transition-colors" type="button">
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[240px] text-xs leading-relaxed z-[3000]">
                          <p className="font-semibold mb-1">Как изменить только одну дату периода:</p>
                          <p className="mb-1">Перетащите начало или конец на нужную дату</p>
                          <p>Для смены месяца — перетащите на стрелку (← →)</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  ))}
                </div>
                {selectedDate && !hideSingleDateActions && (
                  <div className="flex gap-2 mt-3 pt-2 border-t border-input">
                    <button
                      onClick={saveAsStartDate}
                      className="flex-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded hover:bg-muted/80 transition-colors"
                    >
                      Сохранить как дату начала
                    </button>
                    <button
                      onClick={saveAsEndDate}
                      className="flex-1 px-3 py-1.5 text-xs bg-muted text-foreground rounded hover:bg-muted/80 transition-colors"
                    >
                      Сохранить как дату окончания
                    </button>
                  </div>
                )}
              </div>
            </div>
          )
          return createPortal(node, document.body)
        })()
      ))}
    </div>
  )
}

// Временный алиас для обратной совместимости старых импортов
export const CleanDateRangePicker = DateRangePicker


