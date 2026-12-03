import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'
import { describe, expect, test, vi } from 'vitest'

import { ANGLES } from '@/components/chrome'
import { PendingView, RunView } from '@/components/drafts'
import { foldPoint, messageOf, trimToFit } from '@/lib/format'
import type { Pending, Run } from '@/lib/types'

import { Page, RUNS } from './page'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const sendButton = () => screen.getByRole('button', { name: 'Write drafts' })

describe('composer', () => {
  test('Enter submits the spark with the chosen settings, then clears it', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const spark = screen.getByRole('textbox', { name: 'Your spark' })
    await user.type(spark, 'shipped it{Enter}')

    expect(onSubmit).toHaveBeenCalledWith({
      spark: 'shipped it',
      image: null,
      count: 3,
      temperature: 0.7,
      length: 'medium',
    })
    await waitFor(() => expect(spark).toHaveProperty('value', ''))
  })

  test('Shift+Enter adds a line instead of submitting', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const spark = screen.getByRole('textbox', { name: 'Your spark' })
    await user.type(spark, 'one{Shift>}{Enter}{/Shift}two')

    expect(onSubmit).not.toHaveBeenCalled()
    expect(spark).toHaveProperty('value', 'one\ntwo')
  })

  test('the send button is natively disabled until there is a spark', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    expect(sendButton().hasAttribute('disabled')).toBe(true)
    expect(sendButton().hasAttribute('aria-disabled')).toBe(false)

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'hi')
    expect(sendButton().hasAttribute('disabled')).toBe(false)
    await user.click(sendButton())
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  test('while a batch is writing, send stays focusable but does nothing', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} busy />)

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'hi{Enter}')
    expect(sendButton().getAttribute('aria-disabled')).toBe('true')
    expect(sendButton().hasAttribute('disabled')).toBe(false)
    await user.click(sendButton())
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('the draft count is a segmented control that arrow keys move through', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const count = screen.getByRole('radiogroup', { name: 'Drafts' })
    await user.click(within(count).getByRole('radio', { name: '5' }))
    expect(within(count).getByRole('radio', { name: '5' }).getAttribute('aria-checked')).toBe('true')

    await user.keyboard('{ArrowLeft}')
    expect(within(count).getByRole('radio', { name: '3' }).getAttribute('aria-checked')).toBe('true')
    await user.keyboard('{ArrowLeft}')

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'x{Enter}')
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ count: 1 }))
    expect(JSON.parse(localStorage.getItem('kindling:settings') ?? '{}')).toMatchObject({ count: '1' })
  })

  test('picking a draft count inside the writing box never sends the spark', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'half a thought')
    const count = screen.getByRole('radiogroup', { name: 'Drafts' })
    expect(count.closest('form')).not.toBeNull()
    await user.click(within(count).getByRole('radio', { name: '1' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  test('the length slider steps between short, medium and long and is remembered', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const length = screen.getByRole('slider', { name: 'Length' })
    expect(length.getAttribute('aria-valuetext')).toBe('Medium, a couple of lines')
    length.focus()
    await user.keyboard('{ArrowLeft}')
    expect(length.getAttribute('aria-valuetext')).toBe('Short, one punchy line')
    expect(screen.getByText('Drafts come out as one punchy line.')).toBeTruthy()

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'x{Enter}')
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ length: 'short' }))
    expect(JSON.parse(localStorage.getItem('kindling:settings') ?? '{}')).toMatchObject({ length: 'short' })
  })

  test('a note longer than the chosen length says it will be boiled down first', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const spark = screen.getByRole('textbox', { name: 'Your spark' })
    await user.click(spark)
    await user.paste('tried the new agent this morning and it burned five dollars in four messages. '.repeat(3))
    expect(screen.getByText('Long note, so Sparrow boils it down to a couple of lines first.')).toBeTruthy()
  })

  test('a spice level saved under the old setting carries over', () => {
    localStorage.setItem('kindling:settings', JSON.stringify({ count: '3', temperature: 1.2 }))
    render(<Page />)
    expect(screen.getByRole('slider', { name: 'Spice' }).getAttribute('aria-valuetext')).toBe('10 of 10, unhinged')
  })

  test('spice is a slider named by its label, read out in plain words', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const spice = screen.getByRole('slider', { name: 'Spice' })
    expect(spice.getAttribute('aria-valuetext')).toBe('5 of 10, medium')

    spice.focus()
    await user.keyboard('{End}')
    expect(spice.getAttribute('aria-valuetext')).toBe('10 of 10, unhinged')
    await user.keyboard('{Home}')
    expect(spice.getAttribute('aria-valuetext')).toBe('1 of 10, mild')

    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'x{Enter}')
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ temperature: 0.3 }))
  })

  test('a photo can be attached, sent alone, and removed', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const onSubmit = vi.fn(async () => false)
    const { container } = render(<Page spies={{ onSubmit }} />)
    const photo = new File(['x'], 'cat.png', { type: 'image/png' })

    const input = container.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input) throw new Error('no file input')
    await user.upload(input, photo)

    const chip = screen.getByRole('button', { name: 'Remove photo cat.png' })
    expect(await screen.findByRole('button', { name: 'Replace photo' })).toBeTruthy()

    await user.click(sendButton())
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ spark: '', image: photo }))

    await user.click(chip)
    expect(screen.queryByRole('button', { name: 'Remove photo cat.png' })).toBeNull()
    expect(await screen.findByRole('button', { name: 'Add a photo' })).toBeTruthy()
  })

  test('an example fills the spark', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await user.click(screen.getByRole('button', { name: /missing await/ }))
    expect(screen.getByRole('textbox', { name: 'Your spark' })).toHaveProperty(
      'value',
      'spent 3 hours debugging, it was a missing await',
    )
  })

  test('Surprise me fills a spark, and a second press picks a different one', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const spark = screen.getByRole('textbox', { name: 'Your spark' }) as HTMLTextAreaElement
    const surprise = screen.getByRole('button', { name: 'Surprise me' })

    await user.click(surprise)
    const first = spark.value
    expect(first).not.toBe('')
    await user.click(surprise)
    expect(spark.value).not.toBe('')
    expect(spark.value).not.toBe(first)
  })
})

