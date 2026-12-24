import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ImagePlus, MapPin, ShieldCheck, Store, Trash2 } from 'lucide-react'
import { isValidPhoto, onlineApi } from '../lib/api'
import { useDirectory } from '../lib/directory'
import { localValue, validateOwnerRegistration } from '../lib/domain'
import { useLanguage } from '../lib/language'
import { Notice, PasswordInput, SignOutButton, ConnectionBadge } from '../components/Shell'

const imageTypes = 'image/jpeg,image/png,image/webp'

export default function Register() {
  const { t, language } = useLanguage()
  const { categories, isConfigured, user, profile, refreshProfile, refreshDirectory } = useDirectory()
  const [fields, setFields] = useState({
    ownerName: '',
    mobile: '',
    email: '',
    shopName: '',
    categoryId: '',
    address: '',
    village: '',
    district: 'Alluri Sitharama Raju',
    googleMapsUrl: '',
    opensAt: '09:00',
    closesAt: '20:00',
    password: '',
    confirmPassword: '',
  })
  const [queuedPhotos, setQueuedPhotos] = useState([])
  const [photoError, setPhotoError] = useState(false)
  const [error, setError] = useState('')
  const [errorText, setErrorText] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(null)
  const previewUrlsRef = useRef([])

  useEffect(() => () => {
    for (const url of previewUrlsRef.current) URL.revokeObjectURL(url)
  }, [])

  const useExistingSession = Boolean(user) && profile?.role === 'PUBLIC_USER'

  useEffect(() => {
    if (!useExistingSession || !user) return
    setFields((current) => ({
      ...current,
      ownerName: current.ownerName || profile?.display_name || '',
      mobile: current.mobile || profile?.mobile || '',
      email: user.email || current.email,
    }))
  }, [useExistingSession, user, profile])

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
    [categories],
  )

  function setField(key, value) {
    setFields((current) => ({ ...current, [key]: value }))
  }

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

  function removePhoto(id) {
    setQueuedPhotos((current) => {
      const target = current.find((item) => item.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return current.filter((item) => item.id !== id)
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setErrorText('')

    const check = validateOwnerRegistration(fields, { skipPassword: useExistingSession })
    if (!check.valid) {
      setError(check.errorKey)
      return
    }
    if (fields.opensAt === fields.closesAt) {
      setError('sameHoursError')
      return
    }

    setBusy(true)
    try {
      const payload = {
        ownerName: fields.ownerName.trim(),
        mobile: fields.mobile.replace(/[\u00A0\s]+/g, ' ').trim(),
        email: fields.email.trim(),
        password: fields.password,
        currentUser: useExistingSession ? user : null,
        photos: queuedPhotos.map((p) => p.file),
        shop: {
          name: fields.shopName.trim(),
          category_id: fields.categoryId,
          address: fields.address.trim(),
          village: fields.village.trim(),
          district: fields.district.trim(),
          google_maps_url: check.maps.url,
          latitude: check.maps.latitude,
          longitude: check.maps.longitude,
          opens_at: fields.opensAt || '09:00',
          closes_at: fields.closesAt || '20:00',
        },
      }
      const result = await onlineApi.registerShopOwnerAccount(payload)
      console.info('[ASR LIVE] Registration submit completed:', {
        shopName: payload.shop.name,
        village: payload.shop.village,
        needsConfirmation: Boolean(result?.needsConfirmation),
      })
      await Promise.all([refreshProfile(), refreshDirectory()])
      setSubmitted({
        shopName: payload.shop.name,
        village: payload.shop.village,
        needsConfirmation: Boolean(result?.needsConfirmation),
        photosPendingSignIn: Boolean(result?.photosPendingSignIn),
        photoUploadFailedCount: Number(result?.photoUploadFailedCount || 0),
        uploadedPhotoCount: Number(result?.uploadedPhotoCount || 0),
      })
    } catch (fault) {
      console.error('[ASR LIVE] Registration submit error:', { code: fault?.code || null, message: fault?.message || null })
      if (fault?.code === 'email_already_exists') {
        setError('emailAlreadyExistsError')
      } else if (fault?.code === 'shop_already_registered') {
        setError('shopAlreadyRegisteredError')
      } else {
        setErrorText(fault?.message || '')
        setError('genericError')
      }
    } finally {
      setBusy(false)
    }
  }

  if (submitted) {
    return <main id="main" className="container internal-page auth-page">
      <div className="auth-card register-success-card">
        <span className="auth-icon"><CheckCircle2 size={30} /></span>
        <span className="status-pill status-pending"><span className="status-dot" aria-hidden="true" />{t('statusPendingLabel')}</span>
        <h1>{submitted.shopName}</h1>
        <ConnectionBadge />
        <Notice>
          <strong>{t('registrationSubmittedMessage')}</strong>
          {submitted.needsConfirmation && <p>{t(submitted.photosPendingSignIn ? 'photosAfterConfirmHint' : 'checkEmail')}</p>}
          {submitted.photoUploadFailedCount > 0 && <p>{t('photosUploadRetryHint')}</p>}
        </Notice>
        <p className="muted">{t('pendingAdminNotice')}</p>
        <div className="account-actions">
          <Link className="button button-primary" to="/owner">{t('ownerPortal')}</Link>
          <Link className="button button-outline" to="/">{t('backDirectory')}</Link>
        </div>
      </div>
    </main>
  }

  if (user && profile?.role === 'SHOP_OWNER') {
    return <main id="main" className="container internal-page auth-page">
      <div className="auth-card">
        <span className="auth-icon"><Store size={29} /></span>
        <h1>{t('ownerRegisterTitle')}</h1>
        <p className="auth-intro">{user.email}</p>
        <Notice>
          <strong>{profile.account_status === 'APPROVED' ? t('statusApprovedLabel')
            : profile.account_status === 'REJECTED' ? t('statusRejectedLabel')
              : t('registrationSubmittedMessage')}</strong>
        </Notice>
        <div className="account-actions">
          <Link className="button button-primary" to="/owner">{t('ownerPortal')}</Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  }

  return <main id="main" className="container internal-page register-page">
    <Link className="text-button crumb" to="/">{t('backDirectory')}</Link>
    <div className="register-card">
      <div className="register-head">
        <span className="auth-icon"><Store size={28} /></span>
        <div>
          <h1>{t('ownerRegisterTitle')}</h1>
          <p className="muted">{t('ownerRegisterSubtitle')}</p>
        </div>
      </div>
      <ConnectionBadge />
      {!isConfigured && <Notice error>{t('setupError')}</Notice>}
      {useExistingSession && <Notice><strong>{t('signedInRegisterAs')}:</strong> {user.email}</Notice>}
      <form className="form-stack register-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>{t('ownerFullName')} *
            <input name="ownerName" required maxLength={100} value={fields.ownerName}
              onChange={(e) => setField('ownerName', e.target.value)} />
          </label>
          <label>{t('mobileNumber')} *
            <input type="tel" name="mobile" required maxLength={25} placeholder="+91 98765 43210"
              value={fields.mobile} onChange={(e) => setField('mobile', e.target.value)} />
          </label>
          <label>{t('email')} *
            <input type="email" name="email" autoComplete="email" required maxLength={254}
              readOnly={useExistingSession}
              value={fields.email} onChange={(e) => setField('email', e.target.value)} />
          </label>
          <label>{t('shopNameLabel')} *
            <input name="shopName" required maxLength={120}
              value={fields.shopName} onChange={(e) => setField('shopName', e.target.value)} />
          </label>
          <label>{t('shopCategoryLabel')} *
            <select name="categoryId" required value={fields.categoryId}
              onChange={(e) => setField('categoryId', e.target.value)}>
              <option value="">{t('selectCategory')}</option>
              {activeCategories.map((entry) => (
                <option key={entry.id} value={entry.id}>{localValue(entry, 'name', language)}</option>
              ))}
            </select>
          </label>
          <label>{t('villageTownLabel')} *
            <input name="village" required maxLength={100} placeholder="Paderu"
              value={fields.village} onChange={(e) => setField('village', e.target.value)} />
          </label>
          <label>{t('shopAddressLabel')} *
            <input name="address" required maxLength={260}
              value={fields.address} onChange={(e) => setField('address', e.target.value)} />
          </label>
          <label>{t('districtLabel')} *
            <input name="district" required maxLength={100}
              value={fields.district} onChange={(e) => setField('district', e.target.value)} />
          </label>
          <label className="form-span-full">{t('googleMapsUrlLabel')}
            <input type="url" name="googleMapsUrl" maxLength={500}
              placeholder="https://maps.google.com/?q=18.0842,82.6666"
              value={fields.googleMapsUrl} onChange={(e) => setField('googleMapsUrl', e.target.value)} />
            <small><MapPin size={12} style={{ display: 'inline', verticalAlign: 'text-top' }} /> {t('googleMapsUrlHint')}</small>
          </label>
          <label>{t('openingTimeLabel')}
            <input type="time" name="opensAt" required value={fields.opensAt}
              onChange={(e) => setField('opensAt', e.target.value)} />
          </label>
          <label>{t('closingTimeLabel')}
            <input type="time" name="closesAt" required value={fields.closesAt}
              onChange={(e) => setField('closesAt', e.target.value)} />
          </label>
          {!useExistingSession && <>
            <PasswordInput
              label={t('enterPasswordLabel')}
              name="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={fields.password}
              onChange={(e) => setField('password', e.target.value)}
              hint={t('passwordHint')}
            />
            <PasswordInput
              label={t('confirmPassword')}
              name="confirmPassword"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={fields.confirmPassword}
              onChange={(e) => setField('confirmPassword', e.target.value)}
            />
          </>}
        </div>

        <section className="editor-section">
          <div className="panel-heading">
            <h3>{t('photos')}</h3>
            <label className={'button button-outline upload-button' + (busy ? ' is-busy' : '')}>
              <ImagePlus size={16} />{t('uploadPhoto')}
              <input className="sr-only" type="file" multiple accept={imageTypes} disabled={busy}
                onChange={(e) => { queuePhotos(e.target.files); e.target.value = '' }} />
            </label>
          </div>
          <p className="muted">{t('photoHint')}</p>
          {photoError && <Notice error>{t('invalidPhoto')}</Notice>}
          {queuedPhotos.length > 0 && <div className="photo-manager">
            {queuedPhotos.map((photo) => <div key={photo.id}>
              <img src={photo.previewUrl} alt="" />
              <button className="icon-button" type="button" aria-label={t('removePhoto')} disabled={busy}
                onClick={() => removePhoto(photo.id)}><Trash2 size={16} /></button>
            </div>)}
          </div>}
        </section>

        {(error || errorText) && <Notice error>{errorText || t(error)}</Notice>}

        <div className="register-actions">
          <button className="button button-primary register-submit" type="submit" disabled={busy || !isConfigured}>
            <ShieldCheck size={17} />{t(busy ? 'loading' : 'registerButton')}
          </button>
          <Link className="text-button" to="/owner">{t('alreadyRegisteredSignIn')}</Link>
        </div>
      </form>
    </div>
  </main>
}
