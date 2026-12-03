/**
 * Утилиты для работы с полосками загрузок сотрудников
 */

// Utils extracted from modules/planning/components/timeline/loading-bars-utils.ts
// TODO: Refactor - consider moving to a dedicated utils module

import type { Loading, TimelineUnit } from "@/types/planning"
import { PROSPECTIVE_LOADING_DESCRIPTION } from './prospective-loading'

/**
 * Константы для расчёта высоты и позиционирования полосок загрузки
 */
export const BASE_BAR_HEIGHT = 32 // Фиксированная высота полоски загрузки
export const BAR_GAP = 4 // Минимальное расстояние между полосками при стакинге

// Константы для комментариев
export const COMMENT_HEIGHT = 18 // Высота плашки комментария в пикселях
export const COMMENT_GAP = 2     // Отступ между полоской и комментарием

/**
 * Интерфейс для периода загрузки
 */
export interface BarPeriod {
  id: string
  type: "loading"
  startDate: Date
  endDate: Date
  rate: number
  projectId?: string
  projectName?: string
  objectId?: string
  objectName?: string
  sectionId?: string | null
  sectionName?: string
  stageId?: string
  stageName?: string
  comment?: string // Комментарий к загрузке
  isProspective?: boolean
  loading?: Loading // Исходная загрузка для доступа к полным данным
}

/**
 * Интерфейс для периода загрузки в контексте раздела (чипы с командой и сотрудником)
 */
export interface SectionLoadingPeriod {
  id: string
  type: "section_loading"
  startDate: Date
  endDate: Date
  rate: number
  // Данные сотрудника
  responsibleId: string
  responsibleName: string
  responsibleTeamId?: string
  responsibleTeamName: string
  responsibleAvatarUrl?: string
  // Данные этапа
  stageId: string
  stageName?: string
  // Исходные загрузки (может быть несколько при объединении)
  loadings: Loading[]
}

/**
 * Интерфейс для отрисовки полоски
 */
export interface BarRender {
  period: BarPeriod
  startIdx: number
  endIdx: number
  left: number
  width: number
  layer: number // Слой для вертикального стакинга (0, 1, 2, ...)
  color: string
}

/**
 * Генерирует стабильный цвет на основе комбинации проекта и раздела
 */
// Палитры на уровне модуля — избегаем пересоздания массивов при каждом вызове
const DARK_COLORS = [
  "rgb(59, 130, 246)",  // blue-500
  "rgb(34, 197, 94)",   // green-500
  "rgb(168, 85, 247)",  // purple-500
  "rgb(249, 115, 22)",  // orange-500
  "rgb(236, 72, 153)",  // pink-500
  "rgb(99, 102, 241)",  // indigo-500
  "rgb(20, 184, 166)",  // teal-500
  "rgb(234, 179, 8)",   // yellow-500
  "rgb(239, 68, 68)",   // red-500
  "rgb(14, 165, 233)",  // sky-500
]

const LIGHT_COLORS = [
  "rgb(37, 99, 235)",   // blue-600
  "rgb(22, 163, 74)",   // green-600
  "rgb(147, 51, 234)",  // purple-600
  "rgb(234, 88, 12)",   // orange-600
  "rgb(219, 39, 119)",  // pink-600
  "rgb(79, 70, 229)",   // indigo-600
  "rgb(13, 148, 136)",  // teal-600
  "rgb(202, 138, 4)",   // yellow-600
  "rgb(220, 38, 38)",   // red-600
  "rgb(2, 132, 199)",   // sky-600
]

/**
 * Фиксированные цвета для системных проектов.
 * Серые оттенки намеренно ВНЕ DARK_COLORS/LIGHT_COLORS — хэш-функция выбирает
 * только из 10-цветной палитры, так что обычный проект никогда не попадёт в
 * этот цвет. Серый выдаётся только по явному совпадению project_id.
 */
const SYSTEM_PROJECT_COLORS: Record<string, { dark: string; light: string }> = {
  // "Непроектные загрузки"
  'c47b96cd-7535-467d-94b0-c7fdd5b1b888': {
    dark: 'rgb(107, 114, 128)',   // gray-500
    light: 'rgb(156, 163, 175)',  // gray-400
  },
  // "Отпуск"
  '80bea5b8-1ecc-4ace-8d73-91f26e67b898': {
    dark: 'rgb(75, 85, 99)',      // gray-600
    light: 'rgb(107, 114, 128)',  // gray-500
  },
}

/** Простой хеш строки в 32-bit integer */
function simpleHash(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i)
    hash = hash & hash
  }
  return Math.abs(hash)
}

/** Кеш результатов — цвет детерминирован, нет смысла пересчитывать */
const colorCache = new Map<string, string>()

/**
 * «Прочие работы» — общий проект для объектов, которых ещё нет в Worksection
 * (перспективы, архив, запросы ГУП). Сам объект пишут в комментарии загрузки,
 * например «Перспектива 1: СибТехПроект» (feature-DH-14).
 */
export const OTHER_WORKS_PROJECT_ID = 'e3088509-f2f8-46f2-9b99-2123c8337019'

/**
 * Название объекта внутри «Прочих работ» — это комментарий загрузки.
 * Для обычных проектов и загрузок без комментария возвращает null.
 */
export function getOtherWorksObjectName(
  projectId: string | undefined,
  comment: string | null | undefined
): string | null {
  if (projectId !== OTHER_WORKS_PROJECT_ID) return null
  const name = comment?.replace(/\s+/g, ' ').trim()
  return name ? name : null
}

