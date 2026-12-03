import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from '@ui-sdk/react/file-input'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { ArrowRightIcon, ImagePlusIcon, XIcon } from 'lucide-react'
import { type RefObject, useEffect, useId, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Slider } from '@/components/ui/slider'
import { heatWord, SPARK_LIMIT } from '@/lib/format'
import { cn } from '@/lib/utils'

export type SparkSettings = { count: number; temperature: number }

const SETTINGS_KEY = 'kindling:settings'
const COUNTS = [1, 3, 5]
const DEFAULTS: SparkSettings = { count: 3, temperature: 0.7 }

function loadSettings(): SparkSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')
    if (COUNTS.includes(saved?.count) && saved.temperature >= 0.3 && saved.temperature <= 1.2) {
      return { count: saved.count, temperature: saved.temperature }
    }
  } catch {}
  return DEFAULTS
}

export function SparkForm({
  busy,
  spark,
  onSparkChange,
  files,
  onFilesChange,
  onSubmit,
  textareaRef,
}: {
  busy: boolean
  spark: string
  onSparkChange: (value: string) => void
  files: File[]
  onFilesChange: (files: File[]) => void
  onSubmit: (settings: SparkSettings) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
}) {
  const [settings, setSettings] = useState(loadSettings)
  const [nudge, setNudge] = useState(false)
  const id = useId()

  const { count, temperature } = settings
  const image = files[0] ?? null
  const empty = spark.trim().length === 0 && !image
  const remaining = SPARK_LIMIT - spark.length

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {}
  }, [settings])

  useEffect(() => {
    if (!empty) setNudge(false)
  }, [empty])

  function submit() {
    if (busy) return
    if (empty) {
      setNudge(true)
      textareaRef.current?.focus()
      return
    }
    onSubmit(settings)
  }

  return (
    <FileInput
      accept="image/png,image/jpeg,image/webp,image/gif"
      maxSize={15_000_000}
      value={files}
      onValueChange={(next) => onFilesChange(next)}
      onReject={(rejected) =>
        toast.error('That file won’t work', {
          description: rejected[0]?.reasons.includes('file-size')
            ? 'Images need to be under 15 MB.'
            : 'Use a PNG, JPEG, WebP or GIF.',
        })
      }
    >
      <form
        className="flex flex-col gap-7"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="flex flex-col gap-2.5">
          <div className="flex h-5 items-center justify-between">
            <label htmlFor={`${id}-spark`} className="eyebrow text-muted-foreground">
              Spark
            </label>
            {!empty && !busy && (
              <button
                type="button"
                onClick={() => {
                  onSparkChange('')
                  onFilesChange([])
                  textareaRef.current?.focus()
                }}
                className="-me-1 rounded-sm px-1 text-xs text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                Clear
              </button>
            )}
          </div>

          <div
            className={cn(
              'rounded-lg border border-input/70 bg-card shadow-[0_1px_0_var(--rule),0_12px_24px_-18px_oklch(0.2_0.02_60/0.35)] transition-[border-color,box-shadow] focus-within:border-foreground/70 focus-within:ring-3 focus-within:ring-ring/35',
              nudge && 'border-destructive',
            )}
          >
            <textarea
              id={`${id}-spark`}
              ref={textareaRef}
              value={spark}
              onChange={(event) => onSparkChange(event.target.value)}
              maxLength={SPARK_LIMIT}
              rows={4}
              placeholder={image ? 'optional: what’s your angle on this image?' : 'the rough version. half a thought is fine.'}
              aria-describedby={`${id}-hint`}
              aria-invalid={nudge || undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault()
                  submit()
                }
              }}
              className="block field-sizing-content max-h-[45dvh] min-h-32 w-full resize-none bg-transparent px-4 pt-4 pb-2 font-serif text-[1.375rem] leading-[1.32] tracking-[-0.005em] outline-none placeholder:text-muted-foreground/75 placeholder:italic"
            />

            <FileInputList aria-label="Attached image" className="px-3 empty:hidden">
              <FileInputItem className="mb-1 flex items-center gap-3 rounded-md bg-muted/70 p-1.5 pe-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {({ file }) => (
                  <>
                    <Thumbnail file={file} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{file.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatFileSize(file.size)} · read first, then written about
                      </span>
                    </span>
                    <FileInputItemRemove className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                      <XIcon aria-hidden="true" className="size-4" />
                    </FileInputItemRemove>
                  </>
                )}
              </FileInputItem>
            </FileInputList>

            <div className="flex items-center gap-2 py-1.5 ps-1.5 pe-3">
              <FileInputTrigger className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8rem] font-medium text-foreground/80 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <ImagePlusIcon aria-hidden="true" className="size-4" />
                {image ? 'Swap image' : 'Add image'}
              </FileInputTrigger>
              <span className="hidden text-xs text-muted-foreground sm:inline">or paste, or drop one anywhere</span>
              <span
                aria-hidden={remaining > 80}
                className={cn(
                  'ms-auto font-mono text-xs tabular-nums transition-opacity',
                  remaining > 80 ? 'opacity-0' : remaining <= 0 ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {remaining} left
              </span>
            </div>
          </div>

          <p
            id={`${id}-hint`}
            role={nudge ? 'alert' : undefined}
            className={cn('text-xs', nudge ? 'text-destructive' : 'sr-only')}
          >
            {nudge ? 'Write a spark or add an image first.' : 'Up to 600 characters. Add an image instead of, or along with, the text.'}
          </p>
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <span id={`${id}-count`} className="eyebrow text-muted-foreground">
              Drafts
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-count`}
              value={String(count)}
              onValueChange={(value) => value && setSettings((s) => ({ ...s, count: Number(value) }))}
              className="relative inline-flex rounded-md border border-input/70 bg-card p-0.5"
            >
              <SegmentedControlIndicator className="absolute top-0.5 bottom-0.5 left-(--segmented-control-indicator-left) w-(--segmented-control-indicator-width) rounded-[5px] bg-primary transition-[left,width] duration-200 ease-out" />
              {COUNTS.map((n) => (
                <SegmentedControlItem
                  key={n}
                  value={String(n)}
                  className="relative z-10 inline-flex h-8 w-12 items-center justify-center rounded-[5px] font-mono text-sm text-muted-foreground tabular-nums outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-card data-checked:text-primary-foreground"
                >
                  {n}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor={`${id}-heat`} className="eyebrow text-muted-foreground">
                Heat
              </label>
              <span className="font-mono text-xs tabular-nums">
                {temperature.toFixed(2)}
                <span className="text-muted-foreground"> · {heatWord(temperature)}</span>
              </span>
            </div>
            <Slider
              id={`${id}-heat`}
              aria-label="Heat (sampling temperature)"
              aria-valuetext={`${temperature.toFixed(2)}, ${heatWord(temperature)}`}
              value={[temperature]}
              onValueChange={([value]) =>
                setSettings((s) => ({ ...s, temperature: value ?? DEFAULTS.temperature }))
              }
              min={0.3}
              max={1.2}
              step={0.05}
              className="py-1"
            />
            <div aria-hidden="true" className="flex justify-between text-xs text-muted-foreground">
              <span>stays close to your words</span>
              <span>takes liberties</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" disabled={busy} aria-busy={busy} className="h-11 w-full justify-between px-4 text-[0.9375rem]">
            <span>{busy ? 'Writing…' : `Write ${count} ${count === 1 ? 'draft' : 'drafts'}`}</span>
            {busy ? null : (
              <span className="flex items-center gap-2">
                <Kbd className="hidden bg-primary-foreground/15 font-mono text-primary-foreground lg:inline-flex">
                  {isMac() ? '⌘' : 'Ctrl'} ↵
                </Kbd>
                <ArrowRightIcon aria-hidden="true" />
              </span>
            )}
          </Button>
        </div>
      </form>

      <FileInputDropzone
        target="document"
        pasteTarget={() => textareaRef.current}
        className="fixed inset-0 z-50 hidden place-items-center bg-background/90 p-4 backdrop-blur-sm data-dragging:grid"
      >
        <div className="grid size-full place-items-center rounded-xl border-2 border-dashed border-ember">
          <p className="max-w-xs text-center font-serif text-3xl leading-tight">
            Drop it. The model reads the image first.
          </p>
        </div>
      </FileInputDropzone>
    </FileInput>
  )
}

function isMac() {
  return typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
}

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])
  return url ? (
    <img src={url} alt="" className="size-12 shrink-0 rounded-sm border object-cover" />
  ) : (
    <span className="size-12 shrink-0 rounded-sm bg-muted" />
  )
}
