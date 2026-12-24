import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Camera, Check, ChevronLeft, ChevronRight, Clock3, Copy, ExternalLink, Flag, Mail, MapPin, Phone, Share2, Star, Utensils } from 'lucide-react'
import { useLanguage } from '../lib/language'
import { useDirectory } from '../lib/directory'
import { onlineApi } from '../lib/api'
import { availability, dayKeys, fullTimestamp, hasPoint, hoursLabel, indiaWeekday, localValue, statusLabels } from '../lib/domain'
import { DirectoryNotice, Empty, Modal, Notice, Pending } from '../components/Shell'
import { ListingActions, ListingImage, SavedButton, StatusPill, TrustGauge, UpdatedTime, Verification } from '../components/ListingCard'

const LeafletMap = lazy(() => import('../components/LeafletMap'))
const observedStatuses = ['observedOpen', 'observedClosed', 'observedTemporary']
const listingIssues = ['wrongHours', 'wrongContact', 'duplicate', 'other']
const actionKeys = { enquiry: 'sendEnquiry', report: 'reportStatus', review: 'writeReview' }
const messages = { enquiry: 'enquirySaved', report: 'reportSaved', review: 'reviewSaved' }

function CustomerAction({ kind, business, onClose, onSaved }) {
  const { t } = useLanguage()
  const { user, online } = useDirectory()
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const needsAccount = !user
  const offline = !online

  async function submit(event) {
    event.preventDefault()
    if (busy || offline) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setFailure('')
    try {
      const tasks = { report: onlineApi.sendReport, enquiry: onlineApi.sendEnquiry, review: onlineApi.sendReview }
      await tasks[kind](business.id, fields)
      onSaved(kind)
    } catch (error) {
      setFailure(kind === 'report' && error?.code === '23505' ? 'reportAlreadyOpen' : 'genericError')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title={t(actionKeys[kind])} onClose={onClose}>
    {offline && <Notice>{t('actionOffline')}</Notice>}
    {needsAccount ? !offline && <Link className="button button-primary" to={'/account?return=' +
      encodeURIComponent('/business/' + business.id + '?action=' + kind)}>{t('useAccount')}</Link>
      : <form className="form-stack" onSubmit={submit}>
        {kind === 'report' && <>
          <label>{t('reason')}<select name="reason" defaultValue="" required>
            <option value="" disabled>{t('chooseReason')}</option>
            <optgroup label={t('observedStatus')}>
              {observedStatuses.map((key) => <option key={key} value={key}>{t(key)}</option>)}
            </optgroup>
            <optgroup label={t('listingIssues')}>
              {listingIssues.map((key) => <option key={key} value={key}>{t(key)}</option>)}
            </optgroup>
          </select></label>
          <p className="muted">{t('reportStatusHint')}</p>
        </>}
        {kind === 'review' && <label>{t('rating')}<select name="rating" defaultValue="5">
          {[5, 4, 3, 2, 1].map((rating) => <option value={rating} key={rating}>{rating} / 5</option>)}
        </select></label>}
        {kind === 'enquiry' && <label>{t('replyEmail')}<input type="email" name="reply_email" maxLength={254} required
          defaultValue={user?.email || ''} /><small>{t('replyHint')}</small></label>}
        <label>{t(kind === 'review' ? 'review' : 'message')}<textarea name="message" rows={4} maxLength={kind === 'enquiry' ? 1500 : 1000}
          required={kind !== 'report'} /></label>
        {failure && <Notice error>{t(failure)}</Notice>}
        <div className="form-actions"><button className="button button-outline" type="button" onClick={onClose}>{t('cancel')}</button>
          <button className="button button-primary" type="submit" disabled={busy || offline}>{t(busy ? 'loading' : 'submit')}</button>
        </div>
      </form>}
  </Modal>
}

function MenuSection({ business, showMedia }) {
  const { language, t, locale } = useLanguage()
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
  return <section className="detail-panel">
    <h2><Utensils size={21} />{t('foodMenu')}</h2>
    <div className="service-list">
      <span>{t('dineIn')} <strong>{t(business.dine_in ? 'available' : 'unavailable')}</strong></span>
      <span>{t('takeaway')} <strong>{t(business.takeaway ? 'available' : 'unavailable')}</strong></span>
    </div>
    {business.menu.length ? <div className="food-grid">{business.menu.map((item) => <article className="food-card" key={item.id}>
      {showMedia && item.image_url && <div className="food-photo"><ListingImage photo={item} name={localValue(item, 'name', language)} /></div>}
      <div>
        <h3>{localValue(item, 'name', language)}</h3>
        {item.description && <p>{localValue(item, 'description', language)}</p>}
        <span className="food-price">{currency.format(item.price)}</span>
        {!item.available && <span className="quiet-badge">{t('unavailable')}</span>}
      </div>
    </article>)}</div> : <p className="muted">{t('noMenu')}</p>}
  </section>
}

function Reviews({ business, refreshKey, onWrite }) {
  const { t, language } = useLanguage()
  const [loaded, setLoaded] = useState({ id: null, entries: [], error: false })
  useEffect(() => {
    let live = true
    void onlineApi.loadReviews(business.id).then((entries) => {
      if (live) setLoaded({ id: business.id, entries, error: false })
    }).catch(() => {
      if (live) setLoaded({ id: business.id, entries: [], error: true })
    })
    return () => { live = false }
  }, [business.id, refreshKey])
  const entries = loaded.id === business.id ? loaded.entries : []
  return <section className="detail-panel">
    <div className="panel-heading"><h2><Star size={21} />{t('reviews')}</h2>
      <button className="button button-outline" type="button" onClick={onWrite}>{t('writeReview')}</button></div>
    {loaded.error && <Notice error>{t('genericError')}</Notice>}
    {!loaded.error && (entries.length ? <div className="review-list">{entries.map((review) => <article key={review.id}>
      <div><strong>{t('localVisitor')}</strong><span title={fullTimestamp(review.created_at, language)}><Star size={14} fill="currentColor" />
        {review.rating} / 5</span></div>
      <p>{review.body}</p>
    </article>)}</div> : <p className="muted">{t('noReviews')}</p>)}
  </section>
}

function BusinessContent({ business }) {
  const { t, language } = useLanguage()
  const { categoryMap, now, trustworthy, origin, online, showMedia } = useDirectory()
  const location = useLocation()
  const initialAction = new URLSearchParams(location.search).get('action')
  const [dialog, setDialog] = useState(Object.hasOwn(actionKeys, initialAction) ? initialAction : null)
  const [success, setSuccess] = useState('')
  const [reviewVersion, setReviewVersion] = useState(0)
  const [photoIndex, setPhotoIndex] = useState(0)
  const [viewerOpen, setViewerOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const activePhoto = business.photos[photoIndex] || business.photos[0] || null
  const category = categoryMap.get(business.category_id)
  const name = localValue(business, 'name', language)
  const code = availability(business, now, trustworthy)
  const shareUrl = window.location.origin + '/business/' + encodeURIComponent(business.id)
  const whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(`${name} — ${t(statusLabels[code] || statusLabels.unconfirmed)} · ASR LIVE: ${shareUrl}`)
  const address = localValue(business, 'address', language)
  const village = localValue(business, 'village', language)
  const mandal = localValue(business, 'mandal', language)
  const today = indiaWeekday(now)
  const hasMenu = category?.icon === 'restaurants' || category?.icon === 'coffee' || business.menu.length > 0
  function onSaved(kind) {
    setDialog(null)
    setSuccess(messages[kind])
    if (kind === 'review') setReviewVersion((version) => version + 1)
  }

  return <main className="container internal-page business-page" id="main">
    <Link className="text-button crumb" to="/">{t('backDirectory')}</Link>
    <DirectoryNotice />
    <div className={'detail-top' + (showMedia ? '' : ' detail-top-compact')}>
      {showMedia && <div className="detail-gallery">
        <div className="detail-image">
          {activePhoto?.image_url ? (
            <button
              type="button"
              className="detail-image-btn"
              title={t('clickToViewPhoto')}
              aria-label={t('clickToViewPhoto')}
              onClick={() => setViewerOpen(true)}
            >
              <ListingImage photo={activePhoto} name={name} category={category} eager />
              <span className="detail-photo-pill">
                <Camera size={14} aria-hidden="true" />
                {business.photos.length > 1 ? `${photoIndex + 1} / ${business.photos.length}` : t('clickToViewPhoto')}
              </span>
            </button>
          ) : (
            <ListingImage photo={activePhoto} name={name} category={category} eager />
          )}
          <SavedButton business={business} />
        </div>
        {business.photos.length > 1 && <div className="gallery-thumbs">{business.photos.map((photo, index) =>
          <button type="button" key={photo.id} aria-pressed={photoIndex === index} aria-label={t('photos') + ' ' + (index + 1)}
            onClick={() => setPhotoIndex(index)}><ListingImage photo={photo} name="" category={category} /></button>)}</div>}
      </div>}
      <div className="detail-summary">
        <div className="card-kicker"><span className="card-category">{localValue(category, 'name', language) || t('other')}</span><Verification business={business} /></div>
        <div className="detail-title"><h1>{name}</h1>{!showMedia && <SavedButton business={business} />}</div>
        <p className="detail-address"><MapPin size={19} />{[address, village, mandal !== village && mandal, business.district && business.district !== mandal && business.district, t('region')].filter(Boolean).join(', ')}</p>
        <p className="detail-address"><Phone size={18} />{business.phone || t('phoneUnavailable')}</p>
        <div className="detail-status">
          <div><StatusPill code={code} /><UpdatedTime business={business} exact /></div>
          <p>{t(code === 'unconfirmed' ? 'statusUnknownNote' : 'statusOwnerNote')}</p>
        </div>
        <ListingActions business={business} />
        <div className="detail-secondary-actions">
          <button className="text-button" type="button" onClick={() => setDialog('enquiry')}><Mail size={16} />{t('sendEnquiry')}</button>
          <button className="text-button" type="button" onClick={() => setDialog('report')}><Flag size={15} />{t('reportStatus')}</button>
          <a className="text-button" href={whatsappUrl} target="_blank" rel="noopener noreferrer"><Share2 size={15} />{t('shareWhatsApp')}</a>
          <button className="text-button" type="button" onClick={() => {
            navigator.clipboard?.writeText(shareUrl).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }).catch(() => {})
          }}>{copied ? <Check size={15} /> : <Copy size={15} />}{t(copied ? 'copiedLink' : 'copyShopLink')}</button>
        </div>
      </div>
    </div>
    {success && <Notice>{t(success)}</Notice>}
    <div className="detail-columns">
      <div className="detail-stack">
        {localValue(business, 'description', language) && <section className="detail-panel"><h2>{t('aboutBusiness')}</h2>
          <p className="preserve-lines muted">{localValue(business, 'description', language)}</p></section>}
        {hasMenu && <MenuSection business={business} showMedia={showMedia} />}
        {online && <Reviews business={business} refreshKey={reviewVersion} onWrite={() => setDialog('review')} />}
      </div>
      <div className="detail-stack">
        <TrustGauge business={business} />
        <section className="detail-panel">
          <h2><Clock3 size={21} />{t('openingHours')}</h2><p className="muted">{t('openingHoursHint')}</p>
          <dl className="hours-list">{[1, 2, 3, 4, 5, 6, 0].map((day) => <div key={day} className={day === today ? 'today-hour' : ''}>
            <dt>{t(dayKeys[day])}</dt><dd>{hoursLabel(business.hours.find((item) => item.day === day), language, t)}</dd>
          </div>)}</dl>
        </section>
        {showMedia && hasPoint(business) && <section className="detail-panel map-panel"><h2><MapPin size={21} />{t('location')}</h2>
          <Suspense fallback={<Pending compact />}><LeafletMap businesses={[business]} origin={origin} compact /></Suspense>
        </section>}
      </div>
    </div>
    {dialog && <CustomerAction kind={dialog} business={business} onClose={() => setDialog(null)} onSaved={onSaved} />}
    {viewerOpen && activePhoto?.image_url && <Modal title={name} onClose={() => setViewerOpen(false)} wide>
      <div className="photo-preview-frame">
        <img className="photo-preview-img" src={activePhoto.image_url} alt={name} />
      </div>
      <div className="form-actions photo-preview-actions">
        {business.photos.length > 1 && (
          <div className="photo-viewer-nav">
            <button
              type="button"
              className="button button-outline"
              onClick={() => setPhotoIndex((index) => (index - 1 + business.photos.length) % business.photos.length)}
            >
              <ChevronLeft size={16} />{photoIndex + 1} / {business.photos.length}
            </button>
            <button
              type="button"
              className="button button-outline"
              onClick={() => setPhotoIndex((index) => (index + 1) % business.photos.length)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
        <a className="button button-outline" href={activePhoto.image_url} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={15} />{t('openFullImage')}
        </a>
        <button type="button" className="button button-primary" onClick={() => setViewerOpen(false)}>{t('close')}</button>
      </div>
    </Modal>}
  </main>
}

export default function Business() {
  const { id } = useParams()
  const { t } = useLanguage()
  const { businesses, loading } = useDirectory()
  const business = businesses.find((item) => item.id === id)
  if (loading) return <main id="main" className="container internal-page"><Pending /></main>
  if (!business) return <main id="main" className="container internal-page">
    <DirectoryNotice />
    <Empty title={t('businessNotFound')}><Link className="button button-primary" to="/">{t('backDirectory')}</Link></Empty>
  </main>
  return <BusinessContent key={business.id} business={business} />
}
