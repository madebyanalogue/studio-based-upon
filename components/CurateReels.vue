<template>
  <section
    ref="showcaseEl"
    class="showcase"
    :class="{
      'showcase--arrived': arrived,
      'showcase--meta': metaReady,
      'showcase--page-clip': pageClipping,
      'showcase--restructuring': columnMotion,
      'showcase--surrendering': surrendering,
      'showcase--duo': columnCount === 2,
    }"
    :style="{
      '--showcase-slots': Math.max(columnCount, 1),
      '--showcase-bottom-inset': `${SHOWCASE_BOTTOM_INSET_PX}px`,
    }"
    aria-label="Pairings"
    data-lenis-prevent
    :data-cursor-label="exploreCursorLabel || undefined"
    @pointerenter="noteShowcasePointer"
    @pointermove="noteShowcasePointer"
    @pointerleave="clearShowcasePointer"
  >
    <div class="showcase__columns">
      <div
        v-for="(column, slotIndex) in columns"
        :key="column.instanceId"
        class="showcase__column-wrap"
        :class="{
          'showcase__column-wrap--pending': pendingColumns[column.instanceId],
          'showcase__column-wrap--held': column.locked || isUploadColumn(column),
        }"
      >
      <div
        class="showcase__column-shell"
        :class="{
          'showcase__column-shell--pending': pendingColumns[column.instanceId],
          'showcase__column-shell--quiet': quietColumns[column.instanceId],
        }"
        :data-column-id="column.instanceId"
        :data-cursor-label="scrollCursorLabel(column)"
        @pointerenter="onColumnPointerEnter"
        @pointermove="syncColumnHot"
        @pointerleave="onColumnPointerLeave"
      >
        <div class="showcase__slot" aria-hidden="true" />
        <div
          :ref="(el) => setColumnRef(column.instanceId, el)"
          class="showcase__column"
          :class="{
            'showcase__column--settled': settledIndexes[slotIndex] != null,
            'showcase__column--instant': instantDim[slotIndex],
            'showcase__column--surrender-dim': surrenderDim[slotIndex],
            'showcase__column--locked': column.locked,
            'showcase__column--single': column.single,
          }"
          data-lenis-prevent
        >
          <div
            class="showcase__track"
            :ref="(el) => setTrackRef(column.instanceId, el)"
          >
            <button
              v-for="cell in loopedCells(slotIndex, column)"
              :key="cell.renderKey"
              type="button"
              class="showcase__cell"
              :class="{
                'showcase__cell--active':
                  settledIndexes[slotIndex] === cell.logicalIndex,
              }"
              :data-cell-key="cell.cellKey"
              :data-image-id="cell.image.id"
              :data-logical-index="cell.logicalIndex"
              :data-loop-copy="cell.copyIndex"
              :aria-label="`${column.title} — image ${cell.logicalIndex + 1}`"
              @click="onSelect(column, cell.logicalIndex, $event)"
            >
              <img
                v-if="shouldLoadImage(slotIndex, cell.logicalIndex)"
                :ref="(el) => bindShowcaseImg(el, slotIndex, cell.image.id)"
                class="showcase__img"
                :class="{
                  'showcase__img--in': isImageRevealed(slotIndex, cell.image.id),
                }"
                :src="cell.image.src"
                :alt="column.title"
                :fetchpriority="
                  isSelectedImage(slotIndex, cell.logicalIndex) ? 'high' : 'low'
                "
                :loading="
                  isSelectedImage(slotIndex, cell.logicalIndex) ? 'eager' : 'lazy'
                "
                decoding="async"
                draggable="false"
                @load="onShowcaseImgLoad(slotIndex, cell.image.id)"
                @error="onShowcaseImgLoad(slotIndex, cell.image.id)"
              />
            </button>
          </div>
        </div>

        <div class="showcase__remove-zone">
          <button
            v-if="!isUploadColumn(column)"
            type="button"
            class="showcase__lock"
            :class="{ 'showcase__lock--on': column.locked }"
            :aria-label="column.locked ? `Unlock ${column.title} column` : `Lock ${column.title} column`"
            :aria-pressed="column.locked ? 'true' : 'false'"
            @click.stop="toggleColumnLock(slotIndex)"
          >
            <span class="showcase__lock-circle" aria-hidden="true">
              <svg
                v-if="column.locked"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              <svg
                v-else
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 7.5-2" />
              </svg>
            </span>
            <span class="showcase__tooltip showcase__tooltip--above interface" aria-hidden="true">
              {{ column.locked ? 'Unlock' : 'Lock' }}
            </span>
          </button>
          <button
            v-if="canRemoveColumn"
            type="button"
            class="showcase__remove"
            :aria-label="`Remove ${column.title} column`"
            @click.stop="removeColumn(slotIndex)"
          >
            <span class="showcase__remove-circle" aria-hidden="true">
              <span class="showcase__remove-minus" />
            </span>
            <span class="showcase__tooltip showcase__tooltip--above interface" aria-hidden="true">Remove column</span>
          </button>
        </div>
      </div>
      <div
        class="showcase__column-meta"
        :class="{ 'showcase__column-meta--out': leavingColumns[column.instanceId] }"
      >
        <p class="showcase__column-title interface">{{ column.title }}</p>
        <p
          v-if="settledProductName(slotIndex)"
          class="showcase__column-product interface"
        >{{ settledProductName(slotIndex) }}</p>
      </div>
      </div>

      <div class="showcase__adder" data-cursor="default">
        <button
          v-if="canAddColumn"
          type="button"
          class="showcase__add"
          aria-label="Add column"
          @click="addColumn"
        >
          <span class="showcase__add-icon" aria-hidden="true">
            <span class="showcase__add-arm showcase__add-arm--h" />
            <span class="showcase__add-arm showcase__add-arm--v" />
          </span>
          <span class="showcase__tooltip interface" aria-hidden="true">Add column</span>
        </button>

        <label
          class="showcase__upload"
          :class="{ 'showcase__upload--disabled': !canAddColumn }"
          :aria-label="canAddColumn ? 'Upload image' : 'Upload image (column limit reached)'"
          :aria-disabled="!canAddColumn ? 'true' : undefined"
        >
          <input
            ref="fileInputRef"
            type="file"
            class="showcase__upload-input"
            accept="image/*"
            :disabled="!canAddColumn"
            @change="onUploadChange"
          />
          <span class="showcase__upload-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M12 16V5" />
              <path d="M8 9l4-4 4 4" />
              <path d="M5 19h14" />
            </svg>
          </span>
          <span class="showcase__tooltip interface" aria-hidden="true">Upload</span>
        </label>

        <div v-if="COLOUR_WASH_ENABLED" ref="colourToolRef" class="showcase__colour-tool">
          <button
            type="button"
            class="showcase__ctrl"
            :class="{ 'showcase__ctrl--colour-active': Boolean(washColour) }"
            :aria-label="washColour ? 'Change colour wash' : 'Add colour wash'"
            :aria-expanded="colourPickerOpen"
            :aria-pressed="Boolean(washColour)"
            @click="toggleColourPicker"
          >
            <span class="showcase__ctrl-icon" aria-hidden="true">
              <svg
                class="showcase__colour-icon"
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                stroke-width="1"
              >
                <circle cx="9" cy="10" r="5.2" />
                <circle cx="15" cy="10" r="5.2" />
                <circle cx="12" cy="14.8" r="5.2" />
              </svg>
              <span
                v-if="washColour"
                class="showcase__colour-dot"
                :style="{ background: washColour }"
              />
            </span>
            <span class="showcase__tooltip interface" aria-hidden="true">Colour wash</span>
          </button>

          <div
            v-if="colourPickerOpen"
            class="showcase__colour-popover"
            role="dialog"
            aria-label="Colour wash"
          >
            <div
              ref="spectrumEl"
              class="showcase__spectrum"
              :style="{ '--spectrum-hue': `${spectrumHue}` }"
              @pointerdown="onSpectrumPointerDown"
            >
              <span
                class="showcase__spectrum-thumb"
                :style="{
                  left: `${spectrumSat * 100}%`,
                  top: `${(1 - spectrumVal) * 100}%`,
                }"
              />
            </div>
            <label class="showcase__hue">
              <span class="visually-hidden">Hue</span>
              <input
                v-model.number="spectrumHue"
                class="showcase__hue-input"
                type="range"
                min="0"
                max="360"
                step="1"
                aria-label="Hue"
              />
            </label>
            <div class="showcase__colour-row">
              <span
                class="showcase__colour-preview"
                :style="{ background: spectrumHex }"
                aria-hidden="true"
              />
              <input
                v-model="hexDraft"
                class="showcase__colour-hex interface"
                type="text"
                spellcheck="false"
                autocomplete="off"
                maxlength="7"
                aria-label="Hex colour"
                @focus="onHexFocus"
                @input="onHexInput"
                @blur="commitHexDraft"
                @keydown.enter.prevent="commitHexDraft"
              />
              <button
                type="button"
                class="showcase__colour-clear interface"
                :disabled="!washColour"
                @click="clearWashColour"
              >
                Remove
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="showcase__ctrl"
          aria-label="Add all to collection"
          :disabled="!columnCount"
          @click="saveSelection"
        >
          <span class="showcase__ctrl-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </span>
          <span class="showcase__tooltip interface" aria-hidden="true">Add all to collection</span>
        </button>

        <button
          type="button"
          class="showcase__ctrl showcase__ctrl--send"
          aria-label="Send this selection to Based Upon"
          :disabled="!columnCount"
          @click="sendEnquiry"
        >
          <span class="showcase__ctrl-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 2L11 13" />
              <path d="M22 2L15 22l-4-9-9-4 20-7z" />
            </svg>
          </span>
          <span class="showcase__tooltip interface" aria-hidden="true">Send this selection to Based Upon</span>
        </button>
      </div>
      </div>

    <div
      v-if="COLOUR_WASH_ENABLED && washColour"
      class="showcase__wash"
      :style="{ background: washColour }"
      aria-hidden="true"
    />

    <div
      class="showcase__onboard"
      :class="{
        'showcase__onboard--ready': onboardReady,
        'showcase__onboard--gone': onboardGone,
      }"
      aria-hidden="true"
    >
      <DissolveText
        v-if="onboardReady && !onboardGone"
        ref="onboardText"
        class="showcase__onboard-text"
        fit="lines"
        interactive
        :fall-room="false"
        :lines="ONBOARD_LINES"
        @clear="onOnboardClear"
      />
    </div>
    <div class="showcase__mode">
      <button
        type="button"
        class="showcase__surrender interface"
        data-cursor="default"
        :disabled="!columnCount"
        @click="surrenderColumns"
      >
        Surrender
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import Lenis from 'lenis'
import { productGalleryFrames, uniqueImageUrls } from '~/composables/productImages'
import { bucketItemId, type BucketItem } from '~/composables/useBucket'
import { imageAssetKey, IMAGE_WIDTH, withImageWidth } from '~/composables/useSanityImage'
import {
  demoShowcaseBuckets,
  SHOWCASE_DEFAULT_COLUMNS,
  SHOWCASE_MAX_COLUMNS,
  SHOWCASE_SLOT_COUNT,
  type ShowcaseBucket,
  type ShowcaseBucketImage,
} from '~/composables/useShowcaseCatalog'

type ShowcaseColumn = {
  instanceId: string
  productId: string
  bucketId?: string
  title: string
  slug?: string
  images: ShowcaseBucketImage[]
  /** When true, Surrender leaves this column alone. */
  locked?: boolean
  /** One cell, no repeated reel. Uploads stay a single image. */
  single?: boolean
  /** Local object URL to revoke when the column is removed. */
  objectUrl?: string
}

const MAX_COLUMNS = SHOWCASE_MAX_COLUMNS
const DEFAULT_COLUMNS = SHOWCASE_DEFAULT_COLUMNS
const SNAP_IDLE_MS = 40
const SNAP_DURATION = 0.32
const SURRENDER_DURATION = 1.15
/** Don't snap while a flick is still carrying the column. */
const VELOCITY_SNAP_THRESHOLD = 0.8
/** Must match `--showcase-aspect` (width / height). */
const ASPECT = 0.8
/** Colour wash control — hidden for now. */
const COLOUR_WASH_ENABLED = false
/** Triple-copy track so each column can scroll forever. */
const LOOP_COPIES = 3
const LOOP_MIDDLE = 1
/** Shared floor for Surrender + column lock/minus controls. */
const SHOWCASE_BOTTOM_INSET_PX = 60
const CTRL_SIZE_PX = 44

/** power3.inOut — Surrender. Snap uses power3.out so it grabs immediately. */
const power3InOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const power3Out = (t: number) => 1 - Math.pow(1 - t, 3)
const surrenderEasing = power3InOut
/** Page enter/leave: wipe each column open, then shut, before the route changes. */
const PAGE_CLIP_IN_S = 0.95
const PAGE_CLIP_OUT_S = 0.85
const PAGE_CLIP_STAGGER_S = 0.08
/** Column add/remove: clip the cell, then the width ease that redistributes the row. */
const COLUMN_CLIP_S = 0.6
const COLUMN_WIDTH_S = 0.52
const CLIP_HIDDEN = 'inset(100% 0% 0% 0%)'
const CLIP_VISIBLE = 'inset(0% 0% 0% 0%)'

/** Lenis internals used to wrap the loop without killing flick velocity. */
type LenisLoopInternals = Lenis & {
  animatedScroll: number
  targetScroll: number
  setScroll: (scroll: number) => void
  preventNextNativeScrollEvent: () => void
  animate: { from: number; to: number; value: number }
}

type LoopedCell = {
  image: ShowcaseBucketImage
  logicalIndex: number
  copyIndex: number
  renderKey: string
  cellKey: string
}

const loopedCells = (slotIndex: number, column: ShowcaseColumn): LoopedCell[] => {
  const images = column.images
  if (!images.length) return []
  const copies = column.single ? 1 : LOOP_COPIES
  const out: LoopedCell[] = []
  for (let copy = 0; copy < copies; copy += 1) {
    for (let i = 0; i < images.length; i += 1) {
      const image = images[i]!
      out.push({
        image,
        logicalIndex: i,
        copyIndex: copy,
        renderKey: `${column.instanceId}:${copy}:${image.id}:${i}`,
        cellKey: `${slotIndex}:${copy}:${image.id}`,
      })
    }
  }
  return out
}

const createColumnLenis = (wrapper: HTMLElement, content: HTMLElement) =>
  new Lenis({
    wrapper,
    content,
    orientation: 'vertical',
    gestureOrientation: 'vertical',
    smoothWheel: true,
    syncTouch: true,
    // Lower lerp = longer coast / smoother flick (Lenis default ~0.075).
    syncTouchLerp: 0.055,
    touchInertiaExponent: 2.05,
    touchMultiplier: 1.55,
    wheelMultiplier: 1.4,
    // Lerp-only wheel (no duration) so successive wheel ticks keep momentum.
    lerp: 0.07,
    overscroll: false,
  })

const props = defineProps<{
  buckets?: ShowcaseBucket[]
}>()

const { open, returnImage } = useProductOverlay()
const { openFromBucket } = useEnquiryForm()
const { addItem } = useBucket()
const { fetchProduct } = useProductCatalog()
const { imageUrl } = useSanityImage()

