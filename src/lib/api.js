import { normalizeBusiness, STATUS_MAX_AGE_MS } from './domain'
import { readStorage, writeStorage } from './storage'

const projectUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const rawKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

function isAllowedPublicKey(key) {
  if (!key) return false
  if (key.startsWith('sb_publishable_')) return true
  if (key.startsWith('eyJ')) {
    try {
      const part = key.split('.')[1] || ''
      const normalized = part.replace(/-/g, '+').replace(/_/g, '/')
      const payload = JSON.parse(atob(normalized))
      return payload?.role === 'anon'
    } catch {
      return false
    }
  }
  return false
}

const publicKey = isAllowedPublicKey(rawKey) ? rawKey : ''
export const isConfigured = Boolean(projectUrl && publicKey)
export const supabaseHost = (() => {
  try {
    return projectUrl ? new URL(projectUrl).hostname : ''
  } catch {
    return ''
  }
})()

if (typeof window !== 'undefined') {
  if (isConfigured) {
    console.info('[ASR LIVE] Connected to Supabase:', supabaseHost)
  } else {
    console.error('[ASR LIVE] Supabase is NOT configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in Netlify / .env.local and rebuild.')
  }
}
async function connect() {
  try {
    const { createClient } = await import('@supabase/supabase-js')
    return createClient(projectUrl, publicKey)
  } catch {
    return null
  }
  return null
}
export const supabase = projectUrl && publicKey ? await connect() : null

const bucket = 'directory-media'
const source = () => supabase.storage.from(bucket)
const mediaCache = new Map()
const timeToKeepLink = 4 * 60 * 1000
const publicCatalogKey = 'paderu-public-catalog-v1:' + projectUrl

export function readCachedDirectory() {
  const saved = readStorage(publicCatalogKey, null)
  if (!Array.isArray(saved?.businesses) || !Array.isArray(saved.categories) || !Number.isFinite(saved.checkedAt)) return null
  return { ...saved, clockOffset: 0, loadedAt: 0 }
}

export function cacheDirectory({ categories, businesses, checkedAt }) {
  writeStorage(publicCatalogKey, { categories, businesses, checkedAt })
}

export function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function addPhotoLinks(businesses) {
  const paths = new Set(businesses.flatMap((business) => [...business.photos, ...business.menu]
    .map((item) => item.storage_path).filter(Boolean)))
  if (!paths.size) return businesses
  const pending = [...paths].filter((path) => (mediaCache.get(path)?.expires || 0) <= Date.now())
  for (let index = 0; index < pending.length; index += 100) {
    const { data, error } = await source().createSignedUrls(pending.slice(index, index + 100), 300)
    if (error) {
      console.error('[ASR LIVE] Signed photo URL batch error:', { message: error.message })
    }
    for (const item of data || []) {
      if (item.signedUrl) {
        mediaCache.set(item.path, { url: item.signedUrl, expires: Date.now() + timeToKeepLink })
      } else if (item.error) {
        console.warn('[ASR LIVE] Signed photo URL item error:', { path: item.path, error: item.error })
      }
    }
  }
  const withLink = (item) => ({ ...item, image_url: mediaCache.get(item.storage_path)?.url })
  return businesses.map((business) => ({
    ...business, photos: business.photos.map(withLink), menu: business.menu.map(withLink),
  }))
}

export async function loadDirectory(signal) {
  const checkedAt = Date.now()
  const categoriesRequest = supabase.from('business_categories').select('*').order('position').order('id').abortSignal(signal)
  const listingsRequest = async () => {
    const businesses = []
    let cursor = null
    let clockOffset
    const limit = 100
    while (true) {
      const page = unwrap(await supabase.rpc('directory_catalog', { p_after: cursor, p_limit: limit }).abortSignal(signal))
      // Use the request start so a slow response cannot extend a report's lifetime.
      clockOffset ??= Date.parse(page.server_time) - checkedAt
      businesses.push(...page.businesses.map(normalizeBusiness))
      if (page.businesses.length < limit) break
      cursor = page.businesses.at(-1).id
    }
    return { businesses, clockOffset: clockOffset || 0 }
  }
  const [categoriesResponse, { businesses, clockOffset }] = await Promise.all([categoriesRequest, listingsRequest()])
  return { categories: unwrap(categoriesResponse), businesses, clockOffset, checkedAt }
}

