'use client'

/**
 * Loading Modal New - Форма загрузки (правая панель)
 *
 * Правая панель модального окна с формой для создания/редактирования загрузки
 * Включает:
 * - Информация о выбранном разделе
 * - Опциональный селектор этапа декомпозиции (DecompositionStageSelector)
 * - Селектор сотрудника (EmployeeSelector)
 * - Ввод ставки (RateInput)
 * - Выбор диапазона дат (DateRangePicker)
 * - Комментарий (Textarea)
 */

import { AlertCircle, ChevronRight, Folder, Box, CircleDashed } from 'lucide-react'
import { useId } from 'react'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { differenceInBusinessDays, parseISO } from 'date-fns'
import { EmployeeSelector } from './EmployeeSelector'
import { MultiEmployeeSelector } from './MultiEmployeeSelector'
import { RateInput } from './RateInput'
import { DateRangePicker } from './DateRangePicker'
import { DecompositionStageSelector } from './DecompositionStageSelector'
import type { LoadingFormData, BreadcrumbItem } from '../../hooks/useLoadingModal'

// Маппинг типа элемента → иконка (hoisted: чистая функция, не нужно пересоздавать на каждом рендере)
const BREADCRUMB_ICON_MAP = {
  project: Folder,
  object: Box,
  section: CircleDashed,
} as const

function getBreadcrumbIcon(type: 'project' | 'object' | 'section') {
  return BREADCRUMB_ICON_MAP[type] ?? Folder
}