const columns = ref<ShowcaseColumn[]>([])
/** False until the opening layout is in place and the showcase can fade in. */
const arrived = ref(false)
/** Column titles wait until the entrance wipe has finished, then fade in together. */
const metaReady = ref(false)
const ONBOARD_LINES = ['Materials in combination']
const onboardReady = ref(false)
const onboardGone = ref(false)
const onboardText = ref<{ scatter: (force?: number) => void } | null>(null)
const onOnboardClear = () => {
  onboardGone.value = true
}
const washOnboard = (delta: number) => {
  if (!onboardReady.value || onboardGone.value) return
  onboardText.value?.scatter(Math.abs(delta) / 90)
}
const revealOnboard = () => {
  if (!onboardGone.value) onboardReady.value = true
}
const pageClipping = ref(false)
/** True while a column is fading and its width is easing open or closed. */
const columnMotion = ref(false)
/** First paint of a new column: width 0 and content hidden, before GSAP takes over. */
const pendingColumns = ref<Record<string, true>>({})
/** Columns whose title and product name are fading out on remove. */
const leavingColumns = ref<Record<string, true>>({})
/** Hold image fades off until the column itself fades in. */
const quietColumns = ref<Record<string, true>>({})
const showcaseEl = ref<HTMLElement | null>(null)
let arrivalPlayed = false
let arrivalAnimating = false
let motionReady = false
const activeKeys = ref<(string | null)[]>(Array.from({ length: MAX_COLUMNS }, () => null))
/** Settled image index per column — drives fade; null = scrolling / unsettled. */
const settledIndexes = ref<(number | null)[]>(
  Array.from({ length: MAX_COLUMNS }, () => null),
)
const spacerPads = ref<number[]>(Array.from({ length: MAX_COLUMNS }, () => 0))
const instantDim = ref<boolean[]>(Array.from({ length: MAX_COLUMNS }, () => false))
/** Slower post-settle fade after Surrender only. */
const surrenderDim = ref<boolean[]>(Array.from({ length: MAX_COLUMNS }, () => false))
/** Clips every reel to its slot while Surrender is scrolling. */
const surrendering = ref(false)
const settledProductName = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  const index = settledIndexes.value[slotIndex]
  if (!column || index == null) return ''
  return column.images[index]?.productTitle || ''
}
let surrenderMotion = 0

const finishSurrenderClip = () => {
  surrenderMotion = Math.max(0, surrenderMotion - 1)
  if (surrenderMotion > 0) return
  // Dim while still clipped, then unclip so neighbors never flash.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      surrendering.value = false
      showcaseEl.value?.classList.remove('showcase--surrendering')
    })
  })
}
/** Top edge of the flex zone under the selected cell (px from shell top). */
const removeZoneTops = ref<number[]>(Array.from({ length: MAX_COLUMNS }, () => 0))
const fileInputRef = ref<HTMLInputElement | null>(null)
const colourToolRef = ref<HTMLElement | null>(null)
const spectrumEl = ref<HTMLElement | null>(null)
const colourPickerOpen = ref(false)
const washColour = ref<string | null>(null)
const spectrumHue = ref(28)
const spectrumSat = ref(0.55)
const spectrumVal = ref(0.72)
/** Image keys that have finished loading and may fade in. */
const revealedImages = ref<Record<string, true>>({})
/** After the initial selected images load, unlock every other reel image. */
const restLoadsAllowed = ref(false)

const columnCount = computed(() => columns.value.length)
const MIN_COLUMNS = 2
const canAddColumn = computed(() => columnCount.value < MAX_COLUMNS)
const canRemoveColumn = computed(() => columnCount.value > MIN_COLUMNS)

const columnEls: (HTMLElement | null)[] = Array.from({ length: MAX_COLUMNS }, () => null)
const trackEls: (HTMLElement | null)[] = Array.from({ length: MAX_COLUMNS }, () => null)
/** Identity maps — index-based refs race during keyed add/remove and wipe live nodes. */
const columnElById = new Map<string, HTMLElement>()
const trackElById = new Map<string, HTMLElement>()
const columnPrimed: boolean[] = Array.from({ length: MAX_COLUMNS }, () => false)
const snapTimers: number[] = Array.from({ length: MAX_COLUMNS }, () => 0)
const lenisBySlot: (Lenis | null)[] = Array.from({ length: MAX_COLUMNS }, () => null)
const snappingSlot: boolean[] = Array.from({ length: MAX_COLUMNS }, () => false)
const lockSnapPending: boolean[] = Array.from({ length: MAX_COLUMNS }, () => false)
const settleLockUntil: number[] = Array.from({ length: MAX_COLUMNS }, () => 0)
/** Last wheel/touch on this column — used to ignore cross-column Lenis noise. */
const lastUserIntentAt: number[] = Array.from({ length: MAX_COLUMNS }, () => 0)
const toolReturnTimers: number[] = Array.from({ length: MAX_COLUMNS }, () => 0)
const TOOL_RETURN_MS = 1000
const intentAbort: (AbortController | null)[] = Array.from(
  { length: MAX_COLUMNS },
  () => null,
)

let instanceSeq = 0
/** Advances on every bucket-sourced add; wrap around the pool. Never rewinds on remove. */
let nextBucketCursor = 0
let rafId = 0
let resizeObserver: ResizeObserver | null = null
let layoutSilenceDepth = 0
/** Blocks nested onColumnScroll while a scroll handler is already running. */
let scrollHandlerDepth = 0
/** Blocks ResizeObserver realign while add/remove restores selections. */
let structuralLayoutDepth = 0
/** Bumps on each structural restore so stale async passes abort. */
let layoutGeneration = 0
/** Wrapper element each Lenis instance is bound to (detect slot remaps). */
const lenisHostEls: (HTMLElement | null)[] = Array.from(
  { length: MAX_COLUMNS },
  () => null,
)
/** Base floor for “near scroll end” — ends often miss true centre by more than a few px. */
const END_SNAP_PX = 48
const SETTLE_LOCK_MS = 320
/** Scroll without recent intent on this column is treated as layout noise. */
const USER_INTENT_MS = 650
/** Only skip the snap animation when already on the target (not the wide end-pin tolerance). */
const SNAP_DONE_PX = 2

/** Wider end tolerance (~½ cell) so first/last still pin when slightly off-centre. */
const endSnapTolerance = (slotIndex: number) => {
  const el = columnEls[slotIndex]
  const cell = el?.querySelector<HTMLElement>('.showcase__cell')
  const cellHeight =
    cell?.offsetHeight || (el ? el.clientWidth / ASPECT : 120)
  return Math.max(END_SNAP_PX, cellHeight * 0.5)
}

const withLayoutSilence = (run: () => void) => {
  layoutSilenceDepth += 1
  try {
    run()
  } finally {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        layoutSilenceDepth = Math.max(0, layoutSilenceDepth - 1)
      })
    })
  }
}

/** Sync silence for Lenis resize/scrollTo so they can't re-enter onColumnScroll. */
const withScrollSuppressed = (run: () => void) => {
  layoutSilenceDepth += 1
  try {
    run()
  } finally {
    layoutSilenceDepth = Math.max(0, layoutSilenceDepth - 1)
  }
}

const bucketPool = computed(() => {
  const fromProps = (props.buckets || []).filter((bucket) => bucket.images?.length)
  if (fromProps.length) return fromProps
  return demoShowcaseBuckets(Math.max(SHOWCASE_MAX_COLUMNS, MAX_COLUMNS))
})

const cellKey = (slotIndex: number, id: string) => `${slotIndex}:${id}`

const imageRevealKey = (slotIndex: number, id: string) => `${slotIndex}:${id}`

const middleCopy = (slotIndex: number) =>
  columns.value[slotIndex]?.single ? 0 : LOOP_MIDDLE

const queryMiddleCell = (
  slotIndex: number,
  opts: { imageId?: string; logicalIndex?: number },
) => {
  const el = columnEls[slotIndex]
  if (!el) return null
  const copy = middleCopy(slotIndex)
  if (opts.imageId) {
    return el.querySelector<HTMLElement>(
      `.showcase__cell[data-loop-copy="${copy}"][data-image-id="${CSS.escape(opts.imageId)}"]`,
    )
  }
  if (opts.logicalIndex != null) {
    return el.querySelector<HTMLElement>(
      `.showcase__cell[data-loop-copy="${copy}"][data-logical-index="${opts.logicalIndex}"]`,
    )
  }
  return el.querySelector<HTMLElement>(
    `.showcase__cell[data-loop-copy="${copy}"]`,
  )
}

const loopPeriodHeight = (slotIndex: number) => {
  const el = columnEls[slotIndex]
  const count = columns.value[slotIndex]?.images.length || 0
  if (!el || !count) return 0
  // offsetHeight * count drops the fractional pixels aspect-ratio accumulates,
  // so the repeat distance is short of the next copy and wrap fires early.
  if (!columns.value[slotIndex]?.single) {
    const from = el.querySelector<HTMLElement>(
      '.showcase__cell[data-loop-copy="0"][data-logical-index="0"]',
    )
    const to = el.querySelector<HTMLElement>(
      '.showcase__cell[data-loop-copy="1"][data-logical-index="0"]',
    )
    if (from && to) {
      const period = to.offsetTop - from.offsetTop
      if (period > 1) return period
    }
  }
  const cell = el.querySelector<HTMLElement>('.showcase__cell')
  const cellH = cell?.offsetHeight || el.clientWidth / ASPECT
  return cellH * count
}

/** Keep scroll inside the middle copy band so the track never hits a hard end. */
const wrapLoopScroll = (slotIndex: number) => {
  if (columns.value[slotIndex]?.single) return false
  const period = loopPeriodHeight(slotIndex)
  if (period <= 1) return false

  const lenis = lenisBySlot[slotIndex] as LenisLoopInternals | null
  const el = columnEls[slotIndex]
  if (!el) return false

  // Prefer Lenis animated position so wrap stays in sync with in-flight flick.
  // Band on the viewport centre, not scrollTop. A centred cell is shorter than
  // the column, so its scrollTop sits before the copy while the image is still
  // the middle one — wrapping that jumps a full set and the snap returns home.
  const scroll = lenis?.animatedScroll ?? currentScroll(slotIndex)
  const viewMid = el.clientHeight / 2
  let nextCenter = scroll + viewMid
  while (nextCenter < period) nextCenter += period
  while (nextCenter >= period * 2) nextCenter -= period
  const delta = nextCenter - (scroll + viewMid)
  if (Math.abs(delta) < 0.5) return false

  withScrollSuppressed(() => {
    if (lenis) {
      // Shift the live animation window — do NOT scrollTo(immediate) (that resets velocity).
      lenis.animatedScroll += delta
      lenis.targetScroll += delta
      if (lenis.animate) {
        lenis.animate.from += delta
        lenis.animate.to += delta
        lenis.animate.value += delta
      }
      lenis.setScroll(lenis.animatedScroll)
      lenis.preventNextNativeScrollEvent()
    } else {
      el.scrollTop = scroll + delta
    }
  })
  return true
}

const isImageRevealed = (slotIndex: number, id: string) =>
  Boolean(revealedImages.value[imageRevealKey(slotIndex, id)])

const selectedIndexForSlot = (slotIndex: number) => {
  const settled = settledIndexes.value[slotIndex]
  if (settled != null) return settled

  const key = activeKeys.value[slotIndex]
  const fromKey = imageIdFromActiveKey(slotIndex, key)
  if (fromKey) {
    const idx =
      columns.value[slotIndex]?.images.findIndex((image) => image.id === fromKey) ?? -1
    if (idx >= 0) return idx
  }
  return 0
}

const isSelectedImage = (slotIndex: number, imageIndex: number) =>
  selectedIndexForSlot(slotIndex) === imageIndex

/** Selected / active images always load; the rest wait until heroes are ready. */
const shouldLoadImage = (slotIndex: number, imageIndex: number) => {
  if (restLoadsAllowed.value) return true
  if (isSelectedImage(slotIndex, imageIndex)) return true
  const image = columns.value[slotIndex]?.images[imageIndex]
  if (image && activeKeys.value[slotIndex] === cellKey(slotIndex, image.id)) {
    return true
  }
  return false
}

const markImageRevealed = (slotIndex: number, id: string) => {
  const key = imageRevealKey(slotIndex, id)
  if (revealedImages.value[key]) return
  revealedImages.value = { ...revealedImages.value, [key]: true }
  maybeUnlockRestLoads()
}

const maybeUnlockRestLoads = () => {
  if (restLoadsAllowed.value) return
  if (!columns.value.length) return

  const heroesReady = columns.value.every((column, slotIndex) => {
    const imageIndex = selectedIndexForSlot(slotIndex)
    const image = column.images[imageIndex]
    if (!image) return true
    return isImageRevealed(slotIndex, image.id)
  })

  if (heroesReady) restLoadsAllowed.value = true
}

const onShowcaseImgLoad = (slotIndex: number, id: string) => {
  markImageRevealed(slotIndex, id)
}

/** Cached images often skip @load — catch complete elements on bind. */
const bindShowcaseImg = (el: unknown, slotIndex: number, id: string) => {
  if (!(el instanceof HTMLImageElement)) return
  if (el.complete && el.naturalWidth > 0) {
    markImageRevealed(slotIndex, id)
  }
}

const resetImageRevealState = () => {
  revealedImages.value = {}
  restLoadsAllowed.value = false
}

const imageIdFromActiveKey = (slotIndex: number, key: string | null) => {
  if (!key) return null
  const parts = key.split(':')
  if (parts[0] !== String(slotIndex) || parts.length < 2) {
    const colon = key.indexOf(':')
    return colon >= 0 ? key.slice(colon + 1) : key
  }
  // Physical loop key: slot:copy:id — or canonical slot:id
  if (parts.length >= 3 && /^\d+$/.test(parts[1] || '')) {
    return parts.slice(2).join(':')
  }
  return parts.slice(1).join(':')
}

const captureActiveImageIds = () =>
  columns.value.map((column, index) => {
    // Visual centre is source of truth — settled can lag while leave-tol holds an old index.
    const centeredId = imageIdFromActiveKey(index, findCenteredKey(index))
    if (centeredId) return centeredId
    const settled = settledIndexes.value[index]
    if (settled != null && column.images[settled]) {
      return column.images[settled]!.id
    }
    const fromKey = imageIdFromActiveKey(index, activeKeys.value[index])
    if (fromKey) return fromKey
    return column.images[0]?.id ?? null
  })

const applyActiveImageIds = (activeImageIds: (string | null)[]) => {
  const nextActive = activeKeys.value.slice()
  const nextSettled = settledIndexes.value.slice()
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    if (i >= columns.value.length) {
      nextActive[i] = null
      nextSettled[i] = null
      continue
    }
    const fallback = columns.value[i]?.images[0]?.id ?? null
    const id = activeImageIds[i] || fallback
    nextActive[i] = id ? cellKey(i, id) : null
    const idx = id
      ? columns.value[i]?.images.findIndex((image) => image.id === id) ?? -1
      : -1
    nextSettled[i] = idx >= 0 ? idx : id ? 0 : null
    columnPrimed[i] = true
  }
  activeKeys.value = nextActive
  settledIndexes.value = nextSettled
}

const shuffleImages = (images: ShowcaseBucketImage[]) => {
  const next = images.map((image) => ({ ...image }))
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = next[i]!
    next[i] = next[j]!
    next[j] = tmp
  }
  return next
}

const createColumnFromBucket = (bucket: ShowcaseBucket): ShowcaseColumn | null => {
  if (!bucket.images?.length) return null
  instanceSeq += 1
  const productId =
    bucket.productId || bucket.id || `bucket-${bucket.column || instanceSeq}`
  return {
    instanceId: `col-${instanceSeq}-${bucket.id || productId}`,
    productId,
    bucketId: bucket.id,
    title: bucket.title || `Column ${columns.value.length + 1}`,
    slug: bucket.slug,
    // Randomise reel order each time a bucket is loaded into a column.
    images: shuffleImages(bucket.images),
  }
}

const isUploadColumn = (column: ShowcaseColumn) =>
  Boolean(column.objectUrl) ||
  column.instanceId.startsWith('upload-') ||
  column.productId.startsWith('upload-')

const createUploadColumn = (file: File, src: string): ShowcaseColumn => {
  instanceSeq += 1
  const name = file.name.replace(/\.[^.]+$/, '') || 'Upload'
  return {
    instanceId: `upload-${instanceSeq}`,
    productId: `upload-${instanceSeq}`,
    title: name,
    images: [
      {
        id: `upload-img-${instanceSeq}`,
        src,
        title: name,
        productTitle: name,
      },
    ],
    single: true,
    objectUrl: src,
  }
}