export async function managedBusinesses(userId, all = false) {
  const businesses = []
  const size = 100
  let cursor
  while (true) {
    let query = supabase.from('businesses').select(
      '*, hours:business_hours(*), status:business_status(*), photos:business_photos(*), menu:restaurant_menus(*)',
    ).order('id').limit(size)
    if (!all) query = query.eq('owner_id', userId)
    if (cursor) query = query.gt('id', cursor)
    const page = unwrap(await query)
    businesses.push(...page.map((record) => {
      const business = normalizeBusiness(record)
      const expires = Date.parse(business.status?.reported_at) + STATUS_MAX_AGE_MS
      if (Number.isFinite(expires)) {
        business.status = { ...business.status, expires_at: new Date(expires).toISOString() }
      }
      return business
    }))
    if (page.length < size) break
    cursor = page.at(-1).id
  }
  const linked = await addPhotoLinks(businesses).catch((err) => {
    console.error('[ASR LIVE] Failed to link shop photos:', { message: err?.message || null })
    return businesses
  })
  return linked.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
}

const supportedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
export function isValidPhoto(file) {
  return file && file.size > 0 && file.size <= 5 * 1024 * 1024 && supportedPhotoTypes.has(file.type)
}

async function rasterizePhoto(file, maxEdge) {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => resolve(img)
      img.src = url
    })
    const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function upload(file, businessId, directory) {
  if (!isValidPhoto(file)) throw new Error('Unsupported image')
  // Re-encode in the browser so location metadata and original filenames stay off the service.
  const canvas = await rasterizePhoto(file, 1700)
  const photo = await new Promise((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob)
    else reject(new Error('Unable to encode image'))
  }, 'image/jpeg', 0.85))
  const path = [businessId, directory, crypto.randomUUID() + '.jpg'].join('/')
  unwrap(await source().upload(path, photo, { contentType: 'image/jpeg', upsert: false, cacheControl: '60' }))
  return path
}

async function removeMedia(paths) {
  if (!paths.length) return
  for (const path of paths) mediaCache.delete(path)
  await source().remove(paths).catch(() => {})
}

