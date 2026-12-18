import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ImagePlus, MapPin, Plus, Trash2 } from 'lucide-react'
import { useLanguage } from '../lib/language'
import { isValidPhoto } from '../lib/api'
import { createHours, dayKeys, localValue, parseGoogleMapsUrl, SAMPLE_PHONE } from '../lib/domain'
import { Modal, Notice, Pending } from './Shell'
import { ListingImage } from './ListingCard'

const LeafletMap = lazy(() => import('./LeafletMap'))
const blankDraft = {
  name: '', name_te: '', category_id: '', description: '', description_te: '',
  address: '', address_te: '', village: '', village_te: '', mandal: '', mandal_te: '',
  district: 'Alluri Sitharama Raju', google_maps_url: '', phone: '',
  latitude: '', longitude: '', dine_in: false, takeaway: false,
}
const imageTypes = 'image/jpeg,image/png,image/webp'

function PhotoEditor({ business, category, api, run, busy }) {
  const { t } = useLanguage()
  const [error, setError] = useState(false)
  return <section className="editor-section">
    <div className="panel-heading"><h3>{t('photos')}</h3>
      <label className={'button button-outline upload-button' + (busy ? ' is-busy' : '')}><ImagePlus size={16} />{t('uploadPhoto')}
        <input className="sr-only" type="file" accept={imageTypes} disabled={busy} onChange={async (event) => {
          const file = event.target.files[0]
          event.target.value = ''
          if (!file) return
          setError(!isValidPhoto(file))
          if (isValidPhoto(file)) await run(() => api.addPhoto(business, file))
        }} />
      </label>
    </div>
    <p className="muted">{t('photoHint')}</p>
    {error && <Notice error>{t('invalidPhoto')}</Notice>}
    {business.photos.length > 0 && <div className="photo-manager">{business.photos.map((photo) => <div key={photo.id}>
      <ListingImage photo={photo} name="" category={category} />
      <button className="icon-button" type="button" aria-label={t('removePhoto')} disabled={busy}
        onClick={() => run(() => api.deletePhoto(photo, business))}><Trash2 size={16} /></button>
    </div>)}</div>}
  </section>
}

function MenuEditor({ business, api, run, busy }) {
  const { t, language } = useLanguage()
  const [editing, setEditing] = useState(null)
  const [photoError, setPhotoError] = useState(false)
  async function save(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const file = values.get('image')
    const hasFile = file?.size > 0
    if (hasFile && !isValidPhoto(file)) {
      setPhotoError(true)
      return
    }
    if (await run(() => api.saveMenuItem(business, editing.id ? editing : null, {
      name: values.get('name').trim(), name_te: values.get('name_te').trim(),
      description: values.get('description').trim(), description_te: values.get('description_te').trim(),
      price: Number(values.get('price')), available: values.has('available'),
    }, hasFile ? file : null, values.has('removeImage')))) setEditing(null)
  }
  return <section className="editor-section">
    <div className="panel-heading"><h3>{t('foodMenu')}</h3><button className="button button-outline" type="button" disabled={busy}
      onClick={() => { setPhotoError(false); setEditing({}) }}><Plus size={16} />{t('addMenuItem')}</button></div>
    {business.menu.length > 0 && <div className="menu-manager">
      {business.menu.map((item) => <div className="manager-row" key={item.id}>
        {item.image_url && <div className="menu-mini-image"><ListingImage photo={item} name="" /></div>}
        <div><strong>{localValue(item, 'name', language)}</strong><p>₹{item.price} · {t(item.available ? 'available' : 'unavailable')}</p></div>
        <button className="button button-outline" type="button" disabled={busy}
          onClick={() => { setPhotoError(false); setEditing(item) }}>{t('edit')}</button>
        <button className="icon-button" type="button" disabled={busy} aria-label={t('remove') + ' ' + localValue(item, 'name', language)}
          onClick={async () => { if (await run(() => api.deleteMenuItem(item, business)) && editing?.id === item.id) setEditing(null) }}><Trash2 size={16} /></button>
      </div>)}
    </div>}
    {editing && <form className="form-stack menu-editor-form" key={editing.id || 'new'} onSubmit={save}>
      <h4>{t(editing.id ? 'editMenuItem' : 'addMenuItem')}</h4>
      <div className="form-grid">
        <label>{t('menuItem')}<input name="name" defaultValue={editing.name} maxLength={100} required /></label>
        <label>{t('menuItemTe')}<input name="name_te" defaultValue={editing.name_te} maxLength={130} lang="te" /></label>
        <label>{t('description')}<textarea name="description" defaultValue={editing.description} rows={2} maxLength={500} /></label>
        <label>{t('descriptionTe')}<textarea name="description_te" defaultValue={editing.description_te} rows={2} maxLength={600} lang="te" /></label>
        <label>{t('price')}<input name="price" type="number" min="0" max="100000" step="0.01" defaultValue={editing.price} required /></label>
        <label>{t('uploadPhoto')}<input name="image" type="file" accept={imageTypes} /><small>{t('photoHint')}</small></label>
      </div>
      <div className="check-group">
        <label><input type="checkbox" name="available" defaultChecked={editing.available ?? true} />{t('available')}</label>
        {(editing.image_url || editing.storage_path) && <label><input type="checkbox" name="removeImage" />{t('removePhoto')}</label>}
      </div>
      {photoError && <Notice error>{t('invalidPhoto')}</Notice>}
      <div className="form-actions">
        <button className="button button-outline" type="button" onClick={() => setEditing(null)}>{t('cancel')}</button>
        <button className="button button-primary" type="submit" disabled={busy}>{t(busy ? 'loading' : 'save')}</button>
      </div>
    </form>}
  </section>
}

