const DEFAULT_CENTER = [20, 0]
const DEFAULT_ZOOM = 2
const SELECTED_ZOOM = 10
const SEARCH_ZOOM = 11

const roundCoord = (value) => Number(value.toFixed(4))

const isValidCoord = (lat, lon) =>
  Number.isFinite(lat) &&
  Number.isFinite(lon) &&
  lat >= -90 &&
  lat <= 90 &&
  lon >= -180 &&
  lon <= 180

const createPinIcon = () =>
  window.L.divIcon({
    className: 'cloaq-map-pin',
    html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 36" width="28" height="36">
      <path d="M14 1C6.82 1 1 6.82 1 14c0 9.75 13 21 13 21s13-11.25 13-21C27 6.82 21.18 1 14 1z" fill="#333333" stroke="#ffffff" stroke-width="2"/>
      <circle cx="14" cy="14" r="4.5" fill="#ffffff"/>
    </svg>`,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
  })

export const createMapPicker = ({
  containerEl,
  searchInputEl,
  searchButtonEl,
  searchResultsEl,
  searchStatusEl,
  onSelect,
}) => {
  let map = null
  let marker = null
  let pendingCoords = null
  let searchAbortController = null

  const showStatus = (message) => {
    if (!message) {
      searchStatusEl.textContent = ''
      searchStatusEl.classList.add('hidden')
      return
    }
    searchStatusEl.textContent = message
    searchStatusEl.classList.remove('hidden')
  }

  const hideResults = () => {
    searchResultsEl.innerHTML = ''
    searchResultsEl.classList.add('hidden')
  }

  const placeMarker = (lat, lon) => {
    if (!map) return

    if (marker) {
      marker.setLatLng([lat, lon])
    } else {
      marker = window.L.marker([lat, lon], {
        draggable: true,
        icon: createPinIcon(),
      }).addTo(map)

      marker.on('dragend', () => {
        const pos = marker.getLatLng().wrap()
        const roundedLat = roundCoord(pos.lat)
        const roundedLon = roundCoord(pos.lng)
        marker.setLatLng([roundedLat, roundedLon])
        onSelect(roundedLat, roundedLon)
      })
    }
  }

  const removeMarker = () => {
    if (marker && map) {
      map.removeLayer(marker)
      marker = null
    }
  }

  const init = () => {
    if (map || !window.L) return

    const hasPending =
      pendingCoords && isValidCoord(pendingCoords.lat, pendingCoords.lon)

    map = window.L.map(containerEl, {
      center: hasPending
        ? [pendingCoords.lat, pendingCoords.lon]
        : DEFAULT_CENTER,
      zoom: hasPending ? SELECTED_ZOOM : DEFAULT_ZOOM,
      worldCopyJump: true,
    })

    window.L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        attribution: '&copy; Esri',
      }
    ).addTo(map)

    if (hasPending) {
      placeMarker(pendingCoords.lat, pendingCoords.lon)
    }

    map.on('click', (e) => {
      const pos = e.latlng.wrap()
      const roundedLat = roundCoord(pos.lat)
      const roundedLon = roundCoord(pos.lng)
      placeMarker(roundedLat, roundedLon)
      hideResults()
      showStatus('')
      onSelect(roundedLat, roundedLon)
    })
  }

  const refreshSize = () => {
    if (!map) return
    requestAnimationFrame(() => {
      map.invalidateSize()
    })
  }

  const setCoordinates = (lat, lon, { pan = true, zoom } = {}) => {
    if (isValidCoord(lat, lon)) {
      pendingCoords = { lat, lon }
      if (!map) return

      placeMarker(lat, lon)
      if (pan) {
        const targetZoom =
          zoom ?? (map.getZoom() <= 3 ? SELECTED_ZOOM : map.getZoom())
        map.setView([lat, lon], targetZoom)
      }
    } else {
      pendingCoords = null
      removeMarker()
    }
  }

  const fetchSearchResults = async (query, signal) => {
    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
        query
      )}`
      const response = await fetch(nominatimUrl, {
        signal,
        headers: { Accept: 'application/json' },
      })
      if (response.ok) {
        const data = await response.json()
        if (Array.isArray(data)) {
          return data.map((item) => ({
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            label: item.display_name,
          }))
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error
    }

    // Fallback to Photon (OSM-based geocoder) if Nominatim blocks or rate-limits
    const photonUrl = `https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(
      query
    )}`
    const fallbackResponse = await fetch(photonUrl, {
      signal,
      headers: { Accept: 'application/json' },
    })
    if (!fallbackResponse.ok) {
      throw new Error(`HTTP ${fallbackResponse.status}`)
    }
    const photonData = await fallbackResponse.json()
    return (photonData.features || []).map((feature) => {
      const [lon, lat] = feature.geometry?.coordinates || []
      const props = feature.properties || {}
      const label = [props.name, props.city, props.state, props.country]
        .filter(Boolean)
        .join(', ')
      return { lat, lon, label: label || `${lat}, ${lon}` }
    })
  }

  const performSearch = async () => {
    const query = searchInputEl.value.trim()
    if (!query) {
      hideResults()
      showStatus('')
      return
    }

    if (searchAbortController) {
      searchAbortController.abort()
    }
    searchAbortController = new AbortController()

    hideResults()
    showStatus('Searching...')
    searchButtonEl.disabled = true

    try {
      const results = await fetchSearchResults(
        query,
        searchAbortController.signal
      )

      if (!Array.isArray(results) || results.length === 0) {
        showStatus('No locations found.')
        return
      }

      showStatus('')
      searchResultsEl.innerHTML = ''

      results.forEach((item) => {
        const lat = roundCoord(item.lat)
        const lon = roundCoord(item.lon)
        if (!isValidCoord(lat, lon)) return

        const li = document.createElement('li')
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className =
          'w-full text-left px-2.5 py-2 hover:bg-gray-100 text-offBlack cursor-pointer truncate block'
        btn.textContent = item.label
        btn.title = item.label

        btn.addEventListener('click', () => {
          setCoordinates(lat, lon, { pan: true, zoom: SEARCH_ZOOM })
          hideResults()
          showStatus('')
          onSelect(lat, lon)
        })

        li.appendChild(btn)
        searchResultsEl.appendChild(li)
      })

      if (searchResultsEl.children.length > 0) {
        searchResultsEl.classList.remove('hidden')
      } else {
        showStatus('No locations found.')
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Error searching location:', error)
        showStatus('Search failed. Please try again.')
      }
    } finally {
      searchButtonEl.disabled = false
    }
  }

  searchButtonEl.addEventListener('click', performSearch)
  searchInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      performSearch()
    } else if (e.key === 'Escape') {
      hideResults()
    }
  })

  document.addEventListener('click', (e) => {
    if (
      !searchResultsEl.contains(e.target) &&
      e.target !== searchInputEl &&
      e.target !== searchButtonEl
    ) {
      hideResults()
    }
  })

  return {
    init,
    refreshSize,
    setCoordinates,
  }
}
