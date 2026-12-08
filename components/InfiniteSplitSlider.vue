<template>
  <section
    ref="rootEl"
    class="split-slider"
        @pointerenter="onSliderPointerEnter"
    @pointermove="onSliderPointerMove"
    @pointerleave="onSliderPointerLeave"
    :class="{
      'split-slider--ready': surfaceReady,
      'split-slider--type-on': typeLayerVisible,
      'split-slider--opening': openingProduct,
    }"
    aria-label="Infinite split slider"
  >
    <svg class="split-slider__filter" viewBox="0 0 0 0" aria-hidden="true">
      <defs>
        <filter :id="blurFilterId">
          <feColorMatrix
            in="SourceGraphic"
            type="matrix"
            values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 255 -140"
          />
        </filter>
      </defs>
    </svg>

    <div ref="leftEl" class="split-slider__column split-slider__column--left" />
    <div ref="rightEl" class="split-slider__column split-slider__column--right" />

    <div v-if="phoneLayout" class="split-slider__phone">
      <div ref="phoneCopyEl" class="split-slider__phone-copy">
        <p v-for="(line, i) in phoneIntroLines" :key="`phone-copy-${i}`">
          {{ line }}
        </p>
      </div>
      <div
        ref="phoneGridEl"
        class="split-slider__phone-carousel"
        @pointerdown="onPhoneCarouselPointerDown"
        @pointermove="onPhoneCarouselPointerMove"
      >
        <div class="split-slider__phone-track">
          <button
            v-for="thumb in phoneThumbs"
            :key="thumb.key"
            type="button"
            class="split-slider__phone-thumb"
            :aria-label="thumb.title"
            @click="onPhoneThumb(thumb, $event)"
          >
            <span class="split-slider__phone-media">
              <img :src="thumb.src" :alt="thumb.title" draggable="false" />
            </span>
            <span class="split-slider__phone-meta">{{ thumb.title }}</span>
          </button>
        </div>
      </div>
      <nav ref="phoneExploreEl" class="split-slider__phone-explore" aria-label="Explore">
        <p class="split-slider__phone-explore-label">Explore</p>
        <div class="split-slider__phone-explore-list">
          <NuxtLink
            v-for="item in phoneExploreLinks"
            :key="item.path"
            :to="item.path"
            class="split-slider__phone-explore-btn"
          >
            {{ item.label }}
          </NuxtLink>
          <button
            type="button"
            class="split-slider__phone-explore-btn"
            @click="openEnquire()"
          >
            Contact
          </button>
        </div>
      </nav>
    </div>

    <div
      class="split-slider__type"
      :style="{ color: activeSlide?.accent || '#e8e8e8' }"
      aria-live="polite"
    >
      <p
        v-if="activeSlide?.tags?.length"
        class="split-slider__tags"
        :style="{ opacity: typeEffect }"
      >
        <span v-for="(tag, i) in activeSlide.tags" :key="`${activeKey}-tag-${i}`">
          {{ tag }}<br v-if="i < activeSlide.tags.length - 1" />
        </span>
      </p>

      <h1
        ref="titleEl"
        class="split-slider__title serif"
        :class="{ 'split-slider__title--pending': !titleSplitReady }"
        :style="{ filter: titleFilter, WebkitFilter: titleFilter }"
      >
        {{ activeSlide?.title || '' }}
      </h1>

      <p
        v-if="activeSlide?.location"
        ref="locationEl"
        class="split-slider__location"
        :class="{ 'split-slider__location--pending': !locationSplitReady }"
        :style="{
          filter: titleFilter,
          WebkitFilter: titleFilter,
        }"
      >
        {{ activeSlide.location }}
      </p>

      <a
        v-if="activeSlide"
        ref="linkEl"
        class="split-slider__link"
        :class="{ 'split-slider__link--pending': !linkSplitReady }"
        :href="activeSlide.link"
        :style="{
          filter: titleFilter,
          WebkitFilter: titleFilter,
          pointerEvents: linkEffect > 0.55 ? 'auto' : 'none',
        }"
      >
        {{ activeSlide.linkLabel || 'View Full Project' }}
      </a>
    </div>

    <div v-if="activeSlide" class="split-slider__type split-slider__type--caption">
      <a
        class="split-slider__caption-side"
        :class="{ 'split-slider__caption-side--hot': hoverSide === 'left' }"
        :href="activeSlide.left.link"
        @click="onCaptionClick('left', $event)"
      >
        <p class="split-slider__caption-title">{{ activeSlide.left.title }}</p>
        <p v-if="activeSlide.left.subtitle" class="split-slider__caption-subtitle">
          {{ activeSlide.left.subtitle }}
        </p>
      </a>
      <a
        class="split-slider__caption-side"
        :class="{ 'split-slider__caption-side--hot': hoverSide === 'right' }"
        :href="activeSlide.right.link"
        @click="onCaptionClick('right', $event)"
      >
        <p class="split-slider__caption-title">{{ activeSlide.right.title }}</p>
        <p v-if="activeSlide.right.subtitle" class="split-slider__caption-subtitle">
          {{ activeSlide.right.subtitle }}
        </p>
      </a>
    </div>
  </section>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { lockPageScroll, unlockPageScroll } from '~/composables/usePageScrollLock'
import { isInstantProductOverlay } from '~/composables/useProductOverlay'

export type SplitSliderSide = {
  title: string
  subtitle: string
  link: string
  /** Materials & Forms slug — click completes the reveal and flips this frame. */
  productSlug?: string
  productId?: string
  /** Index of the chosen frame in the product gallery. */
  imageIndex?: number
}

export type SplitSliderSlide = {
  title: string
  tags: string[]
  location?: string
  accent: string
  link: string
  linkLabel?: string
  left: SplitSliderSide
  right: SplitSliderSide
  leftImage: string
  rightImage: string
}

const props = withDefaults(
  defineProps<{
    slides: SplitSliderSlide[]
    /** Keep the first-slide type hidden until the homepage intro finishes. */
    holdEntrance?: boolean
  }>(),
  { holdEntrance: false },
)

/** Alignment progress ≥ this → title effect is fully sharp / opaque. */
const TYPE_FULL_THRESHOLD = 0.9
const TITLE_BLUR_MAX = 75

/**
 * Link timing (slideProgress 0→1→2, peak / fully aligned at 1):
 * - IN_START → IN_FULL: fade-in window on the way in (raise IN_START to start later)
 * - OUT_START → OUT_END: fade-out window on the way out
 */
const LINK_IN_START = 0
const LINK_IN_FULL = .85
const LINK_OUT_START = 1.14
const LINK_OUT_END = 2
const LINK_INTRO_DELAY = 0
/** Arrival wipe — ease in and out so the open doesn’t lurch off the intro. */
const WIPE_IN_DURATION = 1.6
const WIPE_OUT_DURATION = 0.9
const TEXT_FADE_DURATION = 0.55
const CLIP_OPEN = 'inset(0% 0% 0% 0%)'
/** Left column closes upward; right column closes downward. */
const CLIP_LEFT_SHUT = 'inset(0% 0% 100% 0%)'
const CLIP_RIGHT_SHUT = 'inset(100% 0% 0% 0%)'

