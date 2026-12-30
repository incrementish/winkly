'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type DragEvent,
  type ReactNode,
} from 'react'
import { z } from 'zod'
import {
  ROOM_CATEGORIES,
  ROOM_CATEGORY_LABELS,
  sortCategoryRooms,
  type RoomCategory,
} from '../../../../shared/roomCategories.mjs'
import type { PublicRoom } from '../payload-types'

type Language = 'en' | 'da' | 'de'
type RoomInput = Pick<
  PublicRoom,
  'id' | 'name' | 'category' | 'isRegion' | 'displayOrder' | 'updatedAt'
>
type Room = Omit<RoomInput, 'isRegion' | 'displayOrder'> & {
  isRegion: boolean
  displayOrder: number | null
}

const savedRoomSchema = z.object({
  id: z.number().int().positive(),
  updatedAt: z.string().datetime({ offset: true }),
  category: z.enum(ROOM_CATEGORIES),
  isRegion: z.boolean(),
  displayOrder: z.number().int().positive().nullable(),
})
const categoryOrderSchema = z
  .array(z.enum(ROOM_CATEGORIES))
  .length(ROOM_CATEGORIES.length)
  .refine((order) => new Set(order).size === ROOM_CATEGORIES.length)
const storedDraftSchema = z.object({
  baseline: z.array(savedRoomSchema.extend({ name: z.string() })),
  draft: z.array(savedRoomSchema.extend({ name: z.string() })),
  language: z.enum(['en', 'da', 'de']),
  baselineCategories: categoryOrderSchema.optional(),
  draftCategories: categoryOrderSchema.optional(),
})
const storageKey = 'winkly-room-directory-draft'
const storageEvent = 'winkly-room-directory-draft-change'
const storageUnavailable = 'storage-unavailable'
let storageFailed = false

function readStoredDraft() {
  if (storageFailed) return storageUnavailable
  try {
    return sessionStorage.getItem(storageKey)
  } catch {
    return storageUnavailable
  }
}

function subscribeToDraft(callback: () => void) {
  window.addEventListener(storageEvent, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(storageEvent, callback)
    window.removeEventListener('storage', callback)
  }
}

function writeStoredDraft(value: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(storageKey)
    else sessionStorage.setItem(storageKey, value)
    storageFailed = false
  } catch {
    storageFailed = true
  }
  window.dispatchEvent(new Event(storageEvent))
}

function parseStoredDraft(value: string | null) {
  if (!value || value === storageUnavailable) return null
  try {
    const result = storedDraftSchema.safeParse(JSON.parse(value))
    if (!result.success) return null
    const ids = new Set(result.data.baseline.map((room) => room.id))
    if (
      (result.data.baselineCategories === undefined) !==
        (result.data.draftCategories === undefined) ||
      ids.size !== result.data.baseline.length ||
      ids.size !== result.data.draft.length ||
      new Set(result.data.draft.map((room) => room.id)).size !== ids.size ||
      result.data.draft.some((room) => !ids.has(room.id))
    )
      return null
    return result.data
  } catch {
    return null
  }
}

function sortedDirectory(rooms: RoomInput[], language: Language): Room[] {
  const sorted = sortCategoryRooms(rooms, language)
  return ROOM_CATEGORIES.flatMap((category) =>
    [false, true].flatMap((isRegion) =>
      sorted
        .filter((room) => room.category === category && Boolean(room.isRegion) === isRegion)
        .map((room) => ({
          ...room,
          isRegion,
          displayOrder: room.displayOrder ?? null,
        })),
    ),
  )
}

function placementKey(rooms: Room[]) {
  return JSON.stringify(rooms.map(({ id, category, isRegion }) => [id, category, isRegion]))
}

function moveRoom(
  rooms: Room[],
  id: number,
  category: RoomCategory,
  isRegion: boolean,
  index: number,
): Room[] {
  const room = rooms.find((item) => item.id === id)
  if (!room) return rooms
  const remaining = rooms.filter((item) => item.id !== id)
  const target = remaining.filter(
    (item) => item.category === category && item.isRegion === isRegion,
  )
  target.splice(Math.max(0, Math.min(index, target.length)), 0, { ...room, category, isRegion })
  return ROOM_CATEGORIES.flatMap((group) =>
    [false, true].flatMap((region) =>
      group === category && region === isRegion
        ? target
        : remaining.filter((item) => item.category === group && item.isRegion === region),
    ),
  )
}

