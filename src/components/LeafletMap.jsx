import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useDirectory } from '../lib/directory'
import { useLanguage } from '../lib/language'
import { availability, DISTRICT_CENTER, hasPoint, localValue, statusLabels } from '../lib/domain'

function statusPinClass(code) {
  if (code === 'open') return 'pin-open'
  if (code === 'closed' || code === 'emergency') return 'pin-closed'
  if (code === 'temporary' || code === 'break' || code === 'holiday') return 'pin-amber'
  return 'pin-unconfirmed'
}

function makeBusinessIcon(code) {
  return L.divIcon({
    className: 'map-pin-wrap',
    html: '<span class="map-pin ' + statusPinClass(code) + '"></span>',
    iconSize: [25, 29],
    iconAnchor: [12, 28],
    popupAnchor: [0, -26],
  })
}
const defaultBusinessIcon = makeBusinessIcon('unconfirmed')
const locationIcon = L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-origin"></span>', iconSize: [20, 20], iconAnchor: [10, 10], popupAnchor: [0, -9] })

const noBusinesses = []

function listingPopup(business, code, language, t, navigate) {
  const root = document.createElement('div')
  root.className = 'map-popup'
  const title = document.createElement('strong')
  title.textContent = localValue(business, 'name', language)
  const badge = document.createElement('span')
  badge.className = 'map-popup-status ' + statusPinClass(code)
  badge.textContent = t(statusLabels[code] || statusLabels.unconfirmed)
  const address = document.createElement('p')
  const demoLabel = business.demo ? t('demo') + ' · ' : ''
  address.textContent = demoLabel + [localValue(business, 'address', language), localValue(business, 'village', language)].filter(Boolean).join(', ')
  const link = document.createElement('a')
  link.href = '/business/' + encodeURIComponent(business.id)
  link.textContent = t('details')
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    navigate(link.pathname)
  })
  root.append(title, badge, address, link)
  return root
}

export default function LeafletMap({ businesses = noBusinesses, origin, compact = false, point, onMapPick, selection }) {
  const host = useRef(null)
  const mapRef = useRef(null)
  const markers = useRef(null)
  const markerById = useRef(new Map())
  const fitted = useRef('')
  const rendered = useRef('')
  const pick = useRef(onMapPick)
  const [mapError, setMapError] = useState(false)
  const { language, t } = useLanguage()
  const { now, trustworthy } = useDirectory()
  const navigate = useNavigate()

  useEffect(() => { pick.current = onMapPick }, [onMapPick])
  useEffect(() => {
    const map = L.map(host.current, { scrollWheelZoom: false }).setView(DISTRICT_CENTER, 10)
    mapRef.current = map
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      maxZoom: 19,
    }).addTo(map)
    let tileFailure
    tiles.on('tileerror', () => {
      clearTimeout(tileFailure)
      tileFailure = setTimeout(() => setMapError(true), 500)
    })
    tiles.on('tileload', () => { clearTimeout(tileFailure); setMapError(false) })
    map.on('click', ({ latlng }) => pick.current?.(latlng.lat, latlng.lng))
    markers.current = L.layerGroup().addTo(map)
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    resize.observe(host.current)
    return () => {
      clearTimeout(tileFailure)
      resize.disconnect()
      map.remove()
      mapRef.current = null
      markers.current = null
      markerById.current.clear()
      fitted.current = ''
      rendered.current = ''
    }
  }, [])

  useEffect(() => {
    const group = markers.current
    const map = mapRef.current
    if (!group || !map) return
    const listings = businesses.filter(hasPoint)
    const coded = listings.map((business) => ({ business, code: availability(business, now, trustworthy) }))
    const markerContent = JSON.stringify([language, origin, point, coded.map(({ business, code }) => [
      business.id, business.demo, code, business.latitude, business.longitude, localValue(business, 'name', language),
      localValue(business, 'address', language), localValue(business, 'village', language),
    ])])
    if (markerContent === rendered.current) return
    rendered.current = markerContent
    group.clearLayers()
    markerById.current.clear()
    const bounds = []
    for (const { business, code } of coded) {
      const position = [business.latitude, business.longitude]
      const name = (business.demo ? t('demo') + ' · ' : '') + localValue(business, 'name', language)
      const marker = L.marker(position, { icon: makeBusinessIcon(code), title: name, alt: name })
        .bindPopup(() => listingPopup(business, code, language, t, navigate)).addTo(group)
      marker.getElement()?.setAttribute('aria-label', name)
      markerById.current.set(business.id, marker)
      bounds.push(position)
    }
    if (origin) {
      const position = [origin.latitude, origin.longitude]
      const label = document.createElement('span')
      label.textContent = t('yourLocation')
      L.marker(position, { icon: locationIcon, title: label.textContent, alt: label.textContent }).bindPopup(label).addTo(group)
      if (!bounds.length || Math.abs(origin.latitude - DISTRICT_CENTER[0]) < 2 && Math.abs(origin.longitude - DISTRICT_CENTER[1]) < 2) bounds.push(position)
    }
    if (point && hasPoint(point)) {
      const position = [point.latitude, point.longitude]
      L.marker(position, { icon: defaultBusinessIcon, title: t('location'), alt: t('location') }).addTo(group)
      bounds.push(position)
    }
    const signature = JSON.stringify(bounds)
    if (fitted.current !== signature) {
      fitted.current = signature
      if (bounds.length === 1) map.setView(bounds[0], 14, { animate: false })
      else if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: false })
      else map.setView(DISTRICT_CENTER, 10, { animate: false })
    }
  }, [businesses, origin, point, language, t, navigate, now, trustworthy])

  useEffect(() => {
    const marker = markerById.current.get(selection?.id)
    const map = mapRef.current
    if (!marker || !map) return
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15), { animate: false })
    marker.openPopup()
  }, [selection])

  return <div className={'leaflet-shell' + (compact ? ' compact-map' : '')}>
    <div className={'interactive-map' + (onMapPick ? ' pick-map' : '')} ref={host}
      role="region" aria-label={t(onMapPick ? 'pickLocation' : 'mapView')} />
    {!onMapPick && <div className="map-legend" aria-label={t('currentFilters')}>
      <span className="legend-item"><i className="legend-dot pin-open" />{t('mapLegendOpen')}</span>
      <span className="legend-item"><i className="legend-dot pin-closed" />{t('mapLegendClosed')}</span>
      <span className="legend-item"><i className="legend-dot pin-amber" />{t('mapLegendAmber')}</span>
      <span className="legend-item"><i className="legend-dot pin-unconfirmed" />{t('mapLegendUnconfirmed')}</span>
    </div>}
    {mapError && <p className="map-note" role="status">{t('mapError')}</p>}
    {!onMapPick && !businesses.some(hasPoint) && <p className="map-note">{t('mapNoPoints')}</p>}
  </div>
}
