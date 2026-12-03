import fs from 'node:fs'
import path from 'node:path'

const srcDir = path.resolve('node_modules/leaflet/dist')
const destDir = path.resolve('vendor/leaflet')

fs.mkdirSync(destDir, { recursive: true })
fs.copyFileSync(path.join(srcDir, 'leaflet.js'), path.join(destDir, 'leaflet.js'))
fs.copyFileSync(path.join(srcDir, 'leaflet.css'), path.join(destDir, 'leaflet.css'))

console.log('Copied Leaflet assets to vendor/leaflet/')
