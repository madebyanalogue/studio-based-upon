<template>
  <div
    ref="pageEl"
    class="discover-page"
    :class="{
      'discover-page--enter': pageEntering && !compact,
      'discover-page--settled': pageSettled || compact,
      'discover-page--simple': compact,
    }"
  >
    <svg
      class="discover-page__title-filter"
      viewBox="0 0 0 0"
      aria-hidden="true"
      focusable="false"
    >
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

    <header class="discover-page__intro">
      <h1 class="interface discover-page__heading">Spaces</h1>
      <p class="mono-copy discover-page__lede">{{ pageLede }}</p>
    </header>

    <h2
      ref="titleEl"
      class="h3 discover-page__row-title"
      :class="{
        'discover-page__row-title--pending': !titlePaintReady,
        'discover-page__row-title--front': titleFront,
      }"
      :style="{ filter: titleBaseFilter, WebkitFilter: titleBaseFilter }"
      aria-live="polite"
    >
      {{ titleText }}
    </h2>

    <div class="discover-page__content" @pointerleave="onColumnPointerLeave">
      <template v-for="block in page.content" :key="block._key">
        <DiscoverCollectionRail
          v-if="block._type === 'collectionBlock' && block.collection"
          :collection="block.collection"
          :display-mode="block.displayMode"
        />
        <DiscoverStoryBreak
          v-else-if="block._type === 'breakerBlock'"
          :breaker="block"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import {
  typologyPointerPaused,
  typologyRowHoverKey,
  typologyRowsLocked,
} from '~/composables/useTypologyRowHover'

definePageMeta({
  layout: 'curated-discover',
  pageTransition: false,
})

const COMPACT_QUERY = '(max-width: 899px)'
const isCompactNow = () =>
  import.meta.client && window.matchMedia(COMPACT_QUERY).matches
const compact = ref(false)
let compactQuery: MediaQueryList | null = null

const TITLE_BLUR_MAX = 75
const TITLE_GOOEY_OUT_DUR = 0.65
const TITLE_GOOEY_IN_DUR = 2.4
/** PDP open — stay with the Flip, same beat as Materials & Forms. */
const TITLE_PDP_GOOEY_OUT_DUR = 1.2
// The color matrix hides anything blurrier than this, so the in-tween starts here.
const TITLE_GOOEY_IN_BLUR = 8
/** Card travel from the open pose before the heading is fully melted. */
const TITLE_GOOEY_SCROLL_VH = 1
/** Fully gone this far before the first item overlaps the heading. */
const TITLE_GOOEY_CLEARANCE = 28

const {
  isOpen: productOverlayOpen,
  flipSourceIsTypology,
} = useProductOverlay()
const { page } = useCuratedDiscover()
const pageLede = computed(
  () =>
    page.value.heroBody?.trim() ||
    'Explore works through curated collections of space, material and form.',
)

useHead(() => ({
  title: page.value.seoTitle || 'Spaces — Studio Based Upon',
  meta: page.value.seoDescription
    ? [{ name: 'description', content: page.value.seoDescription }]
    : [],
}))