/**
 * Подпись полосы загрузки: для «Прочих работ» с комментарием — сам объект
 * из комментария, иначе название проекта (или раздела).
 */
export function getLoadingBarLabel(loading: {
  projectId?: string
  projectName?: string
  sectionName?: string
  comment?: string | null
}): string {
  return (
    getOtherWorksObjectName(loading.projectId, loading.comment) ??
    (loading.projectName || loading.sectionName || '')
  )
}

export function getSectionColor(
  projectId: string | undefined,
  sectionId: string | null | undefined,
  stageId: string | undefined,
  isDark: boolean,
  comment?: string | null
): string {
  // 🎨 Системные проекты — фиксированный серый, не попадает в случайную палитру
  if (projectId) {
    const system = SYSTEM_PROJECT_COLORS[projectId]
    if (system) return isDark ? system.dark : system.light
  }

  const colors = isDark ? DARK_COLORS : LIGHT_COLORS

  // «Прочие работы»: цвет по объекту из комментария, чтобы разные объекты
  // одного отдела различались на графике. Регистр и лишние пробелы не важны.
  const otherWorksObject = getOtherWorksObjectName(projectId, comment)

  // Приоритет: объект «Прочих работ» → projectId → sectionId → stageId
  const hashString = otherWorksObject
    ? `other-works:${otherWorksObject.toLowerCase()}`
    : projectId || sectionId || stageId
  if (!hashString) return colors[0]

  const cacheKey = `s_${hashString}_${isDark}`
  const cached = colorCache.get(cacheKey)
  if (cached) return cached

  const color = colors[simpleHash(hashString) % colors.length]
  colorCache.set(cacheKey, color)
  return color
}

/**
 * @deprecated Используйте getSectionColor вместо этой функции
 * Оставлено для обратной совместимости
 */
export function getStageColor(stageId: string | undefined, isDark: boolean): string {
  return getSectionColor(undefined, undefined, stageId, isDark)
}

/**
 * Проверяет, пересекаются ли два периода
 */
function periodsOverlap(period1: BarPeriod, period2: BarPeriod): boolean {
  const start1 = new Date(period1.startDate).getTime()
  const end1 = new Date(period1.endDate).getTime()
  const start2 = new Date(period2.startDate).getTime()
  const end2 = new Date(period2.endDate).getTime()

  return start1 <= end2 && start2 <= end1
}

/**
 * Вычисляет вертикальную позицию (top) бара с учётом пересекающихся баров в нижних слоях.
 * Используется для корректного вертикального размещения баров при их наложении по времени.
 *
 * @param bar - текущий бар, для которого вычисляется позиция
 * @param allBars - все бары для проверки пересечений
 * @param baseBarHeight - базовая высота бара (для ставки 1)
 * @param barGap - отступ между барами
 * @param initialOffset - начальный отступ сверху (по умолчанию 4)
 * @returns вертикальная позиция top в пикселях
 */
export function calculateBarTop(
  bar: BarRender,
  allBars: BarRender[],
  baseBarHeight: number,
  barGap: number,
  initialOffset: number = 4
): number {
  let top = initialOffset

  // Для каждого слоя ниже текущего, находим максимальную высоту бара в этом слое
  for (let layer = 0; layer < bar.layer; layer++) {
    // Находим все бары в этом слое
    const barsInLayer = allBars.filter(other => other.layer === layer)

    if (barsInLayer.length > 0) {
      // Находим максимальную высоту среди баров этого слоя
      let maxHeightInLayer = baseBarHeight

      barsInLayer.forEach(other => {
        let effectiveHeight = baseBarHeight

        // Если у загрузки есть комментарий — добавляем его высоту
        if (other.period.type === 'loading' && other.period.comment) {
          effectiveHeight += COMMENT_GAP + COMMENT_HEIGHT
        }

        maxHeightInLayer = Math.max(maxHeightInLayer, effectiveHeight)
      })

      top += maxHeightInLayer + barGap
    }
  }

  return top
}

/**
 * Вычисляет слои для всех периодов с учетом перекрытий.
 *
 * Периоды группируются по stageId (с fallback на sectionId) — все части одной
 * разрезанной загрузки шарят stageId и ложатся на один слой. Если внутри группы
 * есть перекрытие (редкий случай), группа распадается на одиночные периоды.
 */