describe('drafts', () => {
  test('Rewrite stays pending until the new draft lands', async () => {
    const user = userEvent.setup()
    const job = deferred()
    const onRewrite = vi.fn(() => job.promise)
    render(<Page spies={{ onRewrite }} />)

    const rewrite = screen.getByRole('button', { name: 'Rewrite draft 1' })
    await user.click(rewrite)

    expect(onRewrite).toHaveBeenCalledWith('d1')
    expect(rewrite.hasAttribute('data-pending')).toBe(true)
    expect(rewrite.getAttribute('aria-busy')).toBe('true')
    const card = screen.getByRole('article', { name: 'Draft 1' })
    expect(card.getAttribute('aria-busy')).toBe('true')
    expect(within(card).getByText('Rewriting…')).toBeTruthy()

    await user.click(rewrite)
    expect(onRewrite).toHaveBeenCalledOnce()

    await act(async () => job.resolve())
    expect(rewrite.hasAttribute('data-pending')).toBe(false)
    expect(card.hasAttribute('aria-busy')).toBe(false)
    expect(screen.getByRole('button', { name: 'Rewrite draft 2' }).hasAttribute('data-pending')).toBe(false)
  })

  test('Copy puts that draft on the clipboard and says so', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    render(<Page />)

    const copy = screen.getByRole('button', { name: 'Copy draft 2' })
    await user.click(copy)

    expect(writeText).toHaveBeenCalledWith(RUNS[0].drafts[1].text)
    const check = copy.querySelector('.kl-check')
    expect(check?.getAttribute('data-state')).toBe('busy')
    expect(await within(copy).findByText('Copied')).toBeTruthy()
    expect(check?.getAttribute('data-state')).toBe('done')
    expect(screen.getByText('Copied to clipboard')).toBeTruthy()
  })

  test('the delete button is named by its tooltip and deletes the spark', async () => {
    const user = userEvent.setup()
    const onDelete = vi.fn(async () => {})
    render(<Page spies={{ onDelete }} />)

    await user.click(await screen.findByRole('button', { name: 'Delete this spark' }))
    expect(onDelete).toHaveBeenCalledOnce()
  })
})