const titleEl = ref<HTMLElement | null>(null)
const titleText = ref('')
const titlePaintReady = ref(false)
/** Lift the row title above the product overlay while it melts for a PDP open. */
const titleFront = ref(false)
const titleFilterId = `typology-title-goo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const titleBaseFilter = `url(#${titleFilterId}) blur(0.25px)`
/** Product overlay owns the title until it has melted back in. */
let titleHeldForProduct = false
let titleRestoreStarted = false
let titleProductGen = 0

let titleSplitInstance: InstanceType<typeof SplitText> | null = null
let titleSwapLock = false
let titleSwapGen = 0
let titleSwapTween: gsap.core.Tween | null = null
let titleSwapAbort: (() => void) | null = null
let titleIncoming: string | null = null
let pluginsRegistered = false

const prefersReducedMotion = () =>
  import.meta.client &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const titleWords = () =>
  (titleEl.value?.querySelectorAll('.discover-page__title-word') ||
    []) as NodeListOf<Element> | never[]

/** 1 = solid, 0 = melted. Matches the materials & forms scroll scrub. */
const applyTitleGooey = (effect: number) => {
  if (titleSwapLock || titleHeldForProduct) return
  const t = Math.max(0, Math.min(1, effect))
  const words = titleWords()
  const target = words.length ? words : titleEl.value
  if (!target) return
  if (prefersReducedMotion() || !words.length) {
    gsap.set(target, { opacity: t })
    return
  }
  gsap.set(words, {
    filter: `blur(${TITLE_BLUR_MAX * (1 - t)}px)`,
    opacity: t,
  })
}

const parkTitleSharp = () => {
  const words = Array.from(titleWords())
  if (words.length && !prefersReducedMotion()) {
    gsap.set(words, { filter: 'blur(0px)', opacity: 1 })
    return
  }
  if (titleEl.value) gsap.set(titleEl.value, { opacity: 1 })
}

/** Melt the typology title away while a product is open, then back on close. */
const meltTitleForProduct = async () => {
  if (isCompactNow()) return
  if (!titlePaintReady.value && !titleText.value) return
  const gen = ++titleProductGen
  titleHeldForProduct = true
  titleRestoreStarted = false
  titleFront.value = true

  const interrupted = Boolean(titleSwapTween) || titleSwapLock
  abortTitleSwapTween()
  titleSwapGen += 1
  if (interrupted) parkTitleSharp()

  titleSwapLock = true
  const outWords = Array.from(titleWords())
  const outTarget = outWords.length ? outWords : titleEl.value
  if (!outTarget) {
    titleSwapLock = false
    if (!titleRestoreStarted) titleFront.value = false
    return
  }

  if (prefersReducedMotion()) {
    gsap.set(outTarget, { opacity: 0 })
    titleSwapLock = false
    if (gen !== titleProductGen) return
    if (!titleRestoreStarted) titleFront.value = false
    return
  }

  await gooeyTween(outTarget, {
    filter: outWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
    duration: TITLE_PDP_GOOEY_OUT_DUR,
    ease: 'power2.inOut',
  })

  if (gen !== titleProductGen) return
  titleSwapLock = false
  if (!titleRestoreStarted) titleFront.value = false
}

const restoreTitleAfterProduct = async () => {
  if (!titleHeldForProduct || titleRestoreStarted) return
  const gen = titleProductGen
  titleRestoreStarted = true
  titleFront.value = true

  const targetEffect = typologyRowsLocked.value ? titleApproachEffect() : 1
  titleSwapGen += 1
  abortTitleSwapTween()
  titleSwapLock = true

  let inWords = Array.from(titleWords())
  if (!inWords.length && titleText.value && !prefersReducedMotion()) {
    ensurePlugins()
    resplitTitleWords()
    inWords = Array.from(titleWords())
  }
  const inTarget = inWords.length ? inWords : titleEl.value

  if (prefersReducedMotion() || !inTarget || targetEffect < 0.05) {
    titleSwapLock = false
    titlePaintReady.value = true
    titleFront.value = false
    titleHeldForProduct = false
    titleRestoreStarted = false
    applyTitleGooey(targetEffect)
    return
  }

  gsap.set(inTarget, {
    filter: inWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
  })
  titlePaintReady.value = true

  await gooeyTween(inTarget, {
    filter: inWords.length
      ? `blur(${TITLE_BLUR_MAX * (1 - targetEffect)}px)`
      : undefined,
    opacity: targetEffect,
    duration: TITLE_GOOEY_IN_DUR * 0.55,
    ease: 'power3.out',
  })

  if (gen !== titleProductGen || !titleHeldForProduct) return
  titleSwapLock = false
  titleFront.value = false
  titleHeldForProduct = false
  titleRestoreStarted = false
  applyTitleGooey(typologyRowsLocked.value ? titleApproachEffect() : 1)
}

let titleScrubRaf = 0
let titleScrubEffect = 1
/** Furthest the first item has sat from the heading this open — that pose stays solid. */
let titleApproachSpan = 0

/** How solid the heading should be as the open row's first item approaches it. */
const titleApproachEffect = () => {
  const title = titleEl.value
  if (!title || !typologyRowsLocked.value) return 1
  const card = pageEl.value?.querySelector<HTMLElement>(
    '.collection-rail--hot .collection-rail__card--anchor .discover-card__media',
  )
  if (!card) return 1
  const gap = card.getBoundingClientRect().left - title.getBoundingClientRect().right
  const fromClear = gap - TITLE_GOOEY_CLEARANCE
  titleApproachSpan = Math.max(titleApproachSpan, fromClear)
  // Open pose stays solid. The melt then runs for a full viewport of
  // card travel, so the blur eases off instead of dropping out at once.
  const melt = Math.max(
    titleApproachSpan,
    240,
    window.innerHeight * TITLE_GOOEY_SCROLL_VH,
  )
  const traveled = titleApproachSpan - fromClear
  return Math.min(1, Math.max(0, 1 - traveled / melt))
}

const tickTitleScrub = () => {
  titleScrubRaf = requestAnimationFrame(tickTitleScrub)
  if (!typologyRowsLocked.value) return
  const effect = titleApproachEffect()
  if (titleSwapLock) {
    // Wheel moved the first item into the heading while it was still melting in.
    if (effect > 0.96) return
    abortTitleSwapTween()
    titleSwapGen += 1
    titleSwapLock = false
    titlePaintReady.value = true
  }
  if (Math.abs(effect - titleScrubEffect) < 0.002) return
  titleScrubEffect = effect
  applyTitleGooey(effect)
}

const startTitleScrub = () => {
  if (titleScrubRaf) return
  titleScrubEffect = -1
  titleScrubRaf = requestAnimationFrame(tickTitleScrub)
}

const stopTitleScrub = (restore = true) => {
  if (titleScrubRaf) cancelAnimationFrame(titleScrubRaf)
  titleScrubRaf = 0
  titleScrubEffect = 1
  titleApproachSpan = 0
  if (restore && !titleSwapLock) applyTitleGooey(1)
}

const abortTitleSwapTween = () => {
  const tween = titleSwapTween
  const abort = titleSwapAbort
  titleSwapTween = null
  titleSwapAbort = null
  tween?.kill()
  abort?.()
}

const power3Out = (t: number) => 1 - Math.pow(1 - t, 3)

/** Skip the fully hidden part of the 75px melt and keep the same pace once it shows. */
const gooeyInWindow = () => {
  const hidden = 1 - Math.cbrt(TITLE_GOOEY_IN_BLUR / TITLE_BLUR_MAX)
  return { from: hidden, duration: TITLE_GOOEY_IN_DUR * (1 - hidden) }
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

const resplitTitleWords = () => {
  titleSplitInstance?.revert()
  titleSplitInstance = null
  if (!titleEl.value || prefersReducedMotion()) return
  titleSplitInstance = new SplitText(titleEl.value, {
    type: 'words',
    wordsClass: 'discover-page__title-word',
  })
}

const ensurePlugins = () => {
  if (pluginsRegistered || !import.meta.client) return
  gsap.registerPlugin(SplitText)
  pluginsRegistered = true
}

const titleGooeyOut = async (ownGen = true) => {
  if (!import.meta.client || !titleEl.value) return
  if (!titlePaintReady.value && !titleText.value) return

  if (prefersReducedMotion()) {
    titlePaintReady.value = false
    titleText.value = ''
    return
  }

  const gen = ownGen ? ++titleSwapGen : titleSwapGen
  if (ownGen) abortTitleSwapTween()
  titleSwapLock = true

  const outWords = Array.from(titleWords())
  const outTarget = outWords.length ? outWords : titleEl.value

  await gooeyTween(outTarget, {
    filter: outWords.length ? `blur(${TITLE_BLUR_MAX}px)` : undefined,
    opacity: 0,
    duration: TITLE_GOOEY_OUT_DUR,
    ease: 'power2.in',
  })

  if (gen !== titleSwapGen) return
  if (ownGen) titlePaintReady.value = false
  titleSwapLock = false
}

const titleGooeyIn = async (next: string) => {
  if (!import.meta.client || !titleEl.value) {
    titleText.value = next
    return
  }

  ensurePlugins()
  const gen = titleSwapGen
  titleSwapLock = true

  // Hide before the split is reverted, or the new title paints sharp for a frame.
  titlePaintReady.value = false
  titleEl.value.style.visibility = 'hidden'
  titleSplitInstance?.revert()
  titleSplitInstance = null
  gsap.set(titleEl.value, { clearProps: 'opacity,visibility' })
  titleEl.value.style.visibility = 'hidden'
  titleText.value = next
  await nextTick()
  if (!titleEl.value || gen !== titleSwapGen) return

  if (document.fonts?.status !== 'loaded' && document.fonts?.ready) {
    await document.fonts.ready
  }
  if (!titleEl.value || gen !== titleSwapGen) return

  resplitTitleWords()
  const inWords = Array.from(titleWords())
  const inTarget = inWords.length ? inWords : titleEl.value

  if (prefersReducedMotion()) {
    titleEl.value.style.removeProperty('visibility')
    titleSwapLock = false
    titlePaintReady.value = true
    gsap.set(inTarget, { filter: 'none', opacity: 1 })
    return
  }

  const { from, duration } = gooeyInWindow()
  const applyIn = (t: number) => {
    const progress = power3Out(t)
    gsap.set(inTarget, {
      filter: `blur(${TITLE_BLUR_MAX * (1 - progress)}px)`,
      opacity: progress,
    })
  }
  applyIn(from)
  titleEl.value.style.removeProperty('visibility')
  titlePaintReady.value = true
  await nextTick()
  if (!titleEl.value || gen !== titleSwapGen) return

  const clock = { t: from }
  await gooeyTween(clock, {
    t: 1,
    duration,
    ease: 'none',
    onUpdate: () => applyIn(clock.t),
  })

  if (gen !== titleSwapGen) return
  titleSwapLock = false
}

const swapTitleGooey = async (next: string) => {
  if (!next) return
  if (next === titleIncoming) return
  if (next === titleText.value && titlePaintReady.value && !titleSwapLock) return
  titleIncoming = next
  const gen = ++titleSwapGen
  abortTitleSwapTween()
  try {
    const showing =
      titlePaintReady.value && !!titleText.value && titleText.value !== next
    if (showing) {
      await titleGooeyOut(false)
      if (gen !== titleSwapGen) return
    }
    if (gen !== titleSwapGen) return
    await titleGooeyIn(next)
  } finally {
    if (titleIncoming === next) titleIncoming = null
  }
}

const hideTitleGooey = async () => {
  const genAtStart = titleSwapGen
  await titleGooeyOut()
  // A trigger entered while this was leaving. Leave that title alone.
  if (titleIncoming || titleSwapGen !== genAtStart + 1) return
  titleText.value = ''
  titleSplitInstance?.revert()
  titleSplitInstance = null
}

const setHoveredTitle = (title: string | null) => {
  if (isCompactNow()) return
  // PDP owns the melt until close restore finishes.
  if (titleHeldForProduct || productOverlayOpen.value) return
  if (title) {
    void swapTitleGooey(title)
    return
  }
  void hideTitleGooey()
}

const onColumnPointerLeave = () => {
  if (typologyActiveRailId.value) return
  setHoveredTitle(null)
}

provide(typologyRowHoverKey, { setHoveredTitle })

const pageEl = ref<HTMLElement | null>(null)
const pageEntering = ref(true)
const pageSettled = ref(false)
const FIRST_WIPE_S = 2
const REST_FADE_S = 1.2
const REST_STAGGER_S = 0.4
const WIPE_DELAY_S = 0.1
const LEAVE_WIPE_S = 0.4
let centerPadObserver: ResizeObserver | null = null
let enterTween: gsap.core.Timeline | null = null
let leaveTween: gsap.core.Timeline | null = null
let leavePromise: Promise<void> | null = null

/** The one picture that is on screen for a row before it opens. */
const rowWipeTarget = (row: HTMLElement) =>
  row.querySelector<HTMLElement>(
    '.collection-rail__card--trigger .discover-card__media, .story-break__media',
  ) || row

/** Reveal grows downward: the top edge stays open, the bottom inset closes. */
const setTopWipe = (el: HTMLElement, bottom: number) => {
  el.style.clipPath = `inset(0% 0% ${bottom}% 0%)`
}

/** Reveal grows upward: the bottom edge stays open, the top inset closes. */
const setWipeUp = (el: HTMLElement, top: number) => {
  el.style.clipPath = `inset(${top}% 0% 0% 0%)`
}

const clearTopWipe = (el: HTMLElement) => {
  el.style.removeProperty('clip-path')
}

const clipBottom = (el: HTMLElement) => {
  const match = (el.style.clipPath || '').match(
    /inset\(\s*[0-9.]+%\s+[0-9.]+%\s+([0-9.]+)%/,
  )
  return match ? Number(match[1]) : 0
}

/** Pictures that are actually on screen, including an open row. */
const columnWipeTargets = () => {
  if (!pageEl.value) return []
  return [
    ...pageEl.value.querySelectorAll<HTMLElement>(
      '.discover-card__media, .story-break__media',
    ),
  ].filter((el) => {
    const card = el.closest<HTMLElement>('.collection-rail__card')
    if (!card) return true
    return Number(getComputedStyle(card).opacity) > 0.05
  })
}

const mediaImage = (el: HTMLElement) =>
  el instanceof HTMLImageElement ? el : el.querySelector('img')

/** Hard loads paint before images decode. Hold the clip until they can wipe. */
const waitForEnterImages = (targets: HTMLElement[]) =>
  Promise.race([
    Promise.all(
      targets.map((target) => {
        const img = mediaImage(target)
        if (!img || (img.complete && img.naturalWidth > 0)) return Promise.resolve()
        return new Promise<void>((resolve) => {
          const done = () => resolve()
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
        })
      }),
    ),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 2200)
    }),
  ])

