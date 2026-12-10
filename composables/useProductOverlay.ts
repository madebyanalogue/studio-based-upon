import { Flip } from 'gsap/Flip'
import {
  PDP_RELATED_RAIL_MS,
  usePdpRelatedRail,
} from '~/composables/usePdpRelatedRail'
import { typologyCloseLabelHeld } from '~/composables/useTypologyRowHover'

export type ProductOverlayOpenOptions = {
  /** Clicked thumbnail — Flip animates from / back to this element */
  source?: HTMLElement | null
  /** Gallery index visible on the grid when opening */
  imageIndex?: number
  /** Prefetched hero-sized URL for a sharp Flip flyer (falls back to source src) */
  flipSrc?: string | null
  /** Cart / selection item id when opening from bucket UI */
  bucketItemId?: string | null
  /** Sanity / catalog product id of the Flip shell card */
  productId?: string | null
  /**
   * Ordered products for the PDP "Next" control.
   * Set when opening from a collection rail; omitted opens keep the catalog order.
   * In-overlay navigation does not pass this, so the rail order stays put.
   */
  sequence?: PdpNextItem[] | null
  /** Explicit product URL. (Pre)Crafted products use /pre-crafted/:slug. */
  path?: string | null
}

export type PdpNextItem = {
  slug: string
  title: string
  imageUrl: string
}

export type ProductGridSwap = {
  /** Product originally clicked (Flip shell) */
  shellId: string
  /** Product shown when closing (may differ after in-PDP nav) */
  closingId: string
}

export type ProductReturnImage = {
  productId: string
  index: number
  /** Gallery frame that flew home — cards match this when indexes differ */
  src?: string
  /** When set, cart UI updates this selection entry on close */
  bucketItemId?: string
}

/** Phone / compact — skip the GSAP Flip flight and land the PDP immediately. */
export const PRODUCT_OVERLAY_INSTANT_MQ = '(max-width: 767px)'

export const isInstantProductOverlay = () =>
  import.meta.client && window.matchMedia(PRODUCT_OVERLAY_INSTANT_MQ).matches

/** Cream fade behind the open flyer. Keep in sync with ProductOverlay CSS. */
export const PRODUCT_OVERLAY_BACKDROP_OPEN_MS = 800
/** Brief hold after the cream is in, before the thumbnail flies. */
export const PRODUCT_OVERLAY_FLYER_PAUSE_MS = 0
export const PRODUCT_OVERLAY_FLIP_OPEN_S = 1.5
export const PRODUCT_OVERLAY_FLIP_CLOSE_S = 1.5
/** Materials & Forms grid — same flight as MWG 119. */
export const ARCHIVE_PDP_OPEN_S = 0.48
export const ARCHIVE_PDP_OPEN_EASE = 'power4.inOut'
export const ARCHIVE_PDP_CLOSE_S = 0.78
export const ARCHIVE_PDP_CLOSE_EASE = 'power4.inOut'
/** PDP chrome fade — keep in sync with ProductDetail CSS. */
/** PDP chrome (index / aside / sibling frames) exit duration. */
export const PRODUCT_OVERLAY_CHROME_EXIT_MS = 350
/** Gap after the chrome has left — flyer no longer waits on this. */
export const PRODUCT_OVERLAY_UI_FADE_MS = 0

/** Beat on the landed flyer before the cream clears, then the fade itself. */
export const PRODUCT_OVERLAY_CLOSE_FLYER_HOLD_MS = 60
export const PRODUCT_OVERLAY_CLOSE_FLYER_FADE_MS = 800

/** Close backdrop fade — CSS + finishClose timeout must share this. Ends with the flyer. */
export const PRODUCT_OVERLAY_BACKDROP_CLOSE_MS =
  PRODUCT_OVERLAY_CLOSE_FLYER_HOLD_MS + PRODUCT_OVERLAY_CLOSE_FLYER_FADE_MS

/** House expo-out — cream clears straight away instead of snapping at the end */
export const PRODUCT_OVERLAY_BACKDROP_CLOSE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/** Above the product overlay (350) so the cream fade stays behind the picture. */
export const PRODUCT_OVERLAY_FLYER_Z = 360

