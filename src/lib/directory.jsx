import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { addPhotoLinks, cacheDirectory, isDemo, loadDirectory, onlineApi, readCachedDirectory, supabase, unwrap } from './api'
import { initialDemo } from './demo'
import { baseCategories, statusExpiresAt, availability, statusLabels } from './domain'
import { readStorage, writeStorage } from './storage'

const DemoKey = 'paderu-demo-v1'
const dataSaverKey = 'paderu-data-saver'
const snapshotLifetime = 90000
const emptyCatalog = { businesses: [], categories: baseCategories, clockOffset: 0, checkedAt: 0, loadedAt: 0 }
const DirectoryContext = createContext(null)

function connectionNeedsDataSaver() {
  const connection = navigator.connection
  return Boolean(connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType))
}

export function DirectoryProvider({ children }) {
  const [demoData, setDemoData] = useState(() => isDemo ? readStorage(DemoKey, null) || initialDemo() : null)
  const demoDataRef = useRef(demoData)
  const [demoRole, setDemoRole] = useState(() => isDemo ? readStorage('paderu-demo-role', null, true) : null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [recovery, setRecovery] = useState(false)
  const [catalog, setCatalog] = useState(() => (supabase && readCachedDirectory()) || emptyCatalog)
  const [catalogPhotos, setCatalogPhotos] = useState(null)
  const [loading, setLoading] = useState(Boolean(supabase) && !catalog.checkedAt)
  const [error, setError] = useState(!isDemo && !supabase ? 'setupError' : '')
  const [online, setOnline] = useState(() => navigator.onLine)
  const [slowConnection, setSlowConnection] = useState(connectionNeedsDataSaver)
  const [dataSaverPreference, setDataSaverPreference] = useState(() => readStorage(dataSaverKey, null))
  const [wallClock, setWallClock] = useState(() => Date.now())
  const [origin, setOrigin] = useState(null)
  const [geolocation, setGeolocation] = useState('idle')
  const [guestFavourites, setGuestFavourites] = useState(() => readStorage(isDemo ? 'paderu-demo-saved' : 'paderu-saved', []))
  const [onlineFavourites, setOnlineFavourites] = useState({ userId: null, items: [] })
  const [alerts, setAlerts] = useState([])
  const [browserAlerts, setBrowserAlerts] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted' && readStorage('asr-browser-alerts', false))
  const seenStatuses = useRef(readStorage('asr-followed-status-v1', {}))
  const refreshRef = useRef(() => Promise.resolve())
  const pendingFavourites = useRef(new Set())
  const subscriptionId = useRef(0)
  const dataSaver = dataSaverPreference ?? slowConnection
  const showMedia = online && !dataSaver

  useEffect(() => {
    const connection = navigator.connection
    function updateConnection() {
      const connected = navigator.onLine
      setOnline(connected)
      setSlowConnection(connectionNeedsDataSaver())
      if (!connected) setCatalog((current) => current.loadedAt ? { ...current, loadedAt: 0 } : current)
    }
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    connection?.addEventListener('change', updateConnection)
    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
      connection?.removeEventListener('change', updateConnection)
    }
  }, [])

  function setDataSaver(value) {
    setDataSaverPreference(value)
    writeStorage(dataSaverKey, value)
  }

  useEffect(() => {
    if (!supabase) return undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.info('[ASR LIVE] Auth state change:', { event, signedIn: Boolean(session?.user), userId: session?.user?.id || null })
      setUser(session?.user || null)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      setAuthReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  const userId = user?.id
  useEffect(() => {
    if (!userId || !supabase) {
      setProfile(null)
      return undefined
    }
    let current = true
    void (async () => {
      try {
        const completed = await onlineApi.completePendingRegistration(user)
        if (completed) void refreshRef.current()
      } catch {}
      const loadedProfile = await onlineApi.loadProfile(userId).catch((err) => {
        console.warn('[ASR LIVE] Failed loading profile:', { code: err?.code, message: err?.message })
        return null
      })
      if (current) setProfile(loadedProfile)
    })()
    void onlineApi.loadFavourites(userId).then((items) => {
      if (current) setOnlineFavourites({ userId, items })
    }).catch(() => {})
    return () => { current = false }
  }, [userId, user])

  const refreshProfile = useCallback(async () => {
    if (!userId || !supabase) return null
    const loadedProfile = await onlineApi.loadProfile(userId).catch(() => null)
    if (loadedProfile) setProfile(loadedProfile)
    return loadedProfile
  }, [userId])

  useEffect(() => {
    if (!supabase || !online) return undefined
    const abort = new AbortController()
    let queued = false
    let active
    let debounce
    async function load() {
      try {
        const data = await loadDirectory(abort.signal)
        if (!abort.signal.aborted && navigator.onLine) {
          cacheDirectory(data)
          setCatalog({ ...data, loadedAt: data.checkedAt })
          setWallClock(Date.now())
          setError('')
        }
      } catch {
        if (!abort.signal.aborted) setError('loadError')
      } finally {
        if (!abort.signal.aborted) setLoading(false)
      }
    }
    function refresh() {
      if (active) {
        queued = true
        return active
      }
      active = (async () => {
        do {
          queued = false
          await load()
        } while (queued && !abort.signal.aborted)
        active = null
      })()
      return active
    }
    refreshRef.current = refresh
    subscriptionId.current += 1
    const channel = supabase.channel('paderu-directory-updates-' + subscriptionId.current)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'directory_changes' }, () => {
        clearTimeout(debounce)
        debounce = setTimeout(refresh, 150)
      }).subscribe((status) => { if (status === 'SUBSCRIBED') void refresh() })
    void refresh()
    const poll = setInterval(refresh, 45000)
    function visible() {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      abort.abort()
      refreshRef.current = () => Promise.resolve()
      clearInterval(poll)
      clearTimeout(debounce)
      document.removeEventListener('visibilitychange', visible)
      void supabase.removeChannel(channel)
    }
  }, [online])

  useEffect(() => {
    if (!showMedia || !catalog.loadedAt || !catalog.businesses.length) return undefined
    let current = true
    void addPhotoLinks(catalog.businesses).then((businesses) => {
      if (current && businesses !== catalog.businesses) setCatalogPhotos({ catalog, businesses })
    }).catch(() => {})
    return () => { current = false }
  }, [catalog, showMedia])

  useEffect(() => {
    const tick = () => setWallClock(Date.now())
    const timer = setInterval(tick, 10000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  const businesses = useMemo(() => isDemo
    ? demoData.businesses.filter((business) => business.moderation === 'approved')
    : catalog.businesses, [demoData, catalog.businesses])

  useEffect(() => {
    const localNow = Date.now()
    let next = Infinity
    const snapshotDeadline = catalog.loadedAt + snapshotLifetime
    if (catalog.loadedAt && snapshotDeadline > localNow) next = snapshotDeadline
    for (const business of businesses) {
      const expiry = statusExpiresAt(business) - catalog.clockOffset
      if (expiry > localNow) next = Math.min(next, expiry)
    }
    if (!Number.isFinite(next) || next - localNow > 2147483647) return undefined
    const timer = setTimeout(() => setWallClock(Date.now()), next - localNow + 5)
    return () => clearTimeout(timer)
  }, [businesses, catalog.clockOffset, catalog.loadedAt, wallClock])

  const refreshDirectory = useCallback(() => refreshRef.current(), [])
  const updateDemo = useCallback((update) => {
    const next = update(demoDataRef.current)
    if (!writeStorage(DemoKey, next)) throw new Error('Demo storage is full')
    demoDataRef.current = next
    setDemoData(next)
    setWallClock(Date.now())
  }, [])

  const openDemo = useCallback((role) => {
    writeStorage('paderu-demo-role', role, true)
    setDemoRole(role)
  }, [])

  const signOut = useCallback(async () => {
    if (isDemo) {
      openDemo(null)
    } else if (supabase) {
      unwrap(await supabase.auth.signOut())
    }
  }, [openDemo])

  const requestLocation = useCallback(() => new Promise((resolve) => {
    if (!navigator.geolocation) {
      setGeolocation('locationUnsupported')
      resolve(false)
      return
    }
    setGeolocation('findingLocation')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setOrigin({ latitude: coords.latitude, longitude: coords.longitude })
      setGeolocation('locationInUse')
      resolve(true)
    }, () => {
      setGeolocation('locationDenied')
      resolve(false)
    }, { maximumAge: 300000, timeout: 12000, enableHighAccuracy: false })
  }), [])

  const savedItems = user
    ? (onlineFavourites.userId === user.id ? onlineFavourites.items : null)
    : guestFavourites
  const saved = useMemo(() => new Set(savedItems), [savedItems])
  const toggleSaved = useCallback(async (id) => {
    if (pendingFavourites.current.has(id)) return
    const alreadySaved = saved.has(id)
    if (user) {
      pendingFavourites.current.add(id)
      try {
        await onlineApi.toggleFavourite(id, user.id, alreadySaved)
        setOnlineFavourites((current) => {
          if (current.userId && current.userId !== user.id) return current
          return { userId: user.id, items: alreadySaved ? current.items.filter((item) => item !== id) : [...new Set([...current.items, id])] }
        })
      } finally {
        pendingFavourites.current.delete(id)
      }
    } else {
      setGuestFavourites((items) => {
        const next = items.includes(id) ? items.filter((item) => item !== id) : [...items, id]
        writeStorage(isDemo ? 'paderu-demo-saved' : 'paderu-saved', next)
        return next
      })
    }
  }, [saved, user])

  const categories = isDemo ? demoData.categories : catalog.categories
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories])
  const now = wallClock + catalog.clockOffset
  const snapshotAge = wallClock - catalog.loadedAt
  const trustworthy = online && (isDemo || (!error && catalog.loadedAt > 0 && snapshotAge >= 0 && snapshotAge < snapshotLifetime))
  const visibleBusinesses = showMedia && catalogPhotos?.catalog === catalog ? catalogPhotos.businesses : businesses

  useEffect(() => {
    if (!saved.size || !visibleBusinesses.length) return
    const nextSeen = { ...seenStatuses.current }
    const freshAlerts = []
    let changed = false
    for (const business of visibleBusinesses) {
      if (!saved.has(business.id)) continue
      const code = availability(business, now, trustworthy)
      const previous = nextSeen[business.id]
      if (previous && previous !== code) {
        freshAlerts.push({
          id: business.id + ':' + Date.now(),
          businessId: business.id,
          name: business.name,
          name_te: business.name_te,
          name_hi: business.name_hi,
          code,
          time: Date.now(),
        })
        if (browserAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification('ASR LIVE', { body: `${business.name} — ${statusLabels[code] || code}` })
          } catch {}
        }
      }
      if (previous !== code) {
        nextSeen[business.id] = code
        changed = true
      }
    }
    if (changed) {
      seenStatuses.current = nextSeen
      writeStorage('asr-followed-status-v1', nextSeen)
    }
    if (freshAlerts.length) {
      setAlerts((current) => [...freshAlerts, ...current].slice(0, 5))
    }
  }, [visibleBusinesses, saved, now, trustworthy, browserAlerts])

  const enableBrowserAlerts = useCallback(async () => {
    if (typeof Notification === 'undefined') return false
    if (Notification.permission === 'granted') {
      writeStorage('asr-browser-alerts', true)
      setBrowserAlerts(true)
      return true
    }
    const result = await Notification.requestPermission()
    const granted = result === 'granted'
    writeStorage('asr-browser-alerts', granted)
    setBrowserAlerts(granted)
    return granted
  }, [])

  const dismissAlerts = useCallback(() => setAlerts([]), [])

  return <DirectoryContext.Provider value={{
    businesses: visibleBusinesses, categories, categoryMap, isDemo, demoData, updateDemo, demoRole, openDemo,
    loading: online && loading, error, now, trustworthy, online, hasCatalog: Boolean(catalog.checkedAt), dataSaver, setDataSaver, showMedia,
    refreshDirectory, user, profile, refreshProfile, authReady, recovery, setRecovery, signOut,
    origin, geolocation, requestLocation, saved, toggleSaved,
    alerts, dismissAlerts, browserAlerts, enableBrowserAlerts,
  }}>{children}</DirectoryContext.Provider>
}

export function useDirectory() {
  return useContext(DirectoryContext)
}