const pickNextBucket = (): ShowcaseBucket | null => {
  const pool = bucketPool.value.filter(
    (bucket) => bucket.images?.length && bucket.id,
  )
  if (!pool.length) {
    // No CMS pool — mint a unique demo reel.
    instanceSeq += 1
    const demo = demoShowcaseBuckets(MAX_COLUMNS)
    const fallback = demo[(columns.value.length + instanceSeq) % demo.length]
    if (!fallback) return null
    return {
      ...fallback,
      id: `demo-extra-${instanceSeq}`,
      productId: `demo-extra-${instanceSeq}`,
      title: `Column ${columns.value.length + 1}`,
      column: columns.value.length + 1,
      images: fallback.images.map((image, i) => ({
        ...image,
        id: `${image.id}-x${instanceSeq}-${i}`,
      })),
    }
  }

  const bucket = pool[nextBucketCursor % pool.length]!
  nextBucketCursor += 1
  return bucket
}

const spacerStyle = (slotIndex: number) => ({
  height: `${spacerPads.value[slotIndex] ?? 0}px`,
})

/** Column controls sit in CSS between centre and Surrender — no per-cell tracking. */
const updateRemoveZone = (_slotIndex: number) => {}

const updateAllRemoveZones = () => {}

const measureSpacerPads = () => {
  // Infinite loop columns centre via the middle copy — spacers stay at 0.
  const prev = spacerPads.value
  const next = Array.from({ length: MAX_COLUMNS }, () => 0)
  const changed = next.some((pad, i) => pad !== (prev[i] ?? 0))
  if (changed) spacerPads.value = next
  return changed
}

/** Flush spacer DOM + Lenis limits after column-width changes. */
const refreshColumnMetrics = async () => {
  measureSpacerPads()
  await nextTick()
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })
  measureSpacerPads()
  await nextTick()
  withScrollSuppressed(() => {
    for (let i = 0; i < columns.value.length; i += 1) {
      lenisBySlot[i]?.resize()
    }
  })
}

/** Wait until flex column widths stop changing after add/remove. */
const waitForStableColumnLayout = async () => {
  let last = ''
  for (let attempt = 0; attempt < 12; attempt += 1) {
    await nextTick()
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve())
    })
    const sig = columns.value
      .map((_, i) => String(columnEls[i]?.clientWidth ?? 0))
      .join('x')
    const ready =
      sig === last &&
      sig.length > 0 &&
      !sig.split('x').every((width) => width === '0')
    if (ready) return
    last = sig
  }
}

const realignAllSlotsToActive = (imageIds?: (string | null)[]) => {
  for (let i = 0; i < columns.value.length; i += 1) {
    if (imageIds) {
      restoreSlotToImageId(i, imageIds[i] ?? null)
    } else {
      realignSlotToActive(i)
    }
    updateRemoveZone(i)
  }
}

const setColumnRef = (instanceId: string, el: unknown) => {
  if (el instanceof HTMLElement) columnElById.set(instanceId, el)
  else columnElById.delete(instanceId)
  syncSlotElsFromIds()
}

const setTrackRef = (instanceId: string, el: unknown) => {
  if (el instanceof HTMLElement) trackElById.set(instanceId, el)
  else trackElById.delete(instanceId)
  syncSlotElsFromIds()
}

/** Rebuild positional el arrays from identity maps after every keyed list change. */
const syncSlotElsFromIds = () => {
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    const id = columns.value[i]?.instanceId
    columnEls[i] = id ? columnElById.get(id) ?? null : null
    trackEls[i] = id ? trackElById.get(id) ?? null : null
  }
}

const clearSnapTimer = (slotIndex: number) => {
  window.clearTimeout(snapTimers[slotIndex])
  snapTimers[slotIndex] = 0
}

const clearSlotMotion = (slotIndex: number) => {
  clearSnapTimer(slotIndex)
  intentAbort[slotIndex]?.abort()
  intentAbort[slotIndex] = null
  lenisBySlot[slotIndex]?.destroy()
  lenisBySlot[slotIndex] = null
  // Leave columnEls/trackEls to Vue ref callbacks — nulling them races remount.
  columnPrimed[slotIndex] = false
  snappingSlot[slotIndex] = false

  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = null
  activeKeys.value = nextActive

  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = null
  settledIndexes.value = nextSettled

  const nextPads = spacerPads.value.slice()
  nextPads[slotIndex] = 0
  spacerPads.value = nextPads

  const nextInstant = instantDim.value.slice()
  nextInstant[slotIndex] = false
  instantDim.value = nextInstant

  const nextSurrender = surrenderDim.value.slice()
  nextSurrender[slotIndex] = false
  surrenderDim.value = nextSurrender

  const nextZones = removeZoneTops.value.slice()
  nextZones[slotIndex] = 0
  removeZoneTops.value = nextZones

  settleLockUntil[slotIndex] = 0
  lastUserIntentAt[slotIndex] = 0
}

const findCenteredCell = (slotIndex: number): HTMLElement | null => {
  const el = columnEls[slotIndex]
  if (!el) return null

  const cells = Array.from(el.querySelectorAll<HTMLElement>('.showcase__cell'))
  if (!cells.length) return null

  const { min, max } = scrollLimits(slotIndex)
  const current = currentScroll(slotIndex)

  let best: HTMLElement | null = null
  let bestDist = Infinity

  for (const cell of cells) {
    const raw = rawCenterScrollForCell(slotIndex, cell)
    const clamped = Math.min(max, Math.max(min, raw))
    const dist = Math.abs(clamped - current)
    if (dist < bestDist) {
      bestDist = dist
      best = cell
    }
  }

  return best
}

const findCenteredKey = (slotIndex: number) => {
  const cell = findCenteredCell(slotIndex)
  if (!cell) return null
  const imageId = cell.dataset.imageId
  return imageId ? cellKey(slotIndex, imageId) : null
}

const scrollLimits = (slotIndex: number) => {
  const el = columnEls[slotIndex]
  if (!el) return { min: 0, max: 0 }
  // Live DOM only — stale lenis.limit after add/remove breaks snap targets.
  return { min: 0, max: Math.max(0, el.scrollHeight - el.clientHeight) }
}

const currentScroll = (slotIndex: number) => {
  const el = columnEls[slotIndex]
  return lenisBySlot[slotIndex]?.scroll ?? el?.scrollTop ?? 0
}

const rawCenterScrollForCell = (slotIndex: number, cell: HTMLElement) => {
  const el = columnEls[slotIndex]
  if (!el) return 0
  const colRect = el.getBoundingClientRect()
  const midY = colRect.top + colRect.height / 2
  const cellRect = cell.getBoundingClientRect()
  const cellCenter = cellRect.top + cellRect.height / 2
  // Use Lenis scroll — native scrollTop can disagree while virtualised.
  return currentScroll(slotIndex) + (cellCenter - midY)
}

/** Pick the snap target from the nearest cell (infinite loop — no hard ends). */
const resolveSnapTarget = (slotIndex: number) => {
  const el = columnEls[slotIndex]
  if (!el) return { scroll: 0, key: null as string | null }

  const cells = Array.from(el.querySelectorAll<HTMLElement>('.showcase__cell'))
  if (!cells.length) return { scroll: el.scrollTop, key: null }

  const { min, max } = scrollLimits(slotIndex)
  const current = currentScroll(slotIndex)

  let bestScroll = min
  let bestCell: HTMLElement | null = null
  let bestDist = Infinity

  for (const cell of cells) {
    const raw = rawCenterScrollForCell(slotIndex, cell)
    const clamped = Math.min(max, Math.max(min, raw))
    const dist = Math.abs(clamped - current)
    if (dist < bestDist) {
      bestDist = dist
      bestScroll = clamped
      bestCell = cell
    }
  }

  const imageId = bestCell?.dataset.imageId
  return {
    scroll: bestScroll,
    key: imageId ? cellKey(slotIndex, imageId) : null,
  }
}



/** The snapped image in a column — the one currently in view. */
const visibleReelImage = (slot: ShowcaseColumn, slotIndex: number) => {
  let imageIndex = settledIndexes.value[slotIndex]
  if (imageIndex == null || imageIndex < 0) {
    const activeKey = activeKeys.value[slotIndex]
    imageIndex = slot.images.findIndex(
      (image) => cellKey(slotIndex, image.id) === activeKey,
    )
  }
  if (imageIndex == null || imageIndex < 0) imageIndex = 0
  const image = slot.images[imageIndex]
  return image ? { image, imageIndex } : null
}

const selectedEnquiryItems = () => {
  // One selected (snapped) image from each visible column
  return columns.value
    .map((slot, slotIndex) => {
      const visible = visibleReelImage(slot, slotIndex)
      if (!visible) return null
      const { image, imageIndex } = visible
      const productId = image.productId || slot.productId
      const slug = image.slug || slot.slug
      return {
        id: bucketItemId(productId, imageIndex),
        title: image.title || slot.title,
        imageUrl: image.src,
        itemType: 'product' as const,
        link: slug ? `/materials-and-forms/${slug}` : null,
        imageUrls: slot.images.map((entry) => entry.src),
        imageIndex,
      }
    })
    .filter(Boolean) as BucketItem[]
}

const sendEnquiry = () => {
  const items = selectedEnquiryItems()
  if (!items.length) return
  openFromBucket(items, { colour: washColour.value })
}

/** Cart item for the product linked to a reel image — not the column's bucket. */
const productCartItem = async (
  image: ShowcaseBucketImage,
): Promise<BucketItem | null> => {
  const slug = image.slug || image.productId
  if (!slug) return null
  const product = await fetchProduct(slug).catch(() => null)
  if (!product?._id) {
    if (!image.productId) return null
    return {
      id: image.productId,
      title: image.productTitle || image.title || 'Product',
      imageUrl: image.src,
      itemType: 'product',
      link: image.slug ? `/materials-and-forms/${image.slug}` : null,
    }
  }
  const urls = uniqueImageUrls(
    ...productGalleryFrames(product).map((frame) => imageUrl(frame, IMAGE_WIDTH.hero)),
  )
  const wanted = imageAssetKey(image.src)
  let index = urls.findIndex((url) => imageAssetKey(url) === wanted)
  if (index < 0) index = 0
  const multi = urls.length > 1
  return {
    id: bucketItemId(product._id, multi ? index : undefined),
    title: product.title,
    imageUrl: urls[index] || image.src,
    itemType: product.series || 'product',
    link: product.slug ? `/materials-and-forms/${product.slug}` : null,
    imageUrls: multi ? urls : undefined,
    imageIndex: multi ? index : undefined,
  }
}

let savingSelection = false

const saveSelection = async () => {
  if (savingSelection) return
  const images = columns.value.flatMap((slot, slotIndex) => {
    const visible = visibleReelImage(slot, slotIndex)
    return visible?.image.productId || visible?.image.slug ? [visible.image] : []
  })
  if (!images.length) return
  savingSelection = true
  try {
    const resolved = await Promise.all(images.map((image) => productCartItem(image)))
    const seen = new Set<string>()
    for (const item of resolved) {
      if (!item || seen.has(item.id)) continue
      seen.add(item.id)
      addItem(item)
    }
  } finally {
    savingSelection = false
  }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

const hsvToHex = (h: number, s: number, v: number) => {
  const hue = ((h % 360) + 360) % 360
  const c = v * s
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
  const m = v - c
  let r = 0
  let g = 0
  let b = 0
  if (hue < 60) {
    r = c
    g = x
  } else if (hue < 120) {
    r = x
    g = c
  } else if (hue < 180) {
    g = c
    b = x
  } else if (hue < 240) {
    g = x
    b = c
  } else if (hue < 300) {
    r = x
    b = c
  } else {
    r = c
    b = x
  }
  const toByte = (channel: number) =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`
}

/** Accepts #rgb / #rrggbb with or without leading #. */
const normalizeHex = (raw: string) => {
  const trimmed = raw.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(trimmed)) {
    const [r, g, b] = trimmed.split('')
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed.toLowerCase()}`
  return null
}

const hexToHsv = (hex: string) => {
  const normalized = normalizeHex(hex)
  if (!normalized) return null
  const value = normalized.slice(1)
  const r = parseInt(value.slice(0, 2), 16) / 255
  const g = parseInt(value.slice(2, 4), 16) / 255
  const b = parseInt(value.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  let h = 0
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
    h *= 60
    if (h < 0) h += 360
  }
  const s = max === 0 ? 0 : delta / max
  return { h, s, v: max }
}

const spectrumHex = computed(() =>
  hsvToHex(spectrumHue.value, spectrumSat.value, spectrumVal.value),
)

const hexDraft = ref(spectrumHex.value)
const hexFocused = ref(false)

watch(spectrumHex, (hex) => {
  if (!hexFocused.value) hexDraft.value = hex
  if (!colourPickerOpen.value) return
  washColour.value = hex
})

const applyHexToSpectrum = (hex: string) => {
  const hsv = hexToHsv(hex)
  if (!hsv) return false
  spectrumHue.value = Math.round(hsv.h)
  spectrumSat.value = hsv.s
  spectrumVal.value = hsv.v
  return true
}

const onHexFocus = (event: FocusEvent) => {
  hexFocused.value = true
  const input = event.target as HTMLInputElement | null
  nextTick(() => input?.select())
}

const onHexInput = () => {
  const parsed = normalizeHex(hexDraft.value)
  if (!parsed) return
  applyHexToSpectrum(parsed)
}

const commitHexDraft = () => {
  hexFocused.value = false
  const parsed = normalizeHex(hexDraft.value)
  if (parsed && applyHexToSpectrum(parsed)) {
    hexDraft.value = parsed
    return
  }
  hexDraft.value = spectrumHex.value
}

const syncSpectrumFromWash = () => {
  if (!washColour.value) return
  if (!applyHexToSpectrum(washColour.value)) return
  hexDraft.value = spectrumHex.value
}

const toggleColourPicker = () => {
  const next = !colourPickerOpen.value
  if (next) {
    if (washColour.value) syncSpectrumFromWash()
    else washColour.value = spectrumHex.value
    hexDraft.value = spectrumHex.value
    hexFocused.value = false
  }
  colourPickerOpen.value = next
}

const clearWashColour = () => {
  washColour.value = null
  colourPickerOpen.value = false
}

const readSpectrumFromEvent = (event: PointerEvent) => {
  const el = spectrumEl.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  spectrumSat.value = clamp01((event.clientX - rect.left) / rect.width)
  spectrumVal.value = clamp01(1 - (event.clientY - rect.top) / rect.height)
}

const onSpectrumPointerMove = (event: PointerEvent) => {
  readSpectrumFromEvent(event)
}

const onSpectrumPointerUp = () => {
  window.removeEventListener('pointermove', onSpectrumPointerMove)
  window.removeEventListener('pointerup', onSpectrumPointerUp)
}

const onSpectrumPointerDown = (event: PointerEvent) => {
  event.preventDefault()
  spectrumEl.value?.setPointerCapture?.(event.pointerId)
  readSpectrumFromEvent(event)
  window.addEventListener('pointermove', onSpectrumPointerMove)
  window.addEventListener('pointerup', onSpectrumPointerUp)
}

const onColourDocPointerDown = (event: PointerEvent) => {
  if (!colourPickerOpen.value) return
  const target = event.target as Node | null
  if (target && colourToolRef.value?.contains(target)) return
  colourPickerOpen.value = false
}

const scrollColumnToImageIndex = (
  slotIndex: number,
  imageIndex: number,
  motion?: {
    duration?: number
    easing?: (t: number) => number
    startAt?: number
  },
) => {
  const column = columns.value[slotIndex]
  const image = column?.images[imageIndex]
  if (!image) {
    finishSurrenderClip()
    return
  }

  const key = cellKey(slotIndex, image.id)
  const lenis = lenisBySlot[slotIndex]
  let target: { scroll: number; key: string | null } | null = null
  withScrollSuppressed(() => {
    lenis?.resize()
    target = scrollTargetForKey(slotIndex, key)
  })
  if (!target) {
    finishSurrenderClip()
    return
  }

  clearSnapTimer(slotIndex)
  lastUserIntentAt[slotIndex] = 0
  settleLockUntil[slotIndex] = 0
  unsettleColumn(slotIndex)

  // Point active at the target so it can start loading before rest unlock.
  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = key
  activeKeys.value = nextActive

  const nextSurrender = surrenderDim.value.slice()
  nextSurrender[slotIndex] = true
  surrenderDim.value = nextSurrender

  snappingSlot[slotIndex] = true

  const duration = motion?.duration ?? SURRENDER_DURATION
  const easing = motion?.easing ?? surrenderEasing
  const startAt = motion?.startAt
  if (
    lenis &&
    startAt != null &&
    startAt > 0 &&
    startAt < 1
  ) {
    const from = currentScroll(slotIndex)
    const mid = from + (target.scroll - from) * startAt
    withScrollSuppressed(() => {
      lenis.scrollTo(mid, { immediate: true })
    })
  }

  const el = columnEls[slotIndex]
  if (lenis) {
    lenis.scrollTo(target.scroll, {
      duration,
      easing,
      onComplete: () => {
        // Re-measure — first surrender after column changes often had a stale limit.
        let fresh = target!
        withScrollSuppressed(() => {
          lenis.resize()
          fresh = scrollTargetForKey(slotIndex, key) ?? target!
          lenis.scrollTo(fresh.scroll, { immediate: true })
        })
        markSettled(slotIndex, fresh.key)
        snappingSlot[slotIndex] = false
        finishSurrenderClip()
      },
    })
  } else if (el) {
    el.scrollTo({ top: target.scroll, behavior: 'smooth' })
    window.setTimeout(() => {
      const fresh = scrollTargetForKey(slotIndex, key) ?? target
      el.scrollTop = fresh.scroll
      markSettled(slotIndex, fresh.key)
      snappingSlot[slotIndex] = false
      finishSurrenderClip()
    }, duration * 1000)
  } else {
    snappingSlot[slotIndex] = false
    finishSurrenderClip()
  }
}

const shownImageIndex = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  if (!column?.images.length) return 0
  const settled = settledIndexes.value[slotIndex]
  if (settled != null && settled >= 0 && settled < column.images.length) return settled
  const fromKey = imageIndexForKey(slotIndex, activeKeys.value[slotIndex])
  return fromKey != null ? fromKey : 0
}

