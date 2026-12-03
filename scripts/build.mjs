import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const buildDir = path.resolve('build')

execSync('node scripts/copy-vendor.mjs', { stdio: 'inherit' })
execSync('npm run build:css', { stdio: 'inherit' })

fs.rmSync(buildDir, { recursive: true, force: true })
fs.mkdirSync(buildDir, { recursive: true })

const entriesToCopy = [
  'html',
  'css',
  'img',
  'js',
  'vendor',
  '_locales',
  'manifest.json',
]

for (const entry of entriesToCopy) {
  fs.cpSync(path.resolve(entry), path.join(buildDir, entry), {
    recursive: true,
  })
}

console.log('Extension built in build/')
