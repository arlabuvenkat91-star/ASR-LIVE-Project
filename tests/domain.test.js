import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeReminderWindow, learnUsualUpdateTimes } from '../src/lib/reminders.js'
import {
  availability, baseCategories, computeTrustScore, createHours, directoryAreas,
  filterBusinesses, indiaWeekday, MEDICAL_CATEGORY, parseGoogleMapsUrl, parseVoiceQuery,
  validateOwnerRegistration,
} from '../src/lib/domain.js'

const now = Date.parse('2026-12-01T13:00:00Z')
const reported_at = '2026-12-01T12:00:00Z'
const expires_at = '2026-12-01T16:00:00Z'
const fresh = { verified_at: '2026-12-01T11:00:00Z', status: { code: 'open', reported_at, expires_at } }

test('availability requires a verified listing, a newer report, a fresh snapshot and a future expiry', () => {
  assert.equal(availability(fresh, now), 'open')
  assert.equal(availability(fresh, Date.parse(expires_at)), 'unconfirmed')
  assert.equal(availability(fresh, now, false), 'unconfirmed')
  assert.equal(availability({ ...fresh, verified_at: null }, now), 'unconfirmed')
  assert.equal(availability({ ...fresh, verified_at: '2026-12-01T12:30:00Z' }, now), 'unconfirmed')
  assert.equal(availability({ ...fresh, status: { ...fresh.status, expires_at: null } }, now), 'unconfirmed')
  assert.equal(availability({ ...fresh, status: { ...fresh.status, expires_at: '2026-12-02T00:00:00Z' } },
    Date.parse(expires_at)), 'unconfirmed')
})

test('live status records expire four hours after the last report even with a later expires_at', () => {
  const extended = {
    verified_at: '2026-12-01T11:00:00Z',
    status: { code: 'open', reported_at, expires_at: '2026-12-01T20:00:00Z' },
  }
  assert.equal(availability(extended, now), 'open')
  assert.equal(availability(extended, Date.parse(expires_at)), 'unconfirmed')
  assert.equal(availability(extended, now, false), 'unconfirmed')
})

test('Telugu category and village searches work in the same query', () => {
  const categories = new Map(baseCategories.map((category) => [category.id, category]))
  const businesses = [
    { id: 'one', category_id: 'medical', name: 'Example', village: 'Paderu' },
    { id: 'two', category_id: 'medical', name: 'Example Two', village: 'Hukumpeta' },
  ]
  const matches = filterBusinesses(businesses, categories, { q: 'పాడేరు మందుల', filter: 'all', now })
  assert.deepEqual(matches.map((entry) => entry.id), ['one'])
})

test('weekly 24-hour schedules and confirmed current status can be filtered independently', () => {
  const categories = new Map()
  const businesses = [
    { ...fresh, id: 'one', name: 'First', hours: createHours(null, null, 'always'), status: { ...fresh.status, code: 'break' } },
    { ...fresh, id: 'two', name: 'Second', hours: createHours(null, null, 'holiday') },
    { id: 'three', name: 'Third', hours: createHours(null, null, 'always') },
  ]
  for (const [filter, matches] of [['always', ['one', 'three']], ['closed', ['one']], ['open', ['two']]]) {
    assert.deepEqual(filterBusinesses(businesses, categories, { filter, now }).map((entry) => entry.id), matches)
  }
})

test('area options include the named areas and combine with medical and live status filters', () => {
  const businesses = [
    { ...fresh, id: 'fresh-shop', name: 'First shop', category_id: MEDICAL_CATEGORY, village: 'Araku Valley' },
    { ...fresh, id: 'expired-shop', name: 'Second shop', category_id: MEDICAL_CATEGORY, village: 'A village', mandal: 'ARAKU MANDAL',
      status: { code: 'open', reported_at: '2026-12-01T08:00:00Z', expires_at: '2026-12-01T12:00:00Z' } },
    { ...fresh, id: 'another-area', name: 'Third shop', category_id: MEDICAL_CATEGORY, village: 'Chintapalli' },
    { ...fresh, id: 'temporarily-closed', name: 'Fourth shop', category_id: MEDICAL_CATEGORY, village: 'Araku',
      status: { ...fresh.status, code: 'temporary' } },
    { ...fresh, id: 'different-category', name: 'Restaurant', category_id: 'restaurants', village: 'Araku' },
  ]
  assert.deepEqual(directoryAreas(businesses).map((area) => area.name), ['A village', 'Araku', 'Chintapalli', 'Hukumpeta', 'Paderu'])
  const options = { area: 'araku', category: MEDICAL_CATEGORY, now }
  assert.deepEqual(filterBusinesses(businesses, new Map(), { ...options, filter: 'open' }).map((entry) => entry.id), ['fresh-shop'])
  assert.deepEqual(filterBusinesses(businesses, new Map(), { ...options, filter: 'open', trustworthy: false }), [])
  assert.deepEqual(filterBusinesses(businesses, new Map(), { ...options, filter: 'temporary' }).map((entry) => entry.id), ['temporarily-closed'])
})

test('India Standard Time controls the weekday and nearest sort puts unmapped results last', () => {
  assert.equal(indiaWeekday(Date.parse('2026-12-01T19:00:00Z')), 3)
  const businesses = [
    { id: 'far', name: 'Far', latitude: 20, longitude: 82 },
    { id: 'none', name: 'Unknown location', latitude: null, longitude: null },
    { id: 'near', name: 'Near', latitude: 18.01, longitude: 82 },
  ]
  const origin = { latitude: 18, longitude: 82 }
  assert.deepEqual(filterBusinesses(businesses, new Map(), { filter: 'all', sort: 'nearest', origin, now })
    .map((entry) => entry.id), ['near', 'far', 'none'])
})