export function calculateLayers(periods: BarPeriod[]): number[] {
  const n = periods.length
  const layers: number[] = new Array(n)
  if (n === 0) return layers

  // Пред-вычисляем start/end в мс один раз — потом переиспользуем везде.
  const starts = new Array<number>(n)
  const ends = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    starts[i] = new Date(periods[i].startDate).getTime()
    ends[i] = new Date(periods[i].endDate).getTime()
  }
  const overlaps = (a: number, b: number): boolean =>
    starts[a] <= ends[b] && starts[b] <= ends[a]

  // Ключ группировки: stageId → sectionId → уникальный id. Разрезанные части шарят stageId.
  const groupKey = (p: BarPeriod): string =>
    p.stageId ? `stage:${p.stageId}` : p.sectionId ? `section:${p.sectionId}` : `solo:${p.id}`

  // Собираем группы индексов
  const groupsMap = new Map<string, number[]>()
  for (let i = 0; i < n; i++) {
    const key = groupKey(periods[i])
    const list = groupsMap.get(key)
    if (list) list.push(i)
    else groupsMap.set(key, [i])
  }

  // Внутри одного stageId-блока разбиваем на цепочки (chains), где внутри цепочки
  // ни один период не перекрывает другой. Каждая цепочка становится отдельной
  // группой и попадает на свой слой. Split-куски, не перекрывающие друг друга,
  // естественным образом попадают в одну цепочку → один слой.
  // Оптимизация: сортируем по start и проверяем только последний член цепочки
  // (с наибольшим end) — если не перекрывает, значит не перекрывает и остальные.
  const groups: number[][] = []
  for (const indices of groupsMap.values()) {
    indices.sort((a, b) => starts[a] - starts[b])
    const chains: number[][] = []
    // maxEnd[c] = max end среди всех индексов в chains[c] — O(1) проверка fit
    const maxEnds: number[] = []
    for (const idx of indices) {
      let placed = false
      for (let c = 0; c < chains.length; c++) {
        // Достаточно проверить, что текущий start > maxEnd цепочки
        if (starts[idx] > maxEnds[c]) {
          chains[c].push(idx)
          if (ends[idx] > maxEnds[c]) maxEnds[c] = ends[idx]
          placed = true
          break
        }
      }
      if (!placed) {
        chains.push([idx])
        maxEnds.push(ends[idx])
      }
    }
    groups.push(...chains)
  }

  // Пред-вычисляем ключи сортировки каждой группы — избегаем пересчёта в
  // компараторе и не зависим от порядка строк в ответе БД. Без tie-breaker
  // группы с одинаковым start могли менять слой после обычного refetch.
  const groupMinStart = groups.map((g) => {
    let min = starts[g[0]]
    for (let i = 1; i < g.length; i++) if (starts[g[i]] < min) min = starts[g[i]]
    return min
  })
  const groupMaxEnd = groups.map((g) => {
    let max = ends[g[0]]
    for (let i = 1; i < g.length; i++) if (ends[g[i]] > max) max = ends[g[i]]
    return max
  })
  const groupStableKey = groups.map((g) =>
    g.map((idx) => periods[idx].id).sort().join('\u0000')
  )
  const groupOrder = groups.map((_, i) => i).sort((a, b) =>
    groupMinStart[a] - groupMinStart[b]
      || groupMaxEnd[b] - groupMaxEnd[a]
      || groupStableKey[a].localeCompare(groupStableKey[b])
  )

  // Размещаем группы на слоях. Храним placed по слою в Map — O(1) lookup вместо O(n).
  const placedByLayer = new Map<number, number[]>()
  for (const gIdx of groupOrder) {
    const indices = groups[gIdx]
    let layer = 0
    while (layer < 1000) {
      const placedHere = placedByLayer.get(layer)
      if (!placedHere || !indices.some((idx) => placedHere.some((pIdx) => overlaps(idx, pIdx)))) {
        break
      }
      layer++
    }
    let bucket = placedByLayer.get(layer)
    if (!bucket) {
      bucket = []
      placedByLayer.set(layer, bucket)
    }
    for (const idx of indices) {
      layers[idx] = layer
      bucket.push(idx)
    }
  }

  return layers
}

/**
 * Нормализует дату (обнуляет время)
 */
function normalizeDate(date: Date): Date {
  const normalized = new Date(date)
  normalized.setHours(0, 0, 0, 0)
  return normalized
}

/**
 * Проверяет, совпадают ли две даты (игнорируя время)
 */
function isSameDay(date1: Date, date2: Date): boolean {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  )
}

/**
 * Преобразует загрузки сотрудника в периоды для отрисовки
 */
export function loadingsToPeriods(loadings: Loading[] | undefined): BarPeriod[] {
  if (!loadings || loadings.length === 0) return []

  return loadings.map((loading) => ({
    id: loading.id,
    type: "loading",
    startDate: new Date(loading.startDate),
    endDate: new Date(loading.endDate),
    rate: loading.rate || 1,
    projectId: loading.projectId,
    projectName: loading.projectName,
    objectId: loading.objectId,
    objectName: loading.objectName,
    sectionId: loading.sectionId,
    sectionName: loading.sectionName,
    stageId: loading.stageId,
    stageName: loading.stageName,
    comment: loading.comment,
    // Сохраняем undefined для старых клиентских снимков. При открытии формы
    // контейнер дочитает запись из БД и не примет неизвестное значение за false.
    isProspective: loading.isProspective,
    loading,
  }))
}

/**
 * Разбивает период на сегменты рабочих дней, исключая нерабочие дни (выходные и праздники)
 * Возвращает массив сегментов [startIdx, endIdx]
 */
function splitPeriodByWorkingDays(
  startIdx: number,
  endIdx: number,
  timeUnits: TimelineUnit[]
): Array<{ startIdx: number; endIdx: number }> {
  const segments: Array<{ startIdx: number; endIdx: number }> = []
  let segmentStart: number | null = null

  for (let i = startIdx; i <= endIdx; i++) {
    const unit = timeUnits[i]
    const isWorking = unit.isWorkingDay ?? !unit.isWeekend // Используем isWorkingDay если есть, иначе проверяем isWeekend

    if (isWorking) {
      // Начинаем новый сегмент или продолжаем текущий
      if (segmentStart === null) {
        segmentStart = i
      }
    } else {
      // Нерабочий день - завершаем текущий сегмент если он был
      if (segmentStart !== null) {
        segments.push({ startIdx: segmentStart, endIdx: i - 1 })
        segmentStart = null
      }
    }
  }

  // Завершаем последний сегмент если он был
  if (segmentStart !== null) {
    segments.push({ startIdx: segmentStart, endIdx })
  }

  return segments
}

