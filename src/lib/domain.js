export const TIME_ZONE = 'Asia/Kolkata'
export const DISTRICT_CENTER = [18.12, 82.67]
export const STATUS_MAX_AGE_MS = 4 * 60 * 60 * 1000
export const MEDICAL_CATEGORY = 'medical'
const weekdayInIndia = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, weekday: 'long' })

export function localeForLanguage(language) {
  if (language === 'te') return 'te-IN'
  if (language === 'hi') return 'hi-IN'
  return 'en-IN'
}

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
  [MEDICAL_CATEGORY, 'Medical Stores', 'మందుల దుకాణాలు', 'मेडिकल स्टोर', 'medical', 'mint'],
  ['clinics', 'Hospitals & Clinics', 'ఆసుపత్రులు, క్లినిక్‌లు', 'अस्पताल और क्लिनिक', 'clinics', 'rose'],
  ['restaurants', 'Restaurants', 'రెస్టారెంట్లు', 'रेस्टोरेंट', 'restaurants', 'peach'],
  ['hotels', 'Hotels', 'హోటళ్లు', 'होटल', 'hotels', 'lilac'],
  ['grocery', 'Grocery Stores', 'కిరాణా దుకాణాలు', 'किराना स्टोर', 'grocery', 'lime'],
  ['supermarkets', 'Supermarkets', 'సూపర్‌మార్కెట్లు', 'सुपरमार्केट', 'supermarkets', 'aqua'],
  ['clothing', 'Clothing Shops', 'బట్టల దుకాణాలు', 'कपड़ों की दुकानें', 'clothing', 'lavender'],
  ['electronics', 'Electronics Shops', 'ఎలక్ట్రానిక్స్ దుకాణాలు', 'इलेक्ट्रॉनिक्स दुकानें', 'electronics', 'blue'],
  ['mobile', 'Mobile Shops', 'మొబైల్ దుకాణాలు', 'मोबाइल दुकानें', 'mobile', 'blue'],
  ['bakeries', 'Bakeries', 'బేకరీలు', 'बेकरी', 'bakeries', 'peach'],
  ['coffee', 'Tea & Coffee Shops', 'టీ, కాఫీ దుకాణాలు', 'चाय और कॉफी दुकानें', 'coffee', 'peach'],
  ['produce', 'Fruits & Vegetables', 'పండ్లు, కూరగాయలు', 'फल और सब्ज़ियाँ', 'produce', 'lime'],
  ['salons', 'Salons', 'సెలూన్లు', 'सैलून', 'salons', 'lilac'],
  ['hardware', 'Hardware Shops', 'హార్డ్‌వేర్ దుకాణాలు', 'हार्डवेयर दुकानें', 'hardware', 'aqua'],
  ['auto', 'Automobile Services', 'వాహన సేవలు', 'ऑटोमोबाइल सेवाएँ', 'auto', 'blue'],
  ['repair', 'Repair Centers', 'మరమ్మత్తు కేంద్రాలు', 'मरम्मत केंद्र', 'repair', 'mint'],
  ['slippers', 'Slippers Shop', 'చెప్పుల దుకాణం', 'चप्पल दुकान', 'clothing', 'blue'],
  ['xerox', 'Xerox & Printing', 'జిరాక్స్ షాప్', 'ज़ेरॉक्स और प्रिंटिंग', 'electronics', 'aqua'],
  ['beauty-parlour', 'Beauty Parlour', 'బ్యూటీ పార్లర్', 'ब्यूटी पार्लर', 'salons', 'rose'],
  ['enterprises', 'Enterprises', 'ఎంటర్‌ప్రైజెస్ షాప్', 'एंटरप्राइजेज़', 'other', 'lavender'],
  ['tailor', 'Tailor Shop', 'టైలర్ షాప్', 'दर्ज़ी दुकान', 'clothing', 'lilac'],
  ['kirana', 'Kirana Shop', 'కిరాణా షాప్', 'किराना दुकान', 'grocery', 'lime'],
  ['pan-shop', 'Pan Shop', 'పాన్ షాప్', 'पान दुकान', 'coffee', 'mint'],
  ['mechanic', 'Mechanic Shop', 'మెకానిక్ షాప్', 'मैकेनिक दुकान', 'repair', 'blue'],
  ['watches', 'Watches Shop', 'గడియారాల షాప్', 'घड़ी की दुकान', 'other', 'aqua'],
  ['chicken-mutton', 'Chicken & Mutton', 'చికెన్ & మటన్ షాప్', 'चिकन और मटन दुकान', 'restaurants', 'peach'],
  ['jewellery', 'Jewellery Shop', 'నగల దుకాణం', 'ज्वेलरी दुकान', 'other', 'lilac'],
  ['agriculture', 'Agriculture Shop', 'వ్యవసాయ దుకాణం', 'कृषि सामग्री दुकान', 'produce', 'mint'],
  ['fast-food', 'Fast Food Center', 'ఫాస్ట్ ఫుడ్ సెంటర్', 'फ़ास्ट फ़ूड सेंटर', 'restaurants', 'peach'],
  ['wholesale', 'Wholesale Stalls', 'హోల్‌సేల్ స్టాల్స్', 'थोक स्टॉल', 'supermarkets', 'lavender'],
  ['other', 'Other Local Businesses', 'ఇతర స్థానిక వ్యాపారాలు', 'अन्य स्थानीय दुकानें', 'other', 'lavender'],
].map(([id, name, name_te, name_hi, icon, tone], index) => ({
  id, name, name_te, name_hi, icon, tone, position: id === 'other' ? 990 : index * 10, active: true,
}))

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
  pedabayalu: 'పెదబయలు',
  'araku mandal': 'అరకు మండలం',
  'paderu mandal': 'పాడేరు మండలం',
}

