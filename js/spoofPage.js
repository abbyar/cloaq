/**
 * Self-contained page-world spoofing function for browsers without
 * chrome.debugger (e.g. Firefox Desktop & Firefox for Android).
 *
 * NOTE: Because this function is serialized by scripting.executeScript({ func }),
 * it MUST NOT reference any external imports or outer-scope variables.
 */
export function applyPageSpoof(config) {
  if (!config || typeof window === 'undefined') return

  const STATE_KEY = '__cloaqSpoofState__'
  const existing = window[STATE_KEY]
  if (existing) {
    existing.config = config
    return
  }

  const state = { config }
  try {
    Object.defineProperty(window, STATE_KEY, {
      value: state,
      writable: false,
      enumerable: false,
      configurable: false,
    })
  } catch {
    window[STATE_KEY] = state
  }

  const getValidTimezone = () => {
    const tz = state.config?.timezone
    if (!tz || typeof tz !== 'string') return null
    try {
      new OrigDateTimeFormat('en-US', { timeZone: tz })
      return tz
    } catch {
      return null
    }
  }

  const getValidLocale = () => {
    const loc = state.config?.locale
    if (!loc || typeof loc !== 'string') return null
    try {
      const canonical = Intl.getCanonicalLocales(loc)
      return canonical.length > 0 ? canonical[0] : null
    } catch {
      return null
    }
  }

  const getValidCoords = () => {
    const lat = state.config?.lat
    const lon = state.config?.lon
    if (
      typeof lat === 'number' &&
      typeof lon === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lon)
    ) {
      return { lat, lon }
    }
    return null
  }

  const OrigDateTimeFormat = Intl.DateTimeFormat
  const origResolvedOptions = OrigDateTimeFormat.prototype.resolvedOptions
  const origGetTimezoneOffset = Date.prototype.getTimezoneOffset
  const origDateToString = Date.prototype.toString
  const origDateToTimeString = Date.prototype.toTimeString
  const origDateToDateString = Date.prototype.toDateString
  const origDateToLocaleString = Date.prototype.toLocaleString
  const origDateToLocaleDateString = Date.prototype.toLocaleDateString
  const origDateToLocaleTimeString = Date.prototype.toLocaleTimeString
  const origGetFullYear = Date.prototype.getFullYear
  const origGetYear = Date.prototype.getYear
  const origGetMonth = Date.prototype.getMonth
  const origGetDate = Date.prototype.getDate
  const origGetDay = Date.prototype.getDay
  const origGetHours = Date.prototype.getHours
  const origGetMinutes = Date.prototype.getMinutes
  const origGetSeconds = Date.prototype.getSeconds

  // Compute parts & timezone offset (in minutes, matching Date.getTimezoneOffset sign)
  const getPartsInTimezone = (date, timeZone) => {
    const dtf = new OrigDateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    const map = {}
    for (const part of dtf.formatToParts(date)) {
      if (part.type !== 'literal') map[part.type] = part.value
    }
    const year = parseInt(map.year, 10)
    const month = parseInt(map.month, 10) - 1
    const day = parseInt(map.day, 10)
    const hour = parseInt(map.hour, 10) % 24
    const minute = parseInt(map.minute, 10)
    const second = parseInt(map.second, 10)
    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
    const weekday = weekdayMap[map.weekday] ?? 0
    return { year, month, day, hour, minute, second, weekday }
  }

  const getOffsetMinutes = (date, timeZone) => {
    const p = getPartsInTimezone(date, timeZone)
    const asUtc = Date.UTC(p.year, p.month, p.day, p.hour, p.minute, p.second)
    const actualSec = Math.floor(date.getTime() / 1000) * 1000
    return Math.round((actualSec - asUtc) / 60000)
  }

  const formatGmtOffset = (offsetMinutes) => {
    const sign = offsetMinutes <= 0 ? '+' : '-'
    const abs = Math.abs(offsetMinutes)
    const hh = String(Math.floor(abs / 60)).padStart(2, '0')
    const mm = String(abs % 60).padStart(2, '0')
    return `GMT${sign}${hh}${mm}`
  }

  const getLongTzName = (date, timeZone) => {
    try {
      const parts = new OrigDateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'long',
      }).formatToParts(date)
      return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone
    } catch {
      return timeZone
    }
  }

  // 1. Geolocation spoofing
  if (navigator.geolocation) {
    const geoProto = Object.getPrototypeOf(navigator.geolocation)
    const origGetCurrentPosition = geoProto.getCurrentPosition
    const origWatchPosition = geoProto.watchPosition
    const origClearWatch = geoProto.clearWatch
    const activeWatches = new Map()
    let nextWatchId = 900000

    const buildPosition = (coords) => {
      const coordsObj = {
        latitude: coords.lat,
        longitude: coords.lon,
        accuracy: 20,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
      }
      if (typeof GeolocationCoordinates !== 'undefined') {
        try {
          Object.setPrototypeOf(coordsObj, GeolocationCoordinates.prototype)
        } catch {
          // ignore
        }
      }
      const posObj = {
        coords: coordsObj,
        timestamp: Date.now(),
      }
      if (typeof GeolocationPosition !== 'undefined') {
        try {
          Object.setPrototypeOf(posObj, GeolocationPosition.prototype)
        } catch {
          // ignore
        }
      }
      return posObj
    }

    geoProto.getCurrentPosition = function getCurrentPosition(
      success,
      error,
      options
    ) {
      const coords = getValidCoords()
      if (!coords) {
        return origGetCurrentPosition.call(this, success, error, options)
      }
      if (typeof success === 'function') {
        setTimeout(() => success(buildPosition(coords)), 0)
      }
    }

    geoProto.watchPosition = function watchPosition(success, error, options) {
      const coords = getValidCoords()
      if (!coords) {
        return origWatchPosition.call(this, success, error, options)
      }
      const id = ++nextWatchId
      const timerId = setTimeout(() => {
        if (activeWatches.has(id) && typeof success === 'function') {
          success(buildPosition(coords))
        }
      }, 0)
      activeWatches.set(id, timerId)
      return id
    }

    geoProto.clearWatch = function clearWatch(id) {
      if (activeWatches.has(id)) {
        clearTimeout(activeWatches.get(id))
        activeWatches.delete(id)
        return
      }
      return origClearWatch.call(this, id)
    }
  }

  // Spoof Permissions API for geolocation so sites don't block on 'prompt'
  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    const origQuery = navigator.permissions.query.bind(navigator.permissions)
    navigator.permissions.query = function query(descriptor) {
      if (descriptor && descriptor.name === 'geolocation' && getValidCoords()) {
        return origQuery(descriptor)
          .then((status) => {
            try {
              Object.defineProperty(status, 'state', {
                get: () => 'granted',
                configurable: true,
              })
              return status
            } catch {
              return {
                name: 'geolocation',
                state: 'granted',
                onchange: null,
                addEventListener() {},
                removeEventListener() {},
                dispatchEvent() {
                  return false
                },
              }
            }
          })
          .catch(() => ({
            name: 'geolocation',
            state: 'granted',
            onchange: null,
            addEventListener() {},
            removeEventListener() {},
            dispatchEvent() {
              return false
            },
          }))
      }
      return origQuery(descriptor)
    }
  }

  // 2. Locale spoofing (navigator.language / navigator.languages)
  try {
    const navProto = Object.getPrototypeOf(navigator)
    const origLangDesc = Object.getOwnPropertyDescriptor(navProto, 'language')
    const origLangsDesc = Object.getOwnPropertyDescriptor(navProto, 'languages')

    Object.defineProperty(navProto, 'language', {
      configurable: true,
      enumerable: true,
      get() {
        const loc = getValidLocale()
        if (loc) return loc
        return origLangDesc?.get ? origLangDesc.get.call(this) : 'en-US'
      },
    })

    Object.defineProperty(navProto, 'languages', {
      configurable: true,
      enumerable: true,
      get() {
        const loc = getValidLocale()
        if (loc) {
          const base = loc.split('-')[0]
          const list = base && base !== loc ? [loc, base] : [loc]
          return Object.freeze(list)
        }
        return origLangsDesc?.get ? origLangsDesc.get.call(this) : ['en-US']
      },
    })
  } catch {
    // ignore if non-configurable
  }

  // 3. Timezone & Locale spoofing in Intl.DateTimeFormat
  const PatchedDateTimeFormat = function DateTimeFormat(locales, options) {
    const tz = getValidTimezone()
    const loc = getValidLocale()
    const effectiveLocales = locales === undefined && loc ? loc : locales
    let effectiveOptions = options
    if (tz && (!options || options.timeZone === undefined)) {
      effectiveOptions = Object.assign({}, options, { timeZone: tz })
    }
    return new OrigDateTimeFormat(effectiveLocales, effectiveOptions)
  }
  PatchedDateTimeFormat.prototype = OrigDateTimeFormat.prototype
  PatchedDateTimeFormat.supportedLocalesOf =
    OrigDateTimeFormat.supportedLocalesOf.bind(OrigDateTimeFormat)
  Intl.DateTimeFormat = PatchedDateTimeFormat

  OrigDateTimeFormat.prototype.resolvedOptions = function resolvedOptions() {
    const result = origResolvedOptions.call(this)
    const tz = getValidTimezone()
    if (tz && !result.timeZone) {
      result.timeZone = tz
    }
    return result
  }

  // Patch other Intl constructors for default locale
  const intlConstructors = [
    'NumberFormat',
    'Collator',
    'PluralRules',
    'RelativeTimeFormat',
    'ListFormat',
  ]
  for (const name of intlConstructors) {
    const OrigCtor = Intl[name]
    if (typeof OrigCtor !== 'function') continue
    const Patched = function (locales, options) {
      const loc = getValidLocale()
      const effectiveLocales = locales === undefined && loc ? loc : locales
      return new OrigCtor(effectiveLocales, options)
    }
    Patched.prototype = OrigCtor.prototype
    if (typeof OrigCtor.supportedLocalesOf === 'function') {
      Patched.supportedLocalesOf = OrigCtor.supportedLocalesOf.bind(OrigCtor)
    }
    Intl[name] = Patched
  }

  // 4. Date.prototype timezone & locale overrides
  Date.prototype.getTimezoneOffset = function getTimezoneOffset() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) {
      return origGetTimezoneOffset.call(this)
    }
    return getOffsetMinutes(this, tz)
  }

  Date.prototype.getFullYear = function getFullYear() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetFullYear.call(this)
    return getPartsInTimezone(this, tz).year
  }

  Date.prototype.getYear = function getYear() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetYear.call(this)
    return getPartsInTimezone(this, tz).year - 1900
  }

  Date.prototype.getMonth = function getMonth() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetMonth.call(this)
    return getPartsInTimezone(this, tz).month
  }

  Date.prototype.getDate = function getDate() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetDate.call(this)
    return getPartsInTimezone(this, tz).day
  }

  Date.prototype.getDay = function getDay() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetDay.call(this)
    return getPartsInTimezone(this, tz).weekday
  }

  Date.prototype.getHours = function getHours() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetHours.call(this)
    return getPartsInTimezone(this, tz).hour
  }

  Date.prototype.getMinutes = function getMinutes() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetMinutes.call(this)
    return getPartsInTimezone(this, tz).minute
  }

  Date.prototype.getSeconds = function getSeconds() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origGetSeconds.call(this)
    return getPartsInTimezone(this, tz).second
  }

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]

  Date.prototype.toDateString = function toDateString() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origDateToDateString.call(this)
    const p = getPartsInTimezone(this, tz)
    const dd = String(p.day).padStart(2, '0')
    return `${DAYS[p.weekday]} ${MONTHS[p.month]} ${dd} ${p.year}`
  }

  Date.prototype.toTimeString = function toTimeString() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origDateToTimeString.call(this)
    const p = getPartsInTimezone(this, tz)
    const hh = String(p.hour).padStart(2, '0')
    const mm = String(p.minute).padStart(2, '0')
    const ss = String(p.second).padStart(2, '0')
    const offset = getOffsetMinutes(this, tz)
    const gmt = formatGmtOffset(offset)
    const longName = getLongTzName(this, tz)
    return `${hh}:${mm}:${ss} ${gmt} (${longName})`
  }

  Date.prototype.toString = function toString() {
    const tz = getValidTimezone()
    if (!tz || Number.isNaN(this.getTime())) return origDateToString.call(this)
    return `${this.toDateString()} ${this.toTimeString()}`
  }

  Date.prototype.toLocaleString = function toLocaleString(locales, options) {
    const tz = getValidTimezone()
    const loc = getValidLocale()
    if (!tz && !loc) return origDateToLocaleString.call(this, locales, options)
    const effectiveLocales = locales === undefined && loc ? loc : locales
    const effectiveOptions =
      tz && (!options || options.timeZone === undefined)
        ? Object.assign({}, options, { timeZone: tz })
        : options
    return origDateToLocaleString.call(this, effectiveLocales, effectiveOptions)
  }

  Date.prototype.toLocaleDateString = function toLocaleDateString(
    locales,
    options
  ) {
    const tz = getValidTimezone()
    const loc = getValidLocale()
    if (!tz && !loc)
      return origDateToLocaleDateString.call(this, locales, options)
    const effectiveLocales = locales === undefined && loc ? loc : locales
    const effectiveOptions =
      tz && (!options || options.timeZone === undefined)
        ? Object.assign({}, options, { timeZone: tz })
        : options
    return origDateToLocaleDateString.call(
      this,
      effectiveLocales,
      effectiveOptions
    )
  }

  Date.prototype.toLocaleTimeString = function toLocaleTimeString(
    locales,
    options
  ) {
    const tz = getValidTimezone()
    const loc = getValidLocale()
    if (!tz && !loc)
      return origDateToLocaleTimeString.call(this, locales, options)
    const effectiveLocales = locales === undefined && loc ? loc : locales
    const effectiveOptions =
      tz && (!options || options.timeZone === undefined)
        ? Object.assign({}, options, { timeZone: tz })
        : options
    return origDateToLocaleTimeString.call(
      this,
      effectiveLocales,
      effectiveOptions
    )
  }
}
