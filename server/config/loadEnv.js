/**
 * Load root .env before any other server config reads process.env.
 * Import this module first (side-effect) from env/supabase entry points.
 */

import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

dotenv.config({ path: path.resolve(__dirname, '../../.env') })
