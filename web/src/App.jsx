import { useEffect } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { getToken } from './auth/token'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import HomePage from './pages/HomePage'
import RecordsPage from './pages/RecordsPage'
import VisitsPage from './pages/VisitsPage'
import JournalPage from './pages/JournalPage'
import MapPage from './pages/MapPage'
import AddVisitPage from './pages/AddVisitPage'
import VisitDetailPage from './pages/VisitDetailPage'
import TripsPage from './pages/TripsPage'
import TripDetailPage from './pages/TripDetailPage'
import TripAlbumPage from './pages/TripAlbumPage'
import JournalEditorPage from './pages/JournalEditorPage'
import TravelogueEditorPage from './pages/TravelogueEditorPage'
import ProfilePage from './pages/ProfilePage'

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
      <Route path="/" element={<Guarded><HomePage /></Guarded>} />
      <Route path="/records" element={<Guarded><RecordsPage /></Guarded>} />
      <Route path="/map" element={<Guarded><MapPage /></Guarded>} />
      <Route path="/visits" element={<Guarded><VisitsPage /></Guarded>} />
      <Route path="/visits/new" element={<Guarded><AddVisitPage /></Guarded>} />
      <Route path="/visits/:id" element={<Guarded><VisitDetailPage /></Guarded>} />
      <Route path="/trips" element={<Guarded><TripsPage /></Guarded>} />
      <Route path="/trips/:id/album" element={<Guarded><TripAlbumPage /></Guarded>} />
      <Route path="/trips/:id" element={<Guarded><TripDetailPage /></Guarded>} />
      <Route path="/journal" element={<Guarded><JournalPage /></Guarded>} />
      <Route path="/journal/new" element={<Guarded><JournalEditorPage /></Guarded>} />
      <Route path="/journal/travel/new" element={<Guarded><TravelogueEditorPage /></Guarded>} />
      <Route path="/journal/travel/:id" element={<Guarded><TravelogueEditorPage /></Guarded>} />
      <Route path="/journal/:id" element={<Guarded><JournalEditorPage /></Guarded>} />
      <Route path="/profile" element={<Guarded><ProfilePage /></Guarded>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
