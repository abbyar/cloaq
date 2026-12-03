import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const requestedTarget = (process.argv[2] || 'all').toLowerCase()
const validTargets = ['chrome', 'firefox', 'all']

if (!validTargets.includes(requestedTarget)) {
  console.error(
    `Unknown build target "${requestedTarget}". Use one of: ${validTargets.join(', ')}`
  )
  process.exit(1)
}

const targets = requestedTarget === 'all' ? ['chrome', 'firefox'] : [requestedTarget]

execSync('node scripts/copy-vendor.mjs', { stdio: 'inherit' })
execSync('npm run build:css', { stdio: 'inherit' })

const sharedEntries = ['html', 'css', 'img', 'js', 'vendor', '_locales']

const buildTarget = (target) => {
  const outDir = path.resolve('build', target)
  fs.rmSync(outDir, { recursive: true, force: true })
  fs.mkdirSync(outDir, { recursive: true })

  for (const entry of sharedEntries) {
    fs.cpSync(path.resolve(entry), path.join(outDir, entry), {
      recursive: true,
    })
  }

  const manifestSrc =
    target === 'firefox'
      ? path.resolve('manifest.firefox.json')
      : path.resolve('manifest.json')
  fs.copyFileSync(manifestSrc, path.join(outDir, 'manifest.json'))

  console.log(`Built ${target} extension in build/${target}/`)
}

for (const target of targets) {
  buildTarget(target)
}
