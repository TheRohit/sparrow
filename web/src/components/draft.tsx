import { CheckIcon, CopyIcon, RefreshCwIcon } from 'lucide-react'

import { XLogo } from '@/components/marks'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { pad, TWEET_LIMIT, tweetLength } from '@/lib/format'
import type { Draft } from '@/lib/types'
import { cn } from '@/lib/utils'

export function DraftRow({
  draft,
  index,
  duplicateOf,
  copied,
  rewriting,
  onCopy,
  onRewrite,
}: {
  draft: Draft
  index: number
  duplicateOf: number
  copied: boolean
  rewriting: boolean
  onCopy: () => void
  onRewrite: () => void
}) {
  const duplicate = duplicateOf >= 0
  const label = `Draft ${index + 1}`

  return (
    <li
      aria-label={label}
      aria-busy={rewriting}
      className="group/draft grid animate-rise grid-cols-[2.25rem_minmax(0,1fr)] border-t border-rule py-6 sm:grid-cols-[3.5rem_minmax(0,1fr)]"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <span
        aria-hidden="true"
        className="pt-1 font-mono text-sm text-muted-foreground tabular-nums transition-colors group-focus-within/draft:text-ember-ink group-hover/draft:text-ember-ink"
      >
        {pad(index + 1)}
      </span>

      <div className="flex min-w-0 flex-col gap-4">
        {rewriting ? (
          <div className="flex flex-col gap-3 py-1.5">
            <output className="sr-only">Rewriting {label.toLowerCase()}</output>
            <span className="ink-line w-full" />
            <span className="ink-line w-11/12 [animation-delay:120ms]" />
            {draft.text.length > 110 && <span className="ink-line w-3/5 [animation-delay:240ms]" />}
          </div>
        ) : (
          <p
            className={cn(
              'text-[1.0625rem] leading-[1.55] wrap-break-word whitespace-pre-wrap',
              duplicate && 'text-muted-foreground',
            )}
          >
            {draft.text}
          </p>
        )}

        {duplicate && !rewriting && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span className="eyebrow rounded-sm border border-rule px-1.5 py-px">Same as {pad(duplicateOf + 1)}</span>
            The model repeated itself.
            <button
              type="button"
              onClick={onRewrite}
              className="rounded-sm font-medium text-ember-ink underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              Rewrite this one
            </button>
          </p>
        )}

        <div className="-ms-2 flex items-center gap-0.5">
          <Button variant="ghost" size="sm" onClick={onCopy} disabled={rewriting} className="h-8 px-2">
            {copied ? (
              <CheckIcon aria-hidden="true" className="text-ember-ink" />
            ) : (
              <CopyIcon aria-hidden="true" />
            )}
            <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={onRewrite}
                disabled={rewriting}
                aria-label={`Rewrite ${label.toLowerCase()}`}
                className="h-8 px-2"
              >
                <RefreshCwIcon aria-hidden="true" className={cn(rewriting && 'animate-spin')} />
                <span>Rewrite</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Swap this draft for a fresh take</TooltipContent>
          </Tooltip>
          <CharCount text={draft.text} className="ms-auto me-3" />
          <Button variant="outline" size="sm" asChild className="h-8 px-3">
            <a
              href={`https://x.com/intent/post?text=${encodeURIComponent(draft.text)}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`Post ${label.toLowerCase()} on X (opens in a new tab)`}
            >
              Post
              <XLogo className="size-3" />
            </a>
          </Button>
        </div>
      </div>
    </li>
  )
}

function CharCount({ text, className }: { text: string; className?: string }) {
  const length = tweetLength(text)
  const over = length > TWEET_LIMIT
  const ratio = Math.min(1, length / TWEET_LIMIT)
  const r = 6.5
  const c = 2 * Math.PI * r

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-mono text-xs tabular-nums',
        over ? 'text-destructive' : 'text-muted-foreground',
        className,
      )}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 -rotate-90">
        <circle cx="8" cy="8" r={r} fill="none" strokeWidth="1.5" className="stroke-foreground/15" />
        <circle
          cx="8"
          cy="8"
          r={r}
          fill="none"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray={`${c * ratio} ${c}`}
          className={over ? 'stroke-destructive' : 'stroke-foreground/70'}
        />
      </svg>
      <span>
        {over ? `${length - TWEET_LIMIT} over` : length}
        <span className="sr-only">{over ? ' the 280 character limit' : ' of 280 characters'}</span>
      </span>
    </span>
  )
}
