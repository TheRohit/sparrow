import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog'
import { Button } from '@ui-sdk/react/button'
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerTitle } from '@ui-sdk/react/drawer'
import { Listbox, ListboxGroup, ListboxGroupLabel, ListboxItem } from '@ui-sdk/react/listbox'
import { PlusIcon, XIcon } from 'lucide-react'

import '@/components/dh/button.css'
import type { Run } from '@/lib/types'

function clip(text: string, max = 30) {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

function groupRuns(runs: Run[]) {
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  const startOfYesterday = startOfToday - 86_400_000
  const buckets: Record<string, Run[]> = { Today: [], Yesterday: [], Earlier: [] }
  for (const run of runs) {
    const bucket = run.createdAt >= startOfToday ? 'Today' : run.createdAt >= startOfYesterday ? 'Yesterday' : 'Earlier'
    buckets[bucket].push(run)
  }
  return Object.entries(buckets).filter(([, items]) => items.length > 0)
}

export function HistoryDrawer({
  open,
  onOpenChange,
  runs,
  selectedId,
  onSelect,
  onNew,
  onClear,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  runs: Run[]
  selectedId: string | null
  onSelect: (id: string) => void
  onNew: () => void
  onClear: () => Promise<void>
}) {
  const count = `${runs.length} ${runs.length === 1 ? 'spark' : 'sparks'}`

  return (
    <Drawer open={open} onOpenChange={(next) => onOpenChange(next)} side="right">
      <DrawerBackdrop className="kl-backdrop" />
      <DrawerContent className="kl-drawer">
        <div className="kl-drawer-head">
          <DrawerTitle>History</DrawerTitle>
          <DrawerClose className="kl-ghost kl-ghost--plain kl-ghost--icon" aria-label="Close history">
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>

        <Button
          className="dh-button"
          onClick={() => {
            onNew()
            onOpenChange(false)
          }}
        >
          <PlusIcon aria-hidden="true" />
          New spark
        </Button>

        {runs.length === 0 ? (
          <p className="kl-drawer-empty">Nothing yet. Every batch of drafts lands here.</p>
        ) : (
          <Listbox
            className="kl-runs"
            aria-label="Past sparks"
            activation="manual"
            value={selectedId}
            onValueChange={(id) => {
              if (!id) return
              onSelect(id)
              onOpenChange(false)
            }}
          >
            {groupRuns(runs).map(([title, items]) => (
              <ListboxGroup key={title}>
                <ListboxGroupLabel>{title}</ListboxGroupLabel>
                {items.map((run) => (
                  <ListboxItem key={run.id} value={run.id} onClick={() => onOpenChange(false)}>
                    <span>{clip(run.spark || run.caption || 'Photo')}</span>
                    <b>{run.imageKey ? 'photo' : run.drafts.length}</b>
                  </ListboxItem>
                ))}
              </ListboxGroup>
            ))}
          </Listbox>
        )}

        {runs.length > 0 && (
          <div className="kl-drawer-foot">
            <AlertDialog>
              <AlertDialogTrigger className="kl-ghost kl-ghost--plain kl-ghost--danger">
                Clear history
              </AlertDialogTrigger>
              <AlertDialogBackdrop className="kl-backdrop kl-backdrop--alert" />
              <AlertDialogContent className="kl-alert">
                <AlertDialogTitle>Clear your history?</AlertDialogTitle>
                <AlertDialogDescription>
                  This deletes {count} and every draft in them. You can’t undo it.
                </AlertDialogDescription>
                <div className="kl-alert-actions">
                  <AlertDialogClose className="kl-ghost">Keep them</AlertDialogClose>
                  <AlertDialogClose
                    className="dh-button kl-button-danger"
                    value="confirm"
                    action={onClear}
                    data-agent-confirm={`Deletes ${count} and every draft in them`}
                  >
                    Delete {count}
                  </AlertDialogClose>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}
