import { Progress, ProgressIndicator, ProgressTrack } from '@ui-sdk/react/progress'
import { ArrowUpLeftIcon, CheckIcon, CornerDownRightIcon, ImageIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { DraftRow } from '@/components/draft'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Skeleton } from '@/components/ui/skeleton'
import { duplicatesOf, heatWord, messageOf, pad, timeAgo } from '@/lib/format'
import type { Pending, Run } from '@/lib/types'
import { cn } from '@/lib/utils'

const STARTERS = [
  'spent 3 hours debugging, it was a missing await',
  'hot take: most startups dont need kubernetes, one vps goes far',
  'shipped the new onboarding flow, signups up 30% in a week',
  'every meeting that could be an email eventually becomes a doc nobody reads',
]

export function RunSheet({
  run,
  onRegenerate,
  onReuse,
}: {
  run: Run
  onRegenerate: (draftId: string) => Promise<unknown>
  onReuse?: () => void
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [rewriting, setRewriting] = useState<ReadonlySet<string>>(new Set())
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const duplicates = duplicatesOf(run.drafts.map((d) => d.text))
  const drafts = useRef(run.drafts)
  drafts.current = run.drafts

  async function copy(draftId: string, announce = false) {
    const index = drafts.current.findIndex((d) => d.id === draftId)
    const draft = drafts.current[index]
    if (!draft) return
    try {
      await navigator.clipboard.writeText(draft.text)
      setCopiedId(draftId)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopiedId(null), 1600)
      if (announce) toast.success(`Draft ${pad(index + 1)} copied`)
    } catch {
      toast.error('Couldn’t copy', { description: 'The browser blocked clipboard access.' })
    }
  }
  const copyRef = useRef(copy)
  copyRef.current = copy

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      const draft = drafts.current[Number(event.key) - 1]
      if (!draft || !/^[1-5]$/.test(event.key)) return
      event.preventDefault()
      void copyRef.current(draft.id, true)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      clearTimeout(timer.current)
    }
  }, [])

  async function rewrite(draftId: string) {
    setRewriting((set) => new Set(set).add(draftId))
    try {
      await onRegenerate(draftId)
    } catch (error) {
      toast.error('Rewrite failed', { description: messageOf(error) })
    } finally {
      setRewriting((set) => {
        const next = new Set(set)
        next.delete(draftId)
        return next
      })
    }
  }

  const count = run.drafts.length

  return (
    <section aria-labelledby="sheet-title">
      <Source
        spark={run.spark}
        caption={run.caption}
        imageSrc={run.imageKey ? `/img/${run.imageKey}` : undefined}
        meta={[
          <RelativeTime key="time" ts={run.createdAt} />,
          `heat ${run.temperature.toFixed(2)} · ${heatWord(run.temperature)}`,
          `${count} ${count === 1 ? 'draft' : 'drafts'}`,
        ]}
        action={
          onReuse && <Button variant="ghost" size="sm" onClick={onReuse} className="-me-2 h-8 text-muted-foreground">
            <ArrowUpLeftIcon aria-hidden="true" />
            Reuse spark
          </Button>
        }
      />

      <ol className="mt-8 border-b border-rule">
        {run.drafts.map((draft, i) => (
          <DraftRow
            key={draft.id}
            draft={draft}
            index={i}
            duplicateOf={duplicates[i] ?? -1}
            copied={copiedId === draft.id}
            rewriting={rewriting.has(draft.id)}
            onCopy={() => void copy(draft.id)}
            onRewrite={() => void rewrite(draft.id)}
          />
        ))}
      </ol>

      <p className="mt-4 hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex pointer-coarse:hidden">
        <Kbd className="font-mono">1</Kbd>
        {count > 1 && (
          <>
            to <Kbd className="font-mono">{count}</Kbd>
          </>
        )}
        copies a draft
        <span aria-hidden="true" className="mx-1.5 text-rule">
          /
        </span>
        <Kbd className="font-mono">/</Kbd> jumps to the spark
      </p>
    </section>
  )
}

