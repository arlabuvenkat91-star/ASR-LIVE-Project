import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Activity, BadgeCheck, Bell, Check, CheckCircle2, ClipboardList, Clock3, Copy,
  ExternalLink, Grid2X2, Image as ImageIcon, ImagePlus, Mail, MapPin, Phone, Plus, Share2, ShieldCheck, Store, Trash2, UserRound, X,
} from 'lucide-react'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import { isValidPhoto, managedBusinesses, onlineApi, supabase } from '../lib/api'
import {
  computeReminderWindow, currentIstDateKey, formatTime12h,
  learnUsualUpdateTimes, registerStatusServiceWorker, showSmartStatusNotification,
} from '../lib/reminders'
import {
  availability, baseCategories, categoryPalette, createHours, directoryAreas,
  fullTimestamp, indiaWeekday, localValue, matchesArea, statuses, statusLabels,
} from '../lib/domain'
import { categoryIcons } from '../components/icons'
import { ConnectionBadge, Empty, Modal, Notice, Pending, SignOutButton } from '../components/Shell'
import { ListingImage, StatusPill, UpdatedTime } from '../components/ListingCard'
import BusinessEditor from '../components/BusinessEditor'

const adminTabs = [
  { id: 'requests', label: 'registrationRequestsTitle', icon: UserRound },
  { id: 'businesses', label: 'manageListings', icon: Store },
  { id: 'categories', label: 'manageCategories', icon: Grid2X2 },
  { id: 'reports', label: 'manageReports', icon: ClipboardList },
  { id: 'monitor', label: 'statusMonitor', icon: Activity },
]

const ownerTabs = [
  { id: 'businesses', label: 'myBusinesses', icon: Store },
  { id: 'history', label: 'shopStatusHistoryTitle', icon: Activity },
  { id: 'enquiries', label: 'enquiries', icon: Mail },
]

const emptyRows = []

const secondaryStatuses = [
  { code: 'temporary', label: 'filterTemporary', tone: 'tap-temp' },
  { code: 'break', label: 'filterBreak', tone: 'tap-break' },
]

function RequestStatusBadge({ status }) {
  const { t } = useLanguage()
  const normalized = String(status || 'pending').toLowerCase()
  const key = normalized === 'approved' ? 'statusApprovedLabel'
    : normalized === 'rejected' ? 'statusRejectedLabel' : 'statusPendingLabel'
  return <span className={'status-pill status-' + normalized}>
    <span className="status-dot" aria-hidden="true" />
    {t(key)}
  </span>
}

function NotificationsPanel({ notifications, busy, onMarkRead }) {
  const { t, language } = useLanguage()
  const unread = notifications.filter((item) => !item.read).length
  if (!notifications.length) return null
  return <section className="notifications-panel" aria-label={t('notificationsTitle')}>
    <div className="panel-heading">
      <h2><Bell size={18} />{t('notificationsTitle')} {unread > 0 && <span className="nav-badge">{unread}</span>}</h2>
    </div>
    <div className="notifications-list">
      {notifications.slice(0, 6).map((item) => (
        <div key={item.id} className={'notification-item' + (item.read ? ' is-read' : ' is-unread')}>
          <div>
            <strong>{item.title}</strong>
            <p>{item.message}</p>
            <small className="muted">{fullTimestamp(item.created_at, language)}</small>
          </div>
          {!item.read && (
            <button type="button" className="button button-outline" disabled={busy} onClick={() => onMarkRead(item.id)}>
              {t('markRead')}
            </button>
          )}
        </div>
      ))}
    </div>
  </section>
}

function OwnerShopHoursForm({ business, busy, onSaveHours }) {
  const { t } = useLanguage()
  const { now } = useDirectory()
  const currentDay = business.hours?.find((entry) => entry.day === indiaWeekday(now))
    || business.hours?.find((entry) => entry.mode === 'hours')
  const [opensAt, setOpensAt] = useState((currentDay?.opens_at || '09:00').slice(0, 5))
  const [closesAt, setClosesAt] = useState((currentDay?.closes_at || '20:00').slice(0, 5))
  const [timeError, setTimeError] = useState('')

  async function submitHours(event) {
    event.preventDefault()
    setTimeError('')
    if (opensAt === closesAt) {
      setTimeError('sameHoursError')
      return
    }
    await onSaveHours(business, opensAt, closesAt)
  }

  return <form className="owner-hours-inline" onSubmit={submitHours}>
    <div className="owner-hours-fields">
      <label>{t('openingTimeLabel')}
        <input type="time" value={opensAt} required onChange={(e) => setOpensAt(e.target.value)} />
      </label>
      <label>{t('closingTimeLabel')}
        <input type="time" value={closesAt} required onChange={(e) => setClosesAt(e.target.value)} />
      </label>
      <button type="submit" className="button button-outline" disabled={busy}>
        <Clock3 size={15} />{t('saveOpeningHours')}
      </button>
    </div>
    {timeError && <Notice error>{t(timeError)}</Notice>}
  </form>
}

