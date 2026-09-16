/**
 * Apply 004_order_item_status.sql using Supabase REST if possible,
 * otherwise prints SQL for the Supabase SQL editor.
 */
import '../config/loadEnv.js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { createClient } from '@supabase/supabase-js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const sqlPath = path.resolve(__dirname, '../migrations/004_order_item_status.sql')
const sql = fs.readFileSync(sqlPath, 'utf8')

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function main() {
  // Probe: does status column already exist?
  const probe = await supabase.from('order_items').select('status').limit(1)
  if (!probe.error) {
    console.log('[004] order_items.status already present — OK')
    return
  }

  console.log('[004] status column missing:', probe.error.message)
  console.log('[004] Attempting to add via PostgREST is not possible for DDL.')
  console.log('[004] Please run this SQL in Supabase SQL Editor:\n')
  console.log(sql)

  // Soft fallback: cannot DDL via JS client
  process.exitCode = 2
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
