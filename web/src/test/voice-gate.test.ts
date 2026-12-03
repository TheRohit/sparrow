import { describe, expect, test, vi } from 'vitest'

import { voiceGateV5, writeUntilClean } from '@/lib/voice-gate'

import cases from './voice-gate.cases.json'

/* Each expected result was produced by running the original voice_gate_v5.py on the same draft and
   prompt. The cases are the author's own self-tests plus real drafts and edge cases from this app. */
describe('voice gate', () => {
  test.each(cases.map((c, i) => [i, c] as const))('case %i matches the Python original', (_, c) => {
    expect(voiceGateV5(c.draft, c.prompt)).toEqual(c.expected)
  })

  test('passes a clean human tweet and stops an AI-sounding one', () => {
    expect(voiceGateV5('dark mode is live. your eyes can thank me later', 'shipped dark mode today').score).toBe(1)
    const ai = voiceGateV5('The fix isn’t more seats — it’s a shared harness. #AI', 'use a shared agent harness')
    expect(ai.score).toBe(0)
    expect(ai.violations).toEqual(expect.arrayContaining(['slop:em_dash', 'slop:hashtag']))
  })

  test('flags numbers the spark never mentioned', () => {
    const { score, violations } = voiceGateV5(
      'shipped new onboarding flow\nsignups are up 45% in a week, 3x what we hoped',
      'shipped the new onboarding flow, signups up 30% in a week',
    )
    expect(score).toBe(0)
    expect(violations).toEqual(['invented_num:45%', 'invented_num:3x'])
  })
})

describe('writing until a draft passes', () => {
  const spark = 'shipped the new onboarding flow, signups up 30% in a week'
  const clean = 'shipped the new onboarding flow and signups are up 30% in a week'
  const madeUp = 'shipped the new onboarding flow and signups are up 45% in a week'
  const soft =
    'shipped the new onboarding flow this week and signups are up 30% in a week, which honestly surprised everyone ' +
    'on the team because we spent months arguing about whether a shorter flow would even matter, and the answer ' +
    'turned out to be a very loud yes from people who used to quit halfway through the old version, so now we are ' +
    'cutting every other screen that nobody can explain to a new person'

  test('keeps the first clean draft and stops writing', async () => {
    const write = vi.fn().mockResolvedValueOnce(madeUp).mockResolvedValueOnce(clean)
    expect(await writeUntilClean(write, spark)).toMatchObject({ text: clean, score: 1, tries: 2 })
    expect(write).toHaveBeenCalledTimes(2)
  })

  test('after three misses it keeps the best draft instead of failing', async () => {
    const write = vi.fn().mockResolvedValueOnce(madeUp).mockResolvedValueOnce(soft).mockResolvedValueOnce(madeUp)
    const result = await writeUntilClean(write, spark)
    expect(write).toHaveBeenCalledTimes(3)
    expect(result).toMatchObject({ text: soft, score: 0.5, tries: 2 })
  })

  test('skips empty replies and gives up with nothing only when every try is empty', async () => {
    expect(
      await writeUntilClean(vi.fn().mockResolvedValueOnce('  ').mockResolvedValueOnce(clean), spark),
    ).toMatchObject({ text: clean, tries: 2 })
    expect(await writeUntilClean(vi.fn().mockResolvedValue(''), spark)).toBeNull()
  })
})
