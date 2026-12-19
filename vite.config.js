import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function isSecretSupabaseKey(key) {
  const trimmed = String(key || '').trim()
  if (!trimmed) return false
  if (trimmed.startsWith('sb_secret_')) return true
  if (trimmed.startsWith('eyJ')) {
    try {
      const part = trimmed.split('.')[1] || ''
      const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
      const payload = JSON.parse(json)
      return payload?.role !== 'anon'
    } catch {
      return true
    }
  }
  return !trimmed.startsWith('sb_publishable_')
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const key = (env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim()
  if (key && isSecretSupabaseKey(key)) {
    throw new Error('Supabase frontend key must be a public publishable or anon key (never service_role / sb_secret_).')
  }
  return { plugins: [react(), tailwindcss()] }
})
