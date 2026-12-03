import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer'
import { HistoryIcon, ImageIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { timeAgo } from '@/lib/format'
import type { Run } from '@/lib/types'
import { useMediaQuery } from '@/lib/use-media-query'
import { cn } from '@/lib/utils'

export function Ledger({
  runs,
  activeId,
  onSelect,
  onDelete,
  onClear,
}: {
  runs: Run[]
  activeId: string | null
  onSelect: (id: string) => void
  onDelete: (id: string) => Promise<unknown>
  onClear: () => Promise<unknown>
}) {
  const [open, setOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const wide = useMediaQuery('(min-width: 640px)')

  useEffect(() => {
    if (!open || runs.length === 0) setClearing(false)
  }, [open, runs.length])

  return (
    <Drawer open={open} onOpenChange={(next) => setOpen(next)} side={wide ? 'right' : 'bottom'}>
      <DrawerTrigger render={<Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2" />}>
        <HistoryIcon aria-hidden="true" />
        <span className="max-sm:sr-only">History</span>
        {runs.length > 0 && (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            <span className="sr-only">, </span>
            {runs.length}
            <span className="sr-only"> runs</span>
          </span>
        )}
      </DrawerTrigger>
      <DrawerBackdrop className="bg-[oklch(0.15_0.01_60/0.45)]" />
      <DrawerContent
        initialFocus="content"
        className="flex flex-col bg-card text-card-foreground shadow-2xl outline-none data-[side=bottom]:max-h-[86dvh] data-[side=bottom]:w-full data-[side=bottom]:rounded-t-2xl data-[side=bottom]:border-t data-[side=right]:h-dvh data-[side=right]:w-[min(27rem,calc(100vw-3rem))] data-[side=right]:border-s"
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-foreground/20 sm:hidden" />
        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-4 pb-4 sm:pt-6">
          <div>
            <DrawerTitle className="font-serif text-[1.75rem] leading-none tracking-[-0.01em]">History</DrawerTitle>
            <DrawerDescription className="mt-1.5 text-sm text-muted-foreground">
              {runs.length === 0
                ? 'Your last 40 runs are kept here.'
                : `${runs.length} of 40 runs kept. The oldest drop off first.`}
            </DrawerDescription>
          </div>
          <DrawerClose
            aria-label="Close history"
            render={<Button variant="ghost" size="icon" className="-me-1.5 -mt-1 shrink-0" />}
          >
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>

        {runs.length === 0 ? (
          <div className="flex flex-1 flex-col justify-center gap-2 border-t border-rule px-5 py-16">
            <p className="font-serif text-2xl leading-tight">Nothing written yet.</p>
            <p className="max-w-[34ch] text-sm text-muted-foreground">
              Every run lands here with its spark and drafts, so you can come back for the one you
              didn’t post.
            </p>
          </div>
        ) : (
          <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-b border-rule [scrollbar-width:thin]">
            {runs.map((run) => (
              <LedgerRow
                key={run.id}
                run={run}
                active={run.id === activeId}
                onSelect={() => {
                  onSelect(run.id)
                  setOpen(false)
                }}
                onDelete={() => onDelete(run.id)}
              />
            ))}
          </ul>
        )}

        {runs.length > 0 && (
          <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {clearing ? (
              <>
                <p role="alert" className="text-sm">
                  Delete all {runs.length} {runs.length === 1 ? 'run' : 'runs'}? No undo.
                </p>
                <div className="flex gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => setClearing(false)}>
                    Keep
                  </Button>
                  <Button variant="destructive" size="sm" autoFocus onClick={() => void onClear()}>
                    Delete all
                  </Button>
                </div>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="-ms-2.5 text-muted-foreground"
                onClick={() => setClearing(true)}
              >
                Clear history
              </Button>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function LedgerRow({
  run,
  active,
  onSelect,
  onDelete,
}: {
  run: Run
  active: boolean
  onSelect: () => void
  onDelete: () => Promise<unknown>
}) {
  const [armed, setArmed] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const title = run.spark || run.caption || 'Image'
  const count = run.drafts.length

  useEffect(() => () => clearTimeout(timer.current), [])

  function press() {
    clearTimeout(timer.current)
    if (!armed) {
      setArmed(true)
      timer.current = setTimeout(() => setArmed(false), 4000)
      return
    }
    setDeleting(true)
    onDelete().catch(() => {
      setDeleting(false)
      setArmed(false)
    })
  }

  return (
    <li className={cn('relative border-t border-rule transition-opacity', deleting && 'opacity-40')}>
      {active && <span aria-hidden="true" className="absolute inset-y-0 start-0 w-[3px] bg-ember" />}
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className="flex w-full items-start gap-3 py-4 ps-5 pe-24 text-start outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {run.imageKey ? (
          <img
            src={`/img/${run.imageKey}`}
            alt=""
            loading="lazy"
            className="mt-0.5 size-11 shrink-0 rounded-sm border object-cover"
          />
        ) : null}
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="line-clamp-2 font-serif text-lg leading-[1.25] wrap-break-word">{title}</span>
          <span className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-muted-foreground">
            {!run.spark && run.imageKey && <ImageIcon aria-label="From an image" className="size-3" />}
            <span>
              {count} {count === 1 ? 'draft' : 'drafts'}
            </span>
            <span aria-hidden="true">/</span>
            <span>{timeAgo(run.createdAt)}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={press}
        onBlur={() => setArmed(false)}
        disabled={deleting}
        aria-label={armed ? `Confirm deleting “${title}”` : `Delete “${title}”`}
        className={cn(
          'absolute end-3 top-3.5 inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
          armed
            ? 'bg-destructive/10 text-destructive hover:bg-destructive/20'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}
      >
        {armed ? 'Delete?' : <Trash2Icon aria-hidden="true" className="size-4" />}
      </button>
    </li>
  )
}