export const locationNamesHi = {
  paderu: 'पदेरु',
  hukumpeta: 'हुकुमपेटा',
  'g. madugula': 'जी. माडुगुला',
  araku: 'अराकू',
  'araku valley': 'अराकू वैली',
  chintapalli: 'चिंतापल्ली',
  ananthagiri: 'अनंतगिरी',
  dumbriguda: 'डुम्ब्रीगुडा',
  munchingiputtu: 'मुंचिंगिपुट्टु',
  pedabayalu: 'पेदाबयालु',
  'araku mandal': 'अराकू मंडल',
  'paderu mandal': 'पदेरु मंडल',
}

export function localValue(record, key, language) {
  if (!record) return ''
  const value = record[key] ?? ''
  const lower = String(value).toLowerCase()
  if (language === 'te') return record[key + '_te'] || locationNames[lower] || value
  if (language === 'hi') return record[key + '_hi'] || locationNamesHi[lower] || value
  return value
}

export function availability(business, now, trustworthy = true) {
  const status = business.status
  if (!trustworthy || !statuses.includes(status?.code)) return 'unconfirmed'
  const reported = Date.parse(status.reported_at)
  const verified = Date.parse(business.verified_at)
  if (!(verified <= reported && reported <= now && now < statusExpiresAt(business))) return 'unconfirmed'
  return status.code
}

export function statusExpiresAt(business) {
  const deadline = Date.parse(business.status?.reported_at) + STATUS_MAX_AGE_MS
  return Math.min(deadline, Date.parse(business.status?.expires_at))
}

export function businessUpdate(business) {
  const reported = business.status?.reported_at
  if (reported && (!business.updated_at || Date.parse(reported) >= Date.parse(business.updated_at))) return reported
  return business.updated_at
}

