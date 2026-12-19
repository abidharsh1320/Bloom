import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { AppProvider, useApp } from './context/AppContext'
import { AppLayout } from './components/AppLayout'
import { ModuleGate } from './components/ModuleGate'
import { BloomMark } from './components/Brand'
import { OnboardingPage } from './pages/OnboardingPage'
import { DashboardPage } from './pages/DashboardPage'
import { NutritionPage } from './pages/NutritionPage'
import { HydrationPage } from './pages/HydrationPage'
import { ActivityPage } from './pages/ActivityPage'
import { SleepPage } from './pages/SleepPage'
import { MoodPage } from './pages/MoodPage'
import { JournalPage } from './pages/JournalPage'
import { HabitsPage } from './pages/HabitsPage'
import { ObservationsPage } from './pages/ObservationsPage'
import { CalendarPage } from './pages/CalendarPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { InsightsPage } from './pages/InsightsPage'
import { ReportsPage } from './pages/ReportsPage'
import { AppointmentsPage } from './pages/AppointmentsPage'
import { SettingsPage } from './pages/SettingsPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { MorePage } from './pages/MorePage'
import { NotFoundPage } from './pages/NotFoundPage'

function Splash({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center px-6 text-center">
      <BloomMark size={58} />
      <p className="mt-4 font-display text-3xl font-semibold tracking-tight">Bloom</p>
      <p className="mt-1 text-sm text-muted">Small steps. Consistent care. Your journey.</p>
      {children}
    </div>
  )
}

function AppRoutes() {
  const { settings, ready, error } = useApp()

  if (!ready) {
    return (
      <Splash>
        <div className="mt-6 w-full max-w-xs">
          <div className="skeleton h-2 w-full" />
          <p className="mt-3 text-xs text-muted" role="status">
            Opening your private space…
          </p>
        </div>
      </Splash>
    )
  }

  if (error) {
    return (
      <Splash>
        <div className="card mt-6 max-w-md p-5 text-left">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blush-100 text-blush-700 dark:bg-blush-900/40 dark:text-blush-200">
              <AlertTriangle size={19} />
            </span>
            <div>
              <p className="text-sm font-semibold text-app">Bloom couldn’t open local storage</p>
              <p className="mt-1 text-xs leading-relaxed text-soft">
                This can happen in private browsing windows or when browser storage is blocked. Your existing
                records have not been changed. {error}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn btn-secondary mt-3 px-3.5 py-2 text-xs"
              >
                <RefreshCw size={14} />
                Try again
              </button>
            </div>
          </div>
        </div>
      </Splash>
    )
  }

  if (!settings) {
    return (
      <Splash>
        <div className="mt-6 w-full max-w-xs">
          <div className="skeleton h-2 w-full" />
        </div>
      </Splash>
    )
  }

  // First run: keep the visitor in onboarding until they finish setting up.
  if (!settings.onboarded) {
    return (
      <Routes>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/onboarding" element={<Navigate to="/" replace />} />
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route
          path="nutrition"
          element={
            <ModuleGate module="nutrition">
              <NutritionPage />
            </ModuleGate>
          }
        />
        <Route
          path="hydration"
          element={
            <ModuleGate module="hydration">
              <HydrationPage />
            </ModuleGate>
          }
        />
        <Route
          path="activity"
          element={
            <ModuleGate module="activity">
              <ActivityPage />
            </ModuleGate>
          }
        />
        <Route
          path="sleep"
          element={
            <ModuleGate module="sleep">
              <SleepPage />
            </ModuleGate>
          }
        />
        <Route
          path="mood"
          element={
            <ModuleGate module="mood">
              <MoodPage />
            </ModuleGate>
          }
        />
        <Route
          path="journal"
          element={
            <ModuleGate module="journal">
              <JournalPage />
            </ModuleGate>
          }
        />
        <Route
          path="habits"
          element={
            <ModuleGate module="habits">
              <HabitsPage />
            </ModuleGate>
          }
        />
        <Route
          path="observations"
          element={
            <ModuleGate module="wellness">
              <ObservationsPage />
            </ModuleGate>
          }
        />
        <Route
          path="calendar"
          element={
            <ModuleGate module="calendar">
              <CalendarPage />
            </ModuleGate>
          }
        />
        <Route
          path="analytics"
          element={
            <ModuleGate module="analytics">
              <AnalyticsPage />
            </ModuleGate>
          }
        />
        <Route
          path="insights"
          element={
            <ModuleGate module="insights">
              <InsightsPage />
            </ModuleGate>
          }
        />
        <Route
          path="reports"
          element={
            <ModuleGate module="reports">
              <ReportsPage />
            </ModuleGate>
          }
        />
        <Route
          path="appointments"
          element={
            <ModuleGate module="appointments">
              <AppointmentsPage />
            </ModuleGate>
          }
        />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <AppRoutes />
      </AppProvider>
    </HashRouter>
  )
}
