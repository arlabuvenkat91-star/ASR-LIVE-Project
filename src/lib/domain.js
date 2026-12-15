export const TIME_ZONE = 'Asia/Kolkata'
export const SAMPLE_PHONE = '+91 ••••• •••••'
export const DISTRICT_CENTER = [18.12, 82.67]
export const STATUS_MAX_AGE_MS = 4 * 60 * 60 * 1000
export const MEDICAL_CATEGORY = 'medical'
const weekdayInIndia = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'long' })

export const statuses = ['open', 'closed', 'temporary', 'break', 'holiday', 'emergency']
export const statusLabels = {
  open: 'statusOpen',
  closed: 'statusClosed',
  temporary: 'statusTemporary',
  break: 'statusBreak',
  holiday: 'statusHoliday',
  emergency: 'statusEmergency',
  unconfirmed: 'statusUnconfirmed',
}
export const closedStatuses = ['closed', 'temporary', 'break', 'holiday', 'emergency']
export const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export const categoryPalette = ['mint', 'rose', 'peach', 'lilac', 'lime', 'aqua', 'lavender', 'blue']

export const baseCategories = [
  [MEDICAL_CATEGORY, 'Medical Stores', 'మందుల దుకాణాలు', 'medical', 'mint'],
  ['clinics', 'Hospitals & Clinics', 'ఆసుపత్రులు, క్లినిక్‌లు', 'clinics', 'rose'],
  ['restaurants', 'Restaurants', 'రెస్టారెంట్లు', 'restaurants', 'peach'],
  ['hotels', 'Hotels', 'హోటళ్లు', 'hotels', 'lilac'],
  ['grocery', 'Grocery Stores', 'కిరాణా దుకాణాలు', 'grocery', 'lime'],
  ['supermarkets', 'Supermarkets', 'సూపర్‌మార్కెట్లు', 'supermarkets', 'aqua'],
  ['clothing', 'Clothing Shops', 'బట్టల దుకాణాలు', 'clothing', 'lavender'],
  ['electronics', 'Electronics Shops', 'ఎలక్ట్రానిక్స్ దుకాణాలు', 'electronics', 'blue'],
  ['mobile', 'Mobile Shops', 'మొబైల్ దుకాణాలు', 'mobile', 'blue'],
  ['bakeries', 'Bakeries', 'బేకరీలు', 'bakeries', 'peach'],
  ['coffee', 'Tea & Coffee Shops', 'టీ, కాఫీ దుకాణాలు', 'coffee', 'peach'],
  ['produce', 'Fruits & Vegetables', 'పండ్లు, కూరగాయలు', 'produce', 'lime'],
  ['salons', 'Salons', 'సెలూన్లు', 'salons', 'lilac'],
  ['hardware', 'Hardware Shops', 'హార్డ్‌వేర్ దుకాణాలు', 'hardware', 'aqua'],
  ['auto', 'Automobile Services', 'వాహన సేవలు', 'auto', 'blue'],
  ['repair', 'Repair Centers', 'మరమ్మత్తు కేంద్రాలు', 'repair', 'mint'],
  ['other', 'Other Local Businesses', 'ఇతర స్థానిక వ్యాపారాలు', 'other', 'lavender'],
].map(([id, name, name_te, icon, tone], index) => ({ id, name, name_te, icon, tone, position: index * 10, active: true }))

export const locationNames = {
  paderu: 'పాడేరు',
  hukumpeta: 'హుకుంపేట',
  'g. madugula': 'జి. మాడుగుల',
  araku: 'అరకు',
  'araku valley': 'అరకు లోయ',
  chintapalli: 'చింతపల్లి',
  ananthagiri: 'అనంతగిరి',
  dumbriguda: 'డుంబ్రిగుడ',
  munchingiputtu: 'ముంచింగిపుట్టు',
  'pedabayalu': 'పెదబయలు',
  'araku mandal': 'అరకు మండలం',
  'paderu mandal': 'పాడేరు మండలం',
}

export function localValue(record, key, language) {
  if (!record) return ''
  const value = record[key] ?? ''
  return language === 'te' ? record[key + '_te'] || locationNames[String(value).toLowerCase()] || value : value
}

export function availability(business, now, trustworthy = true) {
  const status = business.status
  if (!trustworthy || !statuses.includes(status?.code)) return 'unconfirmed'
  const reported = Date.parse(status.reported_at)
  const verified = business.demo ? reported : Date.parse(business.verified_at)
  if (!(verified <= reported && reported <= now && now < statusExpiresAt(business))) return 'unconfirmed'
  return status.code
}

export function statusExpiresAt(business) {
  const deadline = Date.parse(business.status?.reported_at) + STATUS_MAX_AGE_MS
  return business.demo ? deadline : Math.min(deadline, Date.parse(business.status?.expires_at))
}

export function businessUpdate(business) {
  const reported = business.status?.reported_at
  if (reported && (!business.updated_at || Date.parse(reported) >= Date.parse(business.updated_at))) return reported
  return business.updated_at
}

export function createHours(opens = '09:00', closes = '20:00', mode = 'hours') {
  return dayKeys.map((_, day) => ({
    day,
    mode,
    opens_at: mode === 'hours' ? opens : null,
    closes_at: mode === 'hours' ? closes : null,
  }))
}

export function indiaWeekday(now) {
  const local = weekdayInIndia.format(now)
  return dayKeys.indexOf(local.toLowerCase())
}