let enterStarted = false
let enterCancelled = false

const playPageEnter = async () => {
  if (!import.meta.client || !pageEl.value || enterStarted || enterCancelled) return
  if (isCompactNow()) {
    pageEntering.value = false
    pageSettled.value = true
    return
  }
  let items = [
    ...pageEl.value.querySelectorAll<HTMLElement>('.discover-page__content > *'),
  ].map((row) => ({ row, target: rowWipeTarget(row) }))

  if (!items.length) {
    pageSettled.value = true
    return
  }

  if (prefersReducedMotion()) {
    items.forEach(({ row, target }) => {
      clearTopWipe(target)
      row.style.removeProperty('pointer-events')
      row.style.removeProperty('opacity')
      row.style.removeProperty('transition')
    })
    pageEntering.value = false
    pageSettled.value = true
    return
  }

  enterStarted = true
  await waitForEnterImages(items.map(({ target }) => target))
  if (!pageEl.value || enterCancelled) {
    enterStarted = false
    return
  }

  items = [
    ...pageEl.value.querySelectorAll<HTMLElement>('.discover-page__content > *'),
  ].map((row) => ({ row, target: rowWipeTarget(row) }))
  if (!items.length) {
    enterStarted = false
    pageSettled.value = true
    return
  }

  items.forEach(({ row, target }, index) => {
    row.style.pointerEvents = 'none'
    row.style.transition = 'none'
    if (index === 0) {
      setWipeUp(target, 100)
      return
    }
    clearTopWipe(target)
    row.style.opacity = '0'
  })
  pageEntering.value = false

  enterTween = gsap.timeline({
    delay: WIPE_DELAY_S,
    onComplete: () => {
      enterTween = null
      pageSettled.value = true
      items.forEach(({ row, target }) => {
        clearTopWipe(target)
        row.style.removeProperty('pointer-events')
        row.style.removeProperty('opacity')
        row.style.removeProperty('transition')
      })
    },
  })

  const first = items[0]
  if (first) {
    const clip = { top: 100 }
    enterTween.to(
      clip,
      {
        top: 0,
        duration: FIRST_WIPE_S,
        ease: 'power3.out',
        onUpdate: () => setWipeUp(first.target, clip.top),
        onComplete: () => {
          clearTopWipe(first.target)
          first.row.style.removeProperty('pointer-events')
          first.row.style.removeProperty('transition')
        },
      },
      0,
    )
  }

  items.slice(1).forEach(({ row }, index) => {
    enterTween!.to(
      row,
      {
        opacity: 1,
        duration: REST_FADE_S,
        ease: 'power2.out',
        onComplete: () => {
          row.style.removeProperty('pointer-events')
          row.style.removeProperty('transition')
        },
      },
      FIRST_WIPE_S + index * REST_STAGGER_S,
    )
  })
}

