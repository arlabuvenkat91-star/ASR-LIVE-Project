import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Activity, BadgeCheck, Check, ClipboardList, Copy, Grid2X2, Mail, Plus, Share2, ShieldCheck, Store } from 'lucide-react'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import { managedBusinesses, onlineApi, supabase } from '../lib/api'
import { demoManagement } from '../lib/demoOwner'
import { availability, baseCategories, categoryPalette, directoryAreas, fullTimestamp, localValue, matchesArea, statuses, statusLabels } from '../lib/domain'
import { categoryIcons } from '../components/icons'
import { DemoNotice, Empty, Modal, Notice, Pending, SignOutButton } from '../components/Shell'
import { ListingImage, StatusPill, UpdatedTime } from '../components/ListingCard'
import BusinessEditor from '../components/BusinessEditor'

const adminTabs = [
  { id: 'businesses', label: 'manageListings', icon: Store },
  { id: 'categories', label: 'manageCategories', icon: Grid2X2 },
  { id: 'reports', label: 'manageReports', icon: ClipboardList },
  { id: 'monitor', label: 'statusMonitor', icon: Activity },
]
const ownerTabs = [
  { id: 'businesses', label: 'myBusinesses', icon: Store },
  { id: 'enquiries', label: 'enquiries', icon: Mail },
]
const emptyRows = []

const oneTapStatuses = [
  { code: 'open', label: 'markShopOpen', tone: 'tap-open' },
  { code: 'closed', label: 'markShopClosed', tone: 'tap-closed' },
  { code: 'temporary', label: 'filterTemporary', tone: 'tap-temp' },
  { code: 'break', label: 'filterBreak', tone: 'tap-break' },
]

function OwnerStatus({ business, busy, onSave }) {
  const { t } = useLanguage()
  const previous = business.status?.code
  const [chosen, setChosen] = useState(statuses.includes(previous) ? previous : 'open')
  return <div className="owner-status-controls">
    <div className="owner-one-tap-wrap">
      <span className="owner-one-tap-title">{t('oneTapTitle')}</span>
      <div className="owner-quick-status">
        {oneTapStatuses.map(({ code, label, tone }) => (
          <button
            key={code}
            className={'button one-tap-btn ' + tone + (previous === code ? ' is-current' : '')}
            type="button"
            disabled={busy}
            onClick={() => { setChosen(code); void onSave(code) }}
          >
            <span className="tap-dot" aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        ))}
      </div>
    </div>
    <form className="owner-status-editor" onSubmit={(event) => { event.preventDefault(); void onSave(chosen) }}>
      <label>{t('selectedStatus')}<select aria-label={t('selectedStatus')} value={chosen} onChange={(event) => setChosen(event.target.value)}>
        {statuses.map((code) => <option key={code} value={code}>{t(statusLabels[code])}</option>)}
      </select></label>
      <button className="button button-primary" type="submit" disabled={busy}>{t('updateStatus')}</button>
    </form>
  </div>
}

