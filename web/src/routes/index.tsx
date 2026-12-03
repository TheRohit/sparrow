import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { ANGLES, Examples, Footer, Hero, Nav } from '@/components/chrome'
import { Composer, type ComposerSubmit } from '@/components/composer'
import { Notice } from '@/components/dh/notice'
import { PendingView, RunView } from '@/components/drafts'
import { HistoryDrawer } from '@/components/history'
import { messageOf } from '@/lib/format'
import { encodeImage } from '@/lib/image'
import { leftNow } from '@/lib/quota'
import { homeHead } from '@/lib/seo'
import type { TweetAgentState } from '@/lib/types'
import { useConnected, useTweetAgent } from '@/lib/use-tweet-agent'

export const Route = createFileRoute('/')({ head: homeHead, component: Home })

function Home() {
  return (
    <div className="kl-app">
      <Studio />
    </div>
  )
}

type Stub = ReturnType<typeof useTweetAgent>['stub']
type Link = { state: TweetAgentState | undefined; stub: Stub; connected: boolean }

/* The page renders on the server in full; only the live connection waits for the browser. */
function AgentLink({ onChange }: { onChange: (link: Link) => void }) {
  const agent = useTweetAgent()
  const connected = useConnected(agent)
  const { state, stub } = agent
  useEffect(() => onChange({ state, stub, connected }), [state, stub, connected, onChange])
  return null
}

function Studio() {
  const [link, setLink] = useState<Link | null>(null)
  const runs = link?.state?.runs ?? []
  const pending = link?.state?.pending ?? null
  const allowance = link?.state?.allowance
  const spent = allowance !== undefined && leftNow(allowance, Date.now()) === 0
  const synced = !!link?.state
  const connected = link?.connected ?? true

  const [spark, setSpark] = useState('')
  const [angle, setAngle] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [preview, setPreview] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)

  const selected = selectedId === 'new' ? null : (runs.find((r) => r.id === selectedId) ?? runs[0] ?? null)

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  function stub() {
    if (!link) throw new Error('Still connecting. Try again in a moment.')
    return link.stub
  }

  async function generate(input: ComposerSubmit) {
    setError(null)
    try {
      setPreview(input.image ? URL.createObjectURL(input.image) : undefined)
      const image = input.image ? await encodeImage(input.image) : undefined
      const run = await stub().generate({
        spark: input.spark,
        count: input.count,
        temperature: input.temperature,
        length: input.length,
        image,
      })
      setSelectedId(run.id)
      return true
    } catch (e) {
      setError(messageOf(e))
      return false
    } finally {
      setPreview(undefined)
    }
  }

  async function rewrite(runId: string, draftId: string) {
    setError(null)
    try {
      await stub().regenerate(runId, draftId)
    } catch (e) {
      setError(messageOf(e))
    }
  }

  async function shorten(runId: string, draftId: string) {
    setError(null)
    try {
      await stub().shorten(runId, draftId)
    } catch (e) {
      setError(messageOf(e))
    }
  }

  function startNew() {
    setSelectedId('new')
    setSpark('')
    setError(null)
    requestAnimationFrame(() => textarea.current?.focus())
  }

  return (
    <>
      <ClientOnly>
        <AgentLink onChange={setLink} />
      </ClientOnly>
      <Nav onHistory={() => setHistoryOpen(true)} historyCount={runs.length} />
      <main className="kl-main">
        <div className="kl-top">
          <Hero
            angle={angle}
            onAngle={setAngle}
            onSpark={(next) => {
              setSpark(next)
              textarea.current?.focus()
            }}
          />

          <Composer
            busy={!!pending}
            spark={spark}
            onSparkChange={setSpark}
            onSubmit={generate}
            onReject={setError}
            textareaRef={textarea}
            allowance={allowance}
            placeholder={ANGLES[angle].placeholder}
          />
        </div>

        {(error || !connected) && (
          <div className="kl-notices">
            {!connected && (
              <Notice kind="warn" title="Reconnecting.">
                Your history will be back in a moment.
              </Notice>
            )}
            {error && (
              <Notice kind="bad" title="That didn’t work.">
                {error}
              </Notice>
            )}
          </div>
        )}

        <div className="kl-stage">
          {!synced ? null : pending ? (
            <PendingView pending={pending} preview={preview} />
          ) : selected ? (
            <RunView
              key={selected.id}
              run={selected}
              onRewrite={(draftId) => rewrite(selected.id, draftId)}
              onShorten={(draftId) => shorten(selected.id, draftId)}
              spent={spent}
              onDelete={async () => {
                await stub().deleteRun(selected.id)
                setSelectedId(null)
              }}
            />
          ) : (
            <Examples
              onPick={(example) => {
                setSpark(example)
                textarea.current?.focus()
              }}
            />
          )}
        </div>
      </main>
      <Footer />

      <HistoryDrawer
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        runs={runs}
        selectedId={selected?.id ?? null}
        onSelect={setSelectedId}
        onNew={startNew}
        onClear={async () => {
          await stub().clearHistory()
          setSelectedId(null)
        }}
      />
    </>
  )
}