const playPageLeave = () => {
  if (isCompactNow()) return Promise.resolve()
  if (leavePromise) return leavePromise
  leavePromise = (async () => {
    enterTween?.kill()
    enterTween = null
    stopTitleScrub(false)

    const targets = columnWipeTargets()
    const titleShowing = Boolean(titleText.value)

    if (prefersReducedMotion()) {
      targets.forEach((el) => setTopWipe(el, 100))
      if (titleShowing) {
        titlePaintReady.value = false
        titleText.value = ''
      }
      return
    }

    const wipe = new Promise<void>((resolve) => {
      if (!targets.length) {
        resolve()
        return
      }
      leaveTween = gsap.timeline({
        onComplete: () => {
          leaveTween = null
          resolve()
        },
      })
      targets.forEach((el) => {
        const clip = { bottom: clipBottom(el) }
        leaveTween!.to(
          clip,
          {
            bottom: 100,
            duration: LEAVE_WIPE_S,
            ease: 'power3.out',
            onUpdate: () => setTopWipe(el, clip.bottom),
          },
          0,
        )
      })
    })

    await Promise.all([
      wipe,
      titleShowing ? titleGooeyOut() : Promise.resolve(),
    ])
  })()
  return leavePromise
}

onBeforeRouteLeave((to, from) => {
  if (isOverlayHistoryRestore() || to.path === from.path) return
  if (isCompactNow()) return
  return playPageLeave()
})