function OwnerStatus({ business, busy, onSave }) {
  const { t } = useLanguage()
  const previous = business.status?.code
  const [chosen, setChosen] = useState(statuses.includes(previous) ? previous : 'open')
  return <div className="owner-status-controls">
    <span className="owner-one-tap-title">{t('availabilityManagementTitle')}</span>
    <div className="owner-big-status-grid">
      <button
        type="button"
        disabled={busy}
        className={'button big-status-btn big-open' + (previous === 'open' ? ' is-current' : '')}
        onClick={() => { setChosen('open'); void onSave('open') }}
      >
        <span className="big-status-dot" aria-hidden="true" />
        <span>{t('btnShopOpen')}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        className={'button big-status-btn big-closed' + (previous === 'closed' ? ' is-current' : '')}
        onClick={() => { setChosen('closed'); void onSave('closed') }}
      >
        <span className="big-status-dot" aria-hidden="true" />
        <span>{t('btnShopClosed')}</span>
      </button>
    </div>
    <div className="owner-quick-status">
      {secondaryStatuses.map(({ code, label, tone }) => (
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
    <form className="owner-status-editor" onSubmit={(event) => { event.preventDefault(); void onSave(chosen) }}>
      <label>{t('selectedStatus')}<select aria-label={t('selectedStatus')} value={chosen} onChange={(event) => setChosen(event.target.value)}>
        {statuses.map((code) => <option key={code} value={code}>{t(statusLabels[code])}</option>)}
      </select></label>
      <button className="button button-primary" type="submit" disabled={busy}>{t('updateStatus')}</button>
    </form>
  </div>
}

const ownerImageTypes = 'image/jpeg,image/png,image/webp'

function OwnerPhotoManager({ business, category, shopName, busy, onUploadPhotos, onDeletePhoto, onPreviewPhoto }) {
  const { t } = useLanguage()
  const [invalidFile, setInvalidFile] = useState(false)

  async function handleFiles(fileList) {
    const files = [...(fileList || [])]
    if (!files.length) return
    const valid = files.filter(isValidPhoto)
    setInvalidFile(valid.length !== files.length)
    if (valid.length) await onUploadPhotos(business, valid)
  }

  return <section className="owner-photo-manager" aria-label={t('photos')}>
    <div className="panel-heading">
      <div>
        <span className="admin-review-label">{t('photos')} ({business.photos.length})</span>
        <p className="muted owner-photo-hint">{t('ownerPhotosHint')}</p>
      </div>
      <label className={'button button-outline upload-button' + (busy ? ' is-busy' : '')}>
        <ImagePlus size={16} />{t('uploadPhoto')}
        <input className="sr-only" type="file" multiple accept={ownerImageTypes} disabled={busy}
          onChange={(event) => { void handleFiles(event.target.files); event.target.value = '' }} />
      </label>
    </div>
    {invalidFile && <Notice error>{t('invalidPhoto')}</Notice>}
    {business.photos.length > 0 ? (
      <div className="admin-photo-strip">
        {business.photos.map((photo) => (
          <div key={photo.id} className="owner-photo-tile-wrap">
            <button
              type="button"
              className="admin-photo-tile admin-photo-tile-btn"
              title={t('openFullImage')}
              aria-label={t('openFullImage')}
              onClick={() => onPreviewPhoto?.({ url: photo.image_url, name: shopName, category })}
            >
              <ListingImage photo={photo} category={category} name={shopName} />
            </button>
            <button
              type="button"
              className="owner-photo-delete"
              disabled={busy}
              title={t('removePhoto')}
              aria-label={t('removePhoto')}
              onClick={() => onDeletePhoto(photo)}
            >
              <Trash2 size={13} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    ) : (
      <p className="muted status-note">{t('noPhotosUploaded')}</p>
    )}
  </section>
}

function QuickStatusAlertBanner({ alert, busy, onUpdateStatus, onDismiss }) {
  const { t } = useLanguage()
  if (!alert) return null
  const isOpenKind = alert.kind !== 'closed'
  return <section className="quick-alert-banner" role="alert">
    <div className="quick-alert-head">
      <div>
        <strong><Bell size={17} aria-hidden="true" />{alert.shopName}</strong>
        <p>{t(isOpenKind ? 'reminderActiveNowOpen' : 'reminderActiveNowClose')} ({formatTime12h(alert.targetTime)})</p>
      </div>
      <button type="button" className="icon-button" aria-label={t('close')} onClick={onDismiss}>
        <X size={18} />
      </button>
    </div>
    <div className="quick-alert-grid">
      <button type="button" className="button quick-btn q-open" disabled={busy}
        onClick={() => onUpdateStatus(alert.shopId, 'open')}>
        🟢 {t('btnQuickOpen')}
      </button>
      <button type="button" className="button quick-btn q-closed" disabled={busy}
        onClick={() => onUpdateStatus(alert.shopId, 'closed')}>
        🔴 {t('btnQuickClosed')}
      </button>
      <button type="button" className="button quick-btn q-temp" disabled={busy}
        onClick={() => onUpdateStatus(alert.shopId, 'temporary')}>
        🟡 {t('btnTempClosed')}
      </button>
      <button type="button" className="button quick-btn q-emergency" disabled={busy}
        onClick={() => onUpdateStatus(alert.shopId, 'emergency')}>
        🚨 {t('btnEmergencyClosed')}
      </button>
    </div>
  </section>
}

function SmartReminderCard({ business, reminder, history, busy, onSave, onTriggerTest }) {
  const { t, language } = useLanguage()
  const shopName = localValue(business, 'name', language)
  const shopHistory = history.filter((row) => row.shop_id === business.id)
  const learned = learnUsualUpdateTimes(shopHistory, business.hours || [])
  const [enabled, setEnabled] = useState(reminder ? Boolean(reminder.enabled) : true)
  const [openTime, setOpenTime] = useState(reminder?.usual_open_time ? String(reminder.usual_open_time).slice(0, 5) : learned.openTime)
  const [closeTime, setCloseTime] = useState(reminder?.usual_close_time ? String(reminder.usual_close_time).slice(0, 5) : learned.closeTime)
  const [leadMinutes, setLeadMinutes] = useState(Number(reminder?.lead_minutes || 10))
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))

  const openWindow = computeReminderWindow(openTime, leadMinutes)
  const closeWindow = computeReminderWindow(closeTime, leadMinutes)

  async function enableAlerts() {
    if (typeof Notification === 'undefined') return
    const result = await Notification.requestPermission()
    setPerm(result)
    if (result === 'granted') await registerStatusServiceWorker()
  }

  async function handleSave(event) {
    event.preventDefault()
    await onSave(business.id, {
      enabled,
      usual_open_time: openTime,
      usual_close_time: closeTime,
      lead_minutes: Math.max(1, Math.min(60, Number(leadMinutes) || 10)),
    })
  }

  return <form className="reminder-card" onSubmit={handleSave}>
    <div className="panel-heading">
      <div>
        <h3><Bell size={16} aria-hidden="true" />{t('smartReminderTitle')}</h3>
        <p className="muted status-note">{t('smartReminderDesc')}</p>
      </div>
      {learned.learnedFromHistory && <span className="quiet-badge">{t('autoLearnedBadge')}</span>}
    </div>
    <label className="reminder-toggle">
      <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
      <span>{t('reminderEnabledToggle')}</span>
    </label>
    <div className="reminder-grid">
      <label>{t('usualOpenLabel')}
        <input type="time" value={openTime} required onChange={(e) => setOpenTime(e.target.value)} />
        <small className="muted">{t('alertAtLabel')}: <strong>{formatTime12h(openWindow.alertTime)}</strong></small>
      </label>
      <label>{t('usualCloseLabel')}
        <input type="time" value={closeTime} required onChange={(e) => setCloseTime(e.target.value)} />
        <small className="muted">{t('alertAtLabel')}: <strong>{formatTime12h(closeWindow.alertTime)}</strong></small>
      </label>
      <label>{t('leadMinutesLabel')}
        <input type="number" min={1} max={60} value={leadMinutes} required
          onChange={(e) => setLeadMinutes(Number(e.target.value))} />
      </label>
    </div>
    <div className="reminder-actions">
      <button type="submit" className="button button-primary" disabled={busy}>{t('saveReminderBtn')}</button>
      {perm === 'granted' ? (
        <span className="status-pill status-open">{t('alertsEnabledBadge')}</span>
      ) : perm === 'denied' ? (
        <span className="muted status-note">{t('alertsBlockedHint')}</span>
      ) : perm !== 'unsupported' ? (
        <button type="button" className="button button-outline" onClick={() => void enableAlerts()}>
          <Bell size={15} />{t('enableMobileAlertsBtn')}
        </button>
      ) : null}
      <button type="button" className="button button-outline" disabled={busy}
        onClick={() => void onTriggerTest({ shopId: business.id, shopName, kind: 'open', targetTime: openTime, leadMinutes })}>
        {t('testReminderBtn')}
      </button>
    </div>
    <p className="muted status-note">{t('reminderHonestNote')}</p>
  </form>
}

function DashboardListing({ business, administrator, busy, onEdit, onRemove, moderate, onStatus, onSaveHours, onPreviewPhoto, onUploadPhotos, onDeletePhoto, reminder, history, onSaveReminder, onTestReminder }) {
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
        <p>{[localValue(category, 'name', language), localValue(business, 'village', language), business.district].filter(Boolean).join(' · ')}</p>
        <div className="dashboard-tags">
          <RequestStatusBadge status={business.moderation} />
          {business.verified_at &&
            <span className="verification verified"><BadgeCheck size={16} />{t('verified')}</span>}
        </div>
      </div>
      <button className="button button-outline" type="button" disabled={busy} onClick={onEdit}>{t('editBusiness')}</button>
    </div>
    {administrator ? <>
      <div className="admin-verify-details">
        {business.phone && <span><Phone size={13} /> {business.phone}</span>}
        {(business.address || business.village) && <span>{[localValue(business, 'address', language), localValue(business, 'village', language), localValue(business, 'mandal', language), business.district].filter(Boolean).join(', ')}</span>}
        {business.google_maps_url && <a className="text-button" href={business.google_maps_url} target="_blank" rel="noopener noreferrer"><MapPin size={13} />{t('openMapsLink')}</a>}
      </div>
      <div className="admin-photo-review">
        <span className="admin-review-label">{t('submittedPhotosCount')} ({business.photos.length})</span>
        {business.photos.length > 0 ? <div className="admin-photo-strip">
          {business.photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              className="admin-photo-tile admin-photo-tile-btn"
              title={t('openFullImage')}
              aria-label={t('openFullImage')}
              onClick={() => onPreviewPhoto?.({ url: photo.image_url, name: shopName, category })}
            >
              <ListingImage photo={photo} category={category} name={shopName} />
            </button>
          ))}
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
      <div className="admin-verify-details">
        {business.phone && <span><Phone size={13} /> {business.phone}</span>}
        <span><MapPin size={13} /> {[localValue(business, 'address', language), localValue(business, 'village', language), business.district].filter(Boolean).join(', ')}</span>
        {business.google_maps_url && <a className="text-button" href={business.google_maps_url} target="_blank" rel="noopener noreferrer">{t('openMapsLink')}</a>}
      </div>
      <OwnerShopHoursForm key={business.id + '-' + (business.updated_at || '')} business={business} busy={busy} onSaveHours={onSaveHours} />
      <div className="owner-report-row">
        <div className="owner-current-readout">
          <span className="owner-one-tap-title">{t('todaysBusinessStatus')}</span>
          <StatusPill code={publicStatus} />
          <small className="muted">{t('lastUpdatedTimeLabel')}: <UpdatedTime business={business} exact /></small>
        </div>
        <OwnerStatus key={business.status?.reported_at || business.id} business={business} busy={busy} onSave={onStatus} />
      </div>
      <div className="owner-share-row">
        <a className="button button-outline" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
          <Share2 size={15} />{t('shareWhatsApp')}
        </a>
        <button className="button button-outline" type="button" onClick={copyLink}>
          {copied ? <Check size={15} /> : <Copy size={15} />}{t(copied ? 'copiedLink' : 'copyShopLink')}
        </button>
      </div>
      <OwnerPhotoManager
        business={business}
        category={category}
        shopName={shopName}
        busy={busy}
        onUploadPhotos={onUploadPhotos}
        onDeletePhoto={onDeletePhoto}
        onPreviewPhoto={onPreviewPhoto}
      />
      <SmartReminderCard
        key={business.id + '-' + (reminder?.updated_at || 'new')}
        business={business}
        reminder={reminder}
        history={history || emptyRows}
        busy={busy}
        onSave={onSaveReminder}
        onTriggerTest={onTestReminder}
      />
      <p className="muted status-note">{t('ownerStatusHint')}</p>
    </>}
  </article>
}

function RegistrationRequestsPanel({ requests, businesses, categoryMap, busy, onView, onPreviewPhoto, onApprove, onReject }) {
  const { t, language } = useLanguage()
  const [statusFilter, setStatusFilter] = useState('all')
  const visible = requests
    .filter((req) => statusFilter === 'all' || String(req.status).toLowerCase() === statusFilter)
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1
      if (b.status === 'pending' && a.status !== 'pending') return 1
      return String(b.created_at || '').localeCompare(String(a.created_at || ''))
    })

  return <>
    <div className="panel-heading dashboard-section-heading">
      <h2>{t('registrationRequestsTitle')}</h2>
      <div className="dashboard-filters">
        <select aria-label={t('requestStatusCol')} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">{t('allStatuses')}</option>
          <option value="pending">{t('statusPendingLabel')}</option>
          <option value="approved">{t('statusApprovedLabel')}</option>
          <option value="rejected">{t('statusRejectedLabel')}</option>
        </select>
      </div>
    </div>
    {visible.length ? <div className="monitor-scroll">
      <table className="monitor-table requests-table">
        <thead>
          <tr>
            <th scope="col">{t('ownerNameCol')}</th>
            <th scope="col">{t('shopNameCol')}</th>
            <th scope="col">{t('mobileCol')}</th>
            <th scope="col">{t('categoryCol')}</th>
            <th scope="col">{t('regDateCol')}</th>
            <th scope="col">{t('requestStatusCol')}</th>
            <th scope="col">{t('actionsCol')}</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((req) => {
            const category = categoryMap.get(req.category_id)
            const matchedShop = businesses.find((b) => b.id === req.shop_id)
            const shopPhotos = matchedShop?.photos || []
            const previewPhotos = shopPhotos.slice(0, 2)
            const extraCount = shopPhotos.length - previewPhotos.length
            return <tr key={req.id}>
              <td>
                <strong>{req.owner_name}</strong>
                {req.email && <div className="muted" style={{ fontSize: '.78rem' }}>{req.email}</div>}
              </td>
              <td>
                <strong>{req.shop_name}</strong>
                <div className="muted" style={{ fontSize: '.78rem' }}>{req.village}{req.district ? ` · ${req.district}` : ''}</div>
              </td>
              <td>{req.mobile}</td>
              <td>{localValue(category, 'name', language) || req.category_id || t('other')}</td>
              <td>{fullTimestamp(req.created_at, language)}</td>
              <td><RequestStatusBadge status={req.status} /></td>
              <td>
                <div className="request-row-actions">
                  <div className="request-actions-photos">
                    {previewPhotos.length > 0 ? previewPhotos.map((photo, index) => (
                      <button
                        key={photo.id}
                        type="button"
                        className="request-thumb-btn"
                        title={t('openFullImage')}
                        aria-label={`${req.shop_name} — ${t('openFullImage')}`}
                        onClick={() => (photo.image_url
                          ? onPreviewPhoto?.({ url: photo.image_url, name: req.shop_name, category })
                          : onView(req))}
                      >
                        <span className="request-thumb">
                          <ListingImage photo={photo} category={category} name={req.shop_name} />
                        </span>
                        {index === previewPhotos.length - 1 && extraCount > 0 && (
                          <span className="request-photo-count">+{extraCount}</span>
                        )}
                      </button>
                    )) : (
                      <button
                        type="button"
                        className="request-no-photo"
                        title={t('noPhotosUploaded')}
                        onClick={() => onView(req)}
                      >
                        <ImageIcon size={14} aria-hidden="true" />
                        <span>{t('noPhotoLabel')}</span>
                      </button>
                    )}
                  </div>
                  <button type="button" className="button button-outline" disabled={busy}
                    onClick={() => onView(req)}>{t('viewDetails')}</button>
                  {req.status !== 'approved' && <button type="button" className="button button-primary" disabled={busy}
                    onClick={() => onApprove(req)}>{t('approveAction')}</button>}
                  {req.status !== 'rejected' && <button type="button" className="button button-danger" disabled={busy}
                    onClick={() => onReject(req)}>{t('rejectAction')}</button>}
                </div>
              </td>
            </tr>
          })}
        </tbody>
      </table>
    </div> : <Empty title={t('nonePending')} icon={UserRound} />}
  </>
}

