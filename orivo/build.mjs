import { build } from 'esbuild'
import { existsSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { loadEnvFile } from 'node:process'

if (existsSync('.env')) loadEnvFile('.env')

const url = process.env.ORIVO_SUPABASE_URL?.trim() || ''
const key = process.env.ORIVO_SUPABASE_PUBLISHABLE_KEY?.trim() || ''
const location = process.env.ORIVO_STORAGE_LOCATION?.trim() || ''
if (url || key || location) {
  if (!url || !key || !location) {
    throw new Error('Set all three Orivo settings in .env or leave all three blank for practice.')
  }
  const target = new URL(url)
  if (target.protocol !== 'https:' || target.origin !== url.replace(/\/$/, '')) {
    throw new Error('Set ORIVO_SUPABASE_URL to the HTTPS project origin.')
  }
  if (!key.startsWith('sb_publishable_')) {
    throw new Error('Only a Supabase publishable key may be bundled in the browser.')
  }
} else {
  console.log('Building the local practice workspace with live sign-in disabled.')
}

rmSync('dist', { recursive: true, force: true })
mkdirSync('dist')
await build({
  entryPoints: ['src/index.tsx'],
  bundle: true,
  define: {
    ORIVO_SUPABASE_URL: JSON.stringify(url),
    ORIVO_SUPABASE_PUBLISHABLE_KEY: JSON.stringify(key),
    ORIVO_STORAGE_LOCATION: JSON.stringify(location),
  },
  minify: true,
  format: 'esm',
  target: 'es2022',
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  legalComments: 'none',
})
for (const f of ['index.html', 'mark.svg']) copyFileSync('src/' + f, 'dist/' + f)