export function computeTrustScore(business, now, trustworthy = true, options = {}) {
  const { openReports = 0, ratingAvg = null } = options
  const statusCode = availability(business, now, trustworthy)
  const reported = Date.parse(business.status?.reported_at)
  const ageMinutes = Number.isFinite(reported) ? Math.max(0, (now - reported) / 60000) : Infinity

  // Freshness points (0–40)
  let freshness = 10
  if (statusCode !== 'unconfirmed') {
    if (ageMinutes <= 30) freshness = 40
    else if (ageMinutes <= 90) freshness = 36
    else if (ageMinutes <= 180) freshness = 30
    else freshness = 24
  } else if (Number.isFinite(ageMinutes) && ageMinutes <= 1440) {
    freshness = 16
  }

  // Identity verification (0–30)
  const verified = Boolean(business.verified_at)
  const identity = business.verified_at ? 30 : 10

  // Profile & schedule completeness (0–20)
  const hasHours = Array.isArray(business.hours) && business.hours.length >= 7
  const hasLocation = hasPoint(business)
  const completeness = 8 + (hasHours ? 7 : 0) + (hasLocation ? 5 : 0)

  // Community accuracy (0–10)
  const ratingBonus = Number.isFinite(ratingAvg) ? Math.round((ratingAvg / 5) * 4) : 2
  const penalty = Math.min(18, Math.max(0, openReports) * 9)
  const community = Math.max(0, 6 + ratingBonus - penalty)

  const score = Math.max(15, Math.min(99, freshness + identity + completeness + community))
  const tier = score >= 85 ? 'high' : score >= 65 ? 'medium' : 'low'

  return {
    score,
    tier,
    verified,
    fresh: statusCode !== 'unconfirmed',
    hasHours,
    hasLocation,
    openReports,
  }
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
  return new Intl.DateTimeFormat(localeForLanguage(language), {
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
  const locale = localeForLanguage(language)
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
  return new Intl.DateTimeFormat(localeForLanguage(language), {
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
    return [id, { id, name, name_te: locationNames[id], name_hi: locationNamesHi[id] }]
  }))
  for (const business of businesses) {
    for (const field of ['village', 'mandal']) {
      const id = areaKey(business[field])
      if (id && !options.has(id)) {
        options.set(id, {
          id,
          name: business[field].trim(),
          name_te: localValue(business, field, 'te'),
          name_hi: localValue(business, field, 'hi'),
        })
      }
    }
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function matchesArea(business, area) {
  const selectedArea = areaKey(area)
  return !selectedArea || selectedArea === areaKey(business.village) || selectedArea === areaKey(business.mandal)
}

const voiceCategoryAliases = {
  medical: ['medical', 'pharmacy', 'chemist', 'medicine', 'tablet', 'మెడికల్', 'మందుల', 'ఫార్మసీ', 'మందు', 'मेडिकल', 'दवा', 'फार्मेसी'],
  clinics: ['clinic', 'hospital', 'doctor', 'ఆసుపత్రి', 'క్లినిక్', 'డాక్టర్', 'अस्पताल', 'क्लिनिक', 'डॉक्टर'],
  restaurants: ['restaurant', 'food', 'meals', 'tiffin', 'hotel', 'రెస్టారెంట్', 'భోజనం', 'టిఫిన్', 'వంటశాల', 'रेस्टोरेंट', 'खाना', 'भोजन'],
  grocery: ['grocery', 'kirana', 'provision', 'కిరాణా', 'సరుకులు', 'किराना', 'राशन'],
  coffee: ['coffee', 'tea', 'cafe', 'కాఫీ', 'టీ', 'కేఫ్', 'कॉफी', 'चाय', 'कैफे'],
  bakeries: ['bakery', 'cake', 'bread', 'బేకరీ', 'केक', 'बेकरी'],
  hotels: ['guesthouse', 'stay', 'lodge', 'room', 'బస', 'లాడ్జి', 'होटल', 'लॉज'],
  slippers: ['slipper', 'slippers', 'footwear', 'chappal', 'sandals', 'shoes', 'చెప్పుల', 'చెప్పులు', 'चप्पल', 'जूते'],
  xerox: ['xerox', 'x-rax', 'print', 'printing', 'photocopy', 'జిరాక్స్', 'ప్రింట్', 'ज़ेरॉक्स', 'प्रिंट'],
  'beauty-parlour': ['beauty', 'parlour', 'parlor', 'makeup', 'బ్యూటీ', 'పార్లర్', 'ब्यूटी', 'पार्लर'],
  enterprises: ['enterprise', 'enterprises', 'ఎంటర్‌ప్రైజెస్', 'एंटरप्राइजेज़'],
  tailor: ['tailor', 'stitching', 'blouse', 'టైలర్', 'కుట్టు', 'दर्जी', 'सिलाई'],
  kirana: ['kirana', 'general', 'provision', 'కిరాణా', 'किराना'],
  'pan-shop': ['pan', 'paan', 'betel', 'పాన్', 'पान'],
  mechanic: ['mechanic', 'puncture', 'garage', 'bike repair', 'మెకానిక్', 'मैकेनिक', 'गैरेज'],
  watches: ['watch', 'watches', 'clock', 'గడియారం', 'గడియారాల', 'घड़ी'],
  'chicken-mutton': ['chicken', 'mutton', 'meat', 'non veg', 'చికెన్', 'మటన్', 'మాంసం', 'चिकन', 'मटन'],
  jewellery: ['jewellery', 'jewelry', 'gold', 'silver', 'నగల', 'బంగారం', 'ज्वेलरी', 'सोना'],
  agriculture: ['agriculture', 'seeds', 'fertilizer', 'pesticide', 'farm', 'వ్యవసాయ', 'ఎరువులు', 'విత్తనాలు', 'कृषि', 'खाद', 'बीज'],
  'fast-food': ['fast food', 'noodles', 'manchurian', 'fried rice', 'snacks', 'ఫాస్ట్ ఫుడ్', 'फ़ास्ट फ़ूड'],
  wholesale: ['wholesale', 'whole sale', 'whole sell', 'stalls', 'bulk', 'హోల్‌సేల్', 'స్టాల్స్', 'थोक'],
}

export function parseVoiceQuery(transcript, categories = [], businesses = []) {
  const raw = normalize(transcript)
  if (!raw) return { q: '' }
  const areas = directoryAreas(businesses)
  let detectedArea = ''
  for (const area of areas) {
    const names = [area.id, area.name, area.name_te, area.name_hi].map(normalize).filter(Boolean)
    if (names.some((token) => raw.includes(token))) {
      detectedArea = area.id
      break
    }
  }

  let detectedCategory = ''
  for (const category of categories) {
    const labels = [category.id, category.name, category.name_te, category.name_hi].map(normalize).filter(Boolean)
    if (labels.some((token) => token.length > 2 && raw.includes(token))) {
      detectedCategory = category.id
      break
    }
  }
  if (!detectedCategory) {
    for (const [id, aliases] of Object.entries(voiceCategoryAliases)) {
      if (aliases.some((alias) => raw.includes(normalize(alias)))) {
        detectedCategory = id
        break
      }
    }
  }

  let detectedStatus = ''
  if (['open', 'ఓపెన్', 'తెరిచి', 'खुली', 'खुला', 'चालू'].some((w) => raw.includes(w))) detectedStatus = 'open'
  else if (['break', 'విరామం', 'ब्रेक'].some((w) => raw.includes(w))) detectedStatus = 'break'
  else if (['temporarily', 'తాత్కాలిక', 'अस्थायी'].some((w) => raw.includes(w))) detectedStatus = 'temporary'
  else if (['closed', 'మూసి', 'బంద్', 'बंद'].some((w) => raw.includes(w))) detectedStatus = 'closed'

  if (detectedArea || detectedCategory || detectedStatus) {
    return {
      q: '',
      area: detectedArea,
      category: detectedCategory,
      status: detectedStatus || 'open',
    }
  }
  return { q: transcript.trim(), status: 'all' }
}

export function filterBusinesses(businesses, categories, options) {
  const { q, category, area, filter, sort, now, trustworthy, origin, saved } = options
  const words = normalize(q).split(/\s+/).filter(Boolean)
  return businesses.filter((business) => {
    if (category && business.category_id !== category) return false
    if (!matchesArea(business, area)) return false
    const status = availability(business, now, trustworthy)
    if (filter === 'open' && status !== 'open') return false
    if (filter === 'closed' && !closedStatuses.includes(status)) return false
    if (filter === 'temporary' && status !== 'temporary') return false
    if (filter === 'break' && status !== 'break') return false
    if (filter === 'always' && !dayKeys.every((_, day) => business.hours?.some((entry) => entry.day === day && entry.mode === 'always'))) return false
    if (filter === 'saved' && !saved.has(business.id)) return false
    if (!words.length) return true
    const group = categories.get(business.category_id)
    const searchable = [business.name, business.name_te, business.name_hi, business.mandal, business.village,
      localValue(business, 'mandal', 'te'), localValue(business, 'village', 'te'),
      localValue(business, 'mandal', 'hi'), localValue(business, 'village', 'hi'),
      business.address, business.address_te, group?.name, group?.name_te, group?.name_hi].map(normalize).join(' ')
    return words.every((word) => searchable.includes(word))
  }).sort((a, b) => {
    const recent = Date.parse(businessUpdate(b)) - Date.parse(businessUpdate(a))
    if (sort === 'nearest' && origin) return distanceKm(a, origin) - distanceKm(b, origin) || recent || a.name.localeCompare(b.name)
    return recent || a.name.localeCompare(b.name)
  })
}

export function parseGoogleMapsUrl(rawUrl) {
  const value = String(rawUrl || '').trim()
  if (!value) return { valid: true, url: null, latitude: null, longitude: null }
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    return { valid: false, url: null, latitude: null, longitude: null }
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, url: null, latitude: null, longitude: null }
  }
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ]
  for (const pattern of patterns) {
    const match = value.match(pattern)
    if (match) {
      const latitude = Number(match[1])
      const longitude = Number(match[2])
      if (latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
        return { valid: true, url: parsed.href, latitude, longitude }
      }
    }
  }
  return { valid: true, url: parsed.href, latitude: null, longitude: null }
}

