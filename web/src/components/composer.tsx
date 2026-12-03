import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { FileInput, FileInputDropzone, FileInputTrigger } from '@ui-sdk/react/file-input'
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/react/slider'
import { Textarea } from '@ui-sdk/react/textarea'
import { ArrowUpIcon, ImagePlusIcon, XIcon } from 'lucide-react'
import { type CSSProperties, type FormEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Spinner } from '@/components/dh/spinner'
import '@/components/dh/prompt-box.css'
import { SpiceDial } from '@/components/spice-dial'
import { Swap, SwapFit } from '@/components/swap'
import { Tip } from '@/components/tip'
import {
  DEFAULT_LENGTH,
  DEFAULT_SPICE,
  isLength,
  LENGTH_INFO,
  LENGTHS,
  SPARK_LIMIT,
  SPICE_MAX,
  SPICE_MIN,
  spiceLevel,
  spiceTemperature,
  tweetLength,
} from '@/lib/format'
import { type Allowance, leftNow, untilReset } from '@/lib/quota'
import type { Length } from '@/lib/types'

export type ComposerSubmit = {
  spark: string
  image: File | null
  count: number
  temperature: number
  length: Length
}

const COUNTS = ['1', '3', '5'] as const
type Count = (typeof COUNTS)[number]

const SETTINGS_KEY = 'kindling:settings'

type Settings = { count: Count; spice: number; length: Length }

const DEFAULT_SETTINGS: Settings = { count: '3', spice: DEFAULT_SPICE, length: DEFAULT_LENGTH }

