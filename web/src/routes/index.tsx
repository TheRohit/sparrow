import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import { ArrowUpRightIcon, MoonIcon, PlusIcon, SunIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Ledger } from '@/components/ledger'
import { SparkMark } from '@/components/marks'
import { EmptySheet, ErrorNote, PendingSheet, RunSheet, SheetSkeleton } from '@/components/sheet'
import { SparkForm, type SparkSettings } from '@/components/spark-form'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MODEL_URL, messageOf } from '@/lib/format'
import { encodeImage } from '@/lib/image'
import { useTheme } from '@/lib/theme'
import type { Pending } from '@/lib/types'
import { useConnected, useTweetAgent } from '@/lib/use-tweet-agent'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <ClientOnly fallback={<ShellSkeleton />}>
      <Workbench />
    </ClientOnly>
  )
}

const NEW = 'new'

function Workbench() {
  const agent = useTweetAgent()
  const connected = useConnected(agent)
  const loading = agent.state === undefined
  const runs = agent.state?.runs ?? []

  const [spark, setSpark] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [view, setView] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState<Pending | null>(null)
  const [preview, setPreview] = useState<string>()
  const [error, setError] = useState<{ message: string; settings: SparkSettings } | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const sheet = useRef<HTMLElement>(null)

  const pending = agent.state?.pending ?? submitting
  const selected = view === NEW ? null : (runs.find((r) => r.id === view) ?? runs[0] ?? null)

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      if (document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      textarea.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function focusSpark() {
    const el = textarea.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
  }

  async function generate(settings: SparkSettings) {
    const image = files[0] ?? null
    setError(null)
    setPreview(image ? URL.createObjectURL(image) : undefined)
    setSubmitting({
      runId: 'local',
      stage: image ? 'captioning' : 'drafting',
      done: 0,
      total: settings.count,
      spark: spark.trim(),
    })
    if (window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => sheet.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
    try {
      const run = await agent.stub.generate({
        spark,
        count: settings.count,
        temperature: settings.temperature,
        image: image ? await encodeImage(image) : undefined,
      })
      setView(run.id)
    } catch (cause) {
      setError({ message: messageOf(cause), settings })
    } finally {
      setSubmitting(null)
      setPreview(undefined)
    }
  }

  function startNew() {
    setView(NEW)
    setSpark('')
    setFiles([])
    setError(null)
    focusSpark()
  }

  function pick(text: string) {
    setSpark(text)
    focusSpark()
  }

  const showNew = !pending && (selected !== null || spark.length > 0 || files.length > 0)

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <a
        href="#sheet"
        className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:start-3 focus-visible:top-3 focus-visible:z-50 focus-visible:rounded-md focus-visible:bg-primary focus-visible:px-3 focus-visible:py-2 focus-visible:text-sm focus-visible:text-primary-foreground"
      >
        Skip to drafts
      </a>

      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur-md sm:px-6">
        <h1 className="flex items-center gap-2 font-serif text-[1.4375rem] leading-none tracking-[-0.02em]">
          <SparkMark live={!!pending} />
          <span>
            tweet<em>smith</em>
          </span>
        </h1>

        <a
          href={MODEL_URL}
          target="_blank"
          rel="noreferrer"
          className="ms-3 hidden items-center gap-1 rounded-sm font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
        >
          inkling-2-mini / writer v5
          <ArrowUpRightIcon aria-hidden="true" className="size-3" />
          <span className="sr-only">(model card, opens in a new tab)</span>
        </a>

        <div className="ms-auto flex items-center gap-0.5">
          {!connected && (
            <output className="me-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span aria-hidden="true" className="size-1.5 animate-glow rounded-full bg-destructive" />
              Reconnecting
            </output>
          )}
          {showNew && (
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2" onClick={startNew}>
              <PlusIcon aria-hidden="true" />
              New<span className="max-sm:hidden">&nbsp;spark</span>
            </Button>
          )}
          <Ledger
            runs={runs}
            activeId={pending ? null : (selected?.id ?? null)}
            onSelect={(id) => {
              setView(id)
              setError(null)
              sheet.current?.scrollTo({ top: 0 })
            }}
            onDelete={async (id) => {
              await agent.stub.deleteRun(id)
              if (id === view) setView(null)
            }}
            onClear={async () => {
              await agent.stub.clearHistory()
              setView(null)
            }}
          />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 lg:grid lg:min-h-0 lg:grid-cols-[minmax(22rem,27rem)_minmax(0,1fr)]">
        <section
          aria-label="Spark"
          className="bench-grid border-b lg:overflow-y-auto lg:border-e lg:border-b-0 lg:[scrollbar-width:thin]"
        >
          <div className="mx-auto flex min-h-full max-w-[46rem] flex-col px-4 py-6 sm:px-8 lg:px-7 lg:py-8">
            <SparkForm
              busy={!!pending || loading}
              spark={spark}
              onSparkChange={setSpark}
              files={files}
              onFilesChange={setFiles}
              onSubmit={(settings) => void generate(settings)}
              textareaRef={textarea}
            />
            <p className="mt-auto hidden pt-10 text-xs leading-relaxed text-muted-foreground lg:block">
              Written by Inkling-2-Mini, a 3.4B model with a LoRA trained on real tweets. It has
              opinions and skips capitals. Read before you post.
            </p>
          </div>
        </section>

        <section
          id="sheet"
          ref={sheet}
          aria-label="Drafts"
          className="scroll-mt-14 lg:overflow-y-auto lg:[scrollbar-width:thin]"
        >
          <div className="mx-auto max-w-[46rem] px-4 pt-8 pb-16 sm:px-8 lg:px-14 lg:pt-12 lg:pb-24">
            {error && !pending && (
              <ErrorNote
                message={error.message}
                onRetry={spark.trim() || files.length ? () => void generate(error.settings) : undefined}
                onDismiss={() => setError(null)}
              />
            )}
            {loading ? (
              <SheetSkeleton />
            ) : pending ? (
              <PendingSheet key={pending.runId} pending={pending} preview={preview} />
            ) : selected ? (
              <RunSheet
                key={selected.id}
                run={selected}
                onRegenerate={(draftId) => agent.stub.regenerate(selected.id, draftId)}
                onReuse={
                  spark.trim() === (selected.spark || selected.caption || '')
                    ? undefined
                    : () => pick(selected.spark || selected.caption || '')
                }
              />
            ) : (
              <EmptySheet onPick={pick} />
            )}
          </div>
        </section>
      </main>
    </div>
  )
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Switch to ${next} theme`} onClick={() => setTheme(next)}>
          {theme === 'dark' ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{next === 'dark' ? 'Lights off' : 'Lights on'}</TooltipContent>
    </Tooltip>
  )
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex h-14 items-center gap-2 border-b px-4 font-serif text-[1.4375rem] leading-none tracking-[-0.02em] sm:px-6">
        <SparkMark />
        <span>
          tweet<em>smith</em>
        </span>
      </div>
      <div className="flex-1 lg:grid lg:grid-cols-[minmax(22rem,27rem)_minmax(0,1fr)]">
        <div className="bench-grid border-b px-4 py-8 sm:px-8 lg:border-e lg:border-b-0 lg:px-7">
          <Skeleton className="h-44 w-full rounded-lg" />
        </div>
        <div className="px-4 py-8 sm:px-8 lg:px-14 lg:py-12">
          <SheetSkeleton />
        </div>
      </div>
    </div>
  )
}