describe('daily allowance', () => {
  const later = Date.now() + 5 * 3_600_000 - 60_000

  test('stays hidden until the count arrives, then shows what is left', () => {
    const { rerender } = render(<Page />)
    const note = screen.getByText('10 left today').closest('.kl-left')
    expect(note?.hasAttribute('data-known')).toBe(false)

    rerender(<Page allowance={{ left: 7, limit: 10, resetsAt: later }} />)
    expect(screen.getByText('7 left today').closest('.kl-left')?.hasAttribute('data-known')).toBe(true)
  })

  test('with none left, nothing can be written until tomorrow', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} allowance={{ left: 0, limit: 10, resetsAt: later }} />)

    expect(screen.getByText('None left today · more in 5 hours')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Your spark' }), 'shipped it{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(sendButton().hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Rewrite draft 1' }).hasAttribute('disabled')).toBe(true)
  })

  test('a new day brings the full count back without waiting for the server', () => {
    render(<Page allowance={{ left: 0, limit: 10, resetsAt: Date.now() - 1 }} />)
    expect(screen.getByText('10 left today')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Rewrite draft 1' }).hasAttribute('disabled')).toBe(false)
  })
})

describe('long text', () => {
  const opening = 'We rebuilt onboarding this quarter. The old flow had eleven steps and nobody finished it.'
  const middle = 'The new one has three. Signups are up 30% in a week and the support queue is quiet again.'
  const ending = 'The scary cut is usually the right one, so measure where people leave and delete what stands there.'
  const longDraft = [opening, middle, ending, middle, ending, opening].join('\n\n')
  const longSpark = `${'we spent the whole quarter rebuilding onboarding because the old one had eleven steps. '.repeat(3)}the end`
  const run = (patch: Partial<Run> = {}): Run => ({
    id: 'r7',
    createdAt: Date.now(),
    spark: 'shipped the new onboarding',
    prompt: '',
    temperature: 0.7,
    drafts: [
      { id: 'long', text: longDraft },
      { id: 'short', text: 'three steps beat eleven' },
    ],
    ...patch,
  })
  const view = (patch?: Partial<Run>, onShorten = async () => {}) =>
    render(<RunView run={run(patch)} onRewrite={async () => {}} onShorten={onShorten} onDelete={async () => {}} />)

  test('only a draft longer than one line offers Shorter, and it marks the card while it works', async () => {
    const user = userEvent.setup()
    const done = deferred()
    const onShorten = vi.fn(() => done.promise)
    view(undefined, onShorten)

    const short = screen.getByRole('article', { name: 'Draft 2' })
    expect(within(short).queryByRole('button', { name: /Shorter/ })).toBeNull()

    const long = screen.getByRole('article', { name: 'Draft 1' })
    await user.click(within(long).getByRole('button', { name: 'Shorter draft 1' }))
    expect(onShorten).toHaveBeenCalledWith('long')
    expect(long.getAttribute('aria-busy')).toBe('true')
    expect(long.textContent).toContain('Shortening…')
    expect(within(long).getByRole('button', { name: 'Rewrite draft 1' }).hasAttribute('disabled')).toBe(true)
    await act(async () => done.resolve())
    expect(long.hasAttribute('aria-busy')).toBe(false)
  })

  test('a run that was boiled down shows what the drafts were written from', () => {
    view({ condensed: 'old onboarding had eleven steps, new one has three' })
    expect(screen.getByText('old onboarding had eleven steps, new one has three')).toBeTruthy()
    expect(screen.getByText('Boiled down to:')).toBeTruthy()
  })

  test('when boiling down fails, the opening sentences that fit stand in for the note', () => {
    const note =
      "I'm really struggling to see why I would use this.\n\nTried it this morning. It burned $5 in four messages."
    expect(trimToFit(note, 100)).toBe("I'm really struggling to see why I would use this. Tried it this morning.")
    expect(trimToFit(note, 200)).toBe(note.replace(/\s+/g, ' '))
    expect(trimToFit('one very long sentence that just keeps going without any stop at all', 30)).toBe(
      'one very long sentence that',
    )
  })

  test('folds at a paragraph, then a sentence, then a word, and leaves short text whole', () => {
    expect(foldPoint('short enough', 280, 120)).toBe(-1)
    expect(foldPoint('a'.repeat(400), 280, 120)).toBe(-1)

    const paragraphs = `${'a'.repeat(200)}\n\n${'b'.repeat(300)}`
    expect(foldPoint(paragraphs, 280, 120)).toBe(200)

    const sentences = `${'a'.repeat(199)}. ${'b'.repeat(300)}`
    expect(foldPoint(sentences, 280, 120)).toBe(200)

    const words = `${'a'.repeat(250)} ${'b'.repeat(300)}`
    expect(foldPoint(words, 280, 120)).toBe(250)

    expect(foldPoint('a'.repeat(600), 280, 120)).toBe(280)
    expect(foldPoint(`${'a'.repeat(279)}😀${'b'.repeat(300)}`, 280, 120)).toBe(279)
  })

  test('a long draft shows its opening until Show more is pressed', async () => {
    const user = userEvent.setup()
    view()

    const card = screen.getByRole('article', { name: 'Draft 1' })
    const text = card.querySelector('.kl-draft-text')
    const toggle = within(card).getByRole('button', { name: 'Show more of draft 1' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(text?.textContent).toContain(middle)
    expect(text?.textContent).not.toContain(ending)

    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.getAttribute('aria-controls')).toBe(text?.querySelector('[data-slot="collapsible-panel"]')?.id)
    expect(text?.textContent?.replace('\u00a0…', '')).toBe(longDraft)
    expect(document.activeElement).toBe(toggle)

    await user.click(within(card).getByRole('button', { name: 'Show less of draft 1' }))
    await waitFor(() => expect(text?.textContent).not.toContain(ending))
  })

  test('a short draft has nothing to unfold', () => {
    view()
    const card = screen.getByRole('article', { name: 'Draft 2' })
    expect(within(card).queryByRole('button', { name: /Show more/ })).toBeNull()
    expect(card.querySelector('.kl-draft-text')?.textContent).toBe('three steps beat eleven')
  })

  test('Copy takes the whole draft even while it is folded', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    view()
    await user.click(screen.getByRole('button', { name: 'Copy draft 1' }))
    expect(writeText).toHaveBeenCalledWith(longDraft)
  })

  test('a long spark is a short heading that opens in full', async () => {
    const user = userEvent.setup()
    view({ spark: longSpark })

    const heading = screen.getByRole('heading', { level: 2 })
    expect(heading.textContent?.length).toBeLessThan(130)
    expect(heading.textContent).not.toContain('the end')

    await user.click(screen.getByRole('button', { name: 'Show more of your spark' }))
    expect(heading.textContent?.replace('\u00a0…', '')).toBe(longSpark)
    expect(screen.getByRole('button', { name: 'Show less of your spark' })).toBeTruthy()
  })

  test('a short spark is the heading, with no toggle', () => {
    view()
    expect(screen.getByRole('heading', { level: 2, name: 'shipped the new onboarding' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /of your spark/ })).toBeNull()
  })

  test('an agent can open a folded draft', async () => {
    view()
    const agent = createAgent()
    const labels = agent.snapshot().map((entry) => entry.label)
    expect(labels).toContain('Show more of draft 1')
    const result = await agent.act({ steps: [{ ref: 'Show more of draft 1', action: 'press' }] })
    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByRole('article', { name: 'Draft 1' }).textContent).toContain(ending)
  })
})