const settings = {
  scrollSensitivity: 1200,
  smoothness: 0.05,
  bufferSlides: 3,
  imageShift: 6,
  revealOverlap: 0.5,
}
/** Distance to an aligned frame, as a fraction of one slide, that eases shut. */
const SNAP_TOLERANCE = 0.2
/** Wait after the last scroll before the settle starts. */
const SNAP_IDLE_MS = 320
/** Touch settles sooner — less float after a finger lift. */
const SNAP_IDLE_MS_TOUCH = 90
/** How quickly the target drifts onto the frame. The picture follows via smoothness. */
const SNAP_EASE = 0.06
/** Touch ease onto the frame — snappier than wheel. */
const SNAP_EASE_TOUCH = 0.16
/** Follow the snap target a bit harder while a wheel settle is running. */
const SNAP_SMOOTHNESS = 0.09
/** Follow the snap target a bit harder while a touch settle is running. */
const SNAP_SMOOTHNESS_TOUCH = 0.14

const blurFilterId = 'split-slider-blur-matrix'
const titleFilter = `url(#${blurFilterId}) blur(0.25px)`

const PHONE_INTRO_LINES = [
  'Everything starts from somewhere.',
  'Explore what it can become.',
]

const PHONE_EXPLORE_LINKS = [
  { path: '/typology', label: 'Spaces' },
  { path: '/materials-and-forms', label: 'Materials and forms' },
  { path: '/pre-crafted', label: 'Precrafted' },
  { path: '/about', label: 'About' },
] as const

type PhoneThumb = {
  key: string
  src: string
  title: string
  productSlug?: string
  productId?: string
  imageIndex: number
  link: string
  slideIndex: number
  side: 'left' | 'right'
}

const rootEl = ref<HTMLElement | null>(null)
const leftEl = ref<HTMLElement | null>(null)
const rightEl = ref<HTMLElement | null>(null)
const phoneGridEl = ref<HTMLElement | null>(null)
const phoneCopyEl = ref<HTMLElement | null>(null)
const phoneExploreEl = ref<HTMLElement | null>(null)
const titleEl = ref<HTMLElement | null>(null)
const locationEl = ref<HTMLElement | null>(null)
const linkEl = ref<HTMLElement | null>(null)

const activeKey = ref('')
const activeSlide = ref<SplitSliderSlide | null>(null)
const typeEffect = ref(0)
const linkEffect = ref(0)
const titleSplitReady = ref(false)
const locationSplitReady = ref(false)
const linkSplitReady = ref(false)
/** Columns fade in once active images + clip paths are ready. */
const surfaceReady = ref(false)
/** Type layer revealed after a short delay following the surface fade. */
const typeLayerVisible = ref(false)

let scrollPosition = 1
let scrollTarget = 1
let lastScrollInputAt = 0
let compact = false
let compactLaidOut = false
const COMPACT_QUERY = '(max-width: 1100px)'
const PHONE_QUERY = '(max-width: 767px)'
let compactMedia: MediaQueryList | null = null
let phoneMedia: MediaQueryList | null = null
let phone = false
const phoneLayout = ref(false)
const phoneIntroLines = PHONE_INTRO_LINES
const phoneExploreLinks = PHONE_EXPLORE_LINKS
const { open: openEnquire } = useEnquireSheet()
const phoneThumbs = computed<PhoneThumb[]>(() => {
  const thumbs: PhoneThumb[] = []
  props.slides.forEach((slide, slideIndex) => {
    for (const side of ['left', 'right'] as const) {
      const src = side === 'left' ? slide.leftImage : slide.rightImage
      const meta = slide[side]
      if (!src) continue
      thumbs.push({
        key: `${slideIndex}-${side}`,
        src,
        title: meta.title || slide.title,
        productSlug: meta.productSlug,
        productId: meta.productId,
        imageIndex: meta.imageIndex ?? 0,
        link: meta.link,
        slideIndex,
        side,
      })
    }
  })
  return thumbs
})
const onCompactChange = (event: MediaQueryListEvent) => {
  compact = event.matches
  compactLaidOut = false
  rootEl.value?.classList.toggle('split-slider--compact', compact)
  if (!phone) updateSlider()
}
const applyPhoneLayout = (matches: boolean) => {
  phone = matches
  phoneLayout.value = matches
  rootEl.value?.classList.toggle('split-slider--phone', matches)
}
const onPhoneChange = (event: MediaQueryListEvent) => {
  const wasPhone = phone
  applyPhoneLayout(event.matches)
  if (phone && !wasPhone) unlockPageScroll()
  else if (!phone && wasPhone) lockPageScroll()
  if (!phone) updateSlider()
}
let lastTouchY = 0
/** Last scroll input was a finger — use the snappier settle. */
let lastInputWasTouch = false
let touchSettling = false
let snapSettling = false
let rafId = 0
let running = false
let titleSplitInstance: InstanceType<typeof SplitText> | null = null
let locationSplitInstance: InstanceType<typeof SplitText> | null = null
let linkSplitInstance: InstanceType<typeof SplitText> | null = null
let lastDataIndex = -1
/** One-shot Showcase-style entrance on first paint. */
let needsIntro = true
let introPlaying = false
let leaving = false
let leavePromise: Promise<void> | null = null
let entranceStarted = false
const userScrolled = ref(false)
const statementOn = ref(false)
const statementRef = ref<{ wash: (x: number, y: number) => void; lift: () => void } | null>(
  null,
)
let pointerOverSlider = false
let hoverX = 0
let hoverY = 0
const hoverSide = ref<'left' | 'right' | null>(null)
let lastCursorScroll = -1
let scrollHintReady = false
let scrollHintTimer = 0
let captionSwapGen = 0
const homeScrollHint = useHomeScrollHint()
const { resolveFromPoint } = useCursor()
const SCROLL_HINT_DELAY_MS = 400

const clearScrollHintTimer = () => {
  window.clearTimeout(scrollHintTimer)
  scrollHintTimer = 0
}

const syncScrollHint = () => {
  const show =
    !statementOn.value &&
    scrollHintReady &&
    pointerOverSlider &&
    !userScrolled.value &&
    !leaving &&
    running
  if (homeScrollHint.value !== show) homeScrollHint.value = show
}

const sideFromPoint = (clientX: number, clientY: number): 'left' | 'right' | null => {
  const left = leftEl.value?.getBoundingClientRect()
  const right = rightEl.value?.getBoundingClientRect()
  if (
    left &&
    clientX >= left.left &&
    clientX <= left.right &&
    clientY >= left.top &&
    clientY <= left.bottom
  ) {
    return 'left'
  }
  if (
    right &&
    clientX >= right.left &&
    clientX <= right.right &&
    clientY >= right.top &&
    clientY <= right.bottom
  ) {
    return 'right'
  }
  const root = rootEl.value
  if (!root) return null
  const rect = root.getBoundingClientRect()
  if (clientX < rect.left || clientX > rect.right) return null
  const mid = left && right ? (left.right + right.left) / 2 : rect.left + rect.width / 2
  return clientX < mid ? 'left' : 'right'
}

const syncHoverSide = (clientX = hoverX, clientY = hoverY) => {
  hoverSide.value = pointerOverSlider ? sideFromPoint(clientX, clientY) : null
}

const dismissScrollHint = () => {
  clearScrollHintTimer()
  if (userScrolled.value) return
  userScrolled.value = true
  homeScrollHint.value = false
  if (pointerOverSlider && !statementOn.value) nextTick(() => resolveFromPoint(hoverX, hoverY))
}

const showScrollHint = () => {
  if (scrollHintReady || scrollHintTimer || userScrolled.value || leaving) return
  scrollHintTimer = window.setTimeout(() => {
    scrollHintTimer = 0
    if (!running || leaving || userScrolled.value) return
    scrollHintReady = true
    pointerOverSlider = rootEl.value?.matches(':hover') ?? false
    syncScrollHint()
  }, SCROLL_HINT_DELAY_MS)
}