/**
 * Разбивает период на сегменты нерабочих дней (выходные и праздники)
 * Возвращает массив сегментов [startIdx, endIdx]
 * Инверсия функции splitPeriodByWorkingDays()
 */
export function splitPeriodByNonWorkingDays(
  startIdx: number,
  endIdx: number,
  timeUnits: TimelineUnit[]
): Array<{ startIdx: number; endIdx: number }> {
  const segments: Array<{ startIdx: number; endIdx: number }> = []
  let segmentStart: number | null = null

  for (let i = startIdx; i <= endIdx; i++) {
    const unit = timeUnits[i]
    const isWorking = unit.isWorkingDay ?? !unit.isWeekend

    if (!isWorking) {
      // Нерабочий день - начинаем новый сегмент или продолжаем текущий
      if (segmentStart === null) {
        segmentStart = i
      }
    } else {
      // Рабочий день - завершаем текущий сегмент если он был
      if (segmentStart !== null) {
        segments.push({ startIdx: segmentStart, endIdx: i - 1 })
        segmentStart = null
      }
    }
  }

  // Завершаем последний сегмент если он был
  if (segmentStart !== null) {
    segments.push({ startIdx: segmentStart, endIdx })
  }

  return segments
}

/**
 * Вычисляет параметры отрисовки для всех периодов
 * Разбивает загрузки на сегменты, исключая нерабочие дни (выходные и праздники)
 */
export function calculateBarRenders(
  periods: BarPeriod[],
  timeUnits: TimelineUnit[],
  cellWidth: number, // Deprecated: используется только для обратной совместимости
  isDark: boolean
): BarRender[] {
  if (periods.length === 0) return []

  // Горизонтальный отступ между соседними полосками (в пикселях)
  const HORIZONTAL_GAP = 3

  // Вычисляем слои для стакинга
  const layers = calculateLayers(periods)

  const renders: BarRender[] = []

  for (let i = 0; i < periods.length; i++) {
    const period = periods[i]
    const layer = layers[i]

    // Находим индексы начальной и конечной даты в timeUnits
    const startDate = normalizeDate(period.startDate)
    const endDate = normalizeDate(period.endDate)

    // Получаем границы видимого диапазона
    const timelineStart = normalizeDate(timeUnits[0].date)
    const timelineEnd = normalizeDate(timeUnits[timeUnits.length - 1].date)

    // Проверяем, пересекается ли период с видимым диапазоном
    // Период виден, если: startDate <= timelineEnd AND endDate >= timelineStart
    const isVisible = startDate <= timelineEnd && endDate >= timelineStart
    if (!isVisible) continue

    const startIdx = timeUnits.findIndex((unit) => isSameDay(normalizeDate(unit.date), startDate))
    const endIdx = timeUnits.findIndex((unit) => isSameDay(normalizeDate(unit.date), endDate))

    // Если дата за пределами видимого диапазона - используем границы
    const actualStartIdx = startIdx === -1
      ? (startDate < timelineStart ? 0 : timeUnits.length - 1)
      : startIdx
    const actualEndIdx = endIdx === -1
      ? (endDate > timelineEnd ? timeUnits.length - 1 : 0)
      : endIdx

    // Определяем цвет на основе типа периода
    const color = getSectionColor(period.projectId, period.sectionId, period.stageId, isDark, period.comment)

    // Создаем один непрерывный бар от начала до конца (включая нерабочие дни)
    const left = (timeUnits[actualStartIdx]?.left ?? actualStartIdx * cellWidth) + HORIZONTAL_GAP / 2

    // Вычисляем ширину всего периода суммированием ширин всех ячеек
    let width = 0
    for (let idx = actualStartIdx; idx <= actualEndIdx; idx++) {
      width += timeUnits[idx]?.width ?? cellWidth
    }
    width -= HORIZONTAL_GAP

    renders.push({
      period,
      startIdx: actualStartIdx,
      endIdx: actualEndIdx,
      left,
      width,
      layer,
      color,
    })
  }

  return renders
}

/**
 * Вычисляет максимальное количество слоев (для определения высоты строки)
 */
export function getMaxLayers(periods: BarPeriod[]): number {
  if (periods.length === 0) return 0
  const layers = calculateLayers(periods)
  return Math.max(...layers) + 1
}

/**
 * Форматирует текст для отображения на полоске
 */
export function formatBarLabel(period: BarPeriod): string {
  const parts: string[] = []
  if (period.stageName) parts.push(period.stageName)
  if (period.sectionName) parts.push(period.sectionName)
  if (period.projectName) parts.push(period.projectName)

  return parts.join(" • ") || "Загрузка"
}

/**
 * Адаптивное форматирование текста в зависимости от ширины бара
 */
export interface BarLabelParts {
  project?: string
  section?: string
  object?: string // Заменили stage на object
  displayMode: 'full' | 'compact' | 'minimal' | 'icon-only'
}

export function getBarLabelParts(period: BarPeriod, barWidth: number): BarLabelParts {
  if (period.type !== "loading") {
    return { displayMode: 'full' }
  }

  // Определяем режим отображения на основе ширины
  // Примерные пороги в пикселях (понижены т.к. бары разбиваются на сегменты выходными)
  const THRESHOLD_FULL = 120      // Полное отображение всех частей (~3 дня при 40px/день)
  const THRESHOLD_COMPACT = 70    // Компактное: только важные части (~2 дня)
  const THRESHOLD_MINIMAL = 35    // Минимальное: только этап или раздел (~1 день)
  // < 35 - только иконка

  let displayMode: BarLabelParts['displayMode'] = 'icon-only'

  if (barWidth >= THRESHOLD_FULL) {
    displayMode = 'full'
  } else if (barWidth >= THRESHOLD_COMPACT) {
    displayMode = 'compact'
  } else if (barWidth >= THRESHOLD_MINIMAL) {
    displayMode = 'minimal'
  }

  return {
    project: period.projectName,
    section: period.sectionName,
    object: period.objectName, // Заменили stageName на objectName
    displayMode
  }
}

