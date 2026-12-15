import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ChevronDown, Clock3, Cross, Grid2X2, Heart, List, LocateFixed, Map, MapPin, Plus, Search, Store, X,
} from 'lucide-react'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import { availability, directoryAreas, filterBusinesses, hasPoint, localValue, MEDICAL_CATEGORY } from '../lib/domain'
import { categoryIcons } from '../components/icons'
import { DirectoryNotice, Empty, Notice, Pending } from '../components/Shell'
import { ListingCard, ListingImage, StatusPill, UpdatedTime } from '../components/ListingCard'

const LeafletMap = lazy(() => import('../components/LeafletMap'))
const filters = [
  { id: 'all', label: 'allBusinesses' }, { id: 'open', label: 'openNow' },
  { id: 'closed', label: 'filterClosed' }, { id: 'temporary', label: 'filterTemporary' }, { id: 'always', label: 'filterAlways' },
  { id: 'saved', label: 'saved', icon: Heart },
]
const pageSize = 9

function Hero({ query, onSearch, useNearby }) {
  const { t } = useLanguage()
  const { isDemo, geolocation, showMedia } = useDirectory()
  const [draft, setDraft] = useState(query)
  useEffect(() => setDraft(query), [query])
  return <section className="hero" aria-labelledby="hero-heading">
    {showMedia && <img src="/images/eastern-ghats.jpg" alt="" className="hero-photo" fetchPriority="high" />}
    <div className="hero-shade" />
    <div className="hero-content">
      <span className="hero-region"><MapPin size={15} strokeWidth={2.1} />{t('region')}</span>
      <h1 id="hero-heading">{t('heroFirst')} <em>{t('heroLast')}</em></h1>
      <p className="hero-description">{t('heroDescription')}</p>
      <form className="hero-search" role="search" onSubmit={(event) => { event.preventDefault(); onSearch(draft.trim()) }}>
        <Search size={22} strokeWidth={1.8} className="search-icon" aria-hidden="true" />
        <input type="search" maxLength={150} aria-label={t('search')} placeholder={t('searchPlaceholder')} value={draft}
          onChange={(event) => setDraft(event.target.value)} />
        {draft && <button className="icon-button search-clear" type="button" aria-label={t('clearSearch')}
          onClick={() => { setDraft(''); if (query) onSearch('') }}><X size={17} /></button>}
        <button className="button hero-submit" type="submit">{t('search')}</button>
      </form>
      <div className="hero-location">
        <button type="button" onClick={useNearby} disabled={geolocation === 'findingLocation'}>
          <LocateFixed size={16} /><span>{t(geolocation === 'findingLocation' ? geolocation : 'useLocation')}</span>
        </button>
      </div>
    </div>
    {isDemo && <div className="hero-demo" title={t('demoDescription')}>
      <span aria-hidden="true" />{t('demoDirectory')}
    </div>}
  </section>
}

