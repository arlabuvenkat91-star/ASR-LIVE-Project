import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Heart, ShieldCheck, Store, UserRound } from 'lucide-react'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import { supabase, unwrap } from '../lib/api'
import { ConnectionBadge, Notice, PasswordInput, Pending, SignOutButton } from '../components/Shell'
import Dashboard from './Dashboard'

const configuration = {
  admin: { title: 'adminSignIn', intro: 'adminIntro', icon: ShieldCheck },
  owner: { title: 'ownerSignIn', intro: 'ownerIntro', register: 'ownerRegister', icon: Store },
  account: { title: 'accountSignIn', intro: 'accountIntro', register: 'customerRegister', icon: UserRound },
}

function AuthCard({ type }) {
  const { t } = useLanguage()
  const [mode, setMode] = useState('signin')
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const config = configuration[type]
  const Icon = config.icon
  const register = mode === 'register'
  const reset = mode === 'reset'
  const location = useLocation()

  function changeMode(next) {
    setMode(next)
    setInfo('')
    setError('')
    setPassword('')
    setConfirmPassword('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || !supabase) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const redirectTo = window.location.origin + location.pathname + location.search
    setInfo('')
    setError('')
    if (!reset && password !== confirmPassword) {
      setError('passwordMismatch')
      return
    }
    setBusy(true)
    try {
      if (reset) {
        unwrap(await supabase.auth.resetPasswordForEmail(fields.email.trim(), { redirectTo }))
        setInfo('recoverySent')
      } else if (register) {
        const data = unwrap(await supabase.auth.signUp({
          email: fields.email.trim(), password,
          options: { data: { display_name: fields.name.trim() }, emailRedirectTo: redirectTo },
        }))
        if (!data.session) { setMode('signin'); setInfo('checkEmail') }
      } else {
        unwrap(await supabase.auth.signInWithPassword({ email: fields.email.trim(), password }))
      }
    } catch (fault) {
      setError(fault.code === 'email_not_confirmed' ? 'pleaseConfirm' : mode === 'signin' ? 'invalidSignIn' : 'genericError')
    } finally {
      setBusy(false)
    }
  }

  return <div className="auth-card">
    <span className="auth-icon"><Icon size={29} strokeWidth={1.6} /></span>
    <h1>{t(reset ? 'resetPassword' : register ? config.register : config.title)}</h1>
    <p className="auth-intro">{t(config.intro)}</p>
    <ConnectionBadge />
    {!supabase ? <Notice error>{t('setupError')}</Notice> : <>
      {info && <Notice>{t(info)}</Notice>}
      <form className="form-stack" onSubmit={submit} key={mode}>
        {register && <label>{t('name')}<input name="name" autoComplete="name" maxLength={100} required /></label>}
        <label>{t('email')}<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
        {!reset && <>
          <PasswordInput
            label={t('enterPasswordLabel')}
            name="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 8 : undefined}
            maxLength={128}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint={register ? t('passwordHint') : ''}
          />
          <PasswordInput
            label={t('confirmPassword')}
            name="confirmPassword"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={register ? 8 : undefined}
            maxLength={128}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </>}
        {error && <Notice error>{t(error)}</Notice>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>
          {t(busy ? 'loading' : register ? 'createAccount' : reset ? 'resetPassword' : 'signIn')}
        </button>
      </form>
      <div className="auth-alternates">
        {mode === 'signin' ? <>
          {type === 'owner'
            ? <Link className="text-button" to="/register">{t('goToRegisterPage')}</Link>
            : config.register && <button className="text-button" type="button" onClick={() => changeMode('register')}>{t('createAccount')}</button>}
          <button className="text-button" type="button" onClick={() => changeMode('reset')}>{t('forgottenPassword')}</button>
        </> : <button className="text-button" type="button" onClick={() => changeMode('signin')}>{t('signIn')}</button>}
      </div>
    </>}
    {type === 'owner' && <div className="auth-admin-link">
      <Link className="text-button" to="/admin">{t('goToAdminPortal')}</Link>
    </div>}
  </div>
}

function RecoveryCard() {
  const { t } = useLanguage()
  const { setRecovery } = useDirectory()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  return <div className="auth-card">
    <h1>{t('resetPassword')}</h1>
    <form className="form-stack" onSubmit={async (event) => {
      event.preventDefault()
      if (busy) return
      if (password !== confirmPassword) {
        setError('passwordMismatch')
        return
      }
      setBusy(true)
      setError('')
      try {
        unwrap(await supabase.auth.updateUser({ password }))
        setRecovery(false)
      } catch { setError('genericError') } finally { setBusy(false) }
    }}>
      <PasswordInput
        label={t('enterPasswordLabel')}
        name="password"
        required
        minLength={8}
        maxLength={128}
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint={t('passwordHint')}
      />
      <PasswordInput
        label={t('confirmPassword')}
        name="confirmPassword"
        required
        minLength={8}
        maxLength={128}
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
      />
      {error && <Notice error>{t(error)}</Notice>}
      <button className="button button-primary" type="submit" disabled={busy}>{t(busy ? 'loading' : 'save')}</button>
    </form>
  </div>
}

function CustomerAccount() {
  const { t } = useLanguage()
  const { user } = useDirectory()
  return <div className="auth-card">
    <span className="auth-icon"><UserRound size={29} strokeWidth={1.6} /></span>
    <h1>{t('account')}</h1>
    <p className="auth-intro">{user.email}</p>
    <div className="account-actions"><Link className="button button-primary" to="/?status=saved#directory"><Heart size={16} />
      {t('viewSaved')}</Link><SignOutButton /></div>
  </div>
}

export default function Portal({ type }) {
  const { t } = useLanguage()
  const { user, profile, authReady, recovery } = useDirectory()
  const [adminCheck, setAdminCheck] = useState(null)
  const [adminAttempt, setAdminAttempt] = useState(0)
  const { search } = useLocation()
  const candidate = new URLSearchParams(search).get('return')
  const returnTo = type === 'account' && /^\/business\/[A-Za-z0-9-]+(?:\?action=(enquiry|report|review))?$/.test(candidate || '') ? candidate : null
  const hasSession = Boolean(user)
  const checkUser = type === 'admin' ? user?.id : undefined
  const currentCheck = adminCheck?.id === checkUser && adminCheck?.attempt === adminAttempt ? adminCheck : null
  const isCheckingAdmin = Boolean(checkUser && !currentCheck)
  const ownerDenied = type === 'owner' && Boolean(user) && profile?.role === 'PUBLIC_USER'
  if (ownerDenied) {
    console.warn('[ASR LIVE] Owner route denied: signed-in account has PUBLIC_USER role', { userId: user?.id })
  }

  useEffect(() => {
    if (!checkUser || !supabase) {
      setAdminCheck(null)
      return undefined
    }
    let active = true
    void supabase.rpc('directory_is_admin').then(({ data, error }) => {
      console.info('[ASR LIVE] Admin authentication check:', {
        userId: checkUser,
        allowed: Boolean(data) && !error,
        error: error ? { code: error.code, message: error.message } : null,
      })
      if (active) setAdminCheck({ id: checkUser, attempt: adminAttempt, allowed: Boolean(data) && !error, failed: Boolean(error) })
    })
    return () => { active = false }
  }, [checkUser, adminAttempt])

  useEffect(() => {
    if (recovery) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [recovery])

  if (authReady && hasSession && returnTo && !recovery) return <Navigate to={returnTo} replace />
  if (authReady && hasSession && !recovery && type !== 'account' && !isCheckingAdmin &&
    (type !== 'admin' || currentCheck?.allowed) && !ownerDenied) {
    return <Dashboard key={type + user.id} type={type} />
  }
  return <main className="container internal-page auth-page" id="main">
    {!authReady || isCheckingAdmin ? <Pending /> : recovery ? <RecoveryCard /> : !hasSession
      ? <AuthCard type={type} /> : ownerDenied
        ? <div className="auth-card"><h1>{t('ownerPortal')}</h1>
          <Notice error>{t('ownerDenied')}</Notice>
          <div className="account-actions">
            <Link className="button button-primary" to="/register">{t('goToRegisterPage')}</Link>
            <SignOutButton />
          </div>
        </div>
        : type === 'account' ? <CustomerAccount />
        : <div className="auth-card"><h1>{t('adminSignIn')}</h1>
          <Notice error>{t(currentCheck?.failed ? 'genericError' : 'adminDenied')}</Notice>
          <div className="account-actions">
            <button className="button button-primary" type="button" onClick={() => setAdminAttempt((attempt) => attempt + 1)}>{t('refresh')}</button>
            <SignOutButton />
          </div>
        </div>}
  </main>
}
