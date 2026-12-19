import { build } from 'esbuild'
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  rmSync,
  writeFileSync,
  readFileSync,
  readdirSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { loadEnvFile } from 'node:process'

if (existsSync('.env')) loadEnvFile('.env')

const pages = process.argv.includes('--pages')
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
  if (pages)
    throw Error(
      'Pages requires the public Supabase configuration. Refusing to replace the live home page.',
    )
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

if (pages) {
  if (!existsSync('../practice/index.html')) throw Error('Missing the CV practice entry point.')
  const output = '../assets/orivo'
  mkdirSync(output, { recursive: true })
  let shell = readFileSync('dist/index.html', 'utf8')
  for (const f of readdirSync('dist')) {
    if (f === 'index.html') continue
    copyFileSync('dist/' + f, output + '/' + f)
    const version = createHash('sha256')
      .update(readFileSync('dist/' + f))
      .digest('hex')
      .slice(0, 12)
    shell = shell.replace('./' + f, './assets/orivo/' + f + '?v=' + version)
  }
  writeFileSync('../index.html', shell)
} else if (existsSync('../practice/index.html')) {
  mkdirSync('dist/practice', { recursive: true })
  for (const file of ['practice/index.html', 'app.js', 'styles.css', 'config.js']) {
    if (existsSync('../' + file)) copyFileSync('../' + file, 'dist/' + file)
  }
}