function DirectoryShortcuts({ areas, area, onArea, onMedical }) {
  const { t, language } = useLanguage()
  return <div className="directory-shortcuts">
    <label className="sort-select area-select"><MapPin size={17} aria-hidden="true" />
      <select aria-label={t('selectArea')} value={area} onChange={(event) => onArea(event.target.value)}>
        <option value="">{t('allAreas')}</option>
        {areas.map((entry) => <option value={entry.id} key={entry.id}>{localValue(entry, 'name', language)}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
    <button className="button button-primary" type="button" onClick={onMedical}><Cross size={17} />{t('medicalFinder')}</button>
    <Link className="button button-outline" to="/owner"><Store size={17} />{t('ownerLogin')}</Link>
  </div>
}

function DirectoryStats({ count, open, categories }) {
  const { t, locale } = useLanguage()
  const { isDemo } = useDirectory()
  const number = new Intl.NumberFormat(locale)
  const stats = [
    { count, label: isDemo ? 'demoCounts' : 'totalRegistered', icon: Store, tone: 'mint' },
    { count: open, label: isDemo ? 'demoOpen' : 'openRightNow', icon: Clock3, tone: 'lime' },
    { count: categories, label: 'businessCategories', icon: Grid2X2, tone: 'peach' },
  ]
  return <dl className="stat-strip">
    {stats.map(({ count: value, label, icon: Icon, tone }) => <div className="stat" key={label}>
      <span className={'stat-icon tone-' + tone} aria-hidden="true"><Icon size={21} strokeWidth={1.8} /></span>
      <div><dt>{t(label)}</dt><dd>{value === null ? '—' : number.format(value)}</dd></div>
    </div>)}
  </dl>
}

function Categories({ items, selected, onSelect }) {
  const [expanded, setExpanded] = useState(false)
  const { t, language } = useLanguage()
  return <section className="home-section category-section" id="categories" aria-labelledby="categories-heading">
    <div className="section-heading">
      <h2 id="categories-heading">{t('browseCategories')}</h2>
      {items.length > 8 && <button className="text-button" type="button" aria-expanded={expanded}
        aria-controls="category-tiles" onClick={() => setExpanded(!expanded)}>
        {t(expanded ? 'fewerCategories' : 'viewAllCategories')}<ChevronDown size={17} className={expanded ? 'rotate-180' : ''} />
      </button>}
    </div>
    <div className="category-grid" id="category-tiles" data-expanded={expanded}>
      {(expanded ? items : items.slice(0, 8)).map((category) => {
        const Icon = categoryIcons[category.icon] || Store
        const active = selected === category.id
        return <button className={'category-tile' + (active ? ' category-selected' : '')} type="button" key={category.id}
          aria-pressed={active} onClick={() => onSelect(active ? '' : category.id)}>
          <span className={'category-icon tone-' + category.tone}><Icon size={25} strokeWidth={1.75} /></span>
          <span>{localValue(category, 'name', language)}</span>
        </button>
      })}
    </div>
  </section>
}

function RecentListings({ businesses }) {
  const { t, language } = useLanguage()
  const { categoryMap, now, trustworthy, showMedia } = useDirectory()
  return <section className="home-section recent-section" aria-labelledby="recent-heading">
    <div className="section-heading"><h2 id="recent-heading">{t('recentlyUpdated')}</h2>
      <Link className="text-button" to="/?status=all&sort=recent#directory">{t('seeAll')}</Link>
    </div>
    <div className="recent-grid">
      {businesses.map((business) => {
        const category = categoryMap.get(business.category_id)
        return <Link className="recent-card" to={'/business/' + business.id} key={business.id}>
          {showMedia && <div className="recent-photo"><ListingImage photo={business.photos[0]} name="" category={category} /></div>}
          <div className="recent-text">
            <span className="recent-name">{localValue(business, 'name', language)}</span>
            <UpdatedTime business={business} />
            <div className="recent-status"><StatusPill code={availability(business, now, trustworthy)} demo={business.demo} /></div>
          </div>
        </Link>
      })}
    </div>
  </section>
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
          <StatusPill code={availability(business, now, trustworthy)} demo={business.demo} />
          <UpdatedTime business={business} /></span>
      </button>)}
    </aside>}
  </div>
}

