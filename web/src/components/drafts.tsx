import { Button } from '@ui-sdk/react/button'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'
import { ChevronDownIcon, CopyIcon, ImageDownIcon, RefreshCwIcon, ShrinkIcon, Trash2Icon } from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react'

import { Badge } from '@/components/dh/badge'
import '@/components/dh/button.css'
import { Spinner } from '@/components/dh/spinner'
import { Swap, SwapFit } from '@/components/swap'
import { IconButton } from '@/components/tip'
import { WritingPill } from '@/components/writing-pill'
import {
  duplicatesOf,
  foldPoint,
  LENGTH_INFO,
  spiceLevel,
  spiceWord,
  TWEET_LIMIT,
  timeAgo,
  tweetLength,
} from '@/lib/format'
import { shareCard } from '@/lib/share-card'
import type { Draft, Pending, Run } from '@/lib/types'

export function RunView({
  run,
  onRewrite,
  onShorten,
  spent = false,
  onDelete,
}: {
  run: Run
  onRewrite: (draftId: string) => Promise<void>
  onShorten: (draftId: string) => Promise<void>
  /** Out of writes for today, so Rewrite and Shorter wait for tomorrow. */
  spent?: boolean
  onDelete: () => Promise<void>
}) {
  const dupes = duplicatesOf(run.drafts.map((d) => d.text))
  const n = run.drafts.length
  const title = run.spark || 'Your photo'
  const before = run.spark || run.caption || ''
  const fold = foldPoint(title, 110, 50)

  return (
    <section className="kl-results kl-run" aria-labelledby="run-title">
      <header className="kl-head">
        <Fold at={fold} className="kl-head-main">
          <h2 id="run-title">
            <FoldText text={title} at={fold} />
          </h2>
          <div className="kl-meta-row">
            <p className="kl-meta">
              {n} {n === 1 ? 'draft' : 'drafts'} · {spiceWord(spiceLevel(run.temperature))} spice ·{' '}
              {timeAgo(run.createdAt)}
            </p>
            {fold >= 0 && <FoldToggle about="of your spark" />}
          </div>
        </Fold>
        <IconButton
          label="Delete this spark"
          className="kl-ghost kl-ghost--plain kl-ghost--icon kl-ghost--quiet-danger"
          data-agent-confirm="Deletes this spark and its drafts"
          onClick={onDelete}
        >
          <Trash2Icon aria-hidden="true" />
        </IconButton>
      </header>

      {run.imageKey && <SourcePhoto src={`/img/${run.imageKey}`} caption={run.caption} />}
      {run.condensed && (
        <p className="kl-condensed">
          <b>Boiled down to: </b>
          {run.condensed}
        </p>
      )}

      <div className="kl-stack">
        {run.drafts.map((draft, i) => (
          <DraftCard
            key={draft.id}
            draft={draft}
            index={i}
            duplicateOf={dupes[i]}
            onRewrite={() => onRewrite(draft.id)}
            onShorten={() => onShorten(draft.id)}
            spent={spent}
            onImage={before ? () => shareCard({ before, after: draft.text }) : undefined}
          />
        ))}
      </div>
    </section>
  )
}

export function PendingView({ pending, preview }: { pending: Pending; preview?: string }) {
  return (
    <section className="kl-results kl-pending" aria-labelledby="run-title" aria-busy="true">
      <h2 id="run-title" className="sr-only">
        Writing your drafts
      </h2>
      <WritingPill pending={pending} />
      {pending.spark && <p className="kl-pending-spark kl-clamp">{pending.spark}</p>}
      {(preview || pending.caption) && <SourcePhoto src={preview} caption={pending.caption} />}
    </section>
  )
}

/* Long text shows its opening and keeps the rest behind a ui-sdk Collapsible. The rest is an
   inline span, so an opened draft or spark reads as one unbroken piece of text. */
function Fold({ at, className, children }: { at: number; className: string; children: ReactNode }) {
  return at < 0 ? (
    <div className={className}>{children}</div>
  ) : (
    <Collapsible className={className}>{children}</Collapsible>
  )
}

function FoldText({ text, at }: { text: string; at: number }) {
  if (at < 0) return text
  const head = text.slice(0, at)
  return (
    <>
      {head}
      <span className="kl-fold-dots" aria-hidden="true">
        {/[\p{L}\p{N}]$/u.test(head) ? '…' : '\u00a0…'}
      </span>
      <CollapsiblePanel className="kl-fold-rest" render={<span />}>
        {text.slice(at)}
      </CollapsiblePanel>
    </>
  )
}

function FoldToggle({ about }: { about: string }) {
  return (
    <CollapsibleTrigger className="kl-more">
      {(state) => (
        <>
          <ChevronDownIcon aria-hidden="true" />
          <SwapFit options={['Show more', 'Show less']}>{state.open ? 'Show less' : 'Show more'}</SwapFit>{' '}
          <span className="sr-only">{about}</span>
        </>
      )}
    </CollapsibleTrigger>
  )
}