function StatusHistoryList({ history, businesses }) {
  const { t, language } = useLanguage()
  const names = new Map(businesses.map((item) => [item.id, localValue(item, 'name', language)]))
  return <>
    <div className="panel-heading dashboard-section-heading"><h2>{t('shopStatusHistoryTitle')}</h2></div>
    {history.length ? <div className="history-list">
      {history.map((entry) => (
        <div key={entry.id} className="history-row">
          <div>
            <strong>{names.get(entry.shop_id) || t('businessName')}</strong>
            <p className="muted">{fullTimestamp(entry.changed_at, language)}</p>
          </div>
          <StatusPill code={entry.status} />
        </div>
      ))}
    </div> : <Empty title={t('nonePending')} icon={Activity} />}
  </>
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
            <th scope="row">{localValue(business, 'name', language)}</th>
            <td><RequestStatusBadge status={business.moderation} /></td>
            <td><StatusPill code={record?.code || 'unconfirmed'} /></td>
            <td>{business.moderation === 'approved' ? <StatusPill code={availability(business, now, trustworthy)} /> : '—'}</td>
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
  const {
    user, profile, refreshProfile, categories, categoryMap,
    refreshDirectory, businesses: catalogBusinesses,
  } = useDirectory()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  const initialVillageParam = params.get('village') || ''
  const [tab, setTab] = useState(administrator ? 'requests' : 'businesses')
  const [filter, setFilter] = useState('all')
  const [villageFilter, setVillageFilter] = useState(initialVillageParam)
  const [onlineRows, setOnlineRows] = useState({
    businesses: emptyRows,
    messages: emptyRows,
    requests: emptyRows,
    profiles: emptyRows,
    notifications: emptyRows,
    statusHistory: emptyRows,
    reminders: emptyRows,
    loading: true,
    error: false,
    schemaError: '',
  })
  const [quickAlert, setQuickAlert] = useState(null)
  const quickHandledRef = useRef(false)
  const [realtimeState, setRealtimeState] = useState({ status: 'CONNECTING', error: '' })
  const [editor, setEditor] = useState(!administrator && params.get('add') === '1' ? 'new' : null)
  const [categoryEditor, setCategoryEditor] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [detailRequest, setDetailRequest] = useState(null)
  const [photoPreview, setPhotoPreview] = useState(null)
  const [rejectModal, setRejectModal] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectError, setRejectError] = useState('')
  const [busy, setBusy] = useState(false)
  const [fault, setFault] = useState(false)
  const [message, setMessage] = useState('')
  const active = useRef(false)
  const loadSequence = useRef(0)
  const api = onlineApi

  const reload = useCallback(async () => {
    if (!user || !supabase) return
    const sequence = ++loadSequence.current
    try {
      const [businesses, messages, reqRes, profilesRes, notifRes] = await Promise.all([
        managedBusinesses(user.id, administrator),
        administrator ? onlineApi.loadReports() : onlineApi.loadEnquiries(),
        onlineApi.loadRegistrationRequests().then((data) => ({ ok: true, data })).catch((err) => ({ ok: false, data: emptyRows, error: err?.message || 'Error' })),
        administrator ? onlineApi.loadProfiles().then((data) => ({ ok: true, data })).catch((err) => ({ ok: false, data: emptyRows, error: err?.message || 'Error' })) : Promise.resolve({ ok: true, data: emptyRows }),
        onlineApi.loadNotifications(administrator, user.id).then((data) => ({ ok: true, data })).catch(() => ({ ok: true, data: emptyRows })),
      ])
      const shopIds = businesses.map((item) => item.id)
      const [statusHistory, reminders] = !administrator && shopIds.length > 0
        ? await Promise.all([
            onlineApi.loadStatusHistory(shopIds).catch(() => emptyRows),
            onlineApi.loadOwnerReminders().catch(() => emptyRows),
          ])
        : [emptyRows, emptyRows]
      const schemaError = !reqRes.ok ? reqRes.error : (!profilesRes.ok ? profilesRes.error : '')
      console.info('[ASR LIVE] Dashboard data loaded:', {
        role: administrator ? 'ADMIN' : 'SHOP_OWNER',
        businesses: businesses.length,
        requests: reqRes.data.length,
        pendingRequests: reqRes.data.filter((r) => r.status === 'pending').length,
        notifications: notifRes.data.length,
        reminders: reminders.length,
        schemaError: schemaError || null,
      })
      if (sequence === loadSequence.current) {
        setOnlineRows({
          businesses,
          messages,
          requests: reqRes.data,
          profiles: profilesRes.data,
          notifications: notifRes.data,
          statusHistory,
          reminders,
          loading: false,
          error: false,
          schemaError,
        })
      }
    } catch (err) {
      console.error('[ASR LIVE] Dashboard reload failed:', { code: err?.code, message: err?.message })
      if (sequence === loadSequence.current) setOnlineRows((rows) => ({ ...rows, loading: false, error: true }))
    }
  }, [user, administrator])

  useEffect(() => {
    if (!supabase || !user?.id) return undefined
    let timer
    let activeChannel = true
    const triggerReload = (payload) => {
      if (payload) {
        console.info('[ASR LIVE] Realtime change event received:', {
          table: payload.table,
          eventType: payload.eventType,
          id: payload.new?.id || payload.old?.id || null,
        })
      }
      clearTimeout(timer)
      timer = setTimeout(() => { void reload(); void refreshProfile() }, 250)
    }
    const channelName = `asr-dashboard-${type}-${user.id}`
    let channel = supabase.channel(channelName)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'directory_changes' }, triggerReload)
    if (administrator) {
      channel = channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'registration_requests' }, triggerReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'businesses' }, triggerReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'business_photos' }, triggerReload)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, triggerReload)
    } else {
      channel = channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'businesses', filter: `owner_id=eq.${user.id}` }, triggerReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'business_photos' }, triggerReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'registration_requests', filter: `user_id=eq.${user.id}` }, triggerReload)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, triggerReload)
    }
    channel.subscribe((status, err) => {
      console.info('[ASR LIVE] Realtime subscription status:', { channel: channelName, status, error: err?.message || null })
      if (!activeChannel) return
      setRealtimeState({ status, error: err?.message || '' })
      if (status === 'SUBSCRIBED') void reload()
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void reload()
        void refreshProfile()
      }
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    void reload()
    const poll = setInterval(() => { void reload(); void refreshProfile() }, 20000)
    return () => {
      activeChannel = false
      ++loadSequence.current
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
      void supabase.removeChannel(channel)
    }
  }, [type, user?.id, administrator, reload, refreshProfile])

  async function run(task, success = 'savedMessage') {
    if (active.current) return false
    active.current = true
    setBusy(true)
    setFault(false)
    setMessage('')
    try {
      await task()
      await Promise.all([reload(), refreshDirectory(), refreshProfile()])
      if (success) setMessage(success)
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

  const businesses = onlineRows.businesses
  const messages = onlineRows.messages
  const rawRequests = onlineRows.requests
  const allProfiles = onlineRows.profiles
  const profileMap = new Map(allProfiles.map((p) => [p.id, p]))
  const requestShopIds = new Set(rawRequests.map((r) => r.shop_id))
  const fallbackRequests = administrator
    ? businesses
      .filter((b) => !requestShopIds.has(b.id) && (b.moderation === 'pending' || b.moderation === 'rejected'))
      .map((b) => {
        const owner = profileMap.get(b.owner_id)
        return {
          id: 'shop:' + b.id,
          shop_id: b.id,
          user_id: b.owner_id,
          owner_name: owner?.display_name || t('ownerPortal'),
          mobile: b.phone || owner?.mobile || '—',
          email: '',
          shop_name: b.name,
          category_id: b.category_id,
          shop_address: b.address,
          village: b.village,
          district: b.district,
          google_maps_url: b.google_maps_url,
          status: b.moderation,
          rejection_reason: owner?.rejection_reason || null,
          created_at: b.created_at || b.updated_at,
          isFallback: true,
        }
      })
    : emptyRows
  const requests = [...rawRequests, ...fallbackRequests]
  const notifications = onlineRows.notifications
  const statusHistory = onlineRows.statusHistory
  const reminders = onlineRows.reminders
  const reminderMap = useMemo(() => new Map(reminders.map((item) => [item.shop_id, item])), [reminders])

  // Register Service Worker & handle 1-click notification actions
  useEffect(() => {
    if (administrator) return undefined
    void registerStatusServiceWorker()
    const onMessage = (event) => {
      const payload = event?.data
      if (payload?.type !== 'ASR_QUICK_STATUS') return
      const allowed = new Set(['open', 'closed', 'temporary', 'emergency'])
      if (payload.shopId && allowed.has(payload.status)) {
        void run(() => api.setStatus(payload.shopId, payload.status), 'statusUpdatedByOwnerSuccess')
        setQuickAlert(null)
      }
    }
    navigator.serviceWorker?.addEventListener?.('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener?.('message', onMessage)
  }, [administrator])

  // Handle /owner?quick=<shopId>&status=<code> deep link from mobile notification tap
  useEffect(() => {
    if (administrator || onlineRows.loading || quickHandledRef.current) return
    const qShop = params.get('quick')
    const qStatus = params.get('status')
    if (!qShop) return
    const match = businesses.find((item) => item.id === qShop)
    if (!match) return
    quickHandledRef.current = true
    const allowed = new Set(['open', 'closed', 'temporary', 'emergency'])
    if (qStatus && allowed.has(qStatus)) {
      void run(() => api.setStatus(match.id, qStatus), 'statusUpdatedByOwnerSuccess')
      setQuickAlert(null)
    } else {
      setQuickAlert({
        shopId: match.id,
        shopName: localValue(match, 'name', language),
        kind: 'open',
        targetTime: learnUsualUpdateTimes(statusHistory.filter((r) => r.shop_id === match.id), match.hours || []).openTime,
      })
    }
  }, [administrator, onlineRows.loading, businesses, statusHistory, language])

  // Check every 30s if any approved shop is within the 10-minute reminder window
  useEffect(() => {
    if (administrator || onlineRows.loading || !businesses.length) return undefined
    const checkReminders = () => {
      const todayKey = currentIstDateKey()
      const approved = businesses.filter((b) => b.moderation === 'approved')
      for (const shop of approved) {
        const rem = reminderMap.get(shop.id)
        if (rem && rem.enabled === false) continue
        const learned = learnUsualUpdateTimes(statusHistory.filter((r) => r.shop_id === shop.id), shop.hours || [])
        const lead = Number(rem?.lead_minutes || 10)
        const openTime = rem?.usual_open_time ? String(rem.usual_open_time).slice(0, 5) : learned.openTime
        const closeTime = rem?.usual_close_time ? String(rem.usual_close_time).slice(0, 5) : learned.closeTime
        const shopName = localValue(shop, 'name', language)

        const openWin = computeReminderWindow(openTime, lead)
        if (openWin.isDue && rem?.last_notified_open_date !== todayKey) {
          setQuickAlert({ shopId: shop.id, shopName, kind: 'open', targetTime: openTime })
          void showSmartStatusNotification({ shopId: shop.id, shopName, kind: 'open', targetTimeLabel: formatTime12h(openTime), leadMinutes: lead })
          if (rem) void onlineApi.markReminderSent(shop.id, 'open', todayKey).catch(() => {})
          break
        }
        const closeWin = computeReminderWindow(closeTime, lead)
        if (closeWin.isDue && rem?.last_notified_close_date !== todayKey) {
          setQuickAlert({ shopId: shop.id, shopName, kind: 'closed', targetTime: closeTime })
          void showSmartStatusNotification({ shopId: shop.id, shopName, kind: 'closed', targetTimeLabel: formatTime12h(closeTime), leadMinutes: lead })
          if (rem) void onlineApi.markReminderSent(shop.id, 'closed', todayKey).catch(() => {})
          break
        }
      }
    }
    checkReminders()
    const interval = setInterval(checkReminders, 30000)
    return () => clearInterval(interval)
  }, [administrator, onlineRows.loading, businesses, reminderMap, statusHistory, language])

  async function handleSaveReminder(shopId, fields) {
    await run(() => api.saveOwnerReminder({ shop_id: shopId, owner_id: user.id, ...fields }), 'reminderSavedMsg')
  }

  async function handleTestReminder({ shopId, shopName, kind, targetTime, leadMinutes }) {
    setQuickAlert({ shopId, shopName, kind, targetTime })
    await showSmartStatusNotification({
      shopId,
      shopName,
      kind,
      targetTimeLabel: formatTime12h(targetTime),
      leadMinutes,
    })
  }

  async function handleQuickStatus(shopId, code) {
    const ok = await run(() => api.setStatus(shopId, code), 'statusUpdatedByOwnerSuccess')
    if (ok) setQuickAlert(null)
  }

  const ownIds = new Set(businesses.map((item) => item.id))
  const inbox = administrator ? messages : messages.filter((item) => ownIds.has(item.business_id))
  const selectedBusiness = businesses.find((item) => item.id === editor)
  const activeDetailRequest = detailRequest
    ? requests.find((item) => item.id === detailRequest.id) || detailRequest
    : null
  const activeDetailShop = activeDetailRequest
    ? businesses.find((item) => item.id === activeDetailRequest.shop_id) || null
    : null
  const tabs = administrator ? adminTabs : ownerTabs
  const number = new Intl.NumberFormat(locale)

  const pendingReqCount = requests.filter((r) => r.status === 'pending').length
  const rejectedReqCount = requests.filter((r) => r.status === 'rejected').length
  const ownerProfiles = allProfiles.filter((p) => p.role === 'SHOP_OWNER')
  const totalShopOwnersCount = Math.max(ownerProfiles.length, new Set(requests.map((r) => r.user_id)).size)
  const approvedOwnersCount = Math.max(
    ownerProfiles.filter((p) => p.account_status === 'APPROVED').length,
    requests.filter((r) => r.status === 'approved').length,
  )
  const activeShopsCount = businesses.filter((b) => b.moderation === 'approved').length

  const ownerProfile = profile
  const latestRequest = requests[0] || null
  const approvedOwnerShops = businesses.filter((b) => b.moderation === 'approved')
  const ownerAccountStatus = ownerProfile?.account_status
    || (approvedOwnerShops.length > 0 ? 'APPROVED' : latestRequest?.status === 'rejected' ? 'REJECTED' : 'PENDING')
  const ownerBlocked = !administrator && !onlineRows.loading
    && (ownerAccountStatus !== 'APPROVED' || (businesses.length > 0 && approvedOwnerShops.length === 0))

  const stats = administrator ? [
    ['totalShopOwners', totalShopOwnersCount, UserRound],
    ['pendingRequests', pendingReqCount, Clock3],
    ['approvedOwners', approvedOwnersCount, ShieldCheck],
    ['rejectedRequests', rejectedReqCount, X],
    ['activeShops', activeShopsCount, Store],
  ] : [
    ['myBusinesses', businesses.length, Store],
    ['approved', approvedOwnerShops.length, BadgeCheck],
    ['enquiries', inbox.filter((item) => item.status === 'new').length, Mail],
  ]

  const pendingCount = pendingReqCount || businesses.filter((business) => business.moderation === 'pending').length
  const areaOptions = useMemo(() => directoryAreas([...businesses, ...catalogBusinesses]), [businesses, catalogBusinesses])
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

  async function handleApproveRequest(reqOrId) {
    const req = typeof reqOrId === 'object' ? reqOrId : requests.find((item) => item.id === reqOrId)
    if (!req) return
    const ok = await run(async () => {
      if (req.isFallback) {
        await api.moderate(req.shop_id, 'approved')
        await api.moderate(req.shop_id, 'verify')
      } else {
        await api.reviewRegistrationRequest(req.id, 'approved', '')
      }
    }, 'approvalNotificationSuccess')
    if (ok) setDetailRequest(null)
  }

  async function handleRejectSubmit(event) {
    event.preventDefault()
    if (!rejectReason.trim()) {
      setRejectError('rejectionReasonRequired')
      return
    }
    setRejectError('')
    const targetReq = rejectModal
    const ok = await run(async () => {
      if (targetReq.isFallback) {
        await api.moderate(targetReq.shop_id, 'rejected')
      } else {
        await api.reviewRegistrationRequest(targetReq.id, 'rejected', rejectReason.trim())
      }
    }, 'rejectionNotificationSuccess')
    if (ok) {
      setRejectModal(null)
      setRejectReason('')
      setDetailRequest(null)
    }
  }

  async function handleUploadPhotos(business, files) {
    await run(async () => {
      const uploaded = [...(business.photos || [])]
      for (const file of files) {
        const added = await api.addPhoto({ id: business.id, photos: uploaded }, file)
        uploaded.push(added)
      }
    }, 'photoUploadedSuccess')
  }

  async function handleDeletePhoto(photo) {
    await run(() => api.deletePhoto(photo), 'photoRemovedSuccess')
  }

  async function handleSaveHours(business, opensAt, closesAt) {
    const nextHours = createHours(opensAt, closesAt, 'hours').map((fallback) => {
      const existing = business.hours?.find((entry) => entry.day === fallback.day)
      if (existing?.mode === 'holiday') return existing
      return fallback
    })
    const payload = {
      name: business.name,
      name_te: business.name_te || '',
      category_id: business.category_id,
      description: business.description || '',
      description_te: business.description_te || '',
      address: business.address,
      address_te: business.address_te || '',
      mandal: business.mandal,
      mandal_te: business.mandal_te || '',
      village: business.village,
      village_te: business.village_te || '',
      district: business.district || 'Alluri Sitharama Raju',
      google_maps_url: business.google_maps_url || '',
      phone: business.phone || '',
      latitude: business.latitude ?? null,
      longitude: business.longitude ?? null,
      dine_in: Boolean(business.dine_in),
      takeaway: Boolean(business.takeaway),
    }
    await run(() => api.saveBusiness(business.id, payload, nextHours), 'savedMessage')
  }

  return <main className="container internal-page dashboard" id="main">
    <Link className="text-button crumb" to="/">{t('backDirectory')}</Link>
    <div className="dashboard-hero">
      <div className="dashboard-hero-main">
        <span className="auth-icon">{administrator ? <ShieldCheck size={29} /> : <Store size={29} />}</span>
        <div>
          <h1>{t(administrator ? 'adminPortal' : 'ownerPortal')}</h1>
          <p>{t(administrator ? 'adminIntro' : 'ownerIntro')}</p>
        </div>
      </div>
      <div className="account-actions">
        <button type="button" className="button button-outline" disabled={busy} onClick={() => { void reload(); void refreshProfile() }}>
          {t('refresh')}
        </button>
        <SignOutButton />
      </div>
    </div>

    <div className="dashboard-connection-row">
      <ConnectionBadge />
      <span className={'status-pill ' + (realtimeState.status === 'SUBSCRIBED' ? 'status-open'
        : realtimeState.status === 'CHANNEL_ERROR' || realtimeState.status === 'TIMED_OUT' ? 'status-pending' : 'status-rejected')}>
        <span className="status-dot" aria-hidden="true" />
        {t(realtimeState.status === 'SUBSCRIBED' ? 'realtimeSubscribed'
          : realtimeState.status === 'CHANNEL_ERROR' || realtimeState.status === 'TIMED_OUT' ? 'realtimeErrorHint' : 'realtimeConnecting')}
      </span>
    </div>
    {(realtimeState.status === 'CHANNEL_ERROR' || realtimeState.status === 'TIMED_OUT') && (
      <Notice error>{t('realtimeErrorHint')}{realtimeState.error ? ` (${realtimeState.error})` : ''}</Notice>
    )}
    {!administrator && profile?.role === 'ADMIN' && (
      <Notice>
        <strong>{t('adminPortal')}:</strong> <Link className="text-button" to="/admin">{t('goToAdminPortal')}</Link>
      </Notice>
    )}

    {administrator && pendingCount > 0 && <div className="admin-pending-alert">
      <Notice>
        <strong>{number.format(pendingCount)} {t('pendingApprovalsAlert')}</strong>
        <button className="text-button" type="button" onClick={() => { setTab(requests.length ? 'requests' : 'businesses'); setFilter('pending') }}>
          {t('reviewPendingNow')}
        </button>
      </Notice>
    </div>}

    {!ownerBlocked && (
      <div className={'dashboard-stats' + (administrator ? ' admin-stats-5' : '')}>
        {stats.map(([label, count, Icon]) => (
          <div key={label}><Icon size={22} /><strong>{number.format(count)}</strong><span>{t(label)}</span></div>
        ))}
      </div>
    )}

    <QuickStatusAlertBanner
      alert={!administrator ? quickAlert : null}
      busy={busy}
      onUpdateStatus={handleQuickStatus}
      onDismiss={() => setQuickAlert(null)}
    />

    <NotificationsPanel
      notifications={notifications}
      busy={busy}
      onMarkRead={(id) => run(() => api.markNotificationRead(id), '')}
    />

    {onlineRows.error && <Notice error>{t('genericError')} <button className="text-button" type="button" onClick={reload}>{t('refresh')}</button></Notice>}
    {onlineRows.schemaError && <Notice error>{t('migrationMissingNotice')} ({onlineRows.schemaError})</Notice>}
    {fault && !editor && !categoryEditor && !removing && !rejectModal && <Notice error>{t('genericError')}</Notice>}
    {message && <Notice>{t(message)}</Notice>}

    {onlineRows.loading ? <Pending /> : ownerBlocked ? (
      <section className="dashboard-listing owner-gate-card">
        <div className="owner-gate-head">
          <RequestStatusBadge status={ownerAccountStatus} />
          <h2>{t(ownerAccountStatus === 'REJECTED' ? 'accountRejectedTitle' : 'accountPendingTitle')}</h2>
        </div>
        {ownerAccountStatus === 'REJECTED' ? (
          <Notice error>
            <strong>{t('rejectedAdminNotice')}</strong>
            {(ownerProfile?.rejection_reason || latestRequest?.rejection_reason) && (
              <p>{t('rejectionReasonHeading')}: {ownerProfile?.rejection_reason || latestRequest?.rejection_reason}</p>
            )}
          </Notice>
        ) : (
          <Notice>
            <strong>{t('registrationSubmittedMessage')}</strong>
            <p>{t('pendingAdminNotice')}</p>
          </Notice>
        )}
        {latestRequest && (
          <div className="owner-profile-grid">
            <div><span className="muted">{t('ownerNameCol')}</span><strong>{latestRequest.owner_name}</strong></div>
            <div><span className="muted">{t('shopNameCol')}</span><strong>{latestRequest.shop_name}</strong></div>
            <div><span className="muted">{t('mobileCol')}</span><strong>{latestRequest.mobile}</strong></div>
            <div><span className="muted">{t('villageTownLabel')}</span><strong>{latestRequest.village}</strong></div>
          </div>
        )}
      </section>
    ) : <>
      {!administrator && (
        <section className="dashboard-listing owner-profile-card" aria-label={t('ownerProfileTitle')}>
          <div className="panel-heading">
            <h2><UserRound size={19} />{t('ownerProfileTitle')}</h2>
            <RequestStatusBadge status={ownerAccountStatus} />
          </div>
          <div className="owner-profile-grid">
            <div><span className="muted">{t('ownerFullName')}</span><strong>{ownerProfile?.display_name || user?.email}</strong></div>
            <div><span className="muted">{t('mobileNumber')}</span><strong>{ownerProfile?.mobile || businesses[0]?.phone || '—'}</strong></div>
            <div><span className="muted">{t('email')}</span><strong>{user?.email}</strong></div>
            <div><span className="muted">{t('activeShops')}</span><strong>{number.format(approvedOwnerShops.length)}</strong></div>
          </div>
        </section>
      )}

      <nav className="dashboard-nav" aria-label={t('dashboard')}>
        {tabs.map(({ id, label, icon: Icon }) => <button type="button" className={id === tab ? 'dashboard-nav-active' : ''}
          key={id} aria-current={id === tab ? 'page' : undefined} onClick={() => { setTab(id); setFault(false); setMessage('') }}>
          <Icon size={18} />{t(label)}
          {id === 'requests' && pendingReqCount > 0 && <span className="nav-badge">{pendingReqCount}</span>}
        </button>)}
      </nav>

      <div className="dashboard-content">
        {tab === 'requests' && administrator && (
          <RegistrationRequestsPanel
            requests={requests}
            businesses={businesses}
            categoryMap={categoryMap}
            busy={busy}
            onView={setDetailRequest}
            onPreviewPhoto={setPhotoPreview}
            onApprove={handleApproveRequest}
            onReject={(req) => { setRejectError(''); setRejectReason(''); setRejectModal(req) }}
          />
        )}
        {tab === 'businesses' && <>
          <div className="panel-heading dashboard-section-heading">
            <h2>{t(administrator ? 'manageListings' : 'shopDetailsTitle')}</h2>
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
            onStatus={(code) => run(() => api.setStatus(business.id, code), 'statusUpdatedByOwnerSuccess')}
            onSaveHours={handleSaveHours}
            onUploadPhotos={handleUploadPhotos}
            onDeletePhoto={handleDeletePhoto}
            onPreviewPhoto={setPhotoPreview}
            reminder={reminderMap.get(business.id)}
            history={statusHistory}
            onSaveReminder={handleSaveReminder}
            onTestReminder={handleTestReminder}
            moderate={(action) => applyModeration(business.id, action)} />)}</div> : <Empty title={t('nonePending')} />}
        </>}
        {tab === 'history' && !administrator && <StatusHistoryList history={statusHistory} businesses={businesses} />}
        {tab === 'categories' && <ManageCategories categories={categories} busy={busy}
          onAdd={() => { setFault(false); setCategoryEditor({}) }}
          onEdit={(item) => { setFault(false); setCategoryEditor(item) }}
          onArchive={(item) => run(() => api.saveCategory({ ...item, active: !item.active }, false))} />}
        {tab === 'monitor' && <StatusMonitor businesses={businesses} />}
        {(tab === 'enquiries' || tab === 'reports') && <Inbox entries={inbox} reports={tab === 'reports'} businesses={businesses} busy={busy}
          onUpdate={(id, status) => run(() => status ? api.setReportState(id, status) : api.markEnquiryRead(id))} />}
      </div>
    </>}

    {(editor === 'new' || selectedBusiness) && <BusinessEditor key={editor} business={selectedBusiness} categories={categories}
      initialVillage={selectedVillage} api={api} run={run} busy={busy} fault={fault} administrator={administrator}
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

    {activeDetailRequest && <Modal title={t('requestDetailsTitle')} onClose={() => { if (!busy) setDetailRequest(null) }} wide>
      <div className="admin-photo-review is-featured">
        <span className="admin-review-label">{t('submittedPhotosCount')} ({activeDetailShop?.photos?.length || 0})</span>
        {activeDetailShop?.photos?.length > 0 ? (
          <div className="admin-photo-strip">
            {activeDetailShop.photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className="admin-photo-tile admin-photo-tile-lg admin-photo-tile-btn"
                title={t('openFullImage')}
                aria-label={t('openFullImage')}
                onClick={() => setPhotoPreview({
                  url: photo.image_url,
                  name: activeDetailRequest.shop_name,
                  category: categoryMap.get(activeDetailRequest.category_id),
                })}
              >
                <ListingImage
                  photo={photo}
                  category={categoryMap.get(activeDetailRequest.category_id)}
                  name={activeDetailRequest.shop_name}
                />
              </button>
            ))}
          </div>
        ) : (
          <p className="muted status-note">{t('noPhotosUploaded')}</p>
        )}
      </div>
      <div className="request-detail-grid">
        <div><span className="muted">{t('ownerNameCol')}</span><strong>{activeDetailRequest.owner_name}</strong></div>
        <div><span className="muted">{t('mobileCol')}</span><strong>{activeDetailRequest.mobile}</strong></div>
        <div><span className="muted">{t('ownerEmailCol')}</span><strong>{activeDetailRequest.email || '—'}</strong></div>
        <div><span className="muted">{t('shopNameCol')}</span><strong>{activeDetailRequest.shop_name}</strong></div>
        <div><span className="muted">{t('categoryCol')}</span><strong>{localValue(categoryMap.get(activeDetailRequest.category_id), 'name', language) || activeDetailRequest.category_id}</strong></div>
        <div><span className="muted">{t('requestStatusCol')}</span><RequestStatusBadge status={activeDetailRequest.status} /></div>
        <div className="form-span-full"><span className="muted">{t('shopAddressLabel')}</span>
          <strong>{[activeDetailRequest.shop_address, activeDetailRequest.village, activeDetailRequest.district].filter(Boolean).join(', ')}</strong>
        </div>
        {activeDetailRequest.google_maps_url && (
          <div className="form-span-full"><span className="muted">{t('fullLocationLabel')}</span>
            <a className="text-button" href={activeDetailRequest.google_maps_url} target="_blank" rel="noopener noreferrer">
              <MapPin size={14} />{activeDetailRequest.google_maps_url}
            </a>
          </div>
        )}
        <div><span className="muted">{t('regDateCol')}</span><strong>{fullTimestamp(activeDetailRequest.created_at, language)}</strong></div>
        {activeDetailRequest.rejection_reason && (
          <div className="form-span-full"><Notice error><strong>{t('rejectionReasonHeading')}:</strong> {activeDetailRequest.rejection_reason}</Notice></div>
        )}
      </div>
      <div className="form-actions">
        <button type="button" className="button button-outline" disabled={busy} onClick={() => setDetailRequest(null)}>{t('close')}</button>
        {activeDetailRequest.status !== 'rejected' && (
          <button type="button" className="button button-danger" disabled={busy} onClick={() => {
            setRejectError(''); setRejectReason(''); setRejectModal(activeDetailRequest)
          }}>{t('rejectAction')}</button>
        )}
        {activeDetailRequest.status !== 'approved' && (
          <button type="button" className="button button-primary" disabled={busy} onClick={() => handleApproveRequest(activeDetailRequest)}>
            <CheckCircle2 size={15} />{t('approveAction')}
          </button>
        )}
      </div>
    </Modal>}

    {photoPreview && <Modal title={photoPreview.name || t('photoPreviewTitle')} onClose={() => setPhotoPreview(null)} wide>
      <div className="photo-preview-frame">
        {photoPreview.url ? (
          <img className="photo-preview-img" src={photoPreview.url} alt={photoPreview.name || t('photoPreviewTitle')} />
        ) : (
          <p className="muted status-note">{t('noPhotosUploaded')}</p>
        )}
      </div>
      <div className="form-actions photo-preview-actions">
        {photoPreview.url && (
          <a className="button button-outline" href={photoPreview.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={15} />{t('openFullImage')}
          </a>
        )}
        <button type="button" className="button button-primary" onClick={() => setPhotoPreview(null)}>{t('close')}</button>
      </div>
    </Modal>}

    {rejectModal && <Modal title={t('rejectAction')} onClose={() => { if (!busy) setRejectModal(null) }}>
      <form className="form-stack" onSubmit={handleRejectSubmit}>
        <p><strong>{rejectModal.owner_name}</strong> · {rejectModal.shop_name}</p>
        <label>{t('rejectionReasonLabel')} *
          <textarea
            rows={3}
            required
            maxLength={500}
            placeholder={t('rejectionReasonPlaceholder')}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </label>
        {(rejectError || fault) && <Notice error>{t(rejectError || 'genericError')}</Notice>}
        <div className="form-actions">
          <button type="button" className="button button-outline" disabled={busy} onClick={() => setRejectModal(null)}>{t('cancel')}</button>
          <button type="submit" className="button button-danger" disabled={busy}>{t(busy ? 'loading' : 'confirmRejection')}</button>
        </div>
      </form>
    </Modal>}
  </main>
}
