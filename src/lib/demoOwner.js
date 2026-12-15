import { demoPhoto } from './api'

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
    setStatus: async (id, code) => update((state) => updateBusiness(state, id, (business) => ({
      ...business, status: { code, reported_at: timestamp() },
    }))),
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
