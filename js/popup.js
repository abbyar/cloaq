import { detachDebugger } from './debugger.js'
import locationsConfigurations from './locationsConfigurations.js'
import countryLocales from './countryLocales.js'
import { createMapPicker } from './mapPicker.js'

const extensionVersion = chrome.runtime.getManifest().version
document.getElementById('extensionVersion').textContent = `v${extensionVersion}`

const reloadButton = document.getElementById('reloadButton')
const infoButton = document.getElementById('infoButton')
const configurationSelect = document.querySelector(
  'select[name="configuration"]'
)
const savedPresetsOptGroup = document.getElementById('savedPresetsOptGroup')
const locationsOptGroup = document.getElementById('locationsOptGroup')
const openSavePresetButton = document.getElementById('openSavePresetButton')
const deletePresetButton = document.getElementById('deletePresetButton')
const savePresetForm = document.getElementById('savePresetForm')
const presetNameInput = document.getElementById('presetNameInput')
const confirmSavePresetButton = document.getElementById(
  'confirmSavePresetButton'
)
const cancelSavePresetButton = document.getElementById('cancelSavePresetButton')
const savePresetStatus = document.getElementById('savePresetStatus')
const timeZoneInput = document.querySelector('input[name="timeZone"]')
const localeInput = document.querySelector('input[name="locale"]')
const latitudeInput = document.querySelector('input[name="latitude"]')
const longitudeInput = document.querySelector('input[name="longitude"]')
const toggleMapButton = document.getElementById('toggleMapButton')
const toggleMapLabel = document.getElementById('toggleMapLabel')
const mapSection = document.getElementById('mapSection')
const mapContainer = document.getElementById('mapContainer')
const mapSearchInput = document.getElementById('mapSearchInput')
const mapSearchButton = document.getElementById('mapSearchButton')
const mapSearchResults = document.getElementById('mapSearchResults')
const mapSearchStatus = document.getElementById('mapSearchStatus')
const hostPermissionBanner = document.getElementById('hostPermissionBanner')
const grantHostPermissionButton = document.getElementById(
  'grantHostPermissionButton'
)
// const debuggerApiModeCheckbox = document.querySelector(
//   'input[name="debuggerApiMode"]'
// )

const SAVED_PRESET_PREFIX = 'saved:'

let ipData = null
let savedPresets = []

// Add location options to the select menu
Object.entries(locationsConfigurations).forEach(([key, location]) => {
  const option = document.createElement('option')
  option.value = key
  option.textContent = location.name
  locationsOptGroup.appendChild(option)
})

const updateDeleteButtonVisibility = () => {
  const isSavedSelected =
    configurationSelect.value.startsWith(SAVED_PRESET_PREFIX)
  deletePresetButton.classList.toggle('hidden', !isSavedSelected)
}

const renderSavedPresets = () => {
  savedPresetsOptGroup.innerHTML = ''
  savedPresetsOptGroup.hidden = savedPresets.length === 0

  savedPresets.forEach((preset) => {
    const option = document.createElement('option')
    option.value = `${SAVED_PRESET_PREFIX}${preset.id}`
    option.textContent = preset.name
    savedPresetsOptGroup.appendChild(option)
  })
}

const showSavePresetStatus = (message) => {
  if (!message) {
    savePresetStatus.textContent = ''
    savePresetStatus.classList.add('hidden')
    return
  }
  savePresetStatus.textContent = message
  savePresetStatus.classList.remove('hidden')
}

const openSavePresetForm = () => {
  showSavePresetStatus('')
  const currentValue = configurationSelect.value
  if (currentValue.startsWith(SAVED_PRESET_PREFIX)) {
    const existing = savedPresets.find(
      (p) => `${SAVED_PRESET_PREFIX}${p.id}` === currentValue
    )
    presetNameInput.value = existing?.name || ''
  } else {
    presetNameInput.value = ''
  }
  savePresetForm.classList.remove('hidden')
  presetNameInput.focus()
}

const closeSavePresetForm = () => {
  savePresetForm.classList.add('hidden')
  presetNameInput.value = ''
  showSavePresetStatus('')
}

