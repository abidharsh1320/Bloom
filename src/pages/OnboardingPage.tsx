import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarHeart,
  Check,
  Droplets,
  EyeOff,
  HeartHandshake,
  Moon,
  MoonStar,
  NotebookPen,
  ShieldCheck,
  Smile,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Monitor,
  Activity,
} from 'lucide-react'
import { BloomMark } from '../components/Brand'
import { Button, Field, InfoNote, Toggle } from '../components/ui'
import { useApp } from '../context/AppContext'
import {
  DEFAULT_MODULES,
  type DashboardWidget,
  type ModuleSettings,
  type ThemeMode,
  type WellnessGoals,
} from '../types/models'
import { APP_TAGLINE, MODULE_LABELS } from '../utils/constants'

const FOCUS_OPTIONS: { id: string; label: string; icon: typeof UtensilsCrossed; module: keyof ModuleSettings; widget: DashboardWidget }[] = [
  { id: 'nourish', label: 'Nourish well', icon: UtensilsCrossed, module: 'nutrition', widget: 'nutrition' },
  { id: 'move', label: 'Move gently', icon: Activity, module: 'activity', widget: 'activity' },
  { id: 'water', label: 'Stay hydrated', icon: Droplets, module: 'hydration', widget: 'hydration' },
  { id: 'rest', label: 'Rest deeply', icon: MoonStar, module: 'sleep', widget: 'sleep' },
  { id: 'mood', label: 'Understand my moods', icon: Smile, module: 'mood', widget: 'mood' },
  { id: 'habits', label: 'Build routines', icon: HeartHandshake, module: 'habits', widget: 'habits' },
  { id: 'reflect', label: 'Reflect & journal', icon: NotebookPen, module: 'journal', widget: 'journal' },
  { id: 'observe', label: 'Notice personal patterns', icon: Sparkles, module: 'wellness', widget: 'observations' },
]

const THEMES: { value: ThemeMode; label: string; icon: typeof Sun; description: string }[] = [
  { value: 'light', label: 'Light', icon: Sun, description: 'Warm cream and soft lavender' },
  { value: 'dark', label: 'Dark', icon: Moon, description: 'Calm plum evenings' },
  { value: 'system', label: 'System', icon: Monitor, description: 'Follows your device' },
]

const ALL_WIDGETS: DashboardWidget[] = [
  'habits',
  'nutrition',
  'hydration',
  'activity',
  'sleep',
  'mood',
  'weekly',
  'insights',
  'journal',
  'observations',
]