function DashboardListing({ business, administrator, busy, onEdit, onRemove, moderate, onStatus }) {
  const { t, language } = useLanguage()
  const { categoryMap, now, trustworthy } = useDirectory()
  const [copied, setCopied] = useState(false)
  const category = categoryMap.get(business.category_id)
  const publicStatus = business.moderation === 'approved' ? availability(business, now, trustworthy) : 'unconfirmed'
  const shopName = localValue(business, 'name', language)
  const shareUrl = window.location.origin + '/business/' + encodeURIComponent(business.id)
  const whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(`${shopName} — ${t(statusLabels[publicStatus] || statusLabels.unconfirmed)} · ASR LIVE: ${shareUrl}`)

  function copyLink() {
    navigator.clipboard?.writeText(shareUrl).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => {})
  }

  return <article className="dashboard-listing">
    <div className="dashboard-listing-top">
      <div className="dashboard-thumb"><ListingImage photo={business.photos[0]} category={category} name="" /></div>
      <div className="dashboard-listing-name">
        <h3>{shopName}</h3>
        <p>{[localValue(category, 'name', language), localValue(business, 'village', language)].filter(Boolean).join(' · ')}</p>
        <div className="dashboard-tags"><span className={'quiet-badge moderation-' + business.moderation}>{t(business.moderation)}</span>
          {business.demo ? <span className="demo-chip">{t('demo')}</span> : business.verified_at &&
            <span className="verification verified"><BadgeCheck size={16} />{t('verified')}</span>}</div>
      </div>
      <button className="button button-outline" type="button" disabled={busy} onClick={onEdit}>{t('editBusiness')}</button>
    </div>
    {administrator ? <>
      <div className="admin-verify-details">
        {business.phone && <span>{business.phone}</span>}
        {(business.address || business.village) && <span>{[localValue(business, 'address', language), localValue(business, 'village', language), localValue(business, 'mandal', language)].filter(Boolean).join(', ')}</span>}
      </div>
      <div className="admin-photo-review">
        <span className="admin-review-label">{t('submittedPhotosCount')} ({business.photos.length})</span>
        {business.photos.length > 0 ? <div className="admin-photo-strip">
          {business.photos.map((photo) => <div key={photo.id} className="admin-photo-tile">
            <ListingImage photo={photo} category={category} name={shopName} />
          </div>)}
        </div> : <p className="muted status-note">{t('noPhotosUploaded')}</p>}
      </div>
      <div className="dashboard-actions">
        {business.moderation !== 'approved' && <>
          <button className="button button-primary" type="button" disabled={busy}
            onClick={() => moderate('approveAndVerify')}>{t('approveAndVerify')}</button>
          <button className="button button-outline" type="button" disabled={busy}
            onClick={() => moderate('approved')}>{t('approval')}</button>
        </>}
        {business.moderation !== 'rejected' && <button className="button button-outline" type="button" disabled={busy}
          onClick={() => moderate('rejected')}>{t('reject')}</button>}
        {business.moderation === 'approved' && <>
          <button className="button button-outline" type="button" disabled={busy}
            onClick={() => moderate(business.verified_at ? 'unverify' : 'verify')}>{t(business.verified_at ? 'unverify' : 'verify')}</button>
          <button className="button button-outline" type="button" disabled={busy}
            onClick={() => moderate(business.featured ? 'unfeature' : 'feature')}>{t(business.featured ? 'unfeature' : 'markFeatured')}</button>
        </>}
        <button className="button button-danger dashboard-remove" type="button" disabled={busy} onClick={onRemove}>{t('remove')}</button>
      </div>
    </> : business.moderation === 'pending' ? <Notice>{t('pendingAdminNotice')}</Notice>
      : business.moderation === 'rejected' ? <Notice error>{t('rejectedAdminNotice')}</Notice> : <>
      <div className="owner-report-row"><div><StatusPill code={publicStatus} demo={business.demo} />
        <UpdatedTime business={business} /></div><OwnerStatus key={business.status?.reported_at || business.id}
        business={business} busy={busy} onSave={onStatus} /></div>
      <div className="owner-share-row">
        <a className="button button-outline" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
          <Share2 size={15} />{t('shareWhatsApp')}
        </a>
        <button className="button button-outline" type="button" onClick={copyLink}>
          {copied ? <Check size={15} /> : <Copy size={15} />}{t(copied ? 'copiedLink' : 'copyShopLink')}
        </button>
      </div>
      {!business.demo && <p className="muted status-note">{t('ownerStatusHint')}</p>}
    </>}
  </article>
}