const onSliderPointerEnter = (event: PointerEvent) => {
  pointerOverSlider = true
  hoverX = event.clientX
  hoverY = event.clientY
  syncHoverSide(event.clientX, event.clientY)
  syncScrollHint()
}

const onSliderPointerMove = (event: PointerEvent) => {
  pointerOverSlider = true
  hoverX = event.clientX
  hoverY = event.clientY
  syncHoverSide(event.clientX, event.clientY)
  if (statementOn.value) statementRef.value?.wash(event.clientX, event.clientY)
  syncScrollHint()
}

const onSliderPointerLeave = () => {
  pointerOverSlider = false
  hoverSide.value = null
  statementRef.value?.lift()
  syncScrollHint()
}
let columnWipe: gsap.core.Timeline | null = null
/** Product open in progress — wheel stays locked until the overlay closes. */
const openingProduct = ref(false)
let introTween: gsap.core.Timeline | null = null

type Side = 'left' | 'right'

const columns: Record<
  Side,
  { el: HTMLElement | null; visibleSlides: Map<number, HTMLElement> }
> = {
  left: { el: null, visibleSlides: new Map() },
  right: { el: null, visibleSlides: new Map() },
}

const { returnImage } = useProductOverlay()

/** Which half of which slide opened the overlay — same product can sit on both sides. */
let openedHome: { side: Side; dataIndex: number } | null = null
let pinnedFlipImg: HTMLImageElement | null = null

const dataIndexFor = (slideIndex: number) => {
  const len = props.slides.length
  if (!len) return 0
  return ((slideIndex % len) + len) % len
}

/** Match Flip to the visible crop, not the 112% bitmap that pokes out of the column. */
const pinSplitFlipImage = (img: HTMLImageElement) => {
  img.style.transform = 'translateY(0%)'
  img.style.top = '0'
  img.style.height = '100%'
  pinnedFlipImg = img
}

const unpinSplitFlipImage = () => {
  const img = pinnedFlipImg
  pinnedFlipImg = null
  if (!img) return
  img.style.removeProperty('transform')
  img.style.removeProperty('top')
  img.style.removeProperty('height')
}

/** Keep the gallery frame that flew home. Flip lands on it; the slide must not snap back. */
watch(returnImage, (value) => {
  if (!value?.productId || !value.src) return
  const home = openedHome
  if (!home) return
  const slide = props.slides[home.dataIndex]
  if (!slide || slide[home.side].productId !== value.productId) return
  if (home.side === 'left') {
    slide.leftImage = value.src
    slide.left.imageIndex = value.index
  } else {
    slide.rightImage = value.src
    slide.right.imageIndex = value.index
  }
  for (const [index, el] of columns[home.side].visibleSlides) {
    if (dataIndexFor(index) !== home.dataIndex) continue
    const img = el.querySelector('img')
    if (img) img.src = value.src
  }
})

const ensurePlugins = () => {
  if (!import.meta.client) return
  gsap.registerPlugin(SplitText)
}

const createSlide = (side: Side, index: number) => {
  const list = props.slides
  if (!list.length) return
  const slideIndex = ((index % list.length) + list.length) % list.length
  const data = list[slideIndex]!
  const host = columns[side].el
  if (!host) return

  const el = document.createElement('div')
  el.className = 'split-slider__slide'
  el.style.zIndex = String(index)
  // Clip immediately so buffer slides never flash full-bleed before updateSlider
  el.style.clipPath = getRevealShape(side, scrollPosition - index)
  const projectName = (data[side].title || data.title || '').trim()
  if (projectName) el.dataset.projectName = projectName

  const img = document.createElement('img')
  img.src = side === 'left' ? data.leftImage : data.rightImage
  img.alt = ''
  img.draggable = false
  if (data[side].productId) el.dataset.productId = data[side].productId

  const overlay = document.createElement('div')
  overlay.className = 'split-slider__overlay'

  el.append(img, overlay)
  host.appendChild(el)
  columns[side].visibleSlides.set(index, el)
}

/** Tablet and mobile: one finite row of slides per column, no clip reveal. */
const layoutCompactSlides = () => {
  const count = props.slides.length
  for (const side of ['left', 'right'] as const) {
    const host = columns[side].el
    if (!host) continue
    for (const [index, el] of [...columns[side].visibleSlides]) {
      if (index < 0 || index >= count) {
        el.remove()
        columns[side].visibleSlides.delete(index)
      }
    }
    for (let i = 0; i < count; i += 1) {
      if (!columns[side].visibleSlides.has(i)) createSlide(side, i)
      const el = columns[side].visibleSlides.get(i)
      if (!el) continue
      el.style.clipPath = 'none'
      const image = el.querySelector('img')
      if (image) image.style.transform = ''
      host.appendChild(el)
    }
  }
  compactLaidOut = true
  const index = Math.max(0, Math.round(scrollPosition - 1))
  requestAnimationFrame(() => {
    const left = leftEl.value
    const width = left?.clientWidth ?? 0
    if (!left || !width) return
    const next = index * width
    left.scrollLeft = next
    if (rightEl.value) rightEl.value.scrollLeft = next
  })
}

let syncingCompactScroll = false
const onCompactColumnScroll = (event: Event) => {
  if (!compact || syncingCompactScroll) return
  const source = event.currentTarget as HTMLElement
  const other = source === leftEl.value ? rightEl.value : leftEl.value
  syncingCompactScroll = true
  if (other && Math.abs(other.scrollLeft - source.scrollLeft) > 1) {
    other.scrollLeft = source.scrollLeft
  }
  syncingCompactScroll = false
  dismissScrollHint()
  const width = source.clientWidth || 1
  const index = Math.max(0, Math.round(source.scrollLeft / width))
  scrollTarget = index + 1
  scrollPosition = scrollTarget
  syncTypeLayer()
}

const getRevealShape = (side: Side, revealAmount: number) => {
  const d =
    Math.max(0, Math.min(1, revealAmount)) * (100 + settings.revealOverlap)
  return side === 'left'
    ? `polygon(0% ${100 - d}%, 100% ${100 - d}%, 100% 100%, 0% 100%)`
    : `polygon(0% 0%, 100% 0%, 100% ${d}%, 0% ${d}%)`
}

/** 0 at slide edges, 1 when both halves are fully revealed / aligned. */
const alignmentProgress = (revealAmount: number) => {
  const slideProgress = Math.max(0, Math.min(2, revealAmount))
  return 1 - Math.abs(slideProgress - 1)
}

/** Map alignment → type effect; full by TYPE_FULL_THRESHOLD (e.g. 90%). */
const typeEffectFromAlignment = (alignment: number) =>
  Math.min(1, Math.max(0, alignment / TYPE_FULL_THRESHOLD))

/** Link: late fade-in, delayed fade-out (raw slide progress, not symmetric alignment). */
const linkEffectFromProgress = (slideProgress: number) => {
  const p = Math.max(0, Math.min(2, slideProgress))
  if (p <= LINK_IN_START) return 0
  if (p <= LINK_IN_FULL) {
    const span = Math.max(0.0001, LINK_IN_FULL - LINK_IN_START)
    return Math.min(1, (p - LINK_IN_START) / span)
  }
  if (p <= LINK_OUT_START) return 1
  return Math.max(0, 1 - (p - LINK_OUT_START) / (LINK_OUT_END - LINK_OUT_START))
}

const titleWords = () =>
  titleEl.value?.querySelectorAll('.split-slider__word') ?? []

const locationWords = () =>
  locationEl.value?.querySelectorAll('.split-slider__location-word') ?? []

const linkWords = () =>
  linkEl.value?.querySelectorAll('.split-slider__link-word') ?? []

