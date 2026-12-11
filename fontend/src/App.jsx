import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth } from './context/AuthContext.jsx'

import { BIG_EXERCISES } from './lib/mockData.js'

import PatientLayout from './components/PatientLayout.jsx'
import TherapistLayout from './components/TherapistLayout.jsx'
import GardenGrowth from './components/GardenGrowth.jsx'
import { useFontScale } from './lib/useFontScale.js'

// Patient pages
import Login from './pages/patient/Login.jsx'
import Register from './pages/patient/Register.jsx'
import PrivacyConsent from './pages/patient/PrivacyConsent.jsx'
import OnboardingSelectTherapist from './pages/patient/OnboardingSelectTherapist.jsx'
import OnboardingEmergency from './pages/patient/OnboardingEmergency.jsx'
import Home from './pages/patient/Home.jsx'
import TrainingBig from './pages/patient/TrainingBig.jsx'
import TrainingLoud from './pages/patient/TrainingLoud.jsx'
import SessionBig from './pages/patient/SessionBig.jsx'
import SessionLoud from './pages/patient/SessionLoud.jsx'
import Dashboard from './pages/patient/Dashboard.jsx'
import Village from './pages/patient/Village.jsx'
import Garden from './pages/patient/Garden.jsx'
import Community from './pages/patient/Community.jsx'
import CommunityPost from './pages/patient/CommunityPost.jsx'
import Profile from './pages/patient/Profile.jsx'
import NotificationSettings from './pages/patient/NotificationSettings.jsx'
import EmergencySettings from './pages/patient/EmergencySettings.jsx'
import EmergencyAlert from './pages/patient/EmergencyAlert.jsx'
import Chat from './pages/patient/Chat.jsx'
import GamesHub from './pages/patient/GamesHub.jsx'
import GameRunner from './pages/patient/GameRunner.jsx'
import PunchHub from './pages/patient/PunchHub.jsx'
import PunchPower from './pages/patient/PunchPower.jsx'
import PunchRhythm from './pages/patient/PunchRhythm.jsx'
import PunchDone from './pages/patient/PunchDone.jsx'
import PunchHowTo from './pages/patient/PunchHowTo.jsx'

// Therapist pages
import TherapistLogin from './pages/therapist/TherapistLogin.jsx'
import TherapistRegister from './pages/therapist/TherapistRegister.jsx'
import Patients from './pages/therapist/Patients.jsx'
import PatientDetail from './pages/therapist/PatientDetail.jsx'
import Messages from './pages/therapist/Messages.jsx'
import PunchResults from './pages/therapist/PunchResults.jsx'

// Jump back to the top whenever the route changes — otherwise a long page
// (community feed, garden) keeps the previous scroll position on the next one.
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
    // The patient/therapist shells scroll their own <main>, not the window.
    document.querySelectorAll('main, .h-app').forEach((el) => { el.scrollTop = 0 })
  }, [pathname])
  return null
}

// Key the BIG session by the exercise id so moving to the next exercise (same
// route, different ?exercise=) fully remounts it — resetting reps/pose state.
// With no ?exercise=, start at the first exercise in the training order.
function KeyedBigSession() {
  const [sp] = useSearchParams()
  const exercise = sp.get('exercise') || String(BIG_EXERCISES[0].id)
  return <SessionBig key={`${exercise}:${sp.get('retry') || '0'}`} />
}

// Same for the LOUD session, keyed by step (+retry) so "ฝึกต่อ"/"ทำซ้ำ" start fresh.
function KeyedLoudSession() {
  const [sp] = useSearchParams()
  return <SessionLoud key={`${sp.get('step') || '1'}:${sp.get('retry') || '0'}`} />
}