export default function BusinessEditor({ business, categories, initialVillage, onClose, onSaved, api, run, busy, fault, isDemo, administrator }) {
  const { t, language } = useLanguage()
  const [draft, setDraft] = useState(() => {
    const base = Object.fromEntries(Object.entries(blankDraft).map(([key, value]) => [key, business?.[key] ?? value]))
    if (!business && initialVillage) {
      base.village = initialVillage.name || ''
      base.mandal = initialVillage.name || ''
      base.village_te = initialVillage.name_te || ''
      base.mandal_te = initialVillage.name_te || ''
    }
    return base
  })
  const [hours, setHours] = useState(() => createHours().map((fallback) =>
    business?.hours.find((entry) => entry.day === fallback.day) || fallback))
  const [mapOpen, setMapOpen] = useState(false)
  const [queuedPhotos, setQueuedPhotos] = useState([])
  const [photoError, setPhotoError] = useState(false)
  const [error, setError] = useState('')
  const previewUrlsRef = useRef([])
  useEffect(() => () => {
    for (const url of previewUrlsRef.current) URL.revokeObjectURL(url)
  }, [])
  const category = categories.find((entry) => entry.id === draft.category_id)
  const existingCategory = categories.find((entry) => entry.id === business?.category_id)
  const hasMenu = ['restaurants', 'coffee'].includes(existingCategory?.icon) || business?.menu.length > 0

  function queuePhotos(fileList) {
    const files = [...(fileList || [])]
    if (!files.length) return
    const valid = []
    let hadInvalid = false
    for (const file of files) {
      if (isValidPhoto(file)) {
        const previewUrl = URL.createObjectURL(file)
        previewUrlsRef.current.push(previewUrl)
        valid.push({ id: crypto.randomUUID(), file, previewUrl })
      } else {
        hadInvalid = true
      }
    }
    setPhotoError(hadInvalid)
    if (valid.length) setQueuedPhotos((current) => [...current, ...valid].slice(0, 6))
  }

  function removeQueuedPhoto(id) {
    setQueuedPhotos((current) => {
      const target = current.find((item) => item.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return current.filter((item) => item.id !== id)
    })
  }

  function setField(key, value) { setDraft((current) => ({ ...current, [key]: value })) }
  function updateDay(day, key, value) {
    setHours((current) => current.map((entry) => {
      if (entry.day !== day) return entry
      if (key === 'mode' && value === 'hours') return {
        ...entry, mode: value, opens_at: entry.opens_at || '09:00', closes_at: entry.closes_at || '20:00',
      }
      return { ...entry, [key]: value }
    }))
  }
  function field(key, label, properties = {}) {
    return <label>{t(label)}<input value={draft[key]} onChange={(event) => setField(key, event.target.value)} {...properties} /></label>
  }
  function longField(key, label, maximum) {
    return <label>{t(label)}<textarea value={draft[key]} rows={3} maxLength={maximum}
      lang={key.endsWith('_te') ? 'te' : 'en'} onChange={(event) => setField(key, event.target.value)} /></label>
  }

  async function save(event) {
    event.preventDefault()
    setError('')
    const hasLatitude = draft.latitude !== ''
    const hasLongitude = draft.longitude !== ''
    if (hasLatitude !== hasLongitude) { setError('invalidCoordinates'); return }
    const mapsCheck = parseGoogleMapsUrl(draft.google_maps_url)
    if (!mapsCheck.valid) { setError('invalidMapsUrl'); return }
    if (!isDemo && (!/^\+?[0-9][0-9 ()-]{6,24}$/.test(draft.phone.trim()) || !/^\d{7,15}$/.test(draft.phone.replace(/\D/g, '')))) {
      setError('invalidPhone')
      return
    }
    if (hours.some((entry) => entry.mode === 'hours' && String(entry.opens_at).slice(0, 5) === String(entry.closes_at).slice(0, 5))) {
      setError('sameHoursError')
      return
    }
    if (!business && !administrator && queuedPhotos.length === 0) {
      setError('photoRequiredError')
      return
    }
    const fields = {
      ...draft,
      name: draft.name.trim(), address: draft.address.trim(), mandal: draft.mandal.trim(), village: draft.village.trim(),
      district: draft.district.trim() || 'Alluri Sitharama Raju',
      google_maps_url: mapsCheck.url,
      phone: isDemo ? '' : draft.phone.trim(),
      latitude: hasLatitude ? Number(draft.latitude) : mapsCheck.latitude,
      longitude: hasLongitude ? Number(draft.longitude) : mapsCheck.longitude,
    }
    const schedule = hours.map((entry) => ({
      day: entry.day, mode: entry.mode, opens_at: entry.mode === 'hours' ? entry.opens_at : null,
      closes_at: entry.mode === 'hours' ? entry.closes_at : null,
    }))
    let savedId = business?.id || null
    const completed = await run(async () => {
      savedId = await api.saveBusiness(business?.id || null, fields, schedule)
      if (!business && queuedPhotos.length) {
        const uploaded = []
        for (const entry of queuedPhotos) {
          await api.addPhoto({ id: savedId, photos: uploaded }, entry.file)
          uploaded.push({ position: uploaded.length })
        }
      }
    }, business ? 'savedMessage' : 'listingSubmitted')
    if (completed) {
      onSaved(savedId, true)
    } else if (!business && savedId) {
      onSaved(savedId, false)
    }
  }

  return <Modal title={t(business ? 'editBusiness' : 'addBusiness')} onClose={onClose} wide>
    {!administrator && <p className="muted editor-hint">{t('ownerReviewHint')}</p>}
    {fault && <Notice error>{t('genericError')}</Notice>}
    <form className="form-stack" onSubmit={save}>
      <div className="form-grid">
        {field('name', 'businessName', { required: true, maxLength: 120 })}
        {field('name_te', 'businessNameTe', { maxLength: 140, lang: 'te' })}
        <label>{t('category')}<select aria-label={t('category')} required value={draft.category_id}
          onChange={(event) => setField('category_id', event.target.value)}>
          <option value="">{t('selectCategory')}</option>
          {categories.filter((entry) => entry.active || entry.id === business?.category_id)
            .map((entry) => <option key={entry.id} value={entry.id}>{localValue(entry, 'name', language)}</option>)}
        </select></label>
        {!isDemo ? <label>{t('phone')}<input type="tel" value={draft.phone} maxLength={25} required
          onChange={(event) => setField('phone', event.target.value)} /><small>{t('phoneHint')}</small></label>
          : <label>{t('samplePhone')}<input value={SAMPLE_PHONE} readOnly /></label>}
        {field('address', 'address', { required: true, maxLength: 260 })}
        {field('address_te', 'addressTe', { maxLength: 300, lang: 'te' })}
        {field('mandal', 'mandal', { required: true, maxLength: 100 })}
        {field('mandal_te', 'mandalTe', { maxLength: 120, lang: 'te' })}
        {field('village', 'village', { required: true, maxLength: 100 })}
        {field('village_te', 'villageTe', { maxLength: 120, lang: 'te' })}
        {field('district', 'districtLabel', { maxLength: 100 })}
        {field('google_maps_url', 'googleMapsUrlLabel', { type: 'url', maxLength: 500 })}
        {longField('description', 'description', 2000)}
        {longField('description_te', 'descriptionTe', 2400)}
        {field('latitude', 'latitude', { type: 'number', step: 'any', min: -90, max: 90 })}
        {field('longitude', 'longitude', { type: 'number', step: 'any', min: -180, max: 180 })}
      </div>
      <div>
        <button className="text-button" type="button" aria-expanded={mapOpen} onClick={() => setMapOpen(!mapOpen)}>
          <MapPin size={16} />{t('pickLocation')}</button>
        {mapOpen && <Suspense fallback={<Pending compact />}><LeafletMap compact
          point={draft.latitude !== '' && draft.longitude !== '' ? { latitude: Number(draft.latitude), longitude: Number(draft.longitude) } : null}
          onMapPick={(latitude, longitude) => setDraft((current) => ({ ...current, latitude: latitude.toFixed(6), longitude: longitude.toFixed(6) }))} /></Suspense>}
      </div>
      {['restaurants', 'coffee'].includes(category?.icon) && <fieldset className="check-group">
        <legend>{t('service')}</legend>
        <label><input type="checkbox" checked={draft.dine_in} onChange={(event) => setField('dine_in', event.target.checked)} />{t('dineIn')}</label>
        <label><input type="checkbox" checked={draft.takeaway} onChange={(event) => setField('takeaway', event.target.checked)} />{t('takeaway')}</label>
      </fieldset>}
      <fieldset className="schedule-editor">
        <legend>{t('openingHours')}</legend>
        <p className="muted">{t('openingHoursHint')}</p>
        <div className="schedule-rows">{[1, 2, 3, 4, 5, 6, 0].map((day) => {
          const entry = hours[day]
          const dayName = t(dayKeys[day])
          return <div className="schedule-row" key={day}>
            <strong>{dayName}</strong>
            <select aria-label={dayName + ' · ' + t('hours')} value={entry.mode} onChange={(event) => updateDay(day, 'mode', event.target.value)}>
              <option value="hours">{t('scheduledHours')}</option><option value="holiday">{t('weeklyHoliday')}</option>
              <option value="always">{t('open24')}</option>
            </select>
            {entry.mode === 'hours' && <>
              <input type="time" aria-label={dayName + ' · ' + t('opensAt')} required value={entry.opens_at || ''}
                onChange={(event) => updateDay(day, 'opens_at', event.target.value)} />
              <input type="time" aria-label={dayName + ' · ' + t('closesAt')} required value={entry.closes_at || ''}
                onChange={(event) => updateDay(day, 'closes_at', event.target.value)} />
            </>}
          </div>
        })}</div>
      </fieldset>
      {!business && <section className="editor-section">
        <div className="panel-heading"><h3>{t(administrator ? 'photos' : 'shopPhotosRequired')}</h3>
          <label className={'button button-outline upload-button' + (busy ? ' is-busy' : '')}><ImagePlus size={16} />{t('uploadPhoto')}
            <input className="sr-only" type="file" multiple accept={imageTypes} disabled={busy} onChange={(event) => {
              queuePhotos(event.target.files)
              event.target.value = ''
            }} />
          </label>
        </div>
        <p className="muted">{t('photoHint')}</p>
        {photoError && <Notice error>{t('invalidPhoto')}</Notice>}
        {queuedPhotos.length > 0 && <div className="photo-manager">{queuedPhotos.map((photo) => <div key={photo.id}>
          <img src={photo.previewUrl} alt="" />
          <button className="icon-button" type="button" aria-label={t('removePhoto')} disabled={busy}
            onClick={() => removeQueuedPhoto(photo.id)}><Trash2 size={16} /></button>
        </div>)}</div>}
      </section>}
      {error && <Notice error>{t(error)}</Notice>}
      <div className="form-actions"><button className="button button-outline" type="button" onClick={onClose}>{t('cancel')}</button>
        <button className="button button-primary" type="submit" disabled={busy}>{t(busy ? 'loading' : business ? 'save' : 'submit')}</button></div>
    </form>
    {business && <>
      <PhotoEditor business={business} category={existingCategory} api={api} run={run} busy={busy} />
      {hasMenu && <MenuEditor business={business} api={api} run={run} busy={busy} />}
    </>}
  </Modal>
}
