import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Shell from './components/Shell'
import Login from './pages/Login'
import BriefNou from './pages/BriefNou'
import Briefuri from './pages/Briefuri'
import Clipuri from './pages/Clipuri'
import Placeholder from './pages/Placeholder'

// Toate rutele cer login: RLS deschide datele doar pentru `authenticated`.
export default function App() {
  const { session, loading } = useAuth()

  if (loading) return null
  if (!session) return <Login />

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/briefuri" replace />} />
        <Route path="/briefuri" element={<Briefuri />} />
        <Route path="/briefuri/nou" element={<BriefNou />} />
        <Route path="/briefuri/:id" element={<Placeholder title="Storyboard" note="Aprobare pe cadre, cu modelul, rezoluția și costul din route." back={{ to: '/briefuri', label: 'Brief-uri' }} />} />
        <Route path="/clipuri" element={<Clipuri />} />
        <Route path="/clipuri/:id" element={<Placeholder title="Clipul" note="Variante, modificare prin text, aprobă sau respinge, export Premiere." back={{ to: '/clipuri', label: 'Clipuri' }} />} />
        <Route path="/avatare" element={<Placeholder title="Avatare" note="Biblioteca, ghidul pas cu pas, planșele, vocea și acordul." />} />
        <Route path="/cifre" element={<Placeholder title="Cifre" note="Vizualizări, utilizări ale sunetului, clicuri spre bilet, cost pe clip." />} />
        <Route path="*" element={<Navigate to="/briefuri" replace />} />
      </Route>
    </Routes>
  )
}
