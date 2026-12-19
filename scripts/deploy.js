/**
 * Fusionne les 3 dist/ en un seul dossier deploy/ prêt à uploader sur o2switch.
 *
 * Structure finale :
 *   deploy/
 *   ├── index.html        (portfolio)
 *   ├── assets/           (portfolio)
 *   ├── .htaccess         (racine)
 *   ├── api/              (PHP : photos stockées sur le serveur, + config.php généré)
 *   ├── tools/            (app tools)
 *   └── party/            (app party)
 *
 * Usage : node scripts/deploy.js
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const deployDir = path.join(root, 'deploy')

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name)
    const destPath = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath)
    } else {
      fs.copyFileSync(srcPath, destPath)
    }
  }
}

// Variables d'un fichier .env (KEY=valeur), sans dépendance
function readEnv(file) {
  if (!fs.existsSync(file)) return {}
  const out = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

// Nettoyer le dossier deploy
if (fs.existsSync(deployDir)) fs.rmSync(deployDir, { recursive: true })
fs.mkdirSync(deployDir)

// 1. Portfolio → racine du deploy
copyDir(path.join(root, 'apps/portfolio/dist'), deployDir)
console.log('✓ Portfolio copié')

// 2. Tools → deploy/tools/
copyDir(path.join(root, 'apps/tools/dist'), path.join(deployDir, 'tools'))
console.log('✓ Tools copié')

// 3. Party → deploy/party/
copyDir(path.join(root, 'apps/party/dist'), path.join(deployDir, 'party'))
console.log('✓ Party copié')

// 4. API PHP (server/) → deploy/api/ + config.php (URL et clé publique Supabase, pour vérifier les connexions)
copyDir(path.join(root, 'server'), deployDir)
const env = { ...readEnv(path.join(root, 'apps/tools/.env.local')), ...process.env }
if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
  const php = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
  fs.writeFileSync(path.join(deployDir, 'api/config.php'),
    `<?php\n// Généré par scripts/deploy.js — ne pas modifier à la main\n` +
    `define('SUPABASE_URL', ${php(env.VITE_SUPABASE_URL)});\n` +
    `define('SUPABASE_ANON_KEY', ${php(env.VITE_SUPABASE_ANON_KEY)});\n`)
  console.log('✓ API copiée')
} else {
  console.warn('⚠ VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY absents : api/config.php non généré (photos sur le serveur indisponibles)')
}

console.log(`\nDossier deploy/ prêt → ${deployDir}`)