function RequireAuth({ role, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to={role === 'therapist' ? '/therapist/login' : '/login'} replace />
  if (role && user.role !== role) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const { user } = useAuth()
  const { pathname } = useLocation()

  // Patient's text-size choice (ปกติ / ใหญ่ / ใหญ่มาก) scales the whole page.
  // Not applied to the therapist portal, or to the full-screen live sessions
  // whose camera layout is sized to the screen.
  const { factor } = useFontScale(user?.email)

  // Overall zoom, bumped up ~half a step for readability.
  useEffect(() => {
    const therapist = pathname.startsWith('/therapist')
    const fullscreen = pathname.endsWith('/session') || pathname.startsWith('/games/')
    const base = pathname.startsWith('/games/') ? 1 : therapist ? 1.3 : 1.4
    const scaled = therapist || fullscreen ? base : base * factor
    const zoom = Math.round(scaled * 100) / 100
    document.body.style.zoom = String(zoom)
    document.documentElement.style.setProperty('--app-zoom', String(zoom))
  }, [pathname, factor])

  return (
    <>
      <ScrollToTop />
      <GardenGrowth />
      <Routes>
        {/* Patient auth */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/onboarding/consent" element={<PrivacyConsent />} />
        <Route path="/onboarding/select-therapist" element={<OnboardingSelectTherapist />} />
        <Route path="/onboarding/emergency-contact" element={<OnboardingEmergency />} />

        {/* Patient app (full-screen session routes live outside the sidebar layout) */}
        <Route
          element={
            <RequireAuth role="patient">
              <PatientLayout />
            </RequireAuth>
          }
        >
          <Route path="/home" element={<Home />} />
          <Route path="/games" element={<GamesHub />} />
          <Route path="/training/big" element={<TrainingBig />} />
          <Route path="/training/loud" element={<TrainingLoud />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/village" element={<Village />} />
          <Route path="/garden" element={<Garden />} />
          <Route path="/community" element={<Community />} />
          <Route path="/community/:id" element={<CommunityPost />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings/notifications" element={<NotificationSettings />} />
          <Route path="/settings/emergency" element={<EmergencySettings />} />
          <Route path="/chat" element={<Chat />} />
        </Route>

        {/* Live sessions — full-screen, still auth-guarded */}
        <Route path="/training/big/session" element={<RequireAuth role="patient"><KeyedBigSession /></RequireAuth>} />
        <Route path="/training/loud/session" element={<RequireAuth role="patient"><KeyedLoudSession /></RequireAuth>} />
        <Route path="/games/runner" element={<RequireAuth role="patient"><GameRunner /></RequireAuth>} />
        <Route path="/games/punch" element={<RequireAuth role="patient"><PunchHub /></RequireAuth>} />
        <Route path="/games/punch/power/howto" element={<RequireAuth role="patient"><PunchHowTo game="power" /></RequireAuth>} />
        <Route path="/games/punch/rhythm/howto" element={<RequireAuth role="patient"><PunchHowTo game="rhythm" /></RequireAuth>} />
        <Route path="/games/punch/power" element={<RequireAuth role="patient"><PunchPower /></RequireAuth>} />
        <Route path="/games/punch/rhythm" element={<RequireAuth role="patient"><PunchRhythm /></RequireAuth>} />
        <Route path="/games/punch/done" element={<RequireAuth role="patient"><PunchDone /></RequireAuth>} />
        <Route path="/emergency-alert" element={<RequireAuth role="patient"><EmergencyAlert /></RequireAuth>} />

        {/* Therapist portal */}
        <Route path="/therapist/login" element={<TherapistLogin />} />
        <Route path="/therapist/register" element={<TherapistRegister />} />
        <Route
          element={
            <RequireAuth role="therapist">
              <TherapistLayout />
            </RequireAuth>
          }
        >
          <Route path="/therapist/patients" element={<Patients />} />
          <Route path="/therapist/patients/:id" element={<PatientDetail />} />
          <Route path="/therapist/messages" element={<Messages />} />
          <Route path="/therapist/punch" element={<PunchResults />} />
        </Route>

        {/* Root redirect */}
        <Route
          path="*"
          element={
            <Navigate
              to={user ? (user.role === 'therapist' ? '/therapist/patients' : '/home') : '/login'}
              replace
            />
          }
        />
      </Routes>
    </>
  )
}
