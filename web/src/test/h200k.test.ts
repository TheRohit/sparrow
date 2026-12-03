import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

import { H200k } from '@/lib/h200k'
import { readReply, WRITER_STOP, writerPrompt } from '@/lib/writer'

import cases from './h200k.cases.json'

const file = readFileSync(resolve(__dirname, '../lib/h200k.bin'))
const tokenizer = new H200k(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))

/* Expected ids come from tml_renderers' native tokenizer (scripts/build-h200k.py). */
describe('h200k tokenizer', () => {
  test('matches the native tokenizer on every case', () => {
    const misses = cases.encode.filter((c) => JSON.stringify(tokenizer.encode(c.text)) !== JSON.stringify(c.ids))
    expect(misses.map((c) => c.text)).toEqual([])
    expect(cases.encode.length).toBeGreaterThan(1000)
  })

  test('builds the exact prompt the official renderer builds', () => {
    for (const { spark, ids } of cases.prompts) expect(writerPrompt(tokenizer, spark)).toEqual(ids)
  })

  test('stops where the official renderer stops', () => {
    expect(cases.stop).toEqual([WRITER_STOP])
  })
})

describe('reading a reply', () => {
  test('keeps only the tweet text', () => {
    expect(
      readReply(
        '<|message_model|><|content_text|>shipped it\n\nfeels good<|end_message|><|content_model_end_sampling|>',
      ),
    ).toBe('shipped it\n\nfeels good')
  })

  test('copes with a reply cut off before its end marker', () => {
    expect(readReply('<|message_model|><|content_text|>a tweet that ran out of ')).toBe('a tweet that ran out of')
  })
})
