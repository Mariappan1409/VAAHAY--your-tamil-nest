/**
 * Prints exact demo setup steps when schema is missing.
 * Run: node server/seed/print-setup.js
 */

import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const url = process.env.SUPABASE_URL || ''
const ref = url.replace('https://', '').split('.')[0] || 'YOUR_PROJECT'

console.log(`
════════════════════════════════════════════════════════════
 VAAHAY DEMO SETUP — REQUIRED ONCE
════════════════════════════════════════════════════════════

Your Supabase project has NO marketplace tables yet.
The app code is wired; the database schema must be applied.

1) Open SQL Editor:
   https://supabase.com/dashboard/project/${ref}/sql/new

2) Paste and RUN this file entirely:
   server/migrations/001_initial_schema.sql

3) Paste and RUN this file entirely:
   server/migrations/002_rpc_functions.sql

4) Storage → create PUBLIC buckets (if missing):
   products, vendors, categories, banners

5) Seed demo accounts + catalog:
   npm run seed

6) Start app:
   npm run dev:server
   npm run dev

Demo logins (after seed):
  Super Admin  admin@vaahay.com   / Admin@123
  Seller       seller@vaahay.com  / Seller@123
  Customer     aanya@vaahay.com   / Customer@123

════════════════════════════════════════════════════════════
`)