/** Pad top/bottom so first & last thumbnails’ centers sit on the viewport midline. */
const syncCenterPad = () => {
  if (!import.meta.client || !pageEl.value) return
  if (isCompactNow()) {
    pageEl.value.style.removeProperty('--rail-center-pad-top')
    pageEl.value.style.removeProperty('--rail-center-pad-bottom')
    return
  }

  const anchors = [
    ...pageEl.value.querySelectorAll<HTMLElement>('.collection-rail__card--anchor'),
  ]
  const cards = [
    ...pageEl.value.querySelectorAll<HTMLElement>('.collection-rail__card'),
  ]
  if (!anchors.length && !cards.length) return

  const firstCard = anchors[0] || cards[0]!
  const lastCard = anchors[anchors.length - 1] || cards[cards.length - 1]!

  const thumbCenterOffset = (card: HTMLElement, from: 'top' | 'bottom') => {
    const rail = card.closest('.collection-rail')
    const media =
      card.querySelector<HTMLElement>('.discover-card__media') || card
    if (!rail) return media.getBoundingClientRect().height / 2
    const railRect = rail.getBoundingClientRect()
    const mediaRect = media.getBoundingClientRect()
    const centerY = mediaRect.top + mediaRect.height / 2
    return from === 'top'
      ? centerY - railRect.top
      : railRect.bottom - centerY
  }

  const mid =
    (window.visualViewport?.height ?? window.innerHeight) / 2
  // Any leftover #app bottom padding still extends scroll past the pad.
  const app = document.getElementById('app')
  const appPadBottom = app
    ? Number.parseFloat(getComputedStyle(app).paddingBottom) || 0
    : 0

  const padTop = Math.max(0, mid - thumbCenterOffset(firstCard, 'top'))
  const desktop = window.matchMedia('(min-width: 768px)').matches
  const restingTrigger =
    pageEl.value.querySelector<HTMLElement>(
      '.collection-rail:not(.collection-rail--active) .collection-rail__card--trigger',
    ) || firstCard
  const cardSize = restingTrigger.getBoundingClientRect().width
  const lastRail = lastCard.closest('.collection-rail')
  const gapRest = lastRail
    ? Number.parseFloat(
        getComputedStyle(lastRail).getPropertyValue('--discover-rail-gap-rest'),
      ) || 15
    : 15
  // Closed rows share the open portrait height as their vertical reference.
  const portraitCellHeight = cardSize * 2
  const portraitBottomOffset = portraitCellHeight / 2 + gapRest / 2
  const padBottom = Math.max(
    0,
    mid -
      (desktop ? portraitBottomOffset : thumbCenterOffset(lastCard, 'bottom')) -
      appPadBottom,
  )

  pageEl.value.style.setProperty('--rail-center-pad-top', `${padTop}px`)
  pageEl.value.style.setProperty('--rail-center-pad-bottom', `${padBottom}px`)

  const lenis = useNuxtApp().$lenis as { resize?: () => void } | undefined
  lenis?.resize?.()
}

