import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Clock3, Heart, Info, MapPin, Navigation, Phone, Store } from 'lucide-react'
import { m } from 'framer-motion'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import {
  availability, directionsUrl, distanceKm, fullTimestamp, hoursLabel, indiaWeekday, localValue,
  SAMPLE_PHONE, statusLabels, timestampLabel,
} from '../lib/domain'
import { categoryIcons } from './icons'
import { Modal, Pending } from './Shell'

const LeafletMap = lazy(() => import('./LeafletMap'))

export function StatusPill({ code, demo = false }) {
  const { t } = useLanguage()
  const label = t(statusLabels[code] || statusLabels.unconfirmed)
  return <span className={'status-pill status-' + code}>
    <span className="status-dot" aria-hidden="true" />{label}{demo && <small>{t('demo')}</small>}
  </span>
}

export function ListingImage({ photo, name, category, eager = false }) {
  const [failedSource, setFailedSource] = useState(null)
  const Icon = categoryIcons[category?.icon] || Store
  const source = photo?.image_url
  return source && failedSource !== source
    ? <img src={source} alt={name} loading={eager ? 'eager' : 'lazy'} decoding="async"
        onError={() => setFailedSource(source)} />
    : <span className={'photo-placeholder tone-' + (category?.tone || 'mint')}><Icon size={47} strokeWidth={1.25} /></span>
}

export function SavedButton({ business }) {
  const { saved, toggleSaved } = useDirectory()
  const { t } = useLanguage()
  const [pending, setPending] = useState(false)
  const [fault, setFault] = useState(false)
  const checked = saved.has(business.id)
  return <>
    <button className={'save-button' + (checked ? ' is-saved' : '')} type="button"
      disabled={pending} aria-pressed={checked} title={t(checked ? 'unsaveBusiness' : 'saveBusiness')}
      aria-label={t(checked ? 'unsaveBusiness' : 'saveBusiness')} onClick={async () => {
        setPending(true)
        setFault(false)
        try { await toggleSaved(business.id) } catch { setFault(true) } finally { setPending(false) }
      }}><Heart size={18} strokeWidth={2} fill={checked ? 'currentColor' : 'none'} /></button>
    {fault && <span className="save-error" role="alert">{t('genericError')}</span>}
  </>
}

export function ListingActions({ business, includeDetails = false }) {
  const { t } = useLanguage()
  const { online, origin } = useDirectory()
  const [dialog, setDialog] = useState(null)
  const onClose = () => setDialog(null)
  return <>
    <div className="listing-actions">
      {business.demo
        ? <button className="button button-call" type="button" onClick={() => setDialog('call')}><Phone size={15} />{t('call')}</button>
        : business.phone
          ? <a className="button button-call" href={'tel:' + business.phone.replace(/[^\d+]/g, '')}><Phone size={15} />{t('call')}</a>
          : <button className="button button-call" type="button" disabled><Phone size={15} />{t('call')}</button>}
      {business.demo
        ? <button className="button button-outline" type="button" onClick={() => setDialog('directions')}><Navigation size={15} />{t('directions')}</button>
        : <a className="button button-outline" href={directionsUrl(business, origin)} target="_blank"
            rel="noopener noreferrer"><Navigation size={15} />{t('directions')}</a>}
      {includeDetails && <Link className="button button-details" to={'/business/' + business.id}>{t('details')}</Link>}
    </div>
    {dialog === 'call' && <Modal title={t('samplePhone')} onClose={onClose}>
      <p className="muted">{t('samplePhoneHint')}</p><p className="example-number">{SAMPLE_PHONE}</p>
    </Modal>}
    {dialog === 'directions' && <Modal title={t('sampleLocation')} onClose={onClose} wide>
      <p className="muted">{t('sampleLocationHint')}</p>
      {online && <Suspense fallback={<Pending compact />}><LeafletMap businesses={[business]} compact /></Suspense>}
    </Modal>}
  </>
}

export function UpdatedTime({ business, exact = false }) {
  const { t, language } = useLanguage()
  const { now } = useDirectory()
  const timestamp = business.status?.reported_at
  const full = fullTimestamp(timestamp, language)
  if (!full) return <span>{t('noStatusUpdate')}</span>
  return <span>{t(business.demo ? 'sampleUpdated' : 'statusTimestamp')} <time dateTime={timestamp}
    title={full}>{exact ? full : timestampLabel(timestamp, language, now, t)}</time></span>
}

export function Verification({ business }) {
  const { t } = useLanguage()
  if (business.demo) return null
  const Icon = business.verified_at ? BadgeCheck : Info
  return <span className={'verification' + (business.verified_at ? ' verified' : '')}><Icon size={15} />
    {t(business.verified_at ? 'verified' : 'unverified')}</span>
}

export function ListingCard({ business, eager }) {
  const { language, t, locale } = useLanguage()
  const { categoryMap, now, trustworthy, origin, showMedia } = useDirectory()
  const category = categoryMap.get(business.category_id)
  const name = localValue(business, 'name', language)
  const address = localValue(business, 'address', language)
  const village = localValue(business, 'village', language)
  const mandal = localValue(business, 'mandal', language)
  const today = business.hours.find((item) => item.day === indiaWeekday(now))
  const distance = distanceKm(business, origin)
  return <m.article className="listing-card" initial={showMedia && { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.24 }}>
    <div className={'card-image' + (showMedia ? '' : ' card-image-compact')}>
      {showMedia && <Link to={'/business/' + business.id} className="card-image-link" aria-label={name}>
        <ListingImage photo={business.photos[0]} name={name} category={category} eager={eager} />
      </Link>}
      <div className="card-status"><StatusPill code={availability(business, now, trustworthy)} demo={business.demo} /></div>
      <SavedButton business={business} />
    </div>
    <div className="card-body">
      <div className="card-kicker"><span className="card-category">{localValue(category, 'name', language) || t('other')}</span><Verification business={business} /></div>
      <h3><Link to={'/business/' + business.id}>{name}</Link></h3>
      <div className="card-info">
        <div><MapPin size={16} /><span>{[address, village, mandal !== village && mandal].filter(Boolean).join(', ')}</span></div>
        <div><Clock3 size={16} /><span>{t('hoursToday')} · {hoursLabel(today, language, t)}</span></div>
        <div><Phone size={15} /><span>{business.demo ? SAMPLE_PHONE : business.phone || t('phoneUnavailable')}</span></div>
      </div>
      <div className="card-update">
        <UpdatedTime business={business} />
        {Number.isFinite(distance) && <span>{new Intl.NumberFormat(locale, { maximumFractionDigits: 1, style: 'unit', unit: 'kilometer' }).format(distance)}</span>}
      </div>
      <ListingActions business={business} includeDetails />
    </div>
  </m.article>
}
