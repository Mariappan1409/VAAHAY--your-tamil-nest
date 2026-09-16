/**
 * VAAHAY Apply Migration
 *
 * Applies the initial schema migration to the Supabase database.
 *
 * Run: node server/seed/apply-migration.js
 *
 * Prerequisites:
 * - SUPABASE_URL in .env
 * - SUPABASE_SECRET_KEY (service_role) in .env
 *
 * This sends the SQL migration to Supabase's SQL API endpoint.
 */

import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY

if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
 console.error('[MIGRATION] ERROR: SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env')
 process.exit(1)
}

const fs = await import('fs')
const migrationSQL = fs.readFileSync(path.resolve(__dirname, '../migrations/001_initial_schema.sql'), 'utf8')

async function applyMigration() {
 console.log('[MIGRATION] Applying initial schema...')
 console.log('[MIGRATION] SQL size:', migrationSQL.length, 'bytes')

 // Supabase Management API - run SQL directly
 const projectRef = SUPABASE_URL.replace('https://', '').split('.')[0]
 const apiUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`

 const resp = await fetch(apiUrl, {
 method: 'POST',
 headers: {
 'Content-Type': 'application/json',
 'Authorization': `Bearer ${SUPABASE_SECRET_KEY}`,
 'Prefer': 'return=representation',
 },
 body: JSON.stringify({
 query: migrationSQL,
 }),
 })

 if (!resp.ok) {
 const body = await resp.text()
 console.error('[MIGRATION] Failed:', resp.status, body)
 return applyViaDashboard()
 }

 console.log('[MIGRATION] Schema applied successfully!')
}

async function applyViaDashboard() {
 console.log('\n' + '═'.repeat(60))
 console.log(' MANUAL MIGRATION REQUIRED')
 console.log('═'.repeat(60))
 console.log('')
 console.log('The database tables do not exist yet. Apply the migration:')
 console.log('')
 console.log('1. Open: https://supabase.com/dashboard/project/gbwvapuamrqqkihjnnwp/editor')
 console.log('2. Click "SQL Editor" in the left sidebar')
 console.log('3. Copy ALL contents from: server/migrations/001_initial_schema.sql')
 console.log('4. Paste into the SQL editor')
 console.log('5. Click "RUN" to execute')
 console.log('6. Also run: server/migrations/002_rpc_functions.sql')
 console.log('7. Then run: npm run seed')
 console.log('')
 console.log('After migration, restart the dev server.')
 console.log('═'.repeat(60))
}

applyMigration().catch(err => {
 console.error('[MIGRATION] Fatal error:', err.message)
 process.exit(1)
})
