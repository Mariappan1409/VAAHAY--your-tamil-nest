/**
 * Simulated card/UPI success is a development aid.
 * Production never treats a browser confirm click as a captured payment.
 */
export function demoPaymentsAllowed() {
  if (process.env.NODE_ENV === 'production') return false
  return process.env.PAYMENTS_MODE !== 'off'
}