export function formatHour(value, language) {
  const [hour, minute] = String(value).split(':').map(Number)
  return new Intl.DateTimeFormat(language === 'te' ? 'te-IN' : 'en-IN', {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC',
  }).format(Date.UTC(2024, 0, 1, hour, minute))
}

export function hoursLabel(day, language, t) {
  if (!day) return t('hoursUnavailable')
  if (day.mode === 'holiday') return t('weeklyHoliday')
  if (day.mode === 'always') return t('open24')
  const spansMidnight = day.closes_at < day.opens_at
  return formatHour(day.opens_at, language) + ' – ' + formatHour(day.closes_at, language) +
    (spansMidnight ? ' (' + t('nextDay') + ')' : '')
}

export function timestampLabel(timestamp, language, now, t) {
  const time = Date.parse(timestamp)
  if (!Number.isFinite(time)) return t('noUpdate')
  const locale = language === 'te' ? 'te-IN' : 'en-IN'
  const minutes = Math.floor((now - time) / 60000)
  if (minutes >= 0 && minutes < 1) return t('justNow')
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always' })
  if (minutes >= 1 && minutes < 60) return relative.format(-minutes, 'minute')
  if (minutes >= 60 && minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour')
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }).format(time)
}

export function fullTimestamp(timestamp, language) {
  const time = Date.parse(timestamp)
  if (!Number.isFinite(time)) return undefined
  return new Intl.DateTimeFormat(language === 'te' ? 'te-IN' : 'en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE,
  }).format(time) + ' IST'
}

export function hasPoint(business) {
  return Number.isFinite(business.latitude) && Number.isFinite(business.longitude)
}

export function distanceKm(business, origin) {
  if (!origin || !hasPoint(business)) return Infinity
  const radians = (n) => n * Math.PI / 180
  const startLat = radians(origin.latitude)
  const endLat = radians(business.latitude)
  const deltaLat = endLat - startLat
  const deltaLng = radians(business.longitude - origin.longitude)
  const a = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(startLat) * Math.cos(endLat) * Math.sin(deltaLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(a, 1)))
}

function normalize(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase().trim()
}

function areaKey(value) {
  const name = normalize(value).replace(/\s+/g, ' ').replace(/ mandal$/, '')
  return name === 'araku valley' ? 'araku' : name
}

export function directoryAreas(businesses) {
  const featuredAreas = ['Paderu', 'Chintapalli', 'Araku', 'Hukumpeta']
  const options = new Map(featuredAreas.map((name) => {
    const id = areaKey(name)
    return [id, { id, name, name_te: locationNames[id] }]
  }))
  for (const business of businesses) {
    for (const field of ['village', 'mandal']) {
      const id = areaKey(business[field])
      if (id && !options.has(id)) {
        options.set(id, { id, name: business[field].trim(), name_te: localValue(business, field, 'te') })
      }
    }
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function filterBusinesses(businesses, categories, options) {
  const { q, category, area, filter, sort, now, trustworthy, origin, saved } = options
  const selectedArea = areaKey(area)
  const words = normalize(q).split(/\s+/).filter(Boolean)
  return businesses.filter((business) => {
    if (category && business.category_id !== category) return false
    if (selectedArea && selectedArea !== areaKey(business.village) && selectedArea !== areaKey(business.mandal)) return false
    const status = availability(business, now, trustworthy)
    if (filter === 'open' && status !== 'open') return false
    if (filter === 'closed' && !closedStatuses.includes(status)) return false
    if (filter === 'temporary' && status !== 'temporary') return false
    if (filter === 'always' && !dayKeys.every((_, day) => business.hours?.some((entry) => entry.day === day && entry.mode === 'always'))) return false
    if (filter === 'saved' && !saved.has(business.id)) return false
    if (!words.length) return true
    const group = categories.get(business.category_id)
    const searchable = [business.name, business.name_te, business.mandal, business.village,
      localValue(business, 'mandal', 'te'), localValue(business, 'village', 'te'),
      business.address, business.address_te, group?.name, group?.name_te].map(normalize).join(' ')
    return words.every((word) => searchable.includes(word))
  }).sort((a, b) => {
    const recent = Date.parse(businessUpdate(b)) - Date.parse(businessUpdate(a))
    if (sort === 'nearest' && origin) return distanceKm(a, origin) - distanceKm(b, origin) || recent || a.name.localeCompare(b.name)
    return recent || a.name.localeCompare(b.name)
  })
}

export function directionsUrl(business, origin) {
  const endpoint = new URL('https://www.openstreetmap.org/directions')
  // OpenStreetMap accepts a textual "to" site and a route when both ends are known.
  if (hasPoint(business)) {
    const destination = business.latitude + ',' + business.longitude
    if (origin) {
      endpoint.searchParams.set('engine', 'fossgis_osrm_car')
      endpoint.searchParams.set('route', origin.latitude + ',' + origin.longitude + ';' + destination)
    } else {
      endpoint.searchParams.set('to', destination)
    }
  } else {
    endpoint.searchParams.set('to', [...new Set([business.address, business.village, business.mandal,
      'Alluri Sitharama Raju District', 'Andhra Pradesh, India'].filter(Boolean))].join(', '))
  }
  return endpoint.href
}

export function normalizeBusiness(record) {
  return {
    ...record,
    latitude: record.latitude == null ? null : Number(record.latitude),
    longitude: record.longitude == null ? null : Number(record.longitude),
    status: Array.isArray(record.status) ? record.status[0] : record.status,
    hours: record.hours || [],
    photos: [...(record.photos || [])].sort((a, b) => a.position - b.position),
    menu: [...(record.menu || [])].sort((a, b) => a.position - b.position),
  }
}
