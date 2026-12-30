/**
 * VAAHAY Seed Runner
 *
 * Entry point — imports and calls seed() from seed.js.
 *
 * Usage: node seed/run-seed.js
 */

import { assertDemoScriptAllowed } from './demo-guard.js'
import { seed } from './seed.js'

assertDemoScriptAllowed('seed:demo')

seed()
 .then(() => {
 console.log('\n[RUN-SEED] ✅ Seed completed successfully\n')
 process.exit(0)
 })
 .catch((err) => {
 console.error('\n[RUN-SEED] ❌ Seed failed:', err)
 process.exit(1)
 })