const revertSplits = () => {
  for (const instance of [
    titleSplitInstance,
    locationSplitInstance,
    linkSplitInstance,
  ]) {
    if (!instance) continue
    try {
      instance.revert()
    } catch {
      /* ignore */
    }
  }
  titleSplitInstance = null
  locationSplitInstance = null
  linkSplitInstance = null
  titleSplitReady.value = false
  locationSplitReady.value = false
  linkSplitReady.value = false
}

const splitActiveType = async () => {
  revertSplits()
  await nextTick()

  const title = titleEl.value
  if (title && activeSlide.value?.title) {
    titleSplitInstance = new SplitText(title, {
      type: 'words',
      wordsClass: 'split-slider__word',
    })
    titleSplitReady.value = true
  }

  const location = locationEl.value
  if (location && activeSlide.value?.location) {
    locationSplitInstance = new SplitText(location, {
      type: 'words',
      wordsClass: 'split-slider__location-word',
    })
    locationSplitReady.value = true
  }

  const link = linkEl.value
  if (link && activeSlide.value) {
    linkSplitInstance = new SplitText(link, {
      type: 'words',
      wordsClass: 'split-slider__link-word',
    })
    linkSplitReady.value = true
  }

  if (needsIntro) {
    // First paint entrance is owned by runEntranceSequence (surface fade → type).
    applyTypeEffect(0, 0)
    return
  }

  applyTypeEffect(typeEffect.value, linkEffect.value)
}

const applyWordEffect = (words: NodeListOf<Element> | never[], effect: number) => {
  if (!words.length) return
  const blur = TITLE_BLUR_MAX * (1 - effect)
  gsap.set(words, {
    filter: `blur(${blur}px)`,
    opacity: effect,
  })
}

const applyTypeEffect = (titleFx: number, linkFx: number) => {
  applyWordEffect(titleWords(), titleFx)
  applyWordEffect(locationWords(), linkFx)
  applyWordEffect(linkWords(), linkFx)
}

/** Same entrance as the former Showcase carousel title. */
const playIntroType = () => {
  const title = titleWords()
  const location = locationWords()
  const link = linkWords()
  if (!title.length && !location.length && !link.length) {
    introPlaying = false
    return
  }

  introPlaying = true
  introTween?.kill()

  gsap.set(title, { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 })
  if (location.length) {
    gsap.set(location, { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 })
  }
  if (link.length) {
    gsap.set(link, { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 })
  }

  const tl = gsap.timeline({
    onComplete: () => {
      introPlaying = false
      introTween = null
      applyTypeEffect(typeEffect.value, linkEffect.value)
    },
  })

  if (title.length) {
    tl.fromTo(
      title,
      { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 },
      {
        filter: 'blur(0px)',
        opacity: 1,
        duration: 2,
        ease: 'power3.out',
      },
      0,
    )
  }

  if (location.length) {
    tl.fromTo(
      location,
      { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 },
      {
        filter: 'blur(0px)',
        opacity: 1,
        duration: 2,
        ease: 'power3.out',
      },
      LINK_INTRO_DELAY,
    )
  }

  if (link.length) {
    tl.fromTo(
      link,
      { filter: `blur(${TITLE_BLUR_MAX}px)`, opacity: 0 },
      {
        filter: 'blur(0px)',
        opacity: 1,
        duration: 2,
        ease: 'power3.out',
      },
      LINK_INTRO_DELAY,
    )
  }

  introTween = tl
}

const cancelIntro = () => {
  if (!introPlaying && !needsIntro) return
  needsIntro = false
  introPlaying = false
  if (introTween) {
    introTween.kill()
    introTween = null
  }
  const title = titleWords()
  const location = locationWords()
  const link = linkWords()
  if (title.length) gsap.killTweensOf(title)
  if (location.length) gsap.killTweensOf(location)
  if (link.length) gsap.killTweensOf(link)
  if (typeLayerVisible.value) {
    applyTypeEffect(typeEffect.value, linkEffect.value)
  } else {
    applyTypeEffect(0, 0)
  }
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const preloadImage = (src: string) =>
  new Promise<void>((resolve) => {
    if (!src) {
      resolve()
      return
    }
    const img = new Image()
    img.onload = () => resolve()
    img.onerror = () => resolve()
    img.src = src
    if (img.complete) resolve()
  })

const activeSlideData = () => {
  const list = props.slides
  if (!list.length) return null
  const activeIndex = Math.round(scrollPosition - 1)
  const dataIndex = ((activeIndex % list.length) + list.length) % list.length
  return list[dataIndex] || null
}

/** Wait until the aligned slide’s left/right frames are decoded. */
const preloadActiveSlideImages = async () => {
  const slide = activeSlideData()
  if (!slide) return
  await Promise.all([
    preloadImage(slide.leftImage),
    preloadImage(slide.rightImage),
  ])
}

let surfacePromise: Promise<void> | null = null

/** Decode the opening pair once, while the intro is still covering the slider. */
const prepareSurface = () => {
  if (!props.slides.length) {
    return (async () => {
      await preloadActiveSlideImages()
      updateSlider()
      await nextTick()
    })()
  }
  if (!surfacePromise) {
    surfacePromise = (async () => {
      await preloadActiveSlideImages()
      updateSlider()
      await nextTick()
    })()
  }
  return surfacePromise
}

const motionDuration = (seconds: number) =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : seconds

const captionNodes = () =>
  [
    ...(rootEl.value?.querySelectorAll<HTMLElement>('.split-slider__caption-side') ??
      []),
  ]

const clipFrom = (el: HTMLElement | null, fallback: string) => {
  const inline = el?.style.clipPath
  if (inline && inline !== 'none') return inline
  return fallback
}

/** Vertical wipe open on entrance; matching wipe shut on leave. */
const wipeColumns = (direction: 'in' | 'out') =>
  new Promise<void>((resolve) => {
    const left = leftEl.value
    const right = rightEl.value
    const opening = direction === 'in'
    const duration = motionDuration(opening ? WIPE_IN_DURATION : WIPE_OUT_DURATION)
    const ease = opening ? 'power2.inOut' : 'power3.inOut'
    const previous = columnWipe
    columnWipe = null
    previous?.kill()

    let settled = false
    let tl!: gsap.core.Timeline
    const finish = (interrupted: boolean) => {
      if (settled) return
      settled = true
      if (columnWipe === tl) columnWipe = null
      if (opening && !interrupted) {
        for (const el of [left, right]) {
          if (!el) continue
          el.style.transition = 'none'
          el.style.clipPath = 'none'
          el.style.removeProperty('will-change')
          gsap.set(el, { clearProps: 'opacity' })
          el.style.removeProperty('transition')
        }
      }
      resolve()
    }

    for (const el of [left, right]) {
      if (!el) continue
      el.style.transition = 'none'
      el.style.willChange = 'clip-path'
    }
    if (opening) {
      if (left) gsap.set(left, { opacity: 1, clipPath: CLIP_LEFT_SHUT })
      if (right) gsap.set(right, { opacity: 1, clipPath: CLIP_RIGHT_SHUT })
      surfaceReady.value = true
      document.dispatchEvent(new CustomEvent('homepage-columns-opening'))
    }

    tl = gsap.timeline({
      onComplete: () => finish(false),
      onInterrupt: () => finish(true),
    })
    columnWipe = tl
    if (left) {
      tl.fromTo(
        left,
        { clipPath: opening ? CLIP_LEFT_SHUT : clipFrom(left, CLIP_OPEN) },
        {
          clipPath: opening ? CLIP_OPEN : CLIP_LEFT_SHUT,
          duration,
          ease,
        },
        0,
      )
    }
    if (right) {
      tl.fromTo(
        right,
        { clipPath: opening ? CLIP_RIGHT_SHUT : clipFrom(right, CLIP_OPEN) },
        {
          clipPath: opening ? CLIP_OPEN : CLIP_RIGHT_SHUT,
          duration,
          ease,
        },
        0,
      )
    }
    if (!left && !right) finish(false)
  })

const fadeCaptions = (opacity: number, seconds = TEXT_FADE_DURATION) =>
  new Promise<void>((resolve) => {
    const nodes = captionNodes()
    if (!nodes.length) {
      resolve()
      return
    }
    gsap.to(nodes, {
      opacity,
      duration: motionDuration(seconds),
      ease: opacity > 0 ? 'power2.out' : 'power2.inOut',
      overwrite: 'auto',
      onComplete: resolve,
    })
  })

/** Nav and stack stay parked until the column wipe has finished. */
const revealIntroChrome = () => {
  const root = document.documentElement
  if (!root.classList.contains('homepage-intro')) return
  root.classList.add('homepage-intro-reveal')
  window.setTimeout(() => {
    clearHomepageIntroLock()
  }, 1800)
}

const phoneSurfaceNodes = () =>
  [phoneCopyEl.value, phoneGridEl.value, phoneExploreEl.value].filter(
    (el): el is HTMLElement => !!el,
  )

/** Phone: copy, 1-up carousel, then Explore rise in after the intro leaves. */
const playPhoneThumbs = () => {
  const nodes = phoneSurfaceNodes()
  if (!nodes.length) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) {
    gsap.set(nodes, { opacity: 1, y: 0 })
    return
  }
  gsap.fromTo(
    nodes,
    { opacity: 0, y: 28 },
    {
      opacity: 1,
      y: 0,
      duration: 0.85,
      stagger: 0.12,
      ease: 'power3.out',
      overwrite: 'auto',
    },
  )
}