/** Uniform pick among every image except the one centred now. */
const surrenderImageIndex = (slotIndex: number) => {
  const count = columns.value[slotIndex]?.images.length ?? 0
  if (count <= 1) return 0
  const current = shownImageIndex(slotIndex)
  const offset = 1 + Math.floor(Math.random() * (count - 1))
  return (current + offset) % count
}

/**
 * A one-image column cannot scroll to a different frame.
 * Swap in another bucket so Surrender still changes it.
 */
const retargetSingleColumn = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  if (!column || column.images.length > 1 || isUploadColumn(column)) return false
  const currentSrc = column.images[0]?.src
  const pool = bucketPool.value.filter((bucket) =>
    bucket.images?.some((image) => image.src && image.src !== currentSrc),
  )
  if (!pool.length) return false
  const bucket = pool[Math.floor(Math.random() * pool.length)]!
  const images = shuffleImages(
    bucket.images.filter((image) => image.src && image.src !== currentSrc),
  )
  if (!images.length) return false

  const objectUrl = column.objectUrl
  const next = columns.value.slice()
  next[slotIndex] = {
    ...column,
    productId: bucket.productId || bucket.id || column.productId,
    bucketId: bucket.id,
    title: bucket.title || column.title,
    slug: bucket.slug,
    images,
    single: images.length < 2,
    objectUrl: undefined,
  }
  columns.value = next

  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = 0
  settledIndexes.value = nextSettled
  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = cellKey(slotIndex, images[0]!.id)
  activeKeys.value = nextActive

  if (objectUrl) nextTick(() => URL.revokeObjectURL(objectUrl))
  if (images.length > 1) lenisBySlot[slotIndex]?.start()
  return true
}

const surrenderColumns = async () => {
  // Column add/remove changes widths; wait for spacers + Lenis limits before targeting.
  await refreshColumnMetrics()

  const targets = columns.value.flatMap((column, slotIndex) =>
    column.locked || isUploadColumn(column) || !column.images.length ? [] : [slotIndex],
  )
  if (!targets.length) return

  let reshaped = false
  for (const slotIndex of targets) {
    if (retargetSingleColumn(slotIndex)) reshaped = true
  }
  if (reshaped) {
    await nextTick()
    await refreshColumnMetrics()
  }

  surrenderMotion = targets.length
  surrendering.value = true
  showcaseEl.value?.classList.add('showcase--surrendering')

  targets.forEach((slotIndex) => {
    const column = columns.value[slotIndex]
    if (!column?.images.length) {
      finishSurrenderClip()
      return
    }
    if (!column.single) lenisBySlot[slotIndex]?.start()
    scrollColumnToImageIndex(slotIndex, surrenderImageIndex(slotIndex))
  })
}

const columnLeaveTimers = new WeakMap<HTMLElement, number>()

/** Reel is 100dvh, so shell :hover stays true above and below the cell. */
const pointerInsideCell = (shell: HTMLElement, event: PointerEvent) => {
  const rect = shell.getBoundingClientRect()
  return (
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom
  )
}

const syncColumnHot = (event: PointerEvent) => {
  const shell = event.currentTarget
  if (!(shell instanceof HTMLElement)) return
  shell.classList.toggle('showcase__column-shell--hot', pointerInsideCell(shell, event))
}

const markColumnLeaving = (event: PointerEvent) => {
  const shell = event.currentTarget
  if (!(shell instanceof HTMLElement)) return
  shell.classList.add('showcase__column-shell--leaving')
  const previous = columnLeaveTimers.get(shell)
  if (previous) window.clearTimeout(previous)
  columnLeaveTimers.set(
    shell,
    window.setTimeout(() => {
      shell.classList.remove('showcase__column-shell--leaving')
      columnLeaveTimers.delete(shell)
    }, 90),
  )
}

const clearColumnLeaving = (event: PointerEvent) => {
  const shell = event.currentTarget
  if (!(shell instanceof HTMLElement)) return
  const previous = columnLeaveTimers.get(shell)
  if (previous) window.clearTimeout(previous)
  columnLeaveTimers.delete(shell)
  shell.classList.remove('showcase__column-shell--leaving')
}

const onColumnPointerEnter = (event: PointerEvent) => {
  clearColumnLeaving(event)
  syncColumnHot(event)
}

const onColumnPointerLeave = (event: PointerEvent) => {
  const shell = event.currentTarget
  if (shell instanceof HTMLElement) {
    shell.classList.remove('showcase__column-shell--hot')
  }
  markColumnLeaving(event)
}

const toggleColumnLock = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  if (!column || isUploadColumn(column)) return
  if (column.locked) {
    lockSnapPending[slotIndex] = false
    setColumnScrollBlocked(slotIndex, false)
    const next = columns.value.slice()
    next[slotIndex] = { ...column, locked: false }
    columns.value = next
    applyColumnScrollLock(slotIndex, false)
    return
  }
  if (lockSnapPending[slotIndex]) return
  if (column.single) {
    commitColumnLock(slotIndex)
    return
  }

  clearSnapTimer(slotIndex)
  const el = columnEls[slotIndex]
  const lenis = lenisBySlot[slotIndex]
  const visualScroll = el?.scrollTop ?? currentScroll(slotIndex)
  const lenisScroll = currentScroll(slotIndex)
  if (lenis && Math.abs(lenisScroll - visualScroll) > SNAP_DONE_PX) {
    withScrollSuppressed(() => {
      lenis.scrollTo(visualScroll, { immediate: true, force: true })
    })
  }

  const nearest = resolveSnapTarget(slotIndex)
  const targetScroll = nearest.scroll
  const key = nearest.key
  const fromScroll = currentScroll(slotIndex)
  const aligned = Math.abs(targetScroll - fromScroll) <= SNAP_DONE_PX

  if (aligned || !lenis || !el) {
    markSettled(slotIndex, key)
    commitColumnLock(slotIndex)
    return
  }

  lockSnapPending[slotIndex] = true
  setColumnScrollBlocked(slotIndex, true)
  snappingSlot[slotIndex] = true
  const from = el.scrollTop
  const started = performance.now()
  const durationMs = SNAP_DURATION * 1000
  const step = (now: number) => {
    if (!lockSnapPending[slotIndex]) return
    const t = Math.min(1, (now - started) / durationMs)
    el.scrollTop = from + (targetScroll - from) * power3Out(t)
    if (t < 1) {
      requestAnimationFrame(step)
      return
    }
    el.scrollTop = targetScroll
    lenis.start()
    withScrollSuppressed(() => {
      lenis.scrollTo(targetScroll, { immediate: true, force: true })
    })
    snappingSlot[slotIndex] = false
    markSettled(slotIndex, key)
    if (!lockSnapPending[slotIndex]) return
    commitColumnLock(slotIndex)
  }
  lenis.stop()
  requestAnimationFrame(step)
}

const commitColumnLock = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  lockSnapPending[slotIndex] = false
  setColumnScrollBlocked(slotIndex, false)
  if (!column || column.locked) return
  const next = columns.value.slice()
  next[slotIndex] = { ...column, locked: true }
  columns.value = next
  applyColumnScrollLock(slotIndex, true)
}

/** Ignore wheel and touch while a lock is waiting for the snap to finish. */
const setColumnScrollBlocked = (slotIndex: number, blocked: boolean) => {
  const lenis = lenisBySlot[slotIndex]
  if (!lenis) return
  lenis.options.virtualScroll = blocked ? () => false : undefined
}

/** Freeze Lenis + native wheel/touch while a column is locked. */
const applyColumnScrollLock = (slotIndex: number, locked: boolean) => {
  const lenis = lenisBySlot[slotIndex]
  if (!lenis) return
  if (locked) lenis.stop()
  else lenis.start()
}

const imageIndexForKey = (slotIndex: number, key: string | null) => {
  if (!key) return null
  const images = columns.value[slotIndex]?.images
  if (!images?.length) return null
  const index = images.findIndex((image) => cellKey(slotIndex, image.id) === key)
  return index >= 0 ? index : null
}

const markSettled = (slotIndex: number, key?: string | null) => {
  // Lock immediately so Lenis scrollTo pins can't unsettle before state commits.
  settleLockUntil[slotIndex] = performance.now() + SETTLE_LOCK_MS
  lastUserIntentAt[slotIndex] = 0

  const images = columns.value[slotIndex]?.images || []
  const explicitKey = key ?? null
  let resolvedKey = explicitKey ?? findCenteredKey(slotIndex)
  let resolvedIndex = imageIndexForKey(slotIndex, resolvedKey)

  if (resolvedIndex == null && resolvedKey) {
    const imageId = imageIdFromActiveKey(slotIndex, resolvedKey)
    if (imageId) {
      const idx = images.findIndex((image) => image.id === imageId)
      if (idx >= 0) {
        resolvedIndex = idx
        resolvedKey = cellKey(slotIndex, images[idx]!.id)
      }
    }
  }

  if (resolvedIndex == null && images.length) {
    resolvedIndex = 0
    resolvedKey = cellKey(slotIndex, images[0]!.id)
  } else if (resolvedIndex != null && images[resolvedIndex]) {
    resolvedKey = cellKey(slotIndex, images[resolvedIndex]!.id)
  }

  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = resolvedKey
  activeKeys.value = nextActive

  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = resolvedIndex
  settledIndexes.value = nextSettled

  // Keep the snapped cell in the middle copy band.
  if (resolvedIndex != null) {
    const target = scrollTargetForImageIndex(slotIndex, resolvedIndex)
    if (target) {
      const current = currentScroll(slotIndex)
      if (Math.abs(current - target.scroll) > SNAP_DONE_PX) {
        const lenis = lenisBySlot[slotIndex]
        const el = columnEls[slotIndex]
        withScrollSuppressed(() => {
          if (lenis) lenis.scrollTo(target.scroll, { immediate: true })
          else if (el) el.scrollTop = target.scroll
        })
      }
    }
  }

  nextTick(() => updateRemoveZone(slotIndex))
}

const unsettleColumn = (slotIndex: number) => {
  clearSnapTimer(slotIndex)
  if (surrenderDim.value[slotIndex]) {
    const nextSurrender = surrenderDim.value.slice()
    nextSurrender[slotIndex] = false
    surrenderDim.value = nextSurrender
  }
  if (settledIndexes.value[slotIndex] == null) return
  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = null
  settledIndexes.value = nextSettled
}

const snapToCenter = (slotIndex: number, onDone?: () => void) => {
  const lenis = lenisBySlot[slotIndex]
  const el = columnEls[slotIndex]
  if (!el) {
    onDone?.()
    return
  }

  const { scroll: target, key } = resolveSnapTarget(slotIndex)
  const current = currentScroll(slotIndex)
  const finish = () => {
    markSettled(slotIndex, key)
    snappingSlot[slotIndex] = false
    onDone?.()
  }
  // Use a tight threshold — endSnapTolerance is for pinning only, not skipping motion.
  if (Math.abs(target - current) <= SNAP_DONE_PX) {
    if (lenis && Math.abs(target - current) > 0) {
      withScrollSuppressed(() => {
        lenis.scrollTo(target, { immediate: true })
      })
    }
    finish()
    return
  }

  snappingSlot[slotIndex] = true
  if (lenis) {
    lenis.scrollTo(target, {
      duration: SNAP_DURATION,
      easing: power3Out,
      onComplete: () => {
        // Settle before releasing the snap lock so residual scroll can't undim ends.
        withScrollSuppressed(() => {
          lenis.scrollTo(target, { immediate: true })
        })
        finish()
      },
    })
  } else {
    el.scrollTo({ top: target, behavior: 'smooth' })
    window.setTimeout(() => {
      el.scrollTop = target
      finish()
    }, SNAP_DURATION * 1000)
  }
}

const scheduleSnap = (slotIndex: number) => {
  clearSnapTimer(slotIndex)
  snapTimers[slotIndex] = window.setTimeout(() => {
    snapToCenter(slotIndex)
  }, SNAP_IDLE_MS)
}

/**
 * Pure layout scroll target — never calls Lenis.resize.
 * Safe to use from onColumnScroll (resize ↔ scroll recursion otherwise).
 */
const scrollTargetForImageIndex = (slotIndex: number, imageIndex: number) => {
  const column = columns.value[slotIndex]
  const image = column?.images[imageIndex]
  const el = columnEls[slotIndex]
  if (!column || !image || !el) return null

  const key = cellKey(slotIndex, image.id)
  const { min, max } = scrollLimits(slotIndex)

  const cell =
    queryMiddleCell(slotIndex, { logicalIndex: imageIndex }) ||
    queryMiddleCell(slotIndex, { imageId: image.id })

  if (cell) {
    const raw = cell.offsetTop + cell.offsetHeight / 2 - el.clientHeight / 2
    return {
      scroll: Math.min(max, Math.max(min, raw)),
      key,
    }
  }

  const cellH = el.clientWidth / ASPECT
  const period = cellH * column.images.length
  const cellTop = period * middleCopy(slotIndex) + imageIndex * cellH
  const raw = cellTop + cellH / 2 - el.clientHeight / 2
  return {
    scroll: Math.min(max, Math.max(min, raw)),
    key,
  }
}

/**
 * Write a column's scroll even when Lenis is stopped.
 * Locked columns stay stopped, and an unforced scrollTo is ignored.
 */
const placeColumnScroll = (slotIndex: number, scroll: number) => {
  const el = columnEls[slotIndex]
  const lenis = lenisBySlot[slotIndex]
  if (lenis) lenis.scrollTo(scroll, { immediate: true, force: true })
  if (el && Math.abs(el.scrollTop - scroll) > 1) el.scrollTop = scroll
}

/**
 * Force a column onto a specific image after add/remove.
 * Sets selection state directly — never re-infers from scroll position.
 */
const restoreSlotToImageId = (slotIndex: number, imageId: string | null) => {
  const column = columns.value[slotIndex]
  const el = columnEls[slotIndex]
  if (!column?.images.length || !el) return

  let imageIndex = imageId
    ? column.images.findIndex((image) => image.id === imageId)
    : 0
  if (imageIndex < 0) imageIndex = 0
  const image = column.images[imageIndex]
  if (!image) return

  const key = cellKey(slotIndex, image.id)

  withScrollSuppressed(() => {
    const lenis = lenisBySlot[slotIndex]
    lenis?.resize()
    const target = scrollTargetForImageIndex(slotIndex, imageIndex)
    const scroll = target?.scroll ?? 0
    placeColumnScroll(slotIndex, scroll)
  })

  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = key
  activeKeys.value = nextActive

  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = imageIndex
  settledIndexes.value = nextSettled

  settleLockUntil[slotIndex] = performance.now() + SETTLE_LOCK_MS
  lastUserIntentAt[slotIndex] = 0
  columnPrimed[slotIndex] = true
  nextTick(() => updateRemoveZone(slotIndex))
}