function formatLocalDate(date: Date | null): string {
  if (!date) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface LoadingFormProps {
  /** Данные формы */
  formData: LoadingFormData
  /** Callback при изменении поля */
  onFieldChange: <K extends keyof LoadingFormData>(field: K, value: LoadingFormData[K]) => void
  /** Ошибки валидации */
  errors: Partial<Record<keyof LoadingFormData, string>>
  /** Disabled состояние */
  disabled?: boolean
  /** Breadcrumbs выбранного раздела */
  selectedBreadcrumbs?: BreadcrumbItem[] | null
  /** Класс для кастомизации */
  className?: string
  /** Режим модалки */
  mode?: 'create' | 'edit'
  /** Callback для смены раздела */
  onChangeStage?: () => void
  /** Флаг optimistic update (показывает индикатор загрузки в селекторе сотрудника) */
  isUpdating?: boolean
}

export function LoadingForm({
  formData,
  onFieldChange,
  errors,
  disabled = false,
  selectedBreadcrumbs,
  className,
  mode = 'create',
  onChangeStage,
  isUpdating = false,
}: LoadingFormProps) {
  const prospectiveId = useId()
  const periodId = useId()
  // Извлекаем sectionId из breadcrumbs для загрузки этапов декомпозиции
  const sectionId = selectedBreadcrumbs?.find(b => b.type === 'section')?.id ?? null

  const periodStart = formData.startDate ? parseISO(formData.startDate) : undefined
  const periodEnd = formData.endDate ? parseISO(formData.endDate) : undefined
  const businessDays =
    periodStart && periodEnd && !isNaN(periodStart.getTime()) && !isNaN(periodEnd.getTime())
      ? differenceInBusinessDays(periodEnd, periodStart) + 1
      : 0
  const totalHours = businessDays > 0 ? Math.round(businessDays * 8 * formData.rate) : 0

  return (
    <div className={cn('flex flex-col h-full', className)}>
      {/* Breadcrumbs с полным путем */}
      {selectedBreadcrumbs && selectedBreadcrumbs.length > 0 && (
        <div className="p-4 border-b bg-muted/30">
          <div className="flex items-start gap-4">
            <div className="flex-1 min-w-0">
              <div className="text-xs text-muted-foreground mb-2">Выбрано для загрузки:</div>
              <div className="flex items-center gap-1 flex-wrap">
                {selectedBreadcrumbs
                  .filter(item => item.type !== 'decomposition_stage')
                  .map((item, index, filteredArray) => {
                    const Icon = getBreadcrumbIcon(item.type as 'project' | 'object' | 'section')
                    return (
                      <div key={`${item.id}-${index}`} className="flex items-center gap-1">
                        <Icon className="h-3 w-3 shrink-0 text-foreground/60" />
                        <span className="text-xs font-medium text-foreground/80">{item.name}</span>
                        {index < filteredArray.length - 1 && (
                          <ChevronRight className="h-3 w-3 text-muted-foreground shrink-0" />
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
            {onChangeStage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onChangeStage}
                disabled={disabled}
                className="h-auto text-xs px-3 py-1.5 leading-tight w-20 shrink-0"
              >
                <span className="text-center">
                  Сменить<br />раздел
                </span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Предупреждение если раздел не выбран */}
      {(!selectedBreadcrumbs || selectedBreadcrumbs.length === 0) && (
        <div className="p-4 border-b bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5" />
            <div className="flex-1 text-xs text-amber-700 dark:text-amber-400">
              Выберите раздел в дереве проектов слева
            </div>
          </div>
        </div>
      )}

      {/* Форма */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Сотрудник / Сотрудники */}
        <div>
          <label className="block text-sm font-medium mb-2">
            {mode === 'create' ? 'Сотрудники' : 'Сотрудник'} <span className="text-muted-foreground">*</span>
          </label>
          {mode === 'create' ? (
            <MultiEmployeeSelector
              startDate={formData.startDate}
              endDate={formData.endDate}
              value={formData.employeeIds}
              onChange={(ids) => onFieldChange('employeeIds', ids)}
              error={errors.employeeId}
              disabled={disabled}
              placeholder="Выберите сотрудников"
            />
          ) : (
            <EmployeeSelector
              startDate={formData.startDate}
              endDate={formData.endDate}
              value={formData.employeeId}
              onChange={(value) => onFieldChange('employeeId', value)}
              error={errors.employeeId}
              disabled={disabled}
              placeholder="Выберите сотрудника"
            />
          )}
        </div>

        {/* Ставка загрузки */}
        <div>
          <label className="block text-sm font-medium mb-2">Ставка загрузки <span className="text-muted-foreground">*</span></label>
          <RateInput
            value={formData.rate}
            onChange={(value) => onFieldChange('rate', value)}
            error={errors.rate}
            disabled={disabled}
          />
        </div>

        {/* Даты */}
        <div>
          <label htmlFor={periodId} className="block text-sm font-medium mb-2">Период загрузки <span className="text-muted-foreground">*</span></label>
          <div className="space-y-2">
            <DateRangePicker
              inputId={periodId}
              error={errors.startDate || errors.endDate}
              value={{
                from: periodStart && !isNaN(periodStart.getTime()) ? periodStart : null,
                to: periodEnd && !isNaN(periodEnd.getTime()) ? periodEnd : null,
              }}
              onChange={(range) => {
                const start = formatLocalDate(range?.from ?? null)
                const end = formatLocalDate(range?.to ?? null)
                onFieldChange('startDate', start)
                onFieldChange('endDate', end)
              }}
              placeholder="дд.мм.гггг - дд.мм.гггг"
              hideSingleDateActions={true}
              disabled={disabled}
            />

            {/* Информация о периоде */}
            {businessDays > 0 && (
              <div className="text-xs text-muted-foreground space-y-1">
                <p>Количество рабочих дней: {businessDays}</p>
                <p>Количество рабочих часов с учётом ставки: {totalHours} ч</p>
              </div>
            )}

          </div>
        </div>

        {/* Этап декомпозиции (опционально) */}
        <div>
          <label className="block text-sm font-medium mb-2">
            Этап декомпозиции
          </label>
          <DecompositionStageSelector
            sectionId={sectionId}
            value={formData.decompositionStageId}
            onChange={(value) => onFieldChange('decompositionStageId', value)}
            disabled={disabled}
            placeholder="Выберите этап"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-md border p-3">
          <div className="space-y-1">
            <label htmlFor={prospectiveId} className="text-sm font-medium cursor-pointer">
              Перспективная работа
            </label>
            <p id={`${prospectiveId}-description`} className="text-xs text-muted-foreground">
              Предварительное планирование. Работа пока не подтверждена.
            </p>
          </div>
          <Switch
            id={prospectiveId}
            aria-describedby={`${prospectiveId}-description`}
            checked={formData.isProspective}
            onCheckedChange={(checked) => onFieldChange('isProspective', checked)}
            disabled={disabled}
          />
        </div>

        {/* Комментарий */}
        <div>
          <label className="block text-sm font-medium mb-2">
            Комментарий
          </label>
          <Textarea
            value={formData.comment}
            onChange={(e) => onFieldChange('comment', e.target.value)}
            placeholder="Добавьте комментарий к загрузке..."
            rows={4}
            disabled={disabled}
            className={cn(errors.comment && 'border-red-500')}
          />
          {errors.comment && <p className="text-sm text-red-500 mt-1">{errors.comment}</p>}
        </div>
      </div>
    </div>
  )
}