export function OnboardingPage() {
  const { settings, updateSettings } = useApp()
  const [step, setStep] = useState(0)
  const [displayName, setDisplayName] = useState(settings?.displayName ?? '')
  const [focus, setFocus] = useState<string[]>(['nourish', 'move', 'water', 'rest', 'habits'])
  const [theme, setTheme] = useState<ThemeMode>(settings?.theme ?? 'light')
  const [wellnessOn, setWellnessOn] = useState(true)
  const [calendarOn, setCalendarOn] = useState(false)
  const [appointmentsOn, setAppointmentsOn] = useState(true)
  const [discreet, setDiscreet] = useState(false)
  const [goals, setGoals] = useState<WellnessGoals>({
    waterMl: 2000,
    proteinG: 60,
    fibreG: 25,
    activityMin: 30,
    sleepHours: 8,
    habitsPerDay: 3,
  })
  const [saving, setSaving] = useState(false)

  const toggleFocus = (id: string) => {
    setFocus((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  const finish = async () => {
    setSaving(true)
    try {
      const modules: ModuleSettings = {
        ...DEFAULT_MODULES,
        wellness: wellnessOn,
        calendar: calendarOn,
        appointments: appointmentsOn,
      }
      const prioritized = FOCUS_OPTIONS.filter((option) => focus.includes(option.id)).map(
        (option) => option.widget,
      )
      const widgets = [
        ...prioritized,
        ...ALL_WIDGETS.filter((widget) => !prioritized.includes(widget)),
      ].filter((widget) => {
        if (widget === 'observations') return modules.wellness && !discreet
        if (widget === 'nutrition') return modules.nutrition
        if (widget === 'activity') return modules.activity
        if (widget === 'hydration') return modules.hydration
        if (widget === 'sleep') return modules.sleep
        if (widget === 'mood') return modules.mood
        if (widget === 'habits') return modules.habits
        if (widget === 'journal') return modules.journal
        if (widget === 'insights') return modules.insights
        return true
      })
      await updateSettings({
        displayName: displayName.trim(),
        onboarded: true,
        theme,
        modules,
        dashboardWidgets: widgets,
        goals,
        sensitiveHidden: discreet,
      })
    } finally {
      setSaving(false)
    }
  }

  const stepTitles = useMemo(
    () => ['Welcome to Bloom', 'Make yourself at home', 'Your space, your way', 'A few gentle intentions'],
    [],
  )

  return (
    <div className="relative min-h-svh overflow-hidden bg-[var(--bg)]">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-lavender-200/50 blur-3xl dark:bg-lavender-800/20" />
        <div className="absolute -bottom-40 -left-24 h-[26rem] w-[26rem] rounded-full bg-blush-200/45 blur-3xl dark:bg-blush-900/20" />
        <div className="absolute left-1/2 top-1/3 h-72 w-72 rounded-full bg-sage-200/30 blur-3xl dark:bg-sage-900/20" />
      </div>

      <div className="relative mx-auto grid min-h-svh max-w-7xl lg:grid-cols-[1.02fr_1fr]">
        {/* Story panel */}
        <section className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex xl:p-14">
          <div className="flex items-center gap-3">
            <BloomMark size={44} />
            <div>
              <p className="font-display text-3xl font-semibold tracking-tight">Bloom</p>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Wellness companion</p>
            </div>
          </div>

          <div className="relative my-8 max-w-lg">
            <div className="relative mx-auto aspect-square w-full max-w-[390px]">
              <div className="absolute inset-6 animate-fade-in rounded-full border border-lavender-200/70 bg-white/45 backdrop-blur-sm dark:border-lavender-800/50 dark:bg-white/5" />
              <div className="absolute inset-16 animate-fade-in rounded-full border border-blush-200/70 bg-white/50 backdrop-blur-sm dark:border-blush-800/40 dark:bg-white/5" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="animate-float">
                  <BloomMark size={170} />
                </div>
              </div>
              {[
                { icon: Droplets, className: 'left-5 top-12 bg-sky-100 text-sky-600 dark:bg-sky-900/50 dark:text-sky-200', delay: '0s' },
                { icon: UtensilsCrossed, className: 'right-4 top-20 bg-sage-100 text-sage-700 dark:bg-sage-900/50 dark:text-sage-200', delay: '.8s' },
                { icon: MoonStar, className: 'bottom-16 left-8 bg-lavender-100 text-lavender-700 dark:bg-lavender-900/50 dark:text-lavender-200', delay: '1.4s' },
                { icon: Smile, className: 'bottom-10 right-8 bg-blush-100 text-blush-700 dark:bg-blush-900/50 dark:text-blush-200', delay: '.4s' },
              ].map((item, index) => (
                <span
                  key={index}
                  className={`absolute flex h-12 w-12 animate-float items-center justify-center rounded-2xl shadow-soft ${item.className}`}
                  style={{ animationDelay: item.delay }}
                >
                  <item.icon size={21} />
                </span>
              ))}
            </div>
          </div>

          <div className="max-w-md">
            <p className="font-display text-[2rem] font-medium leading-[1.15] tracking-tight xl:text-[2.4rem]">
              Small steps.
              <br />
              Consistent care.
              <br />
              <span className="text-primary-app">Your journey.</span>
            </p>
            <p className="mt-4 text-sm leading-relaxed text-soft">
              A quiet place to notice your everyday habits, understand your patterns, and celebrate
              progress that is entirely your own.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="chip"><ShieldCheck size={13} /> Stays on your device</span>
              <span className="chip"><CalendarHeart size={13} /> Works offline</span>
              <span className="chip"><HeartHandshake size={13} /> No judgement, ever</span>
            </div>
          </div>
        </section>

        {/* Form panel */}
        <section className="flex min-h-svh flex-col bg-surface/70 backdrop-blur-xl lg:border-l lg:border-app lg:bg-surface/60">
          <div className="flex items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7 lg:px-10">
            <div className="flex items-center gap-2 lg:hidden">
              <BloomMark size={32} />
              <span className="font-display text-2xl font-semibold">Bloom</span>
            </div>
            <div className="hidden lg:block" />
            <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of 4`}>
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    index === step ? 'w-7 bg-lavender-500' : index < step ? 'w-3 bg-lavender-300' : 'w-3 bg-surface-3'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-1 items-center px-5 py-8 sm:px-8 lg:px-10 xl:px-14">
            <div key={step} className="w-full animate-fade-up">
              {step === 0 && (
                <div>
                  <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary-app lg:hidden">
                    <BloomMark size={30} />
                  </span>
                  <p className="eyebrow mb-3">A warm welcome</p>
                  <h1 className="font-display text-[2.15rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
                    Hello, and welcome to <span className="text-primary-app">Bloom</span>.
                  </h1>
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-soft">
                    This is your personal wellness companion — a calm space for your meals, movement,
                    rest, moods, routines and reflections. Nothing here is a test. You can begin
                    anywhere, and change things as you grow.
                  </p>

                  <div className="mt-7 grid gap-3 sm:grid-cols-2">
                    {[
                      { icon: ShieldCheck, title: 'Private by default', text: 'Your records stay in this browser. No account, no cloud, no tracking.' },
                      { icon: Sparkles, title: 'Only your real data', text: 'Bloom never invents stats or fills in days you did not record.' },
                      { icon: HeartHandshake, title: 'Consistency over perfection', text: 'Rest days are part of the routine. Missing a day is simply part of life.' },
                      { icon: EyeOff, title: 'Discreet when you need', text: 'Sensitive modules can be hidden completely from navigation and dashboard.' },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl border border-app bg-surface p-4">
                        <span className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
                          <item.icon size={17} />
                        </span>
                        <p className="text-sm font-semibold">{item.title}</p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{item.text}</p>
                      </div>
                    ))}
                  </div>

                  <InfoNote tone="neutral" className="mt-5">
                    {APP_TAGLINE} Bloom is a lifestyle journal, not a medical service. Nutrition values
                    and cycle dates shown anywhere in the app are estimates.
                  </InfoNote>
                </div>
              )}

              {step === 1 && (
                <div>
                  <p className="eyebrow mb-3">Step two</p>
                  <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                    Make yourself at home.
                  </h1>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-soft">
                    A name for your greetings, and the areas you would most like to pay attention to.
                    You can explore everything else later.
                  </p>

                  <Field
                    label="What should Bloom call you?"
                    optional
                    hint="Only used for greetings on this device."
                    className="mt-6 max-w-md"
                  >
                    <input
                      className="input"
                      placeholder="Your name or nickname"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={40}
                      autoFocus
                    />
                  </Field>

                  <div className="mt-6">
                    <p className="label">What would you like to make space for?</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {FOCUS_OPTIONS.map((option) => {
                        const active = focus.includes(option.id)
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => toggleFocus(option.id)}
                            aria-pressed={active}
                            className={`focus-ring relative flex flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition-all ${
                              active
                                ? 'border-lavender-400 bg-primary-soft shadow-soft'
                                : 'border-app bg-surface hover:border-lavender-300'
                            }`}
                          >
                            {active && (
                              <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-lavender-500 text-white">
                                <Check size={11} strokeWidth={3} />
                              </span>
                            )}
                            <option.icon size={19} className={active ? 'text-primary-app' : 'text-muted'} />
                            <span className="text-xs font-semibold leading-snug text-app">{option.label}</span>
                          </button>
                        )
                      })}
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-muted">
                      These shape the order of your dashboard. Every module remains available in the menu.
                    </p>
                  </div>

                  <div className="mt-6">
                    <p className="label">Choose your mood</p>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {THEMES.map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => {
                            setTheme(item.value)
                            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
                            document.documentElement.classList.toggle(
                              'dark',
                              item.value === 'dark' || (item.value === 'system' && prefersDark),
                            )
                          }}
                          className={`focus-ring flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                            theme === item.value
                              ? 'border-lavender-400 bg-primary-soft'
                              : 'border-app bg-surface hover:border-lavender-300'
                          }`}
                        >
                          <item.icon size={17} className="mt-0.5 shrink-0 text-primary-app" />
                          <span>
                            <span className="block text-xs font-semibold">{item.label}</span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-muted">{item.description}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div>
                  <p className="eyebrow mb-3">Step three</p>
                  <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                    Your space, your way.
                  </h1>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-soft">
                    Every module is optional. You can switch any of these on or off later in Settings.
                  </p>

                  <div className="mt-6 space-y-3">
                    <div className="rounded-2xl border border-app bg-surface p-4">
                      <Toggle
                        checked={wellnessOn}
                        onChange={setWellnessOn}
                        label="Personal observations"
                        description={MODULE_LABELS.wellness.description + '. Notice skin, hair, bloating, fatigue and more — without labels or judgements.'}
                      />
                    </div>
                    <div className="rounded-2xl border border-app bg-surface p-4">
                      <Toggle
                        checked={calendarOn}
                        onChange={setCalendarOn}
                        label="Personal calendar"
                        description="An optional, discreet space for cycle dates, flow and symptoms. Hidden by default."
                      />
                    </div>
                    <div className="rounded-2xl border border-app bg-surface p-4">
                      <Toggle
                        checked={appointmentsOn}
                        onChange={setAppointmentsOn}
                        label="Appointment notes"
                        description="Organise your own questions and observations before a professional consultation."
                      />
                    </div>
                    <div className="rounded-2xl border border-dashed border-app bg-surface-2 p-4">
                      <Toggle
                        checked={discreet}
                        onChange={setDiscreet}
                        label="Discreet mode"
                        description="Hide personal observations, the personal calendar and appointment notes from the menu and dashboard. You can unhide them in Settings anytime."
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <p className="eyebrow mb-3">Last step</p>
                  <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                    A few gentle intentions.
                  </h1>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-soft">
                    These are simply personal reference points to notice your own trends. They are not
                    medical targets, and you can change or ignore them anytime.
                  </p>

                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <GoalInput
                      label="Hydration goal"
                      value={goals.waterMl}
                      unit="ml / day"
                      step={50}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, waterMl: value }))}
                    />
                    <GoalInput
                      label="Movement goal"
                      value={goals.activityMin}
                      unit="min / day"
                      step={5}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, activityMin: value }))}
                    />
                    <GoalInput
                      label="Protein reference"
                      value={goals.proteinG}
                      unit="g / day"
                      step={5}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, proteinG: value }))}
                    />
                    <GoalInput
                      label="Fibre reference"
                      value={goals.fibreG}
                      unit="g / day"
                      step={1}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, fibreG: value }))}
                    />
                    <GoalInput
                      label="Sleep reference"
                      value={goals.sleepHours}
                      unit="hours / night"
                      step={0.5}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, sleepHours: value }))}
                    />
                    <GoalInput
                      label="Habits per day"
                      value={goals.habitsPerDay}
                      unit="check-ins"
                      step={1}
                      min={0}
                      onChange={(value) => setGoals((current) => ({ ...current, habitsPerDay: value }))}
                    />
                  </div>

                  <InfoNote tone="sage" className="mt-5">
                    There is no streak to keep perfectly and no score to chase. Bloom will only reflect
                    what you choose to record. You are welcome to start with a single check-in today.
                  </InfoNote>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-app bg-surface/70 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-10 xl:px-14">
            {step > 0 ? (
              <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep((value) => value - 1)}>
                Back
              </Button>
            ) : (
              <span className="text-xs text-muted">{stepTitles[step]}</span>
            )}
            {step < 3 ? (
              <Button onClick={() => setStep((value) => value + 1)}>
                {step === 0 ? 'Begin gently' : 'Continue'} <ArrowRight size={16} />
              </Button>
            ) : (
              <Button onClick={() => void finish()} loading={saving} icon={Check}>
                Enter Bloom
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function GoalInput({
  label,
  value,
  unit,
  step,
  min,
  onChange,
}: {
  label: string
  value: number
  unit: string
  step: number
  min: number
  onChange: (value: number) => void
}) {
  return (
    <div className="rounded-2xl border border-app bg-surface p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-soft">{label}</span>
        <span className="text-[11px] text-muted">{unit}</span>
      </div>
      <input
        className="input"
        type="number"
        min={min}
        step={step}
        value={value}
        onChange={(event) => onChange(Math.max(min, Number(event.target.value) || 0))}
        aria-label={label}
      />
    </div>
  )
}
