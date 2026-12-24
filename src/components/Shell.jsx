import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, ChevronRight, CircleAlert, Compass, Eye, EyeOff, Grid2X2, Heart, Home as HomeIcon, LogOut, Map, MapPin, Menu, Plus, Search, ShieldCheck, Sparkles, Store, UserRound, X, Zap } from 'lucide-react'
import { useLanguage } from '../lib/language'
import { useDirectory } from '../lib/directory'
import { supabaseHost } from '../lib/api'

export function Brand({ inverted = false }) {
  const { t } = useLanguage()
  return <Link to="/" className={'brand' + (inverted ? ' brand-inverted' : '')} aria-label={'ASR LIVE · ' + t('brandTag')}>
    <img src="/images/asr-live-logo.jpg" width="56" height="42" alt="ASR LIVE logo" className="brand-icon" />
    <span className="brand-text">
      <span className="brand-name">ASR <span className="brand-live-pill">LIVE</span></span>
      <span className="brand-tag">{t('brandTag')}</span>
    </span>
  </Link>
}

function LanguageSwitch({ compact = false }) {
  const { language, setLanguage, t } = useLanguage()
  return <div className={'lang-switch' + (compact ? ' is-compact' : '')} role="group" aria-label={t('changeLanguage')}>
    <button type="button" className={language === 'te' ? 'is-active' : ''} aria-pressed={language === 'te'}
      onClick={() => setLanguage('te')}>తెలుగు</button>
    <button type="button" className={language === 'en' ? 'is-active' : ''} aria-pressed={language === 'en'}
      onClick={() => setLanguage('en')}>{compact ? 'EN' : 'English'}</button>
    {!compact && <button type="button" className={language === 'hi' ? 'is-active' : ''} aria-pressed={language === 'hi'}
      onClick={() => setLanguage('hi')}>हिन्दी</button>}
  </div>
}

export function Header() {
  const { t, language, setLanguage } = useLanguage()
  const { alerts } = useDirectory()
  const { key, pathname, hash, search } = useLocation()
  const [navKey, setNavKey] = useState(null)
  const menuOpen = navKey === key
  const params = new URLSearchParams(search)
  const map = params.get('view') === 'map'
  const savedOnly = params.get('status') === 'saved'
  const links = [
    { link: '/', label: 'homeNav', icon: HomeIcon, active: pathname === '/' && !map && !savedOnly && hash !== '#categories' && !params.get('status') },
    { link: '/?status=all#directory', label: 'exploreShopsNav', icon: Store, active: pathname === '/' && params.get('status') === 'all' && !map },
    { link: '/#categories', label: 'categories', icon: Grid2X2, active: pathname === '/' && hash === '#categories' },
    { link: '/?view=map&status=all#directory', label: 'mapView', icon: Map, active: pathname === '/' && map },
  ]
  const renderLinks = () => links.map(({ link, label, icon: Icon, active }) => <Link
    key={label} to={link} className={'nav-link' + (active ? ' nav-current' : '')}
    aria-current={active ? 'page' : undefined} onClick={() => setNavKey(null)}
  ><Icon size={15} />{t(label)}</Link>)

  return <header className="site-header">
    <a href="#main" className="skip-link">{t('skipContent')}</a>
    <div className="container header-layout">
      <Brand />
      <nav className="desktop-nav" aria-label={t('discover')}>{renderLinks()}</nav>
      <div className="header-actions">
        <div className="desktop-lang"><LanguageSwitch /></div>
        <div className="mobile-lang"><LanguageSwitch compact /></div>
        <span className="header-divider" aria-hidden="true" />
        <Link className="button button-yellow header-owner" to="/owner">
          <UserRound size={15} /><span>{t('ownerLogin')}</span>
        </Link>
        <button className="icon-button mobile-menu-button" type="button" aria-expanded={menuOpen} aria-controls="mobile-nav"
          aria-label={t(menuOpen ? 'close' : 'openNavigation')} onClick={() => setNavKey(menuOpen ? null : key)}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
    </div>
    <nav className="container mobile-nav" id="mobile-nav" hidden={!menuOpen} aria-label={t('discover')}>
      {renderLinks()}
      <Link className="nav-link" to="/?status=saved#directory" onClick={() => setNavKey(null)}>
        <Heart size={15} />{t('favoritesNav')}{alerts.length > 0 && <span className="nav-badge">{alerts.length}</span>}
      </Link>
      <Link className="nav-link" to="/register" onClick={() => setNavKey(null)}><Plus size={15} />{t('ownerRegisterTitle')}</Link>
      <Link className="nav-link" to="/owner" onClick={() => setNavKey(null)}><Store size={15} />{t('ownerPortal')}</Link>
      <Link className="nav-link" to="/admin" onClick={() => setNavKey(null)}><ShieldCheck size={15} />{t('adminPortal')}</Link>
      <Link className="nav-link" to="/account" onClick={() => setNavKey(null)}><UserRound size={15} />{t('account')}</Link>
      <div className="mobile-nav-langs" role="group" aria-label={t('changeLanguage')}>
        {[['en', 'English'], ['te', 'తెలుగు'], ['hi', 'हिन्दी']].map(([code, label]) => (
          <button key={code} type="button" className={language === code ? 'is-active' : ''}
            onClick={() => setLanguage(code)}>{label}</button>
        ))}
      </div>
    </nav>
  </header>
}

