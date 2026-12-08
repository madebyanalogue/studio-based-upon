<template>
  <div class="mwg-materials">
    <section ref="rootEl" class="mwg_effect119">
      <div class="hero">
        <p>
          Materials & Forms<br>
          <span class="grey">Click any image to enlarge</span>
        </p>
      </div>
      <div class="list">
        <div
          v-for="item in products"
          :key="item._id"
          class="item"
          :data-product-id="item._id"
        >
          <img
            :src="item.src"
            :alt="item.title"
            draggable="false"
            loading="lazy"
            decoding="async"
          >
          <p class="caption">{{ item.title }}</p>
        </div>
      </div>
    </section>

    <aside
      v-if="activeProduct"
      ref="specEl"
      class="mwg-spec"
      :class="{ 'is-dragging': specDragging, 'is-visible': specVisible }"
      :style="specStyle"
      @click.stop
      @pointerdown.stop
    >
      <header
        class="mwg-spec__drag"
        aria-label="Drag specifications"
        @pointerdown="onSpecPointerDown"
      >
        <span class="mwg-spec__handle" aria-hidden="true">
          <span /><span /><span /><span />
          <span /><span /><span /><span />
        </span>
      </header>

      <dl class="mwg-spec__specs">
        <div class="mwg-spec__row mwg-spec__row--toggle">
          <button
            type="button"
            class="mwg-spec__disclosure"
            :aria-expanded="specsShown"
            @click="specsShown = !specsShown"
          >
            <span class="serif-italic">Specifications</span>
            <svg class="mwg-spec__chevron" viewBox="0 0 14 12" aria-hidden="true">
              <path d="M1 3 L7 9 L13 3" />
            </svg>
          </button>
          <div class="mwg-spec__panel" :class="{ 'is-open': specsShown }">
            <div class="mwg-spec__panel-clip" :inert="!specsShown">
              <div class="mwg-spec__row">
                <dt class="serif-italic">Year</dt>
                <dd>{{ activeProduct.year || '2024' }}</dd>
              </div>
              <div class="mwg-spec__row">
                <dt class="serif-italic">Client</dt>
                <dd>{{ activeProduct.client || 'Private Client' }}</dd>
              </div>
              <div class="mwg-spec__row">
                <dt class="serif-italic">Location</dt>
                <dd>{{ activeProduct.location || 'London, UK' }}</dd>
              </div>
              <div class="mwg-spec__row">
                <dt class="serif-italic">Dimensions</dt>
                <dd>{{ activeProduct.dimensions || '3200mm W × 1200mm H × 20mm D' }}</dd>
              </div>
              <div class="mwg-spec__row">
                <dt class="serif-italic">Materiality</dt>
                <dd>
                  <ul v-if="activeMaterials.length" class="mwg-spec__options">
                    <li v-for="material in activeMaterials" :key="material">{{ material }}</li>
                  </ul>
                  <template v-else>Tramazite, Camona Gold</template>
                </dd>
              </div>
              <div v-if="activeProduct.series" class="mwg-spec__row">
                <dt class="serif-italic">Series</dt>
                <dd>{{ activeProduct.series }}</dd>
              </div>
              <div v-if="activeProduct.feature" class="mwg-spec__row">
                <dt class="serif-italic">Feature</dt>
                <dd>{{ activeProduct.feature }}</dd>
              </div>
              <div v-if="activeProduct.style" class="mwg-spec__row">
                <dt class="serif-italic">Style</dt>
                <dd>{{ activeProduct.style }}</dd>
              </div>
              <div v-if="activeProduct.comCol" class="mwg-spec__row">
                <dt class="serif-italic">COM / COL</dt>
                <dd>{{ activeProduct.comCol }}</dd>
              </div>
              <div class="mwg-spec__row mwg-spec__row--download">
                <dt class="serif-italic">Spec Sheet</dt>
                <dd>
                  <button type="button" class="mwg-spec__download" @click="downloadSpec">
                    Download <span aria-hidden="true">↓</span>
                  </button>
                </dd>
              </div>
              <div
                v-if="activeProduct.description || activeProduct.edition"
                class="mwg-spec__copy"
              >
                <p v-if="activeProduct.description">{{ activeProduct.description }}</p>
                <p v-if="activeProduct.edition">{{ activeProduct.edition }}</p>
              </div>
            </div>
          </div>
        </div>
      </dl>
    </aside>

    <div
      v-for="chip in materialChips"
      :key="chip.id"
      :ref="(el) => setMaterialChipEl(chip.id, el)"
      class="mwg-mat"
      :class="{ 'is-dragging': chip.dragging, 'is-visible': chip.visible }"
      :style="{ left: `${chip.x}px`, top: `${chip.y}px` }"
      @click.stop
      @pointerdown.stop="onMaterialPointerDown($event, chip.id)"
    >
      <div class="mwg-mat__swatch" aria-hidden="true">
        <span class="mwg-mat__x mwg-mat__x--a" />
        <span class="mwg-mat__x mwg-mat__x--b" />
      </div>
      <p class="mwg-mat__name">{{ chip.name }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import type Lenis from 'lenis'
import { productCoverFrame } from '~/composables/productImages'
import type { LibraryItem } from '~/composables/useLibraryCatalog'
import {
  productSlug,
  type ProductRecord,
  useProductCatalog,
} from '~/composables/useProductCatalog'
import { IMAGE_WIDTH } from '~/composables/useSanityImage'

definePageMeta({
  pageTransition: false,
})

const { items } = await useLibraryCatalog()
const { imageUrl } = useSanityImage()
const { fetchProduct } = useProductCatalog()
const { $lenis } = useNuxtApp()

type GridProduct = {
  _id: string
  title: string
  src: string
  thumbSrc: string
  slug: string
  category?: string
  series?: string
  feature?: string
  materials: string[]
  colours: string[]
}

type MaterialChip = {
  id: string
  name: string
  x: number
  y: number
  visible: boolean
  dragging: boolean
  customized: boolean
}

const MAT_CHIP_W = 112
const MAT_CHIP_GAP = 12
/** Approx full chip height including label for stacking / clamp. */
const MAT_CHIP_H = 148

const normalizeKey = (value: string) =>
  String(value || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '')

const products = computed<GridProduct[]>(() =>
  (items.value as LibraryItem[])
    .map((item) => {
      const cover = productCoverFrame(item)
      const src = cover ? imageUrl(cover, IMAGE_WIDTH.hero) : ''
      if (!src) return null
      const thumbSrc = cover ? imageUrl(cover, IMAGE_WIDTH.thumb) || src : src
      const slug = productSlug(item) || item._id
      return {
        _id: item._id,
        title: item.title || 'Untitled',
        src,
        thumbSrc,
        slug,
        category: item.category || item.type,
        series: item.series,
        feature: item.feature,
        materials: item.materials || [],
        colours: item.colours || [],
      }
    })
    .filter((item): item is GridProduct => !!item),
)

const productById = computed(() => {
  const map = new Map<string, GridProduct>()
  for (const item of products.value) map.set(item._id, item)
  return map
})

useHead(() => ({
  title: 'Materials & Forms — MWG grid',
  bodyAttrs: {
    class: 'mwg-materials-active',
  },
}))

const rootEl = ref<HTMLElement | null>(null)
const specEl = ref<HTMLElement | null>(null)

const defaultSpecPos = () => ({
  x: 30,
  /** Rest about a third of the way down the viewport until the user drags it. */
  y: Math.round(window.innerHeight / 3),
})

const activeProduct = ref<ProductRecord | null>(null)
const specsShown = ref(false)
const specVisible = ref(false)
const specDragging = ref(false)
const specPos = ref({ x: 30, y: 30 })
/** Once the user drags the sheet, keep that spot across open/close cycles. */
const specPosCustomized = ref(false)
const specStyle = computed(() => ({
  left: `${specPos.value.x}px`,
  top: `${specPos.value.y}px`,
}))

const activeMaterials = computed(() =>
  (activeProduct.value?.materials || []).filter(Boolean),
)

const materialChips = ref<MaterialChip[]>([])
const materialChipEls = new Map<string, HTMLElement>()
/** Remember dragged spots per material name across products. */
const materialPosMemory = new Map<string, { x: number; y: number }>()

let specFetchGen = 0
let dragPointerId: number | null = null
let dragOrigin = { x: 0, y: 0 }
let dragStartPos = { x: 0, y: 0 }
let materialDragId: string | null = null
let pendingImageRect: DOMRect | null = null
let materialLayoutGen = 0

const setMaterialChipEl = (id: string, el: unknown) => {
  if (!el) {
    materialChipEls.delete(id)
    return
  }
  const node =
    el instanceof HTMLElement
      ? el
      : typeof el === 'object' && el && '$el' in el
        ? ((el as { $el: unknown }).$el as HTMLElement | undefined)
        : undefined
  if (node instanceof HTMLElement) materialChipEls.set(id, node)
}

const seedProductFromGrid = (item: GridProduct): ProductRecord => ({
  _id: item._id,
  title: item.title,
  slug: item.slug,
  series: item.series,
  feature: item.feature,
  materials: item.materials,
  colours: item.colours,
})

const clampMaterialPos = (x: number, y: number) => {
  const pad = 12
  return {
    x: Math.min(Math.max(pad, x), Math.max(pad, window.innerWidth - MAT_CHIP_W - pad)),
    y: Math.min(Math.max(pad, y), Math.max(pad, window.innerHeight - MAT_CHIP_H - pad)),
  }
}

const materialNamesFor = (product: ProductRecord | null, gridItem?: GridProduct | null) => {
  const fromProduct = (product?.materials || []).map((name) => String(name || '').trim()).filter(Boolean)
  if (fromProduct.length) return fromProduct
  return (gridItem?.materials || []).map((name) => String(name || '').trim()).filter(Boolean)
}

const buildMaterialChips = (names: string[], anchor: DOMRect | null) => {
  const next: MaterialChip[] = []
  names.forEach((name, index) => {
    const id = `${normalizeKey(name) || 'mat'}-${index}`
    const memoryKey = normalizeKey(name) || id
    const remembered = materialPosMemory.get(memoryKey)
    let x = 0
    let y = 0
    let customized = false
    if (remembered) {
      ;({ x, y } = clampMaterialPos(remembered.x, remembered.y))
      customized = true
    } else if (anchor) {
      const slot = names.length - 1 - index
      x = anchor.right - MAT_CHIP_W - slot * (MAT_CHIP_W + MAT_CHIP_GAP)
      y = anchor.bottom + 14
      ;({ x, y } = clampMaterialPos(x, y))
    } else {
      x = window.innerWidth - MAT_CHIP_W - 24 - index * (MAT_CHIP_W + MAT_CHIP_GAP)
      y = window.innerHeight - MAT_CHIP_H - 24
      ;({ x, y } = clampMaterialPos(x, y))
    }
    next.push({
      id,
      name,
      x,
      y,
      visible: false,
      dragging: false,
      customized,
    })
  })
  return next
}

const animateMaterialChipsIn = async () => {
  await nextTick()
  materialChips.value.forEach((chip, index) => {
    const el = materialChipEls.get(chip.id)
    if (!el) {
      chip.visible = true
      return
    }
    gsap.killTweensOf(el)
    gsap.fromTo(
      el,
      { scale: 0.2, autoAlpha: 0 },
      {
        scale: 1,
        autoAlpha: 1,
        duration: 0.48,
        delay: 0.04 * index,
        ease: 'back.out(1.6)',
        overwrite: true,
        onStart: () => {
          chip.visible = true
        },
      },
    )
  })
}

const syncMaterialChips = async (opts?: { animate?: boolean; anchor?: DOMRect | null }) => {
  const product = activeProduct.value
  if (!product) {
    materialChips.value = []
    return
  }
  const gridItem = productById.value.get(product._id)
  const names = materialNamesFor(product, gridItem)
  const anchor = opts?.anchor === undefined ? pendingImageRect : opts.anchor
  const gen = ++materialLayoutGen
  materialChips.value = buildMaterialChips(names, anchor)
  if (!opts?.animate) {
    materialChips.value.forEach((chip) => {
      chip.visible = true
    })
    return
  }
  await nextTick()
  if (gen !== materialLayoutGen) return
  await animateMaterialChipsIn()
}

const hideMaterialChips = () => {
  materialLayoutGen += 1
  materialChips.value.forEach((chip) => {
    const el = materialChipEls.get(chip.id)
    if (el) gsap.killTweensOf(el)
  })
  materialChips.value = []
  materialDragId = null
  pendingImageRect = null
}

const showSpecFor = async (productId: string) => {
  const gridItem = productById.value.get(productId)
  if (!gridItem) return

  const gen = ++specFetchGen
  activeProduct.value = seedProductFromGrid(gridItem)
  if (!specPosCustomized.value) {
    specPos.value = clampSpecPos(defaultSpecPos().x, defaultSpecPos().y)
  } else {
    specPos.value = clampSpecPos(specPos.value.x, specPos.value.y)
  }
  await nextTick()
  if (specPosCustomized.value) {
    specPos.value = clampSpecPos(specPos.value.x, specPos.value.y)
  }
  specVisible.value = true

  const detail = await fetchProduct(gridItem.slug)
  if (gen !== specFetchGen || !detail) return
  if (detail._id !== productId && detail.slug !== gridItem.slug) return
  activeProduct.value = {
    ...seedProductFromGrid(gridItem),
    ...detail,
    title: detail.title || gridItem.title,
    materials: detail.materials?.length ? detail.materials : gridItem.materials,
    colours: detail.colours?.length ? detail.colours : gridItem.colours,
    series: detail.series || gridItem.series,
    feature: detail.feature || gridItem.feature,
  }
  // Refresh chips once CMS materials arrive (keep remembered positions).
  if (pendingImageRect) void syncMaterialChips({ animate: false, anchor: pendingImageRect })
}

const hideSpec = () => {
  specFetchGen += 1
  specVisible.value = false
  activeProduct.value = null
  specDragging.value = false
  dragPointerId = null
  hideMaterialChips()
}

const clampSpecPos = (x: number, y: number) => {
  const el = specEl.value
  const w = el?.offsetWidth || 320
  const h = el?.offsetHeight || 200
  const pad = 12
  return {
    x: Math.min(Math.max(pad, x), Math.max(pad, window.innerWidth - w - pad)),
    y: Math.min(Math.max(pad, y), Math.max(pad, window.innerHeight - h - pad)),
  }
}

const onSpecPointerDown = (event: PointerEvent) => {
  if (event.button !== 0) return
  const handle = event.currentTarget as HTMLElement
  dragPointerId = event.pointerId
  specDragging.value = true
  dragOrigin = { x: event.clientX, y: event.clientY }
  dragStartPos = { ...specPos.value }
  handle.setPointerCapture(event.pointerId)
  handle.addEventListener('pointermove', onSpecPointerMove)
  handle.addEventListener('pointerup', onSpecPointerUp)
  handle.addEventListener('pointercancel', onSpecPointerUp)
}

const onSpecPointerMove = (event: PointerEvent) => {
  if (dragPointerId !== event.pointerId) return
  const dx = event.clientX - dragOrigin.x
  const dy = event.clientY - dragOrigin.y
  specPos.value = clampSpecPos(dragStartPos.x + dx, dragStartPos.y + dy)
}

const onSpecPointerUp = (event: PointerEvent) => {
  if (dragPointerId !== event.pointerId) return
  const handle = event.currentTarget as HTMLElement
  handle.releasePointerCapture(event.pointerId)
  handle.removeEventListener('pointermove', onSpecPointerMove)
  handle.removeEventListener('pointerup', onSpecPointerUp)
  handle.removeEventListener('pointercancel', onSpecPointerUp)
  dragPointerId = null
  specDragging.value = false
  const moved =
    Math.abs(event.clientX - dragOrigin.x) > 2 ||
    Math.abs(event.clientY - dragOrigin.y) > 2
  specPos.value = clampSpecPos(specPos.value.x, specPos.value.y)
  if (moved) specPosCustomized.value = true
}

const onMaterialPointerDown = (event: PointerEvent, id: string) => {
  if (event.button !== 0) return
  const chip = materialChips.value.find((entry) => entry.id === id)
  if (!chip) return
  const handle = event.currentTarget as HTMLElement
  materialDragId = id
  chip.dragging = true
  dragOrigin = { x: event.clientX, y: event.clientY }
  dragStartPos = { x: chip.x, y: chip.y }
  handle.setPointerCapture(event.pointerId)
  handle.addEventListener('pointermove', onMaterialPointerMove)
  handle.addEventListener('pointerup', onMaterialPointerUp)
  handle.addEventListener('pointercancel', onMaterialPointerUp)
}

const onMaterialPointerMove = (event: PointerEvent) => {
  if (!materialDragId) return
  const chip = materialChips.value.find((entry) => entry.id === materialDragId)
  if (!chip) return
  const next = clampMaterialPos(
    dragStartPos.x + (event.clientX - dragOrigin.x),
    dragStartPos.y + (event.clientY - dragOrigin.y),
  )
  chip.x = next.x
  chip.y = next.y
}

const onMaterialPointerUp = (event: PointerEvent) => {
  if (!materialDragId) return
  const handle = event.currentTarget as HTMLElement
  const chip = materialChips.value.find((entry) => entry.id === materialDragId)
  handle.releasePointerCapture(event.pointerId)
  handle.removeEventListener('pointermove', onMaterialPointerMove)
  handle.removeEventListener('pointerup', onMaterialPointerUp)
  handle.removeEventListener('pointercancel', onMaterialPointerUp)
  const moved =
    Math.abs(event.clientX - dragOrigin.x) > 2 ||
    Math.abs(event.clientY - dragOrigin.y) > 2
  if (chip) {
    const next = clampMaterialPos(chip.x, chip.y)
    chip.x = next.x
    chip.y = next.y
    chip.dragging = false
    if (moved) {
      chip.customized = true
      materialPosMemory.set(normalizeKey(chip.name) || chip.id, { x: chip.x, y: chip.y })
    }
  }
  materialDragId = null
}

const downloadSpec = () => {
  const product = activeProduct.value
  if (!product) return
  const lines = [
    `Studio Based Upon — ${product.title}`,
    '',
    product.series ? `Series: ${product.series}` : '',
    product.feature ? `Feature: ${product.feature}` : '',
    product.style ? `Style: ${product.style}` : '',
    product.dimensions ? `Dimensions: ${product.dimensions}` : '',
    product.comCol ? `COM / COL: ${product.comCol}` : '',
    activeMaterials.value.length ? `Materiality: ${activeMaterials.value.join(', ')}` : '',
    product.finishes?.length ? `Finishes: ${product.finishes.join(', ')}` : '',
    '',
    product.description || '',
    product.edition || '',
  ].filter(Boolean)

  const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${product.slug || product._id}-spec.txt`
  a.click()
  URL.revokeObjectURL(url)
}

type HookedFn = ((...args: unknown[]) => unknown) & { mwgHooked?: boolean }
type LenisWindow = Window & {
  Lenis?: (new (...args: unknown[]) => Lenis) & {
    prototype: Record<string, unknown>
    mwgHooked?: boolean
  }
  mwgLenisInstances?: Set<Lenis>
}

let teardownEffect: (() => void) | null = null

onMounted(async () => {
  await nextTick()
  const root = rootEl.value
  if (!root) return

  const win = window as LenisWindow
  const lenisInstances = (win.mwgLenisInstances ||= new Set<Lenis>())

  const siteLenis = $lenis as Lenis | undefined
  if (siteLenis) lenisInstances.add(siteLenis)

  if (typeof win.Lenis === 'function') {
    const LenisCtor = win.Lenis
    const scrollHooks = ['emit', 'setScroll'] as const

    scrollHooks.forEach((name) => {
      const original = LenisCtor.prototype[name] as HookedFn | undefined
      if (typeof original !== 'function' || original.mwgHooked) return

      const hooked: HookedFn = function (this: Lenis, ...args: unknown[]) {
        lenisInstances.add(this)
        return original.apply(this, args)
      }
      hooked.mwgHooked = true
      LenisCtor.prototype[name] = hooked
    })

    if (!LenisCtor.mwgHooked) {
      win.Lenis = class extends LenisCtor {
        constructor(...args: unknown[]) {
          super(...args)
          lenisInstances.add(this)
        }
      } as typeof win.Lenis
      win.Lenis!.mwgHooked = true
    }
  }

  const itemsEls = gsap.utils.toArray<HTMLElement>(root.querySelectorAll('.item'))
  const medias = itemsEls.map((item) => item.querySelector('img') as HTMLImageElement)
  const OPEN = { duration: 0.6, ease: 'power4.inOut' }
  const CLOSE = { duration: 0.4, ease: 'back.out(0.6)' }
  const HOVER = { scale: 1.03 }

  const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']
  let active: HTMLElement | null = null
  let pushed: HTMLElement[] = []
  let scrollLocked = false

  root.addEventListener('click', onRootClick)
  const canHover = window.matchMedia('(hover: hover)').matches
  if (canHover) {
    itemsEls.forEach((item) => {
      item.addEventListener('mouseenter', onItemEnter)
      item.addEventListener('mouseleave', onItemLeave)
    })
  }

  function onItemEnter(event: Event) {
    if (active) return
    const img = (event.currentTarget as HTMLElement).querySelector('img')
    if (!img) return
    gsap.to(img, {
      scale: HOVER.scale,
      duration: 0.16,
      ease: 'power2.out',
      overwrite: true,
    })
  }

  function onItemLeave(event: Event) {
    if (active) return
    const img = (event.currentTarget as HTMLElement).querySelector('img')
    if (!img) return
    gsap.to(img, {
      scale: 1,
      duration: 0.5,
      ease: 'elastic.out(1, 0.45)',
      overwrite: true,
    })
  }

  function onRootClick(event: MouseEvent) {
    if (active) {
      close()
      return
    }
    const item = (event.target as HTMLElement | null)?.closest?.('.item') as HTMLElement | null
    if (item) open(item)
  }

  function isInViewport(rect: DOMRect) {
    return (
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    )
  }

  function placeCaption(img: HTMLElement, caption: HTMLElement) {
    const box = img.getBoundingClientRect()
    const gap = window.innerWidth * 0.012
    gsap.set(caption, { left: box.left, top: box.bottom + gap })
  }

  function open(item: HTMLElement) {
    const index = itemsEls.indexOf(item)
    const rects = medias.map((el) => el.getBoundingClientRect())
    const rect = rects[index]
    if (!rect?.width || !rect.height) return

    const caption = item.querySelector('.caption') as HTMLElement | null
    const captionH = caption ? caption.getBoundingClientRect().height : 0
    const gap = window.innerWidth * 0.012
    const productId = item.dataset.productId || ''

    active = item
    root.classList.add('is-open')
    item.classList.add('is-active')
    lockScroll()
    if (productId) void showSpecFor(productId)

    const originX = rect.left + rect.width / 2
    const originY = rect.top + rect.height / 2
    const space = 100
    const reserve = captionH + gap
    const maxW = window.innerWidth - window.innerWidth * 0.08 * 2
    const maxH = window.innerHeight - space * 2 - reserve
    const scale = Math.min(maxW / rect.width, maxH / rect.height)
    const scaledH = rect.height * scale
    const imageCenterY = space + (maxH - scaledH) / 2 + scaledH / 2
    const x = window.innerWidth / 2 - originX
    const y = imageCenterY - originY
    const push = Math.hypot(window.innerWidth, window.innerHeight) * 0.9

    pushed = []

    medias.forEach((el, i) => {
      if (i === index) {
        gsap.to(el, {
          x,
          y,
          scale,
          duration: OPEN.duration,
          ease: OPEN.ease,
          overwrite: true,
          onUpdate: () => caption && placeCaption(el, caption),
          onComplete: () => {
            if (active !== item) return
            pendingImageRect = el.getBoundingClientRect()
            void syncMaterialChips({ animate: true, anchor: pendingImageRect })
          },
        })
        return
      }

      if (!isInViewport(rects[i]!)) return

      const r = rects[i]!
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      let vx = cx - originX
      let vy = cy - originY
      const len = Math.hypot(vx, vy) || 1
      vx /= len
      vy /= len

      pushed.push(el)
      gsap.to(el, {
        x: vx * push,
        y: vy * push,
        scale: 1,
        duration: OPEN.duration,
        ease: OPEN.ease,
        overwrite: true,
      })
    })

    if (caption) {
      placeCaption(medias[index]!, caption)
      gsap.to(caption, {
        autoAlpha: 1,
        duration: 0.3,
        delay: 0.4,
        ease: 'power2.out',
        overwrite: true,
      })
    }
  }

  function close() {
    const current = active
    if (!current) return
    const caption = current.querySelector('.caption') as HTMLElement | null
    const img = current.querySelector('img')
    if (!img) return

    hideSpec()

    const tl = gsap.timeline({
      onComplete: () => {
        if (active !== current) return
        active = null
        pushed = []
        current.classList.remove('is-active')
        root.classList.remove('is-open')
        unlockScroll()
      },
    })

    tl.to(
      img,
      {
        x: 0,
        y: 0,
        scale: 1,
        duration: CLOSE.duration,
        ease: CLOSE.ease,
        overwrite: true,
        onUpdate: () => caption && placeCaption(img, caption),
      },
      0,
    )

    if (pushed.length) {
      tl.to(
        pushed,
        {
          x: 0,
          y: 0,
          scale: 1,
          duration: CLOSE.duration,
          ease: CLOSE.ease,
          stagger: {
            each: 0.005,
            from: 'random',
          },
          overwrite: true,
        },
        0,
      )
    }

    if (caption) {
      gsap.to(caption, {
        autoAlpha: 0,
        duration: 0.1,
        ease: 'power2.in',
        overwrite: true,
      })
    }
  }

  function preventScroll(event: Event) {
    if ((event as WheelEvent).ctrlKey) return
    // Allow scrolling inside the floating spec sheet / material chips.
    const target = event.target as Node | null
    if (specEl.value && target && specEl.value.contains(target)) return
    if (target instanceof Element && target.closest('.mwg-mat')) return
    event.preventDefault()
    event.stopPropagation()
  }

  function preventScrollKey(event: KeyboardEvent) {
    const tag = (event.target as HTMLElement | null)?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (event.target as HTMLElement)?.isContentEditable) return
    if (!SCROLL_KEYS.includes(event.key)) return
    event.preventDefault()
    event.stopPropagation()
  }

  function lockScroll() {
    if (scrollLocked) return
    scrollLocked = true
    window.addEventListener('wheel', preventScroll, { passive: false, capture: true })
    window.addEventListener('touchmove', preventScroll, { passive: false, capture: true })
    window.addEventListener('keydown', preventScrollKey, { capture: true })
    lenisInstances.forEach((lenis) => lenis.stop())
  }

  function unlockScroll() {
    if (!scrollLocked) return
    scrollLocked = false
    window.removeEventListener('wheel', preventScroll, { capture: true })
    window.removeEventListener('touchmove', preventScroll, { capture: true })
    window.removeEventListener('keydown', preventScrollKey, { capture: true })
    lenisInstances.forEach((lenis) => {
      lenis.start()
      lenis.scrollTo(window.scrollY, { immediate: true, force: true })
    })
  }

  function onResize() {
    if (activeProduct.value) {
      specPos.value = clampSpecPos(specPos.value.x, specPos.value.y)
    }
    if (!active) return
    gsap.killTweensOf(medias)
    gsap.set(medias, { x: 0, y: 0, scale: 1 })
    gsap.set(root.querySelectorAll('.caption'), { autoAlpha: 0 })
    active.classList.remove('is-active')
    active = null
    root.classList.remove('is-open')
    hideSpec()
    unlockScroll()
  }
  window.addEventListener('resize', onResize)

  teardownEffect = () => {
    root.removeEventListener('click', onRootClick)
    itemsEls.forEach((item) => {
      item.removeEventListener('mouseenter', onItemEnter)
      item.removeEventListener('mouseleave', onItemLeave)
    })
    window.removeEventListener('resize', onResize)
    unlockScroll()
    hideSpec()
    gsap.killTweensOf(medias)
    gsap.killTweensOf(root.querySelectorAll('.caption'))
  }
})

onBeforeUnmount(() => {
  teardownEffect?.()
  teardownEffect = null
})
</script>

<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@500;800&display=swap');

html:has(body.mwg-materials-active),
body.mwg-materials-active {
  background: #121212;
  color: #f1f1f1;
}

body.mwg-materials-active {
  font: 500 normal 16px/1 'Inter', sans-serif;
}
</style>

<style scoped>
.mwg-materials {
  min-height: 100dvh;
  background: #121212;
  color: #f1f1f1;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.mwg_effect119 {
  -webkit-tap-highlight-color: transparent;
}

.mwg_effect119 .hero {
  height: 85vh;
  display: grid;
  place-items: center;
  text-align: center;
  font-size: 22px;
}

.mwg_effect119 .hero .grey {
  color: #999;
}

.mwg_effect119.is-open {
  overflow: hidden;
}

.mwg_effect119 .list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 3vw;
  padding: 0 3vw 50vh;
}

.mwg_effect119 .item {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  cursor: pointer;
}

.mwg_effect119 .item.is-active {
  z-index: 2;
}

.mwg_effect119 .item img {
  display: block;
  width: 15vw;
  height: auto;
  user-select: none;
  border-radius: 0.3vw;
}

.mwg_effect119 .caption {
  position: fixed;
  z-index: 3;
  margin: 0;
  left: 0;
  top: 0;
  color: #fff;
  font: 500 14px/1.2 'Inter', sans-serif;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  visibility: hidden;
}

.mwg-spec {
  --mwg-spec-pad: 17px;
  position: fixed;
  z-index: 40;
  width: min(var(--side-column-width, 320px), calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  overflow-x: hidden;
  overflow-y: auto;
  border: 1px solid var(--grid-line, rgba(0, 0, 0, 0.12));
  background: color-mix(in srgb, var(--cream, #f3efe6) 78%, transparent);
  color: var(--charcoal, #222);
  backdrop-filter: blur(15px);
  -webkit-backdrop-filter: blur(15px);
  box-sizing: border-box;
  opacity: 0;
  transform: translate3d(0, 10px, 0);
  pointer-events: none;
  transition:
    opacity 0.35s cubic-bezier(0.22, 1, 0.36, 1) 0.25s,
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.25s;
}

.mwg-spec.is-visible {
  opacity: 1;
  transform: translate3d(0, 0, 0);
  pointer-events: auto;
}

.mwg-spec.is-dragging {
  transition: none;
  cursor: grabbing;
  user-select: none;
}

.mwg-spec__drag {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0;
  cursor: grab;
  touch-action: none;
  background: color-mix(in srgb, var(--cream, #f3efe6) 40%, transparent);
}

.mwg-spec.is-dragging .mwg-spec__drag {
  cursor: grabbing;
}

.mwg-spec__handle {
  display: grid;
  grid-template-columns: repeat(4, 3px);
  grid-template-rows: repeat(2, 3px);
  gap: 3px;
  pointer-events: none;
}

.mwg-spec__handle span {
  display: block;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--charcoal, #222) 40%, transparent);
}

.mwg-spec__specs {
  margin: 0;
}

.mwg-spec__row {
  display: grid;
  grid-template-columns: 100px 1fr;
  align-items: baseline;
  gap: 0.75rem;
  padding: 14px 0;
  border-top: 1px solid var(--grid-line, rgba(0, 0, 0, 0.12));
  font-size: var(--text-sm, 13px);
}

.mwg-spec__row--toggle {
  display: block;
  padding: 0;
  border-top: 1px solid var(--grid-line, rgba(0, 0, 0, 0.12));
}

.mwg-spec__row dt {
  opacity: 0.6;
}

.mwg-spec__row dd {
  margin: 0;
}

.mwg-spec__disclosure {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
  padding: 14px var(--mwg-spec-pad);
  border: 0;
  background: none;
  color: inherit;
  font-family: var(--mono, ui-monospace, monospace);
  text-align: left;
  cursor: pointer;
}

.mwg-spec__chevron {
  display: block;
  width: 11px;
  height: 9px;
  flex-shrink: 0;
  align-self: center;
  overflow: visible;
}

.mwg-spec__chevron path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: butt;
  stroke-linejoin: miter;
  d: path('M1 3 L7 9 L13 3');
  transition: d 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.mwg-spec__disclosure[aria-expanded='true'] .mwg-spec__chevron path {
  d: path('M1 9 L7 3 L13 9');
}

.mwg-spec__panel {
  display: grid;
  grid-template-rows: 0fr;
  padding: 0 var(--mwg-spec-pad);
  transition: grid-template-rows 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}

.mwg-spec__panel.is-open {
  grid-template-rows: 1fr;
}

.mwg-spec__panel-clip {
  min-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: opacity 0.4s ease 0.05s;
}

.mwg-spec__panel.is-open .mwg-spec__panel-clip {
  opacity: 1;
}

.mwg-spec__panel-clip > .mwg-spec__row:last-child,
.mwg-spec__panel-clip > .mwg-spec__copy:last-child {
  padding-bottom: 20px;
}

.mwg-spec__options {
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mwg-spec__download {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  font-size: inherit;
}

.mwg-spec__download:hover {
  color: var(--accent, #c45c26);
}

.mwg-spec__copy {
  padding: 14px 0 20px;
  border-top: 1px solid var(--grid-line, rgba(0, 0, 0, 0.12));
  font-size: var(--text-sm, 13px);
  line-height: 1.55;
}

.mwg-spec__copy p {
  margin: 0 0 1rem;
}

.mwg-spec__copy p:last-child {
  margin-bottom: 0;
}

.mwg-mat {
  position: fixed;
  z-index: 41;
  width: 112px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--grid-line, rgba(0, 0, 0, 0.12));
  background: color-mix(in srgb, var(--cream, #f3efe6) 82%, transparent);
  color: var(--charcoal, #222);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-sizing: border-box;
  cursor: grab;
  touch-action: none;
  user-select: none;
  transform-origin: 50% 50%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.mwg-mat.is-visible {
  pointer-events: auto;
}

.mwg-mat.is-dragging {
  cursor: grabbing;
  z-index: 42;
}

.mwg-mat__swatch {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1;
  background: color-mix(in srgb, var(--cream, #f3efe6) 55%, #d8d2c6);
  pointer-events: none;
  overflow: hidden;
}

.mwg-mat__x {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 141.42%;
  height: 1px;
  background: #9a9a9a;
  transform-origin: center;
}

.mwg-mat__x--a {
  transform: translate(-50%, -50%) rotate(45deg);
}

.mwg-mat__x--b {
  transform: translate(-50%, -50%) rotate(-45deg);
}

.mwg-mat__name {
  margin: 0;
  padding: 0.55rem 0.55rem 0.6rem;
  font-family: var(--mono, ui-monospace, monospace);
  font-size: 0.68rem;
  line-height: 1.25;
  letter-spacing: 0.02em;
  text-align: left;
  word-break: break-word;
}

@media (max-width: 900px) {
  .mwg_effect119 .item img {
    width: 25vw;
  }
}

@media (max-width: 500px) {
  .mwg_effect119 .list {
    gap: 20px;
  }

  .mwg_effect119 .item img {
    width: 70vw;
    border-radius: 1.4vw;
  }

  .mwg-spec {
    width: calc(100vw - 24px);
  }
}
</style>
