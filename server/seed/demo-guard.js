/**
 * Development-only gate for demo seed and demo cleanup.
 * Normal app startup never imports this file.
 */

export function assertDemoScriptAllowed(commandName) {
  if (process.env.NODE_ENV === 'production') {
    console.error(`[${commandName}] Refused: NODE_ENV is production.`)
    process.exit(1)
  }

  if (process.env.VAAHAY_ALLOW_DEMO !== '1') {
    console.error(`[${commandName}] Refused. This command changes demo data only.`)
    console.error('Set VAAHAY_ALLOW_DEMO=1 for a development database, then run it again.')
    process.exit(1)
  }
}
