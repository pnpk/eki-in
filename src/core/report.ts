import { SLOTS, type SlotId } from './clock'
import { score, type DayState } from './day'
import type { Outcome } from './tasks/types'
import { STAR_THRESHOLDS } from './tuning'

export type DayReport = {
  total: number
  stars: 1 | 2 | 3
  bySlot: { slot: SlotId; label: string; handled: number; failed: number; points: number }[]
  rush: { ok: number; failed: number; delaySec: number }
  pass: { issued: number; wrong: number; left: number }
  guide: { answered: number; wrong: number; left: number }
  /** 1日の終わりに残っていた仕事の数（outcome は付かない）。 */
  unhandledAtClose: number
  /** 失敗の label を、多い順に最大 3 つ（例: 'ドアに挟まった ×2'）。 */
  highlights: string[]
}

const PASS_WRONG_LABEL = '定期券の内容を間違えた'
const PASS_LEFT_LABEL = '待たせて帰ってしまった'
const GUIDE_WRONG_LABEL = '違う道を教えてしまった'
const GUIDE_LEFT_LABEL = '声をかけられずに行ってしまった'

const count = (xs: Outcome[], f: (o: Outcome) => boolean) => xs.filter(f).length

function starsFor(total: number): 1 | 2 | 3 {
  if (total >= STAR_THRESHOLDS[1]) return 3
  if (total >= STAR_THRESHOLDS[0]) return 2
  return 1
}

function highlightsOf(outcomes: Outcome[]): string[] {
  const counts = new Map<string, number>()
  for (const o of outcomes) if (!o.success) counts.set(o.label, (counts.get(o.label) ?? 0) + 1)
  // Map は最初に出た順を保つので、同数なら先に起きた失敗が前に来る
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, n]) => `${label} ×${n}`)
}

export function buildReport(s: DayState): DayReport {
  const all = s.outcomes
  const of = (kind: Outcome['kind']) => all.filter((o) => o.kind === kind)
  const rush = of('rush')
  const pass = of('pass')
  const guide = of('guide')
  const total = score(s)

  return {
    total,
    stars: starsFor(total),
    bySlot: SLOTS.map(({ id, label }) => {
      const inSlot = all.filter((o) => o.slot === id)
      return {
        slot: id,
        label,
        handled: count(inSlot, (o) => o.success),
        failed: count(inSlot, (o) => !o.success),
        points: inSlot.reduce((sum, o) => sum + o.points, 0),
      }
    }),
    rush: {
      ok: count(rush, (o) => o.success),
      failed: count(rush, (o) => !o.success),
      delaySec: rush.reduce((sum, o) => sum + (o.delaySec ?? 0), 0),
    },
    pass: {
      issued: count(pass, (o) => o.success),
      wrong: count(pass, (o) => o.label === PASS_WRONG_LABEL),
      left: count(pass, (o) => o.label === PASS_LEFT_LABEL),
    },
    guide: {
      answered: count(guide, (o) => o.success),
      wrong: count(guide, (o) => o.label === GUIDE_WRONG_LABEL),
      left: count(guide, (o) => o.label === GUIDE_LEFT_LABEL),
    },
    unhandledAtClose: s.rushTasks.length + s.passQueue.waiting.length + s.guideTasks.length,
    highlights: highlightsOf(all),
  }
}
