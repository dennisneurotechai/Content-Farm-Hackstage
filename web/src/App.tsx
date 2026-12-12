import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Shell from './components/Shell'
import { NotifyProvider } from './lib/notify'
import Login from './pages/Login'
import BriefNou from './pages/BriefNou'
import Briefuri from './pages/Briefuri'
import Clipuri from './pages/Clipuri'
import Storyboard from './pages/Storyboard'
import Clip from './pages/Clip'
import Avatare from './pages/Avatare'
import AvatarNou from './pages/AvatarNou'
import AvatarFisa from './pages/AvatarFisa'
import Cifre from './pages/Cifre'
import Joburi from './pages/Joburi'
import Job from './pages/Job'
import Setari from './pages/Setari'
import Trenduri from './pages/Trenduri'
import Clipping from './pages/Clipping'
import Scurtmetraj from './pages/Scurtmetraj'
import Documentare from './pages/Documentare'
import BriefDetalii from './pages/BriefDetalii'

// Toate rutele cer login: RLS deschide datele doar pentru `authenticated`.
export default function App() {
  const { session, loading } = useAuth()

  if (loading) return null
  if (!session) return <Login />

  return (
    <Routes>
      <Route element={<NotifyProvider><Shell /></NotifyProvider>}>
        <Route index element={<Navigate to="/briefuri" replace />} />
        <Route path="/briefuri" element={<Briefuri />} />
        <Route path="/briefuri/nou" element={<BriefNou />} />
        <Route path="/briefuri/:id" element={<Storyboard />} />
        <Route path="/briefuri/:id/detalii" element={<BriefDetalii />} />
        <Route path="/clipuri" element={<Clipuri />} />
        <Route path="/clipuri/:id" element={<Clip />} />
        <Route path="/avatare" element={<Avatare />} />
        <Route path="/avatare/nou" element={<AvatarNou />} />
        <Route path="/avatare/:id" element={<AvatarFisa />} />
        <Route path="/cifre" element={<Cifre />} />
        <Route path="/joburi" element={<Joburi />} />
        <Route path="/joburi/:id" element={<Job />} />
        <Route path="/setari" element={<Setari />} />
        <Route path="/documentare" element={<Documentare />} />
        <Route path="/trenduri" element={<Trenduri />} />
        <Route path="/clipping" element={<Clipping />} />
        <Route path="/scurtmetraj" element={<Scurtmetraj />} />
        <Route path="*" element={<Navigate to="/briefuri" replace />} />
      </Route>
    </Routes>
  )
}