// Кэшированные форматтеры дат для оптимизации
const dateFormatterFull = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const dateFormatterShort = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
})

/**
 * Форматирует дату в формате ДД.ММ.ГГГГ
 */
function formatDate(date: Date): string {
  return dateFormatterFull.format(date)
}

/**
 * Форматирует tooltip для полоски
 */
export function formatBarTooltip(period: BarPeriod): string {
  const lines: string[] = []
  if (period.isProspective) lines.push(`Перспектива: ${PROSPECTIVE_LOADING_DESCRIPTION}`)
  if (period.projectName) lines.push(`Проект: ${period.projectName}`)
  if (period.objectName) lines.push(`Объект: ${period.objectName}`)
  if (period.sectionName) lines.push(`Раздел: ${period.sectionName}`)
  if (period.stageName) lines.push(`Этап декомпозиции: ${period.stageName}`)
  lines.push(`Период: ${formatDate(period.startDate)} — ${formatDate(period.endDate)}`)
  lines.push(`Ставка: ${period.rate}`)
  if (period.comment) lines.push(`Комментарий: ${period.comment}`)

  return lines.join("\n")
}

// =====================================================
// Функции для чипов загрузок в строке раздела
// =====================================================

/**
 * Генерирует стабильный цвет на основе команды
 */
export function getTeamColor(teamName: string | undefined, isDark: boolean): string {
  const colors = isDark ? DARK_COLORS : LIGHT_COLORS
  if (!teamName) return colors[0]

  const cacheKey = `t_${teamName}_${isDark}`
  const cached = colorCache.get(cacheKey)
  if (cached) return cached

  const color = colors[simpleHash(teamName) % colors.length]
  colorCache.set(cacheKey, color)
  return color
}

/**
 * Проверяет, являются ли две даты смежными (разница 1 день)
 */
function areDatesAdjacent(date1: Date, date2: Date): boolean {
  const d1 = new Date(date1)
  const d2 = new Date(date2)
  d1.setHours(0, 0, 0, 0)
  d2.setHours(0, 0, 0, 0)
  const diffMs = Math.abs(d2.getTime() - d1.getTime())
  const diffDays = diffMs / (1000 * 60 * 60 * 24)
  return diffDays === 1
}

/**
 * Преобразует загрузки раздела в периоды для отрисовки чипов.
 * Объединяет смежные периоды одного сотрудника.
 */
export function sectionLoadingsToPeriods(loadings: Loading[]): SectionLoadingPeriod[] {
  if (!loadings || loadings.length === 0) return []

  // Группируем загрузки по сотруднику
  const byEmployee = new Map<string, Loading[]>()

  for (const loading of loadings) {
    const key = loading.responsibleId || loading.employeeId || 'unknown'
    if (!byEmployee.has(key)) {
      byEmployee.set(key, [])
    }
    byEmployee.get(key)!.push(loading)
  }

  const periods: SectionLoadingPeriod[] = []

  // Для каждого сотрудника объединяем смежные периоды
  for (const [employeeId, employeeLoadings] of byEmployee) {
    // Сортируем по дате начала
    const sorted = [...employeeLoadings].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    )

    let currentPeriod: SectionLoadingPeriod | null = null

    for (const loading of sorted) {
      const loadingStart = new Date(loading.startDate)
      const loadingEnd = new Date(loading.endDate)

      if (currentPeriod === null) {
        // Начинаем новый период
        currentPeriod = {
          id: loading.id,
          type: "section_loading",
          startDate: loadingStart,
          endDate: loadingEnd,
          rate: loading.rate || 1,
          responsibleId: loading.responsibleId || loading.employeeId || 'unknown',
          responsibleName: loading.responsibleName || 'Не указан',
          responsibleTeamName: loading.responsibleTeamName || 'Без команды',
          responsibleAvatarUrl: loading.responsibleAvatarUrl,
          stageId: loading.stageId,
          stageName: loading.stageName,
          loadings: [loading],
        }
      } else {
        // Проверяем, можно ли объединить с текущим периодом
        // Условие: даты смежные или перекрываются, и ставка совпадает
        const canMerge =
          (areDatesAdjacent(currentPeriod.endDate, loadingStart) ||
           loadingStart <= currentPeriod.endDate) &&
          loading.rate === currentPeriod.rate

        if (canMerge) {
          // Объединяем: расширяем период
          currentPeriod.endDate = new Date(Math.max(
            currentPeriod.endDate.getTime(),
            loadingEnd.getTime()
          ))
          currentPeriod.loadings.push(loading)
          // Обновляем id для уникальности
          currentPeriod.id = `merged-${currentPeriod.loadings.map(l => l.id).join('-')}`
        } else {
          // Не можем объединить — сохраняем текущий и начинаем новый
          periods.push(currentPeriod)
          currentPeriod = {
            id: loading.id,
            type: "section_loading",
            startDate: loadingStart,
            endDate: loadingEnd,
            rate: loading.rate || 1,
            responsibleId: loading.responsibleId || loading.employeeId || 'unknown',
            responsibleName: loading.responsibleName || 'Не указан',
            responsibleTeamName: loading.responsibleTeamName || 'Без команды',
            responsibleAvatarUrl: loading.responsibleAvatarUrl,
            stageId: loading.stageId,
            stageName: loading.stageName,
            loadings: [loading],
          }
        }
      }
    }

    // Добавляем последний период
    if (currentPeriod) {
      periods.push(currentPeriod)
    }
  }

  return periods
}

