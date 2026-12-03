import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LoadingBarButton, type BarRender } from './LoadingBarButton'
import {
  OTHER_WORKS_PROJECT_ID,
  calculateBarRenders,
  getLoadingBarLabel,
  getOtherWorksObjectName,
  getSectionColor,
  type BarPeriod,
} from './loading-bars-utils'
import type { TimelineUnit } from '@/types/planning'

// feature-DH-14: объекты внутри «Прочих работ» различаются подписью и цветом по комментарию

describe('getOtherWorksObjectName', () => {
  it('returns the comment of an «Прочие работы» loading, trimmed and with collapsed spaces', () => {
    expect(getOtherWorksObjectName(OTHER_WORKS_PROJECT_ID, '  Перспектива 1:   СибТехПроект ')).toBe('Перспектива 1: СибТехПроект')
  })

  it('ignores empty comments and other projects', () => {
    expect(getOtherWorksObjectName(OTHER_WORKS_PROJECT_ID, '   ')).toBeNull()
    expect(getOtherWorksObjectName(OTHER_WORKS_PROJECT_ID, null)).toBeNull()
    expect(getOtherWorksObjectName('project-1', 'СибТехПроект')).toBeNull()
  })
})

describe('getLoadingBarLabel', () => {
  it('shows the object from the comment for «Прочие работы»', () => {
    expect(getLoadingBarLabel({ projectId: OTHER_WORKS_PROJECT_ID, projectName: 'Прочие работы', comment: 'НС 3й этап' })).toBe('НС 3й этап')
  })

  it('keeps the project name for «Прочие работы» without a comment and for regular projects', () => {
    expect(getLoadingBarLabel({ projectId: OTHER_WORKS_PROJECT_ID, projectName: 'Прочие работы' })).toBe('Прочие работы')
    expect(getLoadingBarLabel({ projectId: 'project-1', projectName: '4-П-64/24 Депо', comment: 'заметка' })).toBe('4-П-64/24 Депо')
    expect(getLoadingBarLabel({ projectId: 'project-1', sectionName: 'КР' })).toBe('КР')
  })
})

describe('getSectionColor for «Прочие работы»', () => {
  const color = (comment?: string | null, projectId = OTHER_WORKS_PROJECT_ID) =>
    getSectionColor(projectId, 'section-1', 'stage-1', true, comment)

  it('gives different objects different colors', () => {
    const colors = new Set(['Перспектива 1', 'Перспектива 2', 'Перспектива 3'].map(c => color(c)))
    expect(colors.size).toBe(3)
  })

  it('gives the same object the same color regardless of case and spaces', () => {
    expect(color(' перспектива 1 ')).toBe(color('Перспектива  1'))
  })

  it('falls back to the project color without a comment', () => {
    expect(color(null)).toBe(getSectionColor(OTHER_WORKS_PROJECT_ID, 'section-1', 'stage-1', true))
  })

  it('does not change colors of regular projects', () => {
    expect(color('Перспектива 1', 'project-1')).toBe(getSectionColor('project-1', 'section-1', 'stage-1', true))
    expect(color('Перспектива 2', 'project-1')).toBe(color('Перспектива 3', 'project-1'))
  })
})

describe('daily timeline bars', () => {
  it('colors «Прочие работы» bars by the comment', () => {
    const day = (d: number): TimelineUnit => ({
      date: new Date(Date.UTC(2026, 11, d)), left: (d - 1) * 40, width: 40, isWorkingDay: true,
    } as TimelineUnit)
    const units = [1, 2, 3, 4, 5].map(day)
    const base: BarPeriod = {
      id: 'a', type: 'loading', startDate: units[0].date, endDate: units[4].date, rate: 1,
      projectId: OTHER_WORKS_PROJECT_ID, projectName: 'Прочие работы', comment: 'Перспектива 1',
    }
    const renders = calculateBarRenders([base, { ...base, id: 'b', comment: 'Перспектива 2' }], units, 40, false)
    expect(renders).toHaveLength(2)
    expect(renders[0].color).not.toBe(renders[1].color)
  })
})

function makeBar(projectId: string, comment?: string): BarRender {
  return {
    loading: {
      id: 'loading-1', projectId, projectName: 'Прочие работы',
      startDate: '2026-12-01', endDate: '2027-02-28', rate: 1, comment,
    },
    position: { left: 0, width: 300 }, row: 0,
  }
}

describe('monthly/weekly LoadingBarButton for «Прочие работы»', () => {
  it('shows the object from the comment on the bar', () => {
    const { container } = render(<TooltipProvider><LoadingBarButton bar={makeBar(OTHER_WORKS_PROJECT_ID, 'Перспектива 1: СибТехПроект')} /></TooltipProvider>)
    expect(screen.getByRole('button')).toHaveTextContent('Перспектива 1: СибТехПроект')
    expect(container.textContent).not.toContain('Прочие работы')
  })

  it('keeps «Прочие работы» on the bar without a comment', () => {
    render(<TooltipProvider><LoadingBarButton bar={makeBar(OTHER_WORKS_PROJECT_ID)} /></TooltipProvider>)
    expect(screen.getByRole('button')).toHaveTextContent('Прочие работы')
  })
})