describe('writing', () => {
  const pending = (patch: Partial<Pending>): Pending => ({
    runId: 'r9',
    stage: 'drafting',
    done: 0,
    total: 3,
    spark: 'shipped it',
    ...patch,
  })

  test('the writing pill says which draft is on the way', () => {
    const { rerender } = render(<PendingView pending={pending({ stage: 'captioning', done: 0 })} />)
    const region = screen.getByRole('region', { name: 'Writing your drafts' })
    expect(region.getAttribute('aria-busy')).toBe('true')
    expect(within(region).getByRole('status').textContent).toContain('Looking at your photo')
    rerender(<PendingView pending={pending({ stage: 'condensing', done: 0 })} />)
    expect(within(region).getByRole('status').textContent).toContain('Boiling your note down')
    rerender(<PendingView pending={pending({ done: 1 })} />)
    expect(within(region).getByRole('status').textContent).toContain('Writing draft 2 of 3')
  })
})

describe('chrome', () => {
  test('tapping a highlighted word swaps it and changes what the spark box asks for', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const spark = screen.getByRole('textbox', { name: 'Your spark' })
    expect(spark.getAttribute('placeholder')).toBe('Half a thought, a hot take, a win from today…')

    const word = screen.getByRole('button', { name: 'thought' })
    expect(word.getAttribute('aria-describedby')).toBe('kl-swap-hint')
    await user.click(word)
    expect(screen.getByRole('button', { name: 'hot take' })).toBe(word)
    expect(spark.getAttribute('placeholder')).toBe('Your spiciest opinion, unfiltered…')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Rough hot take in.')

    await user.click(screen.getByRole('button', { name: 'tweet' }))
    expect(screen.getByRole('button', { name: 'post' })).toBeTruthy()
  })

  test('after a few swaps the hint cheers you on', async () => {
    const user = userEvent.setup()
    render(<Page />)
    expect(screen.getByText('Tap a highlighted word to swap it.')).toBeTruthy()
    for (let i = 0; i < 4; i++)
      await user.click(screen.getByRole('button', { name: ['tweet', 'post', 'banger', 'tweet'][i] }))
    expect(screen.getByText('Every mix still works. Keep tapping.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'style' }))
    expect(screen.getByRole('button', { name: 'words' })).toBeTruthy()
  })

  test('each sticker fills in its own kind of spark and swaps the headline to match', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const spark = screen.getByRole('textbox', { name: 'Your spark' }) as HTMLTextAreaElement
    await user.click(screen.getByRole('button', { name: 'Try a hot take' }))
    expect(ANGLES[1].sparks).toContain(spark.value)
    expect(screen.getByRole('button', { name: 'hot take' })).toBeTruthy()
    expect(spark.getAttribute('placeholder')).toBe('Your spiciest opinion, unfiltered…')

    await user.click(screen.getByRole('button', { name: 'Try a question' }))
    expect(ANGLES[5].sparks).toContain(spark.value)
    expect(screen.getByRole('button', { name: 'question' })).toBeTruthy()
  })

  test('the flame sticker fills in a surprise spark', async () => {
    const user = userEvent.setup()
    render(<Page />)
    await user.click(screen.getByRole('button', { name: 'Fill in a surprise spark' }))
    expect((screen.getByRole('textbox', { name: 'Your spark' }) as HTMLTextAreaElement).value).not.toBe('')
  })

  test('the theme toggle presses with Space and switches the page', async () => {
    const user = userEvent.setup()
    render(<Page />)

    const toggle = await screen.findByRole('button', { name: 'Dark theme' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    toggle.focus()
    await user.keyboard(' ')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(localStorage.getItem('kindling:theme')).toBe('dark')
    await user.keyboard(' ')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})

describe('history', () => {
  async function openHistory(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'History, 2 sparks' }))
    return screen.findByRole('dialog', { name: 'History' })
  }

  test('picking a past spark selects it and closes the drawer', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Page spies={{ onSelect }} />)

    const drawer = await openHistory(user)
    const runs = within(drawer).getByRole('listbox', { name: 'Past sparks' })
    expect(within(runs).getByRole('group', { name: 'Today' })).toBeTruthy()
    expect(
      within(runs)
        .getByRole('option', { name: /shipped dark mode/ })
        .getAttribute('aria-selected'),
    ).toBe('true')

    await user.click(within(runs).getByRole('option', { name: /our bill dropped/ }))
    expect(onSelect).toHaveBeenCalledWith('r2')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull())
    expect(screen.getByRole('heading', { level: 2, name: 'our bill dropped to $12' })).toBeTruthy()
  })

  test('arrow keys browse past sparks without choosing until Enter', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<Page spies={{ onSelect }} />)

    const drawer = await openHistory(user)
    within(drawer)
      .getByRole('option', { name: /shipped dark mode/ })
      .focus()
    await user.keyboard('{ArrowDown}')
    expect(onSelect).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('r2')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull())
  })

  test('New spark closes the drawer', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const drawer = await openHistory(user)
    await user.click(within(drawer).getByRole('button', { name: 'New spark' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull())
  })

  test('Clear history asks first; Keep them cancels and returns focus', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn(async () => {})
    render(<Page spies={{ onClear }} />)

    const drawer = await openHistory(user)
    const trigger = within(drawer).getByRole('button', { name: 'Clear history' })
    await user.click(trigger)

    const alert = await screen.findByRole('alertdialog', { name: 'Clear your history?' })
    expect(within(alert).getByText(/deletes 2 sparks/)).toBeTruthy()
    await user.click(within(alert).getByRole('button', { name: 'Keep them' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onClear).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(trigger)
    expect(screen.getByRole('dialog', { name: 'History' })).toBeTruthy()
  })

  test('Escape closes only the question, not the drawer', async () => {
    const user = userEvent.setup()
    render(<Page />)
    const drawer = await openHistory(user)
    await user.click(within(drawer).getByRole('button', { name: 'Clear history' }))
    await screen.findByRole('alertdialog')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByRole('dialog', { name: 'History' })).toBeTruthy()
  })

  test('confirming clears the history', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn(async () => {})
    render(<Page spies={{ onClear }} />)

    const drawer = await openHistory(user)
    await user.click(within(drawer).getByRole('button', { name: 'Clear history' }))
    const alert = await screen.findByRole('alertdialog')
    await user.click(within(alert).getByRole('button', { name: 'Delete 2 sparks' }))

    expect(onClear).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  })
})