// Keep Flip source off useState — DOM nodes are not serializable
let flipSourceEl: HTMLElement | null = null
let flipImageUrl: string | null = null
let flipBucketItemId: string | null = null
let flipSourceProductId: string | null = null

/** Cart→PDP: hold flyer until the cart fade prelude finishes. */
let flipOpenGate: Promise<void> | null = null
let releaseFlipOpenGateFn: (() => void) | null = null

const beginFlipOpenGate = () => {
  flipOpenGate = new Promise<void>((resolve) => {
    releaseFlipOpenGateFn = () => {
      resolve()
      flipOpenGate = null
      releaseFlipOpenGateFn = null
    }
  })
}

const releaseFlipOpenGate = () => {
  releaseFlipOpenGateFn?.()
}

const waitForFlipOpenGate = async () => {
  if (flipOpenGate) await flipOpenGate
}

const clearFlipOpenGate = () => {
  releaseFlipOpenGateFn?.()
}

const FLIP_MAT_SELECTOR = '.product-card__mat, .discover-card__mat'

const matsForSource = (el: HTMLElement) => {
  const host =
    el.closest('.product-card__media, .discover-card, .product-card') || el.parentElement
  if (!host) return [] as HTMLElement[]
  return [...host.querySelectorAll<HTMLElement>(FLIP_MAT_SELECTOR)]
}

const hideFlipMats = (el: HTMLElement) => {
  for (const mat of matsForSource(el)) {
    mat.style.visibility = 'hidden'
    mat.dataset.pdpFlipMat = '1'
  }
}

const restoreFlipMats = (el?: HTMLElement | null) => {
  if (!import.meta.client) return
  const mats = el
    ? matsForSource(el)
    : [...document.querySelectorAll<HTMLElement>('[data-pdp-flip-mat]')]
  for (const mat of mats) {
    mat.style.removeProperty('visibility')
    delete mat.dataset.pdpFlipMat
  }
}

/** Keep thumb fully visible while opening — overlay steals :hover. */
const lockFlipSourceFull = (el: HTMLElement) => {
  el.style.transition = 'none'
  el.style.opacity = '1'
  el.style.filter = 'grayscale(0)'
}

const hideFlipSource = (el: HTMLElement) => {
  el.style.transition = 'none'
  el.style.opacity = '0'
  el.style.visibility = 'hidden'
  el.style.filter = 'grayscale(0)'
  hideFlipMats(el)
}

/**
 * Cover the clicked thumb with a body-level flyer on the same click frame.
 * ProductDetail then Flips this node to the hero — full-res loads mid-flight.
 */
