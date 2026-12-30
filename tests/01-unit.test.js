import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isValidUuid,
  sanitizeSearch,
  parsePagination,
  parseFiniteNumber,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../server/utils/sanitize.js'
import { rollupOrderStatus, ITEM_TRANSITIONS } from '../server/utils/ownership.js'
import { demoPaymentsAllowed } from '../server/utils/paymentsMode.js'

describe('Unit: sanitize & validation utilities', () => {
  it('validates UUIDs strictly', () => {
    assert.equal(isValidUuid('550e8400-e29b-41d4-a716-446655440000'), true)
    assert.equal(isValidUuid('not-a-uuid'), false)
    assert.equal(isValidUuid(''), false)
    assert.equal(isValidUuid(null), false)
  })

  it('neutralizes PostgREST filter injection characters in search strings', () => {
    assert.equal(sanitizeSearch('silk,status.eq.DRAFT'), 'silk status.eq.DRAFT')
    assert.equal(sanitizeSearch('(admin)*\\test'), 'admin test')
    assert.equal(sanitizeSearch('  normal query  '), 'normal query')
    assert.equal(sanitizeSearch('a'.repeat(200)).length, 100)
  })

  it('bounds pagination parameters safely', () => {
    assert.deepEqual(parsePagination({ page: '-5', limit: '9999' }, { defaultLimit: 20, maxLimit: 50 }), {
      page: 1,
      limit: 50,
      from: 0,
      to: 49,
    })
    assert.deepEqual(parsePagination({ page: '2', limit: '10' }), {
      page: 2,
      limit: 10,
      from: 10,
      to: 19,
    })
  })

  it('parses numbers and integers strictly', () => {
    assert.equal(parseFiniteNumber('49.99'), 49.99)
    assert.equal(Number.isNaN(parseFiniteNumber('abc')), true)
    assert.equal(parseFiniteNumber(''), null)

    assert.equal(parseNonNegativeInt('0'), 0)
    assert.equal(parseNonNegativeInt('15'), 15)
    assert.equal(Number.isNaN(parseNonNegativeInt('-1')), true)
    assert.equal(Number.isNaN(parseNonNegativeInt('3.5')), true)

    assert.equal(parsePositiveInt('1'), 1)
    assert.equal(Number.isNaN(parsePositiveInt('0')), true)
    assert.equal(Number.isNaN(parsePositiveInt('-3')), true)
  })
})

describe('Unit: multi-vendor order status rollup & transitions', () => {
  it('rolls up mixed item statuses to lowest active progress', () => {
    assert.equal(rollupOrderStatus(['DELIVERED', 'SHIPPED', 'CONFIRMED']), 'CONFIRMED')
    assert.equal(rollupOrderStatus(['DELIVERED', 'DELIVERED']), 'DELIVERED')
    assert.equal(rollupOrderStatus(['CANCELLED', 'CANCELLED']), 'CANCELLED')
    assert.equal(rollupOrderStatus(['CANCELLED', 'SHIPPED']), 'SHIPPED')
    assert.equal(rollupOrderStatus([]), 'PLACED')
  })

  it('keeps CANCELLED, RETURNED, and REFUNDED as terminal states with no outgoing transitions', () => {
    assert.equal(ITEM_TRANSITIONS.CANCELLED, undefined)
    assert.equal(ITEM_TRANSITIONS.RETURNED, undefined)
    assert.equal(ITEM_TRANSITIONS.REFUNDED, undefined)
    assert.equal(ITEM_TRANSITIONS.PLACED.includes('DELIVERED'), false)
    assert.equal(ITEM_TRANSITIONS.SHIPPED.includes('DELIVERED'), true)
  })
})

describe('Unit: production payment safety mode', () => {
  it('never allows simulated payments when NODE_ENV=production even if PAYMENTS_MODE=demo', () => {
    const prevEnv = process.env.NODE_ENV
    const prevMode = process.env.PAYMENTS_MODE
    try {
      process.env.NODE_ENV = 'production'
      process.env.PAYMENTS_MODE = 'demo'
      assert.equal(demoPaymentsAllowed(), false)

      process.env.NODE_ENV = 'development'
      process.env.PAYMENTS_MODE = 'off'
      assert.equal(demoPaymentsAllowed(), false)

      delete process.env.PAYMENTS_MODE
      assert.equal(demoPaymentsAllowed(), true)
    } finally {
      process.env.NODE_ENV = prevEnv
      if (prevMode === undefined) delete process.env.PAYMENTS_MODE
      else process.env.PAYMENTS_MODE = prevMode
    }
  })
})