describe('agents', () => {
  let approve = false
  const agent = createAgent({ allow: (step) => !step.confirm || approve })

  test('an agent can find every control and write a batch', async () => {
    const onSubmit = vi.fn(async () => true)
    render(<Page spies={{ onSubmit }} />)

    const components = agent.snapshot().filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    const labels = components.map((entry) => entry.label)
    for (const label of [
      'History, 2 sparks',
      'Dark theme',
      'Your spark',
      'Add a photo',
      'Write drafts',
      'Drafts',
      'Spice',
      'Length',
      'Surprise me',
      'Delete this spark',
      'Rewrite draft 1',
      'Copy draft 1',
      'Rewrite draft 2',
      'Copy draft 2',
    ]) {
      expect(labels, `${label} is missing from the snapshot`).toContain(label)
    }

    const drafts = components.find((entry) => entry.label === 'Drafts')
    const five = drafts?.items?.find((item) => item.label === '5')?.value
    expect(five).toBe('5')

    const result = await agent.act({
      steps: [
        { ref: 'Your spark', action: 'setValue', args: ['agents can write too'] },
        { ref: 'Drafts', action: 'setValue', args: [five] },
        { ref: 'Spice', action: 'setValue', args: [10] },
        { ref: 'Length', action: 'setValue', args: [0] },
        { ref: 'Write drafts', action: 'press' },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(onSubmit).toHaveBeenCalledWith({
      spark: 'agents can write too',
      image: null,
      count: 5,
      temperature: 1.2,
      length: 'short',
    })
  })

  test('deleting a spark needs a person', async () => {
    const onDelete = vi.fn(async () => {})
    render(<Page spies={{ onDelete }} />)
    const remove = { steps: [{ ref: 'Delete this spark', action: 'press' }] }

    approve = false
    expect((await agent.act(remove)).ok).toBe(false)
    expect(onDelete).not.toHaveBeenCalled()
    approve = true
    expect((await agent.act(remove)).ok).toBe(true)
    expect(onDelete).toHaveBeenCalledOnce()
  })

  test('clearing history needs a person, and opening the question does not', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn(async () => {})
    render(<Page spies={{ onClear }} />)
    await user.click(screen.getByRole('button', { name: 'History, 2 sparks' }))
    await screen.findByRole('dialog', { name: 'History' })
    const clear = { steps: [{ ref: 'Clear history', action: 'press', args: ['Delete 2 sparks'] }] }

    approve = false
    const refused = await agent.act(clear)
    expect(refused.ok).toBe(false)
    expect(onClear).not.toHaveBeenCalled()

    approve = true
    const allowed = await agent.act(clear)
    expect(allowed.ok, allowed.error?.message).toBe(true)
    expect(onClear).toHaveBeenCalledOnce()
  })
})

describe('before-and-after picture', () => {
  test('every draft offers one', () => {
    render(<RunView run={RUNS[0]} onRewrite={async () => {}} onShorten={async () => {}} onDelete={async () => {}} />)
    expect(screen.getAllByRole('button', { name: 'Save a before-and-after picture' })).toHaveLength(2)
  })
})

describe('error messages', () => {
  test('a slow write reads as plain words, not the SDK timeout', () => {
    expect(messageOf(new Error('RPC call to generate timed out after 180000ms'))).toBe(
      'This one is taking longer than usual. Your drafts will show up in History when they’re ready.',
    )
    expect(messageOf(new Error('That’s all 10 for today.'))).toBe('That’s all 10 for today.')
  })
})