const scrollPageToTop = () => {
  if (!import.meta.client) return
  history.scrollRestoration = 'manual'
  const lenis = useNuxtApp().$lenis as
    | { scrollTo?: (value: number, opts?: { immediate?: boolean; force?: boolean }) => void }
    | undefined
  lenis?.scrollTo?.(0, { immediate: true, force: true })
  window.scrollTo(0, 0)
  document.documentElement.scrollTop = 0
  document.body.scrollTop = 0
}

const observeCenterPad = () => {
  centerPadObserver?.disconnect()
  centerPadObserver = null
  if (!import.meta.client || !pageEl.value || typeof ResizeObserver === 'undefined') {
    syncCenterPad()
    return
  }
  centerPadObserver = new ResizeObserver(() => syncCenterPad())
  pageEl.value
    .querySelectorAll(
      '.collection-rail, .collection-rail__scroller, .collection-rail__card--anchor, .discover-card__media',
    )
    .forEach((el) => centerPadObserver!.observe(el))
  syncCenterPad()
}

if (import.meta.client) {
  history.scrollRestoration = 'manual'
  scrollPageToTop()
  requestAnimationFrame(() => scrollPageToTop())
}

const onCompactChange = () => {
  compact.value = compactQuery?.matches ?? isCompactNow()
  if (compact.value) {
    pageEntering.value = false
    pageSettled.value = true
    stopTitleScrub(false)
  }
  syncCenterPad()
}

