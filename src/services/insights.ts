import { format } from 'date-fns'
import { db } from '../database/db'
import {
  getObservationTrends,
  getPeriodSummary,
  type PeriodSummary,
} from './analytics'
import {
  getPreviousPeriodRange,
  getRange,
  toDateKey,
  type DateRange,
} from '../utils/dates'
import { habitStreak } from '../utils/habits'
import type { Settings } from '../types/models'

export type InsightCategory =
  | 'sleep'
  | 'hydration'
  | 'activity'
  | 'nutrition'
  | 'habits'
  | 'mood'
  | 'observations'
  | 'consistency'
  | 'journal'
  | 'welcome'

export interface Insight {
  id: string
  category: InsightCategory
  title: string
  body: string
  tone: 'positive' | 'neutral' | 'reflective'
}

export type InsightPeriod = 'day' | 'week' | 'month' | 'year'

const percent = (value: number) => `${Math.round(value)}%`

function trendPhrase(current: number, previous: number, label: string): string | null {
  if (previous <= 0 || current <= 0) return null
  const change = ((current - previous) / previous) * 100
  if (Math.abs(change) < 8) return `Your ${label} stayed fairly steady compared with the previous period.`
  if (change > 0) return `Your ${label} was about ${percent(change)} higher than the previous period.`
  return `Your ${label} was about ${percent(Math.abs(change))} lower than the previous period. This is simply a record of change, not a judgement.`
}

function summaryInsights(
  current: PeriodSummary,
  previous: PeriodSummary,
  range: DateRange,
  period: InsightPeriod,
): Insight[] {
  const insights: Insight[] = []
  const periodWord =
    period === 'day' ? 'today' : period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'this year'

  if (current.activeDays === 0) {
    return [
      {
        id: 'welcome-empty',
        category: 'welcome',
        title: 'Your story begins with one small note',
        body: `There are no records for ${range.label} yet. Add a meal, a glass of water, a walk, or a one-line reflection whenever it feels useful. There is no perfect way to begin.`,
        tone: 'reflective',
      },
    ]
  }

  insights.push({
    id: 'active-days',
    category: 'consistency',
    title: `You checked in on ${current.activeDays} ${current.activeDays === 1 ? 'day' : 'days'} ${periodWord}`,
    body:
      current.daysInRange > 0
        ? `That is ${percent((current.activeDays / current.daysInRange) * 100)} of the days in this period. Every check-in is a small act of attention, and missing days is part of a real life.`
        : 'Every check-in is a small act of attention.',
    tone: 'positive',
  })

  if (current.sleepDays >= 3) {
    if (
      current.sleepConsistency !== null &&
      previous.sleepConsistency !== null &&
      current.sleepDays >= 3 &&
      previous.sleepDays >= 3
    ) {
      const difference = current.sleepConsistency - previous.sleepConsistency
      if (difference >= 8) {
        insights.push({
          id: 'sleep-consistency-up',
          category: 'sleep',
          title: 'Your sleep timing found a steadier rhythm',
          body: `Your bedtime consistency score is ${current.sleepConsistency}/100, up from ${previous.sleepConsistency}/100 in the previous period. Steadier timing can be a gentle anchor, even when the number of hours varies.`,
          tone: 'positive',
        })
      } else if (difference <= -8) {
        insights.push({
          id: 'sleep-consistency-down',
          category: 'sleep',
          title: 'Your sleep timing varied a little more',
          body: `Your bedtime consistency score is ${current.sleepConsistency}/100, compared with ${previous.sleepConsistency}/100 previously. No action is required — this is just a pattern you may want to notice.`,
          tone: 'neutral',
        })
      }
    }
    if (current.sleepAverageMin !== null) {
      const hours = current.sleepAverageMin / 60
      insights.push({
        id: 'sleep-average',
        category: 'sleep',
        title: `You recorded sleep on ${current.sleepDays} ${current.sleepDays === 1 ? 'night' : 'nights'}`,
        body: `Across those records, sleep averaged ${hours.toFixed(1)} hours. Sleep needs vary from person to person; this is your recorded average, not a target.`,
        tone: 'neutral',
      })
    }
  }

  if (current.waterDays >= 2 && previous.waterDays >= 2) {
    const phrase = trendPhrase(current.waterDays, previous.waterDays, 'hydration tracking')
    if (phrase) {
      insights.push({
        id: 'hydration-consistency',
        category: 'hydration',
        title: 'Hydration tracking in focus',
        body: `${phrase} You logged water on ${current.waterDays} days, with an average of ${Math.round((current.waterAverageMl ?? 0) / 50) * 50} ml on those days.`,
        tone: 'positive',
      })
    }
  } else if (current.waterDays >= 3) {
    insights.push({
      id: 'hydration-days',
      category: 'hydration',
      title: `Water logged on ${current.waterDays} days`,
      body: `You recorded ${(current.waterMl / 1000).toFixed(1)} L in total across those days. Your hydration goal is personal and can be adjusted whenever your needs change.`,
      tone: 'neutral',
    })
  }

  if (current.activityDays > 0) {
    const phrase =
      previous.activityDays > 0
        ? trendPhrase(current.activityDays, previous.activityDays, 'movement days')
        : null
    insights.push({
      id: 'activity-days',
      category: 'activity',
      title: `You recorded movement on ${current.activityDays} ${current.activityDays === 1 ? 'day' : 'days'}`,
      body: `${phrase ? `${phrase} ` : ''}Your sessions added up to ${Math.round(current.activityMinutes)} minutes ${periodWord}. Gentle, sustainable movement counts.`,
      tone: 'positive',
    })
  }

  if (current.moodDays >= 3 && current.moodAverage !== null) {
    insights.push({
      id: 'mood-checkins',
      category: 'mood',
      title: `${current.moodDays} emotional check-ins ${periodWord}`,
      body: `Your average happiness rating was ${current.moodAverage.toFixed(1)} out of 5. These are your own reflections, not a clinical measure. Naming how you feel is a form of care.`,
      tone: 'reflective',
    })
  }

  if (current.habitCompletion !== null && current.habitCompletions > 0) {
    const phrase =
      previous.habitCompletion !== null
        ? trendPhrase(current.habitCompletion, previous.habitCompletion, 'habit completion')
        : null
    insights.push({
      id: 'habit-completion',
      category: 'habits',
      title: `Habit completion: ${percent(current.habitCompletion)}`,
      body: `${phrase ? `${phrase} ` : ''}You completed ${current.habitCompletions} habit ${current.habitCompletions === 1 ? 'check-in' : 'check-ins'} ${periodWord}. Rest days are included in your routine, not treated as failure.`,
      tone: 'positive',
    })
  }

  if (current.nutritionDays >= 3) {
    const avgProtein = current.nutrition.protein / current.nutritionDays
    insights.push({
      id: 'nutrition-consistency',
      category: 'nutrition',
      title: `Meals recorded on ${current.nutritionDays} days`,
      body: `On recorded days, protein averaged about ${Math.round(avgProtein)} g and fibre about ${Math.round(current.nutrition.fibre / current.nutritionDays)} g. Nutrition values are estimates and can vary by recipe, portion and brand.`,
      tone: 'neutral',
    })
  }

  if (current.journalCount + current.reflectionsCount >= 3) {
    insights.push({
      id: 'journal-reflection',
      category: 'journal',
      title: 'You made space for reflection',
      body: `${current.journalCount + current.reflectionsCount} written reflections were saved ${periodWord}. Putting thoughts into words can help patterns become clearer over time.`,
      tone: 'positive',
    })
  }

  return insights
}