const handleSavePreset = async () => {
  const name = presetNameInput.value.trim()
  if (!name) {
    showSavePresetStatus('Please enter a preset name.')
    presetNameInput.focus()
    return
  }

  const timezone = timeZoneInput.value.trim() || null
  const locale = localeInput.value.trim() || null
  const lat = parseCoord(latitudeInput.value)
  const lon = parseCoord(longitudeInput.value)

  if (!timezone && !locale && lat === null && lon === null) {
    showSavePresetStatus('Set a location or coordinate before saving.')
    return
  }

  const existingIndex = savedPresets.findIndex(
    (p) => p.name.toLowerCase() === name.toLowerCase()
  )

  let presetId
  if (existingIndex >= 0) {
    presetId = savedPresets[existingIndex].id
    savedPresets[existingIndex] = {
      id: presetId,
      name,
      timezone,
      locale,
      lat,
      lon,
    }
  } else {
    presetId = `${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`
    savedPresets.push({ id: presetId, name, timezone, locale, lat, lon })
  }

  await chrome.storage.local.set({ savedPresets })
  renderSavedPresets()
  configurationSelect.value = `${SAVED_PRESET_PREFIX}${presetId}`
  updateDeleteButtonVisibility()
  await saveToStorage()
  closeSavePresetForm()
}

const handleDeletePreset = async () => {
  const currentValue = configurationSelect.value
  if (!currentValue.startsWith(SAVED_PRESET_PREFIX)) return

  const presetId = currentValue.slice(SAVED_PRESET_PREFIX.length)
  savedPresets = savedPresets.filter((p) => p.id !== presetId)
  await chrome.storage.local.set({ savedPresets })

  renderSavedPresets()
  configurationSelect.value = 'custom'
  updateDeleteButtonVisibility()
  await saveToStorage()
}

const fetchIpData = async () => {
  try {
    const response = await fetch('https://ipwho.is/')
    if (response.ok) {
      const data = await response.json()
      if (data.success) {
        ipData = {
          countryCode: data.country_code,
          lat: data.latitude,
          lon: data.longitude,
          timezone: data.timezone?.id,
        }
        return
      }
    }
  } catch (error) {
    console.error('Error fetching IP information from ipwho.is:', error)
  }

  try {
    const fallbackResponse = await fetch('https://ipapi.co/json/')
    if (fallbackResponse.ok) {
      const data = await fallbackResponse.json()
      if (!data.error) {
        ipData = {
          countryCode: data.country_code,
          lat: data.latitude,
          lon: data.longitude,
          timezone: data.timezone,
        }
      }
    }
  } catch (error) {
    console.error('Error fetching IP information:', error)
  }
}

const handleConfigurationChange = () => {
  const configuration = configurationSelect.value

  if (configuration === 'browserDefault' || configuration === 'custom') {
    clearInputs()
  } else if (configuration === 'ipAddress') {
    if (ipData) {
      setInputs(
        ipData.timezone,
        countryLocales[ipData.countryCode],
        ipData.lat,
        ipData.lon
      )
    }
  } else if (configuration.startsWith(SAVED_PRESET_PREFIX)) {
    const presetId = configuration.slice(SAVED_PRESET_PREFIX.length)
    const preset = savedPresets.find((p) => p.id === presetId)
    if (preset) {
      setInputs(preset.timezone, preset.locale, preset.lat, preset.lon)
    } else {
      console.error('Saved preset not found.')
    }
  } else {
    const selectedLocation = locationsConfigurations[configuration]
    if (selectedLocation) {
      setInputs(
        selectedLocation.timezone,
        selectedLocation.locale,
        selectedLocation.lat,
        selectedLocation.lon
      )
    } else {
      console.error('Unrecognized configuration. Please select a valid option.')
    }
  }

  updateDeleteButtonVisibility()
  saveToStorage()
}

const parseCoord = (value) => {
  if (value === '' || value === null || value === undefined) return null
  const num = parseFloat(value)
  return Number.isFinite(num) ? num : null
}

const syncMapFromInputs = () => {
  mapPicker.setCoordinates(
    parseCoord(latitudeInput.value),
    parseCoord(longitudeInput.value),
    { pan: true }
  )
}

const clearInputs = () => setInputs('', '', '', '')

const setInputs = (timezone, locale, lat, lon) => {
  timeZoneInput.value = timezone ?? ''
  localeInput.value = locale ?? ''
  latitudeInput.value = lat ?? ''
  longitudeInput.value = lon ?? ''
  syncMapFromInputs()
}

