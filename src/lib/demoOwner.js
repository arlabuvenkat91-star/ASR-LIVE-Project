import { demoPhoto } from './api'
import { createHours } from './domain'

const timestamp = () => new Date().toISOString()
const updateBusiness = (state, id, apply) => ({
  ...state,
  businesses: state.businesses.map((business) => business.id === id ? apply(business) : business),
})

export function demoManagement(update) {
  return {
    saveBusiness: async (businessId, details, hours) => {
      const id = businessId || 'demo-' + crypto.randomUUID()
      update((state) => {
        if (businessId) return updateBusiness(state, id, (business) => ({
          ...business, ...details, hours, updated_at: timestamp(),
        }))
        return { ...state, businesses: [{
          ...details, id, hours, demo: true, owner_id: 'demo-owner', moderation: 'pending',
          verified_at: null, featured: false, created_at: timestamp(), updated_at: timestamp(),
          status: null, photos: [], menu: [],
        }, ...state.businesses] }
      })
      return id
    },
    setStatus: async (id, code) => update((state) => {
      const changedAt = timestamp()
      const target = state.businesses.find((item) => item.id === id)
      return {
        ...updateBusiness(state, id, (business) => ({
          ...business, status: { code, reported_at: changedAt },
        })),
        statusHistory: [
          { id: crypto.randomUUID(), shop_id: id, user_id: target?.owner_id || 'demo-owner', status: code, changed_at: changedAt },
          ...(state.statusHistory || []),
        ].slice(0, 60),
        notifications: [
          {
            id: crypto.randomUUID(),
            recipient_id: target?.owner_id || 'demo-owner',
            recipient_role: 'SHOP_OWNER',
            shop_id: id,
            kind: 'status_updated',
            title: 'Shop status updated',
            message: `${target?.name || 'Shop'} is now marked ${code.toUpperCase()}.`,
            read: false,
            created_at: changedAt,
          },
          ...(state.notifications || []),
        ].slice(0, 40),
      }
    }),
    reviewRegistrationRequest: async (requestId, action, reason) => update((state) => {
      const req = (state.registrationRequests || []).find((item) => item.id === requestId)
      if (!req) return state
      const nowIso = timestamp()
      const nextStatus = action === 'approved' ? 'approved' : 'rejected'
      const nextAccount = action === 'approved' ? 'APPROVED' : 'REJECTED'
      return {
        ...state,
        registrationRequests: (state.registrationRequests || []).map((item) => item.id === requestId
          ? { ...item, status: nextStatus, rejection_reason: action === 'rejected' ? (reason || null) : null, reviewed_at: nowIso, updated_at: nowIso }
          : item),
        profiles: (state.profiles || []).map((p) => p.id === req.user_id
          ? { ...p, account_status: nextAccount, rejection_reason: action === 'rejected' ? (reason || null) : null }
          : p),
        businesses: state.businesses.map((b) => b.id === req.shop_id
          ? { ...b, moderation: nextStatus, verified_at: action === 'approved' ? (b.verified_at || nowIso) : null, featured: false, updated_at: nowIso }
          : b),
        notifications: [
          {
            id: crypto.randomUUID(),
            recipient_id: req.user_id,
            recipient_role: 'SHOP_OWNER',
            shop_id: req.shop_id,
            kind: action === 'approved' ? 'registration_approved' : 'registration_rejected',
            title: action === 'approved' ? 'Registration approved' : 'Registration rejected',
            message: action === 'approved'
              ? `Your shop "${req.shop_name}" has been approved by Admin. You can now update OPEN/CLOSED status.`
              : `Your registration for "${req.shop_name}" was rejected.${reason ? ' Reason: ' + reason : ''}`,
            read: false,
            created_at: nowIso,
          },
          ...(state.notifications || []),
        ].slice(0, 40),
      }
    }),
    registerShopOwnerAccount: async ({ ownerName, mobile, email, shop, photos = [] }) => {
      const shopId = 'demo-' + crypto.randomUUID()
      const requestId = 'req-' + crypto.randomUUID()
      const nowIso = timestamp()
      const encodedPhotos = []
      for (let i = 0; i < photos.length; i++) {
        encodedPhotos.push({ id: crypto.randomUUID(), position: i, image_url: await demoPhoto(photos[i]) })
      }
      update((state) => {
        const nextProfiles = (state.profiles || []).map((p) => p.id === 'demo-owner'
          ? { ...p, display_name: ownerName, mobile, account_status: 'PENDING', rejection_reason: null }
          : p)
        return {
          ...state,
          profiles: nextProfiles,
          businesses: [{
            id: shopId,
            owner_id: 'demo-owner',
            category_id: shop.category_id,
            name: shop.name,
            address: shop.address,
            village: shop.village,
            mandal: shop.village,
            district: shop.district,
            google_maps_url: shop.google_maps_url || null,
            phone: mobile,
            latitude: shop.latitude ?? null,
            longitude: shop.longitude ?? null,
            hours: createHours(shop.opens_at || '09:00', shop.closes_at || '20:00', 'hours'),
            demo: true,
            moderation: 'pending',
            verified_at: null,
            featured: false,
            created_at: nowIso,
            updated_at: nowIso,
            status: null,
            photos: encodedPhotos,
            menu: [],
          }, ...state.businesses],
          registrationRequests: [{
            id: requestId,
            user_id: 'demo-owner',
            shop_id: shopId,
            owner_name: ownerName,
            mobile,
            email,
            shop_name: shop.name,
            category_id: shop.category_id,
            shop_address: shop.address,
            village: shop.village,
            district: shop.district,
            google_maps_url: shop.google_maps_url || null,
            status: 'pending',
            rejection_reason: null,
            created_at: nowIso,
            updated_at: nowIso,
          }, ...(state.registrationRequests || [])],
          notifications: [{
            id: crypto.randomUUID(),
            recipient_id: null,
            recipient_role: 'ADMIN',
            shop_id: shopId,
            kind: 'new_registration',
            title: 'New shop registration request',
            message: `${ownerName} requested approval for ${shop.name} (${shop.village}).`,
            read: false,
            created_at: nowIso,
          }, ...(state.notifications || [])],
        }
      })
      return { needsConfirmation: false, shopId }
    },
    markNotificationRead: async (id) => update((state) => ({
      ...state,
      notifications: (state.notifications || []).map((item) => item.id === id ? { ...item, read: true } : item),
    })),
    moderate: async (id, action) => update((state) => updateBusiness(state, id, (business) => {
      const changes = {
        approved: { moderation: 'approved' },
        rejected: { moderation: 'rejected', verified_at: null, featured: false },
        verify: { verified_at: timestamp() },
        unverify: { verified_at: null },
        feature: { featured: true },
        unfeature: { featured: false },
      }
      return { ...business, ...changes[action], updated_at: timestamp() }
    })),
    removeBusiness: async (business) => update((state) => ({
      ...state,
      businesses: state.businesses.filter((item) => item.id !== business.id),
      reports: state.reports.filter((item) => item.business_id !== business.id),
      reviews: state.reviews.filter((item) => item.business_id !== business.id),
      enquiries: state.enquiries.filter((item) => item.business_id !== business.id),
    })),
    saveCategory: async (category, creating) => update((state) => {
      if (creating && state.categories.some((item) => item.id === category.id)) throw new Error('Duplicate category')
      return { ...state, categories: creating ? [...state.categories, category] : state.categories.map((item) => item.id === category.id ? category : item) }
    }),
    addPhoto: async (business, file) => {
      const image_url = await demoPhoto(file)
      update((state) => updateBusiness(state, business.id, (current) => ({
        ...current, photos: [...current.photos, { id: crypto.randomUUID(), position: current.photos.length, image_url }],
      })))
    },
    deletePhoto: async (photo, business) => update((state) => updateBusiness(state, business.id, (current) => ({
      ...current, photos: current.photos.filter((item) => item.id !== photo.id),
    }))),
    saveMenuItem: async (business, item, fields, file, removeImage) => {
      const image_url = file ? await demoPhoto(file) : removeImage ? null : item?.image_url || null
      const entry = { ...fields, image_url, id: item?.id || crypto.randomUUID(), position: item?.position ?? business.menu.length }
      update((state) => updateBusiness(state, business.id, (current) => ({
        ...current, menu: item ? current.menu.map((other) => other.id === item.id ? entry : other) : [...current.menu, entry],
      })))
    },
    deleteMenuItem: async (item, business) => update((state) => updateBusiness(state, business.id, (current) => ({
      ...current, menu: current.menu.filter((entry) => entry.id !== item.id),
    }))),
    setReportState: async (id, status) => update((state) => ({
      ...state, reports: state.reports.map((item) => item.id === id ? { ...item, status } : item),
    })),
    markEnquiryRead: async (id) => update((state) => ({
      ...state, enquiries: state.enquiries.map((item) => item.id === id ? { ...item, status: 'read' } : item),
    })),
  }
}