export function MobileBottomNav() {
  const { t } = useLanguage()
  const { pathname, hash, search } = useLocation()
  const params = new URLSearchParams(search)
  const isMap = params.get('view') === 'map'
  const isSaved = params.get('status') === 'saved'
  const items = [
    { to: '/', label: 'homeNav', icon: HomeIcon, active: pathname === '/' && !isMap && !isSaved && hash !== '#categories' },
    { to: '/#categories', label: 'categories', icon: Grid2X2, active: pathname === '/' && hash === '#categories' },
    { to: '/?view=map&status=all#directory', label: 'nearbyNav', icon: MapPin, active: pathname === '/' && isMap },
    { to: '/?status=saved#directory', label: 'favoritesNav', icon: Heart, active: pathname === '/' && isSaved },
    { to: '/owner', label: 'profileNav', icon: UserRound, active: pathname.startsWith('/owner') || pathname.startsWith('/account') || pathname.startsWith('/admin') },
  ]
  return <nav className="mobile-bottom-nav" aria-label={t('discover')}>
    {items.map(({ to, label, icon: Icon, active }) => (
      <Link key={label} to={to} className={'bottom-nav-item' + (active ? ' is-active' : '')} aria-current={active ? 'page' : undefined}>
        <Icon size={20} strokeWidth={active ? 2.3 : 1.9} />
        <span>{t(label)}</span>
      </Link>
    ))}
  </nav>
}

export function Footer() {
  const { t } = useLanguage()
  return <footer className="site-footer">
    <div className="container footer-main">
      <Brand inverted />
      <div className="footer-highlights">
        <span><Zap size={16} className="hl-yellow" aria-hidden="true" />{t('footerRealTime')}</span>
        <span><MapPin size={16} className="hl-yellow" aria-hidden="true" />{t('footerDistrict')}</span>
        <span><Heart size={16} className="hl-rose" aria-hidden="true" />{t('footerSupport')}</span>
      </div>
      <div className="footer-tagline">{t('footerTagline')}</div>
    </div>
    <div className="container footer-links-row">
      <nav aria-label={t('discover')}>
        <Link to="/#categories">{t('categories')}</Link>
        <Link to="/?view=map&status=all#directory">{t('mapView')}</Link>
        <Link to="/register">{t('ownerRegisterTitle')}</Link>
        <Link to="/owner">{t('ownerPortal')}</Link>
        <Link to="/account">{t('account')}</Link>
        <Link to="/admin">{t('adminPortal')}</Link>
      </nav>
    </div>
    <div className="footer-bottom">
      <div className="container footer-foot">
        <span>{t('allRightsReserved')}</span>
        <span><MapPin size={14} />{t('region')}</span>
      </div>
    </div>
  </footer>
}

export function Pending({ compact = false }) {
  const { t } = useLanguage()
  return <div role="status" className={'pending' + (compact ? ' compact' : '')}><span className="spinner" />{t('loading')}</div>
}

export function Notice({ children, error = false }) {
  return <div className={'notice' + (error ? ' notice-error' : '')} role={error ? 'alert' : 'status'}>
    <CircleAlert size={19} aria-hidden="true" /><div>{children}</div>
  </div>
}