export function PendingSheet({ pending, preview }: { pending: Pending; preview?: string }) {
  const seconds = useElapsed()
  const reading = pending.stage === 'captioning'
  const current = Math.min(pending.done + 1, pending.total)
  const status = reading
    ? 'Reading the image'
    : pending.total === 1
      ? 'Writing the draft'
      : `Writing draft ${current} of ${pending.total}`

  return (
    <section aria-labelledby="sheet-title" aria-busy="true">
      <Source
        spark={pending.spark}
        caption={pending.caption}
        imageSrc={preview}
        pendingImage={reading || !!preview}
        meta={['on the anvil']}
      />

      <div className="mt-8 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <output className="font-serif text-xl">
            {status}
            <span aria-hidden="true">…</span>
          </output>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            <span className="sr-only">Elapsed: </span>
            {seconds}s
          </span>
        </div>
        <Progress
          aria-label="Drafts written"
          value={reading ? null : pending.done}
          max={pending.total}
          getValueLabel={(value) => (value === null ? 'Reading the image' : `${value} of ${pending.total} drafts`)}
          className="group/progress"
        >
          <ProgressTrack className="relative h-[3px] overflow-hidden rounded-full bg-foreground/12">
            <ProgressIndicator className="h-full rounded-full bg-ember transition-[width] duration-500 ease-out data-indeterminate:w-2/5 data-indeterminate:animate-sweep" />
            {!reading && pending.done < pending.total && (
              <span className="absolute inset-y-0 start-0 w-1/4 animate-sweep bg-ember/45" />
            )}
          </ProgressTrack>
        </Progress>
        <p className="text-xs text-muted-foreground">
          {seconds > 25
            ? 'Slower than usual. Still on it.'
            : reading
              ? 'The base model looks first, then hands a spark to the writer.'
              : 'Usually done in 5 to 15 seconds.'}
        </p>
      </div>

      <ol aria-hidden="true" className="mt-6 border-b border-rule">
        {Array.from({ length: pending.total }, (_, i) => {
          const written = !reading && i < pending.done
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity and never reorder.
              key={i}
              className="grid grid-cols-[2.25rem_minmax(0,1fr)] border-t border-rule py-6 sm:grid-cols-[3.5rem_minmax(0,1fr)]"
            >
              <span className={cn('font-mono text-sm tabular-nums', written ? 'text-ember-ink' : 'text-muted-foreground')}>
                {pad(i + 1)}
              </span>
              {written ? (
                <span className="flex animate-rise items-center gap-2 text-sm text-muted-foreground">
                  <CheckIcon className="size-4 text-ember-ink" />
                  Written. Waiting on the rest.
                </span>
              ) : (
                <div className={cn('flex flex-col gap-3 py-1.5', reading && 'opacity-40')}>
                  <span className="ink-line w-full" style={{ animationDelay: `${i * 150}ms` }} />
                  <span className="ink-line w-4/5" style={{ animationDelay: `${i * 150 + 100}ms` }} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function EmptySheet({ onPick }: { onPick: (spark: string) => void }) {
  return (
    <section aria-labelledby="sheet-title" className="flex flex-col gap-10">
      <div className="flex flex-col gap-4">
        <p className="eyebrow text-muted-foreground">Nothing on the sheet yet</p>
        <h2
          id="sheet-title"
          className="max-w-[16ch] font-serif text-[2.5rem] leading-[1.02] tracking-[-0.02em] text-balance sm:text-6xl"
        >
          Half a thought in. <em className="text-ember-ink">A few tweets</em> out.
        </h2>
        <p className="max-w-[52ch] text-[0.9375rem] leading-relaxed text-muted-foreground">
          Kindling runs a small model trained on real tweets, so drafts come back lowercase, blunt
          and human. No threads, no hashtags, no “excited to announce”.
        </p>
      </div>

      <div>
        <h3 className="eyebrow pb-2 text-muted-foreground">Borrow a spark</h3>
        <ul className="border-b border-rule">
          {STARTERS.map((starter) => (
            <li key={starter} className="border-t border-rule">
              <button
                type="button"
                onClick={() => onPick(starter)}
                className="group/starter flex w-full items-baseline gap-3 py-3.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CornerDownRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 translate-y-0.5 text-muted-foreground transition-[color,translate] group-hover/starter:translate-x-0.5 group-hover/starter:text-ember-ink"
                />
                <span className="font-serif text-xl leading-snug text-foreground/85 group-hover/starter:text-foreground">
                  {starter}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-4 flex items-start gap-2.5 text-sm text-muted-foreground">
          <ImageIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            Got a screenshot or a photo instead? Drop it anywhere. The model reads it, turns it into
            a spark, then writes from that.
          </span>
        </p>
      </div>
    </section>
  )
}

export function ErrorNote({
  message,
  onRetry,
  onDismiss,
}: {
  message: string
  onRetry?: () => void
  onDismiss: () => void
}) {
  return (
    <div role="alert" className="mb-10 flex flex-col gap-3 border-s-2 border-destructive ps-4">
      <div>
        <p className="font-serif text-xl">That one didn’t come out.</p>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
      </div>
      <div className="flex gap-2">
        {onRetry && (
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  )
}

export function SheetSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="h-9 w-4/5" />
      <Skeleton className="mt-6 h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  )
}

function Source({
  spark,
  caption,
  imageSrc,
  pendingImage,
  meta,
  action,
}: {
  spark: string
  caption?: string
  imageSrc?: string
  pendingImage?: boolean
  meta: React.ReactNode[]
  action?: React.ReactNode
}) {
  const hasImage = !!imageSrc || !!pendingImage || (!!caption && !spark)
  const title = spark || caption

  return (
    <header className="flex flex-col gap-3">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <p className="eyebrow flex flex-wrap gap-x-2 text-muted-foreground">
          {meta.map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed-order labels.
            <span key={i} className="flex gap-x-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {item}
            </span>
          ))}
        </p>
        {action}
      </div>
      <div className="flex items-start gap-4 sm:gap-5">
        {hasImage &&
          (imageSrc ? (
            <a
              href={imageSrc}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <img
                src={imageSrc}
                alt="Attachment, opens full size"
                className="size-20 rounded-md border object-cover sm:size-24"
              />
            </a>
          ) : (
            <span className="grid size-20 shrink-0 place-items-center rounded-md border bg-muted sm:size-24">
              <ImageIcon aria-hidden="true" className="size-5 text-muted-foreground" />
            </span>
          ))}
        <div className="flex min-w-0 flex-col gap-2">
          <h2
            id="sheet-title"
            className={cn(
              'font-serif text-2xl leading-[1.2] tracking-[-0.01em] wrap-break-word text-pretty sm:text-[1.75rem]',
              !title && 'text-muted-foreground italic',
            )}
          >
            {title || 'An image, no note'}
          </h2>
          {hasImage && spark && caption && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              <span className="eyebrow me-2">Read with the image as</span>
              {caption}
            </p>
          )}
          {hasImage && !spark && caption && (
            <p className="eyebrow text-muted-foreground">Read from the image</p>
          )}
        </div>
      </div>
    </header>
  )
}

function RelativeTime({ ts }: { ts: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])
  return <time dateTime={new Date(ts).toISOString()}>{timeAgo(ts)}</time>
}

function useElapsed() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [])
  return seconds
}

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.closest('[role="dialog"]') !== null)
  )
}