export async function generateInsights(
  settings: Settings,
  period: InsightPeriod,
): Promise<Insight[]> {
  if (!settings.insightsEnabled) return []

  const rangeKey = period === 'day' ? 'week' : period
  const range = getRange(rangeKey, new Date(), settings.weekStartsOn)
  const previousRange = getPreviousPeriodRange(range)

  const [current, previous, observations, habits, habitLogs] = await Promise.all([
    getPeriodSummary(range),
    getPeriodSummary(previousRange),
    getObservationTrends(toDateKey(range.start), toDateKey(range.end)),
    db.habits.filter((habit) => !habit.archived).toArray(),
    db.habitLogs
      .where('date')
      .between(toDateKey(new Date(Date.now() - 90 * 86400000)), toDateKey(new Date()), true, true)
      .toArray(),
  ])

  const insights = summaryInsights(current, previous, range, period)

  const streaks = habits
    .map((habit) => ({ habit, streak: habitStreak(habit, habitLogs) }))
    .filter((entry) => entry.streak >= 3)
    .sort((a, b) => b.streak - a.streak)

  if (streaks.length > 0) {
    const top = streaks[0]
    insights.push({
      id: `streak-${top.habit.id}`,
      category: 'habits',
      title: `${top.habit.emoji} ${top.habit.name}: ${top.streak} day rhythm`,
      body: `You have checked in with this habit for ${top.streak} consecutive scheduled days. If a day is missed, the rhythm can simply begin again.`,
      tone: 'positive',
    })
  }

  const recurring = observations.filter((trend) => trend.count >= 3).slice(0, 2)
  for (const trend of recurring) {
    insights.push({
      id: `observation-${trend.category.id}`,
      category: 'observations',
      title: `${trend.category.name} appeared ${trend.count} times`,
      body: `You noted this observation on ${trend.count} occasions in ${range.label}, with an average intensity of ${trend.averageIntensity?.toFixed(1) ?? '—'} out of 10. Bloom does not interpret what this means. If it concerns you, consider discussing the pattern with a qualified healthcare professional.`,
      tone: 'reflective',
    })
  }

  const activeSleep = current.sleepDays > 0
  const noNewData = current.activeDays === previous.activeDays && current.activeDays === 0
  if (noNewData) {
    return insights.slice(0, 3)
  }

  const ordered = [
    ...insights.filter((insight) => insight.tone === 'positive'),
    ...insights.filter((insight) => insight.tone !== 'positive'),
  ]

  if (!activeSleep && period === 'month') {
    ordered.push({
      id: 'sleep-invite',
      category: 'sleep',
      title: 'A gentle invitation to notice rest',
      body: 'There are no sleep records for this period. If it feels useful, you can log bedtime and wake time to see your own rhythm over time. Missing data simply stays missing.',
      tone: 'reflective',
    })
  }

  return ordered.slice(0, 6)
}

export async function getLatestReflectionPromptData() {
  const today = toDateKey(new Date())
  const reflection = await db.reflections.where('date').equals(today).first()
  const last = await db.reflections.orderBy('date').reverse().first()
  return {
    today,
    reflection: reflection ?? null,
    last: last ?? null,
    dateLabel: format(new Date(), 'd MMMM'),
  }
}