/** Scroll target that keeps a known active cell centred after layout changes. */
const scrollTargetForKey = (slotIndex: number, key: string) => {
  const imageIndex = imageIndexForKey(slotIndex, key)
  if (imageIndex != null) {
    return scrollTargetForImageIndex(slotIndex, imageIndex)
  }

  // Stale slot-prefixed key — recover id and retry by index.
  const imageId = imageIdFromActiveKey(slotIndex, key)
  if (imageId) {
    const idx =
      columns.value[slotIndex]?.images.findIndex((image) => image.id === imageId) ??
      -1
    if (idx >= 0) return scrollTargetForImageIndex(slotIndex, idx)
  }

  return null
}

/** Instantly re-centre the current selection after spacer / viewport resize. */
const realignSlotToActive = (slotIndex: number) => {
  if (!columns.value[slotIndex]) return

  const lenis = lenisBySlot[slotIndex]
  const el = columnEls[slotIndex]
  if (!el) return

  clearSnapTimer(slotIndex)
  snappingSlot[slotIndex] = false

  let key = activeKeys.value[slotIndex]
  let imageIndex = imageIndexForKey(slotIndex, key)
  if (imageIndex == null) {
    const settled = settledIndexes.value[slotIndex]
    if (settled != null) imageIndex = settled
    else {
      const imageId = imageIdFromActiveKey(slotIndex, key)
      if (imageId) {
        imageIndex =
          columns.value[slotIndex]?.images.findIndex((image) => image.id === imageId) ??
          null
        if (imageIndex != null && imageIndex < 0) imageIndex = null
        if (imageIndex != null) key = cellKey(slotIndex, imageId)
      }
    }
  }

  let target: { scroll: number; key: string | null } | null = null
  let resolvedKey: string | null = key

  withScrollSuppressed(() => {
    lenis?.resize()

    target =
      imageIndex != null ? scrollTargetForImageIndex(slotIndex, imageIndex) : null

    if (!target && key) target = scrollTargetForKey(slotIndex, key)

    if (!target) target = resolveSnapTarget(slotIndex)

    if (!target?.key && !key) return

    const scroll = target?.scroll ?? 0
    resolvedKey = target?.key ?? key

    placeColumnScroll(slotIndex, scroll)
  })

  if (!resolvedKey && !target?.key) return

  // Pass explicit key so end-tolerance can't replace a middle selection with first.
  markSettled(slotIndex, resolvedKey ?? target?.key ?? null)
  nextTick(() => updateRemoveZone(slotIndex))
}

let layoutRealignTimer = 0

const realignAllColumns = () => {
  const generation = layoutGeneration
  void (async () => {
    await waitForStableColumnLayout()
    if (generation !== layoutGeneration || structuralLayoutDepth > 0) return
    await refreshColumnMetrics()
    if (generation !== layoutGeneration || structuralLayoutDepth > 0) return
    withLayoutSilence(() => {
      realignAllSlotsToActive()
    })
  })()
}

const scheduleLayoutRealign = () => {
  if (!import.meta.client) return
  if (structuralLayoutDepth > 0 || arrivalAnimating) return
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = window.setTimeout(() => {
    layoutRealignTimer = 0
    if (structuralLayoutDepth > 0 || arrivalAnimating) return
    realignAllColumns()
  }, 60)
}

const onColumnScroll = (slotIndex: number) => {
  // Hard stop: never re-enter (Lenis.resize emits scroll synchronously).
  if (layoutSilenceDepth > 0 || snappingSlot[slotIndex] || arrivalAnimating || scrollHandlerDepth > 0) {
    return
  }
  if (
    columns.value[slotIndex]?.locked ||
    columns.value[slotIndex]?.single ||
    lockSnapPending[slotIndex]
  ) return
  if (performance.now() < settleLockUntil[slotIndex]) return

  scrollHandlerDepth += 1
  try {
    // Jump between triple-copy bands before snap math runs.
    wrapLoopScroll(slotIndex)

    const settledIndex = settledIndexes.value[slotIndex]
    const intentAge = performance.now() - lastUserIntentAt[slotIndex]
    const hasRecentIntent = intentAge < USER_INTENT_MS
    const lenis = lenisBySlot[slotIndex]
    const current = currentScroll(slotIndex)
    const images = columns.value[slotIndex]?.images || []

    // Stay settled until scroll actually leaves the snapped cell.
    if (settledIndex != null && images[settledIndex]) {
      const ideal = scrollTargetForImageIndex(slotIndex, settledIndex)
      const leaveTol = Math.max(
        SNAP_DONE_PX * 4,
        endSnapTolerance(slotIndex) * 0.25,
      )

      if (ideal && Math.abs(ideal.scroll - current) <= leaveTol) {
        return
      }

      // Layout drift without user input — keep fade; schedule a quiet re-centre.
      if (!hasRecentIntent) {
        scheduleLayoutRealign()
        return
      }
    }

    holdColumnTools(slotIndex)
    unsettleColumn(slotIndex)

    const velocity = lenis?.velocity ?? 0
    if (Math.abs(velocity) > VELOCITY_SNAP_THRESHOLD) {
      clearSnapTimer(slotIndex)
      return
    }

    scheduleSnap(slotIndex)
  } finally {
    scrollHandlerDepth = Math.max(0, scrollHandlerDepth - 1)
  }
}

const onUserIntent = (slotIndex: number) => {
  if (layoutSilenceDepth > 0) return
  if (
    columns.value[slotIndex]?.locked ||
    columns.value[slotIndex]?.single ||
    lockSnapPending[slotIndex]
  ) return
  // Never interrupt an in-flight snap — that was undoing first/last settle.
  if (snappingSlot[slotIndex]) return
  // Trackpad inertia keeps firing wheel after snap; don't clear the settle lock.
  if (performance.now() < settleLockUntil[slotIndex]) return

  lastUserIntentAt[slotIndex] = performance.now()
  holdColumnTools(slotIndex)
  // Don't unsettle here — wait until scroll leaves the snapped target so
  // first/last can keep their sibling fade through residual wheel events.
}

const holdColumnTools = (slotIndex: number) => {
  const shell = columnEls[slotIndex]?.closest<HTMLElement>('.showcase__column-shell')
  if (!shell) return
  shell.classList.add('showcase__column-shell--scrolling')
  window.clearTimeout(toolReturnTimers[slotIndex])
  toolReturnTimers[slotIndex] = window.setTimeout(() => {
    toolReturnTimers[slotIndex] = 0
    shell.classList.remove('showcase__column-shell--scrolling')
  }, TOOL_RETURN_MS)
}

const destroyLenisSlot = (slotIndex: number) => {
  intentAbort[slotIndex]?.abort()
  intentAbort[slotIndex] = null
  lenisBySlot[slotIndex]?.destroy()
  lenisBySlot[slotIndex] = null
  lenisHostEls[slotIndex] = null
}

const destroyLenis = () => {
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    destroyLenisSlot(i)
  }
}

const stopRaf = () => {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

const startRaf = () => {
  stopRaf()
  const tick = (time: number) => {
    for (let i = 0; i < MAX_COLUMNS; i += 1) {
      lenisBySlot[i]?.raf(time)
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

const initLenisForSlot = (slotIndex: number) => {
  if (!import.meta.client || !columns.value[slotIndex]) return
  syncSlotElsFromIds()
  const wrapper = columnEls[slotIndex]
  const content = trackEls[slotIndex]
  if (!wrapper || !content) return

  // If this wrapper already has Lenis under another slot, drop that first.
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    if (i !== slotIndex && lenisHostEls[i] === wrapper) {
      destroyLenisSlot(i)
    }
  }

  intentAbort[slotIndex]?.abort()
  const abort = new AbortController()
  intentAbort[slotIndex] = abort

  lenisBySlot[slotIndex]?.destroy()
  // Native scrollTop survives Lenis destroy and poisons remount targeting.
  wrapper.scrollTop = 0

  const lenis = createColumnLenis(wrapper, content)
  withScrollSuppressed(() => {
    lenis.resize()
    const imageIndex =
      settledIndexes.value[slotIndex] ??
      imageIndexForKey(slotIndex, activeKeys.value[slotIndex]) ??
      0
    const target = scrollTargetForImageIndex(slotIndex, imageIndex)
    const scroll = target?.scroll ?? loopPeriodHeight(slotIndex)
    placeColumnScroll(slotIndex, scroll)
  })
  lenis.on('scroll', () => onColumnScroll(slotIndex))
  wrapper.addEventListener(
    'wheel',
    (event) => {
      if (
        columns.value[slotIndex]?.locked ||
        columns.value[slotIndex]?.single ||
        lockSnapPending[slotIndex]
      ) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.deltaX || event.deltaY) {
        washOnboard(event.deltaY)
        dismissScrollHint()
        dismissColumnScrollHint()
      }
      onUserIntent(slotIndex)
    },
    {
      // Need preventDefault when locked — can't be passive.
      passive: false,
      signal: abort.signal,
    },
  )
  wrapper.addEventListener(
    'touchmove',
    (event) => {
      if (
        !columns.value[slotIndex]?.locked &&
        !columns.value[slotIndex]?.single &&
        !lockSnapPending[slotIndex]
      ) return
      event.preventDefault()
      event.stopPropagation()
    },
    {
      passive: false,
      signal: abort.signal,
    },
  )
  wrapper.addEventListener('touchstart', () => onUserIntent(slotIndex), {
    passive: true,
    signal: abort.signal,
  })
  wrapper.addEventListener(
    'touchmove',
    () => {
      if (
        columns.value[slotIndex]?.locked ||
        columns.value[slotIndex]?.single ||
        lockSnapPending[slotIndex]
      ) return
      dismissScrollHint()
      dismissColumnScrollHint()
    },
    { passive: true, signal: abort.signal },
  )
  lenisBySlot[slotIndex] = lenis
  lenisHostEls[slotIndex] = wrapper
  if (columns.value[slotIndex]?.locked || columns.value[slotIndex]?.single) lenis.stop()
}

/**
 * Remount Lenis for every live column. Partial reuse races when keyed columns
 * shift slots — a destroy on the old index can tear down the new binding.
 */
const remountLenisForColumns = () => {
  if (!import.meta.client) return
  syncSlotElsFromIds()
  destroyLenis()

  for (let i = 0; i < columns.value.length; i += 1) {
    initLenisForSlot(i)
  }

  startRaf()
}

const syncLenisToColumns = () => {
  remountLenisForColumns()
}

const initLenis = () => {
  remountLenisForColumns()
}

const clearInstantDim = (slotIndex: number) => {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (instantDim.value[slotIndex]) {
        const next = instantDim.value.slice()
        next[slotIndex] = false
        instantDim.value = next
      }
    })
  })
}

const settleColumnInstant = (slotIndex: number, imageIndex = 0) => {
  const images = columns.value[slotIndex]?.images ?? []
  const index = images.length
    ? Math.min(images.length - 1, Math.max(0, imageIndex))
    : 0
  const image = images[index]
  const nextInstant = instantDim.value.slice()
  nextInstant[slotIndex] = true
  instantDim.value = nextInstant

  const nextActive = activeKeys.value.slice()
  nextActive[slotIndex] = image ? cellKey(slotIndex, image.id) : null
  activeKeys.value = nextActive

  const nextSettled = settledIndexes.value.slice()
  nextSettled[slotIndex] = image ? index : null
  settledIndexes.value = nextSettled

  lastUserIntentAt[slotIndex] = 0

  withScrollSuppressed(() => {
    const lenis = lenisBySlot[slotIndex]
    lenis?.resize()
    const target = scrollTargetForImageIndex(slotIndex, index)
    const scroll = target?.scroll ?? loopPeriodHeight(slotIndex)
    placeColumnScroll(slotIndex, scroll)
  })

  nextTick(() => {
    updateRemoveZone(slotIndex)
    clearInstantDim(slotIndex)
  })
}

const primeColumn = (
  slotIndex: number,
  force = false,
  settleImmediately = false,
  skipSnap = false,
) => {
  if (!columns.value[slotIndex]) return
  const el = columnEls[slotIndex]
  const lenis = lenisBySlot[slotIndex]
  if (!el) return

  if (force || !columnPrimed[slotIndex]) {
    withScrollSuppressed(() => {
      lenis?.resize()
      const target = scrollTargetForImageIndex(slotIndex, 0)
      const scroll = target?.scroll ?? loopPeriodHeight(slotIndex)
      if (lenis) lenis.scrollTo(scroll, { immediate: true })
      else el.scrollTop = scroll
    })
    columnPrimed[slotIndex] = true

    if (settleImmediately) settleColumnInstant(slotIndex)
    else if (!skipSnap) scheduleSnap(slotIndex)
  }
}

const primeFilledSlots = (force = false, settleImmediately = false, skipSnap = false) => {
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    if (columns.value[i]) primeColumn(i, force, settleImmediately, skipSnap)
  }
}

const revealAllImages = () => {
  const next: Record<string, true> = { ...revealedImages.value }
  columns.value.forEach((column, slotIndex) => {
    column.images.forEach((image) => {
      next[imageRevealKey(slotIndex, image.id)] = true
    })
  })
  revealedImages.value = next
  restLoadsAllowed.value = true
}

let arrivalTries = 0
let pageLeaving = false
let releasePageClip: (() => void) | null = null
let leavePromise: Promise<void> | null = null
const homeScrollHint = useHomeScrollHint()
let scrollHintDismissed = false
/** Intro cursor copy on the page. Cleared a few seconds after arrival. */
const exploreCursorLabel = ref('Explore pairings')
const EXPLORE_CURSOR_MS = 3000
let exploreCursorTimer = 0
/** Once any column is scrolled, the "Scroll" cursor prompt stays gone. */
const columnScrollHintSeen = useCookie<boolean>('sba-pairings-scrolled', {
  default: () => false,
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax',
})
let showcasePointer: { x: number; y: number } | null = null
const { resolveFromPoint } = useCursor()

const noteShowcasePointer = (event: PointerEvent) => {
  showcasePointer = { x: event.clientX, y: event.clientY }
}

const clearShowcasePointer = () => {
  showcasePointer = null
}

const refreshCursorLabel = () => {
  const point = showcasePointer
  if (!point) return
  nextTick(() => resolveFromPoint(point.x, point.y))
}

const scrollCursorLabel = (column: ShowcaseColumn) => {
  if (columnScrollHintSeen.value) return undefined
  if (column.single || column.locked || column.images.length < 2) return undefined
  return 'Scroll'
}

const dismissColumnScrollHint = () => {
  if (columnScrollHintSeen.value) return
  columnScrollHintSeen.value = true
  refreshCursorLabel()
}

const dismissScrollHint = () => {
  scrollHintDismissed = true
  if (homeScrollHint.value) homeScrollHint.value = false
}

const showScrollHint = () => {
  if (scrollHintDismissed || pageLeaving) return
  homeScrollHint.value = true
}

const pageClipTargets = () => {
  const root = showcaseEl.value
  if (!root) return [] as HTMLElement[]
  const shells = Array.from(
    root.querySelectorAll<HTMLElement>('.showcase__column-shell'),
  )
  const extras = [
    root.querySelector<HTMLElement>('.showcase__adder'),
    root.querySelector<HTMLElement>('.showcase__surrender'),
  ].filter((el): el is HTMLElement => Boolean(el))
  return [...shells, ...extras]
}

