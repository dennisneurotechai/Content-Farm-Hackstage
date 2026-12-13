// Rutele aplicației. Filele din bara de jos (Brief-uri, Clipuri, Trenduri, Avatare) sunt în pachetul de pornire;
// celelalte pagini vin separat, prin lazyPage, și se descarcă în fundal după login (prefetchPages).
import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './lib/auth'
import Shell from './components/Shell'
import { NotifyProvider } from './lib/notify'
import Login from './pages/Login'
import Briefuri from './pages/Briefuri'
import Clipuri from './pages/Clipuri'
import Avatare from './pages/Avatare'
import Trenduri from './pages/Trenduri'

import { lazyPage, prefetchPages } from './lib/lazyPage'
const BriefNou = lazyPage(() => import('./pages/BriefNou'))
const Storyboard = lazyPage(() => import('./pages/Storyboard'))
const Clip = lazyPage(() => import('./pages/Clip'))
const Emisiune = lazyPage(() => import('./pages/Emisiune'))
const Recuzita = lazyPage(() => import('./pages/Recuzita'))
const AvatarNou = lazyPage(() => import('./pages/AvatarNou'))
const AvatarFisa = lazyPage(() => import('./pages/AvatarFisa'))
const Cifre = lazyPage(() => import('./pages/Cifre'))
const Joburi = lazyPage(() => import('./pages/Joburi'))
const Job = lazyPage(() => import('./pages/Job'))
const Setari = lazyPage(() => import('./pages/Setari'))
const Clipping = lazyPage(() => import('./pages/Clipping'))
const Scurtmetraj = lazyPage(() => import('./pages/Scurtmetraj'))
const Documentare = lazyPage(() => import('./pages/Documentare'))
const BriefDetalii = lazyPage(() => import('./pages/BriefDetalii'))

// Toate rutele cer login: RLS deschide datele doar pentru `authenticated`.
export default function App() {
  const { session, loading } = useAuth()
  // După login: paginile separate se descarcă în fundal, ca navigarea să nu aștepte după ele
  useEffect(() => { if (session) prefetchPages() }, [session])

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
        <Route path="/clipuri/emisiune/:id" element={<Emisiune />} />
        <Route path="/clipuri/:id" element={<Clip />} />
        <Route path="/avatare" element={<Avatare />} />
        <Route path="/avatare/nou" element={<AvatarNou />} />
        <Route path="/avatare/:id" element={<AvatarFisa />} />
        <Route path="/recuzita" element={<Recuzita />} />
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
