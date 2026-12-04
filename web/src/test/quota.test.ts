import { describe, expect, test } from 'vitest'

import {
  addTokens,
  allowanceOf,
  costOf,
  DAILY_LIMIT,
  giveBack,
  leftNow,
  networkOf,
  spend,
  untilReset,
} from '@/lib/quota'

const noon = Date.UTC(2026, 11, 3, 12)
const tomorrow = Date.UTC(2026, 11, 4, 0, 30)

describe('daily quota', () => {
  test('counts each use and stops at the limit', () => {
    let usage: ReturnType<typeof spend>['usage'] | undefined
    for (let i = 0; i < DAILY_LIMIT; i++) {
      const result = spend(usage, noon)
      expect(result.ok).toBe(true)
      expect(result.allowance.left).toBe(DAILY_LIMIT - 1 - i)
      usage = result.usage
    }
    const blocked = spend(usage, noon)
    expect(blocked).toMatchObject({ ok: false, usage: { used: DAILY_LIMIT }, allowance: { left: 0 } })
  })

  test('starts fresh at UTC midnight', () => {
    const full = { day: '2026-12-03', used: DAILY_LIMIT }
    expect(allowanceOf(full, noon)).toEqual({ left: 0, limit: DAILY_LIMIT, resetsAt: Date.UTC(2026, 11, 4) })
    expect(spend(full, tomorrow)).toMatchObject({ ok: true, usage: { day: '2026-12-04', used: 1 } })
  })

  test('gives a failed use back, but never into a new day', () => {
    const usage = { day: '2026-12-03', used: 4 }
    expect(giveBack(usage, '2026-12-03', noon)).toEqual({ day: '2026-12-03', used: 3 })
    expect(giveBack(usage, '2026-12-02', noon)).toBe(usage)
    expect(giveBack(usage, '2026-12-03', tomorrow)).toBe(usage)
    expect(giveBack({ day: '2026-12-03', used: 0 }, '2026-12-03', noon)).toEqual({ day: '2026-12-03', used: 0 })
  })

  test('says when more arrive', () => {
    const allowance = allowanceOf({ day: '2026-12-03', used: DAILY_LIMIT }, noon)
    expect(untilReset(allowance, noon)).toBe('in 12 hours')
    expect(untilReset(allowance, Date.UTC(2026, 11, 3, 23, 20))).toBe('within the hour')
    expect(leftNow(allowance, tomorrow)).toBe(DAILY_LIMIT)
  })
})

describe('counting visitors', () => {
  test('IPv4 addresses count one by one', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7')
  })

  test('IPv6 addresses count by their /64 block, however they are written', () => {
    expect(networkOf('2001:db8:abcd:12:1:2:3:4')).toBe('2001:db8:abcd:12::/64')
    expect(networkOf('2001:0DB8:abcd:0012:ffff::1')).toBe('2001:db8:abcd:12::/64')
    expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0::/64')
    expect(networkOf('::1')).toBe('0:0:0:0::/64')
  })
})

describe('writing budget', () => {
  test('prices writer tokens at Tinker rates', () => {
    expect(costOf(undefined)).toBe(0)
    expect(costOf({ prefill: 1_000_000, sample: 1_000_000 })).toBeCloseTo(0.65)
    expect(costOf({ prefill: 185, sample: 30 })).toBeCloseTo(0.00004275)
  })

  test('adds up across calls', () => {
    const tokens = addTokens(addTokens(undefined, 185, 30), 190, 40)
    expect(tokens).toEqual({ prefill: 375, sample: 70 })
  })
})