const clipInset = (el: HTMLElement, fallback: number) => {
  const match = el.style.clipPath.match(/inset\(\s*([0-9.]+)%/)
  return match ? Number(match[1]) : fallback
}

/** Same bottom-up wipe as a column add/remove, staggered across the row. */
const runPageClip = (
  targets: HTMLElement[],
  to: number,
  from: 'start' | 'end',
  duration: number,
) =>
  new Promise<void>((resolve) => {
    if (!targets.length) {
      resolve()
      return
    }
    let settled = false
    let raf = 0
    const started = performance.now()
    const durationMs = duration * 1000
    const staggerMs = PAGE_CLIP_STAGGER_S * 1000
    const origins = targets.map((el) => clipInset(el, to === 0 ? 100 : 0))
    const finish = () => {
      if (settled) return
      settled = true
      cancelAnimationFrame(raf)
      releasePageClip = null
      resolve()
    }
    releasePageClip = finish
    const step = (now: number) => {
      if (settled) return
      let done = true
      targets.forEach((el, index) => {
        const staggerIndex = from === 'end' ? targets.length - 1 - index : index
        const t = Math.min(
          1,
          Math.max(0, (now - started - staggerIndex * staggerMs) / durationMs),
        )
        const inset = origins[index] + (to - origins[index]) * power3InOut(t)
        el.style.clipPath = `inset(${inset}% 0% 0% 0%)`
        if (t < 1) done = false
      })
      if (!done) {
        raf = requestAnimationFrame(step)
        return
      }
      targets.forEach((el) => {
        el.style.clipPath = `inset(${to}% 0% 0% 0%)`
      })
      finish()
    }
    raf = requestAnimationFrame(step)
  })

/** Open on a random settled image per column, then wipe the columns open. */
const playArrival = async () => {
  if (arrivalPlayed || pageLeaving) return
  arrivalPlayed = true
  arrivalAnimating = true
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = 0

  await waitForStableColumnLayout()
  if (pageLeaving) {
    arrivalAnimating = false
    return
  }
  await refreshColumnMetrics()
  if (pageLeaving) {
    arrivalAnimating = false
    return
  }

  const laidOut = columns.value.every(
    (_, slotIndex) => loopPeriodHeight(slotIndex) > 80,
  )
  if (!laidOut && arrivalTries < 24) {
    arrivalTries += 1
    arrivalPlayed = false
    arrivalAnimating = false
    requestAnimationFrame(() => {
      void playArrival()
    })
    return
  }

  pageClipping.value = true
  revealAllImages()
  columns.value.forEach((column, slotIndex) => {
    if (!column.images.length) return
    const settled = settledIndexes.value[slotIndex]
    const imageIndex =
      settled != null && settled >= 0 && settled < column.images.length
        ? settled
        : Math.floor(Math.random() * column.images.length)
    settleColumnInstant(slotIndex, imageIndex)
  })

  const reduced = prefersReducedColumnMotion()
  const targets = pageClipTargets()
  if (!reduced) {
    targets.forEach((el) => {
      el.style.clipPath = CLIP_HIDDEN
    })
  }
  arrived.value = true
  await nextTick()
  if (pageLeaving) {
    arrivalAnimating = false
    return
  }
  if (reduced || !targets.length) {
    pageClipping.value = false
    arrivalAnimating = false
    if (!pageLeaving) metaReady.value = true
    showScrollHint()
    return
  }

  await runPageClip(targets, 0, 'start', PAGE_CLIP_IN_S)
  if (pageLeaving) {
    arrivalAnimating = false
    return
  }
  targets.forEach((el) => {
    el.style.removeProperty('clip-path')
  })
  pageClipping.value = false
  arrivalAnimating = false
  metaReady.value = true
  showScrollHint()
}

/** Titles sit outside the column clip, so they fade on their own from the first frame. */
const fadeColumnMetaOut = () => {
  const metas = showcaseEl.value?.querySelectorAll<HTMLElement>('.showcase__column-meta')
  if (!metas?.length) return
  metas.forEach((el) => {
    el.style.transition = 'none'
  })
  if (prefersReducedColumnMotion()) {
    gsap.set(metas, { opacity: 0 })
    return
  }
  gsap.to(metas, {
    opacity: 0,
    duration: 0.45,
    ease: 'power2.out',
    overwrite: true,
  })
}

/** Wipe the columns shut. Route leave waits on this. */
const playLeave = () => {
  if (leavePromise) return leavePromise
  leavePromise = (async () => {
    pageLeaving = true
    dismissScrollHint()
    fadeColumnMetaOut()
    releasePageClip?.()
    const targets = pageClipTargets()
    if (!targets.length || prefersReducedColumnMotion() || !arrived.value) return
    for (const el of targets) {
      if (!el.style.clipPath) el.style.clipPath = CLIP_VISIBLE
    }
    pageClipping.value = true
    await runPageClip(targets, 100, 'end', PAGE_CLIP_OUT_S)
  })()
  return leavePromise
}

defineExpose({ playLeave })

/** Cell the flyer left from. Close writes the gallery frame back onto it. */
let openedThumb: { instanceId: string; imageId: string } | null = null

watch(returnImage, (value) => {
  const opened = openedThumb
  if (!opened || !value?.src) return
  const column = columns.value.find((entry) => entry.instanceId === opened.instanceId)
  const image = column?.images.find((entry) => entry.id === opened.imageId)
  if (!image) return
  const nextSrc = withImageWidth(value.src, IMAGE_WIDTH.thumb)
  if (!nextSrc || imageAssetKey(nextSrc) === imageAssetKey(image.src)) return
  image.src = nextSrc
})

const onSelect = (column: ShowcaseColumn, imageIndex: number, event: MouseEvent) => {
  const slotIndex = columns.value.findIndex((entry) => entry.instanceId === column.instanceId)
  const settled = slotIndex >= 0 ? settledIndexes.value[slotIndex] : null
  const cell = event.currentTarget
  const hovering =
    cell instanceof HTMLElement &&
    !!cell.closest('.showcase__column-shell--hot')
  if (
    settled != null &&
    settled !== imageIndex &&
    (column.locked || !hovering)
  ) return
  const image = column.images[imageIndex]
  const slug = image?.slug || column.slug
  if (!slug) return
  const source =
    cell instanceof HTMLElement
      ? (cell.querySelector<HTMLImageElement>('.showcase__img') ?? cell)
      : null
  openedThumb = image?.id
    ? { instanceId: column.instanceId, imageId: image.id }
    : null
  open(slug, {
    // Column index is only a fallback. ProductDetail opens the gallery frame
    // whose asset matches this thumbnail.
    imageIndex,
    source,
    flipSrc: image?.src || null,
    productId: image?.productId || column.productId || null,
  })
}

const observeColumns = () => {
  resizeObserver?.disconnect()
  if (!import.meta.client || typeof ResizeObserver === 'undefined') return

  syncSlotElsFromIds()
  resizeObserver = new ResizeObserver(() => {
    scheduleLayoutRealign()
  })

  columnEls.forEach((el) => {
    if (el) resizeObserver?.observe(el)
  })
}

const remountMotion = (opts: { settleImmediately?: boolean; intro?: boolean } = {}) => {
  const settleImmediately = opts.settleImmediately === true
  const intro = opts.intro === true
  nextTick(() => {
    // Refs bind asynchronously after keyed list moves — wait one frame.
    requestAnimationFrame(() => {
      initLenis()
      observeColumns()
      requestAnimationFrame(() => {
        withLayoutSilence(() => {
          measureSpacerPads()
          for (let i = 0; i < columns.value.length; i += 1) {
            lenisBySlot[i]?.resize()
          }
          primeFilledSlots(true, settleImmediately && !intro, intro)
        })
        if (intro) void playArrival()
      })
    })
  })
}

const revokeColumnUrl = (column: ShowcaseColumn | undefined) => {
  if (column?.objectUrl) URL.revokeObjectURL(column.objectUrl)
}

const clearAllMotion = () => {
  for (let i = 0; i < MAX_COLUMNS; i += 1) clearSlotMotion(i)
}

const restoreColumnsAfterLayout = (
  activeImageIds: (string | null)[],
  opts: { settleNewInstant?: boolean } = {},
) => new Promise<void>((resolve) => {
  const generation = ++layoutGeneration
  structuralLayoutDepth += 1
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = 0

  // Remap keys immediately so ResizeObserver can't realign with stale slot prefixes.
  applyActiveImageIds(activeImageIds)

  let released = false
  const release = () => {
    if (released) return
    released = true
    structuralLayoutDepth = Math.max(0, structuralLayoutDepth - 1)
    resolve()
  }

  const restorePass = (settleNew = false) => {
    withLayoutSilence(() => {
      applyActiveImageIds(activeImageIds)
      if (settleNew && opts.settleNewInstant) {
        const i = columns.value.length - 1
        if (i >= 0) {
          settleColumnInstant(i)
          activeImageIds[i] =
            columns.value[i]?.images[0]?.id ?? activeImageIds[i] ?? null
        }
      }
      realignAllSlotsToActive(activeImageIds)
    })
  }

  const run = (attempt = 0) => {
    if (generation !== layoutGeneration) {
      release()
      return
    }

    nextTick(() => {
      requestAnimationFrame(() => {
        if (generation !== layoutGeneration) {
          release()
          return
        }

        // Always remount Lenis after structural changes — partial reuse races
        // when keyed wrappers shift slots and destroy tears down the new bind.
        remountLenisForColumns()
        observeColumns()

        const ready = columns.value.every((_, i) =>
          Boolean(columnEls[i] && trackEls[i] && lenisBySlot[i]),
        )

        if (!ready && attempt < 12) {
          run(attempt + 1)
          return
        }

        if (!ready) {
          // Last chance — refs may land one frame later.
          remountLenisForColumns()
          observeColumns()
        }

        void (async () => {
          try {
            // Flex widths must settle before spacer pads / snap targets are measured.
            await waitForStableColumnLayout()
            if (generation !== layoutGeneration) return

            await refreshColumnMetrics()
            if (generation !== layoutGeneration) return
            restorePass(true)

            // Second pass after one more layout flush — catches late height changes.
            await refreshColumnMetrics()
            if (generation !== layoutGeneration) return
            restorePass()

            // Third pass after flex has fully finished shrinking.
            await new Promise<void>((resolve) => {
              window.setTimeout(() => resolve(), 90)
            })
            if (generation !== layoutGeneration) return
            await refreshColumnMetrics()
            if (generation !== layoutGeneration) return
            restorePass()

            await nextTick()
            await new Promise<void>((resolve) => {
              requestAnimationFrame(() => resolve())
            })
            if (generation !== layoutGeneration) return
            updateAllRemoveZones()
          } finally {
            release()
          }
        })()
      })
    })
  }

  run()
})

const prefersReducedColumnMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const columnShell = (instanceId: string) =>
  showcaseEl.value?.querySelector<HTMLElement>(
    `[data-column-id="${instanceId}"]`,
  ) ?? null

const columnWrap = (instanceId: string) =>
  columnShell(instanceId)?.closest<HTMLElement>('.showcase__column-wrap') ?? null

const columnContent = (shell: HTMLElement) =>
  Array.from(shell.children).filter(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      (el.classList.contains('showcase__column') ||
        el.classList.contains('showcase__remove-zone')),
  )

const dropColumnFlag = (
  flags: typeof pendingColumns,
  instanceId: string,
) => {
  if (!flags.value[instanceId]) return
  const next = { ...flags.value }
  delete next[instanceId]
  flags.value = next
}

const revealColumnImages = (slotIndex: number) => {
  const column = columns.value[slotIndex]
  if (!column) return
  const next = { ...revealedImages.value }
  column.images.forEach((image) => {
    next[imageRevealKey(slotIndex, image.id)] = true
  })
  revealedImages.value = next
}

const freezeColumnsForLayout = () => {
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    clearSnapTimer(i)
    snappingSlot[i] = false
    settleLockUntil[i] = 0
    lastUserIntentAt[i] = 0
  }
  destroyLenis()
  stopRaf()
}

/** Keep the selected image in the vertical middle while column widths change. */
const holdColumnCenters = () => {
  for (let i = 0; i < columns.value.length; i += 1) {
    const el = columnEls[i]
    const track = trackEls[i]
    if (!el) continue
    const imageIndex =
      settledIndexes.value[i] ?? imageIndexForKey(i, activeKeys.value[i])
    if (imageIndex == null) {
      if (track) track.style.transform = ''
      continue
    }
    const target = scrollTargetForImageIndex(i, imageIndex)
    if (target) el.scrollTop = target.scroll
    const cell = queryMiddleCell(i, { logicalIndex: imageIndex })
    if (!cell || !track) continue
    // When the track is shorter than the column, scroll can't centre it.
    const cellCenter = cell.offsetTop + cell.offsetHeight / 2 - el.scrollTop
    const delta = el.clientHeight / 2 - cellCenter
    track.style.transform = Math.abs(delta) > 0.5 ? `translateY(${delta}px)` : ''
  }
}

const releaseColumnCenterHold = () => {
  for (let i = 0; i < trackEls.length; i += 1) {
    const track = trackEls[i]
    if (track) track.style.transform = ''
  }
  holdColumnCenters()
}

/** Wipe the slot from the bottom, matching the intro clip. `from` and `to` are the top inset in percent. */
const wipeClip = (shell: HTMLElement, from: number, to: number) =>
  new Promise<void>((resolve) => {
    const started = performance.now()
    const duration = COLUMN_CLIP_S * 1000
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / duration)
      const inset = from + (to - from) * power3InOut(t)
      shell.style.clipPath = `inset(${inset}% 0% 0% 0%)`
      if (t < 1) {
        requestAnimationFrame(step)
        return
      }
      resolve()
    }
    step(started)
  })

/** Open a zero-width gap. The cell stays clipped shut until the width has settled. */
const playColumnEnter = async (instanceId: string) => {
  await nextTick()
  const slotIndex = columns.value.findIndex((column) => column.instanceId === instanceId)
  if (slotIndex >= 0) revealColumnImages(slotIndex)
  const shell = columnShell(instanceId)
  const wrap = columnWrap(instanceId)
  if (!shell || !wrap) return
  const content = columnContent(shell)
  gsap.set(wrap, {
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    overflow: 'hidden',
  })
  shell.style.clipPath = CLIP_HIDDEN
  gsap.set(content, { opacity: 1 })
  dropColumnFlag(pendingColumns, instanceId)
  await nextTick()
  await gsap.to(wrap, {
    flexGrow: 1,
    duration: COLUMN_WIDTH_S,
    ease: 'power3.inOut',
    overwrite: 'auto',
    onUpdate: holdColumnCenters,
  })
  releaseColumnCenterHold()
}

/** Wipe the cell open once the width has settled and the frame is aligned. */
const playColumnContentIn = async (instanceId: string) => {
  const shell = columnShell(instanceId)
  const wrap = columnWrap(instanceId)
  if (!shell) return
  dropColumnFlag(quietColumns, instanceId)
  dropColumnFlag(leavingColumns, instanceId)
  await nextTick()
  await wipeClip(shell, 100, 0)
  shell.style.clipPath = ''
  if (wrap) gsap.set(wrap, { clearProps: 'flexGrow,flexShrink,flexBasis,minWidth,overflow' })
  gsap.set(shell, { clearProps: 'overflow,clipPath' })
  gsap.set(columnContent(shell), { clearProps: 'opacity' })
}

/** Wipe the cell shut, then collapse its width so the row closes up. */
const playColumnExit = async (instanceId: string) => {
  const shell = columnShell(instanceId)
  const wrap = columnWrap(instanceId)
  if (!shell || !wrap) return
  gsap.set(wrap, { minWidth: 0, overflow: 'hidden' })
  gsap.set(shell, { overflow: 'hidden' })
  shell.style.clipPath = CLIP_VISIBLE
  await wipeClip(shell, 0, 100)
  await gsap.to(wrap, {
    flexGrow: 0,
    flexBasis: 0,
    duration: COLUMN_WIDTH_S,
    ease: 'power3.inOut',
    overwrite: 'auto',
    onUpdate: holdColumnCenters,
  })
  releaseColumnCenterHold()
}

