import { baseCategories, createHours } from './domain'

const initial = Date.now()
const ago = (minutes) => new Date(initial - minutes * 60000).toISOString()
const image = (name) => '/images/' + name + '.jpg'
const dishes = [
  { id: 'demo-thali', name: 'Andhra vegetable thali', name_te: 'ఆంధ్ర శాఖాహార భోజనం', description: 'Rice, seasonal curry, dal, rasam and papad.', description_te: 'అన్నం, సీజనల్ కూర, పప్పు, రసం, అప్పడం.', price: 160, image_url: image('restaurant'), available: true, position: 0 },
  { id: 'demo-coffee', name: 'Filter coffee', name_te: 'ఫిల్టర్ కాఫీ', description: 'South Indian filter coffee with milk.', description_te: 'పాలతో దక్షిణ భారత ఫిల్టర్ కాఫీ.', price: 45, image_url: image('coffee'), available: true, position: 1 },
]

const records = [
  { id: 'demo-hillview', name: 'Hillview Pharmacy', name_te: 'హిల్‌వ్యూ మందుల దుకాణం', category: 'medical', asset: 'pharmacy', village: 'Paderu', mandal: 'Paderu', address: 'Sample Market Road', address_te: 'నమూనా మార్కెట్ రోడ్డు', latitude: 18.0842, longitude: 82.6666, age: 6, status: 'open', hours: createHours(null, null, 'always'), description: 'An example neighbourhood pharmacy listing.', description_te: 'స్థానిక మందుల దుకాణానికి నమూనా నమోదు.' },
  { id: 'demo-valley-table', name: 'Valley Table Kitchen', name_te: 'వ్యాలీ టేబుల్ వంటశాల', category: 'restaurants', asset: 'restaurant', village: 'Paderu', mandal: 'Paderu', address: 'Sample Hillside Road', address_te: 'నమూనా కొండ రోడ్డు', latitude: 18.0788, longitude: 82.6802, age: 14, status: 'open', hours: createHours('08:00', '21:30'), featured: true, dine_in: true, takeaway: true, menu: dishes, description: 'A sample Andhra kitchen with a seasonal menu.', description_te: 'సీజనల్ మెనూతో నమూనా ఆంధ్ర వంటశాల.' },
  { id: 'demo-green-basket', name: 'Green Basket Grocers', name_te: 'గ్రీన్ బాస్కెట్ కిరాణా', category: 'grocery', asset: 'grocery', village: 'Hukumpeta', mandal: 'Hukumpeta', address: 'Sample Market Lane', address_te: 'నమూనా మార్కెట్ వీధి', latitude: 18.1586, longitude: 82.7076, age: 28, status: 'open', hours: createHours('07:00', '20:00'), featured: true, description: 'A sample shop for produce and everyday groceries.', description_te: 'కూరగాయలు, కిరాణా సరుకుల నమూనా దుకాణం.' },
  { id: 'demo-mist-bean', name: 'Mist & Bean Café', name_te: 'మిస్ట్ అండ్ బీన్ కేఫ్', category: 'coffee', asset: 'coffee', village: 'Araku Valley', mandal: 'Araku Valley', address: 'Sample Valley Lane', address_te: 'నమూనా లోయ వీధి', latitude: 18.3316, longitude: 82.8641, age: 47, status: 'temporary', hours: createHours('08:30', '19:00'), featured: true, dine_in: true, menu: dishes.slice(1), description: 'A sample café serving South Indian filter coffee.', description_te: 'దక్షిణ భారత ఫిల్టర్ కాఫీ అందించే నమూనా కేఫ్.' },
  { id: 'demo-sunrise', name: 'Sunrise Oven', name_te: 'సన్‌రైజ్ బేకరీ', category: 'bakeries', asset: 'bakery', village: 'Chintapalli', mandal: 'Chintapalli', address: 'Sample Garden Road', address_te: 'నమూనా తోట రోడ్డు', latitude: 17.8698, longitude: 82.343, age: 95, status: 'closed', hours: createHours('09:00', '18:00'), description: 'A sample bakery with breads and pastries.', description_te: 'రొట్టెలు, పేస్ట్రీలు అందించే నమూనా బేకరీ.' },
  { id: 'demo-fern-ridge', name: 'Fern Ridge Stay', name_te: 'ఫెర్న్ రిడ్జ్ బస', category: 'hotels', asset: 'guesthouse', village: 'Ananthagiri', mandal: 'Ananthagiri', address: 'Sample Forest Road', address_te: 'నమూనా అటవీ రోడ్డు', latitude: 18.2365, longitude: 83.0057, age: 2600, status: 'open', hours: createHours('07:00', '22:00'), description: 'A sample guesthouse in the hills.', description_te: 'కొండల్లోని నమూనా అతిథి గృహం.' },
]

export function initialDemo() {
  return {
    categories: baseCategories,
    businesses: records.map(({ category, asset, age, status, ...record }, index) => ({
      ...record,
      district: 'Alluri Sitharama Raju',
      google_maps_url: null,
      owner_id: index < 3 ? 'demo-owner' : 'demo-example-owner',
      category_id: category,
      demo: true,
      moderation: 'approved',
      verified_at: null,
      updated_at: ago(age),
      created_at: ago(age + 6900),
      status: { code: status, reported_at: ago(age), expires_at: null },
      photos: [{ id: record.id + '-photo', image_url: image(asset), position: 0 }],
      menu: record.menu || [],
    })),
    profiles: [
      { id: 'demo-owner', display_name: 'Demo Shop Owner', mobile: '+91 98765 00001', role: 'SHOP_OWNER', account_status: 'APPROVED', rejection_reason: null, created_at: ago(7000) },
      { id: 'demo-example-owner', display_name: 'Sample Vendor', mobile: '+91 98765 00002', role: 'SHOP_OWNER', account_status: 'APPROVED', rejection_reason: null, created_at: ago(7200) },
    ],
    registrationRequests: [],
    statusHistory: [],
    notifications: [],
    reports: [],
    enquiries: [],
    reviews: [],
  }
}