const spawnOpenCoverFlyer = (source: HTMLElement) => {
  if (!import.meta.client || isInstantProductOverlay()) return null
  document.querySelectorAll('[data-pdp-open-flyer]').forEach((el) => el.remove())

  const img =
    source instanceof HTMLImageElement
      ? source
      : source.querySelector('img')
  const src =
    (img instanceof HTMLImageElement && (img.currentSrc || img.src)) || ''
  if (!src) return null

  const from = source.getBoundingClientRect()
  if (from.width < 2 || from.height < 2) return null

  const sourceStyle = getComputedStyle(
    img instanceof HTMLImageElement ? img : source,
  )
  // Match the on-screen thumb exactly — a cover/contain mismatch flashes before Flip.
  const objectFit = sourceStyle.objectFit || 'cover'
  const objectPosition = sourceStyle.objectPosition || 'center center'

  // Radius / corner-shape often live on a clip ancestor (curate shells).
  let radius = Number.parseFloat(getComputedStyle(source).borderRadius) || 0
  let cornerShape = getComputedStyle(source).getPropertyValue('corner-shape').trim() || 'round'
  let node: HTMLElement | null = source
  while (node && node !== document.documentElement) {
    const style = getComputedStyle(node)
    const value = Number.parseFloat(style.borderRadius)
    if (Number.isFinite(value) && value > 0) {
      radius = value
      cornerShape = style.getPropertyValue('corner-shape').trim() || 'round'
      break
    }
    node = node.parentElement
  }

  const flyer = document.createElement('img')
  flyer.src = src
  flyer.alt = ''
  // Sync decode so the first paint isn't an empty box over a hidden thumb.
  flyer.decoding = 'sync'
  flyer.setAttribute('aria-hidden', 'true')
  flyer.setAttribute('data-pdp-open-flyer', '')
  Object.assign(flyer.style, {
    position: 'fixed',
    top: `${from.top}px`,
    left: `${from.left}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: '0',
    objectFit,
    objectPosition,
    zIndex: String(PRODUCT_OVERLAY_FLYER_Z),
    pointerEvents: 'none',
    overflow: 'hidden',
    borderRadius: `${radius}px`,
    cornerShape,
    opacity: '1',
  })
  document.body.appendChild(flyer)

  // Same bitmap as the visible thumb is usually already decoded — cover in this
  // turn so the overlay can't flash through before Flip starts.
  let hidden = false
  const coverSource = () => {
    if (hidden) return
    hidden = true
    hideFlipSource(source)
  }
  if (flyer.complete && flyer.naturalWidth > 0) {
    coverSource()
  } else {
    flyer.addEventListener('load', coverSource, { once: true })
    flyer.addEventListener('error', coverSource, { once: true })
    window.setTimeout(coverSource, 120)
  }
  return flyer
}

const restoreFlipSource = () => {
  if (!import.meta.client || !flipSourceEl) return
  const el = flipSourceEl

  // Paint full, then let CSS ease a saved desktop thumb down to its dim.
  // Clearing opacity in the same frame as `transition: none` would skip that fade.
  restoreFlipMats(el)
  el.style.transition = 'none'
  el.style.visibility = ''
  el.style.opacity = '1'
  el.style.filter = 'grayscale(0)'
  void el.offsetWidth
  el.style.removeProperty('filter')
  el.style.removeProperty('visibility')
  el.style.removeProperty('transition')
  requestAnimationFrame(() => {
    el.style.removeProperty('opacity')
  })
}

const clearFlipSource = () => {
  flipSourceEl = null
  flipImageUrl = null
  flipBucketItemId = null
  flipSourceProductId = null
}

/**
 * finishClose() calls history.back() to drop the product URL. Vue Router hears
 * that popstate and would run page outros. The flag stays set through that turn.
 */
let overlayHistoryRestore = false

export const isOverlayHistoryRestore = () => overlayHistoryRestore

const beginOverlayHistoryRestore = () => {
  overlayHistoryRestore = true
}

const endOverlayHistoryRestore = () => {
  if (!import.meta.client) {
    overlayHistoryRestore = false
    return
  }
  window.setTimeout(() => {
    overlayHistoryRestore = false
  }, 0)
}

/** Skip page outros for a history change that is really an overlay handoff. */
export const suppressOverlayRouteLeave = async (run: () => Promise<unknown>) => {
  beginOverlayHistoryRestore()
  try {
    return await run()
  } finally {
    endOverlayHistoryRestore()
  }
}

export const useProductOverlay = () => {
  const openSlug = useState<string | null>('product-overlay-slug', () => null)
  const returnUrl = useState<string | null>('product-overlay-return', () => null)
  const pendingFlip = useState<boolean>('product-overlay-pending-flip', () => false)
  const closingFlip = useState<boolean>('product-overlay-closing-flip', () => false)
  /** Backdrop fades in over the page before the flyer moves (flyer sits above it). */
  const backdropReady = useState<boolean>('product-overlay-backdrop', () => false)
  const openImageIndex = useState<number>('product-overlay-image-index', () => 0)
  const returnImage = useState<ProductReturnImage | null>(
    'product-overlay-return-image',
    () => null,
  )
  /**
   * When closing a different product than the Flip shell (in-PDP nav), the
   * materials grid swaps shell ↔ closing so the flyer lands on the closing
   * product without moving the Flip source DOM node.
   */
  const pendingGridSwap = useState<ProductGridSwap | null>(
    'product-overlay-grid-swap',
    () => null,
  )
  /** Cream veil outlives the overlay — layers above it must hold their z-index. */
  const closeVeilActive = useState<boolean>('product-overlay-close-veil', () => false)
  const isOpen = computed(() => !!openSlug.value)
  /** Rail order for PDP Next. Null uses the catalog sequence in getNextProduct. */
  const nextSequence = useState<PdpNextItem[] | null>('product-overlay-next-sequence', () => null)
  /**
   * Pulses when the Materials & Forms flyer actually starts moving, so the
   * surrounding tiles share that same open or close.
   */
  const archiveGridMotion = useState<'open' | 'close' | null>(
    'product-overlay-archive-motion',
    () => null,
  )
  /**
   * Homecoming grid clones sit above the page (z 325). The corner pile has to
   * stay above them until the clones are actually removed, or it ducks under
   * the tiles and pops back.
   */
  const archiveScatterCovering = useState('archive-scatter-covering', () => false)

  const signalArchiveMotion = (phase: 'open' | 'close') => {
    archiveGridMotion.value = phase
  }

  const applyNextSequence = (options: ProductOverlayOpenOptions, alreadyOpen: boolean) => {
    if ('sequence' in options) {
      const list = (options.sequence ?? []).filter((item) => item.slug)
      nextSequence.value = list.length > 1 ? list : null
      return
    }
    if (!alreadyOpen) nextSequence.value = null
  }

  const setCloseVeilActive = (active: boolean) => {
    closeVeilActive.value = active
  }

  const clearCloseArtifacts = () => {
    closeVeilActive.value = false
    if (!import.meta.client) return
    document
      .querySelectorAll('[data-pdp-open-flyer], [data-pdp-close-flyer], [data-pdp-close-veil]')
      .forEach((el) => el.remove())
    restoreFlipMats()
  }

  const open = (slug: string, options: ProductOverlayOpenOptions = {}) => {
    const alreadyOpen = !!openSlug.value
    const { resetRelatedRail } = usePdpRelatedRail()
    applyNextSequence(options, alreadyOpen)

    if (import.meta.client && !alreadyOpen) {
      clearCloseArtifacts()
      // Fresh PDP — never reopen a leftover "More like this" session.
      resetRelatedRail()
      returnUrl.value =
        window.location.pathname + window.location.search + window.location.hash

      if (options.source && !isInstantProductOverlay()) {
        flipSourceEl = options.source
        flipImageUrl = options.flipSrc || null
        flipBucketItemId = options.bucketItemId || null
        flipSourceProductId = options.productId || null
        // Lock opacity 1 before overlay mounts (hover ends → saved CSS would otherwise dip)
        lockFlipSourceFull(options.source)
        // Keep source visible until ProductDetail has a ready flyer (avoids a blank gap)
        pendingFlip.value = true
        // Port the on-screen thumb now — Flip continues once the hero frame exists.
        spawnOpenCoverFlyer(options.source)
      } else {
        clearFlipSource()
        pendingFlip.value = false
      }
      closingFlip.value = false
      // Finish thumbs stay on the page while the nav slides up. Cream arrives
      // with the landed flyer, same as the materials grid.
      backdropReady.value = false
      archiveGridMotion.value = null
      openImageIndex.value =
        typeof options.imageIndex === 'number' && options.imageIndex >= 0
          ? options.imageIndex
          : 0
      returnImage.value = null
      pendingGridSwap.value = null
    } else if (!alreadyOpen) {
      resetRelatedRail()
      clearFlipSource()
      pendingFlip.value = false
      closingFlip.value = false
      backdropReady.value = false
      openImageIndex.value = 0
      pendingGridSwap.value = null
    }

    openSlug.value = slug

    if (import.meta.client) {
      const onPrecrafted =
        window.location.pathname === '/pre-crafted' ||
        /^\/pre-crafted\/[^/]+\/?$/.test(window.location.pathname)
      const url =
        options.path ||
        (onPrecrafted ? `/pre-crafted/${slug}` : `/materials-and-forms/${slug}`)
      const state = { productOverlay: slug }
      // First open pushes a history entry; in-overlay navigation replaces it
      // so one Back / close returns to the original page.
      if (alreadyOpen) {
        window.history.replaceState(state, '', url)
        // In-overlay nav — keep cream + related rail; only ProductDetail soft-swaps.
        // Avoid toggling pending/closing flags when already settled (Transition remounts).
        if (pendingFlip.value || closingFlip.value) {
          restoreFlipSource()
          clearFlipSource()
          pendingFlip.value = false
          closingFlip.value = false
        }
        openImageIndex.value = 0
        // Re-assert stack push after soft-nav (remount races used to clear it).
        const { relatedRailVisible, syncRelatedRailDom } = usePdpRelatedRail()
        if (relatedRailVisible.value) syncRelatedRailDom()
      } else {
        window.history.pushState(state, '', url)
        lockPageScroll()
      }
    }
  }

  /** Source thumb for open + close Flip — kept until finishClose */
  const getFlipSource = () => flipSourceEl

  /** Catalog id of the Flip shell product (original click) */
  const getFlipSourceProductId = () => flipSourceProductId

  /** True when the Flip shell lives in the Materials & Forms archive grid */
  const flipSourceIsArchiveGrid = () =>
    !!(
      import.meta.client &&
      flipSourceEl &&
      flipSourceEl.closest('.products__grid')
    )

  /** True when the Flip shell is a Discovery kebab card */
  const flipSourceIsDiscoveryKebab = () =>
    !!(
      import.meta.client &&
      flipSourceEl &&
      flipSourceEl.closest('[data-d3-gather]')
    )

  /** True when the Flip shell is a cart thumbnail */
  const flipSourceIsCart = () =>
    !!(import.meta.client && flipSourceEl && flipSourceEl.closest('.stack'))

  /** True when the Flip shell is a Curate column image */
  const flipSourceIsCurate = () =>
    !!(import.meta.client && flipSourceEl && flipSourceEl.closest('.showcase'))

  /** True when the Flip shell is a Typology row thumbnail */
  const flipSourceIsTypology = () =>
    !!(
      import.meta.client &&
      flipSourceEl &&
      flipSourceEl.closest('[data-typology-rail]')
    )

  /** True when the Flip shell is a (Pre)Crafted finish thumbnail */
  const flipSourceIsPrecrafted = () =>
    !!(import.meta.client && flipSourceEl && flipSourceEl.closest('.precrafted__finish'))

  /** Skip cream/chrome holds — Flip starts as soon as the flyer is ready */
  const flipSourceStartsImmediately = () =>
    flipSourceIsArchiveGrid() ||
    flipSourceIsDiscoveryKebab() ||
    flipSourceIsCart() ||
    flipSourceIsCurate() ||
    flipSourceIsPrecrafted()

  /** Hero-tier URL preferred for the Flip flyer when prefetched */
  const getFlipImageUrl = () => flipImageUrl

  const clearPendingFlip = () => {
    pendingFlip.value = false
  }

  const setBackdropReady = (ready: boolean) => {
    backdropReady.value = ready
  }

  const setReturnImage = (productId: string, index: number, src?: string | null) => {
    returnImage.value = {
      productId,
      index,
      ...(src ? { src } : {}),
      ...(flipBucketItemId ? { bucketItemId: flipBucketItemId } : {}),
    }
  }

  /**
   * Ask the archive grid to swap shell ↔ closing products (stable slot keys)
   * before Flip measures, so the shell shows the closing product in place.
   */
  const requestGridSwap = (shellId: string, closingId: string) => {
    if (!shellId || !closingId || shellId === closingId) return
    pendingGridSwap.value = { shellId, closingId }
  }

  /** Drop the cursor's Close label immediately — hold keeps it from reappearing mid-close. */
  const dismissCloseCursorLabel = () => {
    if (!import.meta.client) return
    typologyCloseLabelHeld.value = true
  }

  const releaseCloseCursorLabel = () => {
    if (!import.meta.client) return
    const { preset } = useCursor()
    if (preset.value?.tooltip === 'Close') preset.value = null
    typologyCloseLabelHeld.value = false
  }

  const finishClose = () => {
    if (!openSlug.value && !closingFlip.value) return

    releaseCloseCursorLabel()

    const { closeRelatedRail } = usePdpRelatedRail()
    closeRelatedRail()

    const target = returnUrl.value || '/'
    returnUrl.value = null
    // Thumb stays hidden until close flyer finishes; restore here as final handoff
    restoreFlipSource()
    clearFlipSource()
    if (import.meta.client) {
      document.querySelectorAll('[data-pdp-open-flyer]').forEach((el) => el.remove())
    }
    clearFlipOpenGate()
    backdropReady.value = false
    pendingGridSwap.value = null
    nextSequence.value = null
    archiveGridMotion.value = null

    // Unmount while closingFlip is still true so leave isn't a CSS fade
    openSlug.value = null

    if (import.meta.client) {
      unlockPageScroll()

      if (window.history.state?.productOverlay) {
        beginOverlayHistoryRestore()
        window.history.back()
        endOverlayHistoryRestore()
      } else if (
        window.location.pathname.startsWith('/materials-and-forms/') ||
        /^\/pre-crafted\/[^/]+\/?$/.test(window.location.pathname)
      ) {
        window.history.replaceState({}, '', target)
      }

      nextTick(() => {
        pendingFlip.value = false
        closingFlip.value = false
        backdropReady.value = false
      })
    } else {
      pendingFlip.value = false
      closingFlip.value = false
      backdropReady.value = false
    }
  }

  /**
   * Request close. If a Flip source still exists in the DOM, keep the overlay
   * mounted and set closingFlip so ProductDetail can reverse-animate first.
   */
  const close = () => {
    if (!openSlug.value || closingFlip.value) return

    dismissCloseCursorLabel()

    const { relatedRailVisible, closeRelatedRail } = usePdpRelatedRail()
    const hadRelated = relatedRailVisible.value

    if (isInstantProductOverlay()) {
      closeRelatedRail()
      finishClose()
      return
    }

    if (
      import.meta.client &&
      flipSourceEl &&
      document.contains(flipSourceEl)
    ) {
      // Keep related rail width stable for Flip measure — chrome slides out via CSS.
      // finishClose() clears the related push after the flyer lands.
      closingFlip.value = true
      return
    }

    // No Flip — slide related closed with the overlay dismiss.
    closeRelatedRail()

    if (import.meta.client && hadRelated) {
      window.setTimeout(() => finishClose(), PDP_RELATED_RAIL_MS)
      return
    }

    finishClose()
  }

  /** Clear overlay after browser Back — URL already changed via history. */
  const syncFromHistory = () => {
    if (!openSlug.value) return
    const { closeRelatedRail } = usePdpRelatedRail()
    closeRelatedRail()
    openSlug.value = null
    restoreFlipSource()
    clearFlipSource()
    clearFlipOpenGate()
    pendingFlip.value = false
    closingFlip.value = false
    backdropReady.value = false
    returnUrl.value = null
    pendingGridSwap.value = null
    nextSequence.value = null
    archiveGridMotion.value = null
    if (import.meta.client) {
      unlockPageScroll()
    }
  }

  return {
    openSlug,
    isOpen,
    open,
    close,
    finishClose,
    syncFromHistory,
    getFlipSource,
    getFlipSourceProductId,
    flipSourceIsArchiveGrid,
    flipSourceIsDiscoveryKebab,
    flipSourceIsCart,
    flipSourceIsCurate,
    flipSourceIsTypology,
    flipSourceIsPrecrafted,
    flipSourceStartsImmediately,
    getFlipImageUrl,
    clearPendingFlip,
    setBackdropReady,
    hideFlipSource,
    restoreFlipSource,
    spawnOpenCoverFlyer,
    beginFlipOpenGate,
    releaseFlipOpenGate,
    waitForFlipOpenGate,
    pendingFlip,
    closingFlip,
    backdropReady,
    openImageIndex,
    returnImage,
    setReturnImage,
    pendingGridSwap,
    nextSequence,
    archiveGridMotion,
    archiveScatterCovering,
    signalArchiveMotion,
    requestGridSwap,
    closeVeilActive,
    setCloseVeilActive,
  }
}
