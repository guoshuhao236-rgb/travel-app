import { useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import AppShell from './components/AppShell'
import { getToken } from './auth/token'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import HomePage from './pages/HomePage'
import RecordsPage from './pages/RecordsPage'
import VisitsPage from './pages/VisitsPage'
import JournalPage from './pages/JournalPage'
import MapPage from './pages/MapPage'
import FootprintWorldPage from './pages/FootprintWorldPage'
import AddVisitPage from './pages/AddVisitPage'
import VisitDetailPage from './pages/VisitDetailPage'
import TripsPage from './pages/TripsPage'
import TripDetailPage from './pages/TripDetailPage'
import TripAlbumPage from './pages/TripAlbumPage'
import JournalEditorPage from './pages/JournalEditorPage'
import TravelogueEditorPage from './pages/TravelogueEditorPage'
import ProfilePage from './pages/ProfilePage'
import ProfileEditPage from './pages/ProfileEditPage'

function RequireAuth({ children }) {
  if (!getToken()) {
    return <Navigate to="/login" replace />
  }
  return children
}

function Guarded({ children }) {
  return <RequireAuth>{children}</RequireAuth>
}

export default function App() {
  const navigate = useNavigate()

  useEffect(() => {
    const onExpired = () => navigate('/login', { replace: true })
    window.addEventListener('auth:expired', onExpired)
    return () => window.removeEventListener('auth:expired', onExpired)
  }, [navigate])

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<Guarded><AppShell /></Guarded>}>
        <Route path="/" element={<HomePage />} />
        <Route path="/records" element={<RecordsPage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/world-map" element={<FootprintWorldPage />} />
        <Route path="/visits" element={<VisitsPage />} />
        <Route path="/visits/new" element={<AddVisitPage />} />
        <Route path="/visits/:id" element={<VisitDetailPage />} />
        <Route path="/trips" element={<TripsPage />} />
        <Route path="/trips/:id/album" element={<TripAlbumPage />} />
        <Route path="/trips/:id" element={<TripDetailPage />} />
        <Route path="/journal" element={<JournalPage />} />
        <Route path="/journal/new" element={<JournalEditorPage />} />
        <Route path="/journal/travel/new" element={<TravelogueEditorPage />} />
        <Route path="/journal/travel/:id" element={<TravelogueEditorPage />} />
        <Route path="/journal/:id" element={<JournalEditorPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/edit" element={<ProfileEditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
