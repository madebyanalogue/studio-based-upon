<template>
  <div class="products">
    <section
      class="products__header section"
      :class="{ 'products__header--title-front': titleFront }"
    >
      <svg class="products__title-filter" viewBox="0 0 0 0" aria-hidden="true" focusable="false">
        <defs>
          <filter
            :id="titleFilterId"
            x="-40%"
            y="-40%"
            width="180%"
            height="180%"
            color-interpolation-filters="sRGB"
          >
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 255 -140"
            />
          </filter>
        </defs>
      </svg>
      <h4
        ref="titleEl"
        class="h1 products__title"
        :class="{ 'products__title--pending': !titlePaintReady }"
        :style="{ filter: titleBaseFilter, WebkitFilter: titleBaseFilter }"
      >
        {{ titleText }}
      </h4>
      <p v-if="pageDescription" class="products__intro">{{ pageDescription }}</p>
    </section>

    <div
      ref="dockEl"
      class="products__dock"
      :class="{ 'products__dock--away': dockAway }"
    >
      <SlidingPill
        class="products__mode"
        label="Grid layout"
        :options="gridModeOptions"
        :model-value="evenGrid ? 'uniform' : 'organic'"
        @update:model-value="setGridMode($event === 'uniform')"
      />
      <div class="products__filter-tool interface" role="search" aria-label="Filter materials and forms">
        <MorphingSelect
          ref="filterSelectEl"
          label="Filter by type"
          :direction="phoneUi ? 'up' : filterMenuDirection"
          :plain="phoneUi"
          :options="filterSelectOptions"
          :model-value="activeFilter"
          @update:model-value="selectFilter"
        />
        <div
          ref="searchEl"
          class="products__search type-chip"
          :class="{
            'products__search--open': searchExpanded,
            'type-chip--active': isSearchUiActive,
          }"
        >
          <button
            type="button"
            class="products__search-toggle"
            :aria-expanded="searchExpanded"
            :aria-controls="searchInputId"
            aria-label="Search materials and forms"
            @click="openSearch"
          >
            <span class="products__search-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            </span>
          </button>
          <input
            :id="searchInputId"
            ref="searchInputEl"
            v-model="searchQuery"
            type="search"
            class="products__search-input"
            placeholder="Search"
            aria-label="Search materials and forms"
            :tabindex="searchExpanded ? 0 : -1"
            @focus="searchOpen = true"
            @keydown.escape.prevent="collapseSearch"
          />
          <button
            type="button"
            class="products__search-clear"
            aria-label="Clear search"
            :tabindex="isSearchUiActive ? 0 : -1"
            @click.prevent="clearSearch"
          >
            <span class="products__search-x" aria-hidden="true">
              <span class="products__search-x-arm" />
              <span class="products__search-x-arm" />
            </span>
          </button>
        </div>
      </div>
    </div>

    <section class="products__grid-wrap section section--wide">
      <div
        ref="gridEl"
        class="products__grid"
        :class="{
          'products__grid--revealed': gridRevealed,
          'products__grid--animating': gridAnimating,
          'products__grid--even': evenGrid,
          'products__grid--filtered': listFiltered,
        }"
      >
        <template v-for="(row, rowIndex) in displayRows" :key="row.slotKey">
          <div
            v-if="row.empty"
            class="products__spacer"
            :class="spacerClass(row, rowIndex)"
            :style="spacerStyle(row, rowIndex)"
            :data-flip-id="row.slotKey"
            aria-hidden="true"
          />
          <ProductCard
            v-else
            :class="[
              archiveMeta(row.item, rowIndex).className,
              { 'is-filtered-out': visibilitySeeded && !visibleIds.has(row.item._id) },
            ]"
            :item="row.item"
            :image-url="cardImage(row.item)"
            :order-label="orderLabel(row.item._id)"
            :flip-id="row.item._id"
            :forced-image-index="row.forcedImageIndex"
            :lock-image="row.lockImage"
            :expand-on-click="EXPAND_GALLERY_ON_CLICK && !row.lockImage"
            :style="archiveMeta(row.item, rowIndex).style"
            :data-flip-id="row.item._id"
            @expand="expandGallery(row.item._id)"
          />
        </template>
      </div>
      <p v-if="!visibleCount" class="products__empty">
        No items match those filters.
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import { Flip } from 'gsap/Flip'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import type Lenis from 'lenis'
import {
  ARCHIVE_PDP_CLOSE_EASE,
  ARCHIVE_PDP_CLOSE_S,
  ARCHIVE_PDP_OPEN_EASE,
  ARCHIVE_PDP_OPEN_S,
} from '~/composables/useProductOverlay'
import {
  libraryFilterKey,
  parseLibraryFilterKey,
  type FormalItem,
} from '~/composables/demoData'
import { uniqueImageUrls, productGalleryFrames, productCoverFrame } from '~/composables/productImages'
import type { LibraryItem } from '~/composables/useLibraryCatalog'
import { GRID_RATIO_AR } from '~/composables/useLibraryCatalog'
import { IMAGE_WIDTH } from '~/composables/useSanityImage'

// Custom intro/outro own the leave — skip the global page opacity fade.
definePageMeta({
  pageTransition: false,
})

/** Match InfiniteSplitSlider gooey melt. */
const TITLE_BLUR_MAX = 75
/** Scroll distance after stick before title is fully melted out. */
const TITLE_GOOEY_SCROLL_VH = 0.48
/** Thumbnail clip-mask out / in (shared with title swap timing). */
const CLIP_OUT_DUR = 0.85
const CLIP_IN_DUR = 0.95
/** Title gooey-in — slower than clip so the melt reads clearly. */
const TITLE_GOOEY_IN_DUR = 1.85
/** PDP open — long enough that the melt stays with the flip, not ahead of it. */
const TITLE_PDP_GOOEY_OUT_DUR = 1.2
/** Beat after paint before intro clip/title starts. */
const INTRO_START_DELAY_MS = 100
/** Title gooeys in shortly after thumbnails begin. */
const INTRO_TITLE_DELAY_MS = 320

/**
 * TEMP: first click fans gallery images into the grid; those tiles open the PDP.
 * Set to `false` to restore open-PDP-on-click + thumbnail arrows.
 */
const EXPAND_GALLERY_ON_CLICK = false

type GridRow = {
  /** Stable Vue key — survives product swaps so the Flip shell DOM stays put. */
  slotKey: string
  item: LibraryItem
  /** Locked gallery frame when expanded; null = normal card behaviour. */
  forcedImageIndex: number | null
  lockImage: boolean
  /** Blank spacer after an expanded gallery. */
  empty?: boolean
  /** Uniform-grid rest cell — not tied to a product. */
  hole?: boolean
}

type FacetId = 'series' | 'feature' | 'materiality' | 'colour'

type LibraryPrefs = {
  filter: string
  series: string[]
  feature: string[]
  materiality: string[]
  colours: string[]
  search: string
  columns: number
}

const { items } = await useLibraryCatalog()
const { imageUrl } = useSanityImage()
const { libraryFilters: pageFilters } = useSiteSettings()
const {
  pendingGridSwap,
  isOpen: productOverlayOpen,
  archiveGridMotion,
  archiveScatterCovering,
  getFlipSource,
  flipSourceIsArchiveGrid,
} = useProductOverlay()

/**
 * Client display order — can diverge from catalog after PDP close swaps the
 * Flip shell with the product that actually closed.
 */
const gridOrderIds = ref<string[] | null>(null)

watch(
  items,
  (list) => {
    const ids = (list as LibraryItem[]).map((item) => item._id)
    if (!gridOrderIds.value) {
      gridOrderIds.value = ids
      return
    }
    const alive = new Set(ids)
    const kept = gridOrderIds.value.filter((id) => alive.has(id))
    const keptSet = new Set(kept)
    const added = ids.filter((id) => !keptSet.has(id))
    gridOrderIds.value = [...kept, ...added]
  },
  { immediate: true },
)

const orderedItems = computed(() => {
  const list = items.value as LibraryItem[]
  const order = gridOrderIds.value
  if (!order?.length) return list
  const byId = new Map(list.map((item) => [item._id, item]))
  return order
    .map((id) => byId.get(id))
    .filter((item): item is LibraryItem => !!item)
})

const swapGridProducts = (shellId: string, closingId: string) => {
  if (!shellId || !closingId || shellId === closingId) return
  const order = [...(gridOrderIds.value ?? (items.value as LibraryItem[]).map((i) => i._id))]
  const i = order.indexOf(shellId)
  const j = order.indexOf(closingId)
  if (i < 0 || j < 0) return
  ;[order[i], order[j]] = [order[j], order[i]]
  gridOrderIds.value = order

  // Visibility is keyed by product id — swap flags so the shell stays painted.
  if (visibilitySeeded.value) {
    const next = new Set(visibleIds.value)
    const shellVisible = next.has(shellId)
    const closingVisible = next.has(closingId)
    if (shellVisible) next.add(closingId)
    else next.delete(closingId)
    if (closingVisible) next.add(shellId)
    else next.delete(shellId)
    visibleIds.value = next
  }
}

// Apply shell ↔ closing swap synchronously before Flip measures the shell.
watch(
  pendingGridSwap,
  (swap) => {
    if (!swap) return
    swapGridProducts(swap.shellId, swap.closingId)
    pendingGridSwap.value = null
  },
  { flush: 'sync' },
)

/**
 * MWG 119 — opening a product from this grid pushes every other visible tile
 * straight away from the clicked image. They fly home when the PDP closes.
 */
const SCATTER_OPEN = { duration: ARCHIVE_PDP_OPEN_S, ease: ARCHIVE_PDP_OPEN_EASE }
const SCATTER_CLOSE = { duration: ARCHIVE_PDP_CLOSE_S, ease: ARCHIVE_PDP_CLOSE_EASE }
/** Above the product overlay (350) so the fade doesn't hide the flight, under the Flip flyer (360). */
const SCATTER_Z = 352

type ScatteredTile = {
  host: HTMLElement
  clone: HTMLElement
  left: number
  top: number
}

let scattered: ScatteredTile[] = []
let scatterReturnTimer = 0

const holdGridMeta = () => {
  gridEl.value?.classList.add('products__grid--meta-hold')
}

const releaseGridMeta = () => {
  gridEl.value?.classList.remove('products__grid--meta-hold')
}

const tileInViewport = (rect: DOMRect) =>
  rect.bottom > 0 &&
  rect.right > 0 &&
  rect.top < window.innerHeight &&
  rect.left < window.innerWidth

const clearScatteredTiles = () => {
  window.clearTimeout(scatterReturnTimer)
  scatterReturnTimer = 0
  scattered.forEach(({ host, clone }) => {
    gsap.killTweensOf(clone)
    clone.remove()
    host.style.removeProperty('visibility')
  })
  scattered = []
  archiveScatterCovering.value = false
}