export function RoomDirectoryView({
  rooms,
  categoryOrder,
  language,
  adminRoute,
  apiRoute,
}: {
  rooms: RoomInput[]
  categoryOrder: RoomCategory[]
  language: Language
  adminRoute: string
  apiRoute: string
}) {
  const router = useRouter()
  const incoming = useMemo(() => sortedDirectory(rooms, language), [rooms, language])
  const incomingKey = JSON.stringify({ incoming, categoryOrder, language })
  const dragged = useRef<number | null>(null)
  const draggedCategory = useRef<RoomCategory | null>(null)
  const [baseline, setBaseline] = useState(incoming)
  const [draft, setDraft] = useState(incoming)
  const [baselineCategories, setBaselineCategories] = useState(categoryOrder)
  const [draftCategories, setDraftCategories] = useState(categoryOrder)
  const [draftLanguage, setDraftLanguage] = useState(language)
  const [startedKey, setStartedKey] = useState(incomingKey)
  const [savedPreview, setSavedPreview] = useState<{
    key: string
    rooms: Room[]
    categories: RoomCategory[]
  } | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dropTarget, setDropTarget] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const displayed = editing
    ? draft
    : savedPreview?.key === incomingKey
      ? savedPreview.rooms
      : incoming
  const displayedCategories = editing
    ? draftCategories
    : savedPreview?.key === incomingKey
      ? savedPreview.categories
      : categoryOrder
  const dirty =
    editing &&
    (placementKey(baseline) !== placementKey(draft) ||
      JSON.stringify(baselineCategories) !== JSON.stringify(draftCategories))
  const listChanged = editing && startedKey !== incomingKey
  const stored = useSyncExternalStore(subscribeToDraft, readStoredDraft, () => null)
  const recovered = useMemo(() => parseStoredDraft(stored), [stored])
  const pendingRecovery = !editing && stored !== null && stored !== storageUnavailable

  useEffect(() => {
    if (!editing) return
    writeStoredDraft(
      dirty
        ? JSON.stringify({
            baseline,
            draft,
            language: draftLanguage,
            baselineCategories,
            draftCategories,
          })
        : null,
    )
  }, [baseline, baselineCategories, dirty, draft, draftCategories, draftLanguage, editing])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const confirmNavigation = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('a[href]')) return
      if (
        !window.confirm(
          'Leave with unsaved room changes? A draft is kept in this tab when available.',
        )
      ) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('click', confirmNavigation, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', confirmNavigation, true)
    }
  }, [dirty])

  const place = (id: number, category: RoomCategory, isRegion: boolean, index: number) => {
    const room = draft.find((item) => item.id === id)
    if (!room) return
    const targetCount = draft.filter(
      (item) => item.id !== id && item.category === category && item.isRegion === isRegion,
    ).length
    const position = Math.max(0, Math.min(index, targetCount)) + 1
    setDraft((current) => moveRoom(current, id, category, isRegion, index))
    setMessage(
      `${room.name} moved to ${ROOM_CATEGORY_LABELS[category]}, ${isRegion ? 'Locations' : 'Rooms'}, position ${position} of ${targetCount + 1}.`,
    )
    setError('')
  }

  const focusMoveControl = (id: number) => {
    requestAnimationFrame(() => document.getElementById(`room-move-${id}`)?.focus())
  }

  const placeCategory = (category: RoomCategory, index: number) => {
    const remaining = draftCategories.filter((item) => item !== category)
    const position = Math.max(0, Math.min(index, remaining.length))
    remaining.splice(position, 0, category)
    setDraftCategories(remaining)
    setMessage(
      `${ROOM_CATEGORY_LABELS[category]} moved to position ${position + 1} of ${remaining.length}.`,
    )
    setError('')
  }

  const drop = (event: DragEvent, category: RoomCategory, isRegion: boolean, index: number) => {
    if (saving || dragged.current === null) return
    event.preventDefault()
    event.stopPropagation()
    const group = draft.filter((room) => room.category === category && room.isRegion === isRegion)
    const sourceIndex = group.findIndex((room) => room.id === dragged.current)
    place(
      dragged.current,
      category,
      isRegion,
      index - (sourceIndex >= 0 && sourceIndex < index ? 1 : 0),
    )
    dragged.current = null
    setDropTarget('')
  }

  const save = async () => {
    setSaving(true)
    setError('')
    setMessage('')
    const originals = new Map(baseline.map((room) => [room.id, room]))
    try {
      const requestRooms = draft.map((room) => {
        const old = originals.get(room.id)
        if (!old) throw new Error('Room snapshot is incomplete')
        return {
          id: room.id,
          updatedAt: old.updatedAt,
          category: room.category,
          isRegion: room.isRegion,
          original: {
            name: old.name,
            category: old.category,
            isRegion: old.isRegion,
            displayOrder: old.displayOrder,
          },
        }
      })
      const response = await fetch(`${apiRoute}/room-directory`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: draftLanguage,
          rooms: requestRooms,
          categoryOrder: draftCategories,
          originalCategoryOrder: baselineCategories,
        }),
      })
      if (response.status === 409) {
        setError(
          'Rooms changed since this preview was opened. Your changes are still shown; note them, then discard the preview and reload before reordering again.',
        )
        return
      }
      if (response.status === 423) {
        setError(
          'Another administrator is editing a room in this change. Your preview is still here; try again when they finish.',
        )
        return
      }
      if (!response.ok) {
        setError('Could not save the room order. Your preview is still here; try again.')
        return
      }
      const result = z
        .object({ rooms: z.array(savedRoomSchema), categoryOrder: categoryOrderSchema })
        .parse(await response.json())
      const savedById = new Map(result.rooms.map((room) => [room.id, room]))
      if (
        savedById.size !== draft.length ||
        result.categoryOrder.some((category, index) => category !== draftCategories[index]) ||
        draft.some((room) => {
          const saved = savedById.get(room.id)
          return !saved || saved.category !== room.category || saved.isRegion !== room.isRegion
        })
      )
        throw new Error('Invalid saved room snapshot')
      const saved = draft.map((room) => ({ ...room, ...savedById.get(room.id) }))
      writeStoredDraft(null)
      setBaseline(saved)
      setDraft(saved)
      setBaselineCategories(result.categoryOrder)
      setDraftCategories(result.categoryOrder)
      setSavedPreview({ key: incomingKey, rooms: saved, categories: result.categoryOrder })
      setEditing(false)
      setMessage('Room order saved.')
      router.refresh()
    } catch {
      setError(
        'The save result could not be confirmed. Your preview is still here; reload to check the current order before trying again.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="room-directory" open>
      <summary>
        <h2>Rooms by category</h2>
      </summary>
      <p>All rooms in website order. Search and filters above apply only to the table.</p>
      {pendingRecovery && (
        <div className="room-directory__recovery" role="status">
          <p>
            {recovered
              ? 'An unsaved room order is available in this tab.'
              : 'The saved room draft could not be read.'}
          </p>
          {recovered && (
            <button
              type="button"
              onClick={() => {
                const originalCategories = recovered.baselineCategories ?? categoryOrder
                setBaseline(recovered.baseline)
                setDraft(recovered.draft)
                setBaselineCategories(originalCategories)
                setDraftCategories(recovered.draftCategories ?? originalCategories)
                setDraftLanguage(recovered.language)
                setStartedKey(
                  JSON.stringify({
                    incoming: recovered.baseline,
                    categoryOrder: originalCategories,
                    language: recovered.language,
                  }),
                )
                setEditing(true)
                setMessage('Unsaved room order restored.')
                setError('')
              }}
            >
              Restore draft
            </button>
          )}{' '}
          <button type="button" onClick={() => writeStoredDraft(null)}>
            Discard draft
          </button>
        </div>
      )}
      {stored === storageUnavailable && (
        <p role="alert">
          Draft recovery is unavailable in this browser. Keep this page open until your changes are
          saved.
        </p>
      )}
      <div className="room-directory__toolbar">
        {!editing ? (
          <button
            type="button"
            disabled={pendingRecovery}
            onClick={() => {
              setBaseline(displayed)
              setDraft(displayed)
              setBaselineCategories(displayedCategories)
              setDraftCategories(displayedCategories)
              setDraftLanguage(language)
              setStartedKey(incomingKey)
              setEditing(true)
              setMessage('')
              setError('')
            }}
          >
            Reorder rooms and categories
          </button>
        ) : (
          <>
            <button type="button" onClick={save} disabled={!dirty || saving}>
              {saving ? 'Saving…' : 'Save order'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                writeStoredDraft(null)
                setEditing(false)
                setError('')
                setMessage('Changes discarded.')
              }}
            >
              {dirty ? 'Discard changes' : 'Done'}
            </button>
            <span>
              Drag categories or rooms, or use the move controls. Changes are not live until saved.
            </span>
          </>
        )}
      </div>
      <p role="status" aria-live="polite">
        {message}
      </p>
      {error && <p role="alert">{error}</p>}
      {listChanged && !error && (
        <p role="alert">
          The room list changed while you were editing. Your preview is still here; saving may
          require a reload.
        </p>
      )}
      <div className="room-directory__categories">
        {displayedCategories.map((category, categoryIndex) => {
          const categoryRooms = displayed.filter((room) => room.category === category)
          return (
            <section
              key={category}
              className="room-directory__category"
              data-drop={
                dropTarget === `category:${category}:before`
                  ? 'before'
                  : dropTarget === `category:${category}:after`
                    ? 'after'
                    : undefined
              }
              onDragOver={(event) => {
                if (!editing || saving || draggedCategory.current === null) return
                event.preventDefault()
                const bounds = event.currentTarget.getBoundingClientRect()
                const position =
                  event.clientY >= bounds.top + bounds.height / 2 ? 'after' : 'before'
                setDropTarget(`category:${category}:${position}`)
              }}
              onDrop={(event) => {
                if (!editing || saving || draggedCategory.current === null) return
                event.preventDefault()
                event.stopPropagation()
                const bounds = event.currentTarget.getBoundingClientRect()
                const target =
                  categoryIndex + (event.clientY >= bounds.top + bounds.height / 2 ? 1 : 0)
                const source = draftCategories.indexOf(draggedCategory.current)
                placeCategory(draggedCategory.current, target - (source < target ? 1 : 0))
                draggedCategory.current = null
                setDropTarget('')
              }}
            >
              <div className="room-directory__category-heading">
                {editing && (
                  <MoveControl
                    id={`category-move-${category}`}
                    label={`Move ${ROOM_CATEGORY_LABELS[category]} category`}
                    disabled={saving}
                    onDragStart={(event) => {
                      draggedCategory.current = category
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', category)
                    }}
                    onDragEnd={() => {
                      draggedCategory.current = null
                      setDropTarget('')
                    }}
                  >
                    <button
                      type="button"
                      disabled={saving || categoryIndex === 0}
                      onClick={() => {
                        placeCategory(category, categoryIndex - 1)
                        if (categoryIndex === 1)
                          requestAnimationFrame(() =>
                            document.getElementById(`category-move-${category}`)?.focus(),
                          )
                      }}
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      disabled={saving || categoryIndex === displayedCategories.length - 1}
                      onClick={() => {
                        placeCategory(category, categoryIndex + 1)
                        if (categoryIndex === displayedCategories.length - 2)
                          requestAnimationFrame(() =>
                            document.getElementById(`category-move-${category}`)?.focus(),
                          )
                      }}
                    >
                      Move down
                    </button>
                  </MoveControl>
                )}
                <h3>{ROOM_CATEGORY_LABELS[category]}</h3>
              </div>
              {([false, true] as const).map((isRegion) => {
                const sectionRooms = categoryRooms.filter((room) => room.isRegion === isRegion)
                if (!sectionRooms.length && !editing) return null
                return (
                  <div key={String(isRegion)}>
                    <h4>{isRegion ? 'Locations' : 'Rooms'}</h4>
                    <ul
                      className={editing ? 'room-directory__drop-zone' : undefined}
                      data-active={dropTarget === `${category}:${isRegion}` || undefined}
                      onDragOver={(event) => {
                        if (editing && !saving && dragged.current !== null) {
                          event.preventDefault()
                          setDropTarget(`${category}:${isRegion}`)
                        }
                      }}
                      onDrop={(event) => drop(event, category, isRegion, sectionRooms.length)}
                    >
                      {sectionRooms.map((room, index) => (
                        <li
                          key={room.id}
                          onDragOver={(event) => {
                            if (editing && !saving && dragged.current !== null) {
                              event.preventDefault()
                              event.stopPropagation()
                              const bounds = event.currentTarget.getBoundingClientRect()
                              const position =
                                event.clientY >= bounds.top + bounds.height / 2 ? 'after' : 'before'
                              setDropTarget(`${room.id}:${position}`)
                            }
                          }}
                          data-drop={
                            dropTarget === `${room.id}:before`
                              ? 'before'
                              : dropTarget === `${room.id}:after`
                                ? 'after'
                                : undefined
                          }
                          onDrop={(event) => {
                            const bounds = event.currentTarget.getBoundingClientRect()
                            drop(
                              event,
                              category,
                              isRegion,
                              index + (event.clientY >= bounds.top + bounds.height / 2 ? 1 : 0),
                            )
                          }}
                        >
                          {editing ? (
                            <MoveRoomControl
                              room={room}
                              disabled={saving}
                              canMoveUp={index > 0}
                              canMoveDown={index < sectionRooms.length - 1}
                              onDragStart={(event) => {
                                dragged.current = room.id
                                event.dataTransfer.effectAllowed = 'move'
                                event.dataTransfer.setData('text/plain', String(room.id))
                              }}
                              onDragEnd={() => {
                                dragged.current = null
                                setDropTarget('')
                              }}
                              onMoveUp={() => {
                                place(room.id, category, isRegion, index - 1)
                                if (index === 1) focusMoveControl(room.id)
                              }}
                              onMoveDown={() => {
                                place(room.id, category, isRegion, index + 1)
                                if (index === sectionRooms.length - 2) focusMoveControl(room.id)
                              }}
                              onMove={(target, region) => {
                                const count = draft.filter(
                                  (item) =>
                                    item.category === target &&
                                    item.isRegion === region &&
                                    item.id !== room.id,
                                ).length
                                place(room.id, target, region, count)
                                focusMoveControl(room.id)
                              }}
                            />
                          ) : (
                            <Link href={`${adminRoute}/collections/public-rooms/${room.id}`}>
                              {room.name}
                            </Link>
                          )}
                        </li>
                      ))}
                      {editing && sectionRooms.length === 0 && (
                        <li className="room-directory__empty">Drop a room here</li>
                      )}
                    </ul>
                  </div>
                )
              })}
              {!categoryRooms.length && !editing && <p>No rooms in this category.</p>}
            </section>
          )
        })}
      </div>
    </details>
  )
}