export const onlineApi = {
  saveBusiness: async (id, details, hours) => unwrap(await supabase.rpc('save_directory_business', {
    p_id: id, p_business: details, p_hours: hours,
  })),
  setStatus: async (id, code) => {
    const result = unwrap(await supabase.rpc('report_business_status', { p_id: id, p_code: code }))
    console.info('[ASR LIVE] Shop status updated:', { shopId: id, code })
    return result
  },
  moderate: async (id, action) => {
    const result = unwrap(await supabase.rpc('moderate_directory_business', { p_id: id, p_action: action }))
    console.info('[ASR LIVE] Moderation action applied:', { shopId: id, action })
    return result
  },
  removeBusiness: async (business) => {
    unwrap(await supabase.from('businesses').delete().eq('id', business.id).select('id').single())
    await removeMedia([...business.photos, ...business.menu].map((item) => item.storage_path).filter(Boolean))
  },
  saveCategory: async (category, creating) => {
    const { id, ...fields } = category
    const table = supabase.from('business_categories')
    const query = creating ? table.insert(category) : table.update(fields).eq('id', id)
    return unwrap(await query.select().single())
  },
  addPhoto: async (business, file) => {
    const path = await upload(file, business.id, 'photos')
    try {
      return unwrap(await supabase.from('business_photos').insert({
        business_id: business.id, storage_path: path,
        position: (business.photos.at(-1)?.position ?? -1) + 1,
      }).select().single())
    } catch (error) {
      await removeMedia([path])
      throw error
    }
  },
  deletePhoto: async (photo) => {
    unwrap(await supabase.from('business_photos').delete().eq('id', photo.id).select('id').single())
    await removeMedia([photo.storage_path])
  },
  saveMenuItem: async (business, item, fields, file, removeImage) => {
    const uploaded = file ? await upload(file, business.id, 'menu') : null
    const storage_path = uploaded || (removeImage ? null : item?.storage_path ?? null)
    try {
      const table = supabase.from('restaurant_menus')
      const query = item
        ? table.update({ ...fields, storage_path }).eq('id', item.id)
        : table.insert({ ...fields, storage_path, business_id: business.id, position: (business.menu.at(-1)?.position ?? -1) + 1 })
      unwrap(await query.select().single())
    } catch (error) {
      if (uploaded) await removeMedia([uploaded])
      throw error
    }
    if (item?.storage_path && storage_path !== item.storage_path) await removeMedia([item.storage_path])
  },
  deleteMenuItem: async (item) => {
    unwrap(await supabase.from('restaurant_menus').delete().eq('id', item.id).select('id').single())
    if (item.storage_path) await removeMedia([item.storage_path])
  },
  loadFavourites: async (id) => {
    const entries = unwrap(await supabase.from('customer_favourites').select('business_id').eq('user_id', id))
    return entries.map((entry) => entry.business_id)
  },
  toggleFavourite: async (businessId, userId, saved) => {
    if (saved) {
      unwrap(await supabase.from('customer_favourites').delete().eq('business_id', businessId).eq('user_id', userId))
    } else {
      const result = await supabase.from('customer_favourites').insert({ business_id: businessId })
      if (result.error && result.error.code !== '23505') throw result.error
    }
  },
  sendReport: async (id, fields) => unwrap(await supabase.from('customer_reports').insert({
    business_id: id, reason: fields.reason, message: fields.message,
  })),
  sendEnquiry: async (id, fields) => unwrap(await supabase.from('customer_enquiries').insert({
    business_id: id, reply_email: fields.reply_email, message: fields.message,
  })),
  sendReview: async (id, fields) => unwrap(await supabase.rpc('save_directory_review', {
    p_id: id, p_rating: Number(fields.rating), p_body: fields.message,
  })),
  loadReviews: async (id) => unwrap(await supabase.rpc('directory_reviews', { p_id: id })),
  loadReports: async () => unwrap(await supabase.from('customer_reports').select('id,business_id,reason,message,status,created_at').order('created_at', { ascending: false })),
  loadEnquiries: async () => unwrap(await supabase.from('customer_enquiries').select('id,business_id,reply_email,message,status,created_at').order('created_at', { ascending: false })),
  setReportState: async (id, status) => unwrap(await supabase.from('customer_reports').update({ status }).eq('id', id).select('id').single()),
  markEnquiryRead: async (id) => unwrap(await supabase.from('customer_enquiries').update({ status: 'read' }).eq('id', id).select('id').single()),
  loadProfile: async (userId) => unwrap(await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()),
  loadProfiles: async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
    if (error) {
      console.error('[ASR LIVE] Profiles RLS/query error:', { code: error.code, message: error.message })
      throw error
    }
    return data
  },
  loadRegistrationRequests: async () => {
    const { data, error } = await supabase.from('registration_requests').select('*').order('created_at', { ascending: false })
    if (error) {
      console.error('[ASR LIVE] Registration requests retrieval error:', { code: error.code, message: error.message })
      throw error
    }
    console.info('[ASR LIVE] Pending/all registration requests retrieved:', {
      total: data?.length || 0,
      pending: (data || []).filter((r) => r.status === 'pending').length,
    })
    return data
  },
  reviewRegistrationRequest: async (requestId, action, reason) => {
    const result = unwrap(await supabase.rpc('review_registration_request', {
      p_request_id: requestId, p_action: action, p_reason: reason || null,
    }))
    console.info('[ASR LIVE] Registration reviewed:', { requestId, action })
    return result
  },
  loadNotifications: async (isAdmin, userId) => {
    const query = isAdmin
      ? supabase.from('notifications').select('*').or(`recipient_role.eq.ADMIN,recipient_id.eq.${userId}`)
      : supabase.from('notifications').select('*').eq('recipient_id', userId)
    return unwrap(await query.order('created_at', { ascending: false }).limit(40))
  },
  markNotificationRead: async (id) => unwrap(await supabase.from('notifications').update({ read: true }).eq('id', id).select('id').single()),
  loadStatusHistory: async (shopIds) => {
    if (!shopIds?.length) return []
    return unwrap(await supabase.from('shop_status_history').select('*').in('shop_id', shopIds).order('changed_at', { ascending: false }).limit(40))
  },
  completePendingRegistration: async (user) => {
    if (!user?.id || !supabase) return false
    const pendingShop = user.user_metadata?.pending_shop
    if (user.user_metadata?.role !== 'SHOP_OWNER' || !pendingShop || typeof pendingShop !== 'object') {
      return false
    }
    const { data: existingShop, error: checkError } = await supabase
      .from('businesses')
      .select('id')
      .eq('owner_id', user.id)
      .limit(1)
      .maybeSingle()
    if (checkError) {
      console.warn('[ASR LIVE] Pending shop check error:', { code: checkError.code, message: checkError.message })
      return false
    }
    if (existingShop?.id) {
      await supabase.auth.updateUser({ data: { pending_shop: null } }).catch(() => {})
      return false
    }
    console.info('[ASR LIVE] Completing deferred shop registration after email verification for user:', user.id)
    const ownerName = user.user_metadata?.display_name || user.email || 'Shop Owner'
    const mobile = user.user_metadata?.mobile || ''
    const { data: rpcResult, error: rpcError } = await supabase.rpc('register_shop_owner', {
      p_payload: { owner_name: ownerName, mobile, shop: pendingShop },
    })
    if (rpcError) {
      console.error('[ASR LIVE] Deferred register_shop_owner RPC error:', { code: rpcError.code, message: rpcError.message })
      throw rpcError
    }
    console.info('[ASR LIVE] Deferred shop inserted successfully:', { shopId: rpcResult?.shop_id })
    await supabase.auth.updateUser({ data: { pending_shop: null } }).catch(() => {})
    return true
  },
  registerShopOwnerAccount: async ({ ownerName, mobile, email, password, shop, photos = [], currentUser = null }) => {
    const uploadQueuedPhotos = async (shopId) => {
      if (!shopId || !photos.length) return { uploadedCount: 0, failedCount: 0 }
      const uploaded = []
      let failedCount = 0
      for (const file of photos) {
        try {
          await onlineApi.addPhoto({ id: shopId, photos: uploaded }, file)
          uploaded.push({ position: uploaded.length })
        } catch (uploadError) {
          failedCount += 1
          console.error('[ASR LIVE] Queued shop photo upload failed:', {
            shopId,
            code: uploadError?.code || null,
            message: uploadError?.message || null,
          })
        }
      }
      console.info('[ASR LIVE] Queued shop photo upload summary:', { shopId, uploaded: uploaded.length, failedCount })
      return { uploadedCount: uploaded.length, failedCount }
    }

    const completeForSignedInUser = async (signedInUserId) => {
      const { data: existingShop } = await supabase
        .from('businesses')
        .select('id')
        .eq('owner_id', signedInUserId)
        .ilike('name', shop.name)
        .ilike('village', shop.village)
        .limit(1)
        .maybeSingle()
      if (existingShop?.id) {
        console.warn('[ASR LIVE] Duplicate registration blocked for user:', signedInUserId)
        const fault = new Error('This account already has a registered shop.')
        fault.code = 'shop_already_registered'
        throw fault
      }

      const { data: result, error: rpcError } = await supabase.rpc('register_shop_owner', {
        p_payload: { owner_name: ownerName, mobile, shop },
      })
      if (rpcError) {
        console.error('[ASR LIVE] Shop insertion RPC error:', { code: rpcError.code, message: rpcError.message })
        throw rpcError
      }
      console.info('[ASR LIVE] Shop registration saved for user:', { userId: signedInUserId, shopId: result?.shop_id })
      const photoResult = await uploadQueuedPhotos(result?.shop_id)
      return {
        needsConfirmation: false,
        photosPendingSignIn: false,
        shopId: result?.shop_id,
        uploadedPhotoCount: photoResult.uploadedCount,
        photoUploadFailedCount: photoResult.failedCount,
      }
    }

    if (currentUser) {
      return completeForSignedInUser(currentUser.id)
    }

    const redirectTo = window.location.origin + '/owner'
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: ownerName,
          mobile,
          role: 'SHOP_OWNER',
          pending_shop: shop,
        },
        emailRedirectTo: redirectTo,
      },
    })

    const alreadyRegistered =
      signUpError?.code === 'user_already_exists'
      || /already registered/i.test(signUpError?.message || '')
      || (!signUpError && data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)

    if (alreadyRegistered) {
      console.info('[ASR LIVE] Email already exists in Supabase Auth, checking existing credentials...')
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError || !signInData?.session) {
        console.warn('[ASR LIVE] Existing account login blocked:', { code: signInError?.code, message: signInError?.message })
        const fault = new Error('An account with this email already exists.')
        fault.code = 'email_already_exists'
        throw fault
      }
      return completeForSignedInUser(signInData.user.id)
    }

    if (signUpError) {
      console.error('[ASR LIVE] Supabase auth.signUp failed:', { code: signUpError.code, message: signUpError.message })
      throw signUpError
    }

    console.info('[ASR LIVE] Supabase auth.signUp succeeded:', {
      userId: data?.user?.id || null,
      hasSession: Boolean(data?.session),
      needsEmailConfirmation: !data?.session,
    })

    if (data?.session && data?.user?.id) {
      const { data: shopRow, error: queryError } = await supabase
        .from('businesses')
        .select('id')
        .eq('owner_id', data.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (queryError) {
        console.warn('[ASR LIVE] Post-signup shop verification query warning:', { code: queryError.code, message: queryError.message })
      }
      if (!shopRow?.id) {
        return completeForSignedInUser(data.user.id)
      }
      console.info('[ASR LIVE] Shop inserted cleanly by signup trigger:', { shopId: shopRow.id })
      const photoResult = await uploadQueuedPhotos(shopRow.id)
      return {
        needsConfirmation: false,
        photosPendingSignIn: false,
        shopId: shopRow.id,
        session: data.session,
        uploadedPhotoCount: photoResult.uploadedCount,
        photoUploadFailedCount: photoResult.failedCount,
      }
    }

    return {
      needsConfirmation: !data?.session,
      photosPendingSignIn: !data?.session && photos.length > 0,
      session: data?.session || null,
    }
  },
  loadOwnerReminders: async () => unwrap(await supabase.from('owner_status_reminders').select('*')),
  saveOwnerReminder: async (row) => unwrap(await supabase
    .from('owner_status_reminders')
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'shop_id' })
    .select()
    .single()),
  markReminderSent: async (shopId, kind, dateKey) => {
    const field = kind === 'open' ? 'last_notified_open_date' : 'last_notified_close_date'
    return unwrap(await supabase
      .from('owner_status_reminders')
      .update({ [field]: dateKey, updated_at: new Date().toISOString() })
      .eq('shop_id', shopId)
      .select()
      .single())
  },
}