export default function Home() {
  const { t, language, locale } = useLanguage()
  const {
    businesses, categories, categoryMap, now, trustworthy, origin, saved, isDemo, online,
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
    filter === 'open' ? (isDemo ? 'noOpenDemo' : 'noOpen') : 'noListings')
  const emptyHint = t(medicalFinder ? 'noOpenMedicalHint' : filter === 'saved' ? 'noSavedHint' :
    filter === 'open' ? 'noOpenHint' : 'noListingsHint')
  const filteredLanding = !query && !category && !area && !map && filter === 'open'
  const locationError = geolocation === 'locationDenied' || geolocation === 'locationUnsupported'

  return <main id="main" className="container home-page">
    <Hero query={query} onSearch={(q) => change({ q, category: '', status: 'all' })} useNearby={useNearby} />
    {locationError && <div className="home-notice"><Notice error>{t(geolocation)}</Notice></div>}
    <DirectoryShortcuts areas={areas} area={area} onArea={(id) => change({ area: id })}
      onMedical={() => change({ q: '', category: MEDICAL_CATEGORY, status: 'open', view: '' })} />
    <DirectoryStats count={businesses.length} open={trustworthy ? openCount : null} categories={categoryItems.length} />
    <Categories items={categoryItems} selected={category} onSelect={(id) => change({ category: id, q: '', status: 'all' })} />

    <section className="home-section directory-section" id="directory" aria-labelledby="directory-heading">
      <div className="section-heading directory-heading">
        <div>
          <h2 id="directory-heading">{filter === 'open' && !query && !category && <span className="heading-dot" aria-hidden="true" />}{directoryTitle}</h2>
          {query ? <p>{t('resultFor')} <strong>“{query}”</strong></p> : filter === 'open'
            ? <p>{t(isDemo ? 'demoOpenNote' : 'openNote')}</p> : null}
        </div>
        <div className="view-toggle" aria-label={t('mapView')}>
          <button className={!showMap ? 'view-active' : ''} type="button" aria-pressed={!showMap}
            onClick={() => change({ view: '', status: filter })}><List size={17} />{t('list')}</button>
          <button className={showMap ? 'view-active' : ''} type="button" aria-pressed={showMap} disabled={!online}
            onClick={() => change({ view: 'map', status: filter })}><Map size={17} />{t('map')}</button>
        </div>
      </div>
      <div className="directory-toolbar">
        <div className="filter-pills" aria-label={t('currentFilters')}>
          {filters.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={filter === id}
            className={'filter-pill' + (filter === id ? ' filter-active' : '')} onClick={() => change({ status: id })}>
            {Icon && <Icon size={14} />}{t(label)}
          </button>)}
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
      <div className="sr-only" role="status">{!loading && new Intl.NumberFormat(locale).format(filtered.length) + ' ' + t('results')}</div>
      <DirectoryNotice />
      {loading ? <Pending /> : <>
        {showMap && <DirectoryMap key={search} businesses={filtered} origin={origin} />}
        {!filtered.length && <Empty title={emptyTitle} hint={emptyHint} icon={medicalFinder ? Cross : filter === 'saved' ? Heart : Store}>
          <button className="button button-outline" type="button"
            onClick={() => change(filter === 'open' ? { status: 'all' } : { q: '', category: '', area: '', status: 'all', sort: '' })}>
            {t(medicalFinder ? 'allMedicalShops' : filter === 'open' || filter === 'saved' ? 'allBusinesses' : 'clearFilters')}</button>
        </Empty>}
        {!showMap && filtered.length > 0 && <div className="listings-grid">
          {filtered.slice(0, limit).map((business, index) => <ListingCard business={business} key={business.id} eager={index < 3} />)}
        </div>}
        {!showMap && limit < filtered.length && <div className="load-more">
          <button className="button button-outline" type="button"
            onClick={() => setExpandedResults({ key: search, count: limit + pageSize })}>{t('loadMore')}</button>
        </div>}
      </>}
    </section>

    {filteredLanding && recent.length > 0 && <RecentListings businesses={recent.slice(0, 3)} />}
    {filteredLanding && featured.length > 0 && <section className="home-section featured-section" aria-labelledby="featured-heading">
      <div className="section-heading"><h2 id="featured-heading">{t('featured')}</h2></div>
      <div className="listings-grid">{featured.map((business) => <ListingCard key={business.id} business={business} />)}</div>
    </section>}
    {filteredLanding && <section className="owner-cta">
      <div className="owner-cta-icon"><Store size={29} strokeWidth={1.55} /></div>
      <div><h2>{t('ownLocal')}</h2><p>{t('ownerCta')}</p></div>
      <Link to="/owner" className="button hero-submit"><Plus size={17} />{t('listBusiness')}</Link>
    </section>}
  </main>
}
