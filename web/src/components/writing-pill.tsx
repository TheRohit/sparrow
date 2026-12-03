import { useEffect, useState } from 'react'

import { Swap } from '@/components/swap'
import type { Pending } from '@/lib/types'

const LOOKING = ['👀', '📸']
const BOILING = ['✂️', '🧠']
const WRITING = ['✍️', '💭', '🌶️', '🔥']

export function pendingStatus(pending: Pending) {
  if (pending.stage === 'captioning') return 'Looking at your photo'
  if (pending.stage === 'condensing') return 'Boiling your note down'
  return `Writing draft ${Math.min(pending.done + 1, pending.total)} of ${pending.total}`
}

export function WritingPill({ pending }: { pending: Pending }) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 2200)
    return () => clearInterval(id)
  }, [])

  const set = pending.stage === 'captioning' ? LOOKING : pending.stage === 'condensing' ? BOILING : WRITING
  const emoji = set[(pending.done + tick) % set.length]

  return (
    <output className="kl-pill">
      <span key={emoji} className="kl-pill-emoji" aria-hidden="true">
        {emoji}
      </span>
      <span className="kl-pill-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <Swap>{pendingStatus(pending)}</Swap>
    </output>
  )
}