/**
 * Интерфейс для адаптивного отображения чипа сотрудника
 */
export interface SectionLoadingLabelParts {
  teamName?: string
  employeeName?: string
  displayMode: 'full' | 'compact' | 'minimal' | 'icon-only'
}

/**
 * Адаптивное форматирование текста чипа сотрудника в зависимости от ширины бара
 */
export function getSectionLoadingLabelParts(
  period: SectionLoadingPeriod,
  barWidth: number
): SectionLoadingLabelParts {
  // Пороги ширины
  const THRESHOLD_FULL = 140      // Полное: команда + имя
  const THRESHOLD_COMPACT = 80    // Компактное: команда или имя
  const THRESHOLD_MINIMAL = 40    // Минимальное: только инициалы или короткое имя
  // < 40 - только иконка

  let displayMode: SectionLoadingLabelParts['displayMode'] = 'icon-only'

  if (barWidth >= THRESHOLD_FULL) {
    displayMode = 'full'
  } else if (barWidth >= THRESHOLD_COMPACT) {
    displayMode = 'compact'
  } else if (barWidth >= THRESHOLD_MINIMAL) {
    displayMode = 'minimal'
  }

  return {
    teamName: period.responsibleTeamName,
    employeeName: period.responsibleName,
    displayMode,
  }
}

/**
 * Форматирует tooltip для чипа сотрудника в разделе
 */
export function formatSectionLoadingTooltip(period: SectionLoadingPeriod): string {
  const lines: string[] = []
  lines.push(`Сотрудник: ${period.responsibleName}`)
  lines.push(`Команда: ${period.responsibleTeamName}`)
  if (period.stageName) lines.push(`Этап: ${period.stageName}`)
  lines.push(`Период: ${formatDate(period.startDate)} — ${formatDate(period.endDate)}`)
  lines.push(`Ставка: ${period.rate}`)
  if (period.loadings.length > 1) {
    lines.push(`(объединено ${period.loadings.length} загрузок)`)
  }
  return lines.join("\n")
}

/**
 * Вычисляет параметры отрисовки для периодов загрузок раздела (чипы сотрудников)
 */
export function calculateSectionBarRenders(
  periods: SectionLoadingPeriod[],
  timeUnits: TimelineUnit[],
  cellWidth: number,
  isDark: boolean
): BarRender[] {
  if (periods.length === 0) return []

  const HORIZONTAL_GAP = 3

  // Преобразуем SectionLoadingPeriod в BarPeriod для использования общих функций
  const barPeriods: BarPeriod[] = periods.map(p => ({
    id: p.id,
    type: "loading" as const,
    startDate: p.startDate,
    endDate: p.endDate,
    rate: p.rate,
    stageId: p.stageId,
    stageName: p.stageName,
  }))

  // Вычисляем слои
  const layers = calculateLayers(barPeriods)

  const renders: BarRender[] = []

  for (let i = 0; i < periods.length; i++) {
    const period = periods[i]
    const layer = layers[i]

    const startDate = normalizeDate(period.startDate)
    const endDate = normalizeDate(period.endDate)

    const timelineStart = normalizeDate(timeUnits[0].date)
    const timelineEnd = normalizeDate(timeUnits[timeUnits.length - 1].date)

    const isVisible = startDate <= timelineEnd && endDate >= timelineStart
    if (!isVisible) continue

    const startIdx = timeUnits.findIndex((unit) => isSameDay(normalizeDate(unit.date), startDate))
    const endIdx = timeUnits.findIndex((unit) => isSameDay(normalizeDate(unit.date), endDate))

    const actualStartIdx = startIdx === -1
      ? (startDate < timelineStart ? 0 : timeUnits.length - 1)
      : startIdx
    const actualEndIdx = endIdx === -1
      ? (endDate > timelineEnd ? timeUnits.length - 1 : 0)
      : endIdx

    // Цвет по команде
    const color = getTeamColor(period.responsibleTeamName, isDark)

    // НЕ разбиваем на сегменты по рабочим дням - показываем сплошную полосу
    const left = (timeUnits[actualStartIdx]?.left ?? actualStartIdx * cellWidth) + HORIZONTAL_GAP / 2

    let width = 0
    for (let idx = actualStartIdx; idx <= actualEndIdx; idx++) {
      width += timeUnits[idx]?.width ?? cellWidth
    }
    width -= HORIZONTAL_GAP

    // Создаём BarRender с дополнительными данными в period
    renders.push({
      period: {
        ...barPeriods[i],
        // Добавляем данные сотрудника для отображения
        loading: period.loadings[0],
      },
      startIdx: actualStartIdx,
      endIdx: actualEndIdx,
      left,
      width,
      layer,
      color,
    })
  }

  return renders
}

// =====================================================
// Функции для линий команд на уровне объекта
// =====================================================

/**
 * Интерфейс для периода работы команды на объекте
 */
export interface ObjectTeamPeriod {
  id: string
  teamId: string
  teamName: string
  startDate: Date
  endDate: Date
  totalRate: number // Суммарная ставка команды за период
  employeeCount: number // Количество сотрудников команды
  loadings: Loading[]
}

