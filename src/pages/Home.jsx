import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight, Bell, CheckCircle2, ChevronDown, Clock3, Cross, Heart, List, Map, MapPin, Mic, MicOff, MoreHorizontal, Search, Store, X,
} from 'lucide-react'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import {
  availability, closedStatuses, directoryAreas, filterBusinesses, hasPoint,
  localValue, localeForLanguage, matchesArea, MEDICAL_CATEGORY, parseVoiceQuery, statusLabels,
} from '../lib/domain'
import { getCategoryIcon } from '../components/icons'
import { DirectoryNotice, Empty, Notice, Pending, VillagePicker } from '../components/Shell'
import { ListingCard, ListingImage, StatusPill, UpdatedTime } from '../components/ListingCard'

const LeafletMap = lazy(() => import('../components/LeafletMap'))
const filters = [
  { id: 'all', label: 'allBusinesses' },
  { id: 'open', label: 'openNow' },
  { id: 'closed', label: 'filterClosed' },
  { id: 'temporary', label: 'filterTemporary' },
  { id: 'break', label: 'filterBreak' },
  { id: 'always', label: 'filterAlways' },
  { id: 'saved', label: 'saved', icon: Heart },
]
const pageSize = 9

function Hero({ query, onSearch, onVoiceIntent, areas, area, onAreaChange, businesses, categories }) {
  const { t, language } = useLanguage()
  const { showMedia } = useDirectory()
  const [draft, setDraft] = useState(query)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState('')
  const recognitionRef = useRef(null)

  useEffect(() => setDraft(query), [query])
  useEffect(() => () => recognitionRef.current?.stop?.(), [])

  function toggleVoiceSearch() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceNote(t('voiceUnsupported'))
      return
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }
    setVoiceNote('')
    const recognition = new SpeechRecognition()
    recognition.lang = localeForLanguage(language)
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    recognitionRef.current = recognition
    setListening(true)
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      setDraft(transcript)
      setVoiceNote(`“${transcript}”`)
      const intent = parseVoiceQuery(transcript, categories, businesses)
      onVoiceIntent(intent)
    }
    recognition.onerror = () => {
      setListening(false)
      setVoiceNote(t('voiceUnsupported'))
    }
    recognition.onend = () => setListening(false)
    recognition.start()
  }

  return <section className="hero-band" aria-labelledby="hero-heading">
    {showMedia && <img src="/images/eastern-ghats.jpg" alt="" className="hero-photo" fetchPriority="high" />}
    <div className="hero-shade" />
    <div className="container hero-inner">
      <div className="hero-copy">
        <h1 id="hero-heading">
          {t('heroTitleStart')}{' '}
          <em className="hero-open-highlight">{t('heroTitleOpen')}</em>{' '}
          {t('heroTitleEnd')}
        </h1>
        <p className="hero-description">{t('heroSubSimple')}</p>
      </div>

      <form className="hero-search-pill" role="search" onSubmit={(event) => { event.preventDefault(); onSearch(draft.trim(), area) }}>
        <div className="hero-search-input-wrap">
          <Search size={19} strokeWidth={2.2} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            maxLength={150}
            aria-label={t('search')}
            placeholder={t('searchPlaceholder')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          {draft && <button className="icon-button search-clear" type="button" aria-label={t('clearSearch')}
            onClick={() => { setDraft(''); setVoiceNote(''); if (query) onSearch('', area) }}><X size={16} /></button>}
          <button
            className={'icon-button voice-button' + (listening ? ' is-listening' : '')}
            type="button"
            aria-label={t('voiceSearch')}
            title={t('voiceSearch')}
            onClick={toggleVoiceSearch}
          >
            {listening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
        </div>
        <span className="hero-search-divider" aria-hidden="true" />
        <div className="hero-search-village">
          <VillagePicker
            areas={areas}
            value={area}
            onChange={(nextArea) => onAreaChange(nextArea)}
            label={t('selectArea')}
            placeholder={t('asrShort')}
            allLabel={t('allAreas')}
            getLabel={(entry) => localValue(entry, 'name', language)}
            tone="hero"
          />
        </div>
        <button className="button button-yellow hero-search-btn" type="submit">
          <Search size={18} strokeWidth={2.4} aria-hidden="true" />
          <span>{t('search')}</span>
        </button>
      </form>
      {(listening || voiceNote) && (
        <div className="voice-hint-row">
          <span className="voice-live-status">{listening ? <><Mic size={13} />{t('voiceListening')}</> : voiceNote}</span>
        </div>
      )}
    </div>
  </section>
}

const alertShopCategoryIds = [
  'slippers',
  'xerox',
  'beauty-parlour',
  'enterprises',
  'tailor',
  'kirana',
  'pan-shop',
  'mechanic',
  'watches',
  'chicken-mutton',
  'jewellery',
  'agriculture',
  'fast-food',
  'wholesale',
]

function FollowAlertsBanner({ categories, onSelectCategory, showCategoryPicker = false }) {
  const { t, language } = useLanguage()
  const { saved, alerts, dismissAlerts, browserAlerts, enableBrowserAlerts } = useDirectory()
  if (!saved.size && !alerts.length && !showCategoryPicker) return null
  const alertCategories = alertShopCategoryIds
    .map((id) => categories.find((entry) => entry.id === id))
    .filter(Boolean)
  return <div className="follow-banner">
    <div className="follow-banner-top">
      <div className="follow-banner-main">
        <Bell size={18} className="follow-bell" aria-hidden="true" />
        <div>
          <strong>{t('followUpdatesTitle')}</strong>
          {alerts.length > 0 ? <p>{alerts.map((entry) => `${localValue(entry, 'name', language)} ${t('statusChangedAlert')} ${t(statusLabels[entry.code] || statusLabels.unconfirmed)}`).join(' · ')}</p>
            : <p>{t('followCategoriesHint')}</p>}
        </div>
      </div>
      <div className="follow-banner-actions">
        {!browserAlerts && typeof Notification !== 'undefined' && (
          <button type="button" className="button button-outline" onClick={() => void enableBrowserAlerts()}>
            {t('enableBrowserAlerts')}
          </button>
        )}
        {browserAlerts && <span className="quiet-badge">{t('alertsActive')}</span>}
        {alerts.length > 0 && <button type="button" className="text-button" onClick={dismissAlerts}>{t('close')}</button>}
      </div>
    </div>
    {alertCategories.length > 0 && (
      <div className="follow-alert-chips-wrap">
        <span className="follow-alert-chips-title">{t('followAlertCategoriesTitle')}</span>
        <div className="follow-alert-chips">
          {alertCategories.map((cat) => {
            const Icon = getCategoryIcon(cat)
            return <button
              key={cat.id}
              type="button"
              className={'follow-alert-chip' + (cat.id === 'wholesale' ? ' is-wholesale' : '')}
              onClick={() => onSelectCategory(cat.id)}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{localValue(cat, 'name', language)}</span>
            </button>
          })}
        </div>
      </div>
    )}
  </div>
}

function DirectoryStats({ count, open, categories }) {
  const { t, locale } = useLanguage()
  const number = new Intl.NumberFormat(locale)
  const stats = [
    { count, label: 'totalRegistered', icon: Store, tone: 'mint' },
    { count: open, label: 'openRightNow', icon: Clock3, tone: 'lime' },
    { count: categories, label: 'businessCategories', icon: Grid2X2, tone: 'peach' },
  ]
  return <dl className="stat-strip">
    {stats.map(({ count: value, label, icon: Icon, tone }) => <div className="stat" key={label}>
      <span className={'stat-icon tone-' + tone} aria-hidden="true"><Icon size={19} strokeWidth={1.9} /></span>
      <div><dt>{t(label)}</dt><dd>{value === null ? '—' : number.format(value)}</dd></div>
    </div>)}
  </dl>
}

function Categories({ items, selected, onSelect }) {
  const [expanded, setExpanded] = useState(false)
  const { t, language } = useLanguage()
  const visible = expanded ? items : items.slice(0, 11)
  return <section className="floating-categories" id="categories" aria-label={t('browseCategories')}>
    <div className="category-strip-card">
      <div className="category-grid" id="category-tiles" data-expanded={expanded}>
        {visible.map((category) => {
          const Icon = getCategoryIcon(category)
          const active = selected === category.id
          return <button className={'category-tile' + (active ? ' category-selected' : '')} type="button" key={category.id}
            aria-pressed={active} onClick={() => onSelect(active ? '' : category.id)}>
            <span className={'category-icon tone-' + category.tone}><Icon size={24} strokeWidth={2} /></span>
            <span className="category-label">{localValue(category, 'name', language)}</span>
          </button>
        })}
        {items.length > 7 && (
          <button
            className={'category-tile category-more-tile' + (expanded ? ' category-selected' : '')}
            type="button"
            aria-expanded={expanded}
            aria-controls="category-tiles"
            onClick={() => setExpanded(!expanded)}
          >
            <span className="category-icon tone-slate"><MoreHorizontal size={22} strokeWidth={2.3} /></span>
            <span className="category-label">{t(expanded ? 'fewerCategories' : 'moreLabel')}</span>
          </button>
        )}
      </div>
    </div>
  </section>
}

function RecentListings({ businesses }) {
  const { t, language } = useLanguage()
  const { categoryMap, now, trustworthy, showMedia } = useDirectory()
  return <div className="recent-column">
    <div className="recent-head">
      <h2 id="recent-heading"><Clock3 size={20} className="recent-head-icon" aria-hidden="true" />{t('recentlyUpdated')}</h2>
      <Link className="recent-view-all" to="/?status=all&sort=recent#directory">
        {t('viewAllArrow')} <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
    <div className="recent-grid">
      {businesses.map((business) => {
        const category = categoryMap.get(business.category_id)
        return <Link className="recent-card" to={'/business/' + business.id} key={business.id}>
          {showMedia && <div className="recent-photo"><ListingImage photo={business.photos[0]} name="" category={category} /></div>}
          <div className="recent-text">
            <span className="recent-name">{localValue(business, 'name', language)}</span>
            <div className="recent-meta">
              <StatusPill code={availability(business, now, trustworthy)} />
              <UpdatedTime business={business} />
            </div>
          </div>
        </Link>
      })}
    </div>
  </div>
}

function OwnerBannerCard() {
  const { t } = useLanguage()
  return <aside className="owner-banner-card" aria-label={t('shopOwnerBannerTitle')}>
    <div className="owner-banner-art" aria-hidden="true">
      <span className="owner-banner-store"><Store size={38} strokeWidth={1.7} /></span>
      <span className="owner-banner-check"><CheckCircle2 size={20} strokeWidth={2.5} /></span>
    </div>
    <div className="owner-banner-text">
      <h2>{t('shopOwnerBannerTitle')}</h2>
      <p>{t('shopOwnerBannerSub')}</p>
      <div className="owner-banner-actions">
        <Link to="/owner" className="button button-navy">
          <span>{t('updateNowBtn')}</span><ArrowRight size={15} aria-hidden="true" />
        </Link>
        <Link to="/register" className="owner-banner-reg-link">{t('addYourShop')}</Link>
      </div>
    </div>
  </aside>
}

function DirectoryMap({ businesses, origin }) {
  const { t, language } = useLanguage()
  const { now, trustworthy } = useDirectory()
  const [selection, setSelection] = useState(null)
  const mapped = businesses.filter(hasPoint)
  return <div className={'map-results' + (mapped.length ? ' map-with-results' : '')}>
    <Suspense fallback={<Pending />}><LeafletMap businesses={mapped} origin={origin} selection={selection} /></Suspense>
    {mapped.length > 0 && <aside className="map-result-list" aria-label={t('mappedBusinesses')}>
      <h3>{t('mappedBusinesses')}</h3>
      {mapped.map((business) => <button type="button" className="map-result" key={business.id}
        onClick={() => setSelection({ id: business.id })}>
        <MapPin size={17} />
        <span><strong>{localValue(business, 'name', language)}</strong>
          <span>{localValue(business, 'village', language)}</span>
          <StatusPill code={availability(business, now, trustworthy)} />
          <UpdatedTime business={business} /></span>
      </button>)}
    </aside>}
  </div>
}

export default function Home() {
  const { t, language, locale } = useLanguage()
  const {
    businesses, categories, categoryMap, now, trustworthy, origin, saved, online,
    loading, geolocation, requestLocation, dataSaver, setDataSaver,
  } = useDirectory()
  const { search } = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(search)
  const query = params.get('q') || ''
  const category = params.get('category') || ''
  const area = params.get('area') || ''
  const map = params.get('view') === 'map'
  const showMap = map && online
  const defaultFilter = query || category || area || map || (!loading && !trustworthy) ? 'all' : 'open'
  const filter = filters.find((entry) => entry.id === params.get('status'))?.id || defaultFilter
  const sort = params.get('sort') === 'nearest' && origin ? 'nearest' : 'recent'
  const [expandedResults, setExpandedResults] = useState({ key: search, count: pageSize })
  const limit = expandedResults.key === search ? expandedResults.count : pageSize

  function change(changes) {
    const next = new URLSearchParams(search)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    navigate({ pathname: '/', search: next.toString(), hash: '#directory' })
  }

  async function useNearby() {
    const found = origin || await requestLocation()
    if (found) change({ sort: 'nearest', status: 'all' })
  }

  const categoryItems = useMemo(() => categories.filter((entry) => entry.active)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)), [categories])
  const areas = useMemo(() => directoryAreas(businesses), [businesses])
  const filtered = useMemo(() => filterBusinesses(businesses, categoryMap, {
    q: query, category, area, filter, sort, now, trustworthy, origin, saved,
  }), [businesses, categoryMap, query, category, area, filter, sort, now, trustworthy, origin, saved])
  const recent = useMemo(() => filterBusinesses(businesses, categoryMap, {
    filter: 'all', sort: 'recent', now, trustworthy, saved,
  }), [businesses, categoryMap, now, trustworthy, saved])
  const openCount = businesses.filter((business) => availability(business, now, trustworthy) === 'open').length
  const featured = recent.filter((business) => business.featured).slice(0, 3)
  const medicalFinder = category === MEDICAL_CATEGORY && filter === 'open'
  const areaLabel = localValue(areas.find((entry) => entry.id === area), 'name', language)
  const categoryLabel = localValue(categoryMap.get(category), 'name', language)
  const directoryTitle = medicalFinder ? t('medicalFinder') : query ? t('searchResults') :
    categoryLabel || t(filter === 'open' ? 'openNow' : filter === 'saved' ? 'saved' : 'directory')
  const emptyTitle = t(medicalFinder ? 'noOpenMedical' : filter === 'saved' ? 'noSaved' :
    filter === 'open' ? 'noOpen' : 'noListings')
  const emptyHint = t(medicalFinder ? 'noOpenMedicalHint' : filter === 'saved' ? 'noSavedHint' :
    filter === 'open' ? 'noOpenHint' : 'noListingsHint')
  const filteredLanding = !query && !category && !area && !map && filter === 'open'
  const locationError = geolocation === 'locationDenied' || geolocation === 'locationUnsupported'

  const landingOpenList = useMemo(() => {
    const openOnly = recent.filter((business) => availability(business, now, trustworthy) === 'open')
    return openOnly.length > 0 ? openOnly : recent
  }, [recent, now, trustworthy])

  return <main id="main" className="home-page">
    <Hero
      query={query}
      onSearch={(q, nextArea) => change({ q, area: nextArea || '', category: '', status: 'all' })}
      onVoiceIntent={(intent) => change({ q: intent.q || '', area: intent.area || '', category: intent.category || '', status: intent.status || 'all', view: '' })}
      areas={areas}
      area={area}
      onAreaChange={(nextArea) => change({ area: nextArea, status: nextArea ? 'all' : '' })}
      businesses={businesses}
      categories={categoryItems}
    />
    <div className="container home-body">
      {locationError && <div className="home-notice"><Notice error>{t(geolocation)}</Notice></div>}
      <FollowAlertsBanner
        categories={categoryItems}
        showCategoryPicker={filter === 'saved'}
        onSelectCategory={(id) => change({ category: id, q: '', status: 'all' })}
      />
      <Categories items={categoryItems} selected={category} onSelect={(id) => change({ category: id, q: '', status: 'all' })} />

      <section className="home-section directory-section" id="directory" aria-labelledby="directory-heading">
        <div className="open-bar-header">
          <h2 id="directory-heading">
            <span className="open-bar-dot" aria-hidden="true" />
            {filteredLanding ? t('openRightNowBar') : directoryTitle}
          </h2>
          {filteredLanding ? (
            <button type="button" className="open-bar-link" onClick={() => change({ status: 'all' })}>
              <span>{t('viewAllArrow')}</span><ArrowRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <div className="view-toggle" aria-label={t('mapView')}>
              <button className={!showMap ? 'view-active' : ''} type="button" aria-pressed={!showMap}
                onClick={() => change({ view: '', status: filter })}><List size={16} />{t('list')}</button>
              <button className={showMap ? 'view-active' : ''} type="button" aria-pressed={showMap} disabled={!online}
                onClick={() => change({ view: 'map', status: filter })}><Map size={16} />{t('map')}</button>
            </div>
          )}
        </div>

        {!filteredLanding && (
          <div className="directory-toolbar">
            <div className="filter-pills" aria-label={t('currentFilters')}>
              {filters.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={filter === id}
                className={'filter-pill' + (filter === id ? ' filter-active' : '')} onClick={() => change({ status: id })}>
                {Icon && <Icon size={14} />}{t(label)}
              </button>)}
              <button
                type="button"
                aria-pressed={category === 'wholesale'}
                className={'filter-pill' + (category === 'wholesale' ? ' filter-active' : '')}
                onClick={() => change({ category: category === 'wholesale' ? '' : 'wholesale', status: 'all' })}
              >
                {t('wholesaleStallsFilter')}
              </button>
              {category && <button className="filter-pill category-filter" type="button" onClick={() => change({ category: '' })}
                aria-label={t('clearFilters') + ' · ' + (categoryLabel || category)}><X size={14} />{categoryLabel || category}</button>}
              {area && <button className="filter-pill category-filter" type="button" onClick={() => change({ area: '' })}
                aria-label={t('clearFilters') + ' · ' + (areaLabel || area)}><X size={14} />{areaLabel || area}</button>}
            </div>
            <div className="directory-preferences">
              <label className="sort-select"><Clock3 size={16} aria-hidden="true" />
                <select value={sort} aria-label={t('sortBy')} disabled={geolocation === 'findingLocation'} onChange={async (event) => {
                  const value = event.target.value
                  if (value === 'nearest' && !origin && !await requestLocation()) return
                  change({ sort: value })
                }}><option value="recent">{t('recentlyUpdated')}</option><option value="nearest">{t('nearest')}</option></select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
              <label className="data-saver-toggle"><input type="checkbox" checked={dataSaver}
                onChange={(event) => setDataSaver(event.target.checked)} />{t('dataSaver')}</label>
            </div>
          </div>
        )}

        <div className="sr-only" role="status">{!loading && new Intl.NumberFormat(locale).format(filtered.length) + ' ' + t('results')}</div>
        <DirectoryNotice />

        {loading ? <Pending /> : filteredLanding ? (
          landingOpenList.length > 0 ? (
            <div className="listings-grid">
              {landingOpenList.slice(0, 4).map((business, index) => <ListingCard business={business} key={business.id} eager={index < 4} />)}
            </div>
          ) : (
            <Empty title={emptyTitle} hint={emptyHint} icon={Store}>
              <button className="button button-primary" type="button" onClick={() => change({ status: 'all' })}>{t('allBusinesses')}</button>
            </Empty>
          )
        ) : <>
          {showMap && <DirectoryMap key={search} businesses={filtered} origin={origin} />}
          {!filtered.length && <Empty title={emptyTitle} hint={emptyHint} icon={medicalFinder ? Cross : filter === 'saved' ? Heart : Store}>
            <button className="button button-primary" type="button"
              onClick={() => change(filter === 'open' ? { status: 'all' } : { q: '', category: '', area: '', status: 'all', sort: '' })}>
              {t(medicalFinder ? 'allMedicalShops' : filter === 'open' || filter === 'saved' ? 'allBusinesses' : 'clearFilters')}</button>
          </Empty>}
          {!showMap && filtered.length > 0 && <div className="listings-grid">
            {filtered.slice(0, limit).map((business, index) => <ListingCard business={business} key={business.id} eager={index < 4} />)}
          </div>}
          {!showMap && limit < filtered.length && <div className="load-more">
            <button className="button button-outline" type="button"
              onClick={() => setExpandedResults({ key: search, count: limit + pageSize })}>{t('loadMore')}</button>
          </div>}
        </>}
      </section>

      {filteredLanding && (
        <section className="home-bottom-split" aria-labelledby="recent-heading">
          <RecentListings businesses={recent.slice(0, 3)} />
          <OwnerBannerCard />
        </section>
      )}
    </div>
  </main>
}