export function validateOwnerRegistration(fields, { skipPassword = false } = {}) {
  const ownerName = String(fields.ownerName || '').trim()
  const mobile = String(fields.mobile || '').replace(/[\u00A0\s]+/g, ' ').trim()
  const email = String(fields.email || '').trim()
  const shopName = String(fields.shopName || '').trim()
  const categoryId = String(fields.categoryId || '').trim()
  const address = String(fields.address || '').trim()
  const village = String(fields.village || '').trim()
  const district = String(fields.district || '').trim()
  const password = String(fields.password || '')
  const confirmPassword = String(fields.confirmPassword || '')

  if (!ownerName || !shopName || !categoryId || !address || !village || !district) {
    return { valid: false, errorKey: 'requiredFieldsError' }
  }
  if (!/^\+?[0-9][0-9 ()-]{6,24}$/.test(mobile) || !/^\d{7,15}$/.test(mobile.replace(/\D/g, ''))) {
    return { valid: false, errorKey: 'invalidPhone' }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, errorKey: 'invalidEmail' }
  }
  if (!skipPassword) {
    if (password.length < 8) {
      return { valid: false, errorKey: 'passwordHint' }
    }
    if (password !== confirmPassword) {
      return { valid: false, errorKey: 'passwordMismatch' }
    }
  }
  const maps = parseGoogleMapsUrl(fields.googleMapsUrl)
  if (!maps.valid) {
    return { valid: false, errorKey: 'invalidMapsUrl' }
  }
  return { valid: true, errorKey: '', maps }
}

export function directionsUrl(business, origin) {
  if (!origin && business.google_maps_url) {
    const maps = parseGoogleMapsUrl(business.google_maps_url)
    if (maps.valid && maps.url) return maps.url
  }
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
      business.district || 'Alluri Sitharama Raju District', 'Andhra Pradesh, India'].filter(Boolean))].join(', '))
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