/**
 * Агрегирует загрузки по командам для объекта.
 * Объединяет пересекающиеся и смежные периоды одной команды.
 * @param sections - массив разделов объекта
 * @param loadingsMap - карта загрузок по ID раздела (опционально, если loadings уже в sections)
 */
export function aggregateLoadingsByTeam(
  sections: Array<{ id?: string; loadings?: Loading[] }>,
  loadingsMap?: Record<string, Loading[]>
): ObjectTeamPeriod[] {
  // Собираем все загрузки из всех разделов объекта
  const allLoadings: Loading[] = []
  for (const section of sections) {
    // Сначала пробуем взять из loadingsMap, потом из section.loadings
    const sectionLoadings = (loadingsMap && section.id ? loadingsMap[section.id] : null) || section.loadings || []
    if (sectionLoadings.length > 0) {
      allLoadings.push(...sectionLoadings)
    }
  }

  if (allLoadings.length === 0) return []

  // Группируем по команде
  const byTeam = new Map<string, Loading[]>()
  for (const loading of allLoadings) {
    const teamKey = loading.responsibleTeamName || 'Без команды'
    if (!byTeam.has(teamKey)) {
      byTeam.set(teamKey, [])
    }
    byTeam.get(teamKey)!.push(loading)
  }

  const periods: ObjectTeamPeriod[] = []

  // Для каждой команды объединяем пересекающиеся периоды
  for (const [teamName, teamLoadings] of byTeam) {
    // Сортируем по дате начала
    const sorted = [...teamLoadings].sort(
      (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
    )

    // Объединяем пересекающиеся/смежные периоды
    let currentPeriod: ObjectTeamPeriod | null = null

    for (const loading of sorted) {
      // Гарантируем корректную конвертацию дат (могут быть строками)
      const loadingStart = loading.startDate instanceof Date
        ? new Date(loading.startDate)
        : new Date(String(loading.startDate))
      const loadingEnd = loading.endDate instanceof Date
        ? new Date(loading.endDate)
        : new Date(String(loading.endDate))

      loadingStart.setHours(0, 0, 0, 0)
      loadingEnd.setHours(23, 59, 59, 999)

      if (currentPeriod === null) {
        currentPeriod = {
          id: `team-${teamName}-${loading.id}`,
          teamId: teamName, // Используем teamName как ID, т.к. responsibleTeamId не всегда доступен
          teamName,
          startDate: loadingStart,
          endDate: loadingEnd,
          totalRate: loading.rate || 1,
          employeeCount: 1,
          loadings: [loading],
        }
      } else {
        // Проверяем пересечение или смежность (с запасом в 1 день)
        const currentEndPlusOne = new Date(currentPeriod.endDate)
        currentEndPlusOne.setDate(currentEndPlusOne.getDate() + 1)

        if (loadingStart <= currentEndPlusOne) {
          // Объединяем: расширяем период
          currentPeriod.endDate = new Date(Math.max(
            currentPeriod.endDate.getTime(),
            loadingEnd.getTime()
          ))
          currentPeriod.totalRate += loading.rate || 1
          // Считаем уникальных сотрудников
          const existingEmployees = new Set(currentPeriod.loadings.map(l => l.responsibleId || l.employeeId))
          if (!existingEmployees.has(loading.responsibleId || loading.employeeId)) {
            currentPeriod.employeeCount++
          }
          currentPeriod.loadings.push(loading)
          currentPeriod.id = `team-${teamName}-merged-${currentPeriod.loadings.length}`
        } else {
          // Не пересекаются — сохраняем текущий и начинаем новый
          periods.push(currentPeriod)
          currentPeriod = {
            id: `team-${teamName}-${loading.id}`,
            teamId: teamName, // Используем teamName как ID
            teamName,
            startDate: loadingStart,
            endDate: loadingEnd,
            totalRate: loading.rate || 1,
            employeeCount: 1,
            loadings: [loading],
          }
        }
      }
    }

    // Добавляем последний период
    if (currentPeriod) {
      periods.push(currentPeriod)
    }
  }

  // Сортируем периоды по дате начала для консистентного отображения
  periods.sort((a, b) => a.startDate.getTime() - b.startDate.getTime())

  return periods
}

/**
 * Форматирует tooltip для линии команды
 */
export function formatObjectTeamTooltip(period: ObjectTeamPeriod): string {
  const lines: string[] = []
  lines.push(`Команда: ${period.teamName}`)
  lines.push(`Сотрудников: ${period.employeeCount}`)
  lines.push(`Суммарная ставка: ${period.totalRate}`)
  lines.push(`Период: ${formatDateShort(period.startDate)} — ${formatDateShort(period.endDate)}`)
  return lines.join("\n")
}

/**
 * Форматирует дату в коротком формате ДД.ММ
 */
function formatDateShort(date: Date): string {
  return dateFormatterShort.format(date)
}

/**
 * Вычисляет параметры отрисовки для линий команд (без разбиения по выходным)
 */
export function calculateObjectTeamBarRenders(
  periods: ObjectTeamPeriod[],
  timeUnits: TimelineUnit[],
  cellWidth: number,
  isDark: boolean
): Array<{
  period: ObjectTeamPeriod
  left: number
  width: number
  layer: number
  color: string
}> {
  if (periods.length === 0 || timeUnits.length === 0) return []

  const HORIZONTAL_GAP = 2

  // Группируем периоды по команде для назначения слоёв
  const teamLayers = new Map<string, number>()
  let nextLayer = 0
  for (const period of periods) {
    if (!teamLayers.has(period.teamName)) {
      teamLayers.set(period.teamName, nextLayer++)
    }
  }

  const renders: Array<{
    period: ObjectTeamPeriod
    left: number
    width: number
    layer: number
    color: string
  }> = []

  const timelineStart = new Date(timeUnits[0].date)
  timelineStart.setHours(0, 0, 0, 0)
  const timelineEnd = new Date(timeUnits[timeUnits.length - 1].date)
  timelineEnd.setHours(23, 59, 59, 999)

  for (const period of periods) {
    // Гарантируем корректную конвертацию дат
    const startDate = period.startDate instanceof Date
      ? new Date(period.startDate)
      : new Date(String(period.startDate))
    startDate.setHours(0, 0, 0, 0)

    const endDate = period.endDate instanceof Date
      ? new Date(period.endDate)
      : new Date(String(period.endDate))
    endDate.setHours(0, 0, 0, 0)

    // Проверяем видимость
    if (startDate > timelineEnd || endDate < timelineStart) continue

    // Находим индексы - ищем ближайший день если точного совпадения нет
    let startIdx = -1
    let endIdx = -1

    for (let i = 0; i < timeUnits.length; i++) {
      const unitDate = new Date(timeUnits[i].date)
      unitDate.setHours(0, 0, 0, 0)

      if (startIdx === -1 && unitDate.getTime() >= startDate.getTime()) {
        startIdx = i
      }
      if (unitDate.getTime() <= endDate.getTime()) {
        endIdx = i
      }
    }

    // Если за пределами — используем границы
    if (startIdx === -1) startIdx = 0
    if (endIdx === -1) endIdx = timeUnits.length - 1

    // Убеждаемся что endIdx >= startIdx
    if (endIdx < startIdx) endIdx = startIdx

    // Пропускаем если период вне видимой области
    if (startIdx >= timeUnits.length || endIdx < 0) continue

    // Вычисляем позицию и ширину
    const left = (timeUnits[startIdx]?.left ?? startIdx * cellWidth) + HORIZONTAL_GAP / 2
    let width = 0
    for (let idx = startIdx; idx <= endIdx; idx++) {
      width += timeUnits[idx]?.width ?? cellWidth
    }
    width -= HORIZONTAL_GAP

    const layer = teamLayers.get(period.teamName) || 0
    const color = getTeamColor(period.teamName, isDark)

    renders.push({
      period,
      left,
      width,
      layer,
      color,
    })
  }

  return renders
}

// =====================================================
// Функции для heatmap интенсивности на уровне проекта
// =====================================================

/**
 * Интерфейс для данных интенсивности по дням
 */
export interface DailyIntensity {
  date: Date
  totalRate: number
  teamsCount: number
  employeesCount: number
}

/**
 * Вычисляет интенсивность загрузки по дням для набора секций
 */
export function calculateDailyIntensity(
  sections: Array<{ id?: string; loadings?: Loading[] }>,
  timeUnits: TimelineUnit[],
  loadingsMap?: Record<string, Loading[]>
): DailyIntensity[] {
  // Собираем все загрузки
  const allLoadings: Loading[] = []
  for (const section of sections) {
    const sectionLoadings = (loadingsMap && section.id ? loadingsMap[section.id] : null) || section.loadings || []
    allLoadings.push(...sectionLoadings)
  }

  if (allLoadings.length === 0) {
    return timeUnits.map(unit => ({
      date: new Date(unit.date),
      totalRate: 0,
      teamsCount: 0,
      employeesCount: 0,
    }))
  }

  // Для каждого дня в timeline считаем суммарную нагрузку
  return timeUnits.map(unit => {
    const unitDate = new Date(unit.date)
    unitDate.setHours(0, 0, 0, 0)

    let totalRate = 0
    const activeTeams = new Set<string>()
    const activeEmployees = new Set<string>()

    for (const loading of allLoadings) {
      const loadingStart = new Date(loading.startDate)
      loadingStart.setHours(0, 0, 0, 0)
      const loadingEnd = new Date(loading.endDate)
      loadingEnd.setHours(23, 59, 59, 999)

      // Проверяем, активна ли загрузка в этот день
      if (unitDate >= loadingStart && unitDate <= loadingEnd) {
        totalRate += loading.rate || 1
        if (loading.responsibleTeamName) {
          activeTeams.add(loading.responsibleTeamName)
        }
        const empId = loading.responsibleId || loading.employeeId
        if (empId) {
          activeEmployees.add(empId)
        }
      }
    }

    return {
      date: unitDate,
      totalRate,
      teamsCount: activeTeams.size,
      employeesCount: activeEmployees.size,
    }
  })
}

/**
 * Возвращает цвет для heatmap на основе интенсивности
 */
export function getIntensityColor(intensity: number, maxIntensity: number, isDark: boolean): string {
  if (intensity === 0 || maxIntensity === 0) {
    return 'transparent'
  }

  // Нормализуем интенсивность от 0 до 1
  const normalized = Math.min(intensity / maxIntensity, 1)

  // Используем teal/emerald цвета для консистентности с темой
  if (isDark) {
    // Для тёмной темы: от прозрачного до насыщенного teal
    const alpha = 0.2 + normalized * 0.6 // от 0.2 до 0.8
    return `rgba(20, 184, 166, ${alpha})` // teal-500
  } else {
    // Для светлой темы: от светлого до насыщенного
    const alpha = 0.15 + normalized * 0.5 // от 0.15 до 0.65
    return `rgba(13, 148, 136, ${alpha})` // teal-600
  }
}