const scatterArchiveGrid = (source: HTMLElement) => {
  clearScatteredTiles()
  const grid = source.closest('.products__grid')
  if (!grid) return

  const images = [...grid.querySelectorAll<HTMLImageElement>('.product-card__image')]
  const index = images.findIndex((image) => image === source)
  if (index < 0) return

  const rects = images.map((image) => image.getBoundingClientRect())
  const origin = rects[index]
  if (!origin?.width || !origin.height) return
  const originX = origin.left + origin.width / 2
  const originY = origin.top + origin.height / 2
  const push = Math.hypot(window.innerWidth, window.innerHeight) * 0.9

  images.forEach((image, i) => {
    if (i === index) return
    const rect = rects[i]
    if (!rect || !rect.width || !rect.height || !tileInViewport(rect)) return

    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let vx = cx - originX
    let vy = cy - originY
    const len = Math.hypot(vx, vy) || 1
    vx /= len
    vy /= len

    const media = image.closest('.product-card__media')
    const host = media instanceof HTMLElement ? media : image
    const hostRect = host.getBoundingClientRect()
    const clone = host.cloneNode(true) as HTMLElement
    clone.setAttribute('aria-hidden', 'true')
    clone.removeAttribute('href')
    // The clone leaves `.product-card`, so saved dim (0.1) and hidden hearts
    // would otherwise fall back to full opacity. Freeze the live look first.
    const liveImages = [...host.querySelectorAll<HTMLImageElement>('img')]
    clone.querySelectorAll<HTMLImageElement>('img').forEach((img, i) => {
      const live = liveImages[i]
      if (!live) return
      const fit = getComputedStyle(live)
      img.style.transition = 'none'
      img.style.objectFit = fit.objectFit
      img.style.objectPosition = fit.objectPosition
      img.style.opacity = fit.opacity
    })
    const liveHeart = host.querySelector<HTMLElement>('.product-card__add')
    const cloneHeart = clone.querySelector<HTMLElement>('.product-card__add')
    if (liveHeart && cloneHeart) {
      cloneHeart.style.transition = 'none'
      cloneHeart.style.opacity = getComputedStyle(liveHeart).opacity
    }
    Object.assign(clone.style, {
      position: 'fixed',
      left: `${hostRect.left}px`,
      top: `${hostRect.top}px`,
      width: `${hostRect.width}px`,
      height: `${hostRect.height}px`,
      margin: '0',
      zIndex: String(SCATTER_Z),
      pointerEvents: 'none',
      transition: 'none',
    })
    document.body.appendChild(clone)
    host.style.visibility = 'hidden'

    const tile: ScatteredTile = {
      host,
      clone,
      left: hostRect.left,
      top: hostRect.top,
    }
    scattered.push(tile)
    archiveScatterCovering.value = true
    gsap.to(clone, {
      x: vx * push,
      y: vy * push,
      duration: SCATTER_OPEN.duration,
      ease: SCATTER_OPEN.ease,
      overwrite: true,
    })
  })
}

const returnScatteredTiles = () => {
  const tiles = scattered
  scattered = []
  if (!tiles.length) {
    archiveScatterCovering.value = false
    return
  }
  archiveScatterCovering.value = true

  gsap.to(
    tiles.map((tile) => tile.clone),
    {
      x: (i: number) => {
        const home = tiles[i]?.host.getBoundingClientRect()
        return (home?.left ?? tiles[i]?.left ?? 0) - (tiles[i]?.left ?? 0)
      },
      y: (i: number) => {
        const home = tiles[i]?.host.getBoundingClientRect()
        return (home?.top ?? tiles[i]?.top ?? 0) - (tiles[i]?.top ?? 0)
      },
      duration: SCATTER_CLOSE.duration,
      ease: SCATTER_CLOSE.ease,
      stagger: { each: 0.005, from: 'random' },
      overwrite: true,
      onComplete: () => {
        tiles.forEach(({ host, clone }) => {
          host.style.removeProperty('visibility')
          clone.remove()
        })
        archiveScatterCovering.value = false
      },
    },
  )
}

if (import.meta.client) {
  watch(
    archiveGridMotion,
    (phase) => {
      if (phase === 'open') {
        const source = getFlipSource()
        if (!source || !flipSourceIsArchiveGrid()) return
        scatterArchiveGrid(source)
        return
      }
      if (phase === 'close') {
        holdGridMeta()
        returnScatteredTiles()
        void restoreTitleAfterProduct()
        window.setTimeout(
          releaseGridMeta,
          prefersReducedMotion() ? 0 : ARCHIVE_PDP_CLOSE_S * 1000,
        )
      }
    },
    { flush: 'sync' },
  )

  watch(productOverlayOpen, (open) => {
    if (open) {
      if (flipSourceIsArchiveGrid()) {
        void meltTitleForProduct()
        hideArchiveDock()
      }
      return
    }
    showArchiveDock()
    if (scattered.length) clearScatteredTiles()
    void restoreTitleAfterProduct()
  })
}

/** Product ids whose galleries have been fanned into the grid. */
const expandedIds = ref<Set<string>>(new Set())

const galleryImageCount = (item: LibraryItem) => {
  const urls = uniqueImageUrls(
    ...productGalleryFrames(item).map((asset) =>
      asset ? imageUrl(asset, IMAGE_WIDTH.thumb) : '',
    ),
  )
  return urls.length
}