const replaceColumnsAnimated = async (
  nextColumns: ShowcaseColumn[],
  preserved: (string | null)[],
  enteringId: string,
  opts: { settleNewInstant?: boolean } = {},
) => {
  if (columnMotion.value) return
  columnMotion.value = true
  structuralLayoutDepth += 1
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = 0
  try {
    freezeColumnsForLayout()
    const reduced = prefersReducedColumnMotion()
    if (!reduced) {
      pendingColumns.value = { ...pendingColumns.value, [enteringId]: true }
      quietColumns.value = { ...quietColumns.value, [enteringId]: true }
      leavingColumns.value = { ...leavingColumns.value, [enteringId]: true }
    }
    columns.value = nextColumns
    const slotIndex = nextColumns.findIndex((column) => column.instanceId === enteringId)
    if (slotIndex >= 0) columnPrimed[slotIndex] = false
    syncSlotElsFromIds()

    if (!reduced) await playColumnEnter(enteringId)
    if (nextColumns.length) await restoreColumnsAfterLayout(preserved, opts)
    if (!reduced) await playColumnContentIn(enteringId)
  } finally {
    dropColumnFlag(pendingColumns, enteringId)
    dropColumnFlag(quietColumns, enteringId)
    dropColumnFlag(leavingColumns, enteringId)
    structuralLayoutDepth = Math.max(0, structuralLayoutDepth - 1)
    columnMotion.value = false
  }
}

const addColumn = () => {
  if (columnMotion.value || !canAddColumn.value) return
  const bucket = pickNextBucket()
  const column = bucket ? createColumnFromBucket(bucket) : null
  if (!column) return

  const preserved = captureActiveImageIds()
  preserved.push(column.images[0]?.id ?? null)
  void replaceColumnsAnimated(
    [...columns.value, column],
    preserved,
    column.instanceId,
    { settleNewInstant: true },
  )
}

const fileToDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })

const onUploadChange = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || !file.type.startsWith('image/')) return
  if (columnMotion.value || !canAddColumn.value) return

  let src = ''
  try {
    src = await fileToDataUrl(file)
  } catch {
    src = URL.createObjectURL(file)
  }
  if (columnMotion.value || !canAddColumn.value || !src) return

  const column = createUploadColumn(file, src)
  const preserved = captureActiveImageIds()
  preserved.push(column.images[0]?.id ?? null)
  void replaceColumnsAnimated(
    [...columns.value, column],
    preserved,
    column.instanceId,
    { settleNewInstant: true },
  )
}

const removeColumn = async (slotIndex: number) => {
  if (columnMotion.value || !canRemoveColumn.value) return
  const column = columns.value[slotIndex]
  if (!column) return

  const preserved = captureActiveImageIds().filter((_, index) => index !== slotIndex)
  leavingColumns.value = { ...leavingColumns.value, [column.instanceId]: true }
  await nextTick()
  columnMotion.value = true
  structuralLayoutDepth += 1
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = 0
  try {
    freezeColumnsForLayout()
    if (!prefersReducedColumnMotion()) await playColumnExit(column.instanceId)

    revokeColumnUrl(column)
    columns.value = columns.value.filter((_, index) => index !== slotIndex)
    syncSlotElsFromIds()

    // Clear trailing UI state; applyActiveImageIds remaps the live slots.
    const nextPads = spacerPads.value.slice()
    const nextInstant = instantDim.value.slice()
    const nextZones = removeZoneTops.value.slice()
    const nextSurrender = surrenderDim.value.slice()
    for (let i = columns.value.length; i < MAX_COLUMNS; i += 1) {
      nextPads[i] = 0
      nextInstant[i] = false
      nextZones[i] = 0
      nextSurrender[i] = false
      columnPrimed[i] = false
    }
    spacerPads.value = nextPads
    instantDim.value = nextInstant
    removeZoneTops.value = nextZones
    surrenderDim.value = nextSurrender

    if (!columns.value.length) {
      applyActiveImageIds([])
      return
    }
    await restoreColumnsAfterLayout(preserved)
  } finally {
    structuralLayoutDepth = Math.max(0, structuralLayoutDepth - 1)
    columnMotion.value = false
  }
}

type CurateCacheColumn = {
  bucketId?: string
  productId: string
  title: string
  slug?: string
  imageIds: string[]
  activeImageId: string | null
  locked?: boolean
  single?: boolean
  uploadSrc?: string
}

type CurateCache = {
  columns: CurateCacheColumn[]
  nextBucketCursor: number
}

/** v2 ignores layouts saved when the first load was four columns. */
const CURATE_CACHE_KEY = 'sba-curate-columns-v3'
const curateCache = useState<CurateCache | null>('curate-columns', () => null)
let suppressCurateCache = false
let curateCacheTimer = 0