function SourcePhoto({ src, caption }: { src?: string; caption?: string }) {
  return (
    <div className="kl-source">
      {src ? <img src={src} alt="What you uploaded" /> : <span className="kl-source-blank" />}
      <p style={{ margin: 0 }}>
        {caption ? (
          <>
            <b>Seen in your photo: </b>
            {caption}
          </>
        ) : (
          'Reading your photo…'
        )}
      </p>
    </div>
  )
}

function DraftCard({
  draft,
  index,
  duplicateOf,
  onRewrite,
  onShorten,
  spent,
  onImage,
}: {
  draft: Draft
  index: number
  duplicateOf: number
  onRewrite: () => Promise<void>
  onShorten: () => Promise<void>
  spent: boolean
  /** Makes a before-and-after picture of this draft. */
  onImage?: () => Promise<unknown>
}) {
  const [copy, setCopy] = useState<CopyState>('idle')
  const [busy, setBusy] = useState<'rewrite' | 'shorten' | null>(null)
  const reset = useRef<ReturnType<typeof setTimeout>>(undefined)
  const length = tweetLength(draft.text)
  const over = length > TWEET_LIMIT
  const fold = foldPoint(draft.text, TWEET_LIMIT, 120)

  useEffect(() => () => clearTimeout(reset.current), [])

  async function copyDraft() {
    clearTimeout(reset.current)
    setCopy('busy')
    try {
      // The short wait lets the ring turn once, so a copy reads as a deliberate act, not a flicker.
      await Promise.all([navigator.clipboard.writeText(draft.text), wait(240)])
      setCopy('done')
      reset.current = setTimeout(() => setCopy('idle'), 1800)
    } catch {
      setCopy('idle')
    }
  }

  async function run(action: 'rewrite' | 'shorten') {
    setBusy(action)
    try {
      await (action === 'rewrite' ? onRewrite() : onShorten())
    } finally {
      setBusy(null)
    }
  }

  return (
    <article
      className="kl-draft"
      aria-label={`Draft ${index + 1}`}
      aria-busy={busy !== null || undefined}
      style={{ '--i': index } as CSSProperties}
    >
      <div className="kl-draft-head">
        <Swap>{busy === 'rewrite' ? 'Rewriting…' : busy === 'shorten' ? 'Shortening…' : `Draft ${index + 1}`}</Swap>
        <span className="kl-draft-meta">
          {onImage && (
            <IconButton
              label="Save a before-and-after picture"
              className="kl-ghost kl-ghost--plain kl-ghost--icon kl-draft-image"
              onClick={async () => {
                try {
                  await onImage()
                } catch {}
              }}
            >
              <ImageDownIcon aria-hidden="true" />
            </IconButton>
          )}
          <Badge>
            <span className={over ? 'kl-over' : undefined}>
              {over ? `${length - TWEET_LIMIT} over · ` : ''}
              {length}/{TWEET_LIMIT}
            </span>
          </Badge>
        </span>
      </div>
      <Fold at={fold} className="kl-draft-body">
        <p className="kl-draft-text">
          <FoldText text={draft.text} at={fold} />
        </p>
        {fold >= 0 && <FoldToggle about={`of draft ${index + 1}`} />}
      </Fold>

      {duplicateOf >= 0 && !busy && (
        <p className="kl-dupe">
          Repeats draft {duplicateOf + 1}.{spent ? '' : ' Hit Rewrite for a new take.'}
        </p>
      )}

      <div className="kl-draft-actions">
        <span className="kl-draft-tools">
          <Button
            className="kl-ghost kl-ghost--plain"
            onClick={() => run('rewrite')}
            disabled={busy === 'shorten' || (spent && !busy)}
            pendingAnnouncement="Rewriting"
          >
            <RefreshCwIcon data-show="idle" aria-hidden="true" />
            <span data-show="pending" aria-hidden="true">
              <Spinner />
            </span>
            Rewrite <span className="sr-only">draft {index + 1}</span>
          </Button>
          {length > LENGTH_INFO.short.fits && (
            <Button
              className="kl-ghost kl-ghost--plain"
              onClick={() => run('shorten')}
              disabled={busy === 'rewrite' || (spent && !busy)}
              pendingAnnouncement="Shortening"
            >
              <ShrinkIcon data-show="idle" aria-hidden="true" />
              <span data-show="pending" aria-hidden="true">
                <Spinner />
              </span>
              Shorter <span className="sr-only">draft {index + 1}</span>
            </Button>
          )}
        </span>
        <span className="kl-copy">
          <Button className="dh-button" onClick={copyDraft}>
            <CopyCheck state={copy} />
            <Swap>{copy === 'done' ? 'Copied' : 'Copy'}</Swap> <span className="sr-only">draft {index + 1}</span>
          </Button>
        </span>
      </div>
      <span className="sr-only" aria-live="polite">
        {copy === 'done' ? 'Copied to clipboard' : ''}
      </span>
    </article>
  )
}

type CopyState = 'idle' | 'busy' | 'done'

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function CopyCheck({ state }: { state: CopyState }) {
  return (
    <span className="kl-check" data-state={state} aria-hidden="true">
      <CopyIcon className="kl-check-idle" />
      <span className="kl-check-ring" />
      <span className="kl-check-fill" />
      <svg className="kl-check-mark" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4.6 8.4 7 10.7l4.5-5" />
      </svg>
    </span>
  )
}