test('trust score reflects freshness, identity, completeness and open reports', () => {
  const verifiedFresh = {
    verified_at: '2026-12-01T11:00:00Z',
    latitude: 18.08,
    longitude: 82.66,
    hours: createHours('08:00', '21:00'),
    status: { code: 'open', reported_at: '2026-12-01T12:45:00Z', expires_at },
  }
  const high = computeTrustScore(verifiedFresh, now, true, { openReports: 0, ratingAvg: 5 })
  const penalized = computeTrustScore({ ...verifiedFresh, verified_at: null }, now, true, { openReports: 2 })
  assert.ok(high.score >= 90)
  assert.equal(high.tier, 'high')
  assert.ok(penalized.score < high.score)
})

test('voice query parser detects Telugu, English and Hindi intents for village, category and status', () => {
  const te = parseVoiceQuery('పాడేరు లో ఓపెన్ లో ఉన్న మెడికల్ షాప్స్ చూపించు', baseCategories, [])
  assert.deepEqual(te, { q: '', area: 'paderu', category: 'medical', status: 'open' })

  const hi = parseVoiceQuery('पदेरु में खुली मेडिकल दुकान दिखाओ', baseCategories, [])
  assert.deepEqual(hi, { q: '', area: 'paderu', category: 'medical', status: 'open' })

  const en = parseVoiceQuery('closed grocery in Hukumpeta', baseCategories, [])
  assert.deepEqual(en, { q: '', area: 'hukumpeta', category: 'grocery', status: 'closed' })
})

test('Google Maps URL parser extracts coordinates and validates owner registration', () => {
  const coords = parseGoogleMapsUrl('https://www.google.com/maps/place/Paderu/@18.0842,82.6666,17z')
  assert.equal(coords.valid, true)
  assert.equal(coords.latitude, 18.0842)
  assert.equal(coords.longitude, 82.6666)
  assert.equal(parseGoogleMapsUrl('javascript:alert(1)').valid, false)

  const badPass = validateOwnerRegistration({
    ownerName: 'Ravi Kumar',
    mobile: '9876543210',
    email: 'ravi@example.com',
    shopName: 'ASR Medical',
    categoryId: 'medical',
    address: 'Main Road',
    village: 'Paderu',
    district: 'Alluri Sitharama Raju',
    googleMapsUrl: 'https://maps.google.com/?q=18.08,82.66',
    password: 'password123',
    confirmPassword: 'different',
  })
  assert.equal(badPass.valid, false)
  assert.equal(badPass.errorKey, 'passwordMismatch')

  const ok = validateOwnerRegistration({
    ownerName: 'Ravi Kumar',
    mobile: '+91 98765 43210',
    email: 'ravi@example.com',
    shopName: 'ASR Medical',
    categoryId: 'medical',
    address: 'Main Road',
    village: 'Paderu',
    district: 'Alluri Sitharama Raju',
    googleMapsUrl: 'https://maps.google.com/?q=18.08,82.66',
    password: 'password123',
    confirmPassword: 'password123',
  })
  assert.equal(ok.valid, true)
  assert.equal(ok.maps.latitude, 18.08)

  const signedInNbsp = validateOwnerRegistration({
    ownerName: 'Pandu',
    mobile: '+91\u00A098765\u00A043210',
    email: 'pandu@example.com',
    shopName: 'Pandu Kirana',
    categoryId: 'grocery',
    address: 'Market Street',
    village: 'Paderu',
    district: 'Alluri Sitharama Raju',
    googleMapsUrl: '',
    password: '',
    confirmPassword: '',
  }, { skipPassword: true })
  assert.equal(signedInNbsp.valid, true)
})

test('smart status reminder learns usual IST update times and triggers 10 minutes before', () => {
  const learned = learnUsualUpdateTimes([
    { status: 'open', changed_at: '2026-12-20T03:30:00Z' }, // 09:00 IST
    { status: 'open', changed_at: '2026-12-21T03:32:00Z' }, // 09:02 IST
    { status: 'open', changed_at: '2026-12-22T03:30:00Z' }, // 09:00 IST
    { status: 'closed', changed_at: '2026-12-20T14:30:00Z' }, // 20:00 IST
    { status: 'closed', changed_at: '2026-12-21T14:30:00Z' }, // 20:00 IST
  ], [])
  assert.equal(learned.openTime, '09:00')
  assert.equal(learned.closeTime, '20:00')
  assert.equal(learned.learnedFromHistory, true)

  // 08:50 IST = 03:20 UTC -> exactly 10 minutes before 09:00 IST
  const atAlert = computeReminderWindow('09:00', 10, Date.parse('2026-12-24T03:20:00Z'))
  assert.equal(atAlert.alertTime, '08:50')
  assert.equal(atAlert.isDue, true)
  assert.equal(atAlert.minutesUntilTarget, 10)

  // 08:40 IST = 03:10 UTC -> 20 minutes before -> not due yet
  const tooEarly = computeReminderWindow('09:00', 10, Date.parse('2026-12-24T03:10:00Z'))
  assert.equal(tooEarly.isDue, false)
  assert.equal(tooEarly.minutesUntilTarget, 20)
})
