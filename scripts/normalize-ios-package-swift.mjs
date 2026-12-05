import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const file = resolve('ios/App/CapApp-SPM/Package.swift')
if (!existsSync(file)) process.exit(0)
const src = readFileSync(file, 'utf8')
const out = src.replaceAll('\\', '/')
if (out !== src) {
  writeFileSync(file, out)
  console.log('[Talk Foot] Package.swift : chemins Unix (Xcode Cloud).')
}