function CategoryEditor({ category, onClose, onSubmit, busy, fault }) {
  const { t, language } = useLanguage()
  return <Modal title={t(category ? 'editCategory' : 'addCategory')} onClose={onClose}>
    <form className="form-stack" onSubmit={async (event) => {
      event.preventDefault()
      const values = Object.fromEntries(new FormData(event.currentTarget))
      const slug = values.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 45)
      const id = category?.id || (/^[a-z]/.test(slug) ? slug : 'c-' + slug)
      await onSubmit({ ...values, name: values.name.trim(), name_te: values.name_te.trim(),
        id, position: Number(values.position), active: category?.active ?? true }, !category)
    }}>
      <label>{t('labelEnglish')}<input name="name" defaultValue={category?.name} required maxLength={80} /></label>
      <label>{t('labelTelugu')}<input name="name_te" defaultValue={category?.name_te} lang="te" required maxLength={100} /></label>
      <div className="form-grid">
        <label>{t('categoryIcon')}<select name="icon" defaultValue={category?.icon || 'other'}>
          {baseCategories.map((item) => <option value={item.icon} key={item.id}>{localValue(item, 'name', language)}</option>)}
        </select></label>
        <label>{t('categoryColor')}<select name="tone" defaultValue={category?.tone || 'mint'}>
          {categoryPalette.map((color) => <option value={color} key={color}>{t(color)}</option>)}
        </select></label>
      </div>
      <label>{t('categoryPosition')}<input name="position" type="number" defaultValue={category?.position ?? 170} min="0" max="10000" required /></label>
      {fault && <Notice error>{t('genericError')}</Notice>}
      <div className="form-actions"><button className="button button-outline" type="button" onClick={onClose}>{t('cancel')}</button>
        <button className="button button-primary" type="submit" disabled={busy}>{t(busy ? 'loading' : 'save')}</button></div>
    </form>
  </Modal>
}

function ManageCategories({ categories, busy, onAdd, onEdit, onArchive }) {
  const { t, language } = useLanguage()
  const sorted = [...categories].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
  return <>
    <div className="panel-heading dashboard-section-heading"><h2>{t('manageCategories')}</h2>
      <button className="button button-primary" type="button" disabled={busy} onClick={onAdd}><Plus size={17} />{t('addCategory')}</button></div>
    <div className="manager-table">
      {sorted.map((item) => {
        const Icon = categoryIcons[item.icon] || Store
        return <div key={item.id} className="manager-row">
          <span className={'manager-icon tone-' + item.tone}><Icon size={20} /></span>
          <div><strong>{localValue(item, 'name', language)}</strong><p>{t(item.active ? 'active' : 'archived')}</p></div>
          <button className="button button-outline" type="button" disabled={busy} onClick={() => onEdit(item)}>{t('edit')}</button>
          <button className="button button-outline" type="button" disabled={busy} onClick={() => onArchive(item)}>
            {t(item.active ? 'archive' : 'restore')}</button>
        </div>
      })}
    </div>
  </>
}

function Inbox({ entries, businesses, reports, busy, onUpdate }) {
  const { t, language } = useLanguage()
  const names = new Map(businesses.map((item) => [item.id, localValue(item, 'name', language)]))
  return <>
    <div className="panel-heading dashboard-section-heading"><h2>{t(reports ? 'manageReports' : 'enquiries')}</h2></div>
    {entries.length ? <div className="message-list">{entries.map((message) => <article className="dashboard-listing" key={message.id}>
      <div className="panel-heading">
        <div><h3>{names.get(message.business_id) || t('businessNotFound')}</h3>
          <p className="muted">{fullTimestamp(message.created_at, language)}</p></div>
        <span className="quiet-badge">{t(message.status === 'open' ? 'openReport' : message.status)}</span>
      </div>
      {reports ? <p><strong>{t(message.reason)}</strong></p> : <a className="text-button" href={'mailto:' + message.reply_email}>{message.reply_email}</a>}
      {message.message && <p className="preserve-lines">{message.message}</p>}
      <div className="dashboard-actions">
        {reports && message.status === 'open' && <>
          <button className="button button-primary" type="button" disabled={busy} onClick={() => onUpdate(message.id, 'resolved')}>{t('resolve')}</button>
          <button className="button button-outline" type="button" disabled={busy} onClick={() => onUpdate(message.id, 'dismissed')}>{t('dismiss')}</button>
        </>}
        {reports && message.status !== 'open' && <button className="button button-outline" type="button" disabled={busy}
          onClick={() => onUpdate(message.id, 'open')}>{t('reopen')}</button>}
        {!reports && message.status === 'new' && <button className="button button-outline" type="button" disabled={busy}
          onClick={() => onUpdate(message.id)}>{t('markRead')}</button>}
      </div>
    </article>)}</div> : <Empty title={t('nonePending')} icon={reports ? ClipboardList : Mail} />}
  </>
}