function MoveControl({
  id,
  label,
  roomName,
  disabled,
  onDragStart,
  onDragEnd,
  children,
}: {
  id: string
  label: string
  roomName?: string
  disabled: boolean
  onDragStart: (event: DragEvent) => void
  onDragEnd: () => void
  children: ReactNode
}) {
  return (
    <details
      className={`room-directory__move${roomName ? ' room-directory__move--room' : ''}`}
      name="room-directory-moves"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}
    >
      <summary
        id={id}
        className={`room-directory__handle${roomName ? ' room-directory__handle--room' : ''}`}
        aria-label={label}
        aria-disabled={disabled}
        draggable={!disabled}
        title="Drag to reorder or open move options"
        onClick={(event) => {
          if (disabled) event.preventDefault()
        }}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <span className="room-directory__grip" aria-hidden="true">
          ⋮⋮
        </span>
        {roomName && <span>{roomName}</span>}
      </summary>
      <div className="room-directory__move-panel">{children}</div>
    </details>
  )
}

function MoveRoomControl({
  room,
  disabled,
  canMoveUp,
  canMoveDown,
  onDragStart,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  onMove,
}: {
  room: Room
  disabled: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onDragStart: (event: DragEvent) => void
  onDragEnd: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  onMove: (category: RoomCategory, isRegion: boolean) => void
}) {
  const [category, setCategory] = useState(room.category)
  const [isRegion, setIsRegion] = useState(room.isRegion)
  return (
    <MoveControl
      id={`room-move-${room.id}`}
      label={`Move ${room.name} in ${ROOM_CATEGORY_LABELS[room.category]} ${room.isRegion ? 'locations' : 'rooms'}`}
      roomName={room.name}
      disabled={disabled}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <button type="button" disabled={disabled || !canMoveUp} onClick={onMoveUp}>
        Move up
      </button>
      <button type="button" disabled={disabled || !canMoveDown} onClick={onMoveDown}>
        Move down
      </button>
      <label>
        Category
        <select
          value={category}
          disabled={disabled}
          onChange={(event) => {
            const selected = ROOM_CATEGORIES.find((value) => value === event.target.value)
            if (selected) setCategory(selected)
          }}
        >
          {ROOM_CATEGORIES.map((value) => (
            <option key={value} value={value}>
              {ROOM_CATEGORY_LABELS[value]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Section
        <select
          value={isRegion ? 'locations' : 'rooms'}
          disabled={disabled}
          onChange={(event) => setIsRegion(event.target.value === 'locations')}
        >
          <option value="rooms">Rooms</option>
          <option value="locations">Locations</option>
        </select>
      </label>
      <button type="button" disabled={disabled} onClick={() => onMove(category, isRegion)}>
        Move to end
      </button>
    </MoveControl>
  )
}
