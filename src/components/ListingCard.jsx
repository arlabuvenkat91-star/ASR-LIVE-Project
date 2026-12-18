import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Clock3, Heart, Info, MapPin, Navigation, Phone, ShieldCheck, Store } from 'lucide-react'
import { m } from 'framer-motion'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import {
  availability, computeTrustScore, directionsUrl, distanceKm, fullTimestamp, hoursLabel, indiaWeekday, localValue,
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

export function TrustBadge({ business, now, trustworthy }) {
  const { t } = useLanguage()
  const trust = computeTrustScore(business, now, trustworthy)
  return <span className={'trust-badge trust-' + trust.tier} title={t('trustScoreTitle') + ': ' + trust.score + '/100'}>
    <ShieldCheck size={13} aria-hidden="true" />
    <span>{t('trustShort')} <strong>{trust.score}/100</strong></span>
  </span>
}

export function TrustGauge({ business, openReports = 0, ratingAvg = null }) {
  const { t } = useLanguage()
  const { now, trustworthy } = useDirectory()
  const trust = computeTrustScore(business, now, trustworthy, { openReports, ratingAvg })
  const arcLength = 141.37
  const dashOffset = arcLength * (1 - trust.score / 100)
  const tierLabel = trust.tier === 'high' ? 'trustHigh' : trust.tier === 'medium' ? 'trustMedium' : 'trustLow'
  const factors = [
    { key: 'trustFactorFresh', ok: trust.fresh },
    { key: 'trustFactorIdentity', ok: trust.verified },
    { key: 'trustFactorProfile', ok: trust.hasHours && trust.hasLocation },
    { key: trust.openReports > 0 ? 'trustFactorFlagged' : 'trustFactorReports', ok: trust.openReports === 0 },
  ]
  return <section className={'detail-panel trust-panel trust-' + trust.tier} aria-label={t('trustScoreTitle')}>
    <div className="panel-heading">
      <h2><ShieldCheck size={20} />{t('trustScoreTitle')}</h2>
      <span className="trust-tier-pill">{t(tierLabel)}</span>
    </div>
    <div className="trust-gauge-wrap">
      <svg className="trust-gauge-svg" viewBox="0 0 120 72" aria-hidden="true">
        <path className="trust-arc-track" d="M 15 62 A 45 45 0 0 1 105 62" />
        <path className="trust-arc-fill" d="M 15 62 A 45 45 0 0 1 105 62"
          style={{ strokeDasharray: arcLength, strokeDashoffset: dashOffset }} />
      </svg>
      <div className="trust-gauge-readout">
        <strong>{trust.score}<span>/100</span></strong>
      </div>
    </div>
    <div className="trust-bar-track" aria-hidden="true">
      <span className="trust-bar-fill" style={{ width: trust.score + '%' }} />
    </div>
    <ul className="trust-factors">
      {factors.map(({ key, ok }) => <li key={key} className={ok ? 'factor-ok' : 'factor-warn'}>
        <span className="factor-dot" aria-hidden="true" />{t(key)}
      </li>)}
    </ul>
  </section>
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
      <div className="card-kicker">
        <span className="card-category">{localValue(category, 'name', language) || t('other')}</span>
        <div className="card-kicker-meta">
          <TrustBadge business={business} now={now} trustworthy={trustworthy} />
          <Verification business={business} />
        </div>
      </div>
      <h3><Link to={'/business/' + business.id}>{name}</Link></h3>
      <div className="card-info">
        <div><MapPin size={16} /><span>{[address, village, mandal !== village && mandal, business.district && business.district !== mandal && business.district].filter(Boolean).join(', ')}</span></div>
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