/** Wipe the columns open, then bring the slide captions in. */
const playEntrance = async () => {
  if (entranceStarted || leaving) return
  entranceStarted = true
  await prepareSurface()
  if (!running || leaving) return
  if (phone) {
    surfaceReady.value = true
    revealIntroChrome()
    await nextTick()
    if (!running || leaving) return
    playPhoneThumbs()
    needsIntro = false
    return
  }
  if (compact) {
    surfaceReady.value = true
    for (const el of [leftEl.value, rightEl.value]) {
      if (!el) continue
      el.style.opacity = '1'
      el.style.clipPath = 'none'
    }
    layoutCompactSlides()
  } else {
    await wipeColumns('in')
  }
  if (!running || leaving) return
  revealIntroChrome()

  const captions = captionNodes()
  if (captions.length) gsap.set(captions, { opacity: 0 })
  typeLayerVisible.value = true
  await nextTick()
  if (!running || leaving) return
  await fadeCaptions(1)

  if (!running || leaving) return
  showScrollHint()
  if (!needsIntro) {
    applyTypeEffect(typeEffect.value, linkEffect.value)
    return
  }

  for (let i = 0; i < 24; i += 1) {
    if (titleWords().length || !activeSlide.value?.title) break
    await delay(50)
  }
  if (!running || leaving || !needsIntro) return
  needsIntro = false
  playIntroType()
}

/** Fade the captions out, swap the slide, then fade the next titles in. */
const crossfadeCaptions = async (slide: SplitSliderSlide) => {
  const gen = ++captionSwapGen
  const nodes = captionNodes()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!nodes.length || reduce) {
    activeSlide.value = slide
    void splitActiveType()
    return
  }
  await new Promise<void>((resolve) => {
    gsap.to(nodes, {
      opacity: 0,
      duration: 0.15,
      ease: 'power2.in',
      overwrite: 'auto',
      onComplete: resolve,
    })
  })
  if (gen !== captionSwapGen || !running || leaving) return
  activeSlide.value = slide
  await nextTick()
  if (gen !== captionSwapGen || !running || leaving) return
  void splitActiveType()
  const next = captionNodes()
  if (!next.length) return
  gsap.fromTo(
    next,
    { opacity: 0 },
    {
      opacity: 1,
      duration: 0.2,
      ease: 'power2.out',
      overwrite: 'auto',
    },
  )
}

const syncTypeLayer = () => {
  if (leaving) return
  const list = props.slides
  if (!list.length) {
    activeSlide.value = null
    activeKey.value = ''
    typeEffect.value = 0
    linkEffect.value = 0
    applyTypeEffect(0, 0)
    return
  }

  // Fully revealed when scrollPosition ≈ index + 1
  const activeIndex = Math.round(scrollPosition - 1)
  const revealAmount = scrollPosition - activeIndex
  const slideProgress = Math.max(0, Math.min(2, revealAmount))
  const alignment = alignmentProgress(revealAmount)
  const titleFx = typeEffectFromAlignment(alignment)
  const linkFx = linkEffectFromProgress(slideProgress)

  const dataIndex = ((activeIndex % list.length) + list.length) % list.length
  const slide = list[dataIndex]!
  const key = `${dataIndex}:${slide.title}:${slide.location || ''}:${slide.linkLabel || ''}`

  typeEffect.value = titleFx
  linkEffect.value = linkFx

  if (dataIndex !== lastDataIndex || key !== activeKey.value) {
    const slideChanged = dataIndex !== lastDataIndex && lastDataIndex !== -1
    lastDataIndex = dataIndex
    activeKey.value = key
    if (slideChanged && typeLayerVisible.value) {
      void crossfadeCaptions(slide)
    } else {
      activeSlide.value = slide
      void splitActiveType()
    }
  } else if (!introPlaying) {
    if (needsIntro || !typeLayerVisible.value) {
      applyTypeEffect(0, 0)
    } else {
      applyTypeEffect(titleFx, linkFx)
    }
  }
}

const updateSlider = () => {
  if (phone) return
  if (compact) {
    if (!compactLaidOut) layoutCompactSlides()
    syncTypeLayer()
    return
  }
  compactLaidOut = false
  const first = Math.floor(scrollPosition) - settings.bufferSlides
  const last = Math.floor(scrollPosition) + settings.bufferSlides + 1

  for (const side of ['left', 'right'] as const) {
    const visibleSlides = columns[side].visibleSlides
    const driftDirection = side === 'left' ? 1 : -1

    for (let i = first; i <= last; i += 1) {
      if (!visibleSlides.has(i)) createSlide(side, i)
    }

    for (const [index, el] of visibleSlides) {
      if (index < first || index > last) {
        el.remove()
        visibleSlides.delete(index)
        continue
      }

      const revealAmount = scrollPosition - index
      const slideProgress = Math.max(0, Math.min(2, revealAmount))

      el.style.clipPath = getRevealShape(side, revealAmount)

      const image = el.querySelector('img')
      if (image) {
        const imageDrift =
          (1 - slideProgress) * settings.imageShift * driftDirection
        image.style.transform = `translateY(${imageDrift}%)`
      }
    }
  }

  if (pointerOverSlider && scrollPosition !== lastCursorScroll) {
    lastCursorScroll = scrollPosition
    resolveFromPoint(hoverX, hoverY)
  }

  syncTypeLayer()
}

/** Overlays keep their own scroll. Everywhere else drives the slides. */
const wheelOwnsItself = (event: WheelEvent) => {
  const target = event.target
  if (!(target instanceof Element)) return false
  return !!target.closest('.product-overlay, .enquire, [data-lenis-prevent]')
}