onMounted(() => {
  compactQuery = window.matchMedia(COMPACT_QUERY)
  compact.value = compactQuery.matches
  compactQuery.addEventListener('change', onCompactChange)
  nextTick(() => {
    if (isCompactNow()) {
      pageEntering.value = false
      pageSettled.value = true
      return
    }
    observeCenterPad()
    scrollPageToTop()
    playPageEnter()
    // Images may settle aspect after decode
    window.setTimeout(() => {
      observeCenterPad()
      scrollPageToTop()
    }, 300)
  })
  window.addEventListener('resize', syncCenterPad)
  window.visualViewport?.addEventListener('resize', syncCenterPad)
})

watch(pageSettled, (settled) => {
  if (settled && !isCompactNow()) nextTick(() => observeCenterPad())
})

watch(
  () => page.value.content.length,
  (length) => {
    if (!import.meta.client || !length || enterStarted) return
    nextTick(() => playPageEnter())
  },
)

const syncOutsideCloseCursor = (locked: boolean) => {
  if (!import.meta.client) return
  const root = document.documentElement
  if (locked) root.setAttribute('data-cursor', 'close-label')
  else if (root.getAttribute('data-cursor') === 'close-label') root.removeAttribute('data-cursor')
}

watch(typologyRowsLocked, (locked) => {
  if (isCompactNow()) return
  syncOutsideCloseCursor(locked)
  if (locked) startTitleScrub()
  else stopTitleScrub()
})

watch(productOverlayOpen, (open) => {
  if (open) {
    if (flipSourceIsTypology()) void meltTitleForProduct()
    return
  }
  void restoreTitleAfterProduct()
})

const stopPausedPointer = (event: Event) => {
  event.preventDefault()
  event.stopPropagation()
}

const pausedPointerEvents = ['pointerdown', 'pointerup', 'click', 'wheel', 'touchstart', 'touchmove'] as const

const syncPointerPause = (paused: boolean) => {
  if (!import.meta.client || isCompactNow()) return
  document.documentElement.classList.toggle('typology-pointer-paused', paused)
  for (const name of pausedPointerEvents) {
    if (paused) {
      document.addEventListener(name, stopPausedPointer, { capture: true, passive: false })
    } else {
      document.removeEventListener(name, stopPausedPointer, { capture: true })
    }
  }
}

watch(typologyPointerPaused, syncPointerPause)

onBeforeUnmount(() => {
  compactQuery?.removeEventListener('change', onCompactChange)
  compactQuery = null
  enterCancelled = true
  syncOutsideCloseCursor(false)
  syncPointerPause(false)
  stopTitleScrub(false)
  enterTween?.kill()
  enterTween = null
  leaveTween?.kill()
  leaveTween = null
  abortTitleSwapTween()
  titleSplitInstance?.revert()
  titleSplitInstance = null
  window.removeEventListener('resize', syncCenterPad)
  window.visualViewport?.removeEventListener('resize', syncCenterPad)
  centerPadObserver?.disconnect()
  centerPadObserver = null
})
</script>

<style scoped>
.discover-page {
  --discover-section-gap: 0;
  /* Fallback until measured — JS sets exact pads from thumbnail centers */
  --rail-center-pad-top: calc(50dvh - 12vw);
  --rail-center-pad-bottom: calc(50dvh - 12vw);
  padding-top: var(--rail-center-pad-top);
  padding-bottom: var(--rail-center-pad-bottom);
}

@media (min-width: 768px) {
  .discover-page {
    /* Portrait open-cell height (~2 × 20vw) as the bottom scroll stop */
    --rail-center-pad-bottom: calc(50dvh - 20vw);
  }
}

.discover-page--enter .discover-page__content > * :deep(.discover-card__media),
.discover-page--enter .discover-page__content > * :deep(.story-break__media) {
  clip-path: inset(100% 0% 0% 0%);
}

.discover-page:not(.discover-page--settled) :deep(.collection-rail .collection-rail__card--trigger) {
  pointer-events: none;
}

.discover-page__lede {
  display: none;
}