function StatusMonitor({ businesses }) {
  const { t, language } = useLanguage()
  const { now, trustworthy } = useDirectory()
  return <>
    <div className="panel-heading dashboard-section-heading"><h2>{t('statusMonitor')}</h2></div>
    {businesses.length ? <div className="monitor-scroll">
      <table className="monitor-table">
        <thead><tr>{['businessName', 'approvalStatus', 'reportedStatus', 'publicStatus', 'statusUpdated'].map((label) =>
          <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
        <tbody>{businesses.map((business) => {
          const record = business.status
          return <tr key={business.id}>
            <th scope="row">{localValue(business, 'name', language)} {business.demo && <span className="demo-chip">{t('demo')}</span>}</th>
            <td>{t(business.moderation)}</td>
            <td><StatusPill code={record?.code || 'unconfirmed'} demo={business.demo} /></td>
            <td>{business.moderation === 'approved' ? <StatusPill code={availability(business, now, trustworthy)} demo={business.demo} /> : '—'}</td>
            <td>{fullTimestamp(record?.reported_at, language) || t('noUpdate')}</td>
          </tr>
        })}</tbody>
      </table>
    </div> : <Empty title={t('nonePending')} icon={Activity} />}
  </>
}

export default function Dashboard({ type }) {
  const administrator = type === 'admin'
  const { t, locale, language } = useLanguage()
  const { isDemo, demoData, updateDemo, user, categories, refreshDirectory, businesses: catalogBusinesses } = useDirectory()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const initialVillageParam = params.get('village') || ''
  const [tab, setTab] = useState('businesses')
  const [filter, setFilter] = useState('all')
  const [villageFilter, setVillageFilter] = useState(initialVillageParam)
  const [onlineRows, setOnlineRows] = useState({ businesses: emptyRows, messages: emptyRows, loading: !isDemo, error: false })
  const [editor, setEditor] = useState(!administrator && params.get('add') === '1' ? 'new' : null)
  const [categoryEditor, setCategoryEditor] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)
  const [fault, setFault] = useState(false)
  const [message, setMessage] = useState('')
  const active = useRef(false)
  const loadSequence = useRef(0)
  const api = useMemo(() => isDemo ? demoManagement(updateDemo) : onlineApi, [isDemo, updateDemo])

  const reload = useCallback(async () => {
    if (isDemo) return
    const sequence = ++loadSequence.current
    try {
      const [businesses, messages] = await Promise.all([
        managedBusinesses(user.id, administrator),
        administrator ? onlineApi.loadReports() : onlineApi.loadEnquiries(),
      ])
      if (sequence === loadSequence.current) setOnlineRows({ businesses, messages, loading: false, error: false })
    } catch {
      if (sequence === loadSequence.current) setOnlineRows((rows) => ({ ...rows, loading: false, error: true }))
    }
  }, [isDemo, user, administrator])

  useEffect(() => {
    if (isDemo) return undefined
    let timer
    const channel = supabase.channel('paderu-management-' + type)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'directory_changes' }, () => {
        clearTimeout(timer)
        timer = setTimeout(reload, 300)
      }).subscribe()
    void reload()
    const poll = setInterval(reload, 30000)
    return () => {
      ++loadSequence.current
      clearTimeout(timer)
      clearInterval(poll)
      void supabase.removeChannel(channel)
    }
  }, [isDemo, type, reload])

  async function run(task, success = 'savedMessage') {
    if (active.current) return false
    active.current = true
    setBusy(true)
    setFault(false)
    setMessage('')
    try {
      await task()
      if (!isDemo) await Promise.all([reload(), refreshDirectory()])
      setMessage(success)
      return true
    } catch {
      setFault(true)
      return false
    } finally {
      active.current = false
      setBusy(false)
    }
  }

  function showEditor(selected) {
    setFault(false)
    setEditor(selected)
  }

  const businesses = isDemo ? demoData.businesses.filter((item) => administrator || item.owner_id === 'demo-owner') : onlineRows.businesses
  const messages = isDemo ? (administrator ? demoData.reports : demoData.enquiries) : onlineRows.messages
  const ownIds = new Set(businesses.map((item) => item.id))
  const inbox = administrator ? messages : messages.filter((item) => ownIds.has(item.business_id))
  const selectedBusiness = businesses.find((item) => item.id === editor)
  const tabs = administrator ? adminTabs : ownerTabs
  const number = new Intl.NumberFormat(locale)
  const stats = administrator ? [
    ['totalRegistered', businesses.length, Store],
    ['pending', businesses.filter((business) => business.moderation === 'pending').length, ClipboardList],
    ['manageReports', inbox.filter((item) => item.status === 'open').length, Activity],
  ] : [
    ['myBusinesses', businesses.length, Store],
    ['approved', businesses.filter((business) => business.moderation === 'approved').length, BadgeCheck],
    ['enquiries', inbox.filter((item) => item.status === 'new').length, Mail],
  ]
  const pendingCount = businesses.filter((business) => business.moderation === 'pending').length
  const areaOptions = useMemo(() => directoryAreas(isDemo ? demoData.businesses : [...businesses, ...catalogBusinesses]), [isDemo, demoData, businesses, catalogBusinesses])
  const selectedVillage = areaOptions.find((entry) => entry.id === villageFilter) || null
  const listings = businesses
    .filter((item) => (filter === 'all' || item.moderation === filter) && matchesArea(item, villageFilter))
    .sort((a, b) => {
      if (administrator && filter === 'all') {
        if (a.moderation === 'pending' && b.moderation !== 'pending') return -1
        if (b.moderation === 'pending' && a.moderation !== 'pending') return 1
      }
      return 0
    })

  async function applyModeration(id, action) {
    await run(async () => {
      if (action === 'approveAndVerify') {
        await api.moderate(id, 'approved')
        await api.moderate(id, 'verify')
      } else {
        await api.moderate(id, action)
      }
    })
  }

  return <main className="container internal-page dashboard" id="main">
    <Link className="text-button crumb" to="/">{t('backDirectory')}</Link>
    <div className="dashboard-hero">
      <div className="dashboard-hero-main"><span className="auth-icon">{administrator ? <ShieldCheck size={29} /> : <Store size={29} />}</span>
        <div><h1>{t(administrator ? 'adminPortal' : 'ownerPortal')}</h1><p>{t(administrator ? 'adminIntro' : 'ownerIntro')}</p></div></div>
      <SignOutButton />
    </div>
    {isDemo && <DemoNotice portal />}
    {isDemo && administrator && <p className="muted demo-moderation-note">{t('demoModeration')}</p>}
    {administrator && pendingCount > 0 && <div className="admin-pending-alert">
      <Notice><strong>{number.format(pendingCount)} {t('pendingApprovalsAlert')}</strong>
        <button className="text-button" type="button" onClick={() => { setTab('businesses'); setFilter('pending') }}>
          {t('reviewPendingNow')}
        </button>
      </Notice>
    </div>}
    <div className="dashboard-stats">{stats.map(([label, count, Icon]) => <div key={label}><Icon size={22} /><strong>{number.format(count)}</strong><span>{t(label)}</span></div>)}</div>
    <nav className="dashboard-nav" aria-label={t('dashboard')}>
      {tabs.map(({ id, label, icon: Icon }) => <button type="button" className={id === tab ? 'dashboard-nav-active' : ''}
        key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => { setTab(id); setFault(false); setMessage('') }}>
        <Icon size={18} />{t(label)}</button>)}
    </nav>
    {onlineRows.error && <Notice error>{t('genericError')} <button className="text-button" type="button" onClick={reload}>{t('refresh')}</button></Notice>}
    {fault && !editor && !categoryEditor && !removing && <Notice error>{t('genericError')}</Notice>}
    {message && <Notice>{t(message)}</Notice>}
    {onlineRows.loading ? <Pending /> : <div className="dashboard-content">
      {tab === 'businesses' && <>
        <div className="panel-heading dashboard-section-heading">
          <h2>{t(administrator ? 'manageListings' : 'myBusinesses')}</h2>
          <div className="dashboard-filters">
            <select aria-label={t('ownerVillageFilter')} value={villageFilter} onChange={(event) => setVillageFilter(event.target.value)}>
              <option value="">{t('allAreas')}</option>
              {areaOptions.map((entry) => <option key={entry.id} value={entry.id}>{localValue(entry, 'name', language)}</option>)}
            </select>
            {administrator ? <select aria-label={t('approvalStatus')} value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">{t('allStatuses')}</option>
              {['pending', 'approved', 'rejected'].map((id) => <option key={id} value={id}>{t(id)}</option>)}
            </select> : <button className="button button-primary" type="button" disabled={busy}
              onClick={() => showEditor('new')}><Plus size={17} />{t('addBusiness')}</button>}
          </div>
        </div>
        {listings.length ? <div className="dashboard-list">{listings.map((business) => <DashboardListing
          key={business.id} business={business} administrator={administrator} busy={busy}
          onEdit={() => showEditor(business.id)} onRemove={() => { setFault(false); setRemoving(business) }}
          onStatus={(code) => run(() => api.setStatus(business.id, code), 'statusSaved')}
          moderate={(action) => applyModeration(business.id, action)} />)}</div> : <Empty title={t('nonePending')} />}
      </>}
      {tab === 'categories' && <ManageCategories categories={categories} busy={busy}
        onAdd={() => { setFault(false); setCategoryEditor({}) }}
        onEdit={(item) => { setFault(false); setCategoryEditor(item) }}
        onArchive={(item) => run(() => api.saveCategory({ ...item, active: !item.active }, false))} />}
      {tab === 'monitor' && <StatusMonitor businesses={businesses} />}
      {(tab === 'enquiries' || tab === 'reports') && <Inbox entries={inbox} reports={tab === 'reports'} businesses={businesses} busy={busy}
        onUpdate={(id, status) => run(() => status ? api.setReportState(id, status) : api.markEnquiryRead(id))} />}
    </div>}
    {(editor === 'new' || selectedBusiness) && <BusinessEditor key={editor} business={selectedBusiness} categories={categories}
      initialVillage={selectedVillage} api={api} run={run} busy={busy} fault={fault} isDemo={isDemo} administrator={administrator}
      onClose={() => { setEditor(null); setFault(false) }} onSaved={(id, done = true) => setEditor(done ? null : id)} />}
    {categoryEditor && <CategoryEditor key={categoryEditor.id || 'new'} category={categoryEditor.id ? categoryEditor : null}
      onClose={() => { setCategoryEditor(null); setFault(false) }} busy={busy} fault={fault}
      onSubmit={async (fields, creating) => { if (await run(() => api.saveCategory(fields, creating))) setCategoryEditor(null) }} />}
    {removing && <Modal title={t('removeListing')} onClose={() => { if (!busy) setRemoving(null) }}>
      <p><strong>{removing.name}</strong></p><p className="muted">{t('removeListingHint')}</p>
      {fault && <Notice error>{t('genericError')}</Notice>}
      <div className="form-actions"><button className="button button-outline" type="button" disabled={busy}
        onClick={() => setRemoving(null)}>{t('cancel')}</button>
        <button className="button button-danger" type="button" disabled={busy} onClick={async () => {
          if (await run(() => api.removeBusiness(removing))) setRemoving(null)
        }}>{t(busy ? 'loading' : 'remove')}</button></div>
    </Modal>}
  </main>
}