const onWheel = (event: WheelEvent) => {
  if (phone) return
  if (event.ctrlKey || wheelOwnsItself(event)) return
  event.preventDefault()
  if (event.deltaX || event.deltaY) dismissScrollHint()
  if (leaving || openingProduct.value) return
  cancelIntro()
  if (compact) {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
    if (leftEl.value) leftEl.value.scrollLeft += delta
    return
  }
  lastInputWasTouch = false
  touchSettling = false
  snapSettling = false
  lastScrollInputAt = performance.now()
  scrollTarget += event.deltaY / settings.scrollSensitivity
}

const onTouchStart = (event: TouchEvent) => {
  lastTouchY = event.touches[0]?.clientY ?? 0
  lastInputWasTouch = true
  touchSettling = false
  snapSettling = false
}

const onTouchMove = (event: TouchEvent) => {
  if (phone || compact || leaving || openingProduct.value) return
  cancelIntro()
  const y = event.touches[0]?.clientY ?? lastTouchY
  if (y !== lastTouchY) dismissScrollHint()
  lastInputWasTouch = true
  touchSettling = false
  snapSettling = false
  lastScrollInputAt = performance.now()
  scrollTarget += ((lastTouchY - y) * 8) / settings.scrollSensitivity
  lastTouchY = y
}

/** Finger up — start settling onto the nearest frame immediately. */
const onTouchEnd = () => {
  if (phone || compact || leaving || openingProduct.value) return
  lastInputWasTouch = true
  touchSettling = true
  // Don't wait out the idle window; snap on the next ticks.
  lastScrollInputAt = performance.now() - SNAP_IDLE_MS_TOUCH
  const nearest = Math.round(scrollTarget)
  if (Math.abs(scrollTarget - nearest) <= SNAP_TOLERANCE * 1.35) {
    scrollTarget = nearest
  }
}

/** Ease onto a frame after the scroll has rested inside the tolerance. */
const snapIfClose = () => {
  const idle = lastInputWasTouch ? SNAP_IDLE_MS_TOUCH : SNAP_IDLE_MS
  if (compact || performance.now() - lastScrollInputAt < idle) return
  const nearest = Math.round(scrollPosition)
  const tol = lastInputWasTouch ? SNAP_TOLERANCE * 1.25 : SNAP_TOLERANCE
  if (Math.abs(scrollPosition - nearest) > tol) return
  if (Math.abs(scrollTarget - nearest) > tol) return
  const gap = nearest - scrollTarget
  if (Math.abs(gap) < 0.0006) {
    scrollTarget = nearest
    touchSettling = false
    snapSettling = false
    return
  }
  scrollTarget += gap * (lastInputWasTouch ? SNAP_EASE_TOUCH : SNAP_EASE)
  snapSettling = true
  if (lastInputWasTouch) touchSettling = true
}

const tick = () => {
  if (!running || leaving || phone) return
  snapIfClose()
  const follow =
    touchSettling && lastInputWasTouch
      ? SNAP_SMOOTHNESS_TOUCH
      : snapSettling
        ? SNAP_SMOOTHNESS
        : settings.smoothness
  scrollPosition += (scrollTarget - scrollPosition) * follow
  if (
    (touchSettling || snapSettling) &&
    Math.abs(scrollPosition - scrollTarget) < 0.002
  ) {
    scrollPosition = scrollTarget
    touchSettling = false
    snapSettling = false
  }
  updateSlider()
  rafId = requestAnimationFrame(tick)
}

const { open: openProduct, isOpen: productOpen } = useProductOverlay()
const skipProductFlip = () => isInstantProductOverlay()

const slideIndexFor = (side: Side, el: HTMLElement) => {
  for (const [index, slide] of columns[side].visibleSlides) {
    if (slide === el) return index
  }
  return null
}

const sideDataFor = (side: Side, slideIndex: number) => {
  const list = props.slides
  if (!list.length) return null
  const dataIndex = ((slideIndex % list.length) + list.length) % list.length
  const slide = list[dataIndex]
  if (!slide) return null
  return { slide, side: slide[side], slideIndex }
}

/** Ease the clicked frame to a full reveal using the slider’s own motion. */
const completeReveal = (slideIndex: number) =>
  new Promise<void>((resolve) => {
    const aligned = slideIndex + 1
    if (Math.abs(scrollPosition - aligned) < 0.012) {
      scrollPosition = aligned
      scrollTarget = aligned
      updateSlider()
      resolve()
      return
    }
    const previous = settings.smoothness
    settings.smoothness = 0.14
    scrollTarget = aligned
    const started = performance.now()
    const step = () => {
      const done =
        Math.abs(scrollPosition - aligned) < 0.012 ||
        performance.now() - started > 2200
      if (done) {
        scrollPosition = aligned
        scrollTarget = aligned
        settings.smoothness = previous
        updateSlider()
        resolve()
        return
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })

const restoreAfterProduct = () => {
  openingProduct.value = false
  unpinSplitFlipImage()
  if (phone) {
    const nodes = phoneSurfaceNodes()
    if (nodes.length) gsap.to(nodes, { opacity: 1, y: 0, duration: 0.35, overwrite: 'auto' })
    return
  }
  for (const el of [leftEl.value, rightEl.value]) {
    if (!el) continue
    gsap.killTweensOf(el)
    el.style.transition = 'none'
    gsap.to(el, {
      opacity: 1,
      duration: 0.35,
      ease: 'power2.out',
      onComplete: () => {
        el.style.removeProperty('transition')
      },
    })
  }
  rootEl.value
    ?.querySelectorAll<HTMLElement>('.split-slider__caption-side')
    .forEach((el) => {
      gsap.killTweensOf(el)
      gsap.to(el, { opacity: 1, duration: 0.35, ease: 'power2.out' })
    })
}

/**
 * Finish the reveal so the chosen half is fully open, fade the other half,
 * and Flip that gallery frame up into the product page.
 */
const openSide = async (side: Side, slideIndex: number) => {
  if (openingProduct.value || leaving) return
  const picked = sideDataFor(side, slideIndex)
  if (!picked) return

  if (!picked.side.productSlug) {
    const href = picked.side.link
    if (!href) return
    if (href.startsWith('/')) await navigateTo(href)
    else window.location.assign(href)
    return
  }

  openingProduct.value = true
  cancelIntro()
  await completeReveal(picked.slideIndex)

  const otherEl = side === 'left' ? rightEl.value : leftEl.value
  if (otherEl) {
    otherEl.style.transition = 'none'
    gsap.to(otherEl, { opacity: 0, duration: 0.5, ease: 'power2.inOut' })
  }
  const captions = rootEl.value?.querySelectorAll<HTMLElement>(
    '.split-slider__caption-side',
  )
  const otherCaption = captions?.[side === 'left' ? 1 : 0]
  if (otherCaption) {
    gsap.to(otherCaption, { opacity: 0, duration: 0.35, ease: 'power2.inOut' })
  }

  const clicked = columns[side].visibleSlides.get(picked.slideIndex) || null
  // Flip the img, not the slide shell — the bitmap is 112% tall (−6% top),
  // so landing on the slide box then revealing the img causes a scale jump.
  const flipTarget =
    (clicked?.querySelector('img') as HTMLElement | null) || clicked
  const instant = skipProductFlip()
  if (!instant && flipTarget instanceof HTMLImageElement) pinSplitFlipImage(flipTarget)
  openedHome = { side, dataIndex: dataIndexFor(picked.slideIndex) }
  const flipSrc = side === 'left' ? picked.slide.leftImage : picked.slide.rightImage
  if (flipSrc) void prefetchImage(flipSrc)
  openProduct(picked.side.productSlug, {
    source: instant ? null : flipTarget,
    imageIndex: picked.side.imageIndex ?? 0,
    flipSrc: instant ? null : flipSrc || null,
    productId: picked.side.productId || null,
  })
}

const onLeftColumnClick = (event: MouseEvent) => onColumnClick('left', event)
const onRightColumnClick = (event: MouseEvent) => onColumnClick('right', event)

const onColumnClick = (side: Side, event: MouseEvent) => {
  if (openingProduct.value || leaving) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
  const slideEl = (event.target as HTMLElement | null)?.closest(
    '.split-slider__slide',
  )
  if (!(slideEl instanceof HTMLElement)) return
  const slideIndex = slideIndexFor(side, slideEl)
  if (slideIndex == null) return
  void openSide(side, slideIndex)
}

let phonePointerX = 0
let phoneSwiped = false
const onPhoneCarouselPointerDown = (event: PointerEvent) => {
  phonePointerX = event.clientX
  phoneSwiped = false
}
const onPhoneCarouselPointerMove = (event: PointerEvent) => {
  if (Math.abs(event.clientX - phonePointerX) > 12) phoneSwiped = true
}

const onPhoneThumb = (thumb: PhoneThumb, event: MouseEvent) => {
  if (openingProduct.value || leaving || phoneSwiped) return
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return
  }
  event.preventDefault()
  const img = (event.currentTarget as HTMLElement | null)?.querySelector('img')
  if (!thumb.productSlug) {
    if (!thumb.link) return
    if (thumb.link.startsWith('/')) void navigateTo(thumb.link)
    else window.location.assign(thumb.link)
    return
  }
  openingProduct.value = true
  const instant = skipProductFlip()
  if (!instant && img instanceof HTMLImageElement) pinSplitFlipImage(img)
  openedHome = { side: thumb.side, dataIndex: thumb.slideIndex }
  void preloadImage(thumb.src)
  openProduct(thumb.productSlug, {
    source: instant ? null : img instanceof HTMLElement ? img : null,
    imageIndex: thumb.imageIndex,
    flipSrc: instant ? null : thumb.src,
    productId: thumb.productId || null,
  })
}

const onCaptionClick = (side: Side, event: MouseEvent) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return
  }
  const activeIndex = Math.round(scrollPosition - 1)
  const picked = sideDataFor(side, activeIndex)
  if (!picked?.side.productSlug) return
  event.preventDefault()
  void openSide(side, activeIndex)
}