.discover-page__heading {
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

.discover-page__title-filter {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}

.discover-page__row-title {
  position: fixed;
  left: var(--discover-gutter, var(--gutter));
  top: 50%;
  z-index: 30;
  margin: 0;
  max-width: min(36vw, 18rem);
  transform: translateY(-50%) translateX(0);
  pointer-events: none;
  will-change: filter, opacity;
}

/* Above the product overlay (350) while the gooey melts with the Flip. */
.discover-page__row-title--front {
  z-index: 450;
}

.discover-page__row-title--pending {
  visibility: hidden !important;
  opacity: 0 !important;
}

.discover-page__row-title :deep(.discover-page__title-word) {
  display: inline-block;
  will-change: filter, opacity;
}

.discover-page__content {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.discover-page__content :deep(.collection-rail) {
  transition:
    filter 0.15s ease,
    --rail-open 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

.discover-page__content :deep(.discover-card__image),
.discover-page__content :deep(.discover-card__meta) {
  transition: opacity 0.15s ease;
}

/*
 * Dim sibling rows by fading the image only — keep the media mat opaque
 * (background-color) so WebGL never shows through.
 */
.discover-page__content--row-hot
  :deep(.collection-rail:not(.collection-rail--hot)) {
  filter: grayscale(1);
}

.discover-page__content--row-hot
  :deep(.collection-rail:not(.collection-rail--hot) .discover-card__image),
.discover-page__content--row-hot
  :deep(.collection-rail:not(.collection-rail--hot) .discover-card__meta) {
  opacity: 0.1;
}

/* An open row stays put. Only another row's trigger cell can be opened. */
.discover-page__content--row-locked
  :deep(.collection-rail:not(.collection-rail--hot)) {
  pointer-events: none;
  transition:
    filter 0.5s ease,
    --rail-open 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

.discover-page__content--row-locked
  :deep(.collection-rail:not(.collection-rail--hot) .collection-rail__card--trigger) {
  pointer-events: auto;
}

.discover-page__content--row-locked
  :deep(
    .collection-rail:not(.collection-rail--hot):has(.collection-rail__card--trigger:hover)
  ) {
  filter: grayscale(1);
}

.discover-page__content--row-locked
  :deep(
    .collection-rail:not(.collection-rail--hot):has(.collection-rail__card--trigger:hover)
      .discover-card__image
  ),
.discover-page__content--row-locked
  :deep(
    .collection-rail:not(.collection-rail--hot):has(.collection-rail__card--trigger:hover)
      .discover-card__meta
  ) {
  opacity: 0.5;
  transition: opacity 0.5s ease;
}

@media (max-width: 899px) {
  .discover-page {
    --discover-section-gap: 2.25rem;
    --rail-center-pad-top: 0px;
    --rail-center-pad-bottom: 0px;
    padding-top: calc(var(--header-height) + 2rem);
    padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  }

  .discover-page__title-filter,
  .discover-page__row-title {
    display: none;
  }

  .discover-page__intro {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    padding: 0.75rem var(--gutter) 2rem;
  }

  .discover-page__heading {
    position: static;
    width: auto;
    height: auto;
    padding: 0;
    margin: 0;
    overflow: visible;
    clip: auto;
    clip-path: none;
    white-space: normal;
    border: 0;
    max-width: 100%;
    transform: none;
  }

  .discover-page__lede {
    display: block;
    margin: 0;
    max-width: 34rem;
    min-width: 0;
    color: var(--muted);
  }

  .discover-page__content {
    padding-top: 0;
    gap: 0;
  }

  .discover-page--enter .discover-page__content > * :deep(.discover-card__media),
  .discover-page--enter .discover-page__content > * :deep(.story-break__media) {
    clip-path: none;
  }

  .discover-page:not(.discover-page--settled)
    :deep(.collection-rail .collection-rail__card--trigger) {
    pointer-events: auto;
  }

  .discover-page__content :deep(.collection-rail),
  .discover-page__content :deep(.discover-card__image),
  .discover-page__content :deep(.discover-card__meta) {
    transition: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .discover-page__content :deep(.collection-rail) {
    transition: none;
  }

  .discover-page--enter .discover-page__content > * :deep(.discover-card__media),
  .discover-page--enter .discover-page__content > * :deep(.story-break__media) {
    clip-path: none;
  }
}
</style>

<style>
/* Holds every hit target until a row handoff has finished opening. */
html.typology-pointer-paused,
html.typology-pointer-paused * {
  pointer-events: none !important;
}
</style>