const saveToStorage = async () => {
  detachDebugger()
  await chrome.storage.local.set({
    configuration: configurationSelect.value,
    timezone: timeZoneInput.value || null,
    locale: localeInput.value || null,
    lat: parseCoord(latitudeInput.value),
    lon: parseCoord(longitudeInput.value),
    // useDebuggerApi: debuggerApiModeCheckbox.checked,
  })
}

const loadFromStorage = async () => {
  try {
    const storage = await chrome.storage.local.get([
      'configuration',
      'timezone',
      'locale',
      'lat',
      'lon',
      'savedPresets',
      // 'useDebuggerApi',
    ])
    savedPresets = Array.isArray(storage.savedPresets)
      ? storage.savedPresets
      : []
    renderSavedPresets()

    const savedConfig = storage.configuration || 'browserDefault'
    const hasOption = Array.from(configurationSelect.options).some(
      (opt) => opt.value === savedConfig
    )
    configurationSelect.value = hasOption ? savedConfig : 'custom'
    updateDeleteButtonVisibility()
    setInputs(storage.timezone, storage.locale, storage.lat, storage.lon)
    // debuggerApiModeCheckbox.checked = storage.useDebuggerApi || false
  } catch (error) {
    console.error('Error loading from storage:', error)
  }
}

// Debounce function to limit frequent save calls
const debounce = (func, delay) => {
  let timeoutId
  return (...args) => {
    clearTimeout(timeoutId)
    timeoutId = setTimeout(() => func(...args), delay)
  }
}

const debouncedSaveToStorage = debounce(saveToStorage, 300)

const mapPicker = createMapPicker({
  containerEl: mapContainer,
  searchInputEl: mapSearchInput,
  searchButtonEl: mapSearchButton,
  searchResultsEl: mapSearchResults,
  searchStatusEl: mapSearchStatus,
  onSelect: (lat, lon) => {
    latitudeInput.value = lat
    longitudeInput.value = lon
    configurationSelect.value = 'custom'
    updateDeleteButtonVisibility()
    saveToStorage()
  },
})

const handleInputChange = () => {
  configurationSelect.value = 'custom'
  updateDeleteButtonVisibility()
  syncMapFromInputs()
  debouncedSaveToStorage()
}

const toggleMap = () => {
  const isHidden = mapSection.classList.toggle('hidden')
  toggleMapLabel.textContent = isHidden ? 'Pick on Map' : 'Hide Map'
  if (!isHidden) {
    mapPicker.init()
    syncMapFromInputs()
    mapPicker.refreshSize()
  }
}

reloadButton.addEventListener('click', () => chrome.tabs.reload())
infoButton.addEventListener('click', () =>
  chrome.tabs.create({ url: chrome.runtime.getURL('html/info.html') })
)
openSavePresetButton.addEventListener('click', openSavePresetForm)
cancelSavePresetButton.addEventListener('click', closeSavePresetForm)
confirmSavePresetButton.addEventListener('click', handleSavePreset)
deletePresetButton.addEventListener('click', handleDeletePreset)
presetNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    handleSavePreset()
  } else if (e.key === 'Escape') {
    closeSavePresetForm()
  }
})
toggleMapButton.addEventListener('click', toggleMap)
configurationSelect.addEventListener('change', handleConfigurationChange)
timeZoneInput.addEventListener('input', handleInputChange)
localeInput.addEventListener('input', handleInputChange)
latitudeInput.addEventListener('input', handleInputChange)
longitudeInput.addEventListener('input', handleInputChange)
// debuggerApiModeCheckbox.addEventListener('change', saveToStorage)

const checkHostPermission = async () => {
  if (chrome?.debugger || !chrome?.permissions) return
  try {
    const granted = await chrome.permissions.contains({
      origins: ['<all_urls>'],
    })
    hostPermissionBanner.classList.toggle('hidden', granted)
  } catch {
    hostPermissionBanner.classList.add('hidden')
  }
}

grantHostPermissionButton.addEventListener('click', async () => {
  if (!chrome?.permissions) return
  try {
    const granted = await chrome.permissions.request({
      origins: ['<all_urls>'],
    })
    hostPermissionBanner.classList.toggle('hidden', granted)
  } catch (error) {
    console.error('Error requesting host permission:', error)
  }
})

await checkHostPermission()
await loadFromStorage()
await fetchIpData()
