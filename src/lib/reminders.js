import { TIME_ZONE, indiaWeekday } from './domain.js'

const istTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function parseTimeMinutes(timeStr) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || '').trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null
  }
  return hours * 60 + minutes
}

export function minutesToTimeString(totalMinutes) {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440
  const hours = Math.floor(wrapped / 60)
  const minutes = wrapped % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function formatTime12h(timeStr) {
  const total = parseTimeMinutes(timeStr)
  if (total === null) return '—'
  const hours24 = Math.floor(total / 60)
  const minutes = total % 60
  const suffix = hours24 >= 12 ? 'PM' : 'AM'
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12
  return `${hours12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

export function currentIstDateKey(nowMs = Date.now()) {
  return istDateFormatter.format(new Date(nowMs))
}

export function currentIstMinutes(nowMs = Date.now()) {
  const parts = istTimeFormatter.format(new Date(nowMs))
  return parseTimeMinutes(parts)
}

function median(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2)
}

export function learnUsualUpdateTimes(historyRows = [], hoursRows = [], nowMs = Date.now()) {
  const openMins = []
  const closeMins = []

  for (const row of historyRows) {
    const ms = Date.parse(row?.changed_at)
    if (!Number.isFinite(ms)) continue
    const mins = parseTimeMinutes(istTimeFormatter.format(new Date(ms)))
    if (mins === null) continue
    if (row.status === 'open') openMins.push(mins)
    else if (row.status === 'closed') closeMins.push(mins)
  }

  const today = indiaWeekday(nowMs)
  const todayHours = hoursRows.find((entry) => entry.day === today && entry.mode === 'hours')
    || hoursRows.find((entry) => entry.mode === 'hours')

  const learnedOpen = median(openMins)
  const learnedClose = median(closeMins)

  return {
    openTime: learnedOpen !== null
      ? minutesToTimeString(learnedOpen)
      : (todayHours?.opens_at ? String(todayHours.opens_at).slice(0, 5) : '09:00'),
    closeTime: learnedClose !== null
      ? minutesToTimeString(learnedClose)
      : (todayHours?.closes_at ? String(todayHours.closes_at).slice(0, 5) : '20:00'),
    learnedFromHistory: openMins.length > 0 || closeMins.length > 0,
    openSamples: openMins.length,
    closeSamples: closeMins.length,
  }
}

export function computeReminderWindow(targetTimeStr, leadMinutes = 10, nowMs = Date.now()) {
  const targetMins = parseTimeMinutes(targetTimeStr)
  const nowMins = currentIstMinutes(nowMs)
  if (targetMins === null || nowMins === null) {
    return { valid: false, alertTime: null, targetTime: null, isDue: false, minutesUntilTarget: null }
  }
  const safeLead = Math.max(1, Math.min(60, Number(leadMinutes) || 10))
  const alertMins = ((targetMins - safeLead) % 1440 + 1440) % 1440

  // Difference from now until targetTime, wrapped into [0..1439]
  const minutesUntilTarget = ((targetMins - nowMins) % 1440 + 1440) % 1440
  const isDue = minutesUntilTarget >= 0 && minutesUntilTarget <= safeLead

  return {
    valid: true,
    alertTime: minutesToTimeString(alertMins),
    targetTime: minutesToTimeString(targetMins),
    isDue,
    minutesUntilTarget,
  }
}

let swPromise = null
export async function registerStatusServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null
  if (!swPromise) {
    swPromise = navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('[ASR LIVE] Service worker registration skipped:', err?.message || err)
      return null
    })
  }
  return swPromise
}

export async function showSmartStatusNotification({ shopId, shopName, kind, targetTimeLabel, leadMinutes = 10 }) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false
  }
  const isOpenReminder = kind === 'open'
  const title = isOpenReminder
    ? `⏰ ${shopName}: Ready to OPEN?`
    : `⏰ ${shopName}: Ready to CLOSE?`
  const body = `Your usual ${isOpenReminder ? 'opening' : 'closing'} time (${targetTimeLabel}) is in ${leadMinutes} min. Tap a button below to update instantly.`
  const options = {
    body,
    icon: '/images/asr-live-logo.jpg',
    badge: '/images/asr-live-logo.jpg',
    tag: `asr-reminder-${shopId}-${kind}`,
    renotify: true,
    requireInteraction: true,
    data: { shopId, kind },
    actions: isOpenReminder
      ? [
          { action: 'open', title: '🟢 OPEN' },
          { action: 'temporary', title: '🟡 Temp Closed' },
        ]
      : [
          { action: 'closed', title: '🔴 CLOSED' },
          { action: 'emergency', title: '🚨 Emergency' },
        ],
  }

  try {
    const registration = await registerStatusServiceWorker()
    if (registration && typeof registration.showNotification === 'function') {
      await registration.showNotification(title, options)
      return true
    }
  } catch (err) {
    console.warn('[ASR LIVE] SW showNotification fallback:', err?.message || err)
  }

  try {
    const note = new Notification(title, {
      body,
      icon: '/images/asr-live-logo.jpg',
      tag: options.tag,
    })
    note.onclick = () => {
      window.focus()
      window.location.assign(`/owner?quick=${encodeURIComponent(shopId)}`)
      note.close()
    }
    return true
  } catch {
    return false
  }
}