watch(productOpen, (openNow, wasOpen) => {
  if (wasOpen && !openNow) restoreAfterProduct()
})

/** Clip the columns shut while the slide titles fade out from the first frame. */
const playLeave = () => {
  if (leavePromise) return leavePromise
  leavePromise = new Promise<void>((resolve) => {
    leaving = true
    clearScrollHintTimer()
    homeScrollHint.value = false
    introTween?.kill()
    introPlaying = false
    cancelAnimationFrame(rafId)
    columnWipe?.kill()

    void (async () => {
      if (phone) {
        const nodes = phoneSurfaceNodes()
        if (nodes.length) {
          await new Promise<void>((done) => {
            gsap.to(nodes, {
              opacity: 0,
              y: 24,
              duration: motionDuration(0.35),
              ease: 'power2.in',
              overwrite: 'auto',
              onComplete: () => done(),
            })
          })
        }
        resolve()
        return
      }
      const fade = typeLayerVisible.value
        ? fadeCaptions(0, WIPE_OUT_DURATION)
        : Promise.resolve()
      const wipe = surfaceReady.value ? wipeColumns('out') : Promise.resolve()
      await Promise.all([fade, wipe])
      resolve()
    })()
  })
  return leavePromise
}

defineExpose({ playLeave })

onMounted(() => {
  ensurePlugins()
  columns.left.el = leftEl.value
  columns.right.el = rightEl.value
  running = true

  const root = rootEl.value
  compactMedia = window.matchMedia(COMPACT_QUERY)
  compact = compactMedia.matches
  root?.classList.toggle('split-slider--compact', compact)
  compactMedia.addEventListener('change', onCompactChange)
  phoneMedia = window.matchMedia(PHONE_QUERY)
  applyPhoneLayout(phoneMedia.matches)
  phoneMedia.addEventListener('change', onPhoneChange)
  if (!phone) lockPageScroll()
  window.addEventListener('wheel', onWheel, { passive: false })
  root?.addEventListener('touchstart', onTouchStart, { passive: true })
  root?.addEventListener('touchmove', onTouchMove, { passive: true })
  root?.addEventListener('touchend', onTouchEnd, { passive: true })
  root?.addEventListener('touchcancel', onTouchEnd, { passive: true })
  leftEl.value?.addEventListener('scroll', onCompactColumnScroll, { passive: true })
  rightEl.value?.addEventListener('scroll', onCompactColumnScroll, { passive: true })
  leftEl.value?.addEventListener('click', onLeftColumnClick)
  rightEl.value?.addEventListener('click', onRightColumnClick)

  if (!phone) {
    updateSlider()
    rafId = requestAnimationFrame(tick)
  }
  if (props.holdEntrance) {
    if (!phone) void prepareSurface()
  } else {
    showScrollHint()
    void playEntrance()
  }
})

watch(
  () => props.holdEntrance,
  (hold, wasHolding) => {
    if (wasHolding && !hold) {
      showScrollHint()
      void playEntrance()
    }
  },
)

onBeforeUnmount(() => {
  running = false
  clearScrollHintTimer()
  homeScrollHint.value = false
  cancelAnimationFrame(rafId)
  cancelIntro()
  unlockPageScroll()
  revertSplits()

  const root = rootEl.value
  compactMedia?.removeEventListener('change', onCompactChange)
  phoneMedia?.removeEventListener('change', onPhoneChange)
  window.removeEventListener('wheel', onWheel)
  root?.removeEventListener('touchstart', onTouchStart)
  root?.removeEventListener('touchmove', onTouchMove)
  root?.removeEventListener('touchend', onTouchEnd)
  root?.removeEventListener('touchcancel', onTouchEnd)
  leftEl.value?.removeEventListener('scroll', onCompactColumnScroll)
  rightEl.value?.removeEventListener('scroll', onCompactColumnScroll)
  leftEl.value?.removeEventListener('click', onLeftColumnClick)
  rightEl.value?.removeEventListener('click', onRightColumnClick)

  for (const side of ['left', 'right'] as const) {
    for (const el of columns[side].visibleSlides.values()) el.remove()
    columns[side].visibleSlides.clear()
  }
})

watch(
  () => props.slides,
  () => {
    lastDataIndex = -1
    activeKey.value = ''
    compactLaidOut = false
    if (!entranceStarted) surfacePromise = null
  },
)
</script>

<style scoped>
.split-slider {
  position: fixed;
  inset: 19% 20%;
  width: 60%;
  height: 62svh;
  display: flex;
  overflow: visible;
  background: transparent;
  z-index: 2;
  touch-action: none;
}

.split-slider__filter {
  position: absolute;
  width: 0;
  height: 0;
  overflow: hidden;
  pointer-events: none;
}

.split-slider__column {
  flex: 1;
  position: relative;
  height: 100%;
  overflow: hidden;
  z-index: 1;
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.7s cubic-bezier(0.22, 1, 0.36, 1);
}

.split-slider:not(.split-slider--ready) .split-slider__column--left {
  clip-path: inset(0% 0% 100% 0%);
}

.split-slider:not(.split-slider--ready) .split-slider__column--right {
  clip-path: inset(100% 0% 0% 0%);
}

.split-slider--opening .split-slider__column {
  cursor: default;
}

.split-slider--ready .split-slider__column {
  opacity: 1;
}

