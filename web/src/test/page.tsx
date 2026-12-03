import { useRef, useState } from 'react'

import { ANGLES, Examples, Hero, Nav } from '@/components/chrome'
import { Composer, type ComposerSubmit } from '@/components/composer'
import { RunView } from '@/components/drafts'
import { HistoryDrawer } from '@/components/history'
import { type Allowance, leftNow } from '@/lib/quota'
import type { Run } from '@/lib/types'

const now = Date.now()

export const RUNS: Run[] = [
  {
    id: 'r1',
    createdAt: now - 60_000,
    spark: 'shipped dark mode today',
    prompt: '',
    temperature: 0.7,
    drafts: [
      { id: 'd1', text: 'dark mode is live. your eyes can thank me later' },
      { id: 'd2', text: 'finally shipped dark mode' },
    ],
  },
  {
    id: 'r2',
    createdAt: now - 120_000,
    spark: 'our bill dropped to $12',
    prompt: '',
    temperature: 0.9,
    drafts: [{ id: 'd3', text: 'cloud bill went from $400 to $12' }],
  },
]

export type PageSpies = {
  onSubmit?: (input: ComposerSubmit) => Promise<boolean>
  onRewrite?: (draftId: string) => Promise<void>
  onShorten?: (draftId: string) => Promise<void>
  onDelete?: () => Promise<void>
  onSelect?: (id: string) => void
  onClear?: () => Promise<void>
}

export function Page({
  spies = {},
  busy = false,
  allowance,
}: {
  spies?: PageSpies
  busy?: boolean
  allowance?: Allowance
}) {
  const [spark, setSpark] = useState('')
  const [angle, setAngle] = useState(0)
  const [open, setOpen] = useState(false)
  const [selectedId, setSelectedId] = useState('r1')
  const textarea = useRef<HTMLTextAreaElement>(null)
  const run = RUNS.find((r) => r.id === selectedId) ?? RUNS[0]

  return (
    <>
      <Nav onHistory={() => setOpen(true)} historyCount={RUNS.length} />
      <Hero angle={angle} onAngle={setAngle} onSpark={setSpark} />
      <Composer
        busy={busy}
        spark={spark}
        onSparkChange={setSpark}
        onSubmit={spies.onSubmit ?? (async () => true)}
        onReject={() => {}}
        textareaRef={textarea}
        placeholder={ANGLES[angle].placeholder}
        allowance={allowance}
      />
      <RunView
        run={run}
        onRewrite={spies.onRewrite ?? (async () => {})}
        onShorten={spies.onShorten ?? (async () => {})}
        spent={allowance !== undefined && leftNow(allowance, Date.now()) === 0}
        onDelete={spies.onDelete ?? (async () => {})}
      />
      <Examples onPick={setSpark} />
      <HistoryDrawer
        open={open}
        onOpenChange={setOpen}
        runs={RUNS}
        selectedId={selectedId}
        onSelect={(id) => {
          setSelectedId(id)
          spies.onSelect?.(id)
        }}
        onNew={() => setSpark('')}
        onClear={spies.onClear ?? (async () => {})}
      />
    </>
  )
}
