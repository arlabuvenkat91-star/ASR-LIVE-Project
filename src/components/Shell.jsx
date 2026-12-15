import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, CircleAlert, Compass, Globe2, Grid2X2, LogOut, Map, MapPin, Menu, Plus, Store, X } from 'lucide-react'
import { useLanguage } from '../lib/language'
import { useDirectory } from '../lib/directory'

export function Brand() {
  const { t } = useLanguage()
  return <Link to="/" className="brand" aria-label={'Paderu Live · ' + t('brandTag')}>
    <img src="/paderu.svg" width="42" height="42" alt="" className="brand-icon" />
    <span className="brand-text">
      <span className="brand-name">PADERU <strong>LIVE</strong></span>
      <span className="brand-tag">{t('brandTag')}</span>
    </span>
  </Link>
}

function LanguageSelect() {
  const { language, setLanguage, t } = useLanguage()
  return <label className="language-select">
    <Globe2 size={17} aria-hidden="true" />
    <select aria-label={t('changeLanguage')} value={language} onChange={(event) => setLanguage(event.target.value)}>
      <option value="en">{t('english')}</option>
      <option value="te">{t('telugu')}</option>
    </select>
    <ChevronDown size={13} className="language-chevron" aria-hidden="true" />
  </label>
}

export function Header() {
  const { t } = useLanguage()
  const { key, pathname, hash, search } = useLocation()
  const [navKey, setNavKey] = useState(null)
  const menuOpen = navKey === key
  const map = new URLSearchParams(search).get('view') === 'map'
  const links = [
    { link: '/', label: 'discover', icon: Compass, active: pathname === '/' && !map && hash !== '#categories' },
    { link: '/#categories', label: 'categories', icon: Grid2X2, active: pathname === '/' && hash === '#categories' },
    { link: '/?view=map&status=all#directory', label: 'mapView', icon: Map, active: pathname === '/' && map },
  ]
  const renderLinks = () => links.map(({ link, label, icon: Icon, active }) => <Link
    key={label} to={link} className={'nav-link' + (active ? ' nav-current' : '')}
    aria-current={active ? 'page' : undefined} onClick={() => setNavKey(null)}
  ><Icon size={16} />{t(label)}</Link>)

  return <header className="site-header">
    <a href="#main" className="skip-link">{t('skipContent')}</a>
    <div className="container header-layout">
      <Brand />
      <nav className="desktop-nav" aria-label={t('discover')}>{renderLinks()}</nav>
      <div className="header-actions">
        <LanguageSelect />
        <Link className="button button-primary header-owner" to="/owner"><Plus size={17} />{t('listBusiness')}</Link>
        <button className="icon-button mobile-menu-button" type="button" aria-expanded={menuOpen} aria-controls="mobile-nav"
          aria-label={t(menuOpen ? 'close' : 'openNavigation')} onClick={() => setNavKey(menuOpen ? null : key)}>
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
    </div>
    <nav className="container mobile-nav" id="mobile-nav" hidden={!menuOpen} aria-label={t('discover')}>
      {renderLinks()}
      <Link className="button button-primary" to="/owner" onClick={() => setNavKey(null)}><Plus size={17} />{t('listBusiness')}</Link>
      <Link className="nav-link" to="/account" onClick={() => setNavKey(null)}>{t('account')}</Link>
    </nav>
  </header>
}

export function Footer() {
  const { t } = useLanguage()
  return <footer className="site-footer">
    <div className="container footer-main">
      <Brand />
      <nav aria-label={t('discover')}>
        <Link to="/#categories">{t('categories')}</Link>
        <Link to="/?view=map&status=all#directory">{t('mapView')}</Link>
        <Link to="/owner">{t('ownerPortal')}</Link>
        <Link to="/account">{t('account')}</Link>
        <Link to="/admin">{t('adminPortal')}</Link>
      </nav>
    </div>
    <div className="container footer-foot"><span>{t('copyright')}</span><span><MapPin size={14} />{t('region')}</span></div>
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
  const { error, online, hasCatalog, isDemo, trustworthy, refreshDirectory } = useDirectory()
  let message = error
  if (!online) message = hasCatalog || isDemo ? 'offlineDirectory' : 'offlineFirstLoad'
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

export function DemoNotice({ portal = false }) {
  const { t } = useLanguage()
  const { isDemo } = useDirectory()
  if (!isDemo) return null
  return <Notice><strong>{t('demoDirectory')}</strong><p>{t(portal ? 'demoPortalHint' : 'demoDescription')}</p></Notice>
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