export function DirectoryNotice() {
  const { t } = useLanguage()
  const { error, online, hasCatalog, trustworthy, refreshDirectory } = useDirectory()
  let message = error
  if (!online) message = hasCatalog ? 'offlineDirectory' : 'offlineFirstLoad'
  else if (hasCatalog && !trustworthy) message = 'cachedDirectory'
  if (!message) return null

  return <div className="directory-notice">
    <Notice error={message === 'setupError' || message === 'loadError'}>{t(message)}
      {online && error === 'loadError' && <button className="text-button" type="button"
        onClick={refreshDirectory}>{t('refresh')}</button>}
    </Notice>
  </div>
}

export function SignOutButton() {
  const { signOut } = useDirectory()
  const { t } = useLanguage()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return <div className="signout-control"><button className="button button-outline" type="button" disabled={busy} onClick={async () => {
    setBusy(true)
    try { await signOut() } catch { setError(true) } finally { setBusy(false) }
  }}><LogOut size={16} />{t('signOut')}</button>
  {error && <small role="alert">{t('genericError')}</small>}</div>
}

export function ConnectionBadge() {
  const { t } = useLanguage()
  const { isConfigured } = useDirectory()
  if (!isConfigured) {
    return <span className="status-pill status-closed connection-badge" title={t('setupError')}>
      <span className="status-dot" aria-hidden="true" />
      {t('dbNotConnectedBadge')}
    </span>
  }
  if (!supabaseHost) return null
  return <span className="status-pill status-approved connection-badge">
    <span className="status-dot" aria-hidden="true" />
    {t('liveDbConnected')} · {supabaseHost}
  </span>
}

export function Empty({ title, hint, children, icon: Icon = Store }) {
  return <div className="empty-state">
    <span className="empty-icon"><Icon size={25} strokeWidth={1.7} /></span>
    <h3>{title}</h3>
    {hint && <p>{hint}</p>}
    {children}
  </div>
}

export function MissingPage() {
  const { t } = useLanguage()
  return <main id="main" className="container internal-page">
    <Empty title={t('businessNotFound')}><Link className="button button-primary" to="/">{t('backDirectory')}</Link></Empty>
  </main>
}

export function Modal({ title, onClose, children, wide = false }) {
  const ref = useRef(null)
  const id = useId()
  const { t } = useLanguage()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  return <dialog ref={ref} className={'dialog' + (wide ? ' dialog-wide' : '')} aria-labelledby={id}
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="dialog-inner">
      <div className="dialog-head"><h2 id={id}>{title}</h2><button type="button" className="icon-button" onClick={onClose}
        aria-label={t('close')}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>
}

export function WelcomeInvite({ open, onClose }) {
  const ref = useRef(null)
  const id = useId()
  const navigate = useNavigate()
  const { t, language, setLanguage } = useLanguage()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return undefined
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
    return () => { if (dialog.open) dialog.close() }
  }, [open])

  if (!open) return null

  return <dialog ref={ref} className="dialog welcome-dialog" aria-labelledby={id}
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="welcome-card">
      <div className="welcome-banner" aria-hidden="true">
        <img src="/images/eastern-ghats.jpg" alt="" className="welcome-banner-img" />
        <div className="welcome-banner-scrim" />
      </div>
      <div className="welcome-body">
        <div className="welcome-top">
          <span className="welcome-badge"><Sparkles size={14} aria-hidden="true" />{t('welcomeBadge')}</span>
          <div className="welcome-controls">
            <div className="welcome-lang-group" role="group" aria-label={t('changeLanguage')}>
              {[['en', 'English'], ['te', 'తెలుగు'], ['hi', 'हिन्दी']].map(([code, label]) => (
                <button key={code} type="button"
                  className={'welcome-lang-chip' + (language === code ? ' is-active' : '')}
                  onClick={() => setLanguage(code)}>{label}</button>
              ))}
            </div>
            <button type="button" className="icon-button" onClick={onClose} aria-label={t('close')}><X size={20} /></button>
          </div>
        </div>
        <div className="welcome-brand">
          <img src="/images/asr-live-logo.jpg" width="64" height="46" alt="ASR LIVE logo" className="brand-icon welcome-logo" />
          <div>
            <h2 id={id}>{t('welcomeTitle')}</h2>
            <p className="welcome-region"><MapPin size={14} aria-hidden="true" />{t('region')}</p>
          </div>
        </div>
        <p className="welcome-invite">{t('welcomeInvite')}</p>
        <div className="welcome-choices">
          <button type="button" className="welcome-choice choice-lime" onClick={() => {
            onClose()
            navigate({ pathname: '/', search: 'status=open', hash: '#directory' })
          }}>
            <span className="choice-icon badge-lime"><Search size={18} strokeWidth={2.3} /></span>
            <span className="choice-text">
              <strong>{t('welcomeFinderCta')}</strong>
              <small>{t('welcomeFinderDesc')}</small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="welcome-choice choice-cyan" onClick={() => {
            onClose()
            navigate('/owner')
          }}>
            <span className="choice-icon badge-cyan"><Store size={18} strokeWidth={2.2} /></span>
            <span className="choice-text">
              <strong>{t('welcomeOwnerCta')}</strong>
              <small>{t('welcomeOwnerDesc')}</small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="welcome-actions">
          <button type="button" className="button button-cta" onClick={onClose}>
            <span>{t('enterWebsite')}</span>
            <span className="cta-chevron" aria-hidden="true"><ChevronRight size={15} /></span>
          </button>
        </div>
      </div>
    </div>
  </dialog>
}