function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')
    const spice =
      typeof saved.spice === 'number'
        ? Math.min(SPICE_MAX, Math.max(SPICE_MIN, Math.round(saved.spice)))
        : typeof saved.temperature === 'number'
          ? spiceLevel(saved.temperature)
          : DEFAULT_SPICE
    return {
      count: COUNTS.includes(saved.count) ? saved.count : '3',
      spice,
      length: isLength(saved.length) ? saved.length : DEFAULT_LENGTH,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

/* Built on the designs.here "prompt-box" design: its markup and classes, with an image
   attachment, draft count and spice in place of the research switch and model picker. */
export function Composer({
  busy,
  spark,
  onSparkChange,
  onSubmit,
  onReject,
  textareaRef,
  allowance,
  placeholder = 'Half a thought, a hot take, a win from today…',
}: {
  busy: boolean
  allowance?: Allowance
  spark: string
  onSparkChange: (value: string) => void
  onSubmit: (input: ComposerSubmit) => Promise<boolean>
  onReject: (message: string) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
  placeholder?: string
}) {
  const [files, setFiles] = useState<File[]>([])
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [sending, setSending] = useState(false)
  const loaded = useRef(false)

  // Saved settings load before the first paint after hydration, so the server HTML and the
  // first client render agree and nothing visibly jumps.
  useLayoutEffect(() => {
    setSettings(loadSettings())
    loaded.current = true
  }, [])

  useEffect(() => {
    if (!loaded.current) return
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {}
  }, [settings])

  const image = files[0] ?? null
  const working = busy || sending
  const spent = allowance !== undefined && leftNow(allowance, Date.now()) === 0
  const ready = (spark.trim().length > 0 || image !== null) && !spent

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (working || !ready) return
    setSending(true)
    try {
      const ok = await onSubmit({
        spark,
        image,
        count: Number(settings.count),
        temperature: spiceTemperature(settings.spice),
        length: settings.length,
      })
      if (ok) {
        onSparkChange('')
        setFiles([])
      }
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="kl-composer">
      <FileInput
        className="kl-input"
        accept="image/*"
        maxSize={15_000_000}
        value={files}
        onValueChange={(next) => setFiles(next.slice(-1))}
        onReject={(rejected) =>
          onReject(
            rejected[0]?.reasons.includes('file-size')
              ? 'That photo is over 15 MB. Try a smaller one.'
              : 'Use a PNG, JPEG, WebP or GIF.',
          )
        }
      >
        <FileInputDropzone pasteTarget={() => textareaRef.current} className="kl-drop">
          <form className={`dh-prompt${working ? ' is-busy' : ''}`} onSubmit={submit}>
            <Textarea
              ref={textareaRef}
              rows={1}
              autoResize
              submitShortcut="enter"
              placeholder={placeholder}
              aria-label="Your spark"
              maxLength={SPARK_LIMIT}
              value={spark}
              onValueChange={onSparkChange}
            />
            <div className="dh-prompt-bar">
              <Tip
                label={image ? 'Replace photo' : 'Add a photo'}
                trigger={<FileInputTrigger className="dh-prompt-tool" />}
              >
                <ImagePlusIcon aria-hidden="true" />
              </Tip>
              {image && <PhotoChip file={image} onRemove={() => setFiles([])} />}
              <Field className="kl-setting">
                <FieldLabel>Drafts</FieldLabel>
                <SegmentedControl
                  className="kl-seg"
                  value={settings.count}
                  onValueChange={(count) => count && setSettings((s) => ({ ...s, count }))}
                >
                  <SegmentedControlIndicator className="kl-seg-pill" />
                  {COUNTS.map((count) => (
                    <SegmentedControlItem key={count} value={count}>
                      {count}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>
              <Button
                className="dh-prompt-send"
                type="submit"
                aria-label="Write drafts"
                disabled={working || !ready}
                focusableWhenDisabled={working}
              >
                <ArrowUpIcon aria-hidden="true" />
                {working && (
                  <span className="kl-send-spin" aria-hidden="true">
                    <Spinner />
                  </span>
                )}
              </Button>
            </div>
          </form>
        </FileInputDropzone>
      </FileInput>

      <LengthSlider
        value={settings.length}
        onValueChange={(length) => setSettings((s) => ({ ...s, length }))}
        boilsDown={!image && tweetLength(spark.trim()) > LENGTH_INFO[settings.length].fits}
        allowance={allowance}
      />
      <SpiceDial value={settings.spice} onValueChange={(spice) => setSettings((s) => ({ ...s, spice }))} />
      <p className="kl-dial-note" aria-hidden="true">
        Turn the dial for bolder drafts.
      </p>
    </div>
  )
}

function LengthSlider({
  value,
  onValueChange,
  boilsDown,
  allowance,
}: {
  value: Length
  onValueChange: (value: Length) => void
  boilsDown: boolean
  allowance?: Allowance
}) {
  const { word, hint } = LENGTH_INFO[value]
  return (
    <Field className="kl-length">
      <FieldLabel>Length</FieldLabel>
      <Slider
        className="kl-length-slider"
        min={0}
        max={LENGTHS.length - 1}
        step={1}
        format={(i) => `${LENGTH_INFO[LENGTHS[i]].word}, ${LENGTH_INFO[LENGTHS[i]].hint}`}
        value={LENGTHS.indexOf(value)}
        onValueChange={(i) => typeof i === 'number' && onValueChange(LENGTHS[i])}
      >
        <SliderControl>
          <SliderTrack>
            {LENGTHS.map((length, i) => (
              <span
                key={length}
                className="kl-length-tick"
                style={{ '--at': `${(i / (LENGTHS.length - 1)) * 100}%` } as CSSProperties}
                aria-hidden="true"
              />
            ))}
            <SliderIndicator />
            <SliderThumb />
          </SliderTrack>
        </SliderControl>
      </Slider>
      <span className="kl-length-word" aria-hidden="true">
        <SwapFit options={LENGTHS.map((l) => LENGTH_INFO[l].word)}>{word}</SwapFit>
      </span>
      <p className="kl-length-note">
        <Swap>
          {boilsDown ? `Long note, so Sparrow boils it down to ${hint} first.` : `Drafts come out as ${hint}.`}
        </Swap>
      </p>
      <TurnsLeft allowance={allowance} />
    </Field>
  )
}

function TurnsLeft({ allowance }: { allowance?: Allowance }) {
  const now = Date.now()
  const left = allowance ? leftNow(allowance, now) : undefined
  return (
    <p className="kl-left" data-known={left !== undefined || undefined} aria-live="polite">
      <Swap>
        {left === undefined
          ? '10 left today'
          : left > 0
            ? `${left} left today`
            : `None left today · more ${untilReset(allowance as Allowance, now)}`}
      </Swap>
    </p>
  )
}

function PhotoChip({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  return (
    <Button className="dh-prompt-chip kl-photo" aria-label={`Remove photo ${file.name}`} onClick={onRemove}>
      {url && <img src={url} alt="" />}
      <span>{file.name}</span>
      <XIcon aria-hidden="true" />
    </Button>
  )
}
