import { describe, expect, test } from 'vitest'

import { wrap } from '@/lib/share-card'

describe('before-and-after picture', () => {
  const ctx = { measureText: (text: string) => ({ width: text.length * 10 }) as TextMetrics }

  test('wraps words to the width and keeps the text’s own line breaks', () => {
    expect(wrap(ctx, 'one two three four', 100)).toEqual(['one two', 'three four'])
    expect(wrap(ctx, 'first\n\nsecond', 200)).toEqual(['first', '', 'second'])
    expect(wrap(ctx, 'unbreakablewordthatislong', 50)).toEqual(['unbreakablewordthatislong'])
  })
})
