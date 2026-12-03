import { attachDebugger } from './debugger.js'
import { applyPageSpoof } from './spoofPage.js'

const SUPPORTS_DEBUGGER = Boolean(chrome?.debugger)
const STORAGE_KEYS = ['timezone', 'locale', 'lat', 'lon']

let cachedConfig = null

const loadConfig = async () => {
  const storage = await chrome.storage.local.get(STORAGE_KEYS)
  cachedConfig = {
    timezone: storage.timezone ?? null,
    locale: storage.locale ?? null,
    lat: storage.lat ?? null,
    lon: storage.lon ?? null,
  }
  return cachedConfig
}

const hasActiveConfig = (config) =>
  Boolean(
    config &&
      (config.timezone ||
        config.locale ||
        (config.lat != null && config.lon != null))
  )

const isInjectableUrl = (url) => {
  if (!url) return false
  return url.startsWith('http://') || url.startsWith('https://')
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.tabs.create({
      active: true,
      url: chrome.runtime.getURL('html/info.html'),
    })
  }
})

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return
  const next = cachedConfig ? { ...cachedConfig } : {
    timezone: null,
    locale: null,
    lat: null,
    lon: null,
  }
  for (const key of STORAGE_KEYS) {
    if (key in changes) {
      next[key] = changes[key].newValue ?? null
    }
  }
  cachedConfig = next
})

if (SUPPORTS_DEBUGGER) {
  chrome.webNavigation.onBeforeNavigate.addListener((details) => {
    chrome.storage.local.get(STORAGE_KEYS, (storage) => {
      chrome.debugger.getTargets((tabs) => {
        const currentTab = tabs.find((obj) => obj.tabId === details.tabId)
        if (!currentTab?.attached) {
          attachDebugger(
            details.tabId,
            storage.timezone,
            storage.locale,
            storage.lat,
            storage.lon
          )
        }
      })
    })
  })
} else if (chrome?.scripting) {
  loadConfig().catch(() => {})

  chrome.webNavigation.onCommitted.addListener(async (details) => {
    if (!isInjectableUrl(details.url)) return

    try {
      const config = cachedConfig ?? (await loadConfig())
      if (!hasActiveConfig(config)) return

      await chrome.scripting.executeScript({
        target: { tabId: details.tabId, frameIds: [details.frameId] },
        world: 'MAIN',
        injectImmediately: true,
        func: applyPageSpoof,
        args: [config],
      })
    } catch {
      // Restricted pages or transient navigation errors can be safely ignored
    }
  })
}