export function PasswordInput({
  label,
  name,
  value,
  onChange,
  autoComplete,
  required = false,
  minLength,
  maxLength = 128,
  placeholder = '',
  hint = '',
}) {
  const { t } = useLanguage()
  const [visible, setVisible] = useState(false)
  return <label className="password-label">
    <span>{label}{required ? ' *' : ''}</span>
    <span className="password-field">
      <input
        type={visible ? 'text' : 'password'}
        name={name}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        placeholder={placeholder}
      />
      <button
        type="button"
        className="password-eye-btn"
        aria-label={t(visible ? 'hidePassword' : 'showPassword')}
        title={t(visible ? 'hidePassword' : 'showPassword')}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </span>
    {hint && <small>{hint}</small>}
  </label>
}

export function VillagePicker({
  areas,
  value,
  onChange,
  label,
  placeholder,
  allLabel,
  getLabel,
  tone = 'lime',
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const listId = useId()

  const selectedArea = areas.find((entry) => entry.id === value) || null
  const displayValue = open ? query : (selectedArea ? getLabel(selectedArea) : '')

  useEffect(() => {
    function handleOutside(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const trimmed = query.trim().toLowerCase()
  const matches = trimmed
    ? areas.filter((entry) => [entry.name, entry.name_te, entry.name_hi, getLabel(entry)]
      .some((part) => String(part || '').toLowerCase().includes(trimmed)))
    : areas

  function choose(id) {
    onChange(id)
    setQuery('')
    setOpen(false)
  }

  return <div ref={rootRef} className={'village-picker tone-' + tone + (open ? ' is-open' : '')}>
    <div className="village-picker-control">
      <MapPin size={16} className="village-picker-pin" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={label}
        placeholder={placeholder || allLabel}
        value={displayValue}
        onFocus={() => {
          setOpen(true)
          setQuery(selectedArea ? getLabel(selectedArea) : '')
        }}
        onChange={(event) => {
          const next = event.target.value
          setQuery(next)
          setOpen(true)
          if (!next.trim()) onChange('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false)
            setQuery('')
            inputRef.current?.blur()
          } else if (event.key === 'Enter' && open) {
            event.preventDefault()
            if (!query.trim()) choose('')
            else if (matches[0]) choose(matches[0].id)
          }
        }}
      />
      {(value || query) && (
        <button
          type="button"
          className="village-picker-clear"
          aria-label={t('clearSearch')}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange('')
            setQuery('')
            setOpen(true)
            inputRef.current?.focus()
          }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        className="village-picker-arrow"
        aria-label={t('toggleVillageList')}
        aria-expanded={open}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) {
            setOpen(false)
            setQuery('')
          } else {
            setOpen(true)
            setQuery('')
            inputRef.current?.focus()
          }
        }}
      >
        <ChevronDown size={16} aria-hidden="true" />
      </button>
    </div>
    {open && (
      <ul id={listId} role="listbox" className="village-picker-menu">
        <li
          role="option"
          aria-selected={!value}
          className={!value ? 'is-selected' : ''}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose('')}
        >
          <span>{allLabel}</span>
        </li>
        {matches.length > 0 ? matches.map((entry) => (
          <li
            key={entry.id}
            role="option"
            aria-selected={entry.id === value}
            className={entry.id === value ? 'is-selected' : ''}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(entry.id)}
          >
            <span>{getLabel(entry)}</span>
          </li>
        )) : (
          <li className="village-picker-empty" aria-disabled="true">{t('noMatchingVillage')}</li>
        )}
      </ul>
    )}
  </div>
}