const readCurateCache = (): CurateCache | null => {
  if (curateCache.value?.columns.length) return curateCache.value
  if (!import.meta.client) return null
  try {
    const raw = sessionStorage.getItem(CURATE_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CurateCache
    if (!parsed?.columns?.length) return null
    curateCache.value = parsed
    return parsed
  } catch {
    return null
  }
}

const writeCurateCache = (cache: CurateCache) => {
  curateCache.value = cache
  if (!import.meta.client) return
  try {
    sessionStorage.setItem(CURATE_CACHE_KEY, JSON.stringify(cache))
  } catch {
    try {
      const withoutUploads: CurateCache = {
        ...cache,
        columns: cache.columns.map((column) => ({ ...column, uploadSrc: undefined })),
      }
      sessionStorage.setItem(CURATE_CACHE_KEY, JSON.stringify(withoutUploads))
    } catch {
      /* sessionStorage is full — the in-memory cache still covers this visit */
    }
  }
}

const snapshotCurateCache = (): CurateCache => {
  const active = captureActiveImageIds()
  return {
    nextBucketCursor,
    columns: columns.value.map((column, index) => {
      const src = column.images[0]?.src
      const uploaded =
        Boolean(column.objectUrl) ||
        (Boolean(column.single) &&
          !!src &&
          (src.startsWith('data:') || src.startsWith('blob:')))
      return {
        bucketId: column.bucketId,
        productId: column.productId,
        title: column.title,
        slug: column.slug,
        imageIds: column.images.map((image) => image.id),
        activeImageId: active[index] ?? null,
        locked: column.locked || undefined,
        single: column.single || undefined,
        uploadSrc: uploaded ? src : undefined,
      }
    }),
  }
}

const columnFromCache = (cached: CurateCacheColumn): ShowcaseColumn | null => {
  if (cached.uploadSrc) {
    instanceSeq += 1
    const id = cached.imageIds[0] || `upload-img-${instanceSeq}`
    return {
      instanceId: `upload-${instanceSeq}`,
      productId: cached.productId || `upload-${instanceSeq}`,
      title: cached.title,
      images: [
        {
          id,
          src: cached.uploadSrc,
          title: cached.title,
          productTitle: cached.title,
        },
      ],
      single: true,
      locked: cached.locked,
      objectUrl: cached.uploadSrc.startsWith('blob:') ? cached.uploadSrc : undefined,
    }
  }

  const bucket = bucketPool.value.find(
    (entry) =>
      (cached.bucketId && entry.id === cached.bucketId) ||
      entry.productId === cached.productId ||
      entry.id === cached.productId,
  )
  if (!bucket?.images.length) return null
  const byId = new Map(bucket.images.map((image) => [image.id, image]))
  const ordered = cached.imageIds
    .map((id) => byId.get(id))
    .filter((image): image is ShowcaseBucketImage => Boolean(image))
  const extras = bucket.images.filter((image) => !cached.imageIds.includes(image.id))
  const images = (ordered.length ? [...ordered, ...extras] : bucket.images).map((image) => ({
    ...image,
  }))
  if (!images.length) return null
  instanceSeq += 1
  return {
    instanceId: `col-${instanceSeq}-${bucket.id || cached.productId}`,
    productId: bucket.productId || bucket.id || cached.productId,
    bucketId: bucket.id,
    title: cached.title || bucket.title,
    slug: cached.slug || bucket.slug,
    images,
    locked: cached.locked,
    single: images.length < 2,
  }
}

const restoreFromCache = () => {
  const cached = readCurateCache()
  if (!cached) return false
  const next = cached.columns
    .map((column) => columnFromCache(column))
    .filter((column): column is ShowcaseColumn => Boolean(column))
  if (!next.length || next.length !== cached.columns.length) return false

  suppressCurateCache = true
  nextBucketCursor = cached.nextBucketCursor
  columns.value = next
  applyActiveImageIds(cached.columns.map((column) => column.activeImageId))
  resetImageRevealState()
  suppressCurateCache = false
  if (motionReady && arrivalPlayed && !arrivalAnimating) {
    remountMotion({ settleImmediately: true })
  }
  return true
}

const scheduleCurateCache = () => {
  if (suppressCurateCache || !columns.value.length) return
  window.clearTimeout(curateCacheTimer)
  curateCacheTimer = window.setTimeout(() => {
    curateCacheTimer = 0
    if (suppressCurateCache || !columns.value.length) return
    writeCurateCache(snapshotCurateCache())
  }, 200)
}

watch(columns, scheduleCurateCache, { deep: true })
watch(settledIndexes, scheduleCurateCache)

const resetFromBuckets = () => {
  columns.value.forEach(revokeColumnUrl)
  instanceSeq = 0
  clearAllMotion()

  const pool = bucketPool.value
  const demo = demoShowcaseBuckets(MAX_COLUMNS)
  const sourced = (pool.length ? pool : demo).filter((bucket) => bucket.images?.length)
  const initial = sourced.slice(0, DEFAULT_COLUMNS)
  while (initial.length < DEFAULT_COLUMNS) {
    const fallback = demo[initial.length]
    if (!fallback) break
    initial.push(fallback)
  }

  // Next add continues after the initially loaded pool buckets (wraps later).
  nextBucketCursor = Math.min(DEFAULT_COLUMNS, sourced.length)

  columns.value = initial
    .map((bucket) => createColumnFromBucket(bucket))
    .filter(Boolean) as ShowcaseColumn[]

  resetImageRevealState()
  if (motionReady && arrivalPlayed && !arrivalAnimating) {
    remountMotion({ settleImmediately: true })
  }
}

watch(
  () => bucketPool.value.map((bucket) => bucket.id || bucket.title).join('|'),
  () => {
    if (arrivalAnimating) return
    if (restoreFromCache()) return
    resetFromBuckets()
  },
  { immediate: true },
)

onMounted(() => {
  motionReady = true
  if (!columns.value.length) resetFromBuckets()
  remountMotion({ intro: true })
  exploreCursorTimer = window.setTimeout(() => {
    exploreCursorTimer = 0
    if (!exploreCursorLabel.value) return
    exploreCursorLabel.value = ''
    refreshCursorLabel()
  }, EXPLORE_CURSOR_MS)
  if (COLOUR_WASH_ENABLED) {
    document.addEventListener('pointerdown', onColourDocPointerDown)
  }
})

onBeforeUnmount(() => {
  window.clearTimeout(exploreCursorTimer)
  exploreCursorTimer = 0
  dismissScrollHint()
  if (COLOUR_WASH_ENABLED) {
    document.removeEventListener('pointerdown', onColourDocPointerDown)
    window.removeEventListener('pointermove', onSpectrumPointerMove)
    window.removeEventListener('pointerup', onSpectrumPointerUp)
  }
  window.clearTimeout(layoutRealignTimer)
  layoutRealignTimer = 0
  window.clearTimeout(curateCacheTimer)
  curateCacheTimer = 0
  if (columns.value.length) writeCurateCache(snapshotCurateCache())
  resizeObserver?.disconnect()
  resizeObserver = null
  for (let i = 0; i < MAX_COLUMNS; i += 1) {
    clearSnapTimer(i)
    window.clearTimeout(toolReturnTimers[i])
    toolReturnTimers[i] = 0
  }
  destroyLenis()
  stopRaf()
  releasePageClip?.()
  if (showcaseEl.value) {
    gsap.killTweensOf(
      showcaseEl.value.querySelectorAll(
        '.showcase__column-shell, .showcase__column, .showcase__remove-zone, .showcase__adder',
      ),
    )
  }
})
</script>

<style scoped>
.showcase {
  opacity: 0;
}

.showcase--arrived {
  opacity: 1;
}

.showcase--page-clip {
  pointer-events: none;
}

.showcase--page-clip .showcase__img {
  transition: none;
}

.showcase {
  --showcase-column-gap: 0px;
  --showcase-item-gap: 0px;
  --showcase-slots: 4;
  --showcase-aspect: 1;
  --showcase-dim-opacity: 0;
  --showcase-dim-delay: 0s;
  --showcase-dim-duration: 0.12s;
  --showcase-surrender-dim-delay: 0s;
  --showcase-surrender-dim-duration: 0s;
  --showcase-reveal-duration: 0.55s;
  --showcase-adder-width: 60px;
  --showcase-ctrl-size: 44px;
  /* Tracks charcoal so outlines stay dark-on-light / light-on-dark. */
  --showcase-ctrl-outline: color-mix(in srgb, var(--charcoal) 15%, transparent);
  --showcase-ctrl-border: 1px solid var(--showcase-ctrl-outline);

  --showcase-side: 5vw;

  position: relative;
  z-index: 1;
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: transparent;
}

.showcase__columns {
  position: relative;
  display: flex;
  align-items: center;
  width: calc(100% - 2 * var(--showcase-side));
  height: 100%;
  margin-inline: auto;
  gap: var(--showcase-column-gap);
}

.showcase--restructuring {
  pointer-events: none;
}

.showcase__column-wrap {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
}

.showcase__column-wrap--pending {
  flex-grow: 0;
  flex-basis: 0;
  overflow: hidden;
}

.showcase__column-meta {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  margin: 12px 0 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1.15s ease;
}

.showcase--meta .showcase__column-meta {
  opacity: 1;
}

.showcase--surrendering .showcase__column-wrap:not(.showcase__column-wrap--held) .showcase__column-meta,
.showcase--meta .showcase__column-meta--out,
.showcase__column-meta--out {
  opacity: 0;
  transition-duration: 0.28s;
}

.showcase--surrendering .showcase__column-shell {
  overflow: hidden;
}

.showcase__column-title,
.showcase__column-product {
  margin: 0;
  font-size: clamp(9px, 1vw, 9.5px);
  letter-spacing: 0.125em;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.showcase__column-title {
  color: var(--charcoal);
}

.showcase__column-product {
  margin-top: 4px;
  color: var(--muted);
}

.showcase__column-shell {
  position: relative;
  width: 100%;
  min-width: 0;
  height: auto;
  max-height: 100%;
  border-radius: 15px;
  corner-shape: bevel;
  overflow: hidden;
}

.showcase__slot {
  width: 100%;
  aspect-ratio: var(--showcase-aspect);
  pointer-events: none;
}

.showcase__column-shell--pending {
  overflow: hidden;
}

.showcase__column-shell--pending > .showcase__column,
.showcase__column-shell--pending > .showcase__remove-zone {
  opacity: 0;
}

.showcase__column-shell--quiet .showcase__img {
  transition: none;
}

.showcase__column {
  position: absolute;
  left: 0;
  width: 100%;
  height: 100dvh;
  top: 50%;
  transform: translateY(-50%);
  z-index: 1;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.showcase__column--locked {
  touch-action: none;
  overscroll-behavior: none;
}

/* Lenis sets overflow:clip on .lenis-stopped, which drops scrollTop.
   Reel columns have to stay scrollable so a remount can re-centre the settled image. */
.showcase__column.lenis-stopped:not(.showcase__column--single) {
  overflow-x: hidden !important;
  overflow-y: auto !important;
}

.showcase__column--single {
  top: 0;
  height: 100%;
  transform: none;
  overflow: hidden;
}

.showcase__column::-webkit-scrollbar {
  display: none;
}

.showcase__track {
  display: flex;
  flex-direction: column;
  gap: var(--showcase-item-gap);
}

.showcase__spacer {
  flex: 0 0 auto;
  width: 100%;
  pointer-events: none;
}

/* Two columns: same frame as the homepage slider (80svh). Cap the slot too so the caption sits under the image. */
.showcase--duo .showcase__cell,
.showcase--duo .showcase__slot {
  max-height: 80svh;
}

.showcase--duo .showcase__column-meta {
  margin-top: 16px;
}

.showcase__cell {
  display: block;
  flex: 0 0 auto;
  width: 100%;
  max-height: 100vh;
  aspect-ratio: var(--showcase-aspect);
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  line-height: 0;
  color: inherit;
  overflow: hidden;
  opacity: 1;
  filter: grayscale(0);
  transition:
    opacity var(--showcase-dim-duration) ease,
    filter var(--showcase-dim-duration) ease;
  transition-delay: 0s;
}

.showcase__column--settled .showcase__cell:not(.showcase__cell--active) {
  opacity: var(--showcase-dim-opacity);
  filter: grayscale(1);
  pointer-events: none;
  transition-delay: 0s;
  transition-duration: 0s;
}

.showcase__column--settled.showcase__column--surrender-dim .showcase__cell:not(.showcase__cell--active) {
  transition-duration: var(--showcase-surrender-dim-duration);
  transition-delay: var(--showcase-surrender-dim-delay);
}

.showcase__column--locked.showcase__column--settled .showcase__cell:not(.showcase__cell--active) {
  transition-delay: 0s;
  transition-duration: 0s;
}

.showcase__column-shell--leaving .showcase__column--settled .showcase__cell:not(.showcase__cell--active) {
  transition-delay: 0s;
  transition-duration: 0s;
}

.showcase__column--settled .showcase__cell--active {
  opacity: 1;
  filter: grayscale(0);
  transition-delay: 0s;
}

.showcase__column--instant .showcase__cell {
  transition: none !important;
}

.showcase__cell:focus-visible {
  outline: 2px solid var(--charcoal);
  outline-offset: -2px;
}

.showcase__img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  user-select: none;
  -webkit-user-drag: none;
  opacity: 0;
  transition: opacity var(--showcase-reveal-duration) ease;
}

.showcase__img--in {
  opacity: 1;
}

.showcase__remove-zone {
  /* Sits on the photograph, so it stays dark-mode in either theme. */
  color-scheme: dark;
  --cream: var(--bg-dark);
  --charcoal: var(--text-light);
  --black: var(--text-light);
  --muted: color-mix(in srgb, var(--text-light) 45%, transparent);
  --elevated-bg: #2a2621;
  --showcase-ctrl-outline: color-mix(in srgb, var(--text-light) 15%, transparent);
  --showcase-ctrl-border: 1px solid var(--showcase-ctrl-outline);
  position: absolute;
  left: 0;
  right: 0;
  /* Stay near the cell bottom, but never below the viewport. */
  bottom: max(
    clamp(20px, 2vw, 40px),
    calc((100% - 100dvh) / 2 + clamp(20px, 2vw, 40px))
  );
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  height: var(--showcase-ctrl-size);
  pointer-events: none;
}

.showcase__remove,
.showcase__lock {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--showcase-ctrl-size);
  height: var(--showcase-ctrl-size);
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  color: var(--charcoal);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0s;
}

@media (hover: hover) and (pointer: fine) {
  .showcase__column-shell--hot:not(:has(.showcase__column--locked)) {
    overflow: visible;
    z-index: 3;
  }

  .showcase--surrendering .showcase__column-shell,
  .showcase--surrendering .showcase__column-shell--hot:not(:has(.showcase__column--locked)) {
    overflow: hidden;
  }

  .showcase__column-shell--hot .showcase__column--settled:not(.showcase__column--locked) .showcase__cell {
    opacity: 1;
    filter: grayscale(0);
    pointer-events: auto;
    transition-delay: 0s;
    transition-duration: 0.45s;
  }

  .showcase--surrendering .showcase__column-shell--hot .showcase__column--settled:not(.showcase__column--locked) .showcase__cell:not(.showcase__cell--active) {
    opacity: var(--showcase-dim-opacity);
    filter: grayscale(1);
    pointer-events: none;
    transition-duration: 0s;
    transition-delay: 0s;
  }

  .showcase__column-shell--hot .showcase__remove,
  .showcase__column-shell--hot .showcase__lock {
    opacity: 1;
    pointer-events: auto;
    transition: opacity 0.45s ease;
  }
}

.showcase__lock--on {
  opacity: 1;
  pointer-events: auto;
}

.showcase__column-shell--scrolling .showcase__remove,
.showcase__column-shell--scrolling .showcase__lock {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.showcase__remove-circle,
.showcase__lock-circle {
  position: relative;
  box-sizing: border-box;
  width: var(--showcase-ctrl-size);
  height: var(--showcase-ctrl-size);
  border: var(--showcase-ctrl-border);
  border-radius: 50%;
  background: color-mix(in srgb, var(--cream) 82%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  transition: background 0.2s ease, border-color 0.2s ease;
}

.showcase__remove:hover .showcase__remove-circle,
.showcase__remove:focus-visible .showcase__remove-circle,
.showcase__lock:hover .showcase__lock-circle,
.showcase__lock:focus-visible .showcase__lock-circle {
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
  border-color: var(--charcoal);
}

.showcase__lock--on .showcase__lock-circle {
  background: color-mix(in srgb, var(--charcoal) 8%, transparent);
  border-color: var(--charcoal);
}

.showcase__remove-minus {
  position: absolute;
  top: 50%;
  left: 50%;
  width: calc(var(--showcase-ctrl-size) * 0.4);
  height: 1px;
  background: currentColor;
  transform: translate(-50%, -50%);
}

.showcase__adder {
  position: fixed;
  right: 60px;
  bottom: calc(60px + var(--bucket-push, 0px));
  z-index: 20;
  width: auto;
  height: auto;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  gap: 15px;
  padding: 8px;
  border-radius: 100px;
  border: var(--showcase-ctrl-border);
  background: transparent;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  transition: bottom var(--bucket-close-ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.showcase__add {
  order: 1;
}

.showcase__upload {
  order: 2;
}

.showcase__colour-tool {
  order: 3;
}

.showcase__ctrl:not(.showcase__ctrl--send) {
  order: 4;
}

.showcase__ctrl--send {
  order: 5;
}

.showcase__add {
  position: relative;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: var(--showcase-ctrl-size);
  height: var(--showcase-ctrl-size);
  margin: 0;
  padding: 0;
  border: var(--showcase-ctrl-border);
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  color: var(--charcoal);
  transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}

.showcase__add:hover,
.showcase__add:focus-visible {
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
  border-color: var(--charcoal);
}

.showcase__add-icon {
  position: relative;
  width: 22px;
  height: 22px;
}

.showcase__add-arm {
  position: absolute;
  top: 50%;
  left: 50%;
  background: currentColor;
}

.showcase__add-arm--h {
  width: 14px;
  height: 1px;
  transform: translate(-50%, -50%);
}

.showcase__add-arm--v {
  width: 1px;
  height: 14px;
  transform: translate(-50%, -50%);
}

.showcase__upload {
  position: relative;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: var(--showcase-ctrl-size);
  height: var(--showcase-ctrl-size);
  margin: 0;
  padding: 0;
  border: var(--showcase-ctrl-border);
  border-radius: 50%;
  cursor: pointer;
  color: var(--charcoal);
  transition: background 0.2s ease, border-color 0.2s ease;
}

.showcase__upload:hover,
.showcase__upload:focus-within {
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
  border-color: var(--charcoal);
}

.showcase__upload--disabled {
  opacity: 0.35;
  pointer-events: none;
  cursor: default;
}

.showcase__upload-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.showcase__upload-icon {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
}

.showcase__tooltip {
  position: absolute;
  top: 50%;
  right: calc(100% + 0.55rem + 10px);
  z-index: 2;
  padding: 0.35rem 0.55rem;
  font-size: var(--text-xs);
  color: var(--charcoal);
  white-space: nowrap;
  background: var(--elevated-bg);
  border-radius: 6px;
  opacity: 0;
  pointer-events: none;
  transform: translateY(-50%) translateX(2px);
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.showcase__tooltip--above {
  top: auto;
  right: auto;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%) translateY(2px);
}

.showcase__add:hover .showcase__tooltip,
.showcase__add:focus-visible .showcase__tooltip,
.showcase__upload:hover .showcase__tooltip,
.showcase__upload:focus-within .showcase__tooltip,
.showcase__ctrl:hover .showcase__tooltip,
.showcase__ctrl:focus-visible .showcase__tooltip,
.showcase__lock:hover .showcase__tooltip,
.showcase__lock:focus-visible .showcase__tooltip,
.showcase__remove:hover .showcase__tooltip,
.showcase__remove:focus-visible .showcase__tooltip {
  opacity: 1;
  transform: translateY(-50%) translateX(0);
}

.showcase__lock:hover .showcase__tooltip--above,
.showcase__lock:focus-visible .showcase__tooltip--above,
.showcase__remove:hover .showcase__tooltip--above,
.showcase__remove:focus-visible .showcase__tooltip--above {
  transform: translateX(-50%) translateY(0);
}

.showcase__colour-tool {
  position: relative;
}

.showcase__colour-icon {
  display: block;
}

.showcase__colour-dot {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--cream) 70%, transparent);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--charcoal) 25%, transparent);
}

.showcase__ctrl--colour-active {
  border-color: var(--charcoal);
}

.showcase__colour-popover {
  position: absolute;
  top: 50%;
  right: calc(100% + 0.75rem);
  z-index: 30;
  width: 220px;
  padding: 0.75rem;
  border: var(--showcase-ctrl-border);
  border-radius: 16px;
  background: color-mix(in srgb, var(--cream) 92%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 12px 32px var(--shadow-color, rgba(0, 0, 0, 0.12));
  transform: translateY(-50%);
}

.showcase__spectrum {
  position: relative;
  width: 100%;
  aspect-ratio: 1.15;
  border-radius: 10px;
  cursor: crosshair;
  touch-action: none;
  background:
    linear-gradient(to top, #000, transparent),
    linear-gradient(to right, #fff, transparent),
    hsl(calc(var(--spectrum-hue) * 1deg), 100%, 50%);
  overflow: hidden;
}

.showcase__spectrum-thumb {
  position: absolute;
  width: 14px;
  height: 14px;
  border: 1.5px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.showcase__hue {
  display: block;
  margin-top: 0.65rem;
}

.showcase__hue-input {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 12px;
  margin: 0;
  border-radius: 999px;
  background: linear-gradient(
    to right,
    hsl(0, 100%, 50%),
    hsl(60, 100%, 50%),
    hsl(120, 100%, 50%),
    hsl(180, 100%, 50%),
    hsl(240, 100%, 50%),
    hsl(300, 100%, 50%),
    hsl(360, 100%, 50%)
  );
  outline: none;
  cursor: pointer;
}

.showcase__hue-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid #fff;
  background: transparent;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  cursor: pointer;
}

.showcase__hue-input::-moz-range-thumb {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid #fff;
  background: transparent;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  cursor: pointer;
}

.showcase__colour-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-top: 0.7rem;
}

.showcase__colour-preview {
  flex-shrink: 0;
  width: 1.15rem;
  height: 1.15rem;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--charcoal) 20%, transparent);
}

.showcase__colour-hex {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0.2rem 0.35rem;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  letter-spacing: 0.04em;
  outline: none;
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}

.showcase__colour-hex:hover {
  color: var(--charcoal);
  border-color: color-mix(in srgb, var(--charcoal) 14%, transparent);
}

.showcase__colour-hex:focus {
  color: var(--charcoal);
  border-color: color-mix(in srgb, var(--charcoal) 28%, transparent);
  background: color-mix(in srgb, var(--charcoal) 4%, transparent);
}

.showcase__colour-clear {
  flex-shrink: 0;
  margin: 0;
  padding: 0.2rem 0.45rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.showcase__colour-clear:hover:not(:disabled),
.showcase__colour-clear:focus-visible:not(:disabled) {
  color: var(--charcoal);
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
}

.showcase__colour-clear:disabled {
  opacity: 0.35;
  cursor: default;
}

.showcase__wash {
  position: fixed;
  top: 0;
  bottom: 0;
  left: calc(var(--selections-panel-width) + var(--boards-panel-width));
  right: 0;
  z-index: 4;
  pointer-events: none;
  mix-blend-mode: color;
  transition: left 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.showcase__ctrl {
  position: relative;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: var(--showcase-ctrl-size);
  height: var(--showcase-ctrl-size);
  margin: 0;
  padding: 0;
  border: var(--showcase-ctrl-border);
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
  color: var(--charcoal);
  transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}

.showcase__ctrl:hover:not(:disabled),
.showcase__ctrl:focus-visible:not(:disabled) {
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
  border-color: var(--charcoal);
}

.showcase__ctrl:disabled {
  opacity: 0.35;
  cursor: default;
}

.showcase__ctrl-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
}

.showcase__ctrl--send {
  border-color: #c62828;
  background: #c62828;
  color: #fff;
}

.showcase__ctrl--send:hover:not(:disabled),
.showcase__ctrl--send:focus-visible:not(:disabled) {
  background: #b71c1c;
  border-color: #b71c1c;
  color: #fff;
}

.showcase__mode {
  position: fixed;
  left: 50%;
  bottom: calc(60px + var(--bucket-push, 0px));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translateX(-50%);
  transition: bottom var(--bucket-close-ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.showcase__onboard {
  position: fixed;
  left: 50%;
  bottom: calc(60px + var(--bucket-push, 0px) + var(--showcase-ctrl-size) + 4vh + 40px);
  z-index: 19;
  transform: translate(-50%, -100%);
  pointer-events: none;
  opacity: 0;
  filter: blur(8px);
  transition:
    opacity 0.9s ease,
    filter 0.9s ease,
    bottom var(--bucket-close-ms) cubic-bezier(0.22, 1, 0.36, 1);
}

.showcase__onboard--ready {
  opacity: 1;
  filter: blur(0);
}

.showcase__onboard--gone {
  opacity: 0;
  filter: blur(10px);
  transition-duration: 1.1s;
}

.showcase__onboard-text {
  max-width: none;
  width: max-content;
  font-family: var(--lacquer);
  font-size: clamp(1.35rem, 2.8vw, 1.85rem);
  font-weight: 400;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: var(--charcoal);
  overflow: visible;
  pointer-events: auto;
}

.showcase__onboard-text :deep(.dissolve-text__measure) {
  font: inherit;
  letter-spacing: inherit;
  color: inherit;
}

.showcase__surrender {
  position: relative;
  box-sizing: border-box;
  min-height: var(--showcase-ctrl-size);
  margin: 0;
  padding: 0 1.25rem;
  border: var(--showcase-ctrl-border);
  border-radius: 0;
  background: transparent;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  color: var(--charcoal);
  font-size: var(--text-sm);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition:
    color 0.2s ease,
    background 0.2s ease,
    border-color 0.2s ease;
}

.showcase__surrender:hover:not(:disabled),
.showcase__surrender:focus-visible:not(:disabled) {
  border-color: var(--charcoal);
}

.showcase__surrender:disabled {
  opacity: 0.35;
  cursor: default;
}

@media (max-width: 1100px) {
  .showcase {
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: var(--showcase-side);
    touch-action: pan-x;
  }

  .showcase__columns {
    width: max-content;
    max-width: none;
    height: 100%;
    margin-inline: 0;
    padding-inline: var(--showcase-side);
  }

  .showcase__column-wrap {
    flex: 0 0 min(82vw, 540px);
    scroll-snap-align: start;
  }

  .showcase__column {
    touch-action: pan-y;
  }
}

@media (max-width: 860px) {
  .showcase__adder,
  .showcase__mode {
    bottom: calc(16px + var(--stack-clearance, 0px));
  }

  .showcase__onboard {
    bottom: calc(16px + var(--stack-clearance, 0px) + var(--showcase-ctrl-size) + 4vh + 40px);
  }

  .showcase__adder {
    right: 16px;
  }

  :global(html.bucket-push) .showcase__adder,
  :global(html.bucket-push) .showcase__mode {
    bottom: calc(16px + var(--bucket-push, 0px));
  }

  :global(html.bucket-push) .showcase__onboard {
    bottom: calc(16px + var(--bucket-push, 0px) + var(--showcase-ctrl-size) + 4vh + 40px);
  }
}

@media (max-width: 767px) {
  .showcase {
    padding-bottom: var(--stack-clearance);
  }
}
</style>
