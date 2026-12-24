import React, { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { domAnimation, LazyMotion, MotionConfig } from 'framer-motion'
import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import '@fontsource/noto-sans-telugu/telugu-400.css'
import '@fontsource/noto-sans-telugu/telugu-600.css'
import '@fontsource/noto-sans-telugu/telugu-700.css'
import { LanguageProvider } from './lib/language'
import { DirectoryProvider } from './lib/directory'
import { Footer, Header, MobileBottomNav, Pending, MissingPage, WelcomeInvite } from './components/Shell'
import Business from './pages/Business'
import Home from './pages/Home'
import './styles.css'

const Portal = lazy(() => import('./pages/Portal'))
const Register = lazy(() => import('./pages/Register'))

function NavigationScroll() {
  const { pathname, hash, key } = useLocation()
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (hash) {
        const target = document.getElementById(hash.slice(1))
        if (target) {
          target.scrollIntoView()
          return
        }
      }
      window.scrollTo(0, 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash, key])
  return null
}

function App() {
  const [welcomeOpen, setWelcomeOpen] = useState(() => window.location.pathname === '/')
  return <MotionConfig reducedMotion="user">
    <LazyMotion features={domAnimation} strict>
      <LanguageProvider>
        <DirectoryProvider>
          <BrowserRouter>
            <WelcomeInvite open={welcomeOpen} onClose={() => setWelcomeOpen(false)} />
            <NavigationScroll />
            <Header />
            <Suspense fallback={<main id="main" className="container internal-page"><Pending /></main>}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/business/:id" element={<Business />} />
                <Route path="/register" element={<Register />} />
                <Route path="/owner/register" element={<Register />} />
                <Route path="/owner" element={<Portal key="owner" type="owner" />} />
                <Route path="/admin" element={<Portal key="admin" type="admin" />} />
                <Route path="/account" element={<Portal key="account" type="account" />} />
                <Route path="*" element={<MissingPage />} />
              </Routes>
            </Suspense>
            <Footer />
            <MobileBottomNav />
          </BrowserRouter>
        </DirectoryProvider>
      </LanguageProvider>
    </LazyMotion>
  </MotionConfig>
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)