const hashSeed = (value: string) => {
  let hash = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const mulberry32 = (seed: number) => {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Drop 2–3 empty cells into each 7-up row. Seeded so the same set stays still. */
const packUniformHoles = (rows: GridRow[]) => {
  if (!rows.length) return rows
  const rand = mulberry32(hashSeed(rows.map((row) => row.slotKey).join('|')))
  const packed: GridRow[] = []
  let index = 0
  let holeN = 0
  while (index < rows.length) {
    const remaining = rows.length - index
    let holeCount = 2 + Math.floor(rand() * 2)
    let take = 7 - holeCount
    if (take > remaining) {
      take = remaining
      holeCount = Math.max(0, Math.min(3, 7 - take))
    }
    const total = take + holeCount
    const holeAt = new Set<number>()
    while (holeAt.size < holeCount) holeAt.add(Math.floor(rand() * total))
    let taken = 0
    for (let cell = 0; cell < total; cell += 1) {
      if (holeAt.has(cell)) {
        packed.push({
          slotKey: `hole-${holeN}`,
          item: rows[index]!.item,
          forcedImageIndex: null,
          lockImage: true,
          empty: true,
          hole: true,
        })
        holeN += 1
      } else {
        packed.push(rows[index + taken]!)
        taken += 1
      }
    }
    index += take
  }
  return packed
}

const displayRows = computed<GridRow[]>(() => {
  const rows: GridRow[] = []
  orderedItems.value.forEach((item, slotIndex) => {
    const count = galleryImageCount(item)
    if (EXPAND_GALLERY_ON_CLICK && expandedIds.value.has(item._id) && count > 1) {
      for (let index = 0; index < count; index++) {
        rows.push({
          slotKey: `slot-${slotIndex}::${index}`,
          item,
          forcedImageIndex: index,
          lockImage: true,
        })
      }
      rows.push({
        slotKey: `slot-${slotIndex}::spacer`,
        item,
        forcedImageIndex: null,
        lockImage: true,
        empty: true,
      })
      return
    }
    rows.push({
      slotKey: `slot-${slotIndex}`,
      item,
      forcedImageIndex: null,
      lockImage: false,
    })
  })
  if (!evenGrid.value) return rows
  const visible = rows.filter(
    (row) => !visibilitySeeded.value || visibleIds.value.has(row.item._id),
  )
  const hidden = rows.filter(
    (row) => visibilitySeeded.value && !visibleIds.value.has(row.item._id),
  )
  return [...packUniformHoles(visible), ...hidden]
})

const expandGallery = (productId: string) => {
  if (!EXPAND_GALLERY_ON_CLICK) return
  if (expandedIds.value.has(productId)) return
  expandedIds.value = new Set([...expandedIds.value, productId])
}

const pageQuery = `*[_type == "materialsAndFormsPage"][0] {
  seoTitle,
  seoDescription,
  heroTitle,
  heroSubtitle
}`

const { data: pageData } = await useAsyncData('materialsAndFormsPage', () =>
  $fetch('/api/sanity/query', { method: 'POST', body: { query: pageQuery } })
    .then((r: { result?: unknown }) => r?.result ?? null)
    .catch(() => null),
)

const pageTitle = computed(
  () =>
    (pageData.value as { heroTitle?: string } | null)?.heroTitle ||
    'Materials & Forms',
)
const pageDescription = computed(() => {
  const subtitle = (pageData.value as { heroSubtitle?: string } | null)?.heroSubtitle
  return typeof subtitle === 'string' ? subtitle.trim() : ''
})

const titleEl = ref<HTMLElement | null>(null)
const titleText = ref(
  (pageData.value as { heroTitle?: string } | null)?.heroTitle || 'Materials & Forms',
)
/**
 * Keep the heading fully hidden (incl. during page-enter fade) until the
 * gooey-in has words parked at opacity 0 / full blur, then paint + animate.
 */
const titlePaintReady = ref(false)
/** Lift the heading above the product overlay while it melts. */
const titleFront = ref(false)
const titleFilterId = `maf-title-goo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const titleBaseFilter = `url(#${titleFilterId}) blur(0.25px)`

let titleSplitInstance: InstanceType<typeof SplitText> | null = null
let titleGooeyTrigger: ScrollTrigger | null = null
let titleGooeyBooted = false
let titleSwapLock = false
/** Product overlay owns the title until it has melted back in. */
let titleHeldForProduct = false
let titleRestoreStarted = false
/** Bumps when a product melt starts, so a late restore cannot clear it. */
let titleProductGen = 0
let titleSwapGen = 0
let titleSwapTween: gsap.core.Tween | null = null
let titleSwapAbort: (() => void) | null = null

const prefersReducedMotion = () =>
  import.meta.client &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const titleWords = () =>
  (titleEl.value?.querySelectorAll('.products__title-word') ||
    []) as NodeListOf<Element> | never[]

const applyTitleGooey = (effect: number) => {
  if (titleSwapLock) return
  const t = Math.max(0, Math.min(1, effect))
  const words = titleWords()
  if (!words.length) {
    if (titleEl.value) gsap.set(titleEl.value, { opacity: t })
    return
  }
  if (prefersReducedMotion()) {
    gsap.set(words, { filter: 'none', opacity: t })
    return
  }
  gsap.set(words, {
    filter: `blur(${TITLE_BLUR_MAX * (1 - t)}px)`,
    opacity: t,
  })
}

const abortTitleSwapTween = () => {
  const tween = titleSwapTween
  const abort = titleSwapAbort
  titleSwapTween = null
  titleSwapAbort = null
  tween?.kill()
  abort?.()
}

const gooeyTween = (targets: gsap.TweenTarget, vars: gsap.TweenVars) =>
  new Promise<void>((resolve) => {
    abortTitleSwapTween()
    let settled = false
    const settle = () => {
      if (settled) return
      settled = true
      titleSwapAbort = null
      titleSwapTween = null
      resolve()
    }
    titleSwapAbort = settle
    titleSwapTween = gsap.to(targets, {
      ...vars,
      onComplete: settle,
    })
  })

const teardownTitleGooey = () => {
  abortTitleSwapTween()
  titleSwapLock = false
  titleGooeyTrigger?.kill()
  titleGooeyTrigger = null
  titleSplitInstance?.revert()
  titleSplitInstance = null
  if (titleEl.value) gsap.set(titleEl.value, { clearProps: 'opacity,filter' })
  // Stay pending — never flash solid type between teardown and the next setup.
  titlePaintReady.value = false
}

const resplitTitleWords = () => {
  titleSplitInstance?.revert()
  titleSplitInstance = null
  if (!titleEl.value || prefersReducedMotion()) return
  titleSplitInstance = new SplitText(titleEl.value, {
    type: 'words',
    wordsClass: 'products__title-word',
  })
}

const scrollTitleEffect = () =>
  titleGooeyTrigger ? 1 - titleGooeyTrigger.progress : 1

/** Gooey-melt the current page title out (text stays until titleGooeyIn). */
const titleGooeyOut = async (duration = CLIP_OUT_DUR, ease = 'power2.in') => {
  if (!import.meta.client || !titleEl.value || !titleGooeyBooted) return
  if (prefersReducedMotion()) {
    applyTitleGooey(0)
    return
  }

  const gen = ++titleSwapGen
  abortTitleSwapTween()
  titleSwapLock = true

  const outWords = Array.from(titleWords())
  const outTarget = outWords.length ? outWords : titleEl.value

  await gooeyTween(outTarget, {
    filter: outWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
    duration,
    ease,
  })

  if (gen !== titleSwapGen) return
}

/** Swap title copy and gooey-melt it in. */
const titleGooeyIn = async (next: string, forcedEffect?: number) => {
  if (!import.meta.client || !titleEl.value) {
    titleText.value = next
    return
  }

  const gen = titleSwapGen
  titleSwapLock = true

  titleSplitInstance?.revert()
  titleSplitInstance = null
  if (titleEl.value) gsap.set(titleEl.value, { clearProps: 'opacity' })
  titleText.value = next
  await nextTick()
  if (!titleEl.value || gen !== titleSwapGen) return

  resplitTitleWords()
  const inWords = Array.from(titleWords())
  const inTarget = inWords.length ? inWords : titleEl.value
  // After filter scroll-to-top, ScrollTrigger progress can still read as scrolled
  // for a frame — allow callers to force a fully-visible land.
  const targetEffect =
    forcedEffect != null ? forcedEffect : scrollTitleEffect()

  if (prefersReducedMotion()) {
    titleSwapLock = false
    titlePaintReady.value = true
    applyTitleGooey(targetEffect)
    return
  }

  gsap.set(inTarget, {
    filter: inWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
  })
  // Reveal only once parked in the gooey-out state — never solid type first.
  titlePaintReady.value = true

  await gooeyTween(inTarget, {
    filter: inWords.length
      ? `blur(${TITLE_BLUR_MAX * (1 - targetEffect)}px)`
      : undefined,
    opacity: targetEffect,
    duration: TITLE_GOOEY_IN_DUR,
    ease: 'power3.out',
  })

  if (gen !== titleSwapGen) return
  titleSwapLock = false
  applyTitleGooey(targetEffect)
}

/** Put the title back to sharp type so the next melt can gooey, not just fade. */
const parkTitleSharp = () => {
  const words = Array.from(titleWords())
  if (words.length && !prefersReducedMotion()) {
    gsap.set(words, { filter: 'blur(0px)', opacity: 1 })
    return
  }
  if (titleEl.value) gsap.set(titleEl.value, { opacity: 1 })
}

const dockEl = ref<HTMLElement | null>(null)
const filterSelectEl = ref<{ close?: (restoreFocus?: boolean) => void } | null>(null)
/** Starts away so the filter + grid select rise in on first paint. */
const dockAway = ref(true)
/** Filter sits in document flow on mobile, so the menu opens down. */
const filterMenuDirection = ref<'up' | 'down'>('up')
const ARCHIVE_INLINE_DOCK_MQ = '(max-width: 860px)'
const ARCHIVE_PHONE_MQ = '(max-width: 767px)'
const archiveDockIsInline = () =>
  import.meta.client && window.matchMedia(ARCHIVE_INLINE_DOCK_MQ).matches
const archiveIsPhone = () =>
  import.meta.client && window.matchMedia(ARCHIVE_PHONE_MQ).matches
const phoneUi = ref(false)
const syncFilterMenuDirection = () => {
  phoneUi.value = archiveIsPhone()
  filterMenuDirection.value = phoneUi.value
    ? 'up'
    : archiveDockIsInline()
      ? 'down'
      : 'up'
}
let dockTween: gsap.core.Tween | null = null
let headerTween: gsap.core.Tween | null = null

const archiveHeader = () => document.querySelector<HTMLElement>('.header')

const dockTravel = () => {
  const dock = dockEl.value
  if (!dock) return 180
  const bottom = parseFloat(getComputedStyle(dock).bottom) || 0
  return dock.offsetHeight + bottom + 24
}

const parkArchiveDockOffscreen = () => {
  const dock = dockEl.value
  if (!dock) return
  dockTween?.kill()
  if (archiveDockIsInline()) {
    dockAway.value = false
    gsap.set(dock, { y: 0, clearProps: 'transform' })
    return
  }
  dockAway.value = true
  gsap.set(dock, { y: dockTravel() })
}

const riseArchiveDock = () => {
  const dock = dockEl.value
  if (!dock) return Promise.resolve()
  dockTween?.kill()
  if (archiveDockIsInline() || prefersReducedMotion()) {
    gsap.set(dock, { y: 0, clearProps: archiveDockIsInline() ? 'transform' : '' })
    dockAway.value = false
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    dockTween = gsap.to(dock, {
      y: 0,
      duration: 1.05,
      ease: 'power3.out',
      overwrite: true,
      onComplete: () => {
        dockAway.value = false
        resolve()
      },
    })
  })
}

/** Phone and desktop docks sit on the bottom edge. */
const dockLeaveTravel = () => dockTravel()

/** Reverse of riseArchiveDock — slide the filter + grid select off before unmount. */
const sinkArchiveDock = () => {
  const dock = dockEl.value
  if (!dock) return Promise.resolve()
  filterSelectEl.value?.close?.(false)
  dockTween?.kill()
  dockAway.value = true
  const travel = dockLeaveTravel()
  if (prefersReducedMotion()) {
    gsap.set(dock, { y: travel })
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    dockTween = gsap.to(dock, {
      y: travel,
      duration: 1.05,
      ease: 'power3.in',
      overwrite: true,
      onComplete: resolve,
    })
  })
}

const headerTravel = () => {
  const header = archiveHeader()
  if (!header) return -80
  return -(header.offsetHeight + 16)
}

/** Above scattering thumbs (352) and the product overlay (350), under the pile (355). */
const ARCHIVE_CHROME_Z = '354'

/** Slide the grid switch and filter off the bottom, and the nav off the top. */
const hideArchiveDock = () => {
  const dock = dockEl.value
  const header = archiveHeader()
  dockAway.value = true
  dockTween?.kill()
  headerTween?.kill()
  // Keep the nav above the flying thumbs, and visible, so the upward move reads.
  if (header) {
    header.style.zIndex = ARCHIVE_CHROME_Z
    header.style.pointerEvents = 'none'
    document.documentElement.classList.add('archive-header-shift')
  }
  if (prefersReducedMotion()) {
    if (dock && !archiveDockIsInline()) gsap.set(dock, { y: dockTravel() })
    if (header) gsap.set(header, { y: headerTravel() })
    return
  }
  if (dock && !archiveDockIsInline()) {
    dockTween = gsap.to(dock, {
      y: dockTravel(),
      duration: ARCHIVE_PDP_OPEN_S,
      ease: ARCHIVE_PDP_OPEN_EASE,
      overwrite: true,
    })
  }
  if (header) {
    headerTween = gsap.to(header, {
      y: headerTravel(),
      duration: ARCHIVE_PDP_OPEN_S,
      ease: ARCHIVE_PDP_OPEN_EASE,
      overwrite: true,
    })
  }
}

const showArchiveDock = () => {
  const dock = dockEl.value
  const header = archiveHeader()
  dockTween?.kill()
  headerTween?.kill()
  const finish = () => {
    dockAway.value = false
    document.documentElement.classList.remove('archive-header-shift')
    if (header) {
      header.style.zIndex = ''
      header.style.pointerEvents = ''
    }
  }
  if (!dock && !header) {
    finish()
    return
  }
  if (prefersReducedMotion()) {
    if (dock) gsap.set(dock, { y: 0 })
    if (header) gsap.set(header, { y: 0 })
    finish()
    return
  }
  const motion = {
    y: 0,
    duration: ARCHIVE_PDP_CLOSE_S,
    ease: ARCHIVE_PDP_CLOSE_EASE,
    overwrite: true as const,
  }
  if (header) {
    headerTween = gsap.to(header, { ...motion, onComplete: finish })
    if (dock) dockTween = gsap.to(dock, motion)
  } else if (dock) {
    dockTween = gsap.to(dock, { ...motion, onComplete: finish })
  }
}

/** Melt the archive title away while a product is open, then back on close. */
const meltTitleForProduct = async () => {
  if (!titleGooeyBooted) return
  const gen = ++titleProductGen
  titleHeldForProduct = true
  titleRestoreStarted = false
  titleFront.value = true
  // A quick close leaves the gooey mid-flight. Snap back to type first,
  // otherwise the next out only has opacity left to fade.
  const interrupted = Boolean(titleSwapTween) || titleSwapLock
  abortTitleSwapTween()
  titleSwapGen += 1
  if (interrupted) parkTitleSharp()
  await titleGooeyOut(TITLE_PDP_GOOEY_OUT_DUR, 'power2.inOut')
  if (gen !== titleProductGen) return
  if (!titleRestoreStarted) titleFront.value = false
}

/** Scroll melt wins over the title coming back after a PDP close. */
const releaseTitleFromProductForScroll = (effect: number) => {
  abortTitleSwapTween()
  titleSwapGen += 1
  titleSwapLock = false
  titleFront.value = false
  titleHeldForProduct = false
  titleRestoreStarted = false
  titlePaintReady.value = true
  applyTitleGooey(effect)
}

const restoreTitleAfterProduct = async () => {
  if (!titleHeldForProduct || titleRestoreStarted) return
  const gen = titleProductGen
  titleRestoreStarted = true
  titleFront.value = true
  await playTitleGooeyIn()
  // Scroll may have already released the title during the gooey-in.
  if (gen !== titleProductGen || !titleHeldForProduct) return
  titleFront.value = false
  titleHeldForProduct = false
  titleRestoreStarted = false
  applyTitleGooey(scrollTitleEffect())
}

const swapTitleGooey = async (next: string) => {
  if (next === titleText.value) return
  await titleGooeyOut()
  await titleGooeyIn(next)
}

const setupTitleGooey = async (opts?: { startHidden?: boolean }) => {
  if (!import.meta.client || !titleEl.value) return
  if (archiveIsPhone()) {
    teardownTitleGooey()
    titlePaintReady.value = true
    gsap.set(titleEl.value, { clearProps: 'opacity,filter' })
    return
  }

  teardownTitleGooey()
  gsap.registerPlugin(ScrollTrigger, SplitText)

  try {
    await document.fonts?.ready
  } catch {
    /* ignore */
  }

  // Allow Vue to paint the latest title text before splitting.
  await nextTick()
  if (!titleEl.value) return

  // Stay CSS-hidden through setup; playTitleGooeyIn / titleGooeyIn reveal.
  titlePaintReady.value = false

  if (!prefersReducedMotion()) {
    resplitTitleWords()
  }

  titleGooeyTrigger = ScrollTrigger.create({
    trigger: titleEl.value.closest('.products__header') || titleEl.value,
    start: 'top top',
    end: () => `+=${Math.max(240, window.innerHeight * TITLE_GOOEY_SCROLL_VH)}`,
    scrub: 0.55,
    invalidateOnRefresh: true,
    onUpdate: (self) => {
      const effect = 1 - self.progress
      // After a PDP close, the title may still be melting back in above the grid.
      // Once the user scrolls, that restore yields to the sticky melt.
      if (titleHeldForProduct) {
        if (titleRestoreStarted && self.progress > 0.04) {
          releaseTitleFromProductForScroll(effect)
        }
        return
      }
      if (titleSwapLock) {
        // Hard-load + immediate scroll: don't let the intro tween keep a solid
        // title while scrub has already melted past — drop the tween and follow.
        if (self.progress > 0.04) {
          abortTitleSwapTween()
          titleSwapGen += 1
          titleSwapLock = false
          titlePaintReady.value = true
          applyTitleGooey(effect)
        }
        return
      }
      applyTitleGooey(effect)
    },
  })

  if (opts?.startHidden) {
    titleSwapLock = true
    applyTitleGooey(0)
  } else {
    applyTitleGooey(1 - titleGooeyTrigger.progress)
    titlePaintReady.value = true
  }
}

const bootTitleGooey = async (opts?: { startHidden?: boolean }) => {
  if (archiveIsPhone()) {
    titleGooeyBooted = false
    titlePaintReady.value = true
    if (titleEl.value) gsap.set(titleEl.value, { clearProps: 'opacity,filter' })
    return
  }
  titleGooeyBooted = true
  await setupTitleGooey(opts)
}

/** Gooey-melt the current title in without changing copy (page intro). */
const playTitleGooeyIn = async (forcedEffect = 1) => {
  if (!import.meta.client || !titleEl.value || !titleGooeyBooted) return

  const gen = ++titleSwapGen
  abortTitleSwapTween()
  titleSwapLock = true

  let inWords = Array.from(titleWords())
  if (!inWords.length && !prefersReducedMotion()) {
    resplitTitleWords()
    inWords = Array.from(titleWords())
  }
  const inTarget = inWords.length ? inWords : titleEl.value
  // If the user already scrolled during hard-load, land at scrub progress —
  // never animate to solid then snap away.
  const targetEffect = Math.min(forcedEffect, scrollTitleEffect())

  if (prefersReducedMotion() || targetEffect < 0.05) {
    titleSwapLock = false
    titlePaintReady.value = true
    applyTitleGooey(targetEffect)
    return
  }

  gsap.set(inTarget, {
    filter: inWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
  })
  // First moment the heading may paint — already fully melted out.
  titlePaintReady.value = true

  await gooeyTween(inTarget, {
    filter: inWords.length
      ? `blur(${TITLE_BLUR_MAX * (1 - targetEffect)}px)`
      : undefined,
    opacity: targetEffect,
    duration: TITLE_GOOEY_IN_DUR,
    ease: 'power3.out',
  })

  if (gen !== titleSwapGen) return
  titleSwapLock = false
  applyTitleGooey(scrollTitleEffect())
}

useHead(() => {
  const page = pageData.value as
    | { seoTitle?: string; seoDescription?: string }
    | null
  return {
    title: page?.seoTitle || pageTitle.value,
    meta: page?.seoDescription
      ? [{ name: 'description', content: page.seoDescription }]
      : [],
  }
})

const cardImage = (item: FormalItem) => {
  const cover = productCoverFrame(item)
  return cover ? imageUrl(cover, IMAGE_WIDTH.thumb) : ''
}
const filterKey = libraryFilterKey

const route = useRoute()
const router = useRouter()

const prefs = useCookie<LibraryPrefs>('sba-maf-prefs', {
  default: () => ({
    filter: '',
    series: [],
    feature: [],
    materiality: [],
    colours: [],
    search: '',
    columns: 6,
  }),
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax',
})

const queryString = (value: unknown) =>
  typeof value === 'string' ? value : Array.isArray(value) ? String(value[0] || '') : ''

/** Normalize legacy smushed tag slugs (e.g. liquidmetal → liquid-metal). */
const canonicalizeFilterKey = (key: string) => {
  if (!key) return ''
  const parsed = parseLibraryFilterKey(key)
  return parsed ? libraryFilterKey(parsed) : key
}

const isKnownFilter = (key: string) => {
  if (!key) return true
  const canonical = canonicalizeFilterKey(key)
  return pageFilters.value.some((filter) => filterKey(filter) === canonical)
}

const initialQueryFilter = (() => {
  const fromUrl = canonicalizeFilterKey(queryString(route.query.filter))
  return isKnownFilter(fromUrl) ? fromUrl : ''
})()
const initialQuerySearch = queryString(route.query.q)

const activeFilter = ref(
  initialQueryFilter ||
    (isKnownFilter(prefs.value.filter || '')
      ? canonicalizeFilterKey(prefs.value.filter || '')
      : '') ||
    '',
)
// Facet dropdowns are hidden; clear so cookie state cannot silently filter.
const activeSeries = ref<string[]>([])
const activeFeatures = ref<string[]>([])
const activeMateriality = ref<string[]>([])
const activeColours = ref<string[]>([])
const searchQuery = ref(initialQuerySearch || prefs.value.search || '')
/**
 * Filter remembered when search becomes active — restored by clear (X).
 * Seeded from URL when landing with ?q=.
 */
const filterBeforeSearch = ref<string | null>(
  (initialQuerySearch || prefs.value.search || '').trim()
    ? activeFilter.value
    : null,
)

/** Immediate UI — search owns the active chip as soon as there’s text. */
const isSearchUiActive = computed(() => searchQuery.value.trim().length > 0)

const searchInputId = `products-search-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const searchEl = ref<HTMLElement | null>(null)
const searchInputEl = ref<HTMLInputElement | null>(null)
const searchOpen = ref(isSearchUiActive.value)
const searchExpanded = computed(() => searchOpen.value || isSearchUiActive.value)

const openSearch = async () => {
  searchOpen.value = true
  await nextTick()
  searchInputEl.value?.focus()
}

const collapseSearch = () => {
  if (isSearchUiActive.value) {
    searchInputEl.value?.blur()
    return
  }
  searchOpen.value = false
  searchInputEl.value?.blur()
}

const onSearchPointerDown = (event: PointerEvent) => {
  if (!searchExpanded.value || isSearchUiActive.value) return
  const root = searchEl.value
  if (root && event.target instanceof Node && root.contains(event.target)) return
  searchOpen.value = false
}

const filterSelectOptions = computed(() => [
  { value: '', label: 'All' },
  ...pageFilters.value.map((filter) => ({
    value: filterKey(filter),
    label: filter.label,
  })),
])

const displayTitle = computed(() => {
  if (isSearchUiActive.value) return pageTitle.value
  if (!activeFilter.value) return pageTitle.value
  const match = pageFilters.value.find(
    (filter) => filterKey(filter) === activeFilter.value,
  )
  return match?.label || pageTitle.value
})

// Sync before first paint (incl. restored cookie filter) — no gooey on load.
titleText.value = displayTitle.value

/** Keep filter + search shareable via ?filter=&q= without spamming history. */
let syncingFromRoute = false
const syncFilterToRoute = () => {
  if (!import.meta.client || syncingFromRoute) return

  const searching = searchQuery.value.trim()
  // Search is its own mode — don’t keep the previous type filter in the URL.
  const nextFilter = searching ? undefined : activeFilter.value || undefined
  const nextQ = searching || undefined
  const curFilter = queryString(route.query.filter) || undefined
  const curQ = queryString(route.query.q) || undefined
  if (curFilter === nextFilter && curQ === nextQ) return

  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(route.query)) {
    if (key === 'filter' || key === 'q') continue
    const str = queryString(value)
    if (str) query[key] = str
  }
  if (nextFilter) query.filter = nextFilter
  if (nextQ) query.q = nextQ

  void router.replace({ path: route.path, query })
}

watch([activeFilter, searchQuery], syncFilterToRoute, { immediate: true })

watch(
  () => [queryString(route.query.filter), queryString(route.query.q)] as const,
  ([filter, q]) => {
    const nextFilter = isKnownFilter(filter) ? canonicalizeFilterKey(filter) : ''
    const nextQ = q

    if (nextQ.trim()) {
      // Search mode — URL omits type filter on purpose; only react to q (and an
      // explicit filter if somehow present).
      if (nextQ === searchQuery.value) {
        if (nextFilter && nextFilter !== activeFilter.value) {
          syncingFromRoute = true
          activeFilter.value = nextFilter
          filterBeforeSearch.value = nextFilter
          nextTick(() => {
            syncingFromRoute = false
          })
        }
        return
      }
      syncingFromRoute = true
      if (filterBeforeSearch.value === null) {
        filterBeforeSearch.value = activeFilter.value
      }
      if (nextFilter) activeFilter.value = nextFilter
      searchQuery.value = nextQ
      nextTick(() => {
        syncingFromRoute = false
      })
      return
    }

    if (nextFilter === activeFilter.value && !searchQuery.value) return
    syncingFromRoute = true
    filterBeforeSearch.value = null
    activeFilter.value = nextFilter
    searchQuery.value = ''
    nextTick(() => {
      syncingFromRoute = false
    })
  },
)

/** Applied to the grid after typing pauses */
const debouncedSearchQuery = ref(searchQuery.value)
const SEARCH_DEBOUNCE_MS = 350

const selectFilter = (key: string) => {
  filterBeforeSearch.value = null
  if (searchQuery.value) {
    searchQuery.value = ''
    debouncedSearchQuery.value = ''
  }
  activeFilter.value = key
}

const clearSearch = () => {
  const restore = filterBeforeSearch.value
  filterBeforeSearch.value = null
  searchQuery.value = ''
  debouncedSearchQuery.value = ''
  if (restore !== null) activeFilter.value = restore
  searchOpen.value = false
  searchInputEl.value?.blur()
}

watch(isSearchUiActive, (active) => {
  if (active) searchOpen.value = true
})

/** Kept for cookie shape only — layout is a fixed 6-col archive grid. */
const columns = ref(6)
const gridMode = useCookie<'organic' | 'uniform'>('sba-materials-grid', {
  default: () => 'organic',
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax',
})
const evenGrid = ref(gridMode.value === 'uniform')
const listFiltered = computed(
  () => Boolean(activeFilter.value) || isSearchUiActive.value,
)
const gridModeOptions = [
  { id: 'organic', label: 'Organic' },
  { id: 'uniform', label: 'Uniform' },
]
const gridEl = ref<HTMLElement | null>(null)
const gridAnimating = ref(false)
let gridModeGen = 0
let scrollLockRelease: (() => void) | null = null
let scrollSettleGen = 0

const readPageScrollY = () => {
  const lenis = pageLenis()
  return Math.max(
    window.scrollY || 0,
    document.documentElement.scrollTop || 0,
    lenis?.animatedScroll ?? 0,
    lenis?.scroll ?? 0,
  )
}

const applyPageScrollY = (y: number) => {
  const lenis = pageLenis()
  if (lenis) {
    lenis.scrollTo(y, { immediate: true, force: true })
    lenis.isScrolling = false
  }
  window.scrollTo({ top: y, left: 0, behavior: 'auto' })
  document.documentElement.scrollTop = y
}

const setGridMode = (uniform: boolean) => {
  if (evenGrid.value === uniform) return
  gridMode.value = uniform ? 'uniform' : 'organic'
  holdDocumentHeight()
  const grid = gridEl.value
  if (!import.meta.client || !grid || prefersReducedMotion()) {
    evenGrid.value = uniform
    void nextTick(() => finishGridScroll(false))
    return
  }
  // Flip media/spacer frames so position + aspect (width/height) tween together.
  const wideEven = window.matchMedia('(min-width: 1400px)').matches
  const spacerSel = wideEven
    ? '.products__spacer:not(.is-filtered-out)'
    : '.products__spacer:not(.is-filtered-out):not(.products__spacer--hole)'
  const targetSel = `.product-card:not(.is-filtered-out) .product-card__media[data-flip-id], ${spacerSel}`
  const targets = Array.from(grid.querySelectorAll<HTMLElement>(targetSel))
  if (!targets.length) {
    evenGrid.value = uniform
    void nextTick(() => finishGridScroll(false))
    return
  }
  const gen = ++gridModeGen
  gsap.killTweensOf(targets)
  targets.forEach((el) => {
    gsap.set(el, { clearProps: 'transform,width,height,top,left,right,bottom,position,margin' })
  })

  const gridMetas = () =>
    Array.from(
      grid.querySelectorAll<HTMLElement>(
        '.product-card:not(.is-filtered-out) .product-card__meta',
      ),
    )
  const pinMeta = (opacity: string) => {
    gridMetas().forEach((el) => {
      el.style.transition = 'none'
      el.style.opacity = opacity
    })
  }
  const releaseMeta = () => {
    if (gen !== gridModeGen) return
    gridMetas().forEach((el) => {
      el.style.removeProperty('transition')
      el.style.removeProperty('opacity')
    })
  }
  // The card's CSS opacity transition restarts when the grid class changes
  // and stalls mid-fade. Step the value directly so the stylesheet can't take it back.
  const fadeMeta = (to: number, done?: () => void) => {
    const from = new Map<HTMLElement, number>()
    const start = performance.now()
    const step = (now: number) => {
      if (gen !== gridModeGen) return
      const t = Math.min(1, (now - start) / 280)
      const eased = t * t * (3 - 2 * t)
      const live = gridMetas()
      if (!live.length) {
        done?.()
        return
      }
      live.forEach((el) => {
        if (!from.has(el)) {
          from.set(el, Number.parseFloat(getComputedStyle(el).opacity) || 0)
        }
        const origin = from.get(el) ?? to
        el.style.transition = 'none'
        el.style.opacity = String(origin + (to - origin) * eased)
      })
      if (t < 1) requestAnimationFrame(step)
      else done?.()
    }
    requestAnimationFrame(step)
  }

  const narrowGrid = window.matchMedia('(max-width: 767px)').matches
  const startFlip = () => {
    if (gen !== gridModeGen) return
    // One Flip for AR + holes + columns. Freeze scroll so Lenis can't clamp
    // between getState and from (that was the jump up the page).
    const lockedY = readPageScrollY()
    const root = document.documentElement
    const prevOverflow = root.style.overflow
    applyPageScrollY(lockedY)
    root.style.overflow = 'hidden'
    const state = Flip.getState(targets)
    evenGrid.value = uniform
    gridAnimating.value = true
    void nextTick(() => {
      if (gen !== gridModeGen) {
        root.style.overflow = prevOverflow
        return
      }
      applyPageScrollY(lockedY)
      void grid.offsetHeight
      if (narrowGrid) pinMeta('0')
      const liveTargets = Array.from(grid.querySelectorAll<HTMLElement>(targetSel))
      Flip.from(state, {
        targets: liveTargets.length ? liveTargets : targets,
        duration: 0.75,
        ease: 'power3.inOut',
        absolute: false,
        scale: false,
        onEnter: (elements) => {
          gsap.fromTo(elements, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power2.out' })
        },
        onComplete: () => {
          if (gen !== gridModeGen) return
          root.style.overflow = prevOverflow
          applyPageScrollY(lockedY)
          gridAnimating.value = false
          finishGridScroll(true)
          if (!narrowGrid) return
          fadeMeta(1, releaseMeta)
        },
      })
    })
  }

  if (!narrowGrid) {
    startFlip()
    return
  }

  // Phone: titles leave before the tiles move, and return once the new order has landed.
  gsap.killTweensOf(gridMetas())
  fadeMeta(0, () => {
    pinMeta('0')
    startFlip()
  })
}

/**
 * Tile layout from CMS `gridSize` + cover snap to portrait / square / landscape.
 * Size fallback rhythm when unset: two small, one medium, repeat.
 */
const spacerClass = (row: GridRow, index: number) => {
  if (row.hole) return ['products__spacer--hole', 'product-card--archive-small']
  return [
    archiveMeta(row.item, index).className,
    { 'is-filtered-out': visibilitySeeded.value && !visibleIds.value.has(row.item._id) },
  ]
}

const spacerStyle = (row: GridRow, index: number) =>
  row.hole ? { '--thumb-ar': '0.7' } : archiveMeta(row.item, index).style

const archiveMeta = (item: LibraryItem, index: number) => {
  const fallbackSize = index % 3 === 2 ? 'medium' : 'small'
  const size = item.gridSize || fallbackSize
  const ratioKey = item.gridRatio || 'square'
  const ar = evenGrid.value
    ? 1.3
    : (GRID_RATIO_AR[ratioKey] ?? GRID_RATIO_AR.square)

  return {
    className: `product-card--archive-${size}`,
    style: {
      '--thumb-ar': String(ar),
    },
  }
}

const visibleIds = ref<Set<string>>(new Set())
/** Distinguishes "no matches" from "not yet computed" — an empty set means both. */
const visibilitySeeded = ref(false)
const visibleCount = computed(() => visibleIds.value.size)
let filterTransitionsReady = false
let searchFlipTimer: ReturnType<typeof setTimeout> | null = null
let filterTransitionGen = 0

const { $lenis } = useNuxtApp()

const pageLenis = () =>
  useNuxtApp().$lenis as
    | (Lenis & { dimensions: { resize: () => void }; isScrolling?: string | false })
    | undefined

/** Keep the current scroll range so a shorter grid cannot hard-clamp the page. */
const holdDocumentHeight = () => {
  scrollSettleGen += 1
  scrollLockRelease?.()
  scrollLockRelease = null
  if (!import.meta.client) return
  const root = document.documentElement
  const height = Math.max(root.scrollHeight, document.body.scrollHeight)
  root.style.minHeight = `${height}px`
  root.style.overflowAnchor = 'none'
  // Lenis caches scroll limits — refresh so the minHeight actually prevents clamp.
  pageLenis()?.dimensions.resize()
  scrollLockRelease = () => {
    root.style.minHeight = ''
    root.style.overflowAnchor = ''
  }
}

const releaseDocumentHeight = () => {
  scrollLockRelease?.()
  scrollLockRelease = null
  const lenis = pageLenis()
  // dimensions.resize() updates the limit only. lenis.resize() would snap the ease.
  lenis?.dimensions.resize()
  if (lenis?.isScrolling === 'smooth') lenis.isScrolling = false
}

/** Document offset of the grid content, ignoring the height hold on the page. */
const gridScrollLimit = () => {
  const grid = gridEl.value
  if (!grid) return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
  let bottom = grid.getBoundingClientRect().bottom + window.scrollY
  const wrap = grid.parentElement
  if (wrap) bottom += Number.parseFloat(getComputedStyle(wrap).paddingBottom) || 0
  const page = wrap?.parentElement
  if (page?.classList.contains('products')) {
    bottom += Number.parseFloat(getComputedStyle(page).paddingBottom) || 0
  }
  return Math.max(0, bottom - window.innerHeight)
}

/** Drop the height hold once the grid and the glide have both landed. */
const finishGridScroll = (smooth: boolean) => {
  const gen = scrollSettleGen
  const lenis = pageLenis()
  const limit = gridScrollLimit()
  const pos = Math.max(window.scrollY || 0, lenis?.animatedScroll ?? 0)
  if (!lenis || pos <= limit + 1) {
    releaseDocumentHeight()
    return
  }
  if (!smooth) {
    lenis.scrollTo(limit, { immediate: true, force: true })
    releaseDocumentHeight()
    return
  }
  // A glide already in flight owns the release. Another scrollTo to the same
  // target completes immediately and drops the height hold early.
  if (lenis.animate.isRunning && Math.abs(lenis.animate.to - limit) <= 1) return
  lenis.isScrolling = 'smooth'
  lenis.scrollTo(limit, {
    force: true,
    duration: 0.75,
    onComplete: () => {
      if (gen !== scrollSettleGen) return
      const live = Math.max(window.scrollY || 0, lenis.animatedScroll)
      if (live > gridScrollLimit() + 1) return
      releaseDocumentHeight()
    },
  })
}

const scrollPageToTop = () => {
  if (!import.meta.client) return
  // Don't let the browser put us back where a reload or filter left off.
  history.scrollRestoration = 'manual'
  const lenis = $lenis as Lenis | undefined
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true })
  window.scrollTo(0, 0)
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
  // Lenis immediate scroll can lag ScrollTrigger by a frame — force sync.
  ScrollTrigger.update()
  titleGooeyTrigger?.refresh()
  ScrollTrigger.update()
}

if (import.meta.client) {
  history.scrollRestoration = 'manual'
  scrollPageToTop()
  requestAnimationFrame(() => scrollPageToTop())
}

type CardClipPrep = {
  card: HTMLElement
  media: HTMLElement | null
  meta: HTMLElement | null
  lineMovers: HTMLElement[]
  lineSplits: InstanceType<typeof SplitText>[]
}

const CLIP_VISIBLE = 'inset(0% 0% 0% 0%)'
/** Clip from the top downward — layout size stays put, crop unchanged. */
const CLIP_HIDDEN = 'inset(100% 0% 0% 0%)'

const clearCardClipProps = (prep: CardClipPrep) => {
  for (const split of prep.lineSplits) {
    try {
      split.revert()
    } catch {
      /* ignore */
    }
  }
  prep.lineSplits.length = 0
  prep.lineMovers.length = 0
  if (prep.media) gsap.set(prep.media, { clearProps: 'clipPath,webkitClipPath' })
  if (prep.meta) gsap.set(prep.meta, { clearProps: 'clipPath,webkitClipPath' })
  gsap.set(prep.card, { clearProps: 'opacity,visibility' })
}

const maskMetaLines = (meta: HTMLElement) => {
  const splits: InstanceType<typeof SplitText>[] = []
  const movers: HTMLElement[] = []
  meta
    .querySelectorAll<HTMLElement>('.product-card__title, .product-card__provenance')
    .forEach((el) => {
      if (!el.textContent?.trim()) return
      const split = new SplitText(el, {
        type: 'lines',
        linesClass: 'product-card__clip-line',
      })
      splits.push(split)
      split.lines.forEach((line) => {
        const lineEl = line as HTMLElement
        const mask = document.createElement('div')
        mask.className = 'product-card__line-mask'
        lineEl.parentNode?.insertBefore(mask, lineEl)
        mask.appendChild(lineEl)
        movers.push(lineEl)
      })
    })
  return { splits, movers }
}

/** Clip-path only — thumbnail layout height never changes. */
const prepareCardClip = (card: HTMLElement, collapsed: boolean): CardClipPrep => {
  const media = card.querySelector<HTMLElement>('.product-card__media')
  const meta = card.querySelector<HTMLElement>('.product-card__meta')

  let lineSplits: InstanceType<typeof SplitText>[] = []
  let lineMovers: HTMLElement[] = []
  if (meta && !prefersReducedMotion()) {
    const masked = maskMetaLines(meta)
    lineSplits = masked.splits
    lineMovers = masked.movers
  }

  if (media) {
    gsap.set(media, { clipPath: collapsed ? CLIP_HIDDEN : CLIP_VISIBLE })
  }
  if (lineMovers.length) {
    gsap.set(lineMovers, { yPercent: collapsed ? 110 : 0 })
  }

  return { card, media, meta, lineMovers, lineSplits }
}

const animateCardsOut = (cards: HTMLElement[]) => {
  if (!cards.length) return Promise.resolve([] as CardClipPrep[])
  gsap.registerPlugin(SplitText)
  const prepared = cards.map((card) => prepareCardClip(card, false))

  if (prefersReducedMotion()) {
    for (const prep of prepared) {
      if (prep.media) gsap.set(prep.media, { clipPath: CLIP_HIDDEN })
      if (prep.lineMovers.length) gsap.set(prep.lineMovers, { yPercent: 110 })
    }
    return Promise.resolve(prepared)
  }

  const medias = prepared.map((p) => p.media).filter(Boolean) as HTMLElement[]
  const lines = prepared.flatMap((p) => p.lineMovers)

  return new Promise<CardClipPrep[]>((resolve) => {
    const tl = gsap.timeline({
      onComplete: () => resolve(prepared),
    })
    if (medias.length) {
      tl.to(
        medias,
        {
          clipPath: CLIP_HIDDEN,
          duration: CLIP_OUT_DUR,
          ease: 'power3.inOut',
          stagger: { amount: 0.2, from: 'random' },
        },
        0,
      )
    }
    if (lines.length) {
      tl.to(
        lines,
        {
          yPercent: 110,
          duration: CLIP_OUT_DUR * 0.45,
          ease: 'power3.in',
          stagger: { amount: 0.12, from: 'random' },
        },
        0,
      )
    }
    if (!medias.length && !lines.length) resolve(prepared)
  })
}

const animateCardsIn = (prepared: CardClipPrep[]) => {
  if (!prepared.length) return Promise.resolve()

  if (prefersReducedMotion()) {
    for (const prep of prepared) clearCardClipProps(prep)
    return Promise.resolve()
  }

  const medias = prepared.map((p) => p.media).filter(Boolean) as HTMLElement[]
  const lines = prepared.flatMap((p) => p.lineMovers)

  return new Promise<void>((resolve) => {
    const tl = gsap.timeline({
      onComplete: () => {
        for (const prep of prepared) clearCardClipProps(prep)
        resolve()
      },
    })
    if (medias.length) {
      tl.fromTo(
        medias,
        { clipPath: CLIP_HIDDEN },
        {
          clipPath: CLIP_VISIBLE,
          duration: CLIP_IN_DUR,
          ease: 'power3.inOut',
          stagger: { amount: 0.22, from: 'random' },
        },
        0,
      )
    }
    if (lines.length) {
      tl.fromTo(
        lines,
        { yPercent: 110 },
        {
          yPercent: 0,
          duration: CLIP_IN_DUR * 0.45,
          ease: 'power3.out',
          stagger: { amount: 0.12, from: 'random' },
        },
        CLIP_IN_DUR * 0.55,
      )
    }
    if (!medias.length && !lines.length) {
      for (const prep of prepared) clearCardClipProps(prep)
      resolve()
    }
  })
}

const visibleGridCards = () =>
  gridEl.value?.querySelectorAll<HTMLElement>('.product-card:not(.is-filtered-out)') ??
  []

const transitionFilter = async (nextIds: Set<string>) => {
  if (!import.meta.client || !filterTransitionsReady) {
    visibleIds.value = nextIds
    return
  }

  const same =
    nextIds.size === visibleIds.value.size &&
    [...nextIds].every((id) => visibleIds.value.has(id))
  if (same) return

  const gen = ++filterTransitionGen
  const titleNext = displayTitle.value
  const titleNeedsSwap = titleNext !== titleText.value

  // Claim title ownership so displayTitle watch doesn't double-animate.
  gridAnimating.value = true
  titleSwapLock = true

  if (gridEl.value) {
    gsap.killTweensOf(
      gridEl.value.querySelectorAll(
        '.product-card__media, .product-card__clip-line',
      ),
    )
  }

  const leavingCards = Array.from(visibleGridCards())

  const preparedOut = await Promise.all([
    animateCardsOut(leavingCards),
    titleNeedsSwap ? titleGooeyOut() : Promise.resolve(null),
  ]).then(([out]) => out)

  if (gen !== filterTransitionGen) return

  // Screen is empty — jump to top before revealing the next set.
  scrollPageToTop()

  visibleIds.value = nextIds
  await nextTick()
  if (gen !== filterTransitionGen) return

  // Restore only cards that left the set (they're display:none now).
  for (const prep of preparedOut) {
    const id = prep.card.getAttribute('data-flip-id') || ''
    if (!nextIds.has(id)) clearCardClipProps(prep)
  }

  const enterCards = Array.from(visibleGridCards())
  gsap.registerPlugin(SplitText)
  const preparedIn = enterCards.map((card) => {
    const id = card.getAttribute('data-flip-id') || ''
    const prior = preparedOut.find(
      (prep) => (prep.card.getAttribute('data-flip-id') || '') === id,
    )
    if (prior) {
      // Still clipped — reuse for clip-in.
      if (prior.media) gsap.set(prior.media, { clipPath: CLIP_HIDDEN })
      if (prior.lineMovers.length) gsap.set(prior.lineMovers, { yPercent: 110 })
      return prior
    }
    return prepareCardClip(card, true)
  })

  await Promise.all([
    animateCardsIn(preparedIn),
    (async () => {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 220)
      })
      if (gen !== filterTransitionGen) return
      if (titleNeedsSwap) await titleGooeyIn(titleNext, 1)
      else {
        titleSwapLock = false
        applyTitleGooey(1)
      }
    })(),
  ])

  if (gen !== filterTransitionGen) return

  titleSwapLock = false
  titleGooeyTrigger?.refresh()
  ScrollTrigger.update()
  applyTitleGooey(1)
  gridAnimating.value = false
}

watch(
  [
    activeFilter,
    activeSeries,
    activeFeatures,
    activeMateriality,
    activeColours,
    searchQuery,
    columns,
  ],
  () => {
    prefs.value = {
      filter: activeFilter.value,
      series: [...activeSeries.value],
      feature: [...activeFeatures.value],
      materiality: [...activeMateriality.value],
      colours: [...activeColours.value],
      search: searchQuery.value,
      columns: columns.value,
    }
  },
  { deep: true },
)

const gridRevealed = ref(false)
let revealTimer: ReturnType<typeof setTimeout> | null = null
let introRan = false
let pageOutroRan = false

const waitMs = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })

const runPageIntro = async () => {
  if (!import.meta.client || introRan || pageOutroRan) return
  introRan = true

  // Title scrub is measured from the top — land there before it boots.
  scrollPageToTop()

  gridAnimating.value = true
  const phone = archiveIsPhone()
  titleSwapLock = !phone
  parkArchiveDockOffscreen()

  await bootTitleGooey({ startHidden: !phone })
  await nextTick()
  parkArchiveDockOffscreen()

  const cards = Array.from(visibleGridCards())
  gsap.registerPlugin(SplitText)
  const prepared = cards.map((card) => prepareCardClip(card, true))

  // Show the grid (opacity) only once cards are clipped shut.
  gridRevealed.value = true
  await waitMs(INTRO_START_DELAY_MS)

  await Promise.all([
    animateCardsIn(prepared),
    riseArchiveDock(),
    phone
      ? Promise.resolve()
      : (async () => {
          await waitMs(INTRO_TITLE_DELAY_MS)
          await playTitleGooeyIn(1)
        })(),
  ])

  if (pageOutroRan) return

  titleSwapLock = false
  if (!phone) applyTitleGooey(scrollTitleEffect())
  gridAnimating.value = false
  filterTransitionsReady = true
}

const runPageOutro = async () => {
  if (!import.meta.client || pageOutroRan) return
  pageOutroRan = true
  filterTransitionsReady = false
  gridAnimating.value = true
  titleSwapLock = true
  filterTransitionGen += 1
  titleSwapGen += 1
  abortTitleSwapTween()

  // Card outro changes layout/scroll; kill scrub so it can't unlock and
  // re-apply a visible title after the gooey melt.
  titleGooeyTrigger?.kill()
  titleGooeyTrigger = null

  if (gridEl.value) {
    gsap.killTweensOf(
      gridEl.value.querySelectorAll(
        '.product-card__media, .product-card__clip-line',
      ),
    )
  }

  const cards = Array.from(visibleGridCards())
  await Promise.all([
    animateCardsOut(cards),
    titleGooeyBooted ? titleGooeyOut() : Promise.resolve(),
    sinkArchiveDock(),
  ])

  // Hold the melted title hidden through unmount (no solid flash).
  titlePaintReady.value = false
}

const startPageIntro = () => {
  void runPageIntro()
}

const onPageShow = () => scrollPageToTop()

onMounted(() => {
  seedVisibility()
  scrollPageToTop()
  syncFilterMenuDirection()
  window.matchMedia(ARCHIVE_INLINE_DOCK_MQ).addEventListener('change', syncFilterMenuDirection)
  window.matchMedia(ARCHIVE_PHONE_MQ).addEventListener('change', syncFilterMenuDirection)
  window.addEventListener('pageshow', onPageShow)
  document.addEventListener('pointerdown', onSearchPointerDown)

  if (document.body.classList.contains('preloader-complete')) {
    startPageIntro()
  } else {
    document.addEventListener('preloader-complete', startPageIntro, { once: true })
  }
  document.addEventListener(
    'basedupon:scroll-system-ready',
    () => {
      // Lenis can adopt a restored scroll when it starts — put it back at 0.
      scrollPageToTop()
      titleGooeyTrigger?.refresh()
    },
    { once: true },
  )

})

onBeforeRouteLeave(async (to, from) => {
  if (isOverlayHistoryRestore() || to.path === from.path) return
  await runPageOutro()
})

onBeforeUnmount(() => {
  dockTween?.kill()
  headerTween?.kill()
  const header = document.querySelector<HTMLElement>('.header')
  if (header) {
    gsap.set(header, { y: 0 })
    header.style.zIndex = ''
    header.style.pointerEvents = ''
  }
  document.documentElement.classList.remove('archive-header-shift')
  releaseDocumentHeight()
  clearScatteredTiles()
  gridEl.value?.classList.remove('products__grid--meta-hold')
  window.matchMedia(ARCHIVE_INLINE_DOCK_MQ).removeEventListener('change', syncFilterMenuDirection)
  window.matchMedia(ARCHIVE_PHONE_MQ).removeEventListener('change', syncFilterMenuDirection)
  window.removeEventListener('pageshow', onPageShow)
  document.removeEventListener('pointerdown', onSearchPointerDown)
  history.scrollRestoration = 'auto'
  introRan = false
  pageOutroRan = false
  filterTransitionGen += 1
  titleSwapGen += 1
  if (revealTimer) clearTimeout(revealTimer)
  if (searchFlipTimer) clearTimeout(searchFlipTimer)
  teardownTitleGooey()
  if (import.meta.client && gridEl.value) {
    gsap.killTweensOf(
      gridEl.value.querySelectorAll(
        '.product-card__media, .product-card__clip-line',
      ),
    )
  }
})

watch(displayTitle, (next) => {
  if (!import.meta.client) {
    titleText.value = next
    return
  }
  if (!titleGooeyBooted) {
    titleText.value = next
    return
  }
  // Defer so transitionFilter can claim the title on the same tick.
  nextTick(() => {
    if (gridAnimating.value || next === titleText.value) return
    void swapTitleGooey(next)
  })
})

const activeFacets = {
  series: activeSeries,
  feature: activeFeatures,
  materiality: activeMateriality,
  colour: activeColours,
} as const

/** Values on an item that a given facet filters against. */
const facetValues = (item: FormalItem, id: FacetId): string[] => {
  if (id === 'series') return item.series ? [item.series] : []
  if (id === 'feature') return item.feature ? [item.feature] : []
  if (id === 'materiality') return item.materials || []
  return item.colours || []
}

const matchesFacet = (item: FormalItem, id: FacetId) => {
  const selected = activeFacets[id].value
  if (!selected.length) return true
  return facetValues(item, id).some((value) => selected.includes(value))
}

const matchesType = (item: FormalItem, type: string) => {
  if (item.type === type) return true
  return (item.categories || []).some(
    (c) => c.toLowerCase().replace(/[^a-z]/g, '') === type,
  )
}

/** Spirit / Origin stay on their own chips — omit from All. */
const ALL_EXCLUDED_TYPES = ['spirit', 'origin'] as const

const slugish = (value: string) =>
  String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

const matchesMaterialityFilter = (item: FormalItem, value: string) => {
  const target = slugish(value)
  const targetLower = String(value || '').toLowerCase()
  return (item.materials || []).some((material) => {
    const title = String(material || '')
    return slugish(title) === target || title.toLowerCase() === targetLower
  })
}

const matchesPageFilter = (item: FormalItem, key: string) => {
  if (!key) {
    return !ALL_EXCLUDED_TYPES.some((type) => matchesType(item, type))
  }
  const parsed = parseLibraryFilterKey(key)
  if (!parsed) return true
  if (parsed.kind === 'type') return matchesType(item, parsed.value)
  if (parsed.kind === 'materiality') return matchesMaterialityFilter(item, parsed.value)
  return (item.tags || []).includes(parsed.value)
}

const matchesSearch = (item: FormalItem, query: string) => {
  if (!query) return true
  return (
    item.title.toLowerCase().includes(query) ||
    (item.category || '').toLowerCase().includes(query) ||
    (item.type || '').toLowerCase().includes(query) ||
    (item.series || '').toLowerCase().includes(query) ||
    (item.feature || '').toLowerCase().includes(query) ||
    (item.tags || []).some((t) => t.toLowerCase().includes(query)) ||
    (item.materials || []).some((m) => m.toLowerCase().includes(query)) ||
    (item.colours || []).some((c) => c.toLowerCase().includes(query))
  )
}

const matchesFacets = (item: FormalItem) =>
  matchesFacet(item, 'series') &&
  matchesFacet(item, 'feature') &&
  matchesFacet(item, 'materiality') &&
  matchesFacet(item, 'colour')

const filteredItems = computed(() => {
  const query = debouncedSearchQuery.value.trim().toLowerCase()

  // Search is its own filter: full catalog (all singularities), no type chip.
  if (query) {
    return items.value.filter(
      (item) => matchesFacets(item) && matchesSearch(item, query),
    )
  }

  return items.value.filter(
    (item) =>
      matchesPageFilter(item, activeFilter.value) && matchesFacets(item),
  )
})

const filteredIdSet = computed(
  () => new Set(filteredItems.value.map((item) => item._id)),
)

const seedVisibility = () => {
  visibleIds.value = new Set(filteredItems.value.map((item) => item._id))
  visibilitySeeded.value = true
}

// Seed visibility before first paint so SSR markup already reflects saved filters.
seedVisibility()

watch(
  [
    activeFilter,
    activeSeries,
    activeFeatures,
    activeMateriality,
    activeColours,
    debouncedSearchQuery,
  ],
  () => {
    // Collapse expansions so Flip filter transitions still key off product ids.
    if (expandedIds.value.size) expandedIds.value = new Set()
    void transitionFilter(filteredIdSet.value)
  },
  { deep: true },
)

watch(searchQuery, (value) => {
  const trimmed = value.trim()
  if (trimmed) {
    if (filterBeforeSearch.value === null) {
      filterBeforeSearch.value = activeFilter.value
    }
  } else if (filterBeforeSearch.value !== null && !syncingFromRoute) {
    // Cleared via keyboard — same as X: restore previous filter.
    const restore = filterBeforeSearch.value
    filterBeforeSearch.value = null
    activeFilter.value = restore
  }
  if (searchFlipTimer) clearTimeout(searchFlipTimer)
  searchFlipTimer = setTimeout(() => {
    debouncedSearchQuery.value = value
  }, SEARCH_DEBOUNCE_MS)
})

watch(
  items,
  () => {
    if (!filterTransitionsReady) seedVisibility()
  },
  { deep: true },
)

/** 1-based index in Sanity `order(orderRank)` catalog, with leading zeros. */
const orderById = computed(() => {
  const total = items.value.length
  const digits = Math.max(2, String(total).length)
  const map = new Map<string, string>()
  items.value.forEach((item, index) => {
    map.set(item._id, String(index + 1).padStart(digits, '0'))
  })
  return map
})

const orderLabel = (id: string) => orderById.value.get(id) || ''

useHead(() => ({
  title: 'Materials & Forms — Studio Based Upon',
}))
</script>

<style scoped>
.products {
  padding-bottom: 0rem;
  --products-grid-gap: 5px;
}

.products__header {
  position: sticky;
  top: 0;
  z-index: 0;
  padding-bottom: 110px;
  max-width: none;
  pointer-events: none;
}

/* Above the product overlay (320) and below the flying thumb (500). */
.products__header--title-front {
  z-index: 450;
  pointer-events: none;
}

.products__title-filter {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}

.products__title {
  width: max-content;
  max-width: 100%;
  pointer-events: none;
  will-change: filter, opacity;
}

.products__title--pending {
  visibility: hidden !important;
  opacity: 0 !important;
}

.products__title :deep(.products__title-word) {
  display: inline-block;
  will-change: filter, opacity;
}

.products__intro {
  max-width: 34rem;
  font-size: var(--text-base);
  color: var(--muted);
}

.products__dock {
  position: fixed;
  left: 0;
  right: 0;
  bottom: calc(60px + var(--bucket-push, 0px));
  /* Above scattering thumbs (352) and the product overlay (350), under the pile (355). */
  z-index: 354;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding-right: var(--gutter, 16px);
  pointer-events: none;
}

.products__dock--away {
  /* Below the viewport until the intro (or PDP close) lifts it back. */
  transform: translateY(calc(100% + 120px));
}

.products__dock--away,
.products__dock--away .products__mode,
.products__dock--away .products__filter-tool {
  pointer-events: none;
}

.products__mode {
  position: absolute;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  pointer-events: auto;
}

.products__filter-tool {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  width: max-content;
  max-width: unset;
  padding: 0;
  pointer-events: auto;
}

.type-chip {
  /* Same shell as .sliding-pill. */
  position: relative;
  display: inline-flex;
  align-items: center;
  font-size: var(--text-sm);
  color: var(--charcoal);
  opacity: 1;
  transition:
    color 0.25s ease,
    background 0.25s ease,
    border-radius 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.45s ease;
  padding: 0.45rem 1.05rem;
  border: 1px solid var(--grid-line);
  border-radius: 999px;
  background: color-mix(in srgb, var(--background-color, var(--cream)) 88%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  cursor: pointer;
  box-sizing: border-box;
}

.type-chip:hover {
  opacity: 1;
}

.type-chip--active {
  background: #fff;
  color: #111;
}

@media (prefers-reduced-motion: reduce) {
  .type-chip {
    transition: none;
  }
}

.products__search {
  /* Equal width/height + 999 radius = circle when closed. */
  --search-size: 40px;
  --search-open-width: 14rem;
  position: relative;
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: 0;
  width: var(--search-size);
  min-width: var(--search-size);
  max-width: var(--search-open-width);
  height: var(--search-size);
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  overflow: hidden;
  cursor: pointer;
  transition:
    width 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    padding 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    gap 0.35s ease,
    color 0.25s ease,
    background 0.25s ease,
    border-radius 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.45s ease;
}

.products__search--open {
  width: var(--search-open-width);
  gap: 0.4rem;
  padding: 0 0.9rem 0 0.35rem;
  cursor: text;
}

.products__search:hover,
.products__search:focus-within {
  opacity: 1;
}

.products__search-toggle {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--search-size);
  height: var(--search-size);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.products__search--open .products__search-toggle {
  width: 34px;
  height: 34px;
  pointer-events: none;
}

.products__search-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  transform: translateX(-1px);
}

.products__search-input {
  width: 0;
  min-width: 0;
  flex: 1;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  font: inherit;
  font-size: inherit;
  font-family: inherit;
  font-weight: inherit;
  letter-spacing: inherit;
  line-height: inherit;
  color: inherit;
  text-transform: uppercase;
  outline: none;
  box-shadow: none;
  appearance: none;
  -webkit-appearance: none;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.products__search--open .products__search-input {
  opacity: 1;
  pointer-events: auto;
  cursor: text;
}

.products__search-input:focus,
.products__search-input:focus-visible,
.products__search-input:active {
  outline: none;
  border: 0;
  box-shadow: none;
}

.products__search-input::placeholder {
  color: var(--muted);
  font: inherit;
  font-size: inherit;
  letter-spacing: inherit;
  text-transform: uppercase;
  opacity: 1;
}

.products__search-input::-webkit-search-decoration,
.products__search-input::-webkit-search-cancel-button,
.products__search-input::-webkit-search-results-button,
.products__search-input::-webkit-search-results-decoration {
  appearance: none;
  display: none;
}

.products__search-clear {
  flex: none;
  display: grid;
  place-items: center;
  width: 0;
  height: 1.25rem;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0;
  overflow: hidden;
  pointer-events: none;
  cursor: pointer;
  transition:
    width 0.3s ease,
    opacity 0.2s ease;
}

.products__search--open.type-chip--active .products__search-clear {
  width: 1.25rem;
  opacity: 1;
  pointer-events: auto;
}

@media (prefers-reduced-motion: reduce) {
  .products__search,
  .products__search-input,
  .products__search-clear {
    transition: none;
  }
}

.products__search-x {
  position: relative;
  display: block;
  width: 11px;
  height: 11px;
}

.products__search-x-arm {
  position: absolute;
  left: 50%;
  top: 0;
  width: 1px;
  height: 100%;
  background: currentColor;
  transform-origin: center center;
}

.products__search-x-arm:first-child {
  transform: translateX(-50%) rotate(45deg);
}

.products__search-x-arm:last-child {
  transform: translateX(-50%) rotate(-45deg);
}

.products__grid-wrap {
  position: relative;
  z-index: 1;
  padding-top: 1.5rem;
  /* padding-bottom: calc(7.5rem + var(--bucket-push, 0px)); */
  padding-bottom: 0;
}

@media (max-width: 767px) {
  .products {
    --products-grid-gap: 5px;
  }

  .products__mode {
    display: none;
  }
}

.products__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px var(--products-grid-gap);
  align-items: end;
  margin: 0 var(--gutter);
  opacity: 0;
  grid-auto-flow: dense;
}
@media (min-width: 900px) {
  .products__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .products__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    grid-auto-flow: unset;
  }
}
@media (min-width: 1400px) {
  .products__grid {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .products__grid--even {
    grid-template-columns: repeat(6, minmax(0, 1fr));
    grid-auto-flow: row;
    row-gap: 1.75rem;
  }
}
@media (min-width: 2080px) {
  .products__grid {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }
}
@media (min-width: 2500px) {
  .products__grid {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }
}


.products__grid--revealed {
  opacity: 1;
}

.products__grid--animating {
  pointer-events: none;
}

.products__grid--animating :deep(.product-card__media) {
  overflow: hidden;
}

.products__grid--animating :deep(.product-card__image) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center center;
}

/* Titles stay hidden while a product flies home. Hover fade resumes after. */
.products__grid--meta-hold :deep(.product-card__meta) {
  opacity: 0 !important;
  animation: none;
  transition: none;
}

.products__grid :deep(.product-card) {
  width: auto;
  max-width: none;
  flex: none;
  min-width: 0;
}

.products__grid :deep(.product-card--archive-small),
.products__spacer.product-card--archive-small {
  grid-column: span 1;
}

.products__grid :deep(.product-card--archive-medium),
.products__spacer.product-card--archive-medium {
  grid-column: span 1;
}

@media (min-width: 900px) {
  .products__grid :deep(.product-card--archive-medium),
  .products__spacer.product-card--archive-medium {
    grid-column: span 2;
  }
}


.products__grid :deep(.product-card--archive-large),
.products__spacer.product-card--archive-large {
  grid-column: span 4;
}

.products__grid :deep(.product-card--archive-full),
.products__spacer.product-card--archive-full {
  grid-column: span 6;
}

@media (max-width: 2060px) {
  .products__grid .product-card--archive-large, .products__spacer.product-card--archive-large {
    grid-column: span 3;
  }
}

@media (max-width: 899px) {
    .products__grid[data-v-5ef6242e] .product-card--archive-large, .products__spacer.product-card--archive-large[data-v-5ef6242e] {
        grid-column: span 2 !important;
    }
}

.products__grid :deep(.product-card__media) {
  height: auto;
  aspect-ratio: var(--thumb-ar, 1);
}

.products__grid :deep(.product-card__image) {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center center;
}

.products__grid :deep(.product-card.is-filtered-out) {
  display: none !important;
}

.products__grid :deep(.product-card__line-mask) {
  display: block;
  overflow: hidden;
}

.products__grid :deep(.product-card__clip-line) {
  display: block;
}

.products__spacer {
  width: 100%;
  aspect-ratio: var(--thumb-ar, 1);
  min-width: 0;
  pointer-events: none;
}

.products__spacer.is-filtered-out {
  display: none !important;
}

@media (max-width: 1399px) {
  .products__spacer--hole {
    display: none !important;
  }
}

.products__grid :deep(.product-card__type) {
  display: none;
}

.products__empty {
  padding: 2rem var(--gutter);
  color: var(--muted);
}

@media (max-width: 899px) {

  .products__grid :deep(.product-card--archive-large),
  .products__spacer.product-card--archive-large {
    grid-column: span 4;
  }

  .products__grid :deep(.product-card--archive-full),
  .products__spacer.product-card--archive-full {
    grid-column: span 4;
  }
}

@media (max-width: 767px) {
  .products__grid,
  .products__grid--even,
  .products__grid--filtered {
    grid-template-columns: minmax(0, 1fr) !important;
    grid-auto-flow: row;
  }

  .products__grid :deep(.product-card--archive-medium),
  .products__spacer.product-card--archive-medium,
  .products__grid :deep(.product-card--archive-large),
  .products__spacer.product-card--archive-large,
  .products__grid :deep(.product-card--archive-full),
  .products__spacer.product-card--archive-full {
    grid-column: 1 / -1 !important;
  }
}

.products__grid--even :deep(.product-card),
.products__grid--even .products__spacer {
  grid-column: span 1 !important;
}

@media (min-width: 768px) {
  .products__grid--even :deep(.product-card__media) {
    height: auto;
    aspect-ratio: 1.3 !important;
  }

  .products__grid--even .products__spacer {
    aspect-ratio: 1.3 !important;
  }
}

/* Phone: every thumbnail is full-width with one shared landscape frame. */
@media (max-width: 767px) {
  .products__grid :deep(.product-card),
  .products__grid--even :deep(.product-card),
  .products__grid--filtered :deep(.product-card),
  .products__grid .products__spacer {
    --thumb-ar: 1.5 !important;
    grid-column: 1 / -1 !important;
    width: 100%;
    max-width: none;
  }

  .products__grid :deep(.product-card__media),
  .products__grid--even :deep(.product-card__media),
  .products__grid--filtered :deep(.product-card__media) {
    width: 100%;
    height: auto !important;
    aspect-ratio: 1.5 !important;
  }

  .products__grid :deep(.product-card__image),
  .products__grid--even :deep(.product-card__image),
  .products__grid--filtered :deep(.product-card__image) {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center center;
  }

  .products__grid .products__spacer {
    display: none !important;
  }
}

@media (max-width: 860px) {
  .products {
    padding-bottom: 2rem;
  }

  .products__header {
    position: relative;
    top: auto;
    padding-bottom: 20px;
  }

  .products__dock,
  .products__dock--away {
    position: relative;
    left: unset;
    right: unset;
    bottom: unset;
    z-index: 2;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: var(--gutter);
    transform: none;
  }

  .products__mode {
    display: none;
    position: relative;
    left: auto;
    align-self: flex-start;
    transform: none;
  }

  .products__filter-tool {
    width: 100%;
    max-width: 100%;
  }

  .products__filter-tool :deep(.msel) {
    flex: 0 1 auto;
    max-width: none;
  }

  .products__search {
    flex: none;
  }

  .products__search--open {
    flex: 1;
    width: auto;
    max-width: none;
  }

  .products__grid-wrap {
    /* padding-bottom: 2rem; */
  }
}

@media (max-width: 767px) {
  .products {
    padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px));
  }

  .products__header {
    position: relative;
    top: auto;
    z-index: 0;
    padding-top: calc(var(--header-height) + 1.25rem);
    padding-bottom: 1.25rem;
  }

  .products__title {
    width: auto;
    max-width: none;
    transform: none;
    filter: none !important;
    will-change: auto;
  }

  .products__title :deep(.products__title-word) {
    will-change: auto;
  }

  .products__dock,
  .products__dock--away {
    position: fixed;
    top: auto;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: stretch;
    min-height: calc(3.15rem + env(safe-area-inset-bottom, 0px));
    padding: 0 var(--gutter) env(safe-area-inset-bottom, 0px);
    border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    border-bottom: 0;
    background: var(--background-color);
    transform: none;
    pointer-events: auto;
  }

  .products__filter-tool {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    width: 100%;
    max-width: none;
  }

  .products__search {
    order: -1;
    --search-size: 2.75rem;
    --search-open-width: min(12.5rem, calc(100% - 7.5rem));
    height: 2.75rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .products__search--open {
    flex: 1 1 auto;
    width: var(--search-open-width);
    max-width: var(--search-open-width);
    padding: 0;
  }

  .products__filter-tool :deep(.msel) {
    flex: 0 0 auto;
    width: auto;
    max-width: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .products__filter-tool :deep(.msel__stack) {
    width: auto !important;
  }

  .products__filter-tool :deep(.msel__goo),
  .products__filter-tool :deep(.msel__trigger-bg),
  .products__filter-tool :deep(.msel__trigger-bg-crisp),
  .products__filter-tool :deep(.msel__panel-bg) {
    display: none;
  }

  .products__filter-tool :deep(.msel__trigger) {
    justify-content: flex-end;
    gap: 0.55rem;
    min-height: 3.15rem;
    padding: 0;
    border-radius: 0;
    color: inherit;
  }

  .products__filter-tool :deep(.msel__value),
  .products__filter-tool :deep(.msel__value-roller) {
    position: static;
    flex: 0 1 auto;
    overflow: visible;
    height: auto;
  }

  .products__filter-tool :deep(.msel__value-face) {
    position: static;
    transform: none;
  }

  .products__filter-tool :deep(.msel__value-face--next) {
    display: none;
  }

  .products__filter-tool :deep(.msel__caret) {
    width: 18px;
    height: 18px;
  }

  .products__filter-tool :deep(.msel__panel) {
    position: fixed;
    left: 0;
    right: 0;
    top: auto;
    bottom: calc(3.15rem + env(safe-area-inset-bottom, 0px));
    width: 100%;
    min-width: 0;
    max-width: none;
    padding: 0.35rem 0;
    border: 0;
    border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    border-radius: 0;
    background: var(--background-color);
  }

  .products__filter-tool :deep(.msel__option) {
    padding: 0.85rem var(--gutter);
    border-radius: 0;
  }

  .products__filter-tool :deep(.msel__option-inner) {
    opacity: 1;
    color: inherit;
  }

  .products__filter-tool :deep(.msel__highlight) {
    display: none;
  }
}
</style>