@media (max-width: 1100px) {
  .split-slider--compact {
    flex-direction: column;
    touch-action: pan-x;
  }

  .split-slider--compact .split-slider__column {
    flex: 1 1 0;
    width: 100%;
    height: 50%;
    display: flex;
    flex-direction: row;
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
    touch-action: pan-x;
  }

  .split-slider--compact .split-slider__column::-webkit-scrollbar {
    display: none;
  }

  .split-slider.split-slider--compact :deep(.split-slider__slide) {
    position: relative;
    inset: auto;
    flex: 0 0 100%;
    width: 100%;
    height: 100%;
    scroll-snap-align: start;
    clip-path: none !important;
  }

  .split-slider--compact .split-slider__type--caption {
    flex-direction: column;
  }
}

.split-slider :deep(.split-slider__slide) {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.split-slider :deep(.split-slider__slide img) {
  position: absolute;
  left: 0;
  top: -6%;
  width: 100%;
  height: 112%;
  object-fit: cover;
  display: block;
  will-change: transform;
  user-select: none;
}

.split-slider :deep(.split-slider__overlay) {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.1);
  pointer-events: none;
}

.split-slider__type {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  font-family: var(--sans);
  opacity: 0;
}
.split-slider__type:not(.split-slider__type--caption) {
  color: #fff !important;
  display: none;
}

.split-slider--type-on .split-slider__type {
  opacity: 1;
}

.split-slider__type--caption {
  inset: auto;
  top: 100%;
  left: 0;
  right: 0;
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  pointer-events: auto;
  font-family: var(--mono);
  font-size: clamp(8px, 1vw, 9.5px);
  letter-spacing: 0.125em;
  line-height: 1.3;
  text-transform: uppercase;
  text-align: left;
  color: var(--charcoal);
}

.split-slider__caption-side {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 19px 0;
  text-align: center;
  text-decoration: none;
  color: inherit;
  pointer-events: auto;
}

.split-slider__caption-title,
.split-slider__caption-subtitle {
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (hover: hover) and (pointer: fine) {
  .split-slider__caption-title,
  .split-slider__caption-subtitle {
    opacity: 0;
    transition: opacity 0.6s ease;
  }

  .split-slider__caption-side--hot .split-slider__caption-title,
  .split-slider__caption-side--hot .split-slider__caption-subtitle {
    opacity: 1;
  }
}

.split-slider__caption-subtitle {
  color: var(--muted);
}

.split-slider__title {
  position: absolute;
  top:50%;
  left: 50%;
  margin: 0;
  transform: translate(-50%, -50%);
  text-transform: uppercase;
  font-family: var(--serif);
  font-size: 3vw;
  font-weight: 400;
  letter-spacing: -0.02em;
  line-height: 1;
  white-space: nowrap;
  text-align: center;
  color: inherit;
}

@media (max-width: 899px) {
  .split-slider {
    inset: calc(var(--header-height) + 0.75rem) var(--gutter) var(--stack-clearance);
    width: auto;
    height: auto;
  }

  .split-slider__title {
    font-size: clamp(1.35rem, 7vw, 2.25rem);
    width: 90%;
    white-space: normal;
  }
}

.split-slider__title--pending {
  visibility: hidden;
}

.split-slider__title :deep(.split-slider__word),
.split-slider__location :deep(.split-slider__location-word),
.split-slider__link :deep(.split-slider__link-word) {
  display: inline-block;
  will-change: filter, opacity;
}

.split-slider__tags {
  position: absolute;
  top: 32.5%;
  left: 50%;
  margin: 0;
  transform: translateX(-50%);
  text-align: center;
  text-transform: uppercase;
  font-size: clamp(0.75rem, 1.4vw, 1.25rem);
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1.15;
  display: none;
}

.split-slider__location {
  position: absolute;
  top: 62.5%;
  left: 50%;
  margin: 0;
  transform: translateX(-50%);
  text-transform: uppercase;
  font-size: clamp(0.75rem, 1.4vw, 1.25rem);
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1;
  color: inherit;
  white-space: nowrap;
  text-align: center;
}

.split-slider__location--pending {
  visibility: hidden;
}

.split-slider__link {
  display: none;
  position: absolute;
  bottom: 10%;
  left: 50%;
  transform: translateX(-50%);
  text-decoration: none;
  text-transform: uppercase;
  font-size: clamp(0.75rem, 1.4vw, 1.25rem);
  font-weight: 400;
  letter-spacing: -0.01em;
  line-height: 1;
  color: inherit;
  cursor: pointer;
  white-space: nowrap;
}

.split-slider__link--pending {
  visibility: hidden;
}

@media (max-width: 767px) {
  .split-slider.split-slider--phone {
    position: relative;
    inset: auto;
    width: 100%;
    height: auto;
    min-height: 100dvh;
    display: block;
    overflow: visible;
    touch-action: auto;
    padding: calc(var(--header-height) + 24px) var(--gutter)
      calc(5rem + var(--bucket-push, 0px));
    z-index: 2;
  }

  .split-slider--phone .split-slider__column,
  .split-slider--phone .split-slider__type,
  .split-slider--phone .split-slider__filter {
    display: none;
  }

  .split-slider__phone {
    display: flex;
    flex-direction: column;
    gap: 32px;
  }

  .split-slider__phone-copy {
    position: relative;
    margin: 0;
    font-family: var(--mono);
    font-size: 20px;
    font-weight: 400;
    line-height: 1.25;
    letter-spacing: -0.02em;
    text-align: center;
    color: var(--charcoal);
    opacity: 0;
  }

  .split-slider__phone-copy p {
    margin: 0;
  }

  .split-slider__phone-carousel {
    width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x mandatory;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    touch-action: pan-x;
    opacity: 0;
  }

  .split-slider__phone-carousel::-webkit-scrollbar {
    display: none;
  }

  .split-slider__phone-track {
    display: flex;
  }

  .split-slider__phone-thumb {
    display: flex;
    flex: 0 0 100%;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
    appearance: none;
    scroll-snap-align: start;
    scroll-snap-stop: always;
  }

  .split-slider__phone-media {
    display: block;
    width: 100%;
    aspect-ratio: 1.5;
    overflow: hidden;
    background: var(--cream);
    border-radius: var(--thumb-radius);
  }

  .split-slider__phone-media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center center;
    pointer-events: none;
  }

  .split-slider__phone-meta {
    padding: 16px 0 8px;
    font-family: var(--mono);
    font-size: clamp(8px, 1vw, 9.5px);
    letter-spacing: 0.125em;
    line-height: 1.3;
    text-transform: uppercase;
    color: var(--charcoal);
  }

  .split-slider__phone-explore {
    display: flex;
    flex-direction: column;
    gap: 14px;
    opacity: 0;
  }

  .split-slider__phone-explore-label {
    margin: 0;
    font-family: var(--mono);
    font-size: 9px;
    letter-spacing: 0.16em;
    line-height: 1;
    text-transform: uppercase;
    color: var(--charcoal);
    opacity: 0.55;
  }

  .split-slider__phone-explore-list {
    display: flex;
    flex-direction: column;
  }

  .split-slider__phone-explore-btn {
    display: flex;
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
    width: 100%;
    margin: 0;
    padding: 1rem 1.25rem;
    border: 1px solid var(--charcoal);
    border-radius: 0;
    background: transparent;
    color: var(--charcoal);
    font-family: var(--mono);
    font-size: 12px;
    letter-spacing: 0.065em;
    line-height: 1.3;
    text-align: center;
    text-decoration: none;
    text-transform: uppercase;
    cursor: pointer;
    appearance: none;
  }

  .split-slider__phone-explore-btn + .split-slider__phone-explore-btn {
    margin-top: -1px;
  }
}
</style>
