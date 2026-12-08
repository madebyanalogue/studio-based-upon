<template>
  <Teleport to="body">
    <div
      class="stack"
      :class="{
        'stack--open': isOpen || stagePresent,
        'stack--flipping': isFlipping,
        'stack--soft-enter': softEnter,
        'stack--cells-ready': cellsReady,
        'stack--moodboard': isMoodboard && !boardsCartRevealing,
        'stack--boards-revealing': boardsCartRevealing,
        'stack--boards-intro': boardsGridIntro,
        'stack--boards-landed': boardsLanded,
        'stack--boards-handoff': boardsGridHandoff,
        'stack--boards-cart': stagePresent && panelTab === 'boards',
        'stack--freeform': cartIsFreeform && panelTab === 'selections',
        'stack--lightbox': showLightbox,
        'stack--lb-handoff': lightboxHandoff,
        'stack--lb-return': lbReturnFlush,
        'stack--view-flip': viewFlipBusy,
        'stack--above-pdp':
          (productOverlayOpen ||
            pdpCloseVeilActive ||
            pdpPileHold ||
            archiveScatterCovering) &&
          !pdpOpenedFromCart,
        'stack--enquiry-parked': enquiryParked,
      }"
      :style="stackCssVars"
      :aria-hidden="isOpen || stagePresent || isMoodboard || showRail ? 'false' : 'true'"
    >
      <!-- Selection piles + create slot (bottom-left) -->
      <div
        v-if="showRail"
        ref="railRef"
        class="stack__rail"
        :class="{
          'stack__rail--hot': railHot,
          'stack__rail--multi': railBoards.length > 1,
          'stack__rail--expanded': railExpanded,
          'stack__rail--exiting': railExiting,
          'stack__rail--spread': !!spreadBoardId,
        }"
        @mouseenter="onRailEnter"
        @mouseleave="onRailLeave"
      >
        <div
          v-for="board in railBoards"
          :key="board.id"
          :ref="(el) => setPileWrapRef(board.id, el)"
          class="stack__pile-wrap"
          :class="{
            'stack__pile-wrap--empty': board.items.length === 0,
            'stack__pile-wrap--receiving':
              railBoards.length > 1 && board.id === activeMoodboardId,
            'stack__pile-wrap--parked':
              railBoards.length > 1 &&
              !railExpanded &&
              board.id !== activeMoodboardId,
            'stack__pile-wrap--spread': spreadBoardId === board.id,
          }"
          @mouseenter="onPileMouseEnter(board.id)"
          @mouseleave="onPileMouseLeave(board.id)"
        >
          <!-- Empty additional stack — frosted slot with remove (cart only) -->
          <div
            v-if="board.items.length === 0"
            :ref="(el) => setPileRef(board.id, el)"
            class="stack__pile-empty"
            role="button"
            tabindex="0"
            :aria-label="`${board.name}, empty selection`"
            :aria-pressed="board.id === activeMoodboardId"
            @click="onSelectEmptyStack(board.id)"
            @keydown.enter.prevent="onSelectEmptyStack(board.id)"
            @keydown.space.prevent="onSelectEmptyStack(board.id)"
          >
            <button
              v-if="canRemoveEmptyStack"
              type="button"
              class="stack__pile-empty-remove"
              :aria-label="`Remove ${board.name}`"
              @click.stop="onRemoveEmptyStack(board.id)"
            >
              <span class="stack__pile-empty-x" aria-hidden="true">
                <span class="stack__pile-empty-bar" />
                <span class="stack__pile-empty-bar" />
              </span>
            </button>
          </div>

          <button
            v-else
            :ref="(el) => setPileRef(board.id, el)"
            type="button"
            class="stack__pile"
            :class="{
              'stack__pile--fanned': pileFannedId === board.id,
              'stack__pile--active': board.id === activeMoodboardId,
              'stack__pile--expanded': expandedBoardIds.includes(board.id),
              // Vue-owned — imperative classList was wiped on re-render
              'stack__pile--dispersing':
                expandedBoardIds.includes(board.id) &&
                preparingBoardId !== board.id,
              'stack__pile--spread': spreadBoardId === board.id,
              'stack__pile--spreading': spreadingBoardId === board.id,
            }"
            :aria-label="board.name"
            :data-cursor="selectionPileCursor"
            :data-lenis-prevent="spreadBoardId === board.id ? '' : undefined"
            @pointermove="onPilePointerMove(board.id, $event)"
            @wheel="onSpreadWheel"
            @click="onPileClick(board.id)"
          >
            <span class="stack__pile-fan">
              <span
                v-for="(card, index) in stackPileCards(board)"
                :key="card.id"
                class="stack__pile-card stack__pile-card--fan"
                :class="{ 'stack__pile-card--arriving': arrivingIds.includes(card.id) }"
                :data-item-id="card.id"
                :data-flip-id="
                  flipSurface === 'pile' && board.id === activeMoodboardId
                    ? card.id
                    : undefined
                "
                :style="pileCardStyle(card.id, stackPileCards(board), board.id)"
              >
                <span class="stack__pile-lean">
                  <img
                    v-if="card.imageUrl"
                    :src="card.imageUrl"
                    :alt="card.title"
                    class="stack__pile-image"
                    draggable="false"
                  />
                </span>
              </span>
            </span>
          </button>

          <p
            v-if="showSelectionTips"
            class="stack__pile-tip"
            :class="{ 'stack__pile-tip--visible': showPileTip(board.id) }"
            aria-hidden="true"
          >
            {{ board.name }}
          </p>

          <!-- Dispersed column (board builder) -->
          <div
            v-if="expandedBoardIds.includes(board.id)"
            class="stack__column"
            :class="{ 'stack__column--preparing': preparingBoardId === board.id }"
            :ref="(el) => setColumnRef(board.id, el)"
            :style="columnFixedStyle(board.id)"
          >
            <div
              class="stack__column-scroll"
              @wheel.prevent.stop="onColumnWheel"
            >
              <!-- Grows when few items so the column stays pinned to the footprint -->
              <div class="stack__column-pin" aria-hidden="true" />
              <div
                v-for="item in boardColumnItems(board)"
                :key="item.id"
                class="stack__column-thumb"
                :class="{ 'stack__column-thumb--returning': columnReturningId === item.id }"
                :data-column-id="item.id"
                data-cursor="drag-composition"
                @pointerdown="onColumnThumbPointerDown($event, item, board.id)"
              >
                <img
                  v-if="item.imageUrl"
                  :src="item.imageUrl"
                  :alt="item.title"
                  draggable="false"
                />
                <AddButton
                  class="stack__column-ctrl stack__column-ctrl--clone"
                  variant="clone"
                  :label="`Clone ${item.title}`"
                  @pointerdown.stop
                  @click.stop="cloneItem(item.id)"
                />
              </div>
              <!-- Reserve the pile footprint so the last thumb sits on its top edge -->
              <div class="stack__column-foot" aria-hidden="true" />
            </div>
          </div>

          <!-- Outside column v-if so leave fade can finish after restack -->
          <Transition name="stack-column-close">
            <button
              v-if="showColumnClose(board.id)"
              type="button"
              class="stack__column-close"
              aria-label="Restack selection"
              :style="columnCloseStyle(board.id)"
              @click.stop="restackBoard(board.id)"
            >
              <div class="stack__column-close-icon" aria-hidden="true">
                <div class="stack__column-close-bar" />
                <div class="stack__column-close-bar" />
              </div>
            </button>
          </Transition>
        </div>

        <button
          v-if="showCreateSlot"
          ref="createSlotRef"
          type="button"
          class="stack__create"
          :class="{
            'stack__create--visible': createPlusVisible,
            'stack__create--ready': createPlusReady,
          }"
          aria-label="Create new selection"
          @click="onCreateSelection"
        >
          <span class="stack__create-plus" aria-hidden="true">
            <span class="stack__create-plus-icon">
              <span class="stack__create-plus-bar" />
              <span class="stack__create-plus-bar" />
            </span>
          </span>
        </button>
      </div>

      <!-- Cart stage — stays mounted under the composer so cream is already waiting -->
      <div
        v-if="stagePresent"
        class="stack__stage"
        :class="{
          'stack__stage--visible': stageVisible,
          'stack__stage--under-composer':
            isMoodboard && stageVisible && !boardsCartRevealing,
        }"
        role="dialog"
        aria-modal="true"
        :aria-hidden="isMoodboard ? 'true' : undefined"
        :aria-label="panelTab === 'boards' ? 'Boards' : 'My selection'"
      >
        <div
          class="stack__backdrop"
          :data-cursor="cartIsFreeform && panelTab === 'selections' ? 'default' : 'close-label'"
          @click="onBackdropClick"
        />
        <div
          v-if="panelTab === 'selections'"
          class="stack__freeform-dots"
          :class="{
            'stack__freeform-dots--on': freeformDotsOn,
            'stack__freeform-dots--leaving': freeformDotsLeaving,
          }"
          :style="freeformDotsLeaving ? { transitionDuration: `${freeformDotsLeaveMs}ms` } : undefined"
          aria-hidden="true"
        />

        <!-- Cell shells always stay in flow (squares). Only .stack__cell-media Flips. -->
        <div
          v-if="showOrderGrid"
          ref="gridRef"
          class="stack__grid"
          :class="{
            'stack__grid--lines': gridLinesVisible,
            'stack__grid--list': showListCart,
            'stack__grid--pdp-focus': !!pdpFocusItemId,
          }"
          data-cursor="close-label"
          data-lenis-prevent
          @click="onCartDeadClick"
        >
          <div
            ref="gridTrackRef"
            class="stack__grid-track"
            :class="gridTrackClass"
            :style="gridStyle"
          >
          <div
            v-for="(entry, index) in orderEntries"
            :key="entry.kind === 'undo' ? `undo-${entry.key}` : entry.item.id"
            class="stack__cell"
            :class="cellClass(entry)"
            :style="softEnter ? softEnterStyle(index) : undefined"
          >
            <div
              v-if="entry.kind === 'undo'"
              class="stack__cell-media stack__cell-media--undo"
            >
              <div class="stack__cell-frame">
                <button
                  type="button"
                  class="stack__undo interface"
                  data-cursor="default"
                  @click="onUndoClick(entry.key, entry.item)"
                >
                  Undo
                </button>
              </div>
            </div>
            <button
              v-if="entry.kind === 'undo'"
              type="button"
              class="stack__undo stack__undo--list interface"
              data-cursor="default"
              @click="onUndoClick(entry.key, entry.item)"
            >
              Undo
            </button>
            <div
              v-else
              class="stack__cell-media"
              :data-stack-id="entry.item.id"
              :data-flip-id="flipSurface === 'cells' ? entry.item.id : undefined"
            >
              <div class="stack__cell-frame">
                <div class="stack__cell-figure" data-cursor="default">
                  <button
                    type="button"
                    class="stack__cell-hit"
                    :aria-label="`Open ${entry.item.title}`"
                    @click="openProduct(entry.item, $event)"
                  >
                    <img
                      v-if="entry.item.imageUrl"
                      :src="entry.item.imageUrl"
                      :alt="entry.item.title"
                      class="stack__cell-image"
                    />
                  </button>
                  <AddButton
                    class="stack__cell-ctrl stack__cell-ctrl--remove"
                    variant="remove"
                    cursor="pointer"
                    :label="`Remove ${entry.item.title}`"
                    @click.stop="onRemoveClick(entry.item)"
                  />
                  <ImageCycleArrows
                    v-if="galleryCount(entry.item) > 1"
                    class="stack__cell-ctrl stack__cell-ctrl--cycle"
                    :index="galleryIndex(entry.item)"
                    :count="galleryCount(entry.item)"
                    hide-count
                    boxed
                    @prev="cycleItemImage(entry.item.id, -1)"
                    @next="cycleItemImage(entry.item.id, 1)"
                  />
                </div>
              </div>
            </div>
            <button
              v-if="entry.kind !== 'undo'"
              type="button"
              class="stack__cell-copy"
              data-cursor="default"
              :aria-label="`Open ${entry.item.title}`"
              @click="openProduct(entry.item, $event)"
            >
              <span class="stack__cell-name">{{ entry.item.title }}</span>
              <span v-if="itemMateriality(entry.item)" class="stack__cell-meta muted">
                {{ itemMateriality(entry.item) }}
              </span>
            </button>
            <AddButton
              v-if="entry.kind !== 'undo'"
              class="stack__cell-minus"
              variant="remove"
              cursor="pointer"
              :label="`Remove ${entry.item.title}`"
              @click.stop="onRemoveClick(entry.item)"
            />
          </div>
          <label
            v-if="showListCart"
            class="stack__cell stack__cell--upload interface"
            data-cursor="default"
          >
            <input
              type="file"
              class="stack__upload-input"
              accept="image/*"
              multiple
              @change="onCartUpload"
            />
            <span>Upload</span>
          </label>
          </div>
        </div>

        <div
          v-if="showFreeform"
          ref="gridRef"
          class="stack__freeform"
          data-cursor="default"
          data-lenis-prevent
        >
          <div ref="freeformPlane" class="stack__freeform-plane">
            <div
              v-for="entry in freeformEntries"
              :key="`free-${entry.item.id}`"
              class="stack__free-card stack__cell"
              :class="[
                cellClass(entry),
                { 'stack__free-card--handles': freeformHandleId === entry.item.id },
              ]"
              :style="freeformStyle(entry.item.id)"
              @dragstart.prevent
            >
              <div
                class="stack__cell-media"
                :data-stack-id="entry.item.id"
                :data-flip-id="flipSurface === 'cells' ? entry.item.id : undefined"
              >
                <div
                  class="stack__cell-frame"
                  @pointerdown="onFreePointerDown($event, entry.item.id)"
                >
                  <div class="stack__cell-figure">
                    <button
                      type="button"
                      class="stack__cell-hit"
                      data-cursor="grab"
                      draggable="false"
                      :aria-label="`Open ${entry.item.title}`"
                      @dragstart.prevent
                      @click="onFreeClick(entry.item, $event)"
                    >
                      <img
                        v-if="entry.item.imageUrl"
                        :src="entry.item.imageUrl"
                        :alt="entry.item.title"
                        class="stack__cell-image"
                        draggable="false"
                        @load="onFreeImageLoad(entry.item.id, $event)"
                      />
                    </button>
                    <AddButton
                      class="stack__cell-ctrl stack__cell-ctrl--remove"
                      variant="remove"
                      cursor="pointer"
                      :label="`Remove ${entry.item.title}`"
                      @pointerdown.stop
                      @click.stop="onRemoveClick(entry.item)"
                    />
                    <ImageCycleArrows
                      v-if="galleryCount(entry.item) > 1"
                      class="stack__cell-ctrl stack__cell-ctrl--cycle"
                      :index="galleryIndex(entry.item)"
                      :count="galleryCount(entry.item)"
                      hide-count
                      boxed
                      @pointerdown.stop
                      @prev="onFreeformCycle(entry.item.id, -1)"
                      @next="onFreeformCycle(entry.item.id, 1)"
                    />
                  </div>
                  <span
                    v-for="corner in freeformCorners"
                    :key="corner"
                    class="stack__free-handle"
                    :class="`stack__free-handle--${corner}`"
                    data-cursor="native"
                    :data-resize="corner === 'tl' || corner === 'br' ? 'nwse' : 'nesw'"
                    @pointerenter="armResizeCursor(corner)"
                    @pointerleave="clearResizeCursor"
                    @pointerdown.stop="onFreeResizeDown($event, entry.item.id, corner)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="showLightbox"
          ref="gridRef"
          class="stack__lightbox"
          :class="{ 'stack__lightbox--settled': lightboxSettled }"
          data-cursor="default"
          data-lenis-prevent
          @pointerdown="onLightboxPointerDown"
          @click.capture="onLightboxClick"
        >
          <div class="stack__lightbox-caption">
            <p class="stack__lightbox-name h6">{{ lightboxActiveTitle }}</p>
            <p
              v-if="lightboxActiveMateriality"
              class="stack__lightbox-meta muted"
            >
              {{ lightboxActiveMateriality }}
            </p>
            <button
              v-if="lightboxActiveItem"
              type="button"
              class="stack__lightbox-remove h6"
              @pointerdown.stop
              @click.stop="onRemoveClick(lightboxActiveItem)"
            >
              Remove
            </button>
          </div>
          <div
            v-for="copy in lightboxCopies"
            :key="copy.key"
            class="stack__lightbox-item stack__cell"
            :data-lb-rep="copy.rep"
            :data-lb-index="copy.index"
            :data-lb-id="copy.entry.item.id"
          >
            <div class="stack__cell-media">
              <div class="stack__cell-frame">
                <div class="stack__cell-figure">
                  <button
                    type="button"
                    class="stack__cell-hit"
                    data-cursor="default"
                    :aria-label="`Open ${copy.entry.item.title}`"
                    @click="openProduct(copy.entry.item, $event)"
                  >
                    <img
                      v-if="copy.entry.item.imageUrl"
                      :src="copy.entry.item.imageUrl"
                      :alt="copy.entry.item.title"
                      class="stack__cell-image"
                      draggable="false"
                      @load="onFreeImageLoad(copy.entry.item.id, $event)"
                    />
                  </button>
                  <AddButton
                    class="stack__cell-ctrl stack__cell-ctrl--remove"
                    variant="remove"
                    cursor="pointer"
                    :label="`Remove ${copy.entry.item.title}`"
                    @click.stop="onRemoveClick(copy.entry.item)"
                  />
                </div>
              </div>
            </div>
          </div>
          <LightboxEdgeGlass ref="lightboxGlassRef" :enabled="lightboxGlass" />
        </div>

        <!-- Boards cart — same square grid; boards span 1×1 (<1000) or 3×2 (≥1000 / 6-col) -->
        <div
          v-if="showBoardsGrid"
          ref="gridRef"
          class="stack__grid stack__grid--boards"
          :class="{ 'stack__grid--lines': gridLinesVisible }"
          data-cursor="close-label"
          data-lenis-prevent
          @click="onCartDeadClick"
        >
          <div
            ref="gridTrackRef"
            class="stack__grid-track"
            :class="gridTrackClass"
            :style="gridStyle"
          >
          <div
            v-for="(entry, index) in boardsGridEntries"
            :key="entry.kind === 'undo' ? `undo-${entry.key}` : entry.board.id"
            class="stack__cell stack__cell--board"
            :class="[
              boardCellClass(entry),
              {
                'stack__cell--board-landing':
                  entry.kind === 'board' &&
                  entry.board.id === landingBoardId,
              },
            ]"
            :style="[
              boardCellStyle,
              softEnter ? softEnterStyle(index) : undefined,
            ]"
          >
            <div
              v-if="entry.kind === 'undo'"
              class="stack__cell-media stack__cell-media--undo"
            >
              <div class="stack__cell-frame stack__cell-frame--board">
                <button
                  type="button"
                  class="stack__undo interface"
                  data-cursor="default"
                  @click="onUndoBoardClick(entry.key, entry.board)"
                >
                  Undo
                </button>
              </div>
            </div>
            <div
              v-else
              class="stack__cell-media"
              :data-stack-id="boardFlipId(entry.board.id)"
              :data-flip-id="
                flipSurface === 'cells'
                  ? boardFlipId(entry.board.id)
                  : undefined
              "
            >
              <div class="stack__cell-frame stack__cell-frame--board">
                <div
                  class="stack__cell-figure stack__cell-figure--board"
                  data-cursor="default"
                  :class="{
                    'stack__cell-figure--board-empty':
                      !entry.board.placements.length &&
                      !entry.board.strokes.length,
                  }"
                  :style="{
                    '--board-aspect': entry.board.previewAspect || 16 / 9,
                  }"
                >
                  <button
                    type="button"
                    class="stack__board-hit"
                    :aria-label="`Open ${entry.board.name}`"
                    @click="openSavedBoard(entry.board.id)"
                  >
                    <img
                      v-if="entry.board.preview"
                      :src="entry.board.preview"
                      :alt="`${entry.board.name} preview`"
                      class="stack__board-preview"
                    />
                    <span v-else class="stack__board-placeholder interface"
                      >Empty board</span
                    >
                  </button>
                  <div class="stack__board-actions" aria-label="Board actions">
                    <button
                      type="button"
                      class="stack__board-action"
                      :aria-label="`Edit ${entry.board.name}`"
                      @click.stop="openSavedBoard(entry.board.id)"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M12 20h9" />
                        <path
                          d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
                        />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="stack__board-action"
                      :aria-label="`Delete ${entry.board.name}`"
                      @click.stop="onRemoveBoardClick(entry.board)"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path
                          d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                        />
                        <path d="M10 11v6M14 11v6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="stack__board-action"
                      :aria-label="`Send ${entry.board.name} as enquiry`"
                      @click.stop="sendBoardEnquiry(entry.board)"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M22 2 11 13" />
                        <path d="M22 2 15 22l-4-9-9-4Z" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>

      <!--
        Teleport to body so toolbox isn’t trapped under the boards rail sibling
        (.stack stacking context can’t outrank Flip flyers at z-index 290).
      -->
      <Teleport to="body">
      <!-- Boards cart — side panel (unchanged) -->
      <aside
        v-if="panelTab === 'boards'"
        class="stack__controls"
        :class="{ 'stack__controls--visible': controlsVisible }"
        aria-label="Board actions"
      >
        <div class="stack__controls-head">
          <p class="stack__title">Boards</p>
          <button
            type="button"
            class="stack__close"
            aria-label="Close boards"
            @click="requestClose"
          >
            <span class="stack__close-icon" aria-hidden="true" />
          </button>
        </div>
        <p class="stack__count interface">{{ boardsCountLabel }}</p>
        <button type="button" class="btn btn--filled" @click="onCreateBoardInCart">
          Create Board
        </button>
      </aside>

      <!-- Selection cart — top toolbar + bottom enquiry -->
      <template v-else>
        <header
          class="stack__toolbar"
          :class="{
            'stack__toolbar--visible': controlsVisible,
            'stack__toolbar--lines': showOrderGrid && gridLinesVisible,
            'stack__toolbar--freeform': cartIsFreeform,
          }"
          aria-label="Selection actions"
        >
          <button
            type="button"
            class="stack__close"
            aria-label="Close selection"
            @click="requestClose"
          >
            <span class="stack__close-icon" aria-hidden="true" />
          </button>

          <div ref="selectionMenuRef" class="stack__toolbar-center">
            <div class="stack__title-wrap">
              <p
                ref="titleInput"
                class="stack__title"
                :contenteditable="isEditing"
                :role="isEditing ? 'textbox' : undefined"
                :aria-label="isEditing ? 'Selection name' : undefined"
                @click="!isEditing && startEdit()"
                @keydown.enter.prevent="saveName"
                @keydown.esc.prevent="cancelEdit"
                @blur="saveName"
              >
                {{ activeMoodboard?.name || 'My Selection' }}
              </p>
              <button
                type="button"
                class="stack__title-caret"
                aria-label="Switch selection"
                :aria-expanded="selectionMenuOpen"
                @click.stop="toggleSelectionMenu"
              >
                <span class="stack__title-caret-icon" aria-hidden="true" />
              </button>
            </div>
            <div
              v-if="selectionMenuOpen"
              class="stack__selection-menu"
              role="listbox"
              aria-label="Selections"
            >
              <button
                v-for="board in moodboards"
                :key="board.id"
                type="button"
                class="stack__selection-option interface"
                role="option"
                :aria-selected="board.id === activeMoodboardId"
                :class="{
                  'stack__selection-option--active': board.id === activeMoodboardId,
                }"
                @click="onPickSelection(board.id)"
              >
                {{ board.name }}
              </button>
              <button
                type="button"
                class="stack__selection-option stack__selection-option--new interface"
                @click="onNewSelection"
              >
                New Selection +
              </button>
              <button
                type="button"
                class="stack__selection-option stack__selection-option--edit interface"
                @click="startEdit"
              >
                Rename
              </button>
              <button
                type="button"
                class="stack__selection-option stack__selection-option--edit interface"
                :disabled="!bulkClearPending && !items.length"
                @click="bulkClearPending ? onUndoBulkClear() : onRemoveAll()"
              >
                {{ bulkClearPending ? 'Undo' : 'Remove all' }}
              </button>
              <button
                type="button"
                class="stack__selection-option stack__selection-option--danger interface"
                :disabled="bulkBusy"
                @click="selectionMenuOpen = false; confirmingDelete = true"
              >
                Delete selection
              </button>
            </div>
          </div>

          <div class="stack__toolbar-actions">
            <button
              type="button"
              class="stack__toolbar-create stack__toolbar-create--close interface"
              data-cursor="default"
              @click="requestClose"
            >
              Close
            </button>
          </div>
        </header>

        <div class="stack__dock">
        <button
          v-if="cartIsFreeform"
          type="button"
          class="stack__tidy-global interface"
          :class="{ 'stack__tidy-global--visible': controlsVisible && !enquiryFormOpen }"
          data-cursor="default"
          :disabled="!freeformEntries.length"
          @click="tidyFreeform"
        >
          Tidy
        </button>
        <SlidingPill
          v-if="!narrowCart"
          class="stack__view-toggle"
          :class="{ 'stack__view-toggle--visible': controlsVisible && !enquiryFormOpen }"
          label="Selection layout"
          :options="cartLayoutOptions"
          :model-value="cartView"
          @update:model-value="setCartView($event as CartLayout)"
        />
        <div
          class="stack__corner"
          :class="{ 'stack__corner--visible': controlsVisible && !enquiryFormOpen }"
        >
          <button
            v-if="(cartIsFreeform || showLightbox) && latestPendingRemoval"
            type="button"
            class="stack__undo-global interface"
            aria-label="Undo"
            @click="onGlobalUndo"
          >
            <span class="stack__undo-global-label">Undo</span>
            <svg
              class="stack__undo-global-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path d="M19 12H6" />
              <path d="M11 7l-5 5 5 5" />
            </svg>
          </button>
          <SlidingPill
            v-if="showLightbox"
            class="stack__glass-toggle"
            label="Edge glass"
            :options="lightboxGlassOptions"
            :model-value="lightboxGlass ? 'on' : 'off'"
            @update:model-value="lightboxGlass = $event === 'on'"
          />
          <div class="stack__upload">
            <label
              v-if="!narrowCart"
              class="stack__upload-global interface"
              data-cursor="default"
              aria-label="Upload"
            >
              <input
                type="file"
                class="stack__upload-input"
                accept="image/*"
                multiple
                @change="onCartUpload"
              />
              <span>Upload</span>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                <path d="M12 16V5" />
                <path d="M8 9l4-4 4 4" />
                <path d="M5 19h14" />
              </svg>
            </label>
          </div>
        </div>
        </div>
        <button
          type="button"
          class="stack__enquiry interface"
          :class="{ 'stack__enquiry--visible': enquiryVisible && !enquiryFormOpen }"
          :disabled="!items.length"
          data-cursor="default"
          @click="sendEnquiry"
        >
          Send as enquiry
        </button>
      </template>

      <div
        v-if="confirmingDelete"
        class="stack__confirm"
        role="dialog"
        aria-modal="true"
        aria-label="Delete selection"
      >
        <div class="stack__confirm-box">
          <p class="stack__confirm-title interface">Delete this selection?</p>
          <p class="stack__confirm-text">
            “{{ activeMoodboard?.name || 'My Selection' }}” and its
            {{ items.length }}
            {{ items.length === 1 ? 'item' : 'items' }}
            will be permanently removed.
          </p>
          <div class="stack__confirm-actions">
            <button type="button" class="btn" @click="confirmingDelete = false">
              Cancel
            </button>
            <button type="button" class="btn btn--filled" @click="onDeleteSelection">
              Delete
            </button>
          </div>
        </div>
      </div>
      </Teleport>
    </div>

    <!--
      Sibling of .stack (not inside it) so PDP (320) can cover boards while the
      selection rail still rises above the overlay for fly-to-stack.
    -->
    <div
      v-if="showBoardsRail && boardsPileCards.length"
      class="stack__boards-rail"
      :class="{
        'stack__boards-rail--cart': stagePresent && panelTab === 'boards',
        'stack__boards-rail--flipping':
          isFlipping && stagePresent && panelTab === 'boards',
        'stack__boards-rail--cells-ready':
          cellsReady && stagePresent && panelTab === 'boards',
      }"
      :style="stackCssVars"
    >
      <div class="stack__pile-wrap stack__pile-wrap--board">
        <button
          ref="boardsPileRef"
          type="button"
          class="stack__pile stack__pile--board"
          :class="{ 'stack__pile--fanned': boardsPileFanned }"
          :aria-label="`Open boards, ${boardsPileCards.length}`"
          @click="onBoardsPileClick"
          @mouseenter="onBoardsPileEnter"
          @mouseleave="onBoardsPileLeave"
        >
          <span
            v-for="board in boardsPileCards"
            :key="board.id"
            class="stack__pile-card stack__pile-card--fan stack__pile-card--board"
            :data-flip-id="
              flipSurface === 'pile' ? boardFlipId(board.id) : undefined
            "
            :style="boardStackCardStyle(board.id)"
          >
            <span
              class="stack__pile-board-face"
              :class="{ 'stack__pile-board-face--empty': !board.preview }"
              :style="{
                '--board-aspect':
                  board.previewAspect && board.previewAspect > 0
                    ? board.previewAspect
                    : 16 / 9,
              }"
            >
              <img
                v-if="board.preview"
                :src="board.preview"
                :alt="`${board.name} preview`"
                class="stack__pile-image stack__pile-image--board"
                draggable="false"
              />
            </span>
          </span>
        </button>
        <p
          class="stack__boards-label "
          :class="{ 'stack__boards-label--visible': showBoardsLabel }"
          aria-hidden="true"
        >
          My Boards
        </p>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import gsap from 'gsap'
import { Flip } from 'gsap/Flip'
import Lenis from 'lenis'
import type { BucketItem, SelectionEntry } from '~/composables/useBucket'
import {
  productIdFromBucketId,
  hideCycleControl,
  fadeCycleControlBack,
  clearCycleControl,
  FLY_RETURN_FADE_MS,
} from '~/composables/useBucket'
import type { SavedBoard, SelectionBoardEntry } from '~/composables/useBoards'
import { uniqueImageUrls } from '~/composables/productImages'
import { imageAssetKey, prefetchImage } from '~/composables/useSanityImage'
import { findProductBySlug } from '~/composables/useProductCatalog'
import { isInstantProductOverlay } from '~/composables/useProductOverlay'

type CellPhase = 'scale-out' | 'scale-in' | 'scaled-in' | 'undo-ready' | 'undo-leaving'

const {
  items,
  moodboards,
  selectionEntries,
  activePendingRemovals,
  count,
  isOpen,
  panelTab,
  isMoodboard,
  activeMoodboard,
  activeMoodboardId,
  dismissDrawer,
  registerAnimatedClose,
  registerAnimatedOpen,
  registerSelectionStackHover,
  registerSelectionSwitch,
  openDrawer,
  openMoodboard,
  createMoodboard,
  deleteMoodboard,
  setActiveMoodboard,
  renameMoodboard,
  removeItem,
  removeItems,
  undoRemove,
  undoAllRemovals,
  undoBulkClear,
  clearPendingRemovals,
  cloneItem,
  cycleItemImage,
  setItemImageIndex,
  pendingFly,
  consumePendingFly,
  notePileFly,
  parkSelectionItem,
  restoreParkedSelectionItem,
  parkedSelectionItems,
  addItemToMoodboard,
  moodboardSurfaceReady,
  registerMoodboardRestack,
  registerMoodboardReturnToColumn,
  registerMoodboardCloseReturn,
  registerMoodboardCloseToBoards,
  registerMoodboardStackExit,
  requestMoodboardStagedReveal,
  requestMoodboardChromeEnter,
  consumeMoodboardEnterSelection,
} = useBucket()
const { reset: resetMoodboard, addImage, loadBoard } = useMoodboard()
const {
  createBoard,
  boards,
  boardsCartEntries,
  clearPendingBoardRemovals,
  deleteBoardsForSelection,
  softRemoveBoard,
  undoBoardRemove,
  setActiveBoard,
  activeBoardId,
} = useBoards()
const { openFromBucket, openFromMoodboard, isOpen: enquiryFormOpen } = useEnquiryForm()
const {
  open,
  returnImage,
  isOpen: productOverlayOpen,
  closeVeilActive: pdpCloseVeilActive,
  archiveScatterCovering,
} = useProductOverlay()
const { fetchProduct } = useProductCatalog()

const gridRef = ref<HTMLElement | null>(null)
const gridTrackRef = ref<HTMLElement | null>(null)
/** Active board pile — used for Flip / fly-to landing */
const pileRef = ref<HTMLElement | null>(null)
const pileEls = ref<Record<string, HTMLElement | null>>({})
const pileWrapEls = ref<Record<string, HTMLElement | null>>({})
const columnEls = ref<Record<string, HTMLElement | null>>({})
const createSlotRef = ref<HTMLElement | null>(null)
const railRef = ref<HTMLElement | null>(null)
const railHot = ref(false)
/** Fixed column geometry keyed by board id (viewport coords). */
const columnLayouts = ref<
  Record<string, { left: number; width: number; top: number; height: number }>
>({})
/** Column mounted but thumbs hidden until flyers are placed. */
const preparingBoardId = ref<string | null>(null)
const pileFannedId = ref<string | null>(null)
const expandedBoardIds = ref<string[]>([])
/** Column thumb id reserved (hidden) while a board item Flips back in. */
const columnReturningId = ref<string | null>(null)
const titleInput = ref<HTMLElement | null>(null)
const selectionMenuRef = ref<HTMLElement | null>(null)
const selectionMenuOpen = ref(false)
const isEditing = ref(false)
const pileAnchor = ref<DOMRect | null>(null)
/** Item ids mid fly-in — hidden from the pile until the flyer lands. */
const arrivingIds = ref<string[]>([])
const isFlipping = ref(false)
const NARROW_CART_MQ = '(max-width: 767px)'
const narrowCart = ref(
  import.meta.client ? window.matchMedia(NARROW_CART_MQ).matches : false,
)
/** Stage DOM mounted (grid stays until fade-out finishes). */
const stagePresent = ref(false)
/** Shared with AppHeader — stay hidden until the stage has finished closing. */
const stackCoversPage = useState('bucket-stack-covers-page', () => false)
const syncStackCover = (covers: boolean) => {
  stackCoversPage.value = covers
  if (!import.meta.client) return
  document.documentElement.classList.toggle('bucket-stack-open', covers)
}
/** CSS fade class — toggled after mount / before unmount so opacity can transition. */
const stageVisible = ref(false)
/** Boards cart painted under composer cream — stack sits below moodboard z-index. */
const boardsCartRevealing = ref(false)
/** Board cells start hidden; active board lands via Flip, then peers fade in. */
const boardsGridIntro = ref(false)
const boardsLanded = ref(false)
/** Instant opacity (close mount / flyer handoff) vs animated fade (open outro). */
const boardsGridHandoff = ref(false)
const landingBoardId = ref<string | null>(null)
/** Selection rail fading / sliding out before boards cart reveal. */
const railExiting = ref(false)
/** Boards → Board: keep selection as a pile (no auto column open). */
const skipMoodboardAutoDisperse = ref(false)
/** Grid borders — shown only after items land (open), hidden before they leave (close). */
const gridLinesVisible = ref(false)
/** Controls fade independently — out earlier than the backdrop on close. */
const controlsVisible = ref(false)
/** Selection enquiry bar — rises after items finish dispersing into the grid. */
const enquiryVisible = ref(false)
/** Stack thumbs hidden while their clones fly into / out of the enquiry form. */
const enquiryParked = ref(false)
watch(enquiryParked, () => {
  nextTick(() => lightboxGlassRef.value?.paint())
})
/** Which surface currently owns data-flip-id (never both). */
const flipSurface = ref<'pile' | 'cells'>('pile')
/** Keep pile mounted during open Flip so cards can fly free (not clipped by cells). */
const keepPileForFlip = ref(false)
/** Hover fan — locked through open so Flip.fit starts from fanned positions. */
const pileFanned = ref(false)
/** Open selection laid out as a bottom row instead of the cart grid. */
const spreadBoardId = ref<string | null>(null)
/** Skip the row fan when the full-page cart is about to take over. */
const cartOpening = ref(false)
/** Fan-out / line-up flight — kills the pile card’s CSS transform tween. */
const spreadingBoardId = ref<string | null>(null)

const onSpreadWheel = (event: WheelEvent) => {
  const el = event.currentTarget
  if (!(el instanceof HTMLElement) || !el.classList.contains('stack__pile--spread')) return
  const scroller = el.querySelector<HTMLElement>('.stack__pile-fan') || el
  if (scroller.scrollWidth <= scroller.clientWidth + 1) return
  const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
  event.preventDefault()
  event.stopPropagation()
  scroller.scrollLeft += delta
}

const pinSpreadStart = async (id: string) => {
  for (let i = 0; i < 10; i++) {
    await wait(40)
    if (spreadBoardId.value !== id) return
    const pile = pileEls.value[id]
    if (!pile || pile.dataset.spreadPinned === '1') return
    const fan = pile.querySelector<HTMLElement>('.stack__pile-fan')
    ;(fan || pile).scrollLeft = 0
    pile.dataset.spreadPinned = '1'
    return
  }
}

const SPREAD_CARD_CLEAR =
  'transform,x,y,xPercent,yPercent,rotation,scale,scaleX,scaleY,top,left,right,bottom,width,height,maxWidth,maxHeight,position,zIndex,margin,marginLeft,marginRight'

type DockSpring = { value: number; velocity: number }

let dockRaf = 0
let dockPointer: { x: number; y: number } | null = null
let dockPile: HTMLElement | null = null
let spreadFlipTween: gsap.core.Timeline | null = null
let spreadAnimToken = 0
const dockSprings = new Map<HTMLElement, DockSpring>()

const spreadCardsOf = (pile: HTMLElement) =>
  [...pile.querySelectorAll<HTMLElement>('.stack__pile-card')]

const dockMetrics = (pile: HTMLElement) => {
  const cs = getComputedStyle(pile)
  const num = (name: string, fallback: number) => {
    const value = Number.parseFloat(cs.getPropertyValue(name))
    return Number.isFinite(value) ? value : fallback
  }
  return {
    base: num('--dock-base', 30),
    max: num('--dock-max', 148),
    reach: num('--dock-reach', 86),
  }
}

/** Cosine falloff — hovered thumb full size, neighbours ease back to the row. */
const dockSizeFor = (distance: number, base: number, max: number, reach: number) => {
  if (distance >= reach) return base
  const influence = Math.cos((distance / reach) * Math.PI * 0.5) ** 2
  return base + (max - base) * influence
}

const stepDockSpring = (spring: DockSpring, target: number) => {
  const next = spring.value + (target - spring.value) * 0.38
  if (Math.abs(next - target) < 0.012) {
    spring.value = target
    spring.velocity = 0
  } else {
    spring.value = next
    spring.velocity = 1
  }
  return spring.value
}

const clearSpreadCardProps = (pile: HTMLElement) => {
  const cards = spreadCardsOf(pile)
  if (!cards.length) return
  gsap.set(cards, { clearProps: SPREAD_CARD_CLEAR })
  cards.forEach((card) => dockSprings.delete(card))
}

const stopDockLoop = () => {
  if (dockRaf) cancelAnimationFrame(dockRaf)
  dockRaf = 0
}

const unbindDock = () => {
  stopDockLoop()
  dockPointer = null
  if (import.meta.client) {
    window.removeEventListener('pointermove', onDockPointerMove)
  }
  dockPile = null
  dockSprings.clear()
}

const spreadFanOf = (pile: HTMLElement) =>
  pile.querySelector<HTMLElement>('.stack__pile-fan') || pile

const applyDock = (pile: HTMLElement) => {
  const { base, max, reach } = dockMetrics(pile)
  const fan = spreadFanOf(pile)
  const fanRect = fan.getBoundingClientRect()
  const pointer = dockPointer
  const localX =
    pointer == null ? null : pointer.x - fanRect.left + fan.scrollLeft
  const near =
    pointer != null &&
    localX != null &&
    pointer.x >= fanRect.left - 80 &&
    pointer.x <= fanRect.right + 80 &&
    pointer.y >= fanRect.bottom - 280 &&
    pointer.y <= fanRect.bottom + 28
  const activeX = near ? localX : null
  let moving = false

  const cards = spreadCardsOf(pile).sort((a, b) => a.offsetLeft - b.offsetLeft)
  cards.forEach((card, index) => {
    const center = card.offsetLeft + card.offsetWidth / 2
    const distance =
      activeX == null ? Number.POSITIVE_INFINITY : Math.abs(activeX - center)
    const target = dockSizeFor(distance, base, max, reach) / base
    const spring = dockSprings.get(card) ?? { value: 1, velocity: 0 }
    const next = stepDockSpring(spring, target)
    dockSprings.set(card, spring)

    const idle = activeX == null && Math.abs(next - 1) < 0.02 && spring.velocity === 0
    if (idle) {
      card.style.transform = ''
      card.style.transformOrigin = ''
      card.style.zIndex = ''
      dockSprings.delete(card)
      return
    }
    if (spring.velocity !== 0) moving = true
    const edge =
      index === 0 ? 'left bottom' : index === cards.length - 1 ? 'right bottom' : 'center bottom'
    card.style.transformOrigin = edge
    card.style.transform = `scale(${next})`
    card.style.zIndex = String(20 + Math.round(next * 100))
  })

  return moving
}

const runDockLoop = () => {
  if (dockRaf || !dockPile) return
  const tick = () => {
    const pile = dockPile
    if (!pile || spreadBoardId.value == null) {
      dockRaf = 0
      return
    }
    const moving = applyDock(pile)
    if (!moving) {
      dockRaf = 0
      return
    }
    dockRaf = requestAnimationFrame(tick)
  }
  dockRaf = requestAnimationFrame(tick)
}

function onDockPointerMove(event: PointerEvent) {
  if (spreadingBoardId.value || !dockPile) return
  dockPointer = { x: event.clientX, y: event.clientY }
  runDockLoop()
}

const bindDock = (pile: HTMLElement) => {
  if (dockPile === pile) return
  unbindDock()
  dockPile = pile
  window.addEventListener('pointermove', onDockPointerMove)
}

watch(spreadBoardId, async (id, prev) => {
  if (!import.meta.client) return
  const token = ++spreadAnimToken
  const pileId = id || prev || null
  unbindDock()
  spreadFlipTween?.kill()
  spreadFlipTween = null

  const pile = pileId ? pileEls.value[pileId] : null
  if (!pile) {
    spreadingBoardId.value = null
    if (id) void pinSpreadStart(id)
    return
  }

  const cards = spreadCardsOf(pile)
  const state = cards.length ? Flip.getState(cards) : null
  const ordered = [...cards].sort(
    (a, b) => Number(a.style.order) - Number(b.style.order),
  )
  spreadingBoardId.value = pileId
  if (id) delete pile.dataset.spreadPinned

  await nextTick()
  if (token !== spreadAnimToken) return

  gsap.killTweensOf(spreadCardsOf(pile))
  clearSpreadCardProps(pile)
  if (cartOpening.value) {
    spreadingBoardId.value = null
    return
  }
  if (id) bindDock(pile)

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!state || !ordered.length || reduce) {
    spreadingBoardId.value = null
    if (id) {
      void pinSpreadStart(id)
      runDockLoop()
    }
    return
  }

  spreadFlipTween = Flip.from(state, {
    targets: ordered,
    absolute: true,
    duration: 0.52,
    stagger: 0.03,
    ease: 'power3.out',
    scale: true,
    prune: true,
    onComplete: () => {
      if (token !== spreadAnimToken) return
      clearSpreadCardProps(pile)
      spreadingBoardId.value = null
      spreadFlipTween = null
      if (id && spreadBoardId.value === id) {
        void pinSpreadStart(id)
        runDockLoop()
      }
    },
  })
})
/** Tip / count visibility — hides on open click, returns with close backdrop. */
const pileCountVisible = ref(true)
/** Square track size from grid width / cols — keeps cells square without overlap. */
const cellSizePx = ref(0)
/** Cell images ready (after Flip or soft-enter). Hidden during backdrop-only phase. */
const cellsReady = ref(false)
/** CSS cell fade — only for non-Flip opens (e.g. header). Avoids post-Flip flash. */
const softEnter = ref(false)
/** Per-cell remove/undo animation phase (keyed by item id or undo key). */
const cellPhase = ref<Record<string, CellPhase>>({})
/** Uploads pinned to the end of the ordered grid for this visit. */
const gridTailIds = ref<string[]>([])
/** New grid cell: borders start clear, then fade to the grid line. */
const linePhase = ref<Record<string, 'in' | 'on'>>({})
const confirmingDelete = ref(false)

const BACKDROP_OPEN_MS = 350
const BACKDROP_CLOSE_MS = 800
const GRID_LINES_MS = 320
const ONBOARD_HIDE_MS = 160
const CONTROLS_FADE_IN_DELAY_MS = 400
const CONTROLS_FADE_OUT_DELAY_MS = 100
const pdpFocusItemId = ref<string | null>(null)
/**
 * PDP launched from a cart cell — the stage must stay *under* the overlay so the
 * flyer reads as lifting out of the cart. Opening a selection while a PDP is
 * already up is the opposite case and has to outrank it instead. Latched rather
 * than derived from pdpFocusItemId because that clears before the close veil ends.
 */
const pdpOpenedFromCart = ref(false)
/** Keep the corner pile above homecoming grid tiles after the PDP unmounts. */
const pdpPileHold = ref(false)
let pdpPileHoldGen = 0
const FLIP_DURATION = 0.95
const FLIP_STAGGER = 0.075
/** Must mirror --stack-cell-pad in this component’s CSS (pile and grid share it) */
const STACK_CELL_PAD_PCT = 17
const STACK_CELL_PAD = `${STACK_CELL_PAD_PCT}%`
const CELL_SCALE_MS = 280
const UNDO_FADE_MS = 220
/** Matches the grid border-color transition. */
const GRID_LINE_MS = 320
/** Pause after scale-out before Undo appears */
const UNDO_ENTER_DELAY_MS = 350
/** Fixed column count — cell = pile = viewport / cols, square */
/** Cart grid columns by viewport (selections). */
const stackColsForWidth = (width: number) => {
  if (width >= 1920) return 7
  if (width >= 1600) return 6
  if (width >= 1440) return 5
  if (width >= 1200) return 4
  if (width >= 660) return 3
  return 2
}

/** Boards cart: 1-col mobile, 6-col from 1000px (boards span 3×2). */
const boardsGridColsForWidth = (width: number) => (width >= 1000 ? 6 : 1)

const stackCols = ref(6)

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const waitFrames = (n = 2) =>
  new Promise<void>((resolve) => {
    const step = (left: number) => {
      if (left <= 0) {
        resolve()
        return
      }
      requestAnimationFrame(() => step(left - 1))
    }
    step(n)
  })

const setCellPhase = (key: string, phase: CellPhase) => {
  cellPhase.value = { ...cellPhase.value, [key]: phase }
}

const clearCellPhase = (key: string) => {
  const { [key]: _, ...rest } = cellPhase.value
  cellPhase.value = rest
}

const clearAllCellPhases = () => {
  cellPhase.value = {}
}

const setLinePhase = (id: string, phase: 'in' | 'on') => {
  linePhase.value = { ...linePhase.value, [id]: phase }
}

const clearLinePhase = (id: string) => {
  if (!(id in linePhase.value)) return
  const next = { ...linePhase.value }
  delete next[id]
  linePhase.value = next
}

const cellClass = (entry: SelectionEntry) => {
  if (entry.kind === 'undo') {
    const phase = cellPhase.value[entry.key]
    return {
      'stack__cell--undo': true,
      'stack__cell--undo-ready': phase === 'undo-ready',
      'stack__cell--undo-leaving': phase === 'undo-leaving',
    }
  }
  const phase = cellPhase.value[entry.item.id]
  const lines = linePhase.value[entry.item.id]
  return {
    'stack__cell--scale-out': phase === 'scale-out',
    'stack__cell--scale-in': phase === 'scale-in',
    'stack__cell--scaled-in': phase === 'scaled-in',
    'stack__cell--line-in': lines === 'in' || lines === 'on',
    'stack__cell--line-on': lines === 'on',
    'stack__cell--pdp-focus': pdpFocusItemId.value === entry.item.id,
  }
}

const bulkBusy = ref(false)

const countLabel = computed(() => {
  const n = count.value
  return `${n} ${n === 1 ? 'item' : 'items'} in this selection`
})

const onRemoveClick = async (item: BucketItem) => {
  const id = item.id
  if (cellPhase.value[id] || !activeMoodboardId.value || bulkBusy.value) return
  if (freeformHandleId.value === id) freeformHandleId.value = null
  const undoKey = `${activeMoodboardId.value}::${id}`
  // Lightbox and the mobile list keep the row; skip the square scale-out.
  if (!showLightbox.value && !showListCart.value) {
    setCellPhase(id, 'scale-out')
    await wait(CELL_SCALE_MS)
    if (cellPhase.value[id] !== 'scale-out') return
  }
  removeItem(id, cartIsFreeform.value ? 'freeform' : 'order')
  clearCellPhase(id)
  await nextTick()
  await waitFrames(2)
  if (!selectionEntries.value.some((e) => e.kind === 'undo' && e.key === undoKey)) return
  if (showListCart.value) {
    setCellPhase(undoKey, 'undo-ready')
    return
  }
  await wait(UNDO_ENTER_DELAY_MS)
  if (!selectionEntries.value.some((e) => e.kind === 'undo' && e.key === undoKey)) return
  setCellPhase(undoKey, 'undo-ready')
}

const onUndoClick = async (key: string, item: BucketItem) => {
  const phase = cellPhase.value[key]
  if (
    bulkBusy.value ||
    phase === 'undo-leaving' ||
    phase === 'scale-in' ||
    phase === 'scaled-in'
  ) {
    return
  }
  setCellPhase(key, 'undo-leaving')
  await wait(UNDO_FADE_MS)
  if (cellPhase.value[key] !== 'undo-leaving') return
  undoRemove(key)
  clearCellPhase(key)
  const id = item.id
  setCellPhase(id, 'scale-in')
  await nextTick()
  await waitFrames(2)
  if (cellPhase.value[id] !== 'scale-in') return
  setCellPhase(id, 'scaled-in')
  await wait(CELL_SCALE_MS)
  if (cellPhase.value[id] === 'scaled-in') clearCellPhase(id)
}

const latestPendingRemoval = computed(() => {
  const list = activePendingRemovals.value.filter((entry) => entry.surface !== 'all')
  if (!list.length) return null
  return list.reduce((latest, entry) => (entry.seq > latest.seq ? entry : latest))
})

const onGlobalUndo = () => {
  const pending = latestPendingRemoval.value
  if (!pending) return
  void onUndoClick(pending.key, pending.item)
}

const UPLOAD_MAX_EDGE = 1600

const fileToCartImage = (file: File) =>
  new Promise<{ url: string; aspect: number; title: string }>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const aspect = img.naturalWidth / img.naturalHeight || 1
      const scale = Math.min(1, UPLOAD_MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight, 1))
      const width = Math.max(1, Math.round(img.naturalWidth * scale))
      const height = Math.max(1, Math.round(img.naturalHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        URL.revokeObjectURL(objectUrl)
        reject(new Error('canvas'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      const url = canvas.toDataURL('image/jpeg', 0.82)
      URL.revokeObjectURL(objectUrl)
      const title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Upload'
      resolve({ url, aspect, title })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('image'))
    }
    img.src = objectUrl
  })

const UPLOAD_ONBOARD_KEY = 'cart-upload-onboarded'
const UPLOAD_ONBOARD_LINES = ['Upload images']
const showUploadOnboarding = ref(false)
const onboardingHiding = ref(false)

const anyOnboardingVisible = () =>
  (freeformTipReady.value && !freeformTipGone.value) ||
  showUploadOnboarding.value

/** Fade tips off before the cart itself starts to leave. */
const hideOnboardingForClose = async () => {
  if (onboardingHiding.value || !anyOnboardingVisible()) return
  onboardingHiding.value = true
  await nextTick()
  await wait(ONBOARD_HIDE_MS)
}

const dismissUploadOnboarding = () => {
  if (!showUploadOnboarding.value) return
  showUploadOnboarding.value = false
  try {
    localStorage.setItem(UPLOAD_ONBOARD_KEY, '1')
  } catch {
    /* private mode */
  }
}

const onCartUpload = async (event: Event) => {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const files = [...(input.files ?? [])]
  input.value = ''
  const boardId = activeMoodboardId.value
  if (!boardId || !files.length) return
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue
    try {
      const { url, aspect, title } = await fileToCartImage(file)
      const id = `upload-${crypto.randomUUID()}`
      noteFreeformAspect(id, aspect)
      const uploaded = {
        id,
        title,
        imageUrl: url,
        itemType: 'Upload',
        imageUrls: [url],
        imageIndex: 0,
      }
      dismissUploadOnboarding()
      if (showLightbox.value) {
        await playLightboxUpload(boardId, uploaded)
        continue
      }
      const inGrid = showOrderGrid.value
      if (inGrid) gridTailIds.value = [...gridTailIds.value, id]
      addItemToMoodboard(boardId, uploaded)
      const reduce =
        import.meta.client &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (inGrid && !reduce) await playGridUploadEnter(id)
    } catch {
      /* skip a file that can't be read */
    }
  }
}

/** Empty cell lines fade in at the end of the grid, then the image scales in. */
const playGridUploadEnter = async (id: string) => {
  setLinePhase(id, 'in')
  setCellPhase(id, 'scale-in')
  await nextTick()
  await waitFrames(2)
  revealGridCell(id)
  setLinePhase(id, 'on')
  await wait(GRID_LINE_MS)
  setCellPhase(id, 'scaled-in')
  await wait(CELL_SCALE_MS)
  clearCellPhase(id)
  clearLinePhase(id)
}

const revealGridCell = (id: string) => {
  const root = gridRef.value
  if (!root) return
  const node = root.querySelector(`[data-stack-id="${CSS.escape(id)}"]`)
  const cell = node?.closest('.stack__cell')
  if (!(cell instanceof HTMLElement)) return
  const gridRect = root.getBoundingClientRect()
  const cellRect = cell.getBoundingClientRect()
  const view = gridLenis?.animatedScroll ?? root.scrollTop
  let delta = 0
  if (cellRect.bottom > gridRect.bottom - 8) delta = cellRect.bottom - gridRect.bottom + 8
  else if (cellRect.top < gridRect.top + 8) delta = cellRect.top - gridRect.top - 8
  if (Math.abs(delta) < 1) return
  const dest = Math.max(0, view + delta)
  if (gridLenis) gridLenis.scrollTo(dest, { duration: 0.45 })
  else root.scrollTop = dest
}

const onDeleteSelection = async () => {
  const id = activeMoodboardId.value
  if (!id || bulkBusy.value) return
  confirmingDelete.value = false
  bulkBusy.value = true
  try {
    // Drop undo slots immediately — no undo after deleting the selection
    clearPendingRemovals(id)
    controlsVisible.value = false
    enquiryVisible.value = false
    selectionMenuOpen.value = false
    await nextTick()

    // Zoom every item out (same scale-out as remove, without undo)
    const itemIds = items.value.map((item) => item.id)
    for (const itemId of itemIds) setCellPhase(itemId, 'scale-out')
    if (itemIds.length) await wait(CELL_SCALE_MS)

    // Grid + cream backdrop out, then leave the page (don’t open the next selection)
    await fadeGridLinesOut()
    cellsReady.value = false
    await fadeOutStage()
    clearAllCellPhases()

    deleteBoardsForSelection(id)
    railOrderIds.value = railOrderIds.value.filter((entry) => entry !== id)
    expandedBoardIds.value = expandedBoardIds.value.filter((entry) => entry !== id)
    deleteMoodboard(id)
    dismissDrawer()
    await nextTick()
    pileRef.value = pileEls.value[activeMoodboardId.value || ''] || null
    syncRailOrder(true)
    parkInactiveRailBelow()
  } finally {
    bulkBusy.value = false
  }
}

const onRemoveAll = async () => {
  if (bulkBusy.value || !items.value.length || !activeMoodboardId.value) return
  bulkBusy.value = true
  const ids = items.value.map((item) => item.id)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  for (const id of ids) setCellPhase(id, 'scale-out')
  if (!reduce && ids.length) await wait(CELL_SCALE_MS)
  removeItems(ids, 'all')
  for (const id of ids) clearCellPhase(id)
  bulkBusy.value = false
}

const bulkClearPending = computed(() =>
  activePendingRemovals.value.some((pending) => pending.surface === 'all'),
)

const onUndoBulkClear = async () => {
  if (bulkBusy.value || !bulkClearPending.value) return
  bulkBusy.value = true
  const ids = activePendingRemovals.value
    .filter((pending) => pending.surface === 'all')
    .map((pending) => pending.item.id)
  undoBulkClear()
  await nextTick()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    bulkBusy.value = false
    return
  }
  await waitFrames(2)
  for (const id of ids) setCellPhase(id, 'scale-in')
  await waitFrames(2)
  for (const id of ids) setCellPhase(id, 'scaled-in')
  await wait(CELL_SCALE_MS)
  for (const id of ids) {
    if (cellPhase.value[id] === 'scaled-in') clearCellPhase(id)
  }
  bulkBusy.value = false
}

const onUndoAll = async () => {
  if (bulkBusy.value || !activePendingRemovals.value.length) return
  bulkBusy.value = true
  const pendings = activePendingRemovals.value.slice()
  for (const pending of pendings) setCellPhase(pending.key, 'undo-leaving')
  await wait(UNDO_FADE_MS)
  const restoreIds = pendings.map((p) => p.item.id)
  for (const pending of pendings) clearCellPhase(pending.key)
  undoAllRemovals()
  await nextTick()
  for (const id of restoreIds) setCellPhase(id, 'scale-in')
  await waitFrames(2)
  for (const id of restoreIds) setCellPhase(id, 'scaled-in')
  await wait(CELL_SCALE_MS)
  for (const id of restoreIds) {
    if (cellPhase.value[id] === 'scaled-in') clearCellPhase(id)
  }
  bulkBusy.value = false
}

const settledItems = computed(() => {
  // Keep arriving cards in the salt/list so under-card poses don't reshuffle on land.
  // Visibility is handled by .stack__pile-card--arriving (opacity 0).
  const hide = new Set<string>()
  if (pendingFly.value?.itemId) hide.add(pendingFly.value.itemId)
  return items.value.filter((item) => !hide.has(item.id))
})

type StackPileCard = {
  id: string
  imageUrl: string
  title: string
  kind: 'item'
}

/** Pile cards for a selection — products only (boards live in the boards rail). */
const stackPileCards = (selection: { id: string; items: typeof items.value }) => {
  const hide = new Set<string>()
  if (pendingFly.value?.itemId && selection.id === activeMoodboardId.value) {
    hide.add(pendingFly.value.itemId)
  }
  return selection.items
    .filter((item) => !hide.has(item.id))
    .map((item) => ({
      id: item.id,
      imageUrl: item.imageUrl,
      title: item.title,
      kind: 'item' as const,
    }))
    .reverse()
}

/** Kept for restack pose math (items only). */
const boardPilePreview = (board: { id: string; items: typeof items.value }) => {
  const hide = new Set<string>()
  if (pendingFly.value?.itemId && board.id === activeMoodboardId.value) {
    hide.add(pendingFly.value.itemId)
  }
  return board.items.filter((item) => !hide.has(item.id)).slice().reverse()
}

/**
 * Top of pile → top of column (newest first). board.items is prepended on add.
 */
const boardColumnItems = (board: { id: string; items: typeof items.value }) => {
  const hide = new Set(arrivingIds.value)
  if (pendingFly.value?.itemId && board.id === activeMoodboardId.value) {
    hide.add(pendingFly.value.itemId)
  }
  return board.items.filter((item) => !hide.has(item.id))
}

const showRail = computed(
  () =>
    !narrowCart.value &&
    !boardsCartRevealing.value &&
    (keepPileForFlip.value ||
      isMoodboard.value ||
      (!isOpen.value &&
        !stagePresent.value &&
        (moodboards.value.some((b) => b.items.length > 0) ||
          arrivingIds.value.length > 0))),
)

/** New-selection “+” — cart only, never inside the board composer. */
const showCreateSlot = computed(() => showRail.value && !isMoodboard.value)

/** Tips when more than one visible selection is on the rail. */
const showSelectionTips = computed(() => railBoards.value.length > 1)

/** Closed pile uses the plain cursor — no “View My Selection” label. */
const selectionPileCursor = computed(() =>
  !isOpen.value && !stagePresent.value && !isMoodboard.value
    ? 'default'
    : undefined,
)

/**
 * Stable rail display order. Active is first at rest; only re-synced after
 * collapse so selecting another stack can animate into the corner first.
 */
const railOrderIds = ref<string[]>([])

const syncRailOrder = (preferActiveFirst = true) => {
  const source = isMoodboard.value
    ? moodboards.value.filter((board) => board.items.length > 0)
    : moodboards.value
  if (!source.length) {
    railOrderIds.value = []
    return
  }
  if (source.length === 1 || !preferActiveFirst) {
    railOrderIds.value = source.map((board) => board.id)
    return
  }
  const activeId = activeMoodboardId.value
  const active = source.find((board) => board.id === activeId) || source[0]!
  const rest = source.filter((board) => board.id !== active.id).map((board) => board.id)
  const prevRest = railOrderIds.value.filter((id) => id !== active.id && rest.includes(id))
  const missing = rest.filter((id) => !prevRest.includes(id))
  railOrderIds.value = [active.id, ...prevRest, ...missing]
}

/**
 * Rail list. In the board composer: non-empty selections only (no empties).
 * Otherwise: full selection list for the cart rail.
 */
const railBoards = computed(() => {
  const source = isMoodboard.value
    ? moodboards.value.filter((board) => board.items.length > 0)
    : moodboards.value
  const byId = new Map(source.map((board) => [board.id, board]))
  if (!railOrderIds.value.length) {
    const activeId = activeMoodboardId.value
    const active = source.find((board) => board.id === activeId) || source[0]
    if (!active) return []
    return [active, ...source.filter((board) => board.id !== active.id)]
  }
  const ordered = railOrderIds.value
    .map((id) => byId.get(id))
    .filter((board): board is (typeof moodboards.value)[number] => !!board)
  for (const board of source) {
    if (!ordered.some((entry) => entry.id === board.id)) ordered.push(board)
  }
  return ordered
})

/** Multi-selection hover reveal — other stacks rise from below. */
const railExpanded = ref(false)
const createPlusReady = ref(false)
let railAnimToken = 0

const createPlusVisible = computed(() => false)

const railCellSize = () => {
  const active = pileWrapEls.value[activeMoodboardId.value || '']
  if (!active) return cellSizePx.value || 0
  if (active.classList.contains('stack__pile-wrap--spread')) {
    const card = active.querySelector<HTMLElement>('.stack__pile-card')
    return card?.offsetWidth || cellSizePx.value || 0
  }
  return active.offsetWidth || cellSizePx.value || 0
}

const parkInactiveRailBelow = () => {
  if (!import.meta.client || railBoards.value.length <= 1) return
  const activeId = activeMoodboardId.value
  for (const board of railBoards.value) {
    if (board.id === activeId) continue
    const el = pileWrapEls.value[board.id]
    if (!el) continue
    gsap.killTweensOf(el)
    gsap.set(el, {
      yPercent: 110,
      height: 0,
      minHeight: 0,
      overflow: 'hidden',
    })
  }
  const create = createSlotRef.value
  if (create) {
    gsap.killTweensOf(create)
    gsap.set(create, { opacity: 0, height: 0, overflow: 'hidden' })
  }
  createPlusReady.value = false
}

const expandRail = async () => {
  if (!import.meta.client) return
  if (railBoards.value.length <= 1 || railExpanded.value) return
  if (isOpen.value || stagePresent.value || isFlipping.value) return
  const token = ++railAnimToken
  railExpanded.value = true
  railHot.value = true
  createPlusReady.value = false

  const activeId = activeMoodboardId.value
  const rising = railBoards.value
    .filter((board) => board.id !== activeId)
    .map((board) => pileWrapEls.value[board.id])
    .filter((el): el is HTMLElement => !!el)

  const cell = railCellSize() || rising[0]?.scrollWidth || 120
  const riseStagger = 0.05
  const riseDuration = 0.4

  for (const el of rising) {
    gsap.killTweensOf(el)
    gsap.set(el, {
      height: cell,
      minHeight: cell,
      overflow: 'visible',
      pointerEvents: 'auto',
      yPercent: 110,
    })
  }

  if (rising.length) {
    await new Promise<void>((resolve) => {
      gsap.to(rising, {
        yPercent: 0,
        duration: riseDuration,
        ease: 'power3.out',
        stagger: riseStagger,
        overwrite: true,
        onComplete: () => resolve(),
      })
    })
  }

  if (token !== railAnimToken) return
  // No (+) inside the board composer
  if (isMoodboard.value) {
    createPlusReady.value = false
    return
  }
  const create = createSlotRef.value
  if (create) {
    gsap.killTweensOf(create)
    gsap.set(create, { height: 'auto', overflow: 'visible' })
    createPlusReady.value = true
    await new Promise<void>((resolve) => {
      gsap.fromTo(
        create,
        { opacity: 0 },
        {
          opacity: 1,
          duration: 0.22,
          ease: 'power3.out',
          overwrite: true,
          onComplete: () => resolve(),
        },
      )
    })
  } else {
    createPlusReady.value = true
  }
}

const railCollapsing = ref(false)
/** Shared so a second collapseRail (click vs mouseleave) awaits the same drop. */
let collapseRailPromise: Promise<void> | null = null

const collapseRail = async () => {
  if (!import.meta.client) return
  // Click + mouseleave were both starting a drop (second call reset y → 0 then fell again)
  if (collapseRailPromise) {
    await collapseRailPromise
    return
  }
  if (railBoards.value.length <= 1) {
    railExpanded.value = false
    createPlusReady.value = false
    return
  }
  if (!railExpanded.value && !createPlusReady.value) {
    parkInactiveRailBelow()
    return
  }

  railCollapsing.value = true
  clearRailLeaveTimer()
  railHoldOpen.value = true

  collapseRailPromise = (async () => {
  const token = ++railAnimToken
  const keepId = activeMoodboardId.value
  const create = createSlotRef.value
  const keepEl = keepId ? pileWrapEls.value[keepId] : null
  const fromLeft = keepEl?.getBoundingClientRect().left ?? 0

  const dropping = railBoards.value
    .filter((board) => board.id !== keepId)
    .map((board) => pileWrapEls.value[board.id])
    .filter((el): el is HTMLElement => !!el)

  const dropDuration = 0.34
  createPlusReady.value = false
  // Mark collapsed immediately so leave/click can’t re-enter the drop
  railExpanded.value = false

  try {
    // Fade (+) only — keep its width until after the drop so the row doesn’t hitch
    if (create) {
      gsap.killTweensOf(create)
      gsap.to(create, {
        opacity: 0,
        duration: 0.16,
        ease: 'power3.in',
        overwrite: true,
      })
    }

    // All non-active stacks ease down together (don’t reset y first — that caused a double drop)
    if (dropping.length) {
      for (const el of dropping) gsap.killTweensOf(el)
      await new Promise<void>((resolve) => {
        gsap.to(dropping, {
          yPercent: 110,
          duration: dropDuration,
          ease: 'power2.inOut',
          stagger: 0,
          overwrite: true,
          onComplete: () => resolve(),
        })
      })
    }

    if (token !== railAnimToken) return

    if (create) gsap.set(create, { height: 0 })
    for (const el of dropping) gsap.set(el, { height: 0, minHeight: 0 })

    syncRailOrder(true)
    await nextTick()
    await waitFrames(1)

    if (keepEl && document.contains(keepEl)) {
      const toLeft = keepEl.getBoundingClientRect().left
      const dx = fromLeft - toLeft
      if (Math.abs(dx) > 0.5) {
        await new Promise<void>((resolve) => {
          gsap.fromTo(
            keepEl,
            { x: dx },
            {
              x: 0,
              duration: 0.55,
              ease: 'power2.out',
              overwrite: true,
              onComplete: () => resolve(),
            },
          )
        })
      }
      // Drop leftover GSAP transforms so later layout syncs read the true box
      gsap.set(keepEl, { clearProps: 'transform,x,y,xPercent,yPercent' })
    }
    parkInactiveRailBelow()
  } finally {
    railCollapsing.value = false
    window.setTimeout(() => {
      railHoldOpen.value = false
    }, 180)
  }
  })()

  try {
    await collapseRailPromise
  } finally {
    collapseRailPromise = null
  }
}

const setPileRef = (id: string, el: unknown) => {
  const html = el instanceof HTMLElement ? el : null
  if (!html) {
    const magnet = pileMagnets.get(id)
    if (magnet?.raf) cancelAnimationFrame(magnet.raf)
    if (magnet) magnet.raf = 0
  }
  pileEls.value[id] = html
  if (id === activeMoodboardId.value) pileRef.value = html
}

const setPileWrapRef = (id: string, el: unknown) => {
  pileWrapEls.value[id] = el instanceof HTMLElement ? el : null
}

const setColumnRef = (id: string, el: unknown) => {
  columnEls.value[id] = el instanceof HTMLElement ? el : null
}

const inactiveRailEls = () => {
  const activeId = activeMoodboardId.value
  const els: HTMLElement[] = []
  for (const board of moodboards.value) {
    if (board.id === activeId) continue
    const el = pileWrapEls.value[board.id]
    if (el) els.push(el)
  }
  if (createSlotRef.value) els.push(createSlotRef.value)
  return els
}

/** Other piles drop out of view while the backdrop fades in. */
const shelveInactiveRail = () => {
  if (!import.meta.client) return
  railExpanded.value = false
  createPlusReady.value = false
  // The rail unmounts under the pointer, so mouseleave never fires
  railHot.value = false
  const duration = BACKDROP_OPEN_MS / 1000
  for (const el of inactiveRailEls()) {
    gsap.killTweensOf(el)
    gsap.to(el, {
      yPercent: 110,
      duration,
      ease: 'power3.in',
      overwrite: true,
      onComplete: () => {
        // Collapse width after the drop so they don’t sit in the rail
        if (el === createSlotRef.value) {
          gsap.set(el, { height: 0, opacity: 0 })
        } else {
          gsap.set(el, { height: 0, minHeight: 0 })
        }
      },
    })
  }
}

/** Park inactive piles off-screen instantly (rail remount mid-close). */
const parkInactiveRail = () => {
  railExpanded.value = false
  createPlusReady.value = false
  parkInactiveRailBelow()
}

/** After cart close, park inactive stacks below again (collapsed multi-rail). */
const unshelveInactiveRail = () => {
  if (!import.meta.client) return
  railExpanded.value = false
  createPlusReady.value = false
  resetShelvedRail()
  parkInactiveRailBelow()
}

const resetShelvedRail = () => {
  if (!import.meta.client) return
  for (const board of moodboards.value) {
    const el = pileWrapEls.value[board.id]
    if (!el) continue
    gsap.killTweensOf(el)
    gsap.set(el, { clearProps: 'transform,width,minWidth,padding,overflow,opacity' })
  }
  const create = createSlotRef.value
  if (!create) return
  gsap.killTweensOf(create)
  gsap.set(create, { clearProps: 'transform,width,padding,opacity' })
}

/** True while creating a slot so (+) animations don’t trip rail mouseleave → collapse. */
const railHoldOpen = ref(false)
let railLeaveTimer: ReturnType<typeof setTimeout> | null = null

const clearRailLeaveTimer = () => {
  if (railLeaveTimer) {
    clearTimeout(railLeaveTimer)
    railLeaveTimer = null
  }
}

const onRailEnter = () => {
  clearRailLeaveTimer()
  railHot.value = true
}

const onRailLeave = () => {
  railHot.value = false
  if (!isFlipping.value && !keepPileForFlip.value) {
    pileFannedId.value = null
    pileFanned.value = false
  }
  if (!isOpen.value && !stagePresent.value) {
    pileTipLocked.value = false
  }
  if (railHoldOpen.value) return
  if (moodboards.value.length > 1 && railExpanded.value) {
    // Delay so brief leave while clicking / animating (+) doesn’t collapse
    clearRailLeaveTimer()
    railLeaveTimer = setTimeout(() => {
      railLeaveTimer = null
      if (railHoldOpen.value || railHot.value) return
      if (moodboards.value.length > 1 && railExpanded.value) {
        void collapseRail()
      }
    }, 160)
  }
}

/** Keep (+) visible/interactive while a new empty slot rises into the rail. */
const keepCreatePlusOut = () => {
  createPlusReady.value = true
  const create = createSlotRef.value
  if (!create || !import.meta.client) return
  gsap.killTweensOf(create)
  gsap.set(create, {
    height: 'auto',
    opacity: 1,
    overflow: 'visible',
  })
}

/** Rise a newly created empty wrap so it appears above the active pile. */
const riseNewRailSlot = async (el: HTMLElement) => {
  const cell = railCellSize() || el.scrollHeight || 120
  gsap.killTweensOf(el)
  gsap.set(el, {
    height: 0,
    minHeight: 0,
    overflow: 'hidden',
    pointerEvents: 'auto',
    yPercent: 110,
  })
  await new Promise<void>((resolve) => {
    gsap.to(el, {
      height: cell,
      minHeight: cell,
      yPercent: 0,
      duration: 0.4,
      ease: 'power3.out',
      overwrite: true,
      onComplete: () => resolve(),
    })
  })
  keepCreatePlusOut()
}

const onCreateSelection = async () => {
  // Keep the current active selection and leave the rail open
  railHoldOpen.value = true
  railHot.value = true
  clearRailLeaveTimer()
  const wasExpanded = railExpanded.value
  try {
    const board = createMoodboard({ open: false, activate: false })
    if (!railOrderIds.value.includes(board.id)) {
      railOrderIds.value = [...railOrderIds.value, board.id]
    }
    // Pin (+) out before await — 1→2 flips to multi-rail and would otherwise
    // drop pointer-events on (+), fire rail mouseleave, and park the new slot.
    railExpanded.value = true
    keepCreatePlusOut()
    await nextTick()

    const el = pileWrapEls.value[board.id]
    if (!el) {
      await waitFrames(2)
      const retry = pileWrapEls.value[board.id]
      if (!retry) {
        if (!wasExpanded && moodboards.value.length > 1) await expandRail()
        return
      }
      railAnimToken += 1
      await riseNewRailSlot(retry)
    } else {
      // Collapse before the browser paints the full-size wrap
      gsap.set(el, {
        height: 0,
        minHeight: 0,
        overflow: 'hidden',
        pointerEvents: 'auto',
        yPercent: 110,
      })
      railAnimToken += 1
      await riseNewRailSlot(el)
    }

    // First expand from a single stack: reveal any other inactive peers
    if (!wasExpanded && moodboards.value.length > 2) {
      const cell = railCellSize() || 120
      const activeId = activeMoodboardId.value
      for (const entry of railBoards.value) {
        if (entry.id === activeId || entry.id === board.id) continue
        const wrap = pileWrapEls.value[entry.id]
        if (!wrap) continue
        gsap.killTweensOf(wrap)
        gsap.set(wrap, {
          height: cell,
          minHeight: cell,
          yPercent: 0,
          overflow: 'visible',
          pointerEvents: 'auto',
        })
      }
    }
  } finally {
    // Keep hold briefly so the pointer can settle back over the rail
    window.setTimeout(() => {
      railHoldOpen.value = false
    }, 200)
  }
}

const canRemoveEmptyStack = computed(() => moodboards.value.length > 1)

const onSelectEmptyStack = (boardId: string) => {
  const wasActive = boardId === activeMoodboardId.value
  setActiveMoodboard(boardId)
  pileRef.value = pileEls.value[boardId] || null
  if (!wasActive && moodboards.value.length > 1) {
    void collapseRail()
  }
}

const onRemoveEmptyStack = async (boardId: string) => {
  if (!canRemoveEmptyStack.value) return
  const board = moodboards.value.find((entry) => entry.id === boardId)
  if (!board || board.items.length > 0) return

  // Removing the node under the cursor fires rail mouseleave — hold open
  railHoldOpen.value = true
  clearRailLeaveTimer()
  const keepExpanded = railExpanded.value && moodboards.value.length > 2

  try {
    const el = pileWrapEls.value[boardId]
    if (el && railExpanded.value) {
      gsap.killTweensOf(el)
      // 1) Drop the empty slot down
      await new Promise<void>((resolve) => {
        gsap.to(el, {
          yPercent: 110,
          duration: 0.28,
          ease: 'power3.in',
          overwrite: true,
          onComplete: () => resolve(),
        })
      })
      // 2) Then close the gap so neighbours ease together
      await new Promise<void>((resolve) => {
        gsap.to(el, {
          height: 0,
          minHeight: 0,
          duration: 0.32,
          ease: 'power2.inOut',
          overwrite: true,
          onComplete: () => resolve(),
        })
      })
    }

    expandedBoardIds.value = expandedBoardIds.value.filter((id) => id !== boardId)
    if (restackingBoardId.value === boardId) restackingBoardId.value = null
    railOrderIds.value = railOrderIds.value.filter((id) => id !== boardId)
    deleteBoardsForSelection(boardId)
    deleteMoodboard(boardId)
    await nextTick()

    // Back to a single selection — restore CSS-driven (+) hover
    if (moodboards.value.length <= 1) {
      railExpanded.value = false
      createPlusReady.value = false
      const create = createSlotRef.value
      if (create) {
        gsap.killTweensOf(create)
        gsap.set(create, { clearProps: 'transform,height,padding,opacity,xPercent,yPercent' })
      }
      return
    }

    // Keep the selector open with remaining stacks still in view
    if (keepExpanded) {
      railExpanded.value = true
      const cell = railCellSize() || 120
      for (const entry of railBoards.value) {
        if (entry.id === activeMoodboardId.value) continue
        const wrap = pileWrapEls.value[entry.id]
        if (!wrap) continue
        gsap.killTweensOf(wrap)
        gsap.set(wrap, {
          height: cell,
          minHeight: cell,
          yPercent: 0,
          overflow: 'visible',
          pointerEvents: 'auto',
        })
      }
      keepCreatePlusOut()
    }
  } finally {
    window.setTimeout(() => {
      railHoldOpen.value = false
    }, 200)
  }
}

/** Same grid DOM for prelude, open, and close — stays mounted through fade-out. */
/** Flip order in the grid — product cells only. */
const gridFlipIds = computed(() =>
  selectionEntries.value
    .filter((entry): entry is Extract<SelectionEntry, { kind: 'item' }> =>
      entry.kind === 'item',
    )
    .map((entry) => entry.item.id),
)

const showSelectionGrid = computed(
  () =>
    stagePresent.value &&
    panelTab.value === 'selections' &&
    (selectionEntries.value.length > 0 || narrowCart.value),
)

const CART_LAYOUTS = [
  { id: 'freeform', label: 'Freeform' },
  { id: 'grid', label: 'Grid' },
  { id: 'lightbox', label: 'Lightbox' },
] as const
const cartLayoutOptions = computed(() =>
  narrowCart.value ? CART_LAYOUTS.filter((option) => option.id !== 'freeform') : CART_LAYOUTS,
)
const lightboxGlassOptions = [
  { id: 'off', label: 'Off' },
  { id: 'on', label: 'Glass' },
] as const
type CartLayout = (typeof CART_LAYOUTS)[number]['id']

const cartViewStored = useCookie<string>('sba-cart-view', {
  default: () => 'freeform',
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax',
})
const normalizeCartView = (value: string | null | undefined): CartLayout => {
  if (value === 'grid' || value === 'order') return 'grid'
  if (value === 'lightbox') return 'lightbox'
  return 'freeform'
}
const cartView = computed({
  get: () => {
    const view = normalizeCartView(cartViewStored.value)
    // Phone is list-only — the desktop layout cookie stays put.
    if (narrowCart.value) return 'grid'
    return view
  },
  set: (view: CartLayout) => {
    cartViewStored.value = view
  },
})
const cartIsFreeform = computed(() => cartView.value === 'freeform')
const lightboxGlassStored = useCookie<string>('sba-lightbox-glass', {
  default: () => 'on',
  maxAge: 60 * 60 * 24 * 365,
  sameSite: 'lax',
})
/** Edge refraction. Same fraction of the screen on every device. */
const lightboxGlass = computed({
  get: () => lightboxGlassStored.value !== 'off',
  set: (on: boolean) => {
    lightboxGlassStored.value = on ? 'on' : 'off'
  },
})
const lightboxGlassRef = ref<{ paint: () => void } | null>(null)
const showOrderGrid = computed(() => showSelectionGrid.value && cartView.value === 'grid')
const showListCart = computed(() => showOrderGrid.value && narrowCart.value)
const showLightbox = computed(() => showSelectionGrid.value && cartView.value === 'lightbox')
const showFreeform = computed(() => showSelectionGrid.value && cartIsFreeform.value)

const itemMateriality = (item: BucketItem) => {
  const stored = (item.materials || []).map((m) => String(m).trim()).filter(Boolean)
  if (stored.length) return stored.join(', ')
  const slug = productSlug(item)
  if (!slug) return ''
  const product = findProductBySlug(slug)
  const mats = (product?.materials || []).map((m) => String(m).trim()).filter(Boolean)
  return mats.length ? mats.join(', ') : ''
}

const freeformEntries = computed(() =>
  selectionEntries.value.filter(
    (entry): entry is Extract<SelectionEntry, { kind: 'item' }> => entry.kind === 'item',
  ),
)
/** Ordered grid keeps its own undos. Removals made in freeform stay on the freeform Undo control. */
const orderEntries = computed(() => {
  const entries = selectionEntries.value.filter((entry) => {
    if (entry.kind !== 'undo') return true
    return !activePendingRemovals.value.some(
      (pending) =>
        pending.key === entry.key &&
        (pending.surface === 'freeform' || pending.surface === 'all'),
    )
  })
  const tailSet = new Set(gridTailIds.value)
  if (!tailSet.size) return entries
  const tail = gridTailIds.value.flatMap((id) => {
    const entry = entries.find((item) => item.kind === 'item' && item.item.id === id)
    return entry ? [entry] : []
  })
  if (!tail.length) return entries
  const head = entries.filter(
    (entry) => entry.kind === 'undo' || !tailSet.has(entry.item.id),
  )
  return [...head, ...tail]
})
const setCartView = (view: CartLayout) => {
  if (view === cartView.value) return
  if (!import.meta.client) {
    cartView.value = view
    return
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    cartView.value = view
    return
  }
  void animateCartView(view)
}

let viewFlipToken = 0
let viewFlipTween: gsap.core.Animation | null = null
const viewFlipBusy = ref(false)
let viewFlyers: HTMLElement[] = []

const clearViewFlyers = () => {
  viewFlipTween?.kill()
  viewFlipTween = null
  for (const flyer of viewFlyers) flyer.remove()
  viewFlyers = []
}

/** Move each piece from the layout it’s in to the other one. */
const animateCartView = async (view: CartLayout) => {
  const token = ++viewFlipToken
  clearViewFlyers()
  const leavingLightbox = cartView.value === 'lightbox'
  const outgoing = leavingLightbox
    ? lightboxOutgoing(gridRef.value)
    : stackMediaById(gridRef.value)
  const flyers = new Map<string, HTMLImageElement>()
  /** Pictures actually on the lightbox stage. Off-stage copies stay underneath them for the flight. */
  const lightboxOnScreen = new Map<string, boolean>()
  for (const media of outgoing) {
    const id = media.dataset.stackId || media.dataset.lbId
    const img = media.querySelector<HTMLImageElement>('.stack__cell-image')
    if (!id || !img) continue
    if (leavingLightbox) {
      lightboxOnScreen.set(id, getComputedStyle(media).visibility !== 'hidden')
    }
    const painted = img.getBoundingClientRect()
    const host = media.getBoundingClientRect()
    const from = painted.width >= 2 && painted.height >= 2 ? painted : host
    if (from.width < 2 || from.height < 2) continue
    // Pictures fully outside the window start just inside the nearest edge,
    // so they fly with the rest instead of appearing once the row has landed.
    let left = from.left
    let top = from.top
    if (leavingLightbox) {
      const peek = Math.min(from.width, from.height) * 0.28
      const vw = window.innerWidth
      const vh = window.innerHeight
      if (from.right <= 8) left = -from.width + peek
      else if (from.left >= vw - 8) left = vw - peek
      if (from.bottom <= 8) top = -from.height + peek
      else if (from.top >= vh - 8) top = vh - peek
    }
    const flyer = img.cloneNode(true) as HTMLImageElement
    flyer.className = 'stack__view-flyer'
    flyer.alt = ''
    flyer.setAttribute('aria-hidden', 'true')
    Object.assign(flyer.style, {
      position: 'fixed',
      margin: '0',
      pointerEvents: 'none',
      objectFit: 'contain',
      visibility: 'visible',
      opacity: '1',
      borderRadius: '2px',
      left: `${left}px`,
      top: `${top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
    })
    document.body.appendChild(flyer)
    viewFlyers.push(flyer)
    flyers.set(id, flyer)
  }
  // Leaving freeform: keep the stacking that's on screen until the pieces land.
  // Leaving the grid: jump to the freeform stacking before anything moves.
  const stackZ = (id: string) => {
    if (view === 'freeform') return freeformLayouts.value[freeformBoardId()]?.[id]?.z ?? 0
    const card = gridRef.value
      ?.querySelector(`[data-stack-id="${CSS.escape(id)}"]`)
      ?.closest('.stack__free-card')
    const painted = Number.parseInt(card ? getComputedStyle(card).zIndex : '', 10)
    if (Number.isFinite(painted)) return painted
    return freeformLayouts.value[freeformBoardId()]?.[id]?.z ?? 0
  }
  const heldZ = new Map<string, number>()
  const leavingToGrid = leavingLightbox && view === 'grid'
  for (const id of flyers.keys()) heldZ.set(id, stackZ(id))
  const stackedIds = [...flyers.keys()].sort((a, b) => {
    const front = (id: string) =>
      leavingToGrid && lightboxOnScreen.get(id) ? 100_000 : 0
    const az = front(a) + (heldZ.get(a) ?? 0)
    const bz = front(b) + (heldZ.get(b) ?? 0)
    return az - bz || (a < b ? -1 : a > b ? 1 : 0)
  })
  let visibleRank = 0
  stackedIds.forEach((id) => {
    const flyer = flyers.get(id)
    if (!flyer) return
    if (!heldZ.has(id)) heldZ.set(id, stackZ(id))
    // Stay above the cart (280) and the toolbar (420) for the whole flight.
    const z = Math.min(421 + visibleRank, 429)
    visibleRank += 1
    flyer.style.setProperty('z-index', String(z), 'important')
    document.body.appendChild(flyer)
  })
  const releaseOrderStack = () => {
    gridRef.value?.querySelectorAll<HTMLElement>('.stack__cell').forEach((cell) => {
      cell.style.removeProperty('z-index')
    })
  }
  if (!flyers.size) {
    viewFlipBusy.value = false
    cartView.value = view
    return
  }
  // Order lines wait until the pieces have landed, then fade in.
  if (view === 'grid') gridLinesVisible.value = false
  viewFlipBusy.value = true
  if (view === 'lightbox') armLightboxIntro()
  cartView.value = view
  await nextTick()
  if (token !== viewFlipToken) return
  if (view === 'grid') {
    syncCellSize()
    // Grid cells keep the freeform stack until the flight ends, then drop it.
    for (const media of gridRef.value?.querySelectorAll<HTMLElement>('[data-stack-id]') ?? []) {
      const cell = media.closest<HTMLElement>('.stack__cell')
      const z = heldZ.get(media.dataset.stackId || '')
      if (cell && z != null) cell.style.zIndex = String(z)
    }
  } else if (view === 'lightbox') {
    seedFreeformAspects()
    await nextTick()
    if (token !== viewFlipToken) return
    const imgs = [
      ...(gridRef.value?.querySelectorAll<HTMLImageElement>('.stack__cell-image') ?? []),
    ]
    await Promise.all(imgs.map((img) => img.decode?.().catch(() => undefined)))
    if (token !== viewFlipToken) return
    for (const img of imgs) {
      const id = img.closest('[data-stack-id]')?.getAttribute('data-stack-id') || ''
      if (!img.naturalWidth || !img.naturalHeight) continue
      noteFreeformAspect(id, img.naturalWidth / img.naturalHeight)
    }
    resetLightboxScroll()
    layoutLightbox()
  } else {
    seedFreeformAspects()
    measureFreeformPlane()
    await nextTick()
    if (token !== viewFlipToken) return
    const imgs = [
      ...(gridRef.value?.querySelectorAll<HTMLImageElement>('.stack__cell-image') ?? []),
    ]
    await Promise.all(imgs.map((img) => img.decode?.().catch(() => undefined)))
    if (token !== viewFlipToken) return
    for (const img of imgs) {
      const id = img.closest('[data-stack-id]')?.getAttribute('data-stack-id') || ''
      if (!img.naturalWidth || !img.naturalHeight) continue
      noteFreeformAspect(id, img.naturalWidth / img.naturalHeight)
    }
    measureFreeformPlane()
  }
  await nextTick()
  if (token !== viewFlipToken) {
    if (view === 'grid') releaseOrderStack()
    return
  }
  const incoming = stackMediaById(gridRef.value)
  const tl = gsap.timeline({
    onComplete: () => {
      if (token !== viewFlipToken) return
      viewFlipTween = null
      viewFlipBusy.value = false
      if (view === 'grid') {
        releaseOrderStack()
        gridLinesVisible.value = true
      }
      if (view === 'lightbox') playLightboxGrow()
      requestAnimationFrame(() => {
        if (token !== viewFlipToken) return
        for (const flyer of viewFlyers) flyer.remove()
        viewFlyers = []
      })
    },
  })
  let index = 0
  for (const media of incoming) {
    const id = media.dataset.stackId
    const flyer = id ? flyers.get(id) : undefined
    const img = media.querySelector<HTMLImageElement>('.stack__cell-image')
    if (!flyer || !img) continue
    const to = img.getBoundingClientRect()
    tl.to(
      flyer,
      {
        left: to.left,
        top: to.top,
        width: to.width,
        height: to.height,
        duration: 0.72,
        ease: 'power3.inOut',
      },
      index * 0.02,
    )
    index += 1
  }
  if (!index) {
    clearViewFlyers()
    viewFlipBusy.value = false
    if (view === 'grid') {
      releaseOrderStack()
      gridLinesVisible.value = true
    }
    if (view === 'lightbox') playLightboxGrow()
    return
  }
  viewFlipTween = tl
}

const freeformDotsOn = ref(false)
const freeformDotsLeaving = ref(false)
const freeformDotsLeaveMs = ref(200)
/** Close has started — don't fade the matrix back in when the flight ends. */
const freeformDotsSuppress = ref(false)
let freeformDotsLeaveTimer = 0
const freeformTipReady = ref(false)
const freeformTipGone = ref(false)
/** Remount dissolve text when the tip is shown again. */
const freeformTipKey = ref(0)
const FREEFORM_TIP_LINES = ['Gather your material here and arrange']

const beginFreeformDotsLeave = (ms = 200) => {
  if (!freeformDotsOn.value) return
  window.clearTimeout(freeformDotsLeaveTimer)
  freeformDotsLeaveMs.value = ms
  freeformDotsOn.value = false
  freeformDotsLeaving.value = true
  freeformDotsLeaveTimer = window.setTimeout(() => {
    freeformDotsLeaving.value = false
  }, ms)
}

const dismissFreeformTip = () => {
  if (!freeformTipReady.value || freeformTipGone.value) return
  freeformTipGone.value = true
}

/** Dot grid waits until a freeform arrival has settled, then fades in. */
watch([showFreeform, viewFlipBusy, isFlipping], () => {
  if (freeformDotsSuppress.value) return
  if (showFreeform.value && !viewFlipBusy.value && !isFlipping.value) {
    window.clearTimeout(freeformDotsLeaveTimer)
    freeformDotsLeaving.value = false
    freeformDotsOn.value = true
    return
  }
  if (showFreeform.value || !freeformDotsOn.value || freeformDotsLeaving.value) return
  beginFreeformDotsLeave(200)
  freeformTipReady.value = false
  freeformTipGone.value = false
}, { immediate: true })

const FREEFORM_KEY = 'sba-cart-freeform'
const FREEFORM_VERSION_KEY = 'sba-cart-freeform-v'
const FREEFORM_LAYOUT_VERSION = '4'
/** Freeform layout box is the picture. Older saves stored the 17% padded card. */
const FREEFORM_PAD = STACK_CELL_PAD_PCT / 100
const FREEFORM_INNER = 1 - FREEFORM_PAD * 2

/**
 * Pile cards are squares; the picture sits centered in the inner 66%.
 * The Flip target has to stay a square of that same proportion, or scale
 * stretches the picture. Centered on the freeform image, the painted pixels meet it.
 */
const freeformPileBox = (rect: DOMRect) => {
  const side = Math.max(rect.width, rect.height) / FREEFORM_INNER
  return {
    left: rect.left + rect.width / 2 - side / 2,
    top: rect.top + rect.height / 2 - side / 2,
    width: side,
    height: side,
  }
}
type FreeformSize = 'large' | 'medium' | 'small'
type FreeformPlace = {
  x: number
  y: number
  w: number
  z: number
  image?: boolean
  fitted?: boolean
  /** Arrival size. Older saves used `accent` for the larger every-5th card. */
  size?: FreeformSize
  accent?: boolean
}
type FreeformCorner = 'tl' | 'tr' | 'bl' | 'br'
const freeformCorners: FreeformCorner[] = ['tl', 'tr', 'bl', 'br']

const readFreeformLayouts = (): Record<string, Record<string, FreeformPlace>> => {
  if (!import.meta.client) return {}
  try {
    const raw = localStorage.getItem(FREEFORM_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, Record<string, FreeformPlace>>
    if (!parsed || typeof parsed !== 'object') return {}
    const storedVersion = localStorage.getItem(FREEFORM_VERSION_KEY)
    if (storedVersion !== FREEFORM_LAYOUT_VERSION && storedVersion !== '5') {
      for (const board of Object.values(parsed)) {
        if (!board || typeof board !== 'object') continue
        for (const place of Object.values(board)) {
          if (!place || typeof place.w !== 'number' || place.w <= 0.19) continue
          place.w = Math.min(0.62, Math.max(0.08, place.w * 0.66))
        }
      }
      try {
        localStorage.setItem(FREEFORM_KEY, JSON.stringify(parsed))
        localStorage.setItem(FREEFORM_VERSION_KEY, FREEFORM_LAYOUT_VERSION)
      } catch {
        /* ignore quota */
      }
    }
    return parsed
  } catch {
    return {}
  }
}

const freeformLayouts = ref(readFreeformLayouts())
const freeformAspects = ref<Record<string, number>>({})
const freeformBounds = ref({ w: 1200, h: 800 })
const freeformPlane = ref<HTMLElement | null>(null)
let freeformRo: ResizeObserver | null = null
let suppressFreeClick = false

type FreeformGesture =
  | {
      kind: 'drag'
      id: string
      px: number
      py: number
      x: number
      y: number
      moved: boolean
    }
  | {
      kind: 'resize'
      id: string
      corner: FreeformCorner
      px: number
      py: number
      x: number
      y: number
      w: number
      h: number
    }

let freeformGesture: FreeformGesture | null = null
/** Keeps corner anchors visible while a resize leaves the card. */
const freeformHandleId = ref<string | null>(null)

const hash01 = (id: string, salt: number) => {
  let h = salt + 1
  for (let i = 0; i < id.length; i += 1) h = (h * 33 + id.charCodeAt(i)) | 0
  return ((h >>> 0) % 10000) / 10000
}

/** Same pitch as `.stack__freeform-dots`. First three arrive large, next three medium, then a smaller default. */
const MATRIX_DOT = 48
const LARGE_CELLS = 8
const MEDIUM_CELLS = 6
const SMALL_CELLS = 5
const ARRIVAL_CELLS = SMALL_CELLS
const FREEFORM_SPREAD_VERSION = '6'

const sizeForArrival = (order: number): FreeformSize => {
  if (order <= 3) return 'large'
  if (order <= 6) return 'medium'
  return 'small'
}

const cellsForSize = (size?: FreeformSize, accent = false) => {
  if (size === 'large' || (!size && accent)) return LARGE_CELLS
  if (size === 'small') return SMALL_CELLS
  return MEDIUM_CELLS
}

const cellsForPlace = (place?: Pick<FreeformPlace, 'size' | 'accent'>) =>
  cellsForSize(place?.size, place?.accent)

const planeExtent = () => {
  const rect = freeformPlane.value?.getBoundingClientRect()
  if (rect && rect.width >= 2 && rect.height >= 2) return { w: rect.width, h: rect.height }
  if (freeformBoundsReady.value && freeformBounds.value.w >= 2 && freeformBounds.value.h >= 2) {
    return freeformBounds.value
  }
  if (import.meta.client) {
    return {
      w: Math.max(480, window.innerWidth - 56),
      h: Math.max(480, window.innerHeight - 200),
    }
  }
  return freeformBounds.value
}

const cappedWidthFraction = (_aspect: number, sw: number, _sh: number, cells = ARRIVAL_CELLS) => {
  const maxW = Math.max(32, sw - MATRIX_DOT)
  const width = Math.min(MATRIX_DOT * cells, maxW)
  return width / Math.max(sw, 1)
}

const scatterPlace = (
  id: string,
  z: number,
  taken: Record<string, FreeformPlace>,
  size: FreeformSize = 'medium',
): FreeformPlace => {
  const { w: sw, h: sh } = planeExtent()
  const aspect = freeformAspects.value[id] || 1
  const wf = cappedWidthFraction(aspect, sw, sh, cellsForSize(size))
  const width = wf * sw
  const height = width / aspect
  const gap = MATRIX_DOT
  const minX = 8
  const minY = 8
  const maxX = Math.max(minX, sw - width - 8)
  const maxY = Math.max(minY, sh - height - 8)
  const occupied = Object.entries(taken).map(([otherId, place]) => {
    const otherAspect = freeformAspects.value[otherId] || 1
    const otherW = place.w * sw
    return {
      x: place.x * sw,
      y: place.y * sh,
      w: otherW,
      h: otherW / otherAspect,
    }
  })
  const cols = 7
  const rows = 5
  let bestX = minX
  let bestY = minY
  let bestScore = -Infinity
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const jx = (hash01(id, col * 13 + row) - 0.5) * ((maxX - minX) / cols) * 0.7
      const jy = (hash01(id, row * 11 + col + 5) - 0.5) * ((maxY - minY) / rows) * 0.7
      const x = Math.min(maxX, Math.max(minX, minX + ((col + 0.5) / cols) * (maxX - minX) + jx))
      const y = Math.min(maxY, Math.max(minY, minY + ((row + 0.5) / rows) * (maxY - minY) + jy))
      let score = occupied.length ? Infinity : hash01(id, row * cols + col + 1)
      for (const box of occupied) {
        const dx = Math.max(box.x - (x + width), x - (box.x + box.w))
        const dy = Math.max(box.y - (y + height), y - (box.y + box.h))
        const apart = dx > 0 || dy > 0
        const clearance = apart ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : -gap
        const overlap = apart
          ? 0
          : Math.min(x + width, box.x + box.w) - Math.max(x, box.x) +
            (Math.min(y + height, box.y + box.h) - Math.max(y, box.y))
        score = Math.min(score, clearance - overlap)
      }
      if (!occupied.length) score = hash01(id, row * cols + col + 1)
      else if (score < gap) score -= 1000
      if (score > bestScore) {
        bestScore = score
        bestX = x
        bestY = y
      }
    }
  }
  return {
    x: bestX / sw,
    y: bestY / sh,
    w: wf,
    z,
    image: true,
    fitted: true,
    size,
  }
}

const persistFreeformLayouts = () => {
  if (!import.meta.client) return
  try {
    localStorage.setItem(FREEFORM_KEY, JSON.stringify(freeformLayouts.value))
  } catch {
    /* ignore quota */
  }
}

const freeformBoardId = () => activeMoodboardId.value || 'default'

const syncFreeformPlacements = () => {
  if (!import.meta.client || !activeMoodboardId.value) return
  const boardId = freeformBoardId()
  const current = { ...(freeformLayouts.value[boardId] || {}) }
  const ids = selectionEntries.value.map((entry) => entry.item.id)
  const idSet = new Set(ids)
  let maxZ = 0
  for (const place of Object.values(current)) maxZ = Math.max(maxZ, place.z || 0)
  let changed = false
  for (const id of Object.keys(current)) {
    if (!idSet.has(id)) {
      delete current[id]
      changed = true
    }
  }
  const newcomers = ids.filter((id) => !current[id])
  const existingCount = Object.keys(current).length
  newcomers.forEach((id, index) => {
    // Uploads stay at the end of the grid, so they sit under the pile too.
    let z = maxZ + 1
    if (id.startsWith('upload-')) {
      let minZ = Infinity
      for (const place of Object.values(current)) {
        if (typeof place.z === 'number') minZ = Math.min(minZ, place.z)
      }
      z = (Number.isFinite(minZ) ? minZ : 1) - 1
    } else {
      maxZ = z
    }
    // Selection is newest-first. Size follows the order they were added.
    const addedOrder = existingCount + (newcomers.length - index)
    current[id] = scatterPlace(id, z, current, sizeForArrival(addedOrder))
    changed = true
  })
  // An upload used to be stacked on top. Drop those under the other cards.
  let productMin = Infinity
  let productMax = -Infinity
  for (const [id, place] of Object.entries(current)) {
    if (id.startsWith('upload-') || typeof place.z !== 'number') continue
    productMin = Math.min(productMin, place.z)
    productMax = Math.max(productMax, place.z)
  }
  if (Number.isFinite(productMin)) {
    const raised = Object.keys(current)
      .filter((id) => id.startsWith('upload-') && (current[id]?.z ?? -Infinity) > productMax)
      .sort((a, b) => (current[a]?.z ?? 0) - (current[b]?.z ?? 0))
    for (const id of raised) {
      const place = current[id]
      if (!place) continue
      productMin -= 1
      current[id] = { ...place, z: productMin }
      changed = true
    }
  }
  if (!changed) return
  freeformLayouts.value = { ...freeformLayouts.value, [boardId]: current }
  persistFreeformLayouts()
}

const raiseFreeform = (id: string) => {
  const boardId = freeformBoardId()
  const current = freeformLayouts.value[boardId]
  const place = current?.[id]
  if (!current || !place) return
  const maxZ = Math.max(0, ...Object.values(current).map((entry) => entry.z || 0))
  if (place.z === maxZ) return
  current[id] = { ...place, z: maxZ + 1 }
  freeformLayouts.value = { ...freeformLayouts.value, [boardId]: { ...current } }
}

const patchFreeform = (id: string, next: Partial<FreeformPlace>) => {
  const boardId = freeformBoardId()
  const current = freeformLayouts.value[boardId]
  const place = current?.[id]
  if (!current || !place) return
  current[id] = { ...place, ...next }
  freeformLayouts.value = { ...freeformLayouts.value, [boardId]: { ...current } }
}

const TIDY_GAP = 16
const TIDY_MARGIN = 8
let tidyTween: gsap.core.Tween | null = null

const stopTidyMotion = (persist: boolean) => {
  if (!tidyTween) return
  tidyTween.kill()
  tidyTween = null
  if (persist) persistFreeformLayouts()
}

const tidyFrame = (
  specs: { id: string; w: number; h: number }[],
  sw: number,
  sh: number,
) => {
  const gap = TIDY_GAP
  const margin = TIDY_MARGIN
  const innerW = sw - margin * 2
  const innerH = sh - margin * 2
  if (
    specs.some(
      (spec) => spec.w < 8 || spec.w > innerW + 0.5 || spec.h > innerH + 0.5,
    )
  ) {
    return null
  }

  /** Take as many items as the edge can hold before moving to the next edge. */
  const columnCount = (start: number) => {
    let used = 0
    let count = 0
    for (let index = start; index < specs.length; index += 1) {
      const next = used + (count ? gap : 0) + specs[index].h
      if (next > innerH + 0.5) break
      used = next
      count += 1
    }
    return count
  }
  const leftCount = columnCount(0)
  const rightCount = columnCount(leftCount)
  const left = specs.slice(0, leftCount)
  const right = specs.slice(leftCount, leftCount + rightCount)
  let cursor = leftCount + rightCount

  const colWidth = (items: typeof specs) =>
    items.reduce((max, item) => Math.max(max, item.w), 0)
  const leftStrip = left.length ? colWidth(left) + gap : 0
  const rightStrip = right.length ? colWidth(right) + gap : 0
  const rowAvail = innerW - leftStrip - rightStrip
  const rowCount = (start: number) => {
    if (start >= specs.length || rowAvail < 8) return 0
    let used = 0
    let count = 0
    for (let index = start; index < specs.length; index += 1) {
      const next = used + (count ? gap : 0) + specs[index].w
      if (next > rowAvail + 0.5) break
      used = next
      count += 1
    }
    return count
  }
  const bottomCount = rowCount(cursor)
  const bottom = specs.slice(cursor, cursor + bottomCount)
  cursor += bottomCount
  const topCount = rowCount(cursor)
  const top = specs.slice(cursor, cursor + topCount)
  cursor += topCount
  if (cursor < specs.length) return null

  const span = (items: typeof specs, along: 'w' | 'h') => {
    if (!items.length) return 0
    return items.reduce((total, item) => total + item[along], 0) + gap * (items.length - 1)
  }

  const topMax = top.reduce((max, item) => Math.max(max, item.h), 0)
  const bottomMax = bottom.reduce((max, item) => Math.max(max, item.h), 0)
  if (top.length && bottom.length && topMax + bottomMax + gap > innerH) return null
  if (left.length && right.length && colWidth(left) + colWidth(right) + gap > innerW) return null
  if (span(left, 'h') > innerH + 0.5 || span(right, 'h') > innerH + 0.5) return null

  const rowX0 = margin + leftStrip
  if (top.length && span(top, 'w') > rowAvail + 0.5) return null
  if (bottom.length && span(bottom, 'w') > rowAvail + 0.5) return null

  const placed: Record<string, { x: number; y: number }> = {}
  const placeRow = (items: typeof specs, edge: 'top' | 'bottom') => {
    const total = span(items, 'w')
    let x = rowX0 + Math.max(0, (rowAvail - total) / 2)
    for (const item of items) {
      placed[item.id] = {
        x,
        y: edge === 'top' ? margin : sh - margin - item.h,
      }
      x += item.w + gap
    }
  }
  const placeCol = (items: typeof specs, edge: 'left' | 'right') => {
    const total = span(items, 'h')
    let y = margin + Math.max(0, (innerH - total) / 2)
    for (const item of items) {
      const x = edge === 'left' ? margin : sw - margin - item.w
      placed[item.id] = { x, y }
      y += item.h + gap
    }
  }

  if (top.length) placeRow(top, 'top')
  if (right.length) placeCol(right, 'right')
  if (bottom.length) placeRow(bottom, 'bottom')
  if (left.length) placeCol(left, 'left')

  for (let i = 0; i < specs.length; i += 1) {
    const a = specs[i]
    const aPos = placed[a.id]
    if (!aPos) return null
    if (aPos.x < margin - 0.5 || aPos.y < margin - 0.5) return null
    if (aPos.x + a.w > sw - margin + 0.5 || aPos.y + a.h > sh - margin + 0.5) return null
    for (let j = i + 1; j < specs.length; j += 1) {
      const b = specs[j]
      const bPos = placed[b.id]
      if (!bPos) return null
      const overlapX = Math.min(aPos.x + a.w, bPos.x + b.w) - Math.max(aPos.x, bPos.x)
      const overlapY = Math.min(aPos.y + a.h, bPos.y + b.h) - Math.max(aPos.y, bPos.y)
      if (overlapX > 0.5 && overlapY > 0.5) return null
    }
  }

  return placed
}

const tidyFreeform = () => {
  if (!import.meta.client || viewFlipBusy.value || isFlipping.value) return
  stopTidyMotion(false)
  const boardId = freeformBoardId()
  const board = freeformLayouts.value[boardId]
  if (!board) return
  const { w: sw, h: sh } = planeExtent()
  if (sw < 2 || sh < 2) return
  const ids = freeformEntries.value.map((entry) => entry.item.id).filter((id) => board[id])
  if (!ids.length) return
  const aspects: Record<string, number> = {}
  const arrival: Record<string, number> = {}
  for (const id of ids) {
    aspects[id] = freeformAspects.value[id] || 1
    const cells = cellsForPlace(board[id])
    arrival[id] = cappedWidthFraction(aspects[id], sw, sh, cells) * sw
  }

  const specsAt = (scale: number) =>
    ids.map((id) => ({
      id,
      w: arrival[id] * scale,
      h: (arrival[id] * scale) / Math.max(aspects[id] || 1, 0.05),
    }))

  let best: { scale: number; placed: Record<string, { x: number; y: number }> } | null = null
  const exact = tidyFrame(specsAt(1), sw, sh)
  if (exact) {
    best = { scale: 1, placed: exact }
  } else {
    let lo = 0.05
    let hi = 1
    for (let step = 0; step < 18; step += 1) {
      const mid = (lo + hi) / 2
      const placed = tidyFrame(specsAt(mid), sw, sh)
      if (placed) {
        best = { scale: mid, placed }
        lo = mid
      } else {
        hi = mid
      }
    }
  }
  if (!best) return

  const start: Record<string, FreeformPlace> = {}
  for (const id of ids) start[id] = { ...board[id] }
  const apply = (t: number) => {
    const current = freeformLayouts.value[boardId]
    if (!current) return
    const next = { ...current }
    for (const id of ids) {
      const from = start[id]
      const pos = best.placed[id]
      if (!from || !pos || !next[id]) continue
      next[id] = {
        ...next[id],
        x: from.x + (pos.x / sw - from.x) * t,
        y: from.y + (pos.y / sh - from.y) * t,
        w: from.w + ((arrival[id] * best.scale) / sw - from.w) * t,
        image: true,
        fitted: false,
      }
    }
    freeformLayouts.value = { ...freeformLayouts.value, [boardId]: next }
  }

  const proxy = { t: 0 }
  tidyTween = gsap.to(proxy, {
    t: 1,
    duration: 0.65,
    ease: 'power3.inOut',
    onUpdate: () => apply(proxy.t),
    onComplete: () => {
      tidyTween = null
      apply(1)
      persistFreeformLayouts()
    },
  })
}

/** Older places describe the padded card. Return the picture's own box. */
const toImagePlace = (
  place: FreeformPlace,
  aspect: number,
  sw: number,
  sh: number,
): FreeformPlace => {
  if (place.image) return place
  const cardW = place.w * sw
  const cardH = cardW / aspect
  return {
    x: (place.x * sw + cardW * FREEFORM_PAD) / sw,
    y: (place.y * sh + cardH * FREEFORM_PAD) / sh,
    w: (cardW * FREEFORM_INNER) / sw,
    z: place.z,
    image: true,
  }
}

/** Every lightbox picture, including ones parked outside the viewport. */
const lightboxOutgoing = (root: ParentNode | null | undefined) => {
  const best = new Map<string, { el: HTMLElement; score: number }>()
  const mid = window.innerWidth / 2
  for (const node of root?.querySelectorAll<HTMLElement>('.stack__lightbox-item[data-lb-id]') ?? []) {
    const id = node.dataset.lbId || ''
    if (!id) continue
    const rect = node.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) continue
    const onScreen = node.style.visibility !== 'hidden'
    const score = (onScreen ? 1_000_000 : 0) - Math.abs(rect.left + rect.width / 2 - mid)
    const prev = best.get(id)
    if (!prev || score > prev.score) best.set(id, { el: node, score })
  }
  return [...best.values()].map((entry) => entry.el)
}

const stackMediaById = (root: ParentNode | null | undefined) => {
  const best = new Map<string, { el: HTMLElement; d: number }>()
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  for (const media of root?.querySelectorAll<HTMLElement>('[data-stack-id]') ?? []) {
    const id = media.dataset.stackId
    if (!id) continue
    const rect = media.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) continue
    const dx = rect.left + rect.width / 2 - cx
    const dy = rect.top + rect.height / 2 - cy
    const d = dx * dx + dy * dy
    const prev = best.get(id)
    if (!prev || d < prev.d) best.set(id, { el: media, d })
  }
  return [...best.values()].map((entry) => entry.el)
}

// Lightbox row — same scroll model as the carousel demo: a target the wheel
// and drag yank around, and a scroll that lerps after it. A flick coasts to
// a stop where it is. Copies of the set wrap so the line never runs out.
const LB_GAP = 12
const LB_EASE = 0.09
const LB_WHEEL = 1.4
const LB_DRAG = 1.6
const LB_FRICTION = 0.865
const LB_SHRINK_DECAY = 0.06
const LB_REPEATS = 4
const LB_MID_REP = Math.floor(LB_REPEATS / 2)
/** Below this, the row is a single strip. A short loop just teleports the same pieces. */
const LB_LOOP_MIN = 4
const LB_SIDE_INSET = 16
const LB_CLICK_SLOP = 6
const LB_TOUCH_SLOP = 12
const LB_TOUCH_DRAG = 1
const LB_TOUCH_EASE = 0.22
const LB_FLICK_IDLE_MS = 90
/** Collected line, before the row scales up to the stage. */
const LB_INTRO_H = 80
const LB_DROP_MS = 700

const lightboxIndex = ref(0)
const lightboxSettled = ref(false)
const lightboxHandoff = ref(false)
/** Pile pictures stay flush while the lightbox row hands them back for the return flight. */
const lbReturnFlush = ref(false)
let lightboxSettleTimer = 0
let lbIntroOn = false
let lbIntro = 1
/** Close shrink. Keeps the current scroll so the row scales down where it is. */
let lbShrinkOn = false
let lbShrink = 0
let lbCloseLock = false
let lbGrowTween: gsap.core.Tween | null = null
let lbShift: {
  at: number
  from: Map<string, { left: number; top: number; w: number; h: number }>
} | null = null
/** Holds the just-uploaded picture on the viewport center until the user scrolls. */
let lbPinScroll: number | null = null
let lbArriveGen = 0
let lbArriveTimer = 0
let lbArrive: {
  id: string
  phase: 'align' | 'open' | 'scale'
  t: number
  alignScroll: number
  pinScroll: number
  from: Map<string, { left: number; top: number; w: number; h: number }>
} | null = null

const queueLightboxSettle = () => {
  if (!import.meta.client) return
  lightboxSettled.value = false
  if (lightboxSettleTimer) window.clearTimeout(lightboxSettleTimer)
  lightboxSettleTimer = 0
  if (!showLightbox.value || isFlipping.value || viewFlipBusy.value || lbIntroOn) return
  if (productOverlayOpen.value || pdpCloseVeilActive.value) return
  lightboxSettleTimer = window.setTimeout(() => {
    lightboxSettleTimer = 0
    if (!showLightbox.value || isFlipping.value || viewFlipBusy.value || lbIntroOn) return
    if (productOverlayOpen.value || pdpCloseVeilActive.value) return
    lightboxSettled.value = true
  }, 280)
}

/** Same stack order the resting pile paints, so the return flight does not reshuffle. */
const restingPileZ = (
  id: string,
  cards: Array<{ id: string }>,
  boardId = activeMoodboardId.value || '',
) => {
  const placeZ = freeformLayouts.value[boardId]?.[id]?.z
  if (typeof placeZ === 'number' && Number.isFinite(placeZ)) return placeZ
  const index = cards.findIndex((card) => card.id === id)
  return index >= 0 ? index + 1 : Math.max(cards.length, 1)
}

const pileStackZ = (id: string) => {
  const boardId = activeMoodboardId.value || ''
  const board = moodboards.value.find((entry) => entry.id === boardId)
  return restingPileZ(id, board ? stackPileCards(board) : [])
}

const armLightboxIntro = () => {
  lbGrowTween?.kill()
  lbGrowTween = null
  lbShrinkOn = false
  lbShrink = 0
  lbIntroOn = true
  lbIntro = 0
  lightboxSettled.value = false
}

const playLightboxGrow = () => {
  if (!lbIntroOn) return
  lbGrowTween?.kill()
  const state = { t: lbIntro }
  lbGrowTween = gsap.to(state, {
    t: 1,
    duration: 1.15,
    delay: 0.22,
    ease: 'expo.inOut',
    onUpdate: () => {
      lbIntro = state.t
    },
    onComplete: () => {
      lbIntro = 1
      lbIntroOn = false
      lbGrowTween = null
      const metrics = lightboxMetrics()
      if (metrics) {
        const span = Math.max(0, metrics.total - LB_GAP)
        lbScroll = span / 2
        lbTarget = lbScroll
        lbPrevScroll = lbScroll
      }
      layoutLightbox()
      queueLightboxSettle()
    },
  })
}

/** Reverse of the open grow: the row shrinks in place, then the pile flight starts. */
const playLightboxShrink = () =>
  new Promise<void>((resolve) => {
    if (!showLightbox.value) {
      resolve()
      return
    }
    lightboxSettled.value = false
    stopLightbox()
    const metrics = lightboxMetrics()
    const panelH = metrics?.panelH ?? 0
    const currentH = lbIntroOn
      ? LB_INTRO_H + (panelH - LB_INTRO_H) * lbIntro
      : panelH * (1 - 0.25 * lbEnergy)
    const span = LB_INTRO_H - panelH
    const from = !panelH || Math.abs(span) < 1 ? 1 : (currentH - panelH) / span
    // Keep the picture under the viewport centre where it is. The row packs
    // around it as it shrinks, so off-screen items slide in instead of staying
    // on their full-size centres.
    lbIntroOn = false
    lbEnergy = 0
    lbShrinkOn = true
    lbShrink = Math.min(1, Math.max(0, from))
    layoutLightbox()
    if (lbShrink >= 0.999) {
      resolve()
      return
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const state = { t: lbShrink }
    lbGrowTween?.kill()
    lbGrowTween = gsap.to(state, {
      t: 1,
      duration: reduce ? 0 : Math.max(0.35, 0.9 * (1 - lbShrink)),
      ease: 'expo.inOut',
      onUpdate: () => {
        lbShrink = state.t
        layoutLightbox()
      },
      onComplete: () => {
        lbShrink = 1
        lbGrowTween = null
        layoutLightbox()
        resolve()
      },
    })
  })
const lightboxCopies = computed(() => {
  const copies: Array<{
    key: string
    rep: number
    index: number
    entry: (typeof freeformEntries.value)[number]
  }> = []
  const repeats = freeformEntries.value.length >= LB_LOOP_MIN ? LB_REPEATS : 1
  freeformEntries.value.forEach((entry, index) => {
    for (let rep = 0; rep < repeats; rep++) {
      copies.push({ key: `${rep}:${entry.item.id}`, rep, index, entry })
    }
  })
  return copies
})
const lightboxActiveTitle = computed(
  () => freeformEntries.value[lightboxIndex.value]?.item.title ?? '',
)
const lightboxActiveItem = computed(
  () => freeformEntries.value[lightboxIndex.value]?.item ?? null,
)
const lightboxActiveMateriality = computed(() => {
  const item = lightboxActiveItem.value
  if (!item) return ''
  const stored = (item.materials || []).map((m) => String(m).trim()).filter(Boolean)
  if (stored.length) return stored.join(', ')
  const slug = productSlug(item)
  if (!slug) return ''
  const product = findProductBySlug(slug)
  const mats = (product?.materials || []).map((m) => String(m).trim()).filter(Boolean)
  return mats.length ? mats.join(', ') : ''
})

let lbScroll = 0
let lbTarget = 0
let lbVelocity = 0
let lbPrevScroll = 0
let lbEnergy = 0
let lbRaf = 0
let lbLoopOn = false
let lbDragging = false
let lbPointerId = -1
let lbDragType = 'mouse'
let lbDragLastX = 0
let lbDragDist = 0
let lbDragVel = 0
let lbDragMoveT = 0
let lbSuppressClick = false

const lightboxMetrics = () => {
  const stage = gridRef.value
  const items = freeformEntries.value
  const n = items.length
  if (!stage || !n) return null
  const header =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--header-height'),
    ) || 0
  const aspects = items.map((entry, index) => {
    const sample = stage.querySelector<HTMLImageElement>(
      `.stack__lightbox-item[data-lb-index="${index}"] img`,
    )
    if (sample?.naturalWidth && sample.naturalHeight) {
      return sample.naturalWidth / sample.naturalHeight
    }
    const stored = freeformAspects.value[entry.item.id]
    return stored && stored > 0 ? stored : 0
  })
  const stageW = stage.clientWidth
  const stageBox = stage.getBoundingClientRect()
  const toolbarEl = stage.ownerDocument.querySelector('.stack__toolbar')
  const toolbarBottom = toolbarEl
    ? toolbarEl.getBoundingClientRect().bottom - stageBox.top
    : header
  const chromeTop = (selector: string) => {
    const el = stage.ownerDocument.querySelector(selector)
    if (!(el instanceof HTMLElement)) return Infinity
    // The toggles slide 8px as they fade. Read the resting box so the row
    // doesn't shift on the click that opens a product, or when it returns.
    let node: HTMLElement | null = el
    while (node) {
      const style = getComputedStyle(node)
      const bottom = Number.parseFloat(style.bottom)
      if (
        (style.position === 'fixed' || style.position === 'absolute') &&
        Number.isFinite(bottom)
      ) {
        const nested =
          node === el ? 0 : el.getBoundingClientRect().top - node.getBoundingClientRect().top
        const viewportTop = window.innerHeight - bottom - node.offsetHeight + nested
        const settled = viewportTop - stageBox.top
        return settled > 8 ? settled : Infinity
      }
      node = node.offsetParent instanceof HTMLElement ? node.offsetParent : node.parentElement
    }
    const top = el.getBoundingClientRect().top - stageBox.top
    return top > 8 ? top : Infinity
  }
  // The row is centred in the band between the toolbar and the toggles.
  const footerTop = Math.min(
    chromeTop('.stack__view-toggle'),
    chromeTop('.stack__glass-toggle'),
  )
  const frameTop = toolbarBottom + 20
  const frameBottom = Number.isFinite(footerTop) ? footerTop - 60 : stage.clientHeight - 188
  const frameH = Math.max(160, frameBottom - frameTop)
  let panelH = Math.max(160, frameH * 0.72)
  // On a phone the row is sized from height, so a landscape frame is wider than the screen.
  if (stageW <= 767) {
    const maxItemW = Math.max(64, stageW - LB_SIDE_INSET * 2)
    const widest = aspects.reduce((max, aspect) => Math.max(max, aspect > 0 ? aspect : 0), 1)
    panelH = Math.min(panelH, maxItemW / widest)
  }
  const slotW = aspects.map((aspect) => aspect * panelH + LB_GAP)
  const offsets: number[] = []
  let total = 0
  for (const width of slotW) {
    offsets.push(total)
    total += width
  }
  const loops = n >= LB_LOOP_MIN && total > stageW
  const centerFor = (idx: number) => {
    const loop = Math.floor(idx / n)
    const source = ((idx % n) + n) % n
    return offsets[source] + slotW[source] / 2 - LB_GAP / 2 + loop * total
  }
  const nearest = (value: number) => {
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < n; i++) {
      const center = offsets[i] + slotW[i] / 2 - LB_GAP / 2
      const k = Math.round((value - center) / total)
      const dist = Math.abs(center + k * total - value)
      if (dist < bestDist) {
        bestDist = dist
        best = i + k * n
      }
    }
    return best
  }
  const centerIndex = (value: number) => ((nearest(value) % n) + n) % n
  const half = stageW / 2
  const edgeW = (index: number) =>
    aspects[index] > 0 ? aspects[index] * panelH : Math.max(1, slotW[index] - LB_GAP)
  const firstCenter = offsets[0] + slotW[0] / 2 - LB_GAP / 2
  const last = n - 1
  const lastCenter = offsets[last] + slotW[last] / 2 - LB_GAP / 2
  const contentW = total - LB_GAP
  let minScroll = contentW / 2
  let maxScroll = contentW / 2
  if (contentW > stageW - LB_SIDE_INSET * 2) {
    const scrollAtStart = half + firstCenter - edgeW(0) / 2 - LB_SIDE_INSET
    const scrollAtEnd = half + lastCenter + edgeW(last) / 2 - (stageW - LB_SIDE_INSET)
    minScroll = Math.min(scrollAtStart, scrollAtEnd)
    maxScroll = Math.max(scrollAtStart, scrollAtEnd)
  }
  return {
    stage,
    n,
    panelH,
    aspects,
    slotW,
    offsets,
    total,
    header,
    centerFor,
    nearest,
    centerIndex,
    loops,
    frameTop,
    frameH,
    footerTop,
    bounds: { min: minScroll, max: maxScroll },
  }
}

const layoutLightbox = () => {
  const metrics = lightboxMetrics()
  if (!metrics || !showLightbox.value) return
  const {
    stage,
    n,
    panelH,
    aspects,
    slotW,
    offsets,
    total,
    centerFor,
    nearest,
    centerIndex,
    loops,
    frameTop,
    frameH,
    footerTop,
  } = metrics
  stage.classList.toggle('stack__lightbox--compact', lbIntroOn || lbShrinkOn)
  const arriving = !!(lbArrive && lbArrive.phase !== 'align' && !lbIntroOn)
  const rowLoops = loops && !lbIntroOn && !arriving
  const shrink = lbIntroOn ? 1 : 1 - 0.25 * lbEnergy
  const half = stage.clientWidth / 2
  const buffer = panelH
  const rowH = lbShrinkOn
    ? panelH + (LB_INTRO_H - panelH) * lbShrink
    : lbIntroOn
      ? LB_INTRO_H + (panelH - LB_INTRO_H) * lbIntro
      : panelH * shrink
  let rowSlotW = slotW
  let rowOffsets = offsets
  let rowTotal = total
  let rowScroll = lbScroll
  if (lbIntroOn) {
    rowSlotW = aspects.map((aspect) => aspect * rowH + LB_GAP)
    rowOffsets = []
    rowTotal = 0
    for (const width of rowSlotW) {
      rowOffsets.push(rowTotal)
      rowTotal += width
    }
    rowScroll = Math.max(0, rowTotal - LB_GAP) / 2
  }
  if (lbShrinkOn) {
    rowSlotW = aspects.map((aspect) => aspect * rowH + LB_GAP)
    rowOffsets = []
    rowTotal = 0
    for (const width of rowSlotW) {
      rowOffsets.push(rowTotal)
      rowTotal += width
    }
    const packedSpan = Math.max(0, rowTotal - LB_GAP)
    const restingFits = !loops && total - LB_GAP <= stage.clientWidth - LB_SIDE_INSET * 2
    if (restingFits) {
      rowScroll = packedSpan / 2
    } else {
      const focusAbs = nearest(lbScroll)
      const source = ((focusAbs % n) + n) % n
      const loop = Math.floor(focusAbs / n)
      const oldX = centerFor(focusAbs) - lbScroll
      const newCenter =
        rowOffsets[source] + rowSlotW[source] / 2 - LB_GAP / 2 + loop * rowTotal
      rowScroll = newCenter - oldX
    }
  }
  if (arriving && lbArrive) {
    rowScroll = lbArrive.pinScroll
    const grow = lbArrive.phase === 'open' ? lbArrive.t : 1
    const shown = lbArrive.alignScroll + (lbArrive.pinScroll - lbArrive.alignScroll) * grow
    lbScroll = shown
    lbTarget = shown
    lbPrevScroll = shown
    lbVelocity = 0
    lbEnergy = 0
  }
  const rowTop = frameTop + (frameH - rowH) / 2
  // Resting picture bottom, so scroll-shrink doesn't drag the title with the row.
  const restBottom = frameTop + (frameH - panelH) / 2 + panelH
  const toggleTop = Number.isFinite(footerTop) ? footerTop : restBottom + 88
  const nameMid = restBottom + Math.max(0, toggleTop - restBottom) / 2
  stage.style.setProperty('--lb-name-top', `${nameMid}px`)
  const nodes = stage.querySelectorAll<HTMLElement>('.stack__lightbox-item')
  const nearestKey = new Array<string>(n).fill('')
  const nearestDist = new Array<number>(n).fill(Infinity)
  const shiftU = lbShift ? Math.min(1, (performance.now() - lbShift.at) / LB_DROP_MS) : 1
  const shiftEase = shiftU >= 1 ? 1 : 1 - (1 - shiftU) ** 3
  nodes.forEach((node) => {
    const index = Number(node.dataset.lbIndex)
    const rep = Number(node.dataset.lbRep)
    if (!Number.isFinite(index) || !Number.isFinite(rep) || !aspects[index] || (!rowLoops && rep !== 0)) {
      node.style.visibility = 'hidden'
      node.dataset.lbHidden = '1'
      node.dataset.lbInside = ''
      return
    }
    const slotCenter = rowOffsets[index] + rowSlotW[index] / 2 - LB_GAP / 2
    let x = slotCenter - rowScroll
    if (rowLoops) {
      x = ((x % rowTotal) + rowTotal) % rowTotal
      x += (rep - LB_MID_REP) * rowTotal
      if (x > half + rowTotal) x -= rowTotal * LB_REPEATS
    }
    const h = rowH
    const w = aspects[index] * h
    let left = half + x - w / 2
    let top = rowTop
    let drawW = w
    let drawH = h
    const shiftKey = `${rep}:${node.dataset.lbId || ''}`
    const from = shiftEase < 1 ? lbShift?.from.get(shiftKey) : undefined
    if (from) {
      left = from.left + (left - from.left) * shiftEase
      top = from.top + (top - from.top) * shiftEase
      drawW = from.w + (w - from.w) * shiftEase
      drawH = from.h + (h - from.h) * shiftEase
    }
    const nodeId = node.dataset.lbId || ''
    const isArrive = arriving && !!lbArrive && nodeId === lbArrive.id
    let pop = 1
    if (arriving && lbArrive && !isArrive && lbArrive.phase === 'open') {
      const start = lbArrive.from.get(nodeId)
      if (start) {
        const u = lbArrive.t
        left = start.left + (left - start.left) * u
        top = start.top + (top - start.top) * u
        drawW = start.w + (drawW - start.w) * u
        drawH = start.h + (drawH - start.h) * u
      }
    }
    if (isArrive && lbArrive) pop = lbArrive.phase === 'scale' ? lbArrive.t : 0
    const hidden = lbShrinkOn
      ? false
      : from || (arriving && !isArrive)
        ? left < -half - buffer || left > half + buffer
        : x < -half - buffer || x > half + buffer
    node.dataset.lbHidden = hidden ? '1' : ''
    node.dataset.lbInside = left >= -1 && left + drawW <= stage.clientWidth + 1 ? '1' : ''
    node.style.width = `${drawW}px`
    node.style.height = `${drawH}px`
    node.style.transformOrigin = 'center center'
    node.style.pointerEvents = isArrive && pop < 0.98 ? 'none' : ''
    node.style.transform =
      pop === 1 ? `translate3d(${left}px, ${top}px, 0)` : `translate3d(${left}px, ${top}px, 0) scale(${pop})`
    if (!hidden && Math.abs(x) < nearestDist[index]) {
      nearestDist[index] = Math.abs(x)
      nearestKey[index] = `${rep}:${index}`
    }
  })
  const moving = lbDragging || Math.abs(lbTarget - lbScroll) > 0.8
  nodes.forEach((node) => {
    const index = Number(node.dataset.lbIndex)
    const rep = Number(node.dataset.lbRep)
    const id = freeformEntries.value[index]?.item.id
    const media = node.querySelector<HTMLElement>('.stack__cell-media')
    const canonical = `${rep}:${index}` === nearestKey[index]
    const hidden = node.dataset.lbHidden === '1'
    const fullyInside = node.dataset.lbInside === '1'
    // The copy in front stays visible even when it hangs off the stage.
    // Extra copies stay hidden at rest so a sliced duplicate never sits in the margin.
    node.style.visibility = lbShrinkOn
      ? canonical
        ? 'visible'
        : 'hidden'
      : hidden || (!canonical && !fullyInside && !moving)
        ? 'hidden'
        : 'visible'
    if (!id || !media) return
    if (canonical) {
      node.dataset.stackId = id
      node.style.zIndex = String(pileStackZ(id))
      if (flipSurface.value === 'cells') media.dataset.flipId = id
      else delete media.dataset.flipId
    } else {
      delete node.dataset.stackId
      delete media.dataset.flipId
    }
    if (arriving && lbArrive && node.dataset.lbId === lbArrive.id && rep === 0) {
      node.style.visibility = 'visible'
      node.style.zIndex = '40'
    }
  })
  if (!(lbArrive && lbArrive.phase === 'open')) {
    const active = centerIndex(lbScroll)
    if (active !== lightboxIndex.value) lightboxIndex.value = active
  }
  if (lbShift && shiftU >= 1) lbShift = null
  lightboxGlassRef.value?.paint()
}

const resetLightboxScroll = () => {
  const metrics = lightboxMetrics()
  lbVelocity = 0
  lbEnergy = 0
  lbDragging = false
  if (!metrics) {
    lbScroll = 0
    lbTarget = 0
    lightboxIndex.value = 0
    return
  }
  const span = metrics.total - LB_GAP
  lbScroll =
    !metrics.loops && span <= metrics.stage.clientWidth
      ? span / 2
      : metrics.centerFor(0)
  if (!metrics.loops) {
    lbScroll = Math.min(metrics.bounds.max, Math.max(metrics.bounds.min, lbScroll))
  }
  lbTarget = lbScroll
  lbPrevScroll = lbScroll
  lightboxIndex.value = 0
}

const tickLightbox = () => {
  if (!lbLoopOn) return
  if (lbArrive) {
    layoutLightbox()
    lbRaf = requestAnimationFrame(tickLightbox)
    return
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!lbDragging) {
    lbTarget += lbVelocity
    lbVelocity *= LB_FRICTION
    if (Math.abs(lbVelocity) < 0.05) lbVelocity = 0
  }
  const metrics = lightboxMetrics()
  if (metrics && !metrics.loops) {
    let { min, max } = metrics.bounds
    if (lbPinScroll != null) {
      min = Math.min(min, lbPinScroll)
      max = Math.max(max, lbPinScroll)
    }
    if (lbTarget < min || lbTarget > max) {
      lbTarget = Math.min(max, Math.max(min, lbTarget))
      lbVelocity = 0
    }
    if (lbScroll < min || lbScroll > max) {
      lbScroll = Math.min(max, Math.max(min, lbScroll))
      lbPrevScroll = lbScroll
    }
  }
  const follow = reduce ? 1 : lbDragging && lbDragType !== 'mouse' ? LB_TOUCH_EASE : LB_EASE
  lbScroll += (lbTarget - lbScroll) * follow
  lbPrevScroll = lbScroll
  lbEnergy += (0 - lbEnergy) * LB_SHRINK_DECAY
  if (lbEnergy < 0.01) lbEnergy = 0
  layoutLightbox()
  lbRaf = requestAnimationFrame(tickLightbox)
}

const onLightboxWheel = (event: WheelEvent) => {
  if (!showLightbox.value) return
  event.preventDefault()
  event.stopPropagation()
  if (lbIntroOn || lbArrive) return
  lbPinScroll = null
  const metrics = lightboxMetrics()
  if (metrics && !metrics.loops && metrics.bounds.min === metrics.bounds.max) return
  lbTarget += (event.deltaY || event.deltaX) * LB_WHEEL
  lbVelocity = 0
}

const startLightbox = () => {
  const stage = gridRef.value
  if (lbLoopOn || !stage) return
  lbLoopOn = true
  stage.addEventListener('wheel', onLightboxWheel, { passive: false })
  lbRaf = requestAnimationFrame(tickLightbox)
}

const stopLightbox = () => {
  lbArriveGen += 1
  if (lbArriveTimer) window.clearTimeout(lbArriveTimer)
  lbArriveTimer = 0
  lbArrive = null
  lbPinScroll = null
  lbLoopOn = false
  lbDragging = false
  if (lbRaf) cancelAnimationFrame(lbRaf)
  lbRaf = 0
  if (lightboxSettleTimer) window.clearTimeout(lightboxSettleTimer)
  lightboxSettleTimer = 0
  lightboxSettled.value = false
  gridRef.value?.removeEventListener('wheel', onLightboxWheel)
  window.removeEventListener('pointermove', onLightboxPointerMove)
  window.removeEventListener('pointerup', onLightboxPointerUp)
  window.removeEventListener('pointercancel', onLightboxPointerUp)
}

const onLightboxPointerDown = (event: PointerEvent) => {
  if (lbIntroOn || lbArrive) return
  if (event.button !== 0 && event.pointerType === 'mouse') return
  if (lbDragging) return
  lbSuppressClick = false
  lbDragging = true
  lbPointerId = event.pointerId
  lbDragType = event.pointerType || 'mouse'
  lbDragLastX = event.clientX
  lbDragDist = 0
  lbDragVel = 0
  lbVelocity = 0
  lbDragMoveT = performance.now()
  window.addEventListener('pointermove', onLightboxPointerMove)
  window.addEventListener('pointerup', onLightboxPointerUp)
  window.addEventListener('pointercancel', onLightboxPointerUp)
}

const onLightboxPointerMove = (event: PointerEvent) => {
  if (!lbDragging || event.pointerId !== lbPointerId) return
  const sens = lbDragType === 'mouse' ? LB_DRAG : LB_TOUCH_DRAG
  const dx = event.clientX - lbDragLastX
  lbDragLastX = event.clientX
  if (lbPinScroll != null && dx !== 0) lbPinScroll = null
  lbDragDist += Math.abs(dx)
  lbTarget -= dx * sens
  lbDragVel = lbDragVel * 0.6 + -dx * sens * 0.4
  lbDragMoveT = performance.now()
}

const onLightboxPointerUp = (event: PointerEvent) => {
  if (!lbDragging || event.pointerId !== lbPointerId) return
  lbDragging = false
  window.removeEventListener('pointermove', onLightboxPointerMove)
  window.removeEventListener('pointerup', onLightboxPointerUp)
  window.removeEventListener('pointercancel', onLightboxPointerUp)
  lbVelocity = performance.now() - lbDragMoveT > LB_FLICK_IDLE_MS ? 0 : lbDragVel
  lbDragVel = 0
  const slop = lbDragType === 'mouse' ? LB_CLICK_SLOP : LB_TOUCH_SLOP
  lbSuppressClick = lbDragDist > slop
}

const onLightboxClick = (event: MouseEvent) => {
  if (!lbSuppressClick) return
  lbSuppressClick = false
  event.preventDefault()
  event.stopPropagation()
}

watch(showLightbox, async (on) => {
  stopLightbox()
  if (!on || !import.meta.client) return
  await nextTick()
  // Open lays the row out itself and starts the loop once the pile has landed.
  if (isFlipping.value) return
  resetLightboxScroll()
  layoutLightbox()
  startLightbox()
  queueLightboxSettle()
})

watch([isFlipping, viewFlipBusy], () => {
  if (!showLightbox.value) return
  queueLightboxSettle()
})

watch(
  () => freeformEntries.value.map((entry) => entry.item.id).join('\n'),
  async (now, prev) => {
    if (!showLightbox.value || !import.meta.client || isFlipping.value || lbIntroOn) return
    const prevIds = new Set((prev || '').split('\n').filter(Boolean))
    const nowIds = new Set(now.split('\n').filter(Boolean))
    const removed = [...prevIds].some((id) => !nowIds.has(id))
    const from = new Map<string, { left: number; top: number; w: number; h: number }>()
    const stage = gridRef.value
    if (removed && stage) {
      const stageBox = stage.getBoundingClientRect()
      for (const node of stage.querySelectorAll<HTMLElement>('.stack__lightbox-item')) {
        const id = node.dataset.lbId || ''
        if (!id || !nowIds.has(id) || node.style.visibility === 'hidden') continue
        const match = /translate3d\(\s*([-\d.]+)px,\s*([-\d.]+)px/.exec(node.style.transform)
        const rect = node.getBoundingClientRect()
        from.set(`${node.dataset.lbRep || '0'}:${id}`, {
          left: match ? Number(match[1]) : rect.left - stageBox.left,
          top: match ? Number(match[2]) : rect.top - stageBox.top,
          w: rect.width,
          h: rect.height,
        })
      }
    }
    await nextTick()
    if (lbArrive) {
      layoutLightbox()
      return
    }
    if (from.size) lbShift = { at: performance.now(), from }
    layoutLightbox()
  },
  { flush: 'pre' },
)

const tweenLightboxStep = (duration: number, ease: string, apply: (t: number) => void) =>
  new Promise<void>((resolve) => {
    if (lbArriveTimer) window.clearTimeout(lbArriveTimer)
    const easeFn = gsap.parseEase(ease)
    const total = duration * 1000
    let elapsed = 0
    let last = performance.now()
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      if (lbArriveTimer) window.clearTimeout(lbArriveTimer)
      lbArriveTimer = 0
      resolve()
    }
    const frame = () => {
      if (settled || !lbArrive) {
        finish()
        return
      }
      const now = performance.now()
      elapsed += Math.max(0, now - last)
      last = now
      const u = total > 0 ? Math.min(1, elapsed / total) : 1
      apply(easeFn(u))
      if (u >= 1 || !lbArrive) {
        finish()
        return
      }
      lbArriveTimer = window.setTimeout(frame, 16)
    }
    frame()
  })

const lightboxGroupScroll = () => {
  const metrics = lightboxMetrics()
  if (!metrics) return lbScroll
  const mid = Math.max(0, metrics.total - LB_GAP) / 2
  if (metrics.loops) return mid
  return Math.min(metrics.bounds.max, Math.max(metrics.bounds.min, mid))
}

const snapshotLightboxBoxes = () => {
  const from = new Map<string, { left: number; top: number; w: number; h: number }>()
  const stage = gridRef.value
  if (!stage) return from
  const half = stage.clientWidth / 2
  const best = new Map<string, number>()
  for (const node of stage.querySelectorAll<HTMLElement>('.stack__lightbox-item')) {
    if (node.style.visibility === 'hidden') continue
    const id = node.dataset.lbId || ''
    if (!id) continue
    const match = /translate3d\(\s*([-\d.]+)px,\s*([-\d.]+)px/.exec(node.style.transform)
    const rect = node.getBoundingClientRect()
    const stageBox = stage.getBoundingClientRect()
    const left = match ? Number(match[1]) : rect.left - stageBox.left
    const top = match ? Number(match[2]) : rect.top - stageBox.top
    const w = Number.parseFloat(node.style.width) || rect.width
    const h = Number.parseFloat(node.style.height) || rect.height
    const dist = Math.abs(left + w / 2 - half)
    if ((best.get(id) ?? Infinity) <= dist) continue
    best.set(id, dist)
    from.set(id, { left, top, w, h })
  }
  return from
}

const pinLightboxItem = (id: string) => {
  const metrics = lightboxMetrics()
  const index = freeformEntries.value.findIndex((entry) => entry.item.id === id)
  if (!metrics || index < 0) return lbScroll
  return metrics.offsets[index] + metrics.slotW[index] / 2 - LB_GAP / 2
}

/** Align the row, open a gap at the viewport center, then scale the upload into it. */
const playLightboxUpload = async (boardId: string, item: BucketItem) => {
  const reduce =
    import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const gen = ++lbArriveGen
  if (lbArriveTimer) window.clearTimeout(lbArriveTimer)
  lbArriveTimer = 0
  let added = false
  const commit = () => {
    if (added) return
    added = true
    addItemToMoodboard(boardId, item)
  }
  const still = () => gen === lbArriveGen && showLightbox.value && lbArrive
  if (reduce || lbIntroOn || isFlipping.value || viewFlipBusy.value) {
    commit()
    await nextTick()
    if (gen !== lbArriveGen || !showLightbox.value) return
    const center = pinLightboxItem(item.id)
    lbVelocity = 0
    lbEnergy = 0
    lbScroll = lbTarget = lbPrevScroll = center
    lbPinScroll = center
    layoutLightbox()
    return
  }

  lbShift = null
  lbVelocity = 0
  lbEnergy = 0
  lbArrive = {
    id: item.id,
    phase: 'align',
    t: 0,
    alignScroll: lbScroll,
    pinScroll: lbScroll,
    from: new Map(),
  }
  const dest = lightboxGroupScroll()
  const fromScroll = lbScroll
  if (Math.abs(dest - fromScroll) > 1 && freeformEntries.value.length) {
    await tweenLightboxStep(0.48, 'power2.inOut', (t) => {
      if (!lbArrive || lbArrive.phase !== 'align') return
      const s = fromScroll + (dest - fromScroll) * t
      lbScroll = lbTarget = lbPrevScroll = s
      lbVelocity = 0
      layoutLightbox()
    })
  } else {
    lbScroll = lbTarget = lbPrevScroll = dest
    layoutLightbox()
  }
  if (gen !== lbArriveGen || !showLightbox.value) {
    if (!added) commit()
    return
  }

  const from = snapshotLightboxBoxes()
  const heldIndex = lightboxIndex.value + 1
  lbArrive.from = from
  lbArrive.alignScroll = lbScroll
  lbArrive.pinScroll = lbScroll
  lbArrive.phase = 'open'
  lbArrive.t = 0
  commit()
  if (from.size) lightboxIndex.value = heldIndex
  await nextTick()
  if (!still()) return
  lbArrive.pinScroll = pinLightboxItem(item.id)
  layoutLightbox()

  if (from.size) {
    await tweenLightboxStep(0.62, 'power2.inOut', (t) => {
      if (!lbArrive || lbArrive.phase !== 'open') return
      lbArrive.t = t
      layoutLightbox()
    })
    if (!still()) return
    await wait(90)
    if (!still()) return
  }

  lbArrive.phase = 'scale'
  lbArrive.t = 0
  lbScroll = lbTarget = lbPrevScroll = lbArrive.pinScroll
  layoutLightbox()
  await tweenLightboxStep(0.5, 'power3.out', (t) => {
    if (!lbArrive || lbArrive.phase !== 'scale') return
    lbArrive.t = t
    layoutLightbox()
  })
  if (gen !== lbArriveGen) return
  const pin = lbArrive?.pinScroll ?? lbScroll
  lbArrive = null
  if (!showLightbox.value) return
  lbVelocity = 0
  lbEnergy = 0
  lbScroll = lbTarget = lbPrevScroll = pin
  lbPinScroll = pin
  layoutLightbox()
}

const freeformStyle = (id: string) => {
  const place = freeformLayouts.value[freeformBoardId()]?.[id]
  if (!place) return undefined
  const sw = freeformBounds.value.w
  const sh = freeformBounds.value.h
  const aspect = freeformAspects.value[id] || 1.15
  const shown =
    place.image || sw < 2 || sh < 2 ? place : toImagePlace(place, aspect, sw, sh)
  let width = shown.w * sw
  let left = shown.x * sw
  // Stored fractions come from a wide stage, so on a phone they are either tiny
  // or, once resized, wider than the screen. Keep every card inside the plane.
  if (sw >= 2 && sw <= 767) {
    const maxW = Math.max(48, sw - 24)
    const cells = cellsForPlace(place)
    const floor = Math.min(maxW, MATRIX_DOT * cells)
    width = Math.min(maxW, Math.max(width, floor))
    left = Math.min(Math.max(8, left), Math.max(8, sw - width - 8))
  }
  const height = width / aspect
  return {
    left: `${left}px`,
    top: `${shown.y * sh}px`,
    width: `${width}px`,
    height: `${height}px`,
    zIndex: shown.z,
  }
}

const noteFreeformAspect = (id: string, aspect: number) => {
  if (!id || !Number.isFinite(aspect) || aspect <= 0) return false
  if (freeformAspects.value[id] === aspect) return false
  freeformAspects.value = { ...freeformAspects.value, [id]: aspect }
  return true
}

const onFreeImageLoad = (id: string, event: Event) => {
  if (isFlipping.value || viewFlipBusy.value) return
  const img = event.target
  if (!(img instanceof HTMLImageElement) || !img.naturalWidth || !img.naturalHeight) return
  noteFreeformAspect(id, img.naturalWidth / img.naturalHeight)
  if (showLightbox.value) layoutLightbox()
}

/** Gallery cycling keeps the card's current width instead of reapplying the arrival cap. */
const onFreeformCycle = (id: string, direction: 1 | -1) => {
  const place = freeformLayouts.value[freeformBoardId()]?.[id]
  if (place?.fitted) {
    patchFreeform(id, { fitted: false })
    persistFreeformLayouts()
  }
  cycleItemImage(id, direction)
}

/** Pile images are already decoded — size the freeform cards before Flip measures them. */
const seedFreeformAspects = () => {
  const pile = pileRef.value
  if (!pile) return
  const next = { ...freeformAspects.value }
  let changed = false
  for (const img of pile.querySelectorAll<HTMLImageElement>('.stack__pile-image')) {
    const id = img.closest('[data-item-id]')?.getAttribute('data-item-id') || ''
    if (!id || !img.naturalWidth || !img.naturalHeight) continue
    const aspect = img.naturalWidth / img.naturalHeight
    if (next[id] === aspect) continue
    next[id] = aspect
    changed = true
  }
  if (changed) freeformAspects.value = next
}

const freeformBoundsReady = ref(false)

const measureFreeformPlane = () => {
  const plane = freeformPlane.value
  if (!plane) return
  const rect = plane.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return
  freeformBounds.value = { w: rect.width, h: rect.height }
  freeformBoundsReady.value = true
  spreadStoredFreeform()
}

const refitFittedPlace = (id: string) => {
  const boardId = freeformBoardId()
  const place = freeformLayouts.value[boardId]?.[id]
  if (!place?.fitted) return false
  const { w: sw, h: sh } = planeExtent()
  if (sw < 2 || sh < 2) return false
  const aspect = freeformAspects.value[id] || 1
  const wf = cappedWidthFraction(aspect, sw, sh, cellsForPlace(place))
  if (Math.abs(wf - place.w) < 0.004) return false
  patchFreeform(id, { w: wf })
  return true
}

const refitFittedPlaces = () => {
  const board = freeformLayouts.value[freeformBoardId()]
  if (!board) return
  let changed = false
  for (const id of Object.keys(board)) {
    if (refitFittedPlace(id)) changed = true
  }
  if (changed) persistFreeformLayouts()
}

let freeformSpreadDone = false

const spreadStoredFreeform = () => {
  if (!import.meta.client || freeformSpreadDone) return
  try {
    if (localStorage.getItem(FREEFORM_VERSION_KEY) === FREEFORM_SPREAD_VERSION) {
      freeformSpreadDone = true
      return
    }
  } catch {
    freeformSpreadDone = true
    return
  }
  const { w: sw, h: sh } = planeExtent()
  if (sw < 2 || sh < 2) return
  const layouts: Record<string, Record<string, FreeformPlace>> = { ...freeformLayouts.value }
  for (const [boardId, board] of Object.entries(layouts)) {
    if (!board) continue
    const ids = Object.keys(board).sort((a, b) => (board[a]?.z || 0) - (board[b]?.z || 0))
    const next: Record<string, FreeformPlace> = {}
    ids.forEach((id, index) => {
      next[id] = scatterPlace(id, board[id]?.z || 0, next, sizeForArrival(index + 1))
    })
    layouts[boardId] = next
  }
  freeformLayouts.value = layouts
  persistFreeformLayouts()
  try {
    localStorage.setItem(FREEFORM_VERSION_KEY, FREEFORM_SPREAD_VERSION)
  } catch {
    /* ignore quota */
  }
  freeformSpreadDone = true
}

/** Rewrite padded-card saves as the picture box once aspect and plane are known. */
const migrateFreeformImageBoxes = () => {
  if (!freeformBoundsReady.value) return
  const sw = freeformBounds.value.w
  const sh = freeformBounds.value.h
  const boardId = freeformBoardId()
  const current = freeformLayouts.value[boardId]
  if (!current || sw < 2 || sh < 2) return
  let changed = false
  const next = { ...current }
  for (const [id, place] of Object.entries(current)) {
    if (place.image) continue
    const aspect = freeformAspects.value[id]
    if (!aspect) continue
    next[id] = toImagePlace(place, aspect, sw, sh)
    changed = true
  }
  if (!changed) return
  freeformLayouts.value = { ...freeformLayouts.value, [boardId]: next }
  persistFreeformLayouts()
}

const commitImagePlace = (id: string) => {
  const boardId = freeformBoardId()
  const place = freeformLayouts.value[boardId]?.[id]
  if (!place || place.image) return place
  const sw = freeformBounds.value.w
  const sh = freeformBounds.value.h
  if (sw < 2 || sh < 2) return place
  const aspect = freeformAspects.value[id] || 1.15
  patchFreeform(id, toImagePlace(place, aspect, sw, sh))
  return freeformLayouts.value[boardId]?.[id]
}

const resizeCursorFor = (corner: FreeformCorner) =>
  corner === 'tl' || corner === 'br' ? 'nwse' : 'nesw'

const armResizeCursor = (corner: FreeformCorner) => {
  if (!import.meta.client) return
  document.documentElement.dataset.resizeCursor = resizeCursorFor(corner)
}

const clearResizeCursor = () => {
  if (!import.meta.client || freeformGesture?.kind === 'resize') return
  delete document.documentElement.dataset.resizeCursor
}

const endFreeformGesture = () => {
  window.removeEventListener('pointermove', onFreeformPointerMove)
  window.removeEventListener('pointerup', onFreeformPointerUp)
  window.removeEventListener('pointercancel', onFreeformPointerUp)
  if (freeformGesture?.kind === 'drag' && freeformGesture.moved) suppressFreeClick = true
  freeformGesture = null
  freeformHandleId.value = null
  document.documentElement.classList.remove('stack-freeform-dragging')
  clearResizeCursor()
  persistFreeformLayouts()
}

const onFreeformPointerMove = (event: PointerEvent) => {
  const gesture = freeformGesture
  if (!gesture) return
  const sw = freeformBounds.value.w
  const sh = freeformBounds.value.h
  if (gesture.kind === 'drag') {
    const dx = (event.clientX - gesture.px) / sw
    const dy = (event.clientY - gesture.py) / sh
    if (!gesture.moved && Math.hypot(event.clientX - gesture.px, event.clientY - gesture.py) > 4) {
      gesture.moved = true
      raiseFreeform(gesture.id)
    }
    patchFreeform(gesture.id, {
      x: Math.min(0.92, Math.max(-0.2, gesture.x + dx)),
      y: Math.min(0.92, Math.max(-0.08, gesture.y + dy)),
    })
    return
  }
  if (sw < 2 || sh < 2 || !gesture.corner) return
  const aspect = freeformAspects.value[gesture.id] || 1.15
  const fromLeft = gesture.corner === 'tl' || gesture.corner === 'bl'
  const fromTop = gesture.corner === 'tl' || gesture.corner === 'tr'
  const alongX = (fromLeft ? -1 : 1) * (event.clientX - gesture.px)
  const alongY = (fromTop ? -1 : 1) * (event.clientY - gesture.py)
  const fromX = alongX
  const fromY = alongY * aspect
  const deltaW = Math.abs(fromY) > Math.abs(fromX) ? fromY : fromX
  const imageW = gesture.w * sw
  const imageH = imageW / aspect
  const imageX = gesture.x * sw
  const imageY = gesture.y * sh
  const nextW = Math.min(
    0.62 * sw * FREEFORM_INNER,
    Math.max(0.08 * sw * FREEFORM_INNER, imageW + deltaW),
  )
  const nextH = nextW / aspect
  const fixX = fromLeft ? imageX + imageW : imageX
  const fixY = fromTop ? imageY + imageH : imageY
  patchFreeform(gesture.id, {
    x: (fromLeft ? fixX - nextW : fixX) / sw,
    y: (fromTop ? fixY - nextH : fixY) / sh,
    w: nextW / sw,
    image: true,
    fitted: false,
  })
}

const onFreeformPointerUp = () => {
  endFreeformGesture()
}

const bindFreeformGesture = (gesture: FreeformGesture) => {
  stopTidyMotion(true)
  freeformGesture = gesture
  document.documentElement.classList.toggle('stack-freeform-dragging', gesture.kind === 'drag')
  window.addEventListener('pointermove', onFreeformPointerMove)
  window.addEventListener('pointerup', onFreeformPointerUp)
  window.addEventListener('pointercancel', onFreeformPointerUp)
}

const onFreePointerDown = (event: PointerEvent, id: string) => {
  if (event.button !== 0) return
  const target = event.target
  if (
    target instanceof Element &&
    target.closest('.stack__cell-ctrl, .stack__free-handle, .add-btn')
  ) {
    return
  }
  const place = commitImagePlace(id)
  if (!place) return
  bindFreeformGesture({
    kind: 'drag',
    id,
    px: event.clientX,
    py: event.clientY,
    x: place.x,
    y: place.y,
    moved: false,
  })
}

const onFreeResizeDown = (event: PointerEvent, id: string, corner: FreeformCorner) => {
  if (event.button !== 0) return
  event.preventDefault()
  const place = commitImagePlace(id)
  if (!place) return
  raiseFreeform(id)
  freeformHandleId.value = id
  const next = freeformLayouts.value[freeformBoardId()]?.[id] || place
  armResizeCursor(corner)
  const aspect = freeformAspects.value[id] || 1.15
  bindFreeformGesture({
    kind: 'resize',
    id,
    corner,
    px: event.clientX,
    py: event.clientY,
    x: next.x,
    y: next.y,
    w: next.w,
    h: (next.w * freeformBounds.value.w) / aspect,
  })
}

const onFreeClick = (item: BucketItem, event: MouseEvent) => {
  if (suppressFreeClick) {
    suppressFreeClick = false
    event.preventDefault()
    event.stopPropagation()
    return
  }
  void openProduct(item, event)
}

watch(
  () =>
    [
      activeMoodboardId.value,
      ...selectionEntries.value.map((entry) => entry.item.id),
    ].join('|'),
  () => syncFreeformPlacements(),
  { immediate: true },
)

watch([freeformBounds, freeformAspects, freeformBoundsReady], () => {
  migrateFreeformImageBoxes()
  spreadStoredFreeform()
  refitFittedPlaces()
})

watch(
  showFreeform,
  (show) => {
    if (!import.meta.client) return
    if (!show) {
      freeformRo?.disconnect()
      freeformRo = null
      return
    }
    const plane = freeformPlane.value
    if (!plane) return
    const measure = () => {
      if (isFlipping.value || viewFlipBusy.value) return
      const rect = plane.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) return
      freeformBounds.value = { w: rect.width, h: rect.height }
      freeformBoundsReady.value = true
    }
    measure()
    freeformRo?.disconnect()
    freeformRo = new ResizeObserver(measure)
    freeformRo.observe(plane)
  },
  { flush: 'post' },
)

watch(cartIsFreeform, async (freeform) => {
  if (freeform || !import.meta.client || viewFlipBusy.value) return
  await nextTick()
  syncCellSize()
})

const showBoardsGrid = computed(
  () =>
    stagePresent.value &&
    panelTab.value === 'boards' &&
    boardsGridEntries.value.length > 0,
)

/** All saved boards — global boards pile (not per-selection). */
const boardsRailList = computed(() =>
  boards.value
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)

/** Boards cart cells — live boards + undo placeholders. */
const boardsGridEntries = computed(() => boardsCartEntries())

const boardsCountLabel = computed(() => {
  const n = boardsGridEntries.value.filter((entry) => entry.kind === 'board').length
  return `${n} ${n === 1 ? 'board' : 'boards'}`
})

/** Keep pile + grid on the same square cell size so Flip doesn’t rescale. */
const layoutLocked = ref(false)
const frozenCellSize = ref(0)
const frozenCols = ref(0)
const frozenBoardSpan = ref<{ cols: number; rows: number } | null>(null)

/** Board footprint in the square grid. */
const boardSpan = computed(() => {
  if (frozenBoardSpan.value) return frozenBoardSpan.value
  return stackCols.value >= 6 ? { cols: 3, rows: 2 } : { cols: 1, rows: 1 }
})

const boardCellStyle = computed(() => {
  const { cols, rows } = boardSpan.value
  return {
    gridColumn: `span ${cols}`,
    gridRow: `span ${rows}`,
    '--board-span-cols': String(cols),
    '--board-span-rows': String(rows),
  }
})

const boardCellClass = (entry: SelectionBoardEntry) => {
  if (entry.kind === 'undo') {
    const phase = cellPhase.value[entry.key]
    return {
      'stack__cell--undo': true,
      'stack__cell--undo-ready': phase === 'undo-ready',
      'stack__cell--undo-leaving': phase === 'undo-leaving',
    }
  }
  const phase = cellPhase.value[entry.board.id]
  return {
    'stack__cell--scale-out': phase === 'scale-out',
    'stack__cell--scale-in': phase === 'scale-in',
    'stack__cell--scaled-in': phase === 'scaled-in',
  }
}

/** TEMP: hide My Boards pile until the feature is ready again. */
const BOARDS_RAIL_ENABLED = false

const showBoardsRail = computed(
  () =>
    BOARDS_RAIL_ENABLED &&
    boardsRailList.value.length > 0 &&
    !isMoodboard.value &&
    // Stay mounted under selection + boards carts so close never remounts/pops
    (keepBoardsPileForFlip.value ||
      stagePresent.value ||
      !isOpen.value),
)

/** Oldest → newest so the newest board sits on top of the pile. */
const boardFlipId = (id: string) => `board:${id}`

const boardsPileCards = computed(() => boardsRailList.value.slice().reverse())

const boardsGridFlipIds = computed(() =>
  boardsGridEntries.value
    .filter((entry): entry is Extract<SelectionBoardEntry, { kind: 'board' }> =>
      entry.kind === 'board',
    )
    .map((entry) => boardFlipId(entry.board.id)),
)

const boardsPileRef = ref<HTMLElement | null>(null)
const keepBoardsPileForFlip = ref(false)
const boardsPileFanned = ref(false)

/** Props Flip.fit / Flip.from leave on pile cards (blocks CSS hover transitions). */
const BOARD_PILE_CLEAR_PROPS =
  'transform,x,y,z,rotation,scale,scaleX,scaleY,top,left,right,bottom,width,height,maxWidth,maxHeight,position,margin,zIndex,opacity,visibility,transformOrigin'

/**
 * Strip Flip leftovers without remounting (remount flashes).
 * transition:none while clearing so the snap isn’t animated, then restore CSS transitions.
 */
const sanitizeBoardsPileCards = () => {
  if (!import.meta.client) return
  const cards = boardsPileRef.value?.querySelectorAll<HTMLElement>(
    '.stack__pile-card--board',
  )
  if (!cards?.length) return
  gsap.killTweensOf(cards)
  cards.forEach((card) => {
    card.style.setProperty('transition', 'none')
  })
  gsap.set(cards, { clearProps: BOARD_PILE_CLEAR_PROPS })
  cards.forEach((card) => {
    ;[
      'transform',
      'translate',
      'rotate',
      'scale',
      'top',
      'left',
      'right',
      'bottom',
      'width',
      'height',
      'max-width',
      'max-height',
      'position',
      'margin',
      'z-index',
      'opacity',
      'visibility',
      'transform-origin',
    ].forEach((prop) => card.style.removeProperty(prop))
  })
  void boardsPileRef.value?.offsetHeight
  cards.forEach((card) => {
    card.style.removeProperty('transition')
  })
}

/** Salt so under-cards reshuffle tilt like the selection pile. */
const boardsPileSalt = computed(() =>
  boardsPileCards.value.map((entry) => entry.id).join('|'),
)

/**
 * Boards pile — same rest offset + hover fan/rotation as the selection stack.
 */
const boardStackCardStyle = (boardId: string) => {
  const cards = boardsPileCards.value
  const index = cards.findIndex((entry) => entry.id === boardId)
  const total = Math.max(cards.length, 1)
  const t = total <= 1 ? 0 : Math.max(index, 0) / (total - 1)
  const x = (t - 0.5) * 10
  const y = (0.5 - t) * 6
  const isTop = index === total - 1
  const rot = isTop
    ? hashAngle(boardId)
    : hashAngle(boardId, boardsPileSalt.value)
  const fan = pileFanOffset(boardId, Math.max(index, 0), total)
  const hoverX = fan ? x + fan.x : x
  const hoverY = fan ? y + fan.y : y
  const hoverExtra = rot === 0 ? -2 : Math.sign(rot) * 2
  const hoverRot = isTop ? rot + hoverExtra : fan ? rot + fan.r : rot
  const board = index >= 0 ? cards[index] : null
  const aspect =
    board?.previewAspect && board.previewAspect > 0 ? board.previewAspect : 16 / 9

  return {
    '--pile-x': `${x}px`,
    '--pile-y': `${y}px`,
    '--pile-r': `${rot}deg`,
    '--pile-scale': '1',
    '--pile-hover-x': `${hoverX}px`,
    '--pile-hover-y': `${hoverY}px`,
    '--pile-hover-r': `${hoverRot}deg`,
    '--pile-hover-scale': '1',
    '--board-aspect': String(aspect),
    zIndex: index + 1,
  }
}

/** Label over the boards pile — hidden while the cart is open / flipping. */
const showBoardsLabel = computed(
  () =>
    boardsPileCards.value.length > 0 &&
    !isFlipping.value &&
    !stagePresent.value &&
    !isOpen.value &&
    !isMoodboard.value &&
    !keepBoardsPileForFlip.value,
)

const onBoardsPileEnter = async () => {
  if (isFlipping.value || keepBoardsPileForFlip.value) return
  // Seed hover vars while still at rest, then fan so transform interpolates
  pileFanSeed.value += 1
  await nextTick()
  boardsPileFanned.value = true
}

const onBoardsPileLeave = () => {
  if (isFlipping.value || keepBoardsPileForFlip.value) return
  boardsPileFanned.value = false
}

const onRemoveBoardClick = async (board: SavedBoard) => {
  const id = board.id
  if (cellPhase.value[id] || bulkBusy.value) return
  const undoKey = `board::${id}`
  setCellPhase(id, 'scale-out')
  await wait(CELL_SCALE_MS)
  if (cellPhase.value[id] !== 'scale-out') return
  softRemoveBoard(id)
  clearCellPhase(id)
  await nextTick()
  await waitFrames(2)
  if (!boardsGridEntries.value.some((e) => e.kind === 'undo' && e.key === undoKey)) {
    return
  }
  await wait(UNDO_ENTER_DELAY_MS)
  if (!boardsGridEntries.value.some((e) => e.kind === 'undo' && e.key === undoKey)) {
    return
  }
  setCellPhase(undoKey, 'undo-ready')
}

const onUndoBoardClick = async (key: string, board: SavedBoard) => {
  const phase = cellPhase.value[key]
  if (
    bulkBusy.value ||
    phase === 'undo-leaving' ||
    phase === 'scale-in' ||
    phase === 'scaled-in'
  ) {
    return
  }
  setCellPhase(key, 'undo-leaving')
  await wait(UNDO_FADE_MS)
  if (cellPhase.value[key] !== 'undo-leaving') return
  undoBoardRemove(key)
  clearCellPhase(key)
  const id = board.id
  setCellPhase(id, 'scale-in')
  await nextTick()
  await waitFrames(2)
  if (cellPhase.value[id] !== 'scale-in') return
  setCellPhase(id, 'scaled-in')
  await wait(CELL_SCALE_MS)
  if (cellPhase.value[id] === 'scaled-in') clearCellPhase(id)
}

const sendBoardEnquiry = (board: SavedBoard) => {
  if (!board.placements.length && !board.preview) return
  openFromMoodboard(board.placements, board.preview || null)
}

const onBoardsPileClick = () => {
  const top = boardsPileCards.value[boardsPileCards.value.length - 1]
  if (top) setActiveBoard(top.id)
  void openFromBoardsPile()
}

/** All settled items in the active pile (reversed so newest sits on top) — Flip ids. */
const pilePreview = computed(() => settledItems.value.slice().reverse())

const gridDims = computed(() => {
  if (panelTab.value === 'boards') {
    const span = boardSpan.value
    const n = Math.max(boardsGridEntries.value.length, 1)
    const cols = stackCols.value
    const cellsPerBoard = span.cols * span.rows
    const rows = Math.ceil((n * cellsPerBoard) / cols) || span.rows
    return { cols, rows }
  }
  const n = Math.max(
    (cartIsFreeform.value ? selectionEntries.value : orderEntries.value).length,
    1,
  )
  const cols = stackCols.value
  const rows = Math.ceil(n / cols)
  return { cols, rows }
})

const softEnterStyle = (index: number) => {
  const delay =
    panelTab.value === 'boards'
      ? staggerDelayForBoardIndex(index, 'open')
      : staggerDelayForIndex(index, 'open')
  return { animationDelay: `${delay}s` }
}

const lockStackLayout = () => {
  syncCellSize()
  frozenCellSize.value = cellSizePx.value
  frozenCols.value = stackCols.value
  frozenBoardSpan.value =
    stackCols.value >= 6 ? { cols: 3, rows: 2 } : { cols: 1, rows: 1 }
  layoutLocked.value = true
}

const unlockStackLayout = () => {
  layoutLocked.value = false
  frozenCellSize.value = 0
  frozenCols.value = 0
  frozenBoardSpan.value = null
}

const stackCssVars = computed(() => {
  const size =
    layoutLocked.value && frozenCellSize.value > 0
      ? frozenCellSize.value
      : cellSizePx.value
  const cols =
    layoutLocked.value && frozenCols.value > 0
      ? frozenCols.value
      : stackCols.value
  return {
    '--stack-cols': String(cols),
    '--stack-cell-size': size > 0 ? `${size}px` : `calc(100vw / ${cols})`,
    '--stack-cell-pad': STACK_CELL_PAD,
  }
})

const gridCols = computed(() =>
  layoutLocked.value && frozenCols.value > 0
    ? frozenCols.value
    : stackCols.value,
)

const gridTrackClass = computed(() =>
  showListCart.value ? undefined : `stack__grid-track--cols-${gridCols.value}`,
)

const gridStyle = computed(() => {
  if (showListCart.value) {
    return {
      gridTemplateColumns: '1fr',
      gridAutoRows: 'auto',
    }
  }
  const size =
    layoutLocked.value && frozenCellSize.value > 0
      ? frozenCellSize.value
      : cellSizePx.value
  const cols = gridCols.value
  const track = size > 0 ? `${size}px` : 'var(--stack-cell-size)'
  return {
    gridTemplateColumns: `repeat(${cols}, ${track})`,
    gridAutoRows: track,
  }
})

const syncCellSize = () => {
  if (!import.meta.client || layoutLocked.value) return
  // Keep boards column count through close Flip (isOpen drops before stage fades)
  const boardsMode =
    panelTab.value === 'boards' &&
    (isOpen.value || stagePresent.value || keepBoardsPileForFlip.value || isFlipping.value)
  stackCols.value = boardsMode
    ? boardsGridColsForWidth(window.innerWidth)
    : stackColsForWidth(window.innerWidth)
  const cols = stackCols.value
  const grid = gridRef.value
  if (grid) {
    cellSizePx.value = grid.clientWidth / cols
    return
  }
  cellSizePx.value = window.innerWidth / cols
}

/** Stable-ish tilt from id (+ optional salt so underneath cards reshuffle when top changes). */
const hashAngle = (id: string, salt = '') => {
  const key = salt ? `${id}::${salt}` : id
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0
  return ((h % 11) - 5) * 0.9 // about -4.5° … 4.5°
}

/** Rest pose for a pile card (matches pileCardStyle without fan / landing overrides). */
const pileRestPose = (id: string, index: number, total: number, salt: string) => {
  const t = total <= 1 ? 0 : index / (total - 1)
  const x = (t - 0.5) * 10
  const y = (0.5 - t) * 6
  const isTop = index === total - 1
  const rot = isTop ? hashAngle(id) : hashAngle(id, salt)
  return { x, y, rot }
}

/** Pad for pile landings — reads the rail’s stack pad. */
const readStackCellPad = (cellSize?: number) => {
  const size = cellSize || cellSizePx.value || 100
  if (!import.meta.client) return (size * STACK_CELL_PAD_PCT) / 100
  const padEl =
    document.querySelector('.stack__rail') || document.querySelector('.stack')
  if (!padEl) return (size * STACK_CELL_PAD_PCT) / 100
  const raw = getComputedStyle(padEl).getPropertyValue('--stack-cell-pad').trim()
  if (raw.endsWith('%')) {
    const pct = Number.parseFloat(raw)
    return (size * (Number.isFinite(pct) ? pct : STACK_CELL_PAD_PCT)) / 100
  }
  const px = Number.parseFloat(raw)
  return Number.isFinite(px) ? px : (size * STACK_CELL_PAD_PCT) / 100
}

/** Visual image size inside a padded square stack cell (natural aspect ratio). */
const fitStackContentSize = (natW: number, natH: number, cellSize: number) => {
  const pad = readStackCellPad(cellSize)
  const max = Math.max(1, cellSize - pad * 2)
  const w = Math.max(1, natW)
  const h = Math.max(1, natH)
  const scale = Math.min(max / w, max / h)
  return { width: w * scale, height: h * scale }
}

const readImageNaturalSize = async (
  img: HTMLImageElement | null,
  url: string,
): Promise<{ w: number; h: number }> => {
  if (img?.naturalWidth && img.naturalHeight) {
    return { w: img.naturalWidth, h: img.naturalHeight }
  }
  if (!import.meta.client || !url) return { w: 1, h: 1 }
  const probe = new Image()
  probe.src = url
  try {
    if (typeof probe.decode === 'function') await probe.decode()
    else {
      await new Promise<void>((resolve, reject) => {
        probe.onload = () => resolve()
        probe.onerror = () => reject()
      })
    }
  } catch {
    /* keep defaults */
  }
  return {
    w: probe.naturalWidth || img?.naturalWidth || 1,
    h: probe.naturalHeight || img?.naturalHeight || 1,
  }
}

/**
 * Fan directions (max travel). Spread across the whole stack via per-id hash;
 * scale ≤ 1 so nothing moves further than these templates.
 */
const FAN_DIRS: Array<{ x: number; y: number; r: number }> = [
  { x: -34, y: -40, r: -9 }, // up-left
  { x: 36, y: -32, r: 8 }, // up-right
  { x: -48, y: 4, r: -6 }, // left
  { x: -26, y: 48, r: -4 }, // below-left
  { x: 8, y: 58, r: 2 }, // below
  { x: 34, y: 50, r: 6 }, // below-right
  { x: 46, y: -8, r: 7 }, // right
]

const hashInt = (id: string, salt = '') => {
  const key = salt ? `${id}::${salt}` : id
  let h = 0
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Bumped on each hover — reshuffles fan directions. */
const pileFanSeed = ref(0)

/** Randomised fan for every non-top card — depth softens travel, never exceeds FAN_DIRS. */
const pileFanOffset = (id: string, index: number, total: number) => {
  const fromTop = total - 1 - index
  if (fromTop <= 0) return null

  const h = hashInt(id, `fan:${pileFanSeed.value}`)
  const dir = FAN_DIRS[h % FAN_DIRS.length]!
  const depthT = fromTop / Math.max(total - 1, 1)
  // Near-top: closer to full template; deeper: smaller nudge (still participates)
  const depthScale = 1 - depthT * 0.55
  const jitter = 0.65 + ((h >> 9) % 36) / 100 // 0.65–1.00
  const s = Math.min(1, depthScale * jitter)

  return { x: dir.x * s, y: dir.y * s, r: dir.r * s }
}

/** After open, tip stays off until close finishes and the pointer leaves then re-enters. */
const pileTipLocked = ref(false)

const showPileTip = (boardId: string) =>
  !pileTipLocked.value &&
  spreadBoardId.value !== boardId &&
  !isOpen.value &&
  !stagePresent.value &&
  !isFlipping.value &&
  (moodboards.value.length <= 1 || railExpanded.value) &&
  pileFannedId.value === boardId

const onPileMouseEnter = (boardId: string) => {
  if (isFlipping.value) return
  railHot.value = true
  // Board editor: only raise other selections when this stack is closed
  if (expandedBoardIds.value.includes(boardId)) return
  pileFanSeed.value += 1
  pileFannedId.value = boardId
  pileFanned.value = true
}

/** 0 at rest, 1 once the lean has caught the pointer. Entry eases this in. */
const pileMagnets = new Map<
  string,
  { tx: number; ty: number; blend: number; raf: number; active: boolean }
>()

const paintPileMagnet = (boardId: string) => {
  const magnet = pileMagnets.get(boardId)
  const pile = pileEls.value[boardId]
  if (!magnet) return
  // Cart open unmounts the corner pile. A finished frame id is truthy, so
  // leaving it set stops the lean from ever starting again after close.
  if (!pile?.isConnected) {
    magnet.raf = 0
    return
  }
  const goal = magnet.active ? 1 : 0
  magnet.blend += (goal - magnet.blend) * (magnet.active ? 0.16 : 0.22)
  if (!magnet.active && magnet.blend < 0.012) {
    magnet.raf = 0
    pile.style.removeProperty('--pile-mx')
    pile.style.removeProperty('--pile-my')
    pileMagnets.delete(boardId)
    return
  }
  if (magnet.blend > 0.995) magnet.blend = 1
  pile.style.setProperty('--pile-mx', (magnet.tx * magnet.blend).toFixed(3))
  pile.style.setProperty('--pile-my', (magnet.ty * magnet.blend).toFixed(3))
  magnet.raf = requestAnimationFrame(() => paintPileMagnet(boardId))
}

const clearPileMagnet = (boardId: string) => {
  const magnet = pileMagnets.get(boardId)
  const pile = pileEls.value[boardId]
  if (!magnet) {
    pile?.style.removeProperty('--pile-mx')
    pile?.style.removeProperty('--pile-my')
    return
  }
  magnet.active = false
  if (!magnet.raf) magnet.raf = requestAnimationFrame(() => paintPileMagnet(boardId))
}

/** Lean the fanned stack toward the pointer. Deeper cards travel less. */
const onPilePointerMove = (boardId: string, event: PointerEvent) => {
  if (pileFannedId.value !== boardId) return
  if (spreadBoardId.value === boardId || isFlipping.value || isOpen.value) return
  const pile = event.currentTarget
  if (!(pile instanceof HTMLElement)) return
  const rect = pile.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return
  const nx = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
  const ny = Math.min(1, Math.max(-1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
  let magnet = pileMagnets.get(boardId)
  if (!magnet) {
    magnet = { tx: nx, ty: ny, blend: 0, raf: 0, active: true }
    pileMagnets.set(boardId, magnet)
  } else {
    magnet.tx = nx
    magnet.ty = ny
    magnet.active = true
  }
  if (!magnet.raf) magnet.raf = requestAnimationFrame(() => paintPileMagnet(boardId))
}

const onPileMouseLeave = (boardId: string) => {
  // Keep fanned pose while opening so Flip reads the spread positions
  if (isFlipping.value || keepPileForFlip.value) return
  clearPileMagnet(boardId)
  if (pileFannedId.value === boardId) {
    pileFannedId.value = null
    pileFanned.value = false
  }
  // Re-arm tip only after a real mouse-out while the cart is closed
  if (!isOpen.value && !stagePresent.value) {
    pileTipLocked.value = false
  }
}

/** True while the nav heart is hovered — fans the stack like pile hover. */
const navHeartHot = ref(false)

/** If the pointer is still over the pile / nav heart after Flip, ease into the fan. */
const syncPileFanFromHover = async () => {
  await nextTick()
  if (!import.meta.client || isFlipping.value) return
  const id = activeMoodboardId.value
  const el = id ? pileEls.value[id] : null
  const hot = navHeartHot.value || !!el?.matches(':hover')
  pileFanned.value = hot
  pileFannedId.value = hot && id ? id : null
}

const syncColumnLayout = (boardId: string) => {
  if (!import.meta.client) return
  const wrap = pileWrapEls.value[boardId]
  if (!wrap) return
  const rect = wrap.getBoundingClientRect()
  columnLayouts.value = {
    ...columnLayouts.value,
    [boardId]: {
      left: rect.left,
      width: rect.width,
      top: 0,
      height: window.innerHeight,
    },
  }
}

const syncAllColumnLayouts = () => {
  for (const id of expandedBoardIds.value) syncColumnLayout(id)
}

const columnFixedStyle = (boardId: string) => {
  const layout = columnLayouts.value[boardId]
  if (!layout) return undefined
  return {
    left: `${layout.left}px`,
    width: `${layout.width}px`,
    top: `${layout.top}px`,
    height: `${layout.height}px`,
  }
}

/** Hide close as soon as restack starts so the leave fade isn’t delayed. */
const restackingBoardId = ref<string | null>(null)

const showColumnClose = (boardId: string) =>
  expandedBoardIds.value.includes(boardId) && restackingBoardId.value !== boardId

const columnCloseStyle = (boardId: string) => {
  const layout = columnLayouts.value[boardId]
  if (layout) {
    return { left: `${layout.left + layout.width / 2}px` }
  }
  const wrap = pileWrapEls.value[boardId]
  if (!wrap) return undefined
  const rect = wrap.getBoundingClientRect()
  return { left: `${rect.left + rect.width / 2}px` }
}

const onColumnWheel = (event: WheelEvent) => {
  const scroll = event.currentTarget as HTMLElement | null
  if (!scroll) return
  event.preventDefault()
  event.stopPropagation()
  scroll.scrollTop += event.deltaY
}

type ColumnPending = {
  item: BucketItem
  boardId: string
  thumb: HTMLElement
  startX: number
  startY: number
}

type ColumnDrag = {
  item: BucketItem
  boardId: string
  thumb: HTMLElement
  ghost: HTMLElement
  offsetX: number
  offsetY: number
  width: number
  height: number
}

let columnPending: ColumnPending | null = null
let columnDrag: ColumnDrag | null = null

const clearColumnPointerListeners = () => {
  window.removeEventListener('pointermove', onColumnPointerMove)
  window.removeEventListener('pointerup', onColumnPointerUp)
  window.removeEventListener('pointercancel', onColumnPointerUp)
}

const destroyColumnGhost = () => {
  columnDrag?.ghost.remove()
  columnDrag = null
  document.documentElement.classList.remove('stack-column-dragging')
}

/** Painted image box inside a column thumb (padding excluded). */
const columnThumbVisibleBox = (thumb: HTMLElement) => {
  const img = thumb.querySelector('img')
  const rect = (img || thumb).getBoundingClientRect()
  if (!img) {
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  }
  const style = getComputedStyle(img)
  const padLeft = Number.parseFloat(style.paddingLeft) || 0
  const padRight = Number.parseFloat(style.paddingRight) || 0
  const padTop = Number.parseFloat(style.paddingTop) || 0
  const padBottom = Number.parseFloat(style.paddingBottom) || 0
  return {
    left: rect.left + padLeft,
    top: rect.top + padTop,
    width: Math.max(1, rect.width - padLeft - padRight),
    height: Math.max(1, rect.height - padTop - padBottom),
  }
}

const startColumnDrag = (pending: ColumnPending, event: PointerEvent) => {
  const img = pending.thumb.querySelector('img')
  // Match the on-screen image. Column thumbs are natural ratio now, so a
  // square fit shrinks portraits down to the column width.
  const visible = columnThumbVisibleBox(pending.thumb)
  const left = visible.left
  const top = visible.top

  const ghost = document.createElement('div')
  ghost.className = 'stack__column-ghost'
  const ghostImg = document.createElement('img')
  ghostImg.src = pending.item.imageUrl || img?.src || ''
  ghostImg.alt = pending.item.title
  ghostImg.draggable = false
  ghost.appendChild(ghostImg)
  ghost.style.cssText = [
    'position:fixed',
    `left:${left}px`,
    `top:${top}px`,
    `width:${visible.width}px`,
    `height:${visible.height}px`,
    'margin:0',
    'z-index:500',
    'pointer-events:none',
    'opacity:1',
    'cursor:grabbing',
    'box-sizing:border-box',
    'overflow:hidden',
    'background:transparent',
  ].join(';')
  document.body.appendChild(ghost)
  columnDrag = {
    item: pending.item,
    boardId: pending.boardId,
    thumb: pending.thumb,
    ghost,
    offsetX: event.clientX - left,
    offsetY: event.clientY - top,
    width: visible.width,
    height: visible.height,
  }
  columnPending = null
  document.documentElement.classList.add('stack-column-dragging')
  // Source leaves with the ghost — feels like dragging the real item
  pending.thumb.classList.add('stack__column-thumb--lifted')
}

const onColumnThumbPointerDown = (
  event: PointerEvent,
  item: BucketItem,
  boardId: string,
) => {
  if (!import.meta.client || event.button !== 0) return
  // Don't start a board-drag from the close control
  if ((event.target as HTMLElement | null)?.closest?.('.stack__column-close, .stack__column-ctrl')) return
  const thumb = event.currentTarget as HTMLElement
  columnPending = {
    item,
    boardId,
    thumb,
    startX: event.clientX,
    startY: event.clientY,
  }
  window.addEventListener('pointermove', onColumnPointerMove)
  window.addEventListener('pointerup', onColumnPointerUp)
  window.addEventListener('pointercancel', onColumnPointerUp)
}

const onColumnPointerMove = (event: PointerEvent) => {
  if (columnDrag) {
    event.preventDefault()
    columnDrag.ghost.style.left = `${event.clientX - columnDrag.offsetX}px`
    columnDrag.ghost.style.top = `${event.clientY - columnDrag.offsetY}px`
    return
  }
  if (!columnPending) return
  const dx = event.clientX - columnPending.startX
  const dy = event.clientY - columnPending.startY
  if (Math.hypot(dx, dy) < 8) return
  // Mostly vertical → let the column scroll; don't steal the gesture
  if (Math.abs(dy) > Math.abs(dx) * 1.15) {
    columnPending = null
    clearColumnPointerListeners()
    return
  }
  startColumnDrag(columnPending, event)
  event.preventDefault()
}

/** Build a fixed flyer for board → stack / column returns. */
const makeReturnFlyer = (opts: {
  from: { left: number; top: number; width: number; height: number }
  imageUrl: string
  objectFit?: 'contain' | 'cover'
}) => {
  const flyer = document.createElement('div')
  const img = document.createElement('img')
  img.src = opts.imageUrl
  img.alt = ''
  img.draggable = false
  flyer.appendChild(img)
  document.body.appendChild(flyer)
  gsap.set(flyer, {
    position: 'fixed',
    left: opts.from.left,
    top: opts.from.top,
    width: Math.max(opts.from.width, 1),
    height: Math.max(opts.from.height, 1),
    margin: 0,
    zIndex: 600,
    pointerEvents: 'none',
    boxSizing: 'border-box',
    overflow: 'hidden',
    background: 'transparent',
  })
  gsap.set(img, {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: opts.objectFit || 'contain',
    padding: 0,
  })
  return { flyer, img }
}

/** Closed stack: fly the board item straight back onto the pile. */
const returnItemToPile = async (opts: {
  selectionId: string
  itemId: string
  from: { left: number; top: number; width: number; height: number }
  imageUrl: string
  objectFit?: 'contain' | 'cover'
  item?: BucketItem
}) => {
  const { selectionId, itemId, from, imageUrl } = opts
  const boardBefore = moodboards.value.find((entry) => entry.id === selectionId)
  const alreadyInSelection = !!boardBefore?.items.some((entry) => entry.id === itemId)
  const isParked = parkedSelectionItems.value.some((entry) => entry.item.id === itemId)

  const { flyer, img } = makeReturnFlyer(opts)
  // Hide pile card until the flyer lands
  if (!arrivingIds.value.includes(itemId)) {
    arrivingIds.value = [...arrivingIds.value, itemId]
  }

  try {
    if (isParked) restoreParkedSelectionItem(itemId)
    else if (!alreadyInSelection && opts.item) addItemToMoodboard(selectionId, opts.item)

    await nextTick()
    await waitFrames(2)
    const pile = pileEls.value[selectionId]
    if (!pile) return

    if (!img.complete) {
      await new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true })
        img.addEventListener('error', () => resolve(), { once: true })
      })
    }

    const dest = pile.getBoundingClientRect()
    const cell = Math.max(dest.width, 1)
    const fitted = fitStackContentSize(
      img.naturalWidth || from.width || 1,
      img.naturalHeight || from.height || 1,
      cell,
    )
    const board = moodboards.value.find((entry) => entry.id === selectionId)
    // Preview is newest-last (matches pileCardStyle index / z-index)
    const preview = board ? board.items.slice().reverse() : []
    const index = Math.max(
      0,
      preview.findIndex((entry) => entry.id === itemId),
    )
    const total = Math.max(preview.length, 1)
    const t = total <= 1 ? 0 : index / (total - 1)
    const isTop = index === total - 1
    const landRot = isTop
      ? hashAngle(itemId)
      : hashAngle(itemId, committedPileSalt.value)
    const landLeft = dest.left + (t - 0.5) * 10 + (cell - fitted.width) / 2
    const landTop = dest.top + (0.5 - t) * 6 + (cell - fitted.height) / 2

    await new Promise<void>((resolve) => {
      gsap.fromTo(
        flyer,
        {
          left: from.left,
          top: from.top,
          width: Math.max(from.width, 1),
          height: Math.max(from.height, 1),
          rotation: 0,
        },
        {
          left: landLeft,
          top: landTop,
          width: fitted.width,
          height: fitted.height,
          rotation: landRot,
          duration: 0.55,
          ease: 'power3.inOut',
          onComplete: () => resolve(),
        },
      )
    })
  } finally {
    arrivingIds.value = arrivingIds.value.filter((id) => id !== itemId)
    flyer.remove()
  }
}

/** Open column (if needed), animate a gap, then Flip the board item into the slot. */
const returnItemToColumn = async (opts: {
  selectionId: string
  itemId: string
  from: { left: number; top: number; width: number; height: number }
  imageUrl: string
  objectFit?: 'contain' | 'cover'
  item?: BucketItem
}) => {
  if (!import.meta.client) {
    restoreParkedSelectionItem(opts.itemId)
    return
  }

  const { selectionId, itemId, from, imageUrl } = opts
  setActiveMoodboard(selectionId)
  pileRef.value = pileEls.value[selectionId] || pileRef.value

  const wasExpanded = expandedBoardIds.value.includes(selectionId)
  // Closed stack — skip column open; fly straight into the pile
  if (!wasExpanded) {
    await returnItemToPile(opts)
    return
  }

  const { flyer, img } = makeReturnFlyer(opts)

  // Hide the destination thumb from the first painted frame (avoids pop)
  columnReturningId.value = itemId

  try {
    const boardBefore = moodboards.value.find((entry) => entry.id === selectionId)
    const alreadyInSelection = !!boardBefore?.items.some((entry) => entry.id === itemId)
    const isParked = parkedSelectionItems.value.some((entry) => entry.item.id === itemId)

    let column = columnEls.value[selectionId]
    if (!column) {
      expandedBoardIds.value = [...new Set([...expandedBoardIds.value, selectionId])]
      pileEls.value[selectionId]?.classList.add('stack__pile--dispersing')
      await nextTick()
      syncColumnLayout(selectionId)
      await waitFrames(2)
      column = columnEls.value[selectionId]
    }
    if (!column) {
      if (isParked) restoreParkedSelectionItem(itemId)
      else if (opts.item && !alreadyInSelection) addItemToMoodboard(selectionId, opts.item)
      return
    }

    // 2) Capture sibling layout, then insert the reserved (hidden) slot
    const beforeRect = new Map<string, DOMRect>()
    column.querySelectorAll<HTMLElement>('.stack__column-thumb').forEach((thumb) => {
      const id = thumb.dataset.columnId
      if (id && id !== itemId) {
        gsap.set(thumb, { x: 0, y: 0, clearProps: 'transform' })
        beforeRect.set(id, thumb.getBoundingClientRect())
      }
    })

    const hadThumb = alreadyInSelection
    if (isParked) restoreParkedSelectionItem(itemId)
    else if (!alreadyInSelection && opts.item) addItemToMoodboard(selectionId, opts.item)

    await nextTick()
    await waitFrames(2)

    let destThumb = column.querySelector(
      `[data-column-id="${itemId}"]`,
    ) as HTMLElement | null
    if (!destThumb) return

    // FLIP siblings: hold old positions, then ease into the opened gap
    if (!hadThumb) {
      const movers: HTMLElement[] = []
      column.querySelectorAll<HTMLElement>('.stack__column-thumb').forEach((thumb) => {
        const id = thumb.dataset.columnId
        if (!id || id === itemId) return
        const from = beforeRect.get(id)
        if (!from) return
        const to = thumb.getBoundingClientRect()
        const dx = from.left - to.left
        const dy = from.top - to.top
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          gsap.set(thumb, { x: dx, y: dy })
          movers.push(thumb)
        }
      })

      destThumb.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      await waitFrames(1)

      if (movers.length) {
        await new Promise<void>((resolve) => {
          gsap.to(movers, {
            x: 0,
            y: 0,
            duration: 0.45,
            ease: 'power3.out',
            overwrite: true,
            onComplete: () => resolve(),
          })
        })
      } else {
        await wait(180)
      }
    } else {
      destThumb.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      await wait(180)
    }

    destThumb =
      (column.querySelector(`[data-column-id="${itemId}"]`) as HTMLElement | null) ||
      destThumb
    const dest = destThumb.getBoundingClientRect()

    if (!img.complete) {
      await new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true })
        img.addEventListener('error', () => resolve(), { once: true })
      })
    }

    const cell = Math.max(dest.width, 1)
    const fitted = fitStackContentSize(
      img.naturalWidth || from.width || 1,
      img.naturalHeight || from.height || 1,
      cell,
    )
    const landLeft = dest.left + (cell - fitted.width) / 2
    const landTop = dest.top + (cell - fitted.height) / 2

    // 3) Flip / scale into the empty slot
    await new Promise<void>((resolve) => {
      gsap.fromTo(
        flyer,
        {
          left: from.left,
          top: from.top,
          width: Math.max(from.width, 1),
          height: Math.max(from.height, 1),
        },
        {
          left: landLeft,
          top: landTop,
          width: fitted.width,
          height: fitted.height,
          duration: 0.55,
          ease: 'power3.inOut',
          onComplete: () => resolve(),
        },
      )
    })

    // Reveal the real thumb under the flyer, then drop the flyer
    columnReturningId.value = null
    await nextTick()
  } finally {
    columnReturningId.value = null
    flyer.remove()
  }
}

const compactColumnAfterPark = async (boardId: string, removedId: string) => {
  const column = columnEls.value[boardId]
  if (!column) {
    parkSelectionItem(boardId, removedId)
    return
  }
  const before = new Map<string, DOMRect>()
  column.querySelectorAll<HTMLElement>('.stack__column-thumb').forEach((thumb) => {
    const id = thumb.dataset.columnId
    if (id) before.set(id, thumb.getBoundingClientRect())
  })
  // Park (not permanently remove) — returns to cart when the board closes
  parkSelectionItem(boardId, removedId)
  await nextTick()
  await waitFrames(2)
  const thumbs = column.querySelectorAll<HTMLElement>('.stack__column-thumb')
  thumbs.forEach((thumb) => {
    const id = thumb.dataset.columnId
    if (!id) return
    const from = before.get(id)
    if (!from) return
    const to = thumb.getBoundingClientRect()
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
    gsap.fromTo(
      thumb,
      { x: dx, y: dy },
      { x: 0, y: 0, duration: 0.4, ease: 'power3.out', overwrite: true },
    )
  })
  // Empty column → restack automatically
  const board = moodboards.value.find((entry) => entry.id === boardId)
  if (board && board.items.length === 0) {
    expandedBoardIds.value = expandedBoardIds.value.filter((id) => id !== boardId)
    pileEls.value[boardId]?.classList.remove('stack__pile--dispersing')
  }
}

const onColumnPointerUp = async (event: PointerEvent) => {
  clearColumnPointerListeners()
  const pending = columnPending
  columnPending = null
  const drag = columnDrag
  if (!drag) return

  const canvas = document.querySelector('.moodboard__canvas') as HTMLElement | null
  const canvasRect = canvas?.getBoundingClientRect()
  const overCanvas =
    !!canvasRect &&
    event.clientX >= canvasRect.left &&
    event.clientX <= canvasRect.right &&
    event.clientY >= canvasRect.top &&
    event.clientY <= canvasRect.bottom

  if (overCanvas && canvasRect && drag.item.imageUrl) {
    const img = drag.thumb.querySelector('img')
    const natural = await readImageNaturalSize(img, drag.item.imageUrl)
    const cellSize =
      pileEls.value[drag.boardId]?.getBoundingClientRect().width ||
      drag.thumb.getBoundingClientRect().width ||
      Math.max(drag.width, drag.height)
    const fitted = fitStackContentSize(natural.w, natural.h, cellSize)
    // Prefer live ghost rect (already natural-ratio); fall back to fitted
    const ghostRect = drag.ghost.getBoundingClientRect()
    const width = ghostRect.width || fitted.width
    const height = ghostRect.height || fitted.height
    const x = event.clientX - canvasRect.left - drag.offsetX
    const y = event.clientY - canvasRect.top - drag.offsetY
    addImage(drag.item.imageUrl, drag.item.title, {
      imageUrls: drag.item.imageUrls,
      imageIndex: drag.item.imageIndex,
      x,
      y,
      width,
      height,
      scale: 1,
      objectFit: 'contain',
      sourceBucketItemId: drag.item.id,
      sourceSelectionId: drag.boardId,
    })
    destroyColumnGhost()
    await compactColumnAfterPark(drag.boardId, drag.item.id)
    return
  }

  // Return ghost to the thumb’s content box, then restore the source
  const thumbRect = drag.thumb.getBoundingClientRect()
  const returnLeft = thumbRect.left + (thumbRect.width - drag.width) / 2
  const returnTop = thumbRect.top + (thumbRect.height - drag.height) / 2
  await new Promise<void>((resolve) => {
    gsap.to(drag.ghost, {
      left: returnLeft,
      top: returnTop,
      duration: 0.28,
      ease: 'power3.out',
      onComplete: () => resolve(),
    })
  })
  drag.thumb.classList.remove('stack__column-thumb--lifted')
  destroyColumnGhost()
  void pending
}

/** Rotation in degrees from a computed CSS transform matrix. */
const getRotationDeg = (el: HTMLElement) => {
  const t = getComputedStyle(el).transform
  if (!t || t === 'none') return 0
  try {
    const m = new DOMMatrixReadOnly(t)
    return (Math.atan2(m.b, m.a) * 180) / Math.PI
  } catch {
    return 0
  }
}

const disperseBoard = async (boardId: string) => {
  if (!import.meta.client) return
  if (expandedBoardIds.value.includes(boardId)) return
  const pile = pileEls.value[boardId]
  if (!pile) return

  const pileRect = pile.getBoundingClientRect()
  // Keep the cell size constant through the flight (ignore rotated AABB growth)
  const size = pileRect.width

  // Capture while still fanned/tilted — rotation eases out during disperse
  const fromById = new Map<string, { left: number; top: number; rot: number }>()
  pile.querySelectorAll<HTMLElement>('[data-item-id]').forEach((card) => {
    const id = card.dataset.itemId
    if (!id) return
    const rect = card.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    fromById.set(id, {
      left: cx - size / 2,
      top: cy - size / 2,
      rot: getRotationDeg(card),
    })
  })

  preparingBoardId.value = boardId
  expandedBoardIds.value = [...expandedBoardIds.value, boardId]
  await nextTick()
  syncColumnLayout(boardId)
  await nextTick()
  await waitFrames(2)

  const column = columnEls.value[boardId]
  if (!column) {
    preparingBoardId.value = null
    return
  }
  const scroll = column.querySelector<HTMLElement>('.stack__column-scroll')
  const thumbs = [...column.querySelectorAll<HTMLElement>('.stack__column-thumb')]
  if (!thumbs.length) {
    preparingBoardId.value = null
    return
  }

  // Wait for natural image sizes so auto-aspect thumbs measure correctly
  await Promise.all(
    thumbs.map(async (thumb) => {
      const img = thumb.querySelector('img')
      if (!img || (img.complete && img.naturalWidth)) return
      await new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true })
        img.addEventListener('error', () => resolve(), { once: true })
      })
    }),
  )
  await waitFrames(1)

  // Measure column slots before we pull thumbs into fixed flyers
  const dests = thumbs.map((thumb) => {
    const rect = thumb.getBoundingClientRect()
    return {
      left: rect.left,
      top: rect.top,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1),
    }
  })
  const spacerHeight = dests.reduce((sum, d) => sum + d.height, 0)

  // Hold scroll layout while thumbs are position:fixed (out of flow)
  const flightSpacer = document.createElement('div')
  flightSpacer.setAttribute('aria-hidden', 'true')
  flightSpacer.style.cssText = `flex:0 0 ${spacerHeight}px;width:100%;pointer-events:none;`
  const foot = scroll?.querySelector('.stack__column-foot')
  if (scroll && foot) scroll.insertBefore(flightSpacer, foot)
  else scroll?.appendChild(flightSpacer)
  if (scroll) scroll.scrollTop = 0

  gsap.killTweensOf(thumbs)
  thumbs.forEach((thumb, i) => {
    const id = thumb.dataset.columnId || ''
    const from = fromById.get(id) || {
      left: pileRect.left,
      top: pileRect.top,
      rot: 0,
    }
    const img = thumb.querySelector('img')
    // Fill the morphing frame during flight so object-fit:contain letterboxes
    if (img) gsap.set(img, { width: '100%', height: '100%' })
    // Top-of-pile (first in column) stays above during flight
    gsap.set(thumb, {
      position: 'fixed',
      left: from.left,
      top: from.top,
      width: size,
      height: size,
      rotation: from.rot,
      transformOrigin: '50% 50%',
      zIndex: 450 + (thumbs.length - 1 - i),
      margin: 0,
      boxSizing: 'border-box',
      opacity: 1,
      visibility: 'visible',
    })
  })

  // Hide source pile only once flyers own the pixels; clear fan off-screen
  pile.classList.add('stack__pile--dispersing')
  pileFannedId.value = null
  pileFanned.value = false
  preparingBoardId.value = null

  await new Promise<void>((resolve) => {
    gsap.to(thumbs, {
      left: (i: number) => dests[i]!.left,
      top: (i: number) => dests[i]!.top,
      width: (i: number) => dests[i]!.width,
      height: (i: number) => dests[i]!.height,
      rotation: 0,
      duration: 0.6,
      ease: 'power3.inOut',
      stagger: 0,
      onComplete: () => {
        thumbs.forEach((thumb) => {
          const img = thumb.querySelector('img')
          if (img) gsap.set(img, { clearProps: 'width,height' })
        })
        gsap.set(thumbs, {
          clearProps:
            'position,left,top,width,height,zIndex,margin,boxSizing,opacity,visibility,transform,rotation',
        })
        flightSpacer.remove()
        // Stay at the top of the column (where the top-of-pile items land)
        if (scroll) scroll.scrollTop = 0
        // Re-pin after flight — pile may have settled during the animation
        syncColumnLayout(boardId)
        requestAnimationFrame(() => {
          if (scroll) scroll.scrollTop = 0
          syncColumnLayout(boardId)
          resolve()
        })
      },
    })
  })
}

const restackBoard = async (boardId: string) => {
  if (!import.meta.client) return
  if (restackingBoardId.value === boardId) return
  restackingBoardId.value = boardId
  const pile = pileEls.value[boardId]
  const column = columnEls.value[boardId]
  const board = moodboards.value.find((entry) => entry.id === boardId)
  if (pile && column && board) {
    const thumbs = [...column.querySelectorAll<HTMLElement>('.stack__column-thumb')]
    const pileRect = pile.getBoundingClientRect()
    const size = pileRect.width
    const froms = thumbs.map((thumb) => thumb.getBoundingClientRect())
    const preview = boardPilePreview(board)
    const total = preview.length
    // Same salt string as committedPileSalt / pileCardStyle (unreversed item ids)
    const salt = boardColumnItems(board)
      .map((item) => item.id)
      .join('|')
    const poses = thumbs.map((thumb, i) => {
      const id = thumb.dataset.columnId || ''
      const pileIndex = preview.findIndex((item) => item.id === id)
      const index = pileIndex >= 0 ? pileIndex : Math.max(0, total - 1 - i)
      return pileRestPose(id, index, total, salt)
    })

    // Suppress pile transform transition so handoff doesn’t re-tween
    pile.classList.add('stack__pile--restacking')

    // Column order: top-of-pile first — keep that item highest z through the flight
    thumbs.forEach((thumb, i) => {
      const img = thumb.querySelector('img')
      if (img) gsap.set(img, { width: '100%', height: '100%' })
      gsap.set(thumb, {
        position: 'fixed',
        left: froms[i]!.left,
        top: froms[i]!.top,
        width: froms[i]!.width,
        height: froms[i]!.height,
        rotation: 0,
        transformOrigin: '50% 50%',
        zIndex: 450 + (thumbs.length - 1 - i),
        margin: 0,
        boxSizing: 'border-box',
      })
    })
    await new Promise<void>((resolve) => {
      gsap.to(thumbs, {
        left: (i: number) => pileRect.left + poses[i]!.x,
        top: (i: number) => pileRect.top + poses[i]!.y,
        width: size,
        height: size,
        rotation: (i: number) => poses[i]!.rot,
        duration: 0.45,
        ease: 'power3.inOut',
        stagger: 0,
        onComplete: () => resolve(),
      })
    })

    // Drop column first, then reveal pile under the landed poses (avoids double stack)
    expandedBoardIds.value = expandedBoardIds.value.filter((id) => id !== boardId)
    await nextTick()
    pile.classList.remove('stack__pile--dispersing')
    thumbs.forEach((thumb) => {
      const img = thumb.querySelector('img')
      if (img) gsap.set(img, { clearProps: 'width,height' })
    })
    gsap.set(thumbs, {
      clearProps: 'position,left,top,width,height,zIndex,margin,transform,rotation,boxSizing',
    })
    pile.classList.remove('stack__pile--restacking')
  } else {
    pileEls.value[boardId]?.classList.remove('stack__pile--dispersing')
    expandedBoardIds.value = expandedBoardIds.value.filter((id) => id !== boardId)
  }
  const { [boardId]: _removed, ...restLayouts } = columnLayouts.value
  columnLayouts.value = restLayouts
  if (restackingBoardId.value === boardId) restackingBoardId.value = null
}

/** Drop the dock row without its fan, so the cart Flip starts from the pile. */
const closeSpreadForCart = async () => {
  if (!spreadBoardId.value) return
  cartOpening.value = true
  spreadBoardId.value = null
  await nextTick()
  spreadFlipTween?.kill()
  spreadFlipTween = null
  spreadingBoardId.value = null
  const pile = pileEls.value[activeMoodboardId.value || '']
  if (pile) clearSpreadCardProps(pile)
  cartOpening.value = false
}

const onPileClick = async (boardId: string) => {
  const board = moodboards.value.find((entry) => entry.id === boardId)
  const wasActive = boardId === activeMoodboardId.value
  // Switching selection inside the board composer: restack → collapse → disperse
  if (!wasActive && isMoodboard.value) {
    await switchSelectionInMoodboard(boardId)
    return
  }
  setActiveMoodboard(boardId)
  pileRef.value = pileEls.value[boardId] || null
  if (!wasActive) {
    spreadBoardId.value = null
    if (railBoards.value.length > 1) void collapseRail()
    return
  }
  if (!board?.items.length) return
  if (isMoodboard.value) {
    if (expandedBoardIds.value.includes(boardId)) {
      void restackBoard(boardId)
    } else {
      void disperseBoard(boardId)
    }
    return
  }
  await closeSpreadForCart()
  void openFromPile()
}

const railSwitchBusy = ref(false)

/** Clear parked / rail GSAP so the active wrap can size from CSS again. */
const resetActivePileWrap = (boardId: string) => {
  const el = pileWrapEls.value[boardId]
  if (!el || !import.meta.client) return
  gsap.killTweensOf(el)
  gsap.set(el, {
    clearProps:
      'transform,x,y,xPercent,yPercent,width,minWidth,padding,paddingLeft,paddingRight,opacity,overflow',
  })
}

/** Pick another selection while editing a board. */
const switchSelectionInMoodboard = async (boardId: string) => {
  if (!import.meta.client || railSwitchBusy.value) return
  const next = moodboards.value.find((entry) => entry.id === boardId)
  if (!next?.items.length) return

  railSwitchBusy.value = true
  railHoldOpen.value = true
  clearRailLeaveTimer()
  try {
    // Restack every open column — not only the previous active — so nothing
    // is left fixed over the board canvas after the switch.
    const openIds = [...expandedBoardIds.value]
    for (const id of openIds) {
      await restackBoard(id)
    }

    setActiveMoodboard(boardId)
    pileRef.value = pileEls.value[boardId] || null
    resetActivePileWrap(boardId)

    // Always wait out an in-flight collapse (mouseleave may have started one)
    if (collapseRailPromise) {
      await collapseRailPromise
    }
    if (railExpanded.value || createPlusReady.value || railCollapsing.value) {
      await collapseRail()
    } else {
      syncRailOrder(true)
      await nextTick()
      parkInactiveRailBelow()
    }

    resetActivePileWrap(boardId)
    await nextTick()
    await waitFrames(2)

    if (!expandedBoardIds.value.includes(boardId)) {
      await disperseBoard(boardId)
    } else {
      // Already open from a partial switch — re-pin to the settled pile
      syncColumnLayout(boardId)
    }
  } finally {
    railSwitchBusy.value = false
    window.setTimeout(() => {
      railHoldOpen.value = false
    }, 200)
  }
}

/**
 * Landing id is set at flyer impact so under-cards reshuffle once on the thud.
 * Cleared on handoff after poses are already final.
 */
const pileLandingId = ref<string | null>(null)

/**
 * Frozen under-card salt — only advances on thud (or when the pile is idle).
 * Prevents heart → mid-flight → post-land salt thrash.
 */
const committedPileSalt = ref('')

const fullItemSalt = () => items.value.map((item) => item.id).join('|')

watch(
  pileLandingId,
  (landingId) => {
    if (landingId) {
      // Thud: commit the final stack salt (new item is already in items)
      committedPileSalt.value = fullItemSalt()
    }
  },
)

watch(
  [items, arrivingIds],
  () => {
    // Idle only — never reshuffle while a flyer is in the air
    if (!arrivingIds.value.length && !pileLandingId.value) {
      committedPileSalt.value = fullItemSalt()
    }
  },
  { deep: true, immediate: true },
)

const pileCardStyle = (id: string, cards: StackPileCard[], boardId?: string) => {
  const landing = pileLandingId.value
  const flying = arrivingIds.value
  // Until the thud, pose as if the flyer isn't in the stack yet
  const poseCards =
    !landing && flying.length
      ? cards.filter((card) => !flying.includes(card.id))
      : cards
  const poseIndex = poseCards.findIndex((card) => card.id === id)
  const total = Math.max(poseCards.length, 1)
  // In-flight card (hidden): park at top pose without shifting siblings
  const index = poseIndex >= 0 ? poseIndex : Math.max(total - 1, 0)
  const t = total <= 1 ? 0 : index / (total - 1)
  const x = (t - 0.5) * 10
  const y = (0.5 - t) * 6
  // Real stack top (and the card currently landing) — match flyer landRot
  const stackTopId = cards[cards.length - 1]?.id
  const layoutForTop = freeformLayouts.value[boardId || freeformBoardId()]
  let topId = stackTopId
  if (layoutForTop) {
    let best = -Infinity
    for (const card of cards) {
      const z = layoutForTop[card.id]?.z
      if (typeof z === 'number' && z >= best) {
        best = z
        topId = card.id
      }
    }
  }
  const isTop =
    id === topId || id === landing || (poseIndex < 0 && flying.includes(id))
  const rot = isTop ? hashAngle(id) : hashAngle(id, committedPileSalt.value)
  const fan = pileFanOffset(id, index, total)
  const depth = total <= 1 ? 1 : 0.32 + (index / (total - 1)) * 0.68
  const hoverX = fan ? x + fan.x : x
  const hoverY = fan ? y + fan.y : y
  const hoverExtra = rot === 0 ? -2 : Math.sign(rot) * 2
  const hoverRot = isTop ? rot + hoverExtra : fan ? rot + fan.r : rot
  const inSpread = !!boardId && spreadBoardId.value === boardId

  return {
    '--pile-x': `${x}px`,
    '--pile-y': `${y}px`,
    '--pile-r': `${rot}deg`,
    '--pile-hover-x': `${hoverX}px`,
    '--pile-hover-y': `${hoverY}px`,
    '--pile-hover-r': `${hoverRot}deg`,
    '--pile-depth': depth.toFixed(3),
    // Dock writes z-index while the row is open; Vue must not overwrite it.
    // Keep a low upload z. Treating it as missing used to lift that card to the top.
    ...(inSpread ? {} : { zIndex: restingPileZ(id, cards, boardId || freeformBoardId()) }),
    // Spread row reads left → right from the top card; deeper cards follow.
    order: Math.max(cards.length - 1 - cards.findIndex((card) => card.id === id), 0),
  }
}

/** Whole-pile thump when a flyer hits */
const bumpPileImpact = () => {
  const pile = pileRef.value
  if (!import.meta.client || !pile) return
  gsap.killTweensOf(pile)
  gsap
    .timeline()
    .to(pile, { y: 11, duration: 0.09, ease: 'power3.in' })
    .to(pile, { y: 0, duration: 0.38, ease: 'power3.out' })
}

const productSlug = (item: BucketItem) => {
  if (!item.link) return null
  const match = item.link.match(/\/(?:products|materials-and-forms|pre-crafted)\/([^/?#]+)/)
  return match?.[1] || null
}

const galleryUrls = (item: BucketItem) => uniqueImageUrls(...(item.imageUrls || []))

const galleryCount = (item: BucketItem) => galleryUrls(item).length

const galleryIndex = (item: BucketItem) => {
  const urls = galleryUrls(item)
  if (!urls.length) return 0
  if (typeof item.imageIndex === 'number') {
    return Math.min(item.imageIndex, urls.length - 1)
  }
  const idx = urls.findIndex(
    (url) => imageAssetKey(url) === imageAssetKey(item.imageUrl),
  )
  return idx >= 0 ? idx : 0
}

const openProduct = async (item: BucketItem, event?: MouseEvent) => {
  const slug = productSlug(item)
  if (!slug) return
  const source =
    ((event?.currentTarget as HTMLElement | null)?.querySelector('img') as HTMLElement | null) ||
    null
  const index = galleryIndex(item)
  const urls = galleryUrls(item)
  const flipSrc = urls[index] || item.imageUrl || null
  if (flipSrc) void prefetchImage(flipSrc)

  // Flyer leaves on the click. Cart chrome fades alongside it.
  // Leave the lightbox settled so the edge glass stays painted under the PDP.
  // Dropping it here clips the pictures back to a hard edge, and the warp
  // only returns after the close — that gap reads as a dark band.
  if (!isInstantProductOverlay()) {
    pdpFocusItemId.value = item.id
    pdpOpenedFromCart.value = true
    controlsVisible.value = false
    enquiryVisible.value = false
    selectionMenuOpen.value = false
    gridLinesVisible.value = false
  }

  // Warm ProductDetail's overlay useAsyncData cache so mount isn't cold
  const cacheKey = 'product-detail-overlay'
  const nuxtApp = useNuxtApp()
  if (nuxtApp.payload.data[cacheKey] == null) {
    void fetchProduct(slug).then((data) => {
      if (data) nuxtApp.payload.data[cacheKey] = data
    })
  }

  open(slug, {
    source,
    imageIndex: index,
    flipSrc,
    bucketItemId: item.id,
    path: item.link?.includes('/pre-crafted/') ? `/pre-crafted/${slug}` : undefined,
  })
}

watch(returnImage, async (value) => {
  if (!value) return
  const targetId =
    value.bucketItemId ||
    items.value.find((item) => productIdFromBucketId(item.id) === value.productId)?.id
  if (!targetId) return
  setItemImageIndex(targetId, value.index, value.src)
  if (!showLightbox.value) return
  await nextTick()
  layoutLightbox()
})

watch(productOverlayOpen, (on) => {
  if (on) return
  // Grid close drops this layer in the same paint as the scatter clones (z 325).
  // Holding one frame stops the pile ducking under them and popping back.
  if (!pdpOpenedFromCart.value) {
    pdpPileHold.value = true
    const gen = ++pdpPileHoldGen
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (gen !== pdpPileHoldGen) return
        pdpPileHold.value = false
      })
    })
  }
  pdpFocusItemId.value = null
  // Restore cart chrome if the selection stage is still up underneath
  if (stagePresent.value && stageVisible.value) {
    gridLinesVisible.value = true
    controlsVisible.value = true
    if (cellsReady.value && panelTab.value === 'selections') {
      enquiryVisible.value = true
    }
  }
})

watch(cellsReady, (ready) => {
  if (
    ready &&
    stagePresent.value &&
    stageVisible.value &&
    panelTab.value === 'selections' &&
    !productOverlayOpen.value
  ) {
    controlsVisible.value = true
    enquiryVisible.value = true
    return
  }
  enquiryVisible.value = false
})

watch(controlsVisible, (visible) => {
  if (!visible) selectionMenuOpen.value = false
})

// Hold the under-PDP layering until the cream close veil has gone too.
// Don't resettle the lightbox: that fades the edge glass out and back in,
// and the clipped pictures show a hard dark band before the warp returns.
watch([productOverlayOpen, pdpCloseVeilActive], ([on, veil]) => {
  if (on || veil) return
  pdpOpenedFromCart.value = false
})

const selectionTitleLabel = () => activeMoodboard.value?.name || 'My Selection'

const startEdit = () => {
  selectionMenuOpen.value = false
  isEditing.value = true
  nextTick(() => {
    const el = titleInput.value
    if (!el) return
    el.focus()
    const range = document.createRange()
    range.selectNodeContents(el)
    range.collapse(false)
    const sel = window.getSelection()
    sel?.removeAllRanges()
    sel?.addRange(range)
  })
}

const saveName = () => {
  if (!isEditing.value) return
  const next = (titleInput.value?.innerText || '').replace(/\n/g, ' ').trim()
  if (activeMoodboardId.value && next) {
    renameMoodboard(activeMoodboardId.value, next)
  } else if (titleInput.value) {
    titleInput.value.textContent = selectionTitleLabel()
  }
  isEditing.value = false
}

const cancelEdit = () => {
  if (titleInput.value) titleInput.value.textContent = selectionTitleLabel()
  isEditing.value = false
}

const toggleSelectionMenu = () => {
  if (isEditing.value) saveName()
  selectionMenuOpen.value = !selectionMenuOpen.value
}

const onPickSelection = (id: string) => {
  selectionMenuOpen.value = false
  if (id === activeMoodboardId.value) return
  setActiveMoodboard(id)
}

const onNewSelection = () => {
  selectionMenuOpen.value = false
  createMoodboard({ activate: true })
}

const onSelectionMenuPointerDown = (event: PointerEvent) => {
  if (!selectionMenuOpen.value) return
  const root = selectionMenuRef.value
  if (root && !root.contains(event.target as Node)) {
    selectionMenuOpen.value = false
  }
}

const measureStackFlyRects = () => {
  const root = gridRef.value
  if (!root) return []
  const rects: Array<{
    id: string
    src: string
    left: number
    top: number
    width: number
    height: number
    z?: number
  }> = []
  const freeform = cartIsFreeform.value
  const lightbox = showLightbox.value
  for (const item of items.value) {
    if (!item.imageUrl) continue
    const img = root.querySelector<HTMLImageElement>(
      `[data-stack-id="${CSS.escape(item.id)}"] img`,
    )
    const rect = img?.getBoundingClientRect()
    if (!lightbox && (!rect || rect.width < 2 || rect.height < 2)) continue
    let z: number | undefined
    if (freeform) {
      const card = img?.closest<HTMLElement>('.stack__free-card')
      const painted = Number.parseInt(card ? getComputedStyle(card).zIndex : '', 10)
      const stored = freeformLayouts.value[freeformBoardId()]?.[item.id]?.z
      z = Number.isFinite(painted) ? painted : stored
    }
    rects.push({
      id: item.id,
      src: item.imageUrl,
      left: rect?.left ?? -1,
      top: rect?.top ?? -1,
      width: rect?.width ?? 0,
      height: rect?.height ?? 0,
      z,
    })
  }
  if (freeform) rects.sort((a, b) => (a.z ?? 0) - (b.z ?? 0))
  return lightbox ? lightboxFlyStarts(rects) : rects
}

/** Off-screen lightbox items still join the gather, parked fully outside the viewport. */
const lightboxFlyStarts = (
  rects: Array<{
    id: string
    src: string
    left: number
    top: number
    width: number
    height: number
    z?: number
  }>,
) => {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const onScreen = (rect: (typeof rects)[number]) =>
    rect.width >= 2 &&
    rect.height >= 2 &&
    rect.left < vw - 4 &&
    rect.left + rect.width > 4 &&
    rect.top < vh - 4 &&
    rect.top + rect.height > 4
  const visible = rects.filter(onScreen)
  const hidden = rects.filter((rect) => !onScreen(rect))
  if (!hidden.length) return rects
  const rowMid = visible.length
    ? visible.reduce((sum, rect) => sum + rect.top + rect.height / 2, 0) / visible.length
    : vh / 2
  const place = (group: typeof hidden, side: 'left' | 'right') => {
    const size = Math.max(36, Math.min(72, (vh - 32) / Math.max(group.length, 1)))
    const pitch =
      group.length > 1 ? Math.min(size + 8, (vh - 32 - size) / (group.length - 1)) : 0
    const span = pitch * Math.max(0, group.length - 1)
    const top0 = Math.min(vh - size - 16, Math.max(16, rowMid - size / 2 - span / 2))
    return group.map((rect, index) => ({
      ...rect,
      left: side === 'left' ? -(size + 32) : vw + 32,
      top: top0 + index * pitch,
      width: size,
      height: size,
    }))
  }
  const left = hidden.filter((rect) => rect.left + rect.width / 2 < vw / 2)
  const right = hidden.filter((rect) => rect.left + rect.width / 2 >= vw / 2)
  // Parked thumbs stay off-screen. Keep them under the large on-screen pictures.
  const thumbs = [...place(left, 'left'), ...place(right, 'right')].map((rect, index) => ({
    ...rect,
    z: index + 1,
  }))
  const pictures = visible.map((rect, index) => ({
    ...rect,
    z: 100 + index,
  }))
  return [...pictures, ...thumbs]
}

const sendEnquiry = () => {
  if (!items.value.length) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const measured = !reduceMotion && showSelectionGrid.value ? measureStackFlyRects() : []
  if (!measured.length) {
    openFromBucket(items.value)
    return
  }
  enquiryParked.value = true
  mountEnquiryFlyers(measured)
  openFromBucket(items.value, {
    origins: measured.map(({ id, left, top, width, height }) => ({
      id,
      left,
      top,
      width,
      height,
    })),
  })
}

/** Drop cart stage instantly (moodboard cream already covering). */
const dropStageInstant = async () => {
  controlsVisible.value = false
  enquiryVisible.value = false
  gridLinesVisible.value = false
  pileCountVisible.value = true
  stageVisible.value = false
  cellsReady.value = false
  softEnter.value = false
  flipSurface.value = 'pile'
  keepPileForFlip.value = false
  stagePresent.value = false
  unshelveInactiveRail()
  await nextTick()
  resetShelvedRail()
  parkInactiveRailBelow()
}

/** Keep boards cart state while the composer covers it (stage unmounts via v-if). */
const parkBoardsCartForComposer = async () => {
  controlsVisible.value = false
  gridLinesVisible.value = false
  pileCountVisible.value = true
  // Leave stagePresent / stageVisible / cellsReady — remount under cream on close
  unshelveInactiveRail()
  await nextTick()
  resetShelvedRail()
  parkInactiveRailBelow()
}

/** Boards panel — add an empty board to the cart without opening the composer. */
const onCreateBoardInCart = () => {
  createBoard([], [], undefined, undefined, activeMoodboardId.value || undefined)
}

const onBuildMoodboard = async () => {
  // Empty canvas — selections stay in the rail; drag them on when ready
  resetMoodboard()
  createBoard([], [], undefined, undefined, activeMoodboardId.value || undefined)

  if (isOpen.value || stagePresent.value) {
    const fromBoards = panelTab.value === 'boards'
    // Gather Flip while keeping the cream cart backdrop, then hand off to board
    await closeToPile({ handoffBackdrop: true })
    // Reverse open: grid fades in → tools (selection already on rail from selection cart)
    openMoodboard({
      skipBgFade: true,
      reopenCart: true,
      stagedOpen: true,
      enterSelection: fromBoards,
    })
    // Wait until board cream is painted before adjusting the cart stage
    await nextTick()
    await waitFrames(2)
    if (fromBoards) {
      railExiting.value = true
      await parkBoardsCartForComposer()
      await nextTick()
    } else {
      await dropStageInstant()
    }
    await requestMoodboardStagedReveal()
    await finishStagedMoodboardChrome(fromBoards)
    return
  }

  openMoodboard({ reopenCart: true })
}

const openSavedBoard = async (id: string) => {
  const board = boards.value.find((entry) => entry.id === id)
  if (!board) return
  setActiveBoard(id)
  loadBoard(board.placements, board.strokes)

  if (isOpen.value || stagePresent.value) {
    const fromBoards = panelTab.value === 'boards'
    if (fromBoards) {
      await openBoardFromBoardsCart(board)
      return
    }
    await closeToPile({ handoffBackdrop: true })
    openMoodboard({
      skipBgFade: true,
      reopenCart: true,
      stagedOpen: true,
      enterSelection: false,
    })
    await nextTick()
    await waitFrames(2)
    await dropStageInstant()
    await requestMoodboardStagedReveal()
    await finishStagedMoodboardChrome(false)
    return
  }

  openMoodboard({ reopenCart: true })
}

/** Tools + toolbox enter; from boards cart also slides selection pile up (no disperse). */
const finishStagedMoodboardChrome = async (enterSelection: boolean) => {
  consumeMoodboardEnterSelection()
  if (enterSelection) {
    // Stay piled — only translate Y in with the toolbox
    skipMoodboardAutoDisperse.value = true
    railExiting.value = true
    await nextTick()
    await waitFrames(1)
  }
  const chrome = requestMoodboardChromeEnter()
  if (enterSelection) {
    railExiting.value = false
  }
  await chrome
}

const markArriving = (id: string) => {
  if (arrivingIds.value.includes(id)) return
  arrivingIds.value = [...arrivingIds.value, id]
}

const clearArriving = (id: string) => {
  arrivingIds.value = arrivingIds.value.filter((entry) => entry !== id)
}

const measurePileAnchor = () => {
  if (!import.meta.client) return
  const el =
    pileEls.value[activeMoodboardId.value || ''] ||
    pileRef.value
  if (el) {
    pileRef.value = el
    pileAnchor.value = el.getBoundingClientRect()
    return
  }
  // Default bottom-left footprint before the pile mounts (matches one grid cell)
  syncCellSize()
  const size = cellSizePx.value || window.innerWidth / stackCols.value
  pileAnchor.value = new DOMRect(0, window.innerHeight - size, size, size)
}

/** Delay from animation start for a grid index — open: top-right, close: bottom-left. */
const staggerDelayForIndex = (index: number, mode: 'open' | 'close') => {
  const { cols, rows } = gridDims.value
  const row = Math.floor(index / cols)
  const col = index % cols
  const dist =
    mode === 'open'
      ? row + (cols - 1 - col) // distance from top-right
      : rows - 1 - row + col // distance from bottom-left
  return dist * FLIP_STAGGER
}

/** Boards cart — fill from top-left; close toward bottom-right (pile corner). */
const staggerDelayForBoardIndex = (index: number, mode: 'open' | 'close') => {
  const span = boardSpan.value
  const cols = stackCols.value
  const boardsPerRow = Math.max(1, Math.floor(cols / span.cols))
  const row = Math.floor(index / boardsPerRow)
  const col = index % boardsPerRow
  const rows = Math.max(1, Math.ceil(boardsGridEntries.value.length / boardsPerRow))
  const dist =
    mode === 'open'
      ? row + col
      : rows - 1 - row + (boardsPerRow - 1 - col)
  return dist * FLIP_STAGGER
}

const staggerDelayForEl = (
  el: Element,
  mode: 'open' | 'close',
  opts?: { boardStagger?: boolean; ids?: string[] },
) => {
  const id = el.getAttribute('data-flip-id') || ''
  const ids = opts?.ids ?? gridFlipIds.value
  const index = ids.indexOf(id)
  const i = index >= 0 ? index : 0
  if (opts?.boardStagger) return staggerDelayForBoardIndex(i, mode)
  return staggerDelayForIndex(i, mode)
}

/** Lightbox row, by screen position. Open starts at the right; close starts at the left. */
const lightboxRowDelays = (mode: 'open' | 'close') => {
  const placed: { id: string; x: number }[] = []
  gridRef.value
    ?.querySelectorAll<HTMLElement>('.stack__lightbox-item[data-stack-id]')
    .forEach((node) => {
      const id = node.dataset.stackId || ''
      if (!id) return
      placed.push({ id, x: node.getBoundingClientRect().left })
    })
  placed.sort((a, b) => a.x - b.x)
  const delays = new Map<string, number>()
  placed.forEach((entry, index) => {
    const step = mode === 'close' ? index : placed.length - 1 - index
    delays.set(entry.id, step * FLIP_STAGGER)
  })
  return delays
}

const runFlip = (
  state: ReturnType<typeof Flip.getState>,
  targets: ArrayLike<Element>,
  opts?: {
    mode?: 'open' | 'close'
    boardStagger?: boolean
    ids?: string[]
    scale?: boolean
    /** false keeps each card's own z-index. A number flattens every card to it. */
    zIndex?: number | false
    lightboxDelays?: Map<string, number>
  },
) =>
  new Promise<void>((resolve) => {
    const mode = opts?.mode || 'open'
    const list = Array.from(targets)

    Flip.from(state, {
      targets: list,
      absolute: true,
      absoluteOnLeave: false,
      duration: FLIP_DURATION,
      stagger: (_i: number, target: Element) => {
        const id = target.getAttribute('data-flip-id') || ''
        const alongRow = opts?.lightboxDelays?.get(id)
        if (alongRow != null) return alongRow
        return staggerDelayForEl(target, mode, {
          boardStagger: opts?.boardStagger,
          ids: opts?.ids,
        })
      },
      // Close leaves on the click — power3.inOut holds still before it moves.
      ease: 'power3.out',
      fade: false,
      // Selection open/close may use scale; boards keep scale:false for crisp 1px borders
      scale: opts?.scale ?? false,
      // Above cream stage while gathering / dispersing. Freeform close passes false
      // so each picture keeps its own stack order.
      zIndex: opts?.zIndex === false ? false : opts?.zIndex ?? 260,
      clearProps:
        'transform,top,left,right,bottom,width,height,position,margin,maxWidth,maxHeight',
      onComplete: () => resolve(),
    })
  })

/** Pad eases out on the way into the lightbox row, and back in on the way home. */
const tweenLightboxPilePad = (img: HTMLElement, padding: number | string, flightDelay: number) => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  gsap.to(img, {
    padding,
    delay: flightDelay + FLIP_DURATION * 0.34,
    duration: reduce ? 0 : FLIP_DURATION * 0.36,
    ease: 'power2.inOut',
    overwrite: 'auto',
  })
}

/**
 * Pointer lean is a CSS transform Flip never moves, so it used to stay put
 * and snap off when the card landed. Freeze the magnet from the click, then
 * ease it out before the card arrives so the row doesn't shift on handoff.
 */
const easePileLean = (card: HTMLElement, delay: number, settleEarly = false) => {
  const lean = card.querySelector<HTMLElement>('.stack__pile-lean')
  if (!lean) return
  const pile = lean.closest<HTMLElement>('.stack__pile')
  const mx = pile ? getComputedStyle(pile).getPropertyValue('--pile-mx').trim() : ''
  const my = pile ? getComputedStyle(pile).getPropertyValue('--pile-my').trim() : ''
  if (mx) lean.style.setProperty('--pile-mx', mx)
  if (my) lean.style.setProperty('--pile-my', my)
  gsap.killTweensOf(lean)
  gsap.fromTo(
    lean,
    { '--pile-lean': 1 },
    {
      '--pile-lean': 0,
      delay,
      duration: FLIP_DURATION * (settleEarly ? 0.72 : 1),
      ease: settleEarly ? 'power2.inOut' : 'power3.inOut',
      immediateRender: true,
      overwrite: 'auto',
    },
  )
}

const releasePileLean = (card: HTMLElement) => {
  const lean = card.querySelector<HTMLElement>('.stack__pile-lean')
  if (!lean) return
  gsap.killTweensOf(lean)
  lean.style.setProperty('--pile-lean', '0')
  lean.style.setProperty('--pile-mx', '0')
  lean.style.setProperty('--pile-my', '0')
}

/** Open: fly pile cards into each cell — same Flip as close, stagger reversed. */
const fitPileCardsToCells = (opts?: {
  pile?: HTMLElement | null
  ids?: string[]
  boardStagger?: boolean
}) =>
  new Promise<void>((resolve) => {
    const pile = opts?.pile ?? pileRef.value
    const ids = opts?.ids ?? gridFlipIds.value
    const cards = pile?.querySelectorAll<HTMLElement>('[data-flip-id]')
    if (!cards?.length || !gridRef.value) {
      resolve()
      return
    }

    const cardById = new Map(
      Array.from(cards).map((el) => [el.getAttribute('data-flip-id') || '', el]),
    )
    const lightboxDelays =
      cartView.value === 'lightbox' && !opts?.boardStagger ? lightboxRowDelays('open') : null

    let pending = 0
    const done = () => {
      pending -= 1
      if (pending <= 0) resolve()
    }

    ids.forEach((id, index) => {
      const card = cardById.get(id)
      const media = gridRef.value?.querySelector<HTMLElement>(
        `[data-stack-id="${CSS.escape(id)}"]`,
      )
      if (!card || !media) return
      pending += 1
      const delay =
        lightboxDelays?.get(id) ??
        (opts?.boardStagger
          ? staggerDelayForBoardIndex(index, 'open')
          : staggerDelayForIndex(index, 'open'))

      // Freeform's box is the picture. Fit the square pile card to the square
      // around that picture so the painted pixels meet without stretching.
      let proxy: HTMLElement | null = null
      let target: HTMLElement = media
      if (cartIsFreeform.value && !opts?.boardStagger) {
        const box = freeformPileBox(media.getBoundingClientRect())
        proxy = document.createElement('div')
        proxy.setAttribute('aria-hidden', 'true')
        Object.assign(proxy.style, {
          position: 'fixed',
          pointerEvents: 'none',
          visibility: 'hidden',
          left: `${box.left}px`,
          top: `${box.top}px`,
          width: `${box.width}px`,
          height: `${box.height}px`,
        })
        document.body.appendChild(proxy)
        target = proxy
      }
      const pileZ = Number.parseInt(getComputedStyle(card).zIndex, 10)
      const lightboxFlight = cartView.value === 'lightbox' && !opts?.boardStagger
      if (lightboxFlight) {
        const img = card.querySelector<HTMLElement>('.stack__pile-image')
        if (img) tweenLightboxPilePad(img, 0, delay)
      }
      easePileLean(card, delay, lightboxFlight)
      Flip.fit(card, target, {
        absolute: true,
        // Boards keep scale:false for crisp borders. Lightbox does too, so the
        // square pile card changes width and height and the picture stays whole.
        scale: cartView.value === 'lightbox' ? false : !opts?.boardStagger,
        // Keep the pile's own stacking. Flip's default z-index flattens the fan.
        ...(cartView.value === 'lightbox' && Number.isFinite(pileZ) ? { zIndex: pileZ } : {}),
        duration: FLIP_DURATION,
        delay,
        ease: 'power3.inOut',
        onComplete: () => {
          if (lightboxFlight) releasePileLean(card)
          proxy?.remove()
          done()
        },
      })
    })

    if (pending === 0) resolve()
  })

const fadeOutStage = async () => {
  // Backdrop only — grid lines already off; keep stagePresent until fade ends
  controlsVisible.value = false
  gridLinesVisible.value = false
  // Count fades in with the backdrop fade-out
  pileCountVisible.value = true
  stageVisible.value = false
  cellsReady.value = false
  softEnter.value = false
  flipSurface.value = 'pile'
  // Keep rail mounted through the fade; inactive stacks stay parked below
  railExpanded.value = false
  createPlusReady.value = false
  parkInactiveRailBelow()
  await wait(BACKDROP_CLOSE_MS)
  keepPileForFlip.value = false
  stagePresent.value = false
  lightboxGlassRef.value?.paint()
  lightboxHandoff.value = false
  await nextTick()
  // Clear cart-shelve leftovers, then re-park so multi-rail stays collapsed
  resetShelvedRail()
  parkInactiveRailBelow()
  // Backdrop is gone, so the rail can finally report real hover again
  railHot.value = !!railRef.value?.matches(':hover')
  keepBoardsPileForFlip.value = false
  unlockStackLayout()
  syncCellSize()
}

const revealStage = async () => {
  onboardingHiding.value = false
  gridLinesVisible.value = false
  stagePresent.value = true
  await nextTick()
  syncCellSize()
  // Paint backdrop at opacity 0, then fade it in (grid lines stay off)
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      stageVisible.value = true
      resolve()
    })
  })
  if (narrowCart.value) return
  await wait(BACKDROP_OPEN_MS)
}

const fadeGridLinesIn = async () => {
  gridLinesVisible.value = true
  await wait(GRID_LINES_MS)
}

const fadeGridLinesOut = async () => {
  gridLinesVisible.value = false
  await wait(GRID_LINES_MS)
}

/** Fade controls in after open has started (later than the backdrop). */
const scheduleControlsFadeIn = () => {
  void wait(CONTROLS_FADE_IN_DELAY_MS).then(() => {
    if (stagePresent.value && stageVisible.value) controlsVisible.value = true
  })
}

const openFromPile = async () => {
  if (!import.meta.client || isOpen.value || isFlipping.value) return
  onboardingHiding.value = false
  freeformDotsSuppress.value = false
  // Hide name tip for the whole open → close cycle (re-arms on mouse-out after close)
  lightboxHandoff.value = false
  pileTipLocked.value = true
  railAnimToken += 1
  railExpanded.value = false
  createPlusReady.value = false
  // Lock hover fan so Flip.fit starts from spread positions (no snap-back)
  pileRef.value = pileEls.value[activeMoodboardId.value || ''] || pileRef.value
  pileFanned.value = true
  pileFannedId.value = activeMoodboardId.value
  pileCountVisible.value = false
  isFlipping.value = true
  cellsReady.value = false
  softEnter.value = false
  flipSurface.value = 'pile'
  keepPileForFlip.value = true
  controlsVisible.value = false
  gridLinesVisible.value = false
  scheduleControlsFadeIn()
  // Backdrop fades in alongside the flight — it must not hold the cards.
  shelveInactiveRail()
  openDrawer('selections')
  const backdrop = revealStage()
  await nextTick()
  // Grid mounts on the first flush; cell size lands on the second.
  await nextTick()
  if (cartView.value === 'lightbox') {
    seedFreeformAspects()
    await nextTick()
    armLightboxIntro()
    resetLightboxScroll()
    layoutLightbox()
    stopLightbox()
  } else if (cartIsFreeform.value) {
    seedFreeformAspects()
    measureFreeformPlane()
    await nextTick()
  }
  syncCellSize()
  await fitPileCardsToCells()
  await backdrop
  // 3) Reveal cell media, hide Flip faces in the same beat, then unmount the
  // pile before rebinding flip ids. Ending isFlipping while cards are still
  // visible lets the rail's pile pose flash before the grid takes over.
  cellsReady.value = true
  await nextTick()
  const landed = pileRef.value?.querySelectorAll<HTMLElement>('[data-flip-id]')
  if (landed?.length) {
    gsap.set(landed, { autoAlpha: 0 })
    landed.forEach((card) => releasePileLean(card))
    if (cartView.value === 'lightbox') {
      landed.forEach((card) => {
        const img = card.querySelector<HTMLElement>('.stack__pile-image')
        if (!img) return
        gsap.killTweensOf(img, 'padding')
        gsap.set(img, { clearProps: 'padding' })
      })
    }
  }
  keepPileForFlip.value = false
  pileFanned.value = false
  await nextTick()
  flipSurface.value = 'cells'
  if (cartView.value === 'lightbox') layoutLightbox()
  isFlipping.value = false
  if (cartView.value === 'lightbox') {
    startLightbox()
    playLightboxGrow()
  }
  await fadeGridLinesIn()
}

/** Open the boards cart from the bottom-right pile (Flip stack → grid). */
const openFromBoardsPile = async () => {
  if (!import.meta.client || isOpen.value || isFlipping.value) return
  if (!boardsGridEntries.value.some((entry) => entry.kind === 'board')) return

  railAnimToken += 1
  railExpanded.value = false
  createPlusReady.value = false
  // Lock hover fan so Flip.fit starts from spread positions (no snap-back)
  keepBoardsPileForFlip.value = true
  boardsPileFanned.value = true
  pileCountVisible.value = false
  isFlipping.value = true
  cellsReady.value = false
  softEnter.value = false
  flipSurface.value = 'pile'
  controlsVisible.value = false
  gridLinesVisible.value = false
  scheduleControlsFadeIn()
  // 1) Backdrop fade in — other stacks drop away on the same beat
  shelveInactiveRail()
  panelTab.value = 'boards'
  await revealStage()
  // 2) Boards disperse into cells over plain backdrop
  openDrawer('boards')
  await nextTick()
  lockStackLayout()
  syncCellSize()
  await fitPileCardsToCells({
    pile: boardsPileRef.value,
    ids: boardsGridFlipIds.value,
    boardStagger: true,
  })
  // 3) Open handoff: hide Flip cards → show cells in the same paint.
  //    Rail CSS (--cells-ready) drops the whole Flip layer even while --flipping.
  const landed = boardsPileRef.value?.querySelectorAll<HTMLElement>('[data-flip-id]')
  if (landed?.length) gsap.set(landed, { autoAlpha: 0 })
  cellsReady.value = true
  await nextTick()
  keepBoardsPileForFlip.value = false
  boardsPileFanned.value = false
  await nextTick()
  flipSurface.value = 'cells'
  isFlipping.value = false
  // Rail is opacity 0 — safe to strip Flip leftovers for close later
  sanitizeBoardsPileCards()
  const hidden = boardsPileRef.value?.querySelectorAll<HTMLElement>(
    '.stack__pile-card--board',
  )
  if (hidden?.length) gsap.set(hidden, { autoAlpha: 0 })
  // Keep layout locked while cart is open — unlocking here reflows landed thumbs
  await fadeGridLinesIn()
}

const BOARD_FLIP_MS = 700
const BOARDS_FADE_MS = 400
const STACK_EXIT_MS = 450

/** After restack — slide selection rail off the bottom. */
const exitSelectionStack = async () => {
  if (!showRail.value) return
  railExiting.value = true
  await wait(STACK_EXIT_MS)
}

/**
 * Boards → Board open (reverse of close):
 * fade peers + grid → Flip screenshot up → moodboard grid → tools + selection pile.
 */
const openBoardFromBoardsCart = async (board: {
  id: string
  preview?: string | null
}) => {
  if (!import.meta.client) return

  controlsVisible.value = false
  boardsGridHandoff.value = false
  landingBoardId.value = board.id
  boardsLanded.value = true
  // Fade out other boards + grid lines before the selected thumb lifts
  boardsGridIntro.value = true
  await Promise.all([fadeGridLinesOut(), wait(BOARDS_FADE_MS)])

  const face = document.querySelector(
    `[data-stack-id="${CSS.escape(boardFlipId(board.id))}"] .stack__cell-figure--board`,
  ) as HTMLElement | null
  const from = face?.getBoundingClientRect()

  let flyer: HTMLElement | null = null
  if (from && from.width > 2) {
    flyer = document.createElement(board.preview ? 'img' : 'div')
    flyer.className = 'stack__board-close-flyer'
    if (board.preview && flyer instanceof HTMLImageElement) {
      flyer.src = board.preview
      flyer.alt = ''
    }
    Object.assign(flyer.style, {
      position: 'fixed',
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
      zIndex: '360',
      margin: '0',
      padding: '0',
      objectFit: 'contain',
      boxSizing: 'border-box',
      pointerEvents: 'none',
      border: '1px solid currentColor',
      background: 'var(--cream, #F1EDE4)',
      color: 'var(--charcoal, #111111)',
    })
    document.body.appendChild(flyer)
    // Hide selected cell under the flyer
    boardsLanded.value = false
  }

  // Selection starts parked below; slides up with tools after grid
  railExiting.value = true
  openMoodboard({
    skipBgFade: true,
    reopenCart: true,
    stagedOpen: true,
    enterSelection: true,
  })
  await nextTick()
  await waitFrames(2)

  const canvas = document.querySelector('.moodboard__canvas') as HTMLElement | null
  const to = canvas?.getBoundingClientRect()

  if (flyer && to && to.width > 2) {
    await new Promise<void>((resolve) => {
      gsap.to(flyer!, {
        left: to.left,
        top: to.top,
        width: to.width,
        height: to.height,
        duration: BOARD_FLIP_MS / 1000,
        ease: 'power3.inOut',
        onComplete: () => resolve(),
      })
    })
  }

  // Composer cream ready under flyer — drop boards cart chrome, then grid fade
  await parkBoardsCartForComposer()
  boardsGridIntro.value = false
  boardsLanded.value = false
  landingBoardId.value = null

  // Reveal items + grid under flyer, then remove flyer
  await requestMoodboardStagedReveal()
  flyer?.remove()

  await finishStagedMoodboardChrome(true)
}

/** Ensure boards cart stage is up under the composer, peers hidden. */
const mountBoardsCartIntro = async (boardId: string | null) => {
  panelTab.value = 'boards'
  boardsCartRevealing.value = true
  boardsGridHandoff.value = true
  boardsGridIntro.value = true
  boardsLanded.value = false
  landingBoardId.value = boardId
  controlsVisible.value = false
  gridLinesVisible.value = false
  softEnter.value = false
  keepBoardsPileForFlip.value = false
  flipSurface.value = 'cells'
  stagePresent.value = true
  stageVisible.value = true
  cellsReady.value = true
  openDrawer('boards')
  await nextTick()
  await waitFrames(2)
  syncCellSize()
  await nextTick()
}

/**
 * Close choreography (after chrome has exited):
 * boards grid ready (peers hidden) → park flyer → clear cream → Flip in → fade peers → toolbox.
 */
const closeMoodboardToBoardsCart = async (opts: {
  boardId: string | null
  preview: string | null
  from: { left: number; top: number; width: number; height: number } | null
  beforeFlip?: () => void | Promise<void>
  afterLand?: () => void | Promise<void>
}) => {
  if (!import.meta.client) return
  await mountBoardsCartIntro(opts.boardId)

  // Park flyer above cream so the board stays visible as cream lifts
  let flyer: HTMLElement | null = null
  if (opts.from && opts.boardId) {
    flyer = document.createElement(opts.preview ? 'img' : 'div')
    flyer.className = 'stack__board-close-flyer'
    if (opts.preview && flyer instanceof HTMLImageElement) {
      flyer.src = opts.preview
      flyer.alt = ''
    }
    Object.assign(flyer.style, {
      position: 'fixed',
      left: `${opts.from.left}px`,
      top: `${opts.from.top}px`,
      width: `${opts.from.width}px`,
      height: `${opts.from.height}px`,
      zIndex: '360',
      margin: '0',
      padding: '0',
      objectFit: 'contain',
      boxSizing: 'border-box',
      pointerEvents: 'none',
      border: '1px solid currentColor',
      background: 'var(--cream, #F1EDE4)',
      color: 'var(--charcoal, #111111)',
    })
    document.body.appendChild(flyer)
  }

  if (opts.beforeFlip) await opts.beforeFlip()

  const target = opts.boardId
    ? (document.querySelector(
        `[data-stack-id="${CSS.escape(boardFlipId(opts.boardId))}"] .stack__cell-figure--board`,
      ) as HTMLElement | null)
    : null
  const to = target?.getBoundingClientRect()

  if (flyer && to && to.width > 2) {
    await new Promise<void>((resolve) => {
      gsap.to(flyer!, {
        left: to.left,
        top: to.top,
        width: to.width,
        height: to.height,
        duration: BOARD_FLIP_MS / 1000,
        ease: 'power3.inOut',
        onComplete: () => resolve(),
      })
    })
  }

  // Paint landing thumb at full opacity under the flyer before removing it
  boardsLanded.value = true
  await nextTick()
  await waitFrames(2)

  // Peer + grid fade in while flyer still covers the landing cell
  boardsGridHandoff.value = false
  boardsGridIntro.value = false
  await nextTick()
  await waitFrames(1)

  if (flyer) {
    await new Promise<void>((resolve) => {
      gsap.to(flyer!, {
        autoAlpha: 0,
        duration: 0.12,
        ease: 'power1.out',
        onComplete: () => {
          flyer?.remove()
          resolve()
        },
      })
    })
  }

  boardsLanded.value = false
  landingBoardId.value = null

  // Composer off now that the grid cell owns the thumb (keep boardsCartRevealing
  // so the selection rail can’t flash over the cart).
  if (opts.afterLand) await opts.afterLand()

  // Wait for peers to finish fading, then toolbox slides up — no extra delay
  await Promise.all([fadeGridLinesIn(), wait(BOARDS_FADE_MS)])
  controlsVisible.value = true
  await wait(450)
  boardsCartRevealing.value = false
  railExiting.value = false
}

/** Fallback when close sequence wasn’t used — restore boards cart. */
const returnToBoardsCart = async () => {
  if (!import.meta.client || isFlipping.value) return

  panelTab.value = 'boards'
  boardsCartRevealing.value = false
  boardsGridIntro.value = false
  boardsLanded.value = false
  boardsGridHandoff.value = false
  landingBoardId.value = null
  railExiting.value = false

  if (stagePresent.value && stageVisible.value) {
    openDrawer('boards')
    flipSurface.value = 'cells'
    cellsReady.value = true
    softEnter.value = false
    keepBoardsPileForFlip.value = false
    await nextTick()
    scheduleControlsFadeIn()
    await fadeGridLinesIn()
    return
  }

  if (isOpen.value && panelTab.value === 'boards' && stagePresent.value) return

  await nextTick()
  await waitFrames(2)

  if (boardsGridEntries.value.some((entry) => entry.kind === 'board')) {
    await openFromBoardsPile()
    return
  }

  railAnimToken += 1
  railExpanded.value = false
  createPlusReady.value = false
  controlsVisible.value = false
  gridLinesVisible.value = false
  cellsReady.value = false
  softEnter.value = false
  scheduleControlsFadeIn()
  shelveInactiveRail()
  panelTab.value = 'boards'
  await revealStage()
  openDrawer('boards')
  cellsReady.value = true
  await fadeGridLinesIn()
}

const settlePendingRemovals = () => {
  clearPendingRemovals()
  clearPendingBoardRemovals()
}

const finishClose = async () => {
  await fadeOutStage()
  clearAllCellPhases()
  settlePendingRemovals()
  dismissDrawer()
}

const closeToPile = async (opts?: { handoffBackdrop?: boolean }) => {
  if (lbCloseLock) return
  if (narrowCart.value) {
    if (!isOpen.value && !stagePresent.value) return
    dismissDrawer()
    controlsVisible.value = false
    enquiryVisible.value = false
    gridLinesVisible.value = false
    cellsReady.value = false
    softEnter.value = false
    stageVisible.value = false
    stagePresent.value = false
    flipSurface.value = 'pile'
    keepPileForFlip.value = false
    unlockStackLayout()
    return
  }
  const handoff = !!opts?.handoffBackdrop
  const hasFlipContent = items.value.length > 0

  if (!import.meta.client || isFlipping.value) {
    onboardingHiding.value = true
    clearAllCellPhases()
    settlePendingRemovals()
    dismissDrawer()
    controlsVisible.value = false
    gridLinesVisible.value = false
    if (!handoff) {
      stageVisible.value = false
      stagePresent.value = false
    }
    cellsReady.value = false
    flipSurface.value = 'pile'
    keepPileForFlip.value = handoff
    keepBoardsPileForFlip.value = false
    unlockStackLayout()
    pileCountVisible.value = true
    return
  }
  if (!isOpen.value) {
    if (handoff && stagePresent.value) {
      clearAllCellPhases()
      settlePendingRemovals()
      return
    }
    await hideOnboardingForClose()
    await finishClose()
    return
  }
  await hideOnboardingForClose()
  if (panelTab.value === 'boards') {
    void wait(CONTROLS_FADE_OUT_DELAY_MS).then(() => {
      controlsVisible.value = false
    })
    await fadeGridLinesOut()
    if (handoff) {
      clearAllCellPhases()
      settlePendingRemovals()
      dismissDrawer()
      return
    }
    if (!boardsGridEntries.value.some((entry) => entry.kind === 'board')) {
      keepPileForFlip.value = true
      dismissDrawer()
      await nextTick()
      parkInactiveRailBelow()
      await finishClose()
      return
    }

    syncCellSize()
    const medias = gridRef.value?.querySelectorAll(
      '.stack__cell-media[data-flip-id]',
    )
    const state = medias?.length ? Flip.getState(medias) : null
    lockStackLayout()
    // Flip on first so "Empty board" labels fade out with the grid (cells still up)
    isFlipping.value = true
    const hasEmptyBoardLabel = boardsGridEntries.value.some(
      (entry) => entry.kind === 'board' && !entry.board.preview,
    )
    if (hasEmptyBoardLabel) await wait(350)
    cellsReady.value = false
    flipSurface.value = 'pile'
    keepBoardsPileForFlip.value = true
    boardsPileFanned.value = false
    dismissDrawer()
    await nextTick()
    await nextTick()

    const cards = boardsPileRef.value?.querySelectorAll('[data-flip-id]')
    if (state && cards?.length) {
      // Undo open-handoff hide so Flip.from can drive the cards
      gsap.set(cards, { clearProps: 'opacity,visibility' })
      await runFlip(state, cards, {
        mode: 'close',
        boardStagger: true,
        ids: boardsGridFlipIds.value,
        scale: false,
      })
      // Don’t sanitize here — clearing transforms while visible flashes the restack
    }

    // Selection rail under cream only after Flip has landed
    keepPileForFlip.value = true
    await nextTick()
    parkInactiveRailBelow()

    // Keep --flipping through backdrop fade (pile stays above cream, no z-index pop)
    await fadeOutStage()
    isFlipping.value = false
    // Stage gone — strip Flip leftovers for CSS hover transitions
    sanitizeBoardsPileCards()
    clearAllCellPhases()
    settlePendingRemovals()
    return
  }

  if (panelTab.value !== 'selections' || !selectionEntries.value.length) {
    if (handoff) {
      clearAllCellPhases()
      settlePendingRemovals()
      dismissDrawer()
      return
    }
    await finishClose()
    return
  }

  // Toolbox slides out and grid lines fade on the same beat as the restack —
  // neither blocks the Flip, so items leave on the click frame
  controlsVisible.value = false
  enquiryVisible.value = false
  gridLinesVisible.value = false
  if (cartIsFreeform.value) {
    freeformDotsSuppress.value = true
    beginFreeformDotsLeave(GRID_LINES_MS)
  }

  // Only undo placeholders left — they fade with the backdrop
  if (!hasFlipContent) {
    if (handoff) {
      clearAllCellPhases()
      settlePendingRemovals()
      dismissDrawer()
      return
    }
    await finishClose()
    return
  }

  syncCellSize()
  let lightboxDelays: Map<string, number> | null = null
  if (cartView.value === 'lightbox') {
    lbCloseLock = true
    await playLightboxShrink()
    layoutLightbox()
    stopLightbox()
    lightboxDelays = lightboxRowDelays('close')
  }
  const medias = gridRef.value?.querySelectorAll('.stack__cell-media[data-flip-id]')
  // Freeform media is the picture. Record the padded pile-card box around it
  // so the close flight's painted pixels start on the image.
  const freeformFlipStyles: Array<{ el: HTMLElement; style: string | null }> = []
  if (cartIsFreeform.value && medias?.length) {
    for (const node of medias) {
      if (!(node instanceof HTMLElement)) continue
      const box = freeformPileBox(node.getBoundingClientRect())
      freeformFlipStyles.push({ el: node, style: node.getAttribute('style') })
      Object.assign(node.style, {
        position: 'fixed',
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        margin: '0',
      })
    }
  }
  const state = medias?.length ? Flip.getState(medias) : null
  for (const item of freeformFlipStyles) {
    if (item.style == null) item.el.removeAttribute('style')
    else item.el.setAttribute('style', item.style)
  }
  isFlipping.value = true
  if (cartView.value === 'lightbox') {
    lightboxHandoff.value = true
    lbReturnFlush.value = true
    lbShrinkOn = false
    lbShrink = 0
  }
  cellsReady.value = false
  // Hand flip ids to pile and remount the rail (hidden while cart is open)
  flipSurface.value = 'pile'
  keepPileForFlip.value = true
  dismissDrawer()
  await nextTick()
  await nextTick()
  lightboxGlassRef.value?.paint()
  parkInactiveRail()
  pileRef.value = pileEls.value[activeMoodboardId.value || ''] || pileRef.value
  const cards = pileRef.value?.querySelectorAll('[data-flip-id]')
  if (cards?.length) {
    for (const node of cards) {
      if (!(node instanceof HTMLElement)) continue
      const id = node.getAttribute('data-flip-id') || ''
      // Stamp the resting stack order before Flip. A shared z-index during the
      // flight is what reshuffled the pile the moment the cards landed.
      node.style.zIndex = String(pileStackZ(id))
      if (cartView.value !== 'lightbox') continue
      const img = node.querySelector<HTMLElement>('.stack__pile-image')
      if (!img) continue
      gsap.set(img, { padding: 0 })
      tweenLightboxPilePad(
        img,
        STACK_CELL_PAD,
        lightboxDelays?.get(id) ?? staggerDelayForEl(node, 'close'),
      )
    }
    if (cartView.value === 'lightbox') lbReturnFlush.value = false
  }
  lbCloseLock = false
  if (state && cards?.length) {
    // 2) Items gather back to the pile in the same stack order they land in.
    await runFlip(state, cards, {
      mode: 'close',
      zIndex: false,
      lightboxDelays: lightboxDelays ?? undefined,
    })
    // Drop Flip inline transforms so CSS pile vars own the pose again
    gsap.set(cards, {
      clearProps: 'transform,top,left,right,bottom,width,height,position,margin',
    })
    if (cartView.value === 'lightbox') {
      for (const node of cards) {
        const img = node.querySelector<HTMLElement>('.stack__pile-image')
        if (!img) continue
        gsap.killTweensOf(img, 'padding')
        gsap.set(img, { clearProps: 'padding' })
      }
      lbReturnFlush.value = false
    }
    if (cartIsFreeform.value) {
      for (const node of cards) {
        if (!(node instanceof HTMLElement)) continue
        const id = node.getAttribute('data-flip-id') || ''
        const z = freeformLayouts.value[freeformBoardId()]?.[id]?.z
        if (Number.isFinite(z)) node.style.zIndex = String(z)
      }
    }
    void pileRef.value?.offsetHeight
  }
  // Re-enable CSS transitions before backdrop fade — otherwise a hover during
  // fade applies the fan with transition:none and it “pops” on next hover too
  isFlipping.value = false
  await syncPileFanFromHover()

  if (handoff) {
    // Keep cream stage up — moodboard mounts on top with the same bg
    clearAllCellPhases()
    settlePendingRemovals()
    return
  }

  // 3) Backdrop fade out (undos already left with the grid lines)
  await fadeOutStage()
  clearAllCellPhases()
  settlePendingRemovals()
}

const requestClose = () => {
  void closeToPile()
}

/** Freeform only closes from the corner button — the canvas is for moving pieces. */
const onBackdropClick = () => {
  if (cartIsFreeform.value && panelTab.value === 'selections') return
  requestClose()
}

/** Empty cart surface — not a product, board, or its controls. */
const onCartDeadClick = (event: MouseEvent) => {
  const target = event.target
  if (!(target instanceof Element)) return
  if (
    target.closest(
      '.stack__cell-figure, .stack__cell-copy, .stack__cell-minus, .stack__cell--upload, .stack__undo, .stack__cell-ctrl, .stack__board-action, button, a, label',
    )
  ) {
    return
  }
  requestClose()
}

const onCartKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  if (confirmingDelete.value) {
    confirmingDelete.value = false
    event.preventDefault()
    return
  }
  if (selectionMenuOpen.value) {
    selectionMenuOpen.value = false
    event.preventDefault()
    return
  }
  if (isEditing.value) {
    cancelEdit()
    event.preventDefault()
    return
  }
  // PDP / board composer own Escape while covering the cart
  if (productOverlayOpen.value || pdpCloseVeilActive.value) return
  if (isMoodboard.value && !boardsCartRevealing.value) return
  if (!stagePresent.value || !stageVisible.value || isFlipping.value) return
  event.preventDefault()
  requestClose()
}

type FlyPayload = NonNullable<ReturnType<typeof consumePendingFly>>

const flyIntoPile = async (payload: FlyPayload) => {
  let settled = false
  const finishFly = () => {
    if (settled) return
    settled = true
    notePileFly('done', payload.itemId)
  }
  try {
  if (!import.meta.client) {
    clearArriving(payload.itemId)
    pileLandingId.value = null
    return
  }

  const source = payload.source
  // Match source crop (grid cover / PDP contain) so the first frame doesn’t pop
  const sourceFit =
    (source && getComputedStyle(source).objectFit) || 'cover'
  const flySrc =
    source instanceof HTMLImageElement && (source.currentSrc || source.src)
      ? source.currentSrc || source.src
      : payload.imageUrl

  const wrap = document.createElement('div')
  Object.assign(wrap.style, {
    position: 'fixed',
    left: `${payload.from.left}px`,
    top: `${payload.from.top}px`,
    width: `${payload.from.width}px`,
    height: `${payload.from.height}px`,
    zIndex: '400',
    pointerEvents: 'none',
    margin: '0',
    overflow: 'hidden',
    transformOrigin: 'center center',
    boxSizing: 'border-box',
    visibility: 'hidden',
  })
  const flyerImg = document.createElement('img')
  flyerImg.src = flySrc
  flyerImg.alt = ''
  flyerImg.setAttribute('aria-hidden', 'true')
  Object.assign(flyerImg.style, {
    width: '100%',
    height: '100%',
    objectFit: sourceFit,
    objectPosition: 'center',
    padding: '0px',
    boxSizing: 'border-box',
    display: 'block',
    margin: '0',
    border: '0',
  })
  wrap.appendChild(flyerImg)
  document.body.appendChild(wrap)

  if (!flyerImg.complete || !flyerImg.naturalWidth) {
    await new Promise<void>((resolve) => {
      const finish = () => resolve()
      flyerImg.addEventListener('load', finish, { once: true })
      flyerImg.addEventListener('error', finish, { once: true })
      window.setTimeout(finish, 800)
    })
  }

  // Original stays up until this frame, then the flyer takes its place.
  wrap.style.visibility = 'visible'
  if (source) {
    source.setAttribute('data-bucket-fly', payload.itemId)
    source.style.setProperty('transition', 'none')
    source.style.setProperty('opacity', '0')
    hideCycleControl(source)
  }
  notePileFly('shown', payload.itemId)

  await nextTick()
  measurePileAnchor()
  const dest = pileAnchor.value
  if (!dest) {
    wrap.remove()
    clearArriving(payload.itemId)
    pileLandingId.value = null
    if (source) {
      source.style.removeProperty('opacity')
      source.style.removeProperty('transition')
      source.removeAttribute('data-bucket-fly')
      clearCycleControl(source)
    }
    return
  }

  const destSize = Math.min(dest.width, dest.height)
  const destLeft = dest.left
  const destTop = dest.top

  // Natural content box inside the square pile cell (same as return-to-pile)
  const natural =
    flyerImg.naturalWidth && flyerImg.naturalHeight
      ? { w: flyerImg.naturalWidth, h: flyerImg.naturalHeight }
      : await readImageNaturalSize(flyerImg, flySrc)
  const fitted = fitStackContentSize(natural.w, natural.h, destSize)

  // Playful arch: rise, overshoot into the pile, then settle with inertia
  const midX = payload.from.left + (destLeft - payload.from.left) * 0.45
  const midY = Math.min(payload.from.top, destTop) - Math.min(140, window.innerHeight * 0.18)
  const landRot = hashAngle(payload.itemId)
  const overshootRot = landRot + (landRot === 0 ? -5 : Math.sign(landRot) * 5)

  const resolveFlySource = () => {
    if (source && document.contains(source)) return source
    return document.querySelector(
      `img[data-bucket-fly="${CSS.escape(payload.itemId)}"]`,
    ) as HTMLElement | null
  }

  /** Gathered thumbs stay dim; other grids fade back to full. */
  const gatheredThumbOpacity = (el: HTMLElement) => {
    const card = el.closest('.product-card, .grid-item')
    const raw = card
      ? getComputedStyle(card).getPropertyValue('--gathered-thumb-opacity').trim()
      : ''
    const value = Number.parseFloat(raw)
    return Number.isFinite(value) ? String(value) : '1'
  }

  const releaseGatheredThumb = (el: HTMLElement) => {
    el.style.removeProperty('transition')
    el.style.removeProperty('opacity')
    el.removeAttribute('data-bucket-fly')
  }

  /** Native CSS fade — GSAP opacity tweens fight `transition: opacity` on the thumb. */
  const fadeSourceBack = () => {
    window.setTimeout(() => {
      const el = resolveFlySource()
      if (!el) return
      gsap.killTweensOf(el)
      const target = gatheredThumbOpacity(el)
      el.style.setProperty('transition', `opacity ${FLY_RETURN_FADE_MS}ms ease`)
      el.style.setProperty('opacity', '0')
      void el.offsetWidth
      el.style.setProperty('opacity', target)
      fadeCycleControlBack(el)
      let handed = false
      const handoff = () => {
        if (handed) return
        handed = true
        el.style.removeProperty('transition')
        const card = el.closest('.product-card, .grid-item')
        // Hover and the focused heart both paint a gathered thumb at full
        // opacity. Hold the dim value until the pointer and focus have left.
        if (card && target !== '1' && (card.matches(':hover') || card.matches(':focus-within'))) {
          el.style.setProperty('opacity', target)
          const releaseIfCool = () => {
            requestAnimationFrame(() => {
              if (card.matches(':hover') || card.matches(':focus-within')) return
              card.removeEventListener('pointerleave', releaseIfCool)
              card.removeEventListener('focusout', releaseIfCool)
              releaseGatheredThumb(el)
            })
          }
          card.addEventListener('pointerleave', releaseIfCool)
          card.addEventListener('focusout', releaseIfCool)
          return
        }
        releaseGatheredThumb(el)
      }
      const onEnd = (e: TransitionEvent) => {
        if (e.propertyName !== 'opacity') return
        el.removeEventListener('transitionend', onEnd)
        handoff()
      }
      el.addEventListener('transitionend', onEnd)
      window.setTimeout(() => {
        el.removeEventListener('transitionend', onEnd)
        handoff()
      }, FLY_RETURN_FADE_MS + 200)
    }, 550)
  }

  // Top card rest offset (matches pileCardStyle) so the swap lines up.
  // settledItems already includes the arriving card (hidden via CSS).
  const nextTotal = Math.max(settledItems.value.length, 1)
  const topT = nextTotal <= 1 ? 0 : 1
  const landLeft = destLeft + (topT - 0.5) * 10 + (destSize - fitted.width) / 2
  const landTop = destTop + (0.5 - topT) * 6 + (destSize - fitted.height) / 2

  await new Promise<void>((resolve) => {
  gsap
    .timeline({
      onComplete: async () => {
        // Reveal pile card at its final pose (landing id still set → top tilt stable)
        clearArriving(payload.itemId)
        await nextTick()
        // Salt already committed at thud — clearing landing must not reshuffle
        pileLandingId.value = null
        wrap.remove()
        fadeSourceBack()
        resolve()
      },
    })
    .to(wrap, {
      // Rise — keep source size / crop
      left: midX,
      top: midY,
      rotate: landRot * 0.45,
      duration: 0.32,
      ease: 'power2.out',
    })
    .to(
      wrap,
      {
        // Dive into the natural-ratio content box (not the square cell) so the
        // cover crop opens smoothly — same idea as the PDP open Flip.
        left: landLeft,
        top: landTop + 4,
        width: fitted.width,
        height: fitted.height,
        rotate: overshootRot,
        duration: 0.4,
        ease: 'power2.inOut',
      },
      'dive',
    )
    // Hit a touch early so the pile thump leads the flyer settle
    .call(
      () => {
        pileLandingId.value = payload.itemId
        bumpPileImpact()
      },
      undefined,
      'dive+=0.3',
    )
    .to(wrap, {
      // Settle — position + rotation only (size already final)
      left: landLeft,
      top: landTop,
      rotate: landRot,
      duration: 0.48,
      ease: 'power3.out',
    })
  })
  } finally {
    finishFly()
  }
}

watch(
  pendingFly,
  (payload) => {
    if (!payload) return
    if (narrowCart.value) {
      consumePendingFly()
      return
    }
    const next = consumePendingFly()
    if (!next) return
    markArriving(next.itemId)
    void flyIntoPile(next)
  },
)

watch(isOpen, async (open) => {
  if (!import.meta.client) return
  syncStackCover(open || stagePresent.value)
  if (!open) {
    isEditing.value = false
    softEnter.value = false
    return
  }
  // Flip opens own the sequence — skip soft-enter path
  if (isFlipping.value) return
  // Stage already up (parked under board composer / remount) — don’t reset
  if (stagePresent.value && stageVisible.value) return

  // Header / non-Flip open: backdrop → items → grid lines
  pileCountVisible.value = false
  cellsReady.value = false
  softEnter.value = false
  controlsVisible.value = false
  gridLinesVisible.value = false
  flipSurface.value = 'cells'
  if (narrowCart.value) {
    await revealStage()
    if (!isOpen.value) return
    cellsReady.value = true
    controlsVisible.value = true
    return
  }
  scheduleControlsFadeIn()
  await revealStage()
  if (!isOpen.value || isFlipping.value) return
  cellsReady.value = true
  softEnter.value = true
  await fadeGridLinesIn()
})

watch(stagePresent, (present) => {
  if (!import.meta.client) return
  syncStackCover(present || isOpen.value)
  // Nested with PDP / board scroll locks — closing cart won’t unlock
  // while openMoodboard still holds a lock.
  if (present) lockPageScroll()
  else unlockPageScroll()
  nextTick(() => syncGridLenis())
})

watch(activeMoodboardId, () => {
  isEditing.value = false
})

watch(isMoodboard, (on) => {
  // Page scroll lock is owned by openMoodboard / closeMoodboard
  if (!on) {
    expandedBoardIds.value = []
    preparingBoardId.value = null
    columnReturningId.value = null
    restackingBoardId.value = null
  } else {
    syncRailOrder(true)
    nextTick(() => parkInactiveRailBelow())
  }
})

watch(showBoardsRail, (show) => {
  if (!import.meta.client) return
  document.documentElement.style.setProperty(
    '--boards-rail-push',
    show ? 'var(--stack-cell-size, 0px)' : '0px',
  )
})

/** After board bg + info panel fade in, open this selection’s column. */
watch(moodboardSurfaceReady, async (ready) => {
  if (!ready || !import.meta.client) return
  if (skipMoodboardAutoDisperse.value) {
    skipMoodboardAutoDisperse.value = false
    return
  }
  const id = activeMoodboardId.value
  if (!id) return
  const board = moodboards.value.find((entry) => entry.id === id)
  if (!board?.items.length) return
  if (expandedBoardIds.value.includes(id)) return
  await nextTick()
  await waitFrames(2)
  await disperseBoard(id)
})

watch(showSelectionGrid, async (show) => {
  if (!show || !import.meta.client) return
  await nextTick()
  syncCellSize()
  syncGridLenis()
})

watch(showBoardsGrid, async (show) => {
  if (!show || !import.meta.client) return
  await nextTick()
  syncCellSize()
  syncGridLenis()
})

watch(cellsReady, async (ready) => {
  if (!ready || !import.meta.client) return
  await nextTick()
  gridLenis?.resize()
})

watch(
  () =>
    panelTab.value === 'boards'
      ? boardsGridEntries.value.length
      : (cartIsFreeform.value ? selectionEntries.value : orderEntries.value).length,
  async () => {
    if (!import.meta.client || !gridLenis) return
    await nextTick()
    gridLenis.resize()
  },
)

let cellRo: ResizeObserver | null = null
let gridLenis: Lenis | null = null
let gridLenisRaf = 0
let gridLenisRo: ResizeObserver | null = null

const destroyGridLenis = () => {
  gridLenisRo?.disconnect()
  gridLenisRo = null
  if (gridLenisRaf) {
    cancelAnimationFrame(gridLenisRaf)
    gridLenisRaf = 0
  }
  gridLenis?.destroy()
  gridLenis = null
}

const tickGridLenis = (time: number) => {
  gridLenis?.raf(time)
  gridLenisRaf = requestAnimationFrame(tickGridLenis)
}

const initGridLenis = () => {
  if (!import.meta.client) return
  const wrapper = gridRef.value
  const content = gridTrackRef.value
  if (!wrapper || !content) return

  destroyGridLenis()
  gridLenis = new Lenis({
    wrapper,
    content,
    orientation: 'vertical',
    gestureOrientation: 'vertical',
    smoothWheel: true,
    syncTouch: true,
    syncTouchLerp: 0.055,
    touchInertiaExponent: 2.05,
    touchMultiplier: 1.55,
    wheelMultiplier: 1.4,
    lerp: 0.07,
    overscroll: false,
    prevent: () => false,
  })
  gridLenis.resize()
  if (typeof ResizeObserver !== 'undefined') {
    gridLenisRo = new ResizeObserver(() => {
      const y = gridLenis?.animatedScroll ?? 0
      gridLenis?.resize()
      gridLenis?.scrollTo(y, { immediate: true })
    })
    gridLenisRo.observe(content)
  }
  gridLenisRaf = requestAnimationFrame(tickGridLenis)
}

const syncGridLenis = () => {
  if (!import.meta.client) return
  if (
    stagePresent.value &&
    (showSelectionGrid.value || showBoardsGrid.value) &&
    gridRef.value &&
    gridTrackRef.value
  ) {
    initGridLenis()
  } else {
    destroyGridLenis()
  }
}

watch(
  gridRef,
  (el, prev) => {
    if (!import.meta.client || typeof ResizeObserver === 'undefined') return
    if (!cellRo) {
      cellRo = new ResizeObserver(() => syncCellSize())
    }
    if (prev) cellRo.unobserve(prev)
    if (el) {
      cellRo.observe(el)
      syncCellSize()
    }
    nextTick(() => syncGridLenis())
  },
  { flush: 'post' },
)

const onWinResize = () => {
  narrowCart.value = window.matchMedia(NARROW_CART_MQ).matches
  syncCellSize()
  syncAllColumnLayouts()
  if (showLightbox.value) layoutLightbox()
}

watch(
  moodboards,
  () => {
    const source = isMoodboard.value
      ? moodboards.value.filter((board) => board.items.length > 0)
      : moodboards.value
    if (railExpanded.value) {
      // Append any brand-new boards without reshuffling mid-expand
      const known = new Set(railOrderIds.value)
      for (const board of source) {
        if (!known.has(board.id)) railOrderIds.value = [...railOrderIds.value, board.id]
      }
      railOrderIds.value = railOrderIds.value.filter((id) =>
        source.some((board) => board.id === id),
      )
      return
    }
    syncRailOrder(true)
  },
  { deep: true, immediate: true },
)

watch(
  [railBoards, showRail],
  async () => {
    if (!import.meta.client || !showRail.value) return
    if (
      railExpanded.value ||
      railHoldOpen.value ||
      isOpen.value ||
      stagePresent.value
    ) {
      return
    }
    await nextTick()
    parkInactiveRailBelow()
  },
  { flush: 'post' },
)

/** Nav selection control — open the active selection cart (Flip when it has items). */
const openSelectionStackFromNav = () => {
  if (isMoodboard.value || isFlipping.value) return
  if ((isOpen.value || stagePresent.value) && panelTab.value === 'selections') {
    void closeToPile()
    return
  }
  if (isOpen.value || stagePresent.value) {
    // Another cart surface is up (e.g. boards) — close, then open selections
    void closeToPile().then(() => {
      if (isMoodboard.value || isFlipping.value) return
      const id = activeMoodboardId.value
      if (id) {
        setActiveMoodboard(id)
        pileRef.value = pileEls.value[id] || pileRef.value
        const board = moodboards.value.find((entry) => entry.id === id)
        if (board?.items.length) {
          void openFromPile()
          return
        }
      }
      openDrawer('selections')
    })
    return
  }
  const id = activeMoodboardId.value
  if (id) {
    setActiveMoodboard(id)
    pileRef.value = pileEls.value[id] || pileRef.value
    const board = moodboards.value.find((entry) => entry.id === id)
    if (board?.items.length) {
      void closeSpreadForCart().then(() => openFromPile())
      return
    }
  }
  openDrawer('selections')
}

/**
 * Header selection menu: the corner pile sinks under the screen, then the
 * chosen pile rises from below into that same slot.
 */
let navSwitchToken = 0

const switchPileFromNav = async (nextId: string) => {
  if (nextId === activeMoodboardId.value) return
  const token = ++navSwitchToken
  const prevId = activeMoodboardId.value
  const prevEl = prevId ? pileWrapEls.value[prevId] : null
  const skipMotion =
    !import.meta.client ||
    !prevEl ||
    isOpen.value ||
    stagePresent.value ||
    isFlipping.value ||
    isMoodboard.value ||
    railBoards.value.length <= 1 ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const finishInstant = async () => {
    setActiveMoodboard(nextId)
    syncRailOrder(true)
    await nextTick()
    if (token !== navSwitchToken) return
    const nextEl = pileWrapEls.value[nextId]
    if (nextEl) {
      gsap.killTweensOf(nextEl)
      gsap.set(nextEl, {
        clearProps: 'transform,x,y,xPercent,yPercent,height,minHeight,overflow',
      })
    }
    parkInactiveRailBelow()
    pileRef.value = pileEls.value[nextId] || null
  }

  if (skipMotion) {
    await finishInstant()
    return
  }

  railHoldOpen.value = true
  clearRailLeaveTimer()
  pileFannedId.value = null
  pileFanned.value = false

  const cell = Math.max(
    prevEl.offsetHeight,
    prevEl.offsetWidth,
    railCellSize(),
    cellSizePx.value,
    120,
  )

  const dropY = cell + 28
  const easeIn = (t: number) => t * t
  const easeOut = (t: number) => 1 - (1 - t) ** 3
  const playDrop = (
    el: HTMLElement,
    from: number,
    to: number,
    duration: number,
    ease: (t: number) => number,
  ) =>
    new Promise<void>((resolve) => {
      const start = performance.now()
      const frame = (now: number) => {
        if (token !== navSwitchToken) {
          resolve()
          return
        }
        const raw = Math.min(1, (now - start) / duration)
        const y = from + (to - from) * ease(raw)
        el.style.translate = `0px ${y}px`
        if (raw < 1) requestAnimationFrame(frame)
        else resolve()
      }
      requestAnimationFrame(frame)
    })

  try {
    gsap.killTweensOf(prevEl)
    gsap.set(prevEl, {
      clearProps: 'transform,x,y,xPercent,yPercent,translate',
      height: cell,
      minHeight: cell,
      overflow: 'visible',
    })
    await playDrop(prevEl, 0, dropY, 420, easeIn)
    if (token !== navSwitchToken) return
    prevEl.style.translate = ''
    gsap.set(prevEl, {
      height: 0,
      minHeight: 0,
      overflow: 'hidden',
      y: 0,
      yPercent: 110,
    })

    setActiveMoodboard(nextId)
    syncRailOrder(true)
    await nextTick()
    if (token !== navSwitchToken) return

    const nextEl = pileWrapEls.value[nextId]
    if (!nextEl) {
      parkInactiveRailBelow()
      return
    }

    gsap.killTweensOf(nextEl)
    gsap.set(nextEl, {
      clearProps: 'transform,x,y,xPercent,yPercent,translate',
      height: cell,
      minHeight: cell,
      overflow: 'visible',
    })
    nextEl.style.translate = `0px ${dropY}px`
    await playDrop(nextEl, dropY, 0, 500, easeOut)
    if (token !== navSwitchToken) return
    nextEl.style.translate = ''
    gsap.set(nextEl, {
      clearProps: 'transform,x,y,xPercent,yPercent,height,minHeight,overflow,translate',
    })
    parkInactiveRailBelow()
    pileRef.value = pileEls.value[nextId] || null
  } finally {
    if (token === navSwitchToken) railHoldOpen.value = false
  }
}

/** Nav heart hover — fan the active pile (same pose Flip open starts from). */
const onNavHeartEnter = () => {
  navHeartHot.value = true
  if (
    isFlipping.value ||
    isOpen.value ||
    stagePresent.value ||
    isMoodboard.value
  ) {
    return
  }
  const id = activeMoodboardId.value
  if (!id) return
  const board = moodboards.value.find((entry) => entry.id === id)
  if (!board?.items.length) return
  pileFanSeed.value += 1
  pileFannedId.value = id
  pileFanned.value = true
}

const onNavHeartLeave = () => {
  navHeartHot.value = false
  // Keep fanned while opening so Flip reads the spread positions
  if (isFlipping.value || keepPileForFlip.value) return
  if (pileFannedId.value && pileFannedId.value === activeMoodboardId.value) {
    pileFannedId.value = null
    pileFanned.value = false
  }
}

onMounted(() => {
  registerAnimatedClose(() => {
    void closeToPile()
  })
  registerAnimatedOpen(() => {
    openSelectionStackFromNav()
  })
  registerSelectionStackHover({
    enter: onNavHeartEnter,
    leave: onNavHeartLeave,
  })
  registerSelectionSwitch((id) => switchPileFromNav(id))
  registerMoodboardRestack(async () => {
    const ids = [...expandedBoardIds.value]
    await Promise.all(ids.map((id) => restackBoard(id)))
  })
  registerMoodboardReturnToColumn((opts) => returnItemToColumn(opts))
  registerMoodboardStackExit(() => exitSelectionStack())
  registerMoodboardCloseToBoards((opts) => closeMoodboardToBoardsCart(opts))
  registerMoodboardCloseReturn(() => returnToBoardsCart())
  if (import.meta.client) {
    syncCellSize()
    window.addEventListener('resize', onWinResize)
    document.addEventListener('pointerdown', onSelectionMenuPointerDown)
    document.addEventListener('keydown', onCartKeydown)
    registerEnquiryFlyBridge({
      measure: () =>
        measureStackFlyRects().map(({ id, left, top, width, height }) => ({
          id,
          left,
          top,
          width,
          height,
        })),
      setParked: (parked) => {
        enquiryParked.value = parked
      },
    })
    nextTick(() => {
      parkInactiveRailBelow()
    })
  }
})

onBeforeUnmount(() => {
  stopLightbox()
  clearViewFlyers()
  window.clearTimeout(freeformDotsLeaveTimer)
  registerAnimatedClose(null)
  registerAnimatedOpen(null)
  registerSelectionStackHover(null)
  registerSelectionSwitch(null)
  registerMoodboardRestack(null)
  registerMoodboardReturnToColumn(null)
  registerMoodboardStackExit(null)
  registerMoodboardCloseToBoards(null)
  registerMoodboardCloseReturn(null)
  cellRo?.disconnect()
  cellRo = null
  freeformRo?.disconnect()
  freeformRo = null
  endFreeformGesture()
  destroyGridLenis()
  clearColumnPointerListeners()
  destroyColumnGhost()
  unbindDock()
  spreadFlipTween?.kill()
  spreadFlipTween = null
  if (import.meta.client) {
    window.removeEventListener('resize', onWinResize)
    document.removeEventListener('pointerdown', onSelectionMenuPointerDown)
    document.removeEventListener('keydown', onCartKeydown)
    syncStackCover(false)
    document.documentElement.classList.remove('stack-column-dragging')
    registerEnquiryFlyBridge(null)
    enquiryParked.value = false
    if (stagePresent.value) unlockPageScroll()
    // Board lock is owned by closeMoodboard — only unlock here if the
    // composer was left open while this component tears down.
    if (isMoodboard.value) unlockPageScroll()
  }
})
</script>

<style scoped>
.stack {
  /* Cart grid default — selection cells use 17% inset */
  --stack-cell-pad: 17%;
  position: fixed;
  inset: 0;
  z-index: 200;
  pointer-events: none;
  overflow: visible;
}

/* Pile / boards stack — same pad as the grid so Flip needs no padding tween */
.stack__rail,
.stack__boards-rail {
  --stack-cell-pad: 17%;
}

.stack,
.stack__toolbar,
.stack__dock,
.stack__enquiry {
  --stack-enquiry-bar: calc(3.25rem + env(safe-area-inset-bottom, 0px));
}

.stack--open {
  z-index: 280;
}

/*
 * Above the product overlay (350) while a PDP is open, so the pile stays
 * visible. Doubled class so this still outranks the other .stack--* modifiers.
 * Phones drop back under the overlay.
 */
.stack.stack--above-pdp {
  z-index: 355;
}

@media (max-width: 1000px) {
  .stack.stack--above-pdp {
    z-index: 340;
  }
}

.stack--moodboard {
  z-index: 310; /* above MoodboardCanvas (300) — selection rail over the board */
}

/* Boards cart cream sitting under the fading composer cream */
.stack--boards-revealing {
  z-index: 280;
}

.stack--boards-revealing .stack__backdrop {
  opacity: 1 !important;
  transition: none !important;
}

.stack__cell--board .stack__cell-media {
  transition: opacity 0.4s ease;
}

/* Open handoff: cells must appear instantly under Flip cards (no 0.4s fade gap) */
.stack--flipping.stack--boards-cart .stack__cell--board .stack__cell-media {
  transition: none !important;
}

/* Peers hidden during open outro / close intro — animate unless handoff */
.stack--boards-intro .stack__cell--board .stack__cell-media {
  opacity: 0;
}

.stack--boards-intro.stack--boards-landed
  .stack__cell--board-landing
  .stack__cell-media {
  opacity: 1;
}

/* Close mount + flyer handoff: no opacity tween (avoids empty-cell flash) */
.stack--boards-handoff.stack--boards-intro .stack__cell--board .stack__cell-media,
.stack--boards-handoff.stack--boards-intro.stack--boards-landed
  .stack__cell--board-landing
  .stack__cell-media {
  transition: none;
}

.stack__rail--exiting {
  transform: translateY(calc(100% + 2rem));
  opacity: 0;
  pointer-events: none;
  transition:
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.35s ease;
}

.stack__rail {
  position: fixed;
  left: 0;
  right: auto;
  top: auto;
  bottom: 0;
  transform: none;
  z-index: 210;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-start;
  gap: 0;
  pointer-events: none;
  overflow: visible;
  transition:
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.35s ease;
}

.stack__rail.stack__rail--spread {
  top: auto;
  bottom: 0;
  left: 0 !important;
  right: 0 !important;
  width: 100%;
  transform: none;
}

/* Boards pile — sibling of .stack so PDP (320) can cover it */
.stack__boards-rail {
  position: fixed;
  right: var(--pdp-related-rail-width);
  bottom: 0;
  z-index: 210;
  display: flex;
  flex-direction: row-reverse;
  align-items: flex-end;
  gap: 0;
  pointer-events: none;
  overflow: visible;
  /* Push distance is animated via --pdp-related-rail-width on html */
  transition: none;
}

/*
 * Boards cart: stage (inside .stack--open at 280) covers the pile while viewing;
 * pile rises above for Flip landings.
 */
.stack--boards-cart .stack__rail {
  z-index: 200;
}

.stack--boards-cart .stack__stage {
  z-index: 220;
}

.stack__boards-rail--cart:not(.stack__boards-rail--flipping) {
  z-index: 270;
}

/*
 * Open handoff: hide the Flip pile the moment cells are ready — even while
 * --flipping is still on. Otherwise Flip cards sit over the new grid for a beat.
 */
.stack__boards-rail--cart.stack__boards-rail--cells-ready {
  opacity: 0;
  pointer-events: none;
}

.stack__boards-rail--flipping:not(.stack__boards-rail--cells-ready) {
  z-index: 290;
  opacity: 1;
  pointer-events: none;
}

.stack__boards-rail .stack__pile-wrap {
  pointer-events: auto;
}

.stack__pile-wrap--board {
  position: relative;
}

/* Centered over the boards pile — fades with cart open / close */
.stack__boards-label {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 30;
  margin: 0;
  padding: 0.35rem 0.65rem;
  border: 0;
  border-radius: 6px;
  background: var(--text-color);
  color: var(--background-color);
  font-family: var(--serif);
  font-size: 16px;
  line-height: 1.2;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translate(-50%, -50%);
  transition: opacity 0.32s ease;
}

:global(html.dark) .stack__boards-label {
  background: color-mix(in srgb, var(--background-color) 88%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-color);
}

.stack__boards-label--visible {
  opacity: 1;
}

.stack__pile-card--board {
  /* Full pile cell footprint — Flip.fit / Flip.from drive this card like selection */
  left: 0;
  top: 0;
  right: auto;
  bottom: auto;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  aspect-ratio: auto;
  background: transparent;
  box-shadow: none;
  /* Explicit — don’t rely on later .stack__pile-card rule winning after Flip */
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Same aspect as grid board face — letterboxed inside the Flip card */
.stack__pile-board-face {
  position: absolute;
  left: 50%;
  top: 50%;
  width: calc(100% - 2 * var(--stack-cell-pad, 17%));
  max-height: calc(100% - 2 * var(--stack-cell-pad, 17%));
  aspect-ratio: var(--board-aspect, 16 / 9);
  transform: translate(-50%, -50%);
  overflow: hidden;
  /* Never show through the stack — cream behind letterboxed previews */
  background: var(--cream, var(--background-color, #f1ede4));
  box-sizing: border-box;
  border: 1px solid currentColor;
}

.stack__pile-board-face--empty {
  background: color-mix(in srgb, var(--background-color) 55%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

:global(html.dark) .stack__pile-board-face--empty {
  background: color-mix(in srgb, var(--background-color) 72%, transparent);
}

.stack__pile-board-face .stack__pile-image--board {
  width: 100%;
  height: 100%;
  padding: 0;
  object-fit: contain;
  background: transparent;
}

.stack__pile-board-face .stack__board-pile-label {
  width: 100%;
  height: 100%;
}

.stack__board-pile-label {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 0.5rem;
  box-sizing: border-box;
  text-align: center;
  font-size: var(--text-xs);
  color: var(--charcoal);
}

.stack__pile-wrap {
  position: relative;
  width: var(--stack-cell-size);
  height: var(--stack-cell-size);
  flex: 0 0 auto;
  pointer-events: auto;
  overflow: visible;
}

/* Collapsed multi-rail: inactive wraps take no space (GSAP parks them below) */
.stack__pile-wrap--parked {
  pointer-events: none !important;
}

.stack__pile-wrap--empty {
  width: var(--stack-cell-size);
  height: var(--stack-cell-size);
  min-height: 0;
}

/* Parked empties must not keep a cell above the pile — that slot plus the
   downward shift paints the dashed indicator on top of the active stack. */
.stack__pile-wrap--empty.stack__pile-wrap--parked {
  height: 0 !important;
  min-height: 0 !important;
  overflow: hidden;
}

.stack__pile-empty {
  /* 67% of the image content box (33% smaller), centered in the cell */
  --stack-empty-size: calc((100% - 2 * var(--stack-cell-pad, 17%)) * 0.67);
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  width: var(--stack-empty-size);
  height: var(--stack-empty-size);
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
  border-radius: 18px;
  border: 1px dashed color-mix(in srgb, var(--charcoal) 45%, transparent);
  background: color-mix(in srgb, var(--background-color) 20%, transparent);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  pointer-events: auto;
  cursor: pointer;
}

.stack__pile-empty-remove {
  position: absolute;
  top: 5px;
  right: 5px;
  left: auto;
  z-index: 2;
  width: 1.35rem;
  height: 1.35rem;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 5px;
  background: color-mix(in srgb, var(--background-color) 72%, transparent);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: grid;
  place-items: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.18s ease;
}

/* Inactive empty slots: show × on hover only. Active empty: never (can’t delete the receiving stack). */
.stack__pile-wrap:not(.stack__pile-wrap--receiving)
  .stack__pile-empty:hover
  .stack__pile-empty-remove {
  opacity: 1;
}

.stack__pile-empty-x {
  position: relative;
  width: 12px;
  height: 12px;
}

.stack__pile-empty-bar {
  position: absolute;
  left: 0;
  top: 50%;
  width: 12px;
  height: 1px;
  margin-top: -0.5px;
  background: var(--charcoal);
  transform-origin: center center;
}

.stack__pile-empty-bar:first-child {
  transform: rotate(45deg);
}

.stack__pile-empty-bar:last-child {
  transform: rotate(-45deg);
}

.stack__pile {
  position: absolute;
  inset: 0;
  z-index: 2;
  /* Same footprint as one open-grid cell so Flip keeps image size */
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: auto;
  border: 0;
  background: transparent;
  cursor: pointer;
  padding: 0;
}

/* Expand hit area for fanned cards — leave the right edge clear for the (+) */
.stack__pile::after {
  content: '';
    position: absolute;
    inset: var(--gutter);
    opacity: 0;
}

/* Above stage backdrop/grid, below controls (selection Flip).
 * Boards cart keeps the left rail under the stage via .stack--boards-cart. */
.stack--flipping:not(.stack--boards-cart) .stack__rail {
  z-index: 2;
}

.stack--flipping .stack__pile,
.stack__boards-rail--flipping .stack__pile {
  overflow: visible;
}

.stack__create {
  position: relative;
  z-index: 4;
  flex: 0 0 auto;
  width: var(--stack-cell-size);
  height: 0 !important;
  margin: 0;
  padding: 0 !important;
  box-sizing: border-box;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: none !important;
  display: grid;
  place-items: center;
  overflow: hidden;
  opacity: 0 !important;
}

.stack__create--visible,
.stack__create--ready {
  pointer-events: auto;
}

.stack__create-plus {
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 50%;
  border: 0;
  /* Match selection name tooltip colouring */
  background: var(--text-color);
  color: var(--background-color);
  display: grid;
  place-items: center;
}

:global(html.dark) .stack__create-plus {
  background: color-mix(in srgb, var(--background-color) 88%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-color);
}

.stack__rail:not(.stack__rail--multi) .stack__create:not(.stack__create--visible):not(.stack__create--ready) {
  height: 0;
  padding: 0;
  overflow: hidden;
}

.stack__rail:not(.stack__rail--multi) .stack__create-plus {
  opacity: 0;
  transition: opacity 0.28s ease;
}

.stack__rail:not(.stack__rail--multi) .stack__create--visible .stack__create-plus {
  opacity: 1;
}

.stack__create-plus-icon {
  position: relative;
  width: 12px;
  height: 12px;
}

.stack__create-plus-bar {
  position: absolute;
  left: 0;
  top: 50%;
  width: 12px;
  height: 1px;
  margin-top: -0.5px;
  background: currentColor;
  transform-origin: center center;
}

.stack__create-plus-bar:first-child {
  transform: rotate(0deg);
}

.stack__create-plus-bar:last-child {
  transform: rotate(90deg);
}

.stack__column {
  /* Full viewport height — top edge to bottom edge */
  position: fixed;
  z-index: 312;
  overflow: hidden;
  pointer-events: auto;
}

.stack__column-scroll {
  position: absolute;
  inset: 0;
  overflow-x: hidden;
  overflow-y: scroll;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
  scrollbar-width: none;
  pointer-events: auto;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
}

.stack__column-scroll::-webkit-scrollbar {
  display: none;
}

/* Pushes thumbs down when there aren't enough to fill the viewport */
.stack__column-pin {
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  pointer-events: none;
}

/* Pile footprint reserved at the bottom — last thumb sits on its top edge */
.stack__column-foot {
  flex: 0 0 70px;
  width: 100%;
  pointer-events: none;
}

/* Hide laid-out thumbs until flyers are parked on the pile */
.stack__column--preparing .stack__column-thumb {
  opacity: 0;
  visibility: hidden;
}

.stack__column-thumb {
  position: relative;
  width: 100%;
  height: auto;
  aspect-ratio: auto;
  flex: 0 0 auto;
  overflow: hidden;
  background: transparent;
  cursor: grab;
  cursor: -webkit-grab;
  touch-action: pan-y;
  user-select: none;
  box-sizing: border-box;
}

.stack__column-thumb:hover {
  cursor: grab;
  cursor: -webkit-grab;
}

.stack__column-thumb:active {
  cursor: grabbing;
  cursor: -webkit-grabbing;
}

/* Ghost is the item — source disappears while dragging */
.stack__column-thumb--lifted {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none;
}

/* Reserved slot while a board item Flips back — keeps layout, no image pop */
.stack__column-thumb--returning {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
}

.stack__column-ghost {
  opacity: 1 !important;
  visibility: visible !important;
  cursor: grabbing;
  cursor: -webkit-grabbing;
  box-shadow: none;
  background: transparent;
}

.stack__column-ctrl {
  position: absolute;
  z-index: 2;
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.stack__column-thumb:hover .stack__column-ctrl {
  opacity: 1;
  pointer-events: auto;
}

.stack__column-ctrl--clone {
  top: var(--thumb-ctrl-inset, 4px);
  left: var(--thumb-ctrl-inset, 4px);
}

.stack__column-thumb img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: auto;
  object-fit: contain;
  padding: var(--stack-cell-pad, 17%);
  box-sizing: border-box;
  pointer-events: none;
}

/* Ghost is already sized to the visual content box — no square padding */
.stack__column-ghost img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 0;
  box-sizing: border-box;
  pointer-events: none;
}

:global(html.stack-column-dragging),
:global(html.stack-column-dragging *) {
  cursor: grabbing !important;
}

.stack__column-close {
  position: fixed;
  bottom: 30px;
  z-index: 320;
  width: 3.25rem;
  height: 3.25rem;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--charcoal);
  display: grid;
  place-items: center;
  cursor: pointer;
  transform: translateX(-50%);
  pointer-events: auto;
}

.stack-column-close-enter-active {
  transition:
    opacity 0.3s ease 0.15s,
    transform 0.35s cubic-bezier(0.22, 1, 0.36, 1) 0.15s;
}

.stack-column-close-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.stack-column-close-enter-from,
.stack-column-close-leave-to {
  opacity: 0;
  transform: translateX(-50%) scale(0.88);
}

.stack-column-close-enter-to,
.stack-column-close-leave-from {
  opacity: 1;
  transform: translateX(-50%) scale(1);
}

.stack__column-close-icon {
  position: relative;
  display: block;
  width: 1rem;
  height: 1rem;
}

.stack__column-close-bar {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 100%;
  height: 1px;
  background: var(--warm-white);
  transform-origin: center center;
}

.stack__column-close-bar:first-child {
  transform: translate(-50%, -50%) rotate(45deg);
}

.stack__column-close-bar:last-child {
  transform: translate(-50%, -50%) rotate(-45deg);
}

.stack__pile--expanded,
.stack__pile--dispersing {
  pointer-events: none;
}

/*
 * Hide pile cards once the column owns them (.stack__pile--dispersing).
 * Kept visible while --preparing (flyers still taking off from the pile).
 */
.stack__pile--dispersing .stack__pile-card {
  visibility: hidden;
  pointer-events: none;
}

.stack--flipping .stack__pile-card,
.stack__boards-rail--flipping .stack__pile-card {
  overflow: visible;
}

.stack__pile-card {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  display: block;
  overflow: hidden;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  transform-origin: center center;
  transform: translate(var(--pile-x, 0px), var(--pile-y, 0px))
    rotate(var(--pile-r, 0deg)) scale(var(--pile-scale, 1));
  box-sizing: border-box;
}

.stack__pile-card {
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Invisible placeholder keeps z-index / spread while the flyer travels */
.stack__pile-card--arriving {
  opacity: 0;
  pointer-events: none;
  /* No transform tween when this card is revealed — pose is already final */
  transition: none;
}

/* Only suppress transitions while GSAP is driving the cards */
.stack--flipping .stack__pile-card,
.stack--flipping .stack__pile-board-face,
.stack__boards-rail--flipping .stack__pile-card,
.stack__boards-rail--flipping .stack__pile-board-face,
.stack__pile--restacking .stack__pile-card {
  transition: none;
}

.stack__pile--fanned .stack__pile-card--fan {
  transform: translate(var(--pile-hover-x), var(--pile-hover-y)) rotate(var(--pile-hover-r))
    scale(var(--pile-hover-scale, 1));
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Pointer lean is separate so it doesn't restart the fan's transform ease.
   The amount eases in from JS, so this transform has no transition of its own. */
.stack__pile-lean {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: center center;
  pointer-events: none;
  transform: translate(
      calc(var(--pile-mx, 0) * var(--pile-lean, 1) * (5px + var(--pile-depth, 0.5) * 9px)),
      calc(var(--pile-my, 0) * var(--pile-lean, 1) * (4px + var(--pile-depth, 0.5) * 7px))
    )
    rotate(
      calc(
        (
            var(--pile-mx, 0) * var(--pile-depth, 0.5) * -2.2deg +
              var(--pile-my, 0) * var(--pile-depth, 0.5) * 1.4deg
          ) * var(--pile-lean, 1)
      )
    );
}

.stack__pile-fan {
  display: contents;
}

/* Open pile: thumbs fan out into a bottom row, then magnify like a dock. */
.stack__pile-wrap--spread {
  width: max-content;
  max-width: 100%;
  min-width: 0;
  height: auto !important;
  min-height: 0 !important;
}

.stack__pile--spread {
  --dock-base: 30px;
  --dock-gap: 4px;
  --dock-max: 148px;
  --dock-reach: 62px;
  position: relative;
  display: block;
  width: max-content;
  max-width: 100%;
  min-width: 0;
  height: auto;
  overflow: visible;
  padding: 0;
  box-sizing: border-box;
  cursor: default;
  line-height: 0;
}

.stack__pile--spread .stack__pile-fan {
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  justify-content: flex-start;
  gap: var(--dock-gap);
  position: relative;
  width: max-content;
  max-width: 100%;
  min-width: 0;
  /* Room above the row so magnified thumbs aren’t clipped by the scroller. */
  padding: 320px 0 0;
  margin-top: -320px;
  overflow-x: auto;
  overflow-y: hidden;
  box-sizing: border-box;
  scrollbar-width: none;
  pointer-events: none;
}

.stack__pile--spread.stack__pile--spreading .stack__pile-fan {
  overflow: visible;
}

.stack__pile--spread .stack__pile-fan::-webkit-scrollbar {
  display: none;
}

.stack__pile--spread .stack__pile-lean,
.stack__pile--spread.stack__pile--fanned .stack__pile-lean {
  transform: none;
}

.stack__pile--spread .stack__pile-card,
.stack__pile--spread.stack__pile--fanned .stack__pile-card--fan {
  position: relative;
  left: auto;
  top: auto;
  bottom: auto;
  flex: 0 0 auto;
  width: var(--dock-base);
  height: auto;
  max-width: none;
  max-height: none;
  align-self: flex-end;
  transform: none;
  transform-origin: center bottom;
  overflow: visible;
  transition: none;
  pointer-events: auto;
}

.stack__pile--spreading .stack__pile-card {
  transition: none;
}

.stack__pile--spread .stack__pile-image {
  width: 100%;
  height: auto;
  padding: 0;
  object-fit: contain;
  object-position: center bottom;
}

@media (prefers-reduced-motion: reduce) {
  .stack__pile-card {
    transition: none;
  }
}

.stack__pile-image {
  display: block;
  width: 100%;
  height: 100%;
  padding: var(--stack-cell-pad, 17%);
  box-sizing: border-box;
  object-fit: contain;
  object-position: center;
  pointer-events: none;
}

.stack--lb-return .stack__pile-image {
  padding: 0;
}

.stack__pile-tip {
  position: absolute;
  left: calc(100% + 0.35rem);
  top: 50%;
  z-index: 30;
  margin: 0;
  padding: 0.35rem 0.65rem;
  border: 0;
  border-radius: 6px;
  /* Light mode: inverted — text colour fills, page background for type */
  background: var(--text-color);
  color: var(--background-color);
  font-family: var(--serif);
  font-size: var(--text-sm, 14px);
  line-height: 1.2;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transform: translate(-0.55rem, -50%);
  transition:
    opacity 0.28s ease,
    transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

:global(html.dark) .stack__pile-tip {
  background: color-mix(in srgb, var(--background-color) 88%, transparent);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  color: var(--text-color);
}

.stack__pile-tip--visible {
  opacity: 1;
  transform: translate(0, -50%);
}

.stack__stage {
  position: absolute;
  inset: 0;
  z-index: 1;
  visibility: hidden;
  pointer-events: none;
  /* Delay visibility:hidden until backdrop opacity fade finishes */
  transition: visibility 0s linear 0.55s;
}

.stack__stage--visible {
  visibility: visible;
  pointer-events: auto;
  transition: visibility 0s linear 0s;
}

/* Parked under the board composer — keep cream painted, don’t remount/fade */
.stack__stage--under-composer {
  visibility: hidden !important;
  pointer-events: none !important;
  transition: none !important;
}

.stack__stage--under-composer .stack__backdrop {
  opacity: 1 !important;
  transition: none !important;
}

.stack__backdrop {
  position: absolute;
  inset: 0;
  /* Selections cart: clear so the site WebGL field stays visible; hit-area only. */
  background: transparent;
  opacity: 0;
  /* Close fade out */
  transition: opacity 0.8s ease;
}

.stack__stage--visible .stack__backdrop {
  opacity: 1;
  /* Open fade in */
  transition: opacity 0.35s ease;
}

/* Boards cart / composer handoff still needs an opaque cream field. */
.stack--boards-cart .stack__backdrop,
.stack--boards-revealing .stack__backdrop,
.stack__stage--under-composer .stack__backdrop {
  background: var(--background-color, var(--cream));
}


/*
  Keep cell media invisible until cellsReady.
  Undo placeholders stay visible so they can fade with the stage on close.
  (Previously :not(.stack--flipping) allowed a flash at rest grid positions on open
  before Flip rewound them to the pile.)
*/
.stack:not(.stack--cells-ready) .stack__cell-media:not(.stack__cell-media--undo) {
  opacity: 0;
}

.stack__grid {
  --stack-cell-pad: 17%;
  --stack-enquiry-bar: calc(3.25rem + env(safe-area-inset-bottom, 0px));
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--header-height) 0 var(--stack-enquiry-bar);
  box-sizing: border-box;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  border-top: 1px solid transparent;
  transition: border-color 0.32s ease;
}

.stack__grid-track {
  position: relative;
  display: grid;
  align-content: start;
  align-items: stretch;
  justify-content: start;
  gap: 0;
  width: 100%;
  min-height: 100%;
  box-sizing: border-box;
}

/* First-row top rule. The selection grid draws this on the toolbar instead. */
.stack__grid-track::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 3;
  height: 1px;
  background: var(--grid-line);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.32s ease;
}

.stack__grid--lines .stack__grid-track::before {
  opacity: 1;
}

.stack__grid:not(.stack__grid--boards) .stack__grid-track::before {
  content: none;
}

.stack__toolbar::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 2;
  height: 1px;
  background: var(--grid-line);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.32s ease;
}

.stack__toolbar--lines::after {
  opacity: 1;
}

.stack__grid::-webkit-scrollbar {
  display: none;
}

.stack__grid--lines {
  border-top-color: var(--grid-line);
}

/* Let product cells fill around pinned board tiles */
.stack__grid--with-boards .stack__grid-track {
  grid-auto-flow: dense;
}

/* Shell stays in document flow — square tracks from gridAutoRows = column width */
.stack__cell {
  --stack-cell-pad: 17%;
  position: relative;
  width: 100%;
  height: auto;
  aspect-ratio: 1 / 1;
  align-self: start;
  min-width: 0;
  overflow: hidden;
  background: transparent;
  border-right: 1px solid transparent;
  border-bottom: 1px solid transparent;
  box-sizing: border-box;
  transition:
    border-color 0.32s ease,
    opacity 0.3s ease;
}

/* Saved board — spans 1×1 (mobile) or 3×2 (≥1000px / 6-col); height from span ratio */
.stack__cell--board {
  /* Same stability model as selection squares: size from track width, not stretch */
  aspect-ratio: var(--board-span-cols, 1) / var(--board-span-rows, 1);
  width: 100%;
  height: auto;
  min-height: 0;
  align-self: start;
  z-index: 1;
}

.stack__grid--boards .stack__grid-track {
  grid-auto-flow: dense;
}

.stack__cell--board .stack__cell-media {
  position: absolute;
  inset: 0;
}

/* Same aspect box as pile face — continuous Flip proportion */
.stack__cell-figure--board {
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid currentColor;
}

.stack__cell-figure--board-empty {
  width: 100%;
  border: 1px dashed color-mix(in srgb, var(--charcoal) 40%, transparent);
  background: var(--background-color, var(--cream));
}

.stack__board-hit {
  display: block;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  overflow: hidden;
  line-height: 0;
}

.stack__board-actions {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  opacity: 0;
  /* Keep overlay non-blocking so clicks on the thumb open the board */
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.stack__cell-figure--board:hover .stack__board-actions,
.stack__cell-figure--board:focus-within .stack__board-actions {
  opacity: 1;
}

.stack__board-action {
  width: 2.5rem;
  height: 2.5rem;
  display: grid;
  place-items: center;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #1f1c18;
  color: #faf7f2;
  cursor: pointer;
  pointer-events: none;
  transition: transform 0.18s ease, background 0.18s ease;
}

.stack__cell-figure--board:hover .stack__board-action,
.stack__cell-figure--board:focus-within .stack__board-action {
  pointer-events: auto;
}

.stack__board-action:hover {
  transform: scale(1.06);
  background: #161412;
}

.stack__board-action svg {
  display: block;
}

.stack__board-preview {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  background: transparent;
}

.stack__board-placeholder {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 0.75rem;
  box-sizing: border-box;
  text-align: center;
  color: var(--muted);
  font-size: var(--text-sm);
  opacity: 0;
  transition: opacity 0.35s ease;
}

/* Fade in after Flip land; fade out while flipping / peers intro (with the grid) */
.stack--cells-ready:not(.stack--flipping):not(.stack--boards-intro)
  .stack__board-placeholder {
  opacity: 1;
}

.stack__cell--board.stack__cell--scale-out .stack__cell-figure--board {
  transform: scale(0);
  transform-origin: center center;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

.stack__cell--board.stack__cell--scale-in .stack__cell-figure--board {
  transform: scale(0);
  transform-origin: center center;
  pointer-events: none;
}

.stack__cell--board.stack__cell--scaled-in .stack__cell-figure--board {
  transform: scale(1);
  transform-origin: center center;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
}

.stack__pile-image--board {
  object-fit: contain;
}

.stack__grid--lines .stack__cell {
  border-right-color: var(--grid-line);
  border-bottom-color: var(--grid-line);
}

/* Upload: the new cell's lines fade in before the image scales. */
.stack__grid--lines .stack__cell.stack__cell--line-in:not(.stack__cell--line-on) {
  border-right-color: transparent;
  border-bottom-color: transparent;
}

.stack__grid--lines .stack__cell.stack__cell--line-on {
  border-right-color: var(--grid-line);
  border-bottom-color: var(--grid-line);
}

/* Last cell in each row: no outer right rule. */
.stack__grid--lines .stack__grid-track--cols-1 .stack__cell,
.stack__grid--lines .stack__grid-track--cols-2 .stack__cell:nth-child(2n),
.stack__grid--lines .stack__grid-track--cols-3 .stack__cell:nth-child(3n),
.stack__grid--lines .stack__grid-track--cols-4 .stack__cell:nth-child(4n),
.stack__grid--lines .stack__grid-track--cols-5 .stack__cell:nth-child(5n),
.stack__grid--lines .stack__grid-track--cols-6 .stack__cell:nth-child(6n),
.stack__grid--lines .stack__grid-track--cols-7 .stack__cell:nth-child(7n) {
  border-right-color: transparent;
}

/* Opening PDP from cart — other items fade before the flyer moves */
.stack__grid--pdp-focus .stack__cell:not(.stack__cell--pdp-focus) {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease;
}

.stack__grid--pdp-focus .stack__cell--pdp-focus .stack__cell-ctrl {
  opacity: 0 !important;
  pointer-events: none !important;
  transition: opacity 0.3s ease;
}

/* Only this layer Flips — leaving the shell keeps the grid shape stable */
.stack__cell-media {
  position: absolute;
  inset: 0;
  min-width: 0;
  min-height: 0;
}

.stack__cell-copy,
.stack__cell-minus,
.stack__undo--list,
.stack__cell--upload {
  display: none;
}

.stack__cell-copy {
  padding: 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.stack__cell-name,
.stack__cell-meta {
  display: block;
  margin: 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.stack__cell-name {
  font-size: var(--text-sm);
  line-height: 1.3;
  color: var(--charcoal);
}

.stack__cell-meta {
  margin-top: 0.15rem;
  font-size: var(--text-xs);
  line-height: 1.3;
}

/* Undo fades with grid lines (same 0.32s window on close) */
.stack__cell-media--undo {
  opacity: 1;
  transition: opacity 0.32s ease;
}

.stack__grid:not(.stack__grid--lines) .stack__cell-media--undo {
  opacity: 0;
  pointer-events: none;
}

.stack__cell-media--undo .stack__cell-frame {
  pointer-events: none;
}

.stack__undo {
  width: auto;
  height: auto;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: var(--text-sm);
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
  pointer-events: auto;
  opacity: 0;
  transition:
    opacity 0.7s ease,
    color 0.2s ease;
}

.stack__cell--undo-ready:not(.stack__cell--undo-leaving) .stack__undo {
  opacity: 1;
}

.stack__cell--undo-leaving .stack__undo {
  opacity: 0;
  transition:
    opacity 0.22s ease,
    color 0.2s ease;
}

.stack__undo:hover {
  color: var(--charcoal);
}

/* Remove: hide controls, scale image out — then undo fades in */
.stack__cell--scale-out .stack__cell-ctrl,
.stack__cell--scale-in .stack__cell-ctrl,
.stack__cell--scaled-in .stack__cell-ctrl,
.stack__cell--scale-out .stack__board-actions,
.stack__cell--scale-in .stack__board-actions,
.stack__cell--scaled-in .stack__board-actions,
.stack__cell--scale-out .stack__free-handle {
  opacity: 0 !important;
  pointer-events: none !important;
  transition: none;
}

.stack__cell--scale-out .stack__cell-figure {
  transform: scale(0);
  transform-origin: center center;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

/* Undo restore: mount at 0, then scale up; controls return after */
.stack__cell--scale-in .stack__cell-figure {
  transform: scale(0);
  transform-origin: center center;
  pointer-events: none;
}

.stack__cell--scaled-in .stack__cell-figure {
  transform: scale(1);
  transform-origin: center center;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
}

/* Content box = cell minus padding on every side */
.stack__cell-frame {
  position: absolute;
  inset: var(--stack-cell-pad);
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  container-type: size;
}

/*
 * Board pad — 8.5% of the board cell on every side.
 * Must follow .stack__cell-frame so the generic 17% inset doesn’t win.
 */
.stack__cell-frame.stack__cell-frame--board {
  /* inset: 8.5%; */
  width: auto;
  height: auto;
}

/* Shrink-wraps to the contained image so controls sit on the image, not the square */
.stack__cell-figure:not(.stack__cell-figure--board) {
  position: relative;
  max-width: 100%;
  max-height: 100%;
  width: fit-content;
  height: fit-content;
  line-height: 0;
  transform-origin: center center;
}

.stack--enquiry-parked .stack__cell-figure {
  opacity: 0 !important;
  transition: none !important;
}

.stack__cell-figure.stack__cell-figure--board {
  position: relative;
  /* Fill the board frame — Flip / gsap land on the full cell, image letterboxes */
  width: 100%;
  height: auto;
  max-width: none;
  max-height: none;
  aspect-ratio: var(--board-aspect, 16/9);
  margin: 0;
  line-height: 0;
  transform-origin: center center;
}

.stack__cell-hit {
  display: block;
  max-width: 100%;
  max-height: 100%;
  padding: 0;
  border: 0;
  border-radius: 0px;
  overflow: hidden;
  background: transparent;
  cursor: pointer;
  line-height: 0;
}

.stack__cell-image {
  display: block;
  width: auto;
  height: auto;
  max-width: 100cqi;
  max-height: 100cqb;
  object-fit: contain;
  pointer-events: none;
}

.stack__cell-ctrl {
  position: absolute;
  z-index: 2;
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.stack__cell:hover .stack__cell-ctrl {
  opacity: 1;
  pointer-events: auto;
}

.stack__cell-ctrl--remove {
  top: var(--thumb-ctrl-inset, 4px);
  left: var(--thumb-ctrl-inset, 4px);
}

.stack__cell-ctrl--cycle {
  top: var(--thumb-ctrl-inset, 4px);
  right: var(--thumb-ctrl-inset, 4px);
}

/* Header / non-Flip opens only — never re-run after Flip settles */
.stack--soft-enter .stack__cell-media {
  animation: stack-cell-in 0.7s ease both;
}

.stack--flipping .stack__cell-media {
  animation: none;
}

@keyframes stack-cell-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.stack__boards {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 0.75rem;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: var(--gutter);
  box-sizing: border-box;
  overflow: auto;
}

.stack__boards-empty {
  margin: auto;
  color: var(--muted);
}

.stack__board {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  width: 10rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--charcoal);
  text-align: left;
  cursor: pointer;
}

.stack__board-thumb {
  display: block;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--sand);
}

.stack__board-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.stack__board-meta {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: var(--text-sm);
}

.stack__board-count {
  color: var(--muted);
}

.stack__controls {
  position: fixed;
  right: var(--gutter);
  bottom: var(--gutter);
  /* Above stage, pile, and GSAP Flip absolute layers */
  z-index: 420;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  width: var(--side-column-width);
  max-width: calc(100vw - (var(--gutter) * 2));
  padding: var(--gutter);
  box-sizing: border-box;
  background: var(--panel-bg);
  border: 1px solid var(--grid-line);
  backdrop-filter: blur(50px);
  -webkit-backdrop-filter: blur(50px);
  opacity: 1;
  pointer-events: none;
  /* Park below the viewport; slide up on open */
  transform: translateY(calc(100% + var(--gutter) + 1rem));
  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.stack__controls--visible {
  pointer-events: auto;
  transform: translateY(0);
  /* Slight enter delay; leave has no delay so close feels earlier than backdrop */
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1) 0.2s;
}

.stack__controls-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
}

/* Selection cart — fixed top toolbar */
.stack__toolbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 420;
  --stack-toolbar-pad: var(--gutter);
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--header-height);
  padding: 0 var(--stack-toolbar-pad);
  box-sizing: border-box;
  background: color-mix(in srgb, var(--background-color, var(--cream)) 88%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s ease;
}

.stack__toolbar--visible {
  opacity: 1;
  pointer-events: auto;
}

.stack__toolbar--freeform {
  background: transparent;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.stack__toolbar .stack__close {
  justify-self: start;
  visibility: hidden;
  pointer-events: none;
}

.stack__toolbar-center {
  position: relative;
  justify-self: center;
  max-width: min(28rem, 70vw);
  min-width: 0;
}

.stack__title-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-width: 0;
}

.stack__toolbar .stack__title {
  flex: 0 1 auto;
  max-width: 100%;
  text-align: center;
  cursor: text;
}

.stack__title-caret {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 1rem;
  height: 1rem;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--charcoal);
  cursor: pointer;
}

.stack__title-caret:hover {
  color: var(--accent, var(--charcoal));
}

.stack__title-caret-icon {
  display: block;
  width: 0.45rem;
  height: 0.45rem;
  border-right: 1.25px solid currentColor;
  border-bottom: 1.25px solid currentColor;
  transform: translateY(-15%) rotate(45deg);
}

.stack__selection-menu {
  position: absolute;
  top: calc(100% + 0.5rem);
  left: 50%;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: max(12rem, 100%);
  max-width: min(22rem, 80vw);
  padding: 0.4rem;
  box-sizing: border-box;
  background: var(--panel-bg, var(--warm-white));
  border: 1px solid var(--grid-line);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--charcoal) 12%, transparent);
  transform: translateX(-50%);
}

.stack__selection-option {
  display: block;
  width: 100%;
  padding: 0.55rem 0.7rem;
  border: 0;
  background: transparent;
  text-align: left;
  font-size: var(--text-xs);
  color: var(--charcoal);
  cursor: pointer;
}

.stack__selection-option:hover {
  background: color-mix(in srgb, var(--charcoal) 6%, transparent);
}

.stack__selection-option--active {
  background: color-mix(in srgb, var(--charcoal) 8%, transparent);
}

.stack__selection-option--new,
.stack__selection-option--edit {
  margin-top: 0.25rem;
  border-top: 1px solid var(--grid-line);
}

.stack__selection-option--edit + .stack__selection-option--edit {
  margin-top: 0;
  border-top: 0;
}

.stack__selection-option--danger {
  color: var(--muted);
}

.stack__selection-option--danger:hover:not(:disabled) {
  color: var(--red, #ff0000);
  background: transparent;
}

.stack__selection-option:disabled {
  opacity: 0.4;
  cursor: default;
}

.stack__toolbar-actions {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 40px;
}

.stack__toolbar-send {
  position: relative;
  display: flex;
  align-items: center;
  overflow: visible;
}

.stack__toolbar-create {
  position: static;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0.5rem 1rem;
  border: 0;
  border-radius: var(--ui-border-radius);
  background: var(--red);
  font-size: var(--text-xs);
  color: #fff;
  text-decoration: none;
  cursor: pointer;
  white-space: nowrap;
}

.stack__toolbar-create:hover:not(:disabled) {
  background: color-mix(in srgb, var(--red) 82%, #000);
  color: #fff;
}

.stack__toolbar-create:disabled {
  opacity: 0.4;
  cursor: default;
  text-decoration: none;
}

.stack__toolbar-create--close {
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: transparent;
  color: var(--charcoal);
  transition: border-color 0.2s ease, color 0.2s ease;
}

.stack__toolbar-create--close:hover:not(:disabled) {
  background: transparent;
  color: var(--charcoal);
  border-color: currentColor;
}

.stack__toolbar-create-short {
  display: none;
}

/* Desktop: the wrapper disappears so Close, the view pill, and the corner stay fixed. */
.stack__dock {
  display: contents;
}

.stack__view-toggle {
  position: fixed;
  left: 50%;
  bottom: calc(20px + var(--stack-enquiry-bar, 3.25rem));
  z-index: 430;
  transform: translateX(-50%) translateY(8px);
  opacity: 0;
  pointer-events: none;
  transition:
    opacity 0.4s ease,
    transform 0.4s ease;
}

.stack__view-toggle--visible {
  opacity: 1;
  pointer-events: auto;
  transform: translateX(-50%);
}

.stack__glass-toggle {
  position: relative;
  flex: none;
}

.stack__lightbox {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}

.stack__lightbox-caption {
  position: absolute;
  top: var(--lb-name-top, calc(100% - 120px));
  left: 50%;
  z-index: 3;
  width: min(70vw, 640px);
  margin: 0;
  transform: translate(-50%, -50%);
  pointer-events: none;
  text-align: center;
  opacity: 0;
  transition: opacity 0.55s ease;
}

.stack__lightbox-name {
  margin: 0;
  color: var(--charcoal);
}

.stack__lightbox-meta {
  margin: 0.35rem 0 0;
  font-family: var(--mono);
  font-size: var(--text-sm, 13px);
  letter-spacing: 0.065em;
  line-height: 1.3;
}

.stack__lightbox-remove {
  display: none;
}

.stack__lightbox--settled .stack__lightbox-caption {
  opacity: 1;
}

.stack--enquiry-parked .stack__lightbox-caption {
  opacity: 0;
  transition: opacity 0.2s ease;
}

@media (prefers-reduced-motion: reduce) {
  .stack__lightbox-caption,
  .stack--enquiry-parked .stack__lightbox-caption {
    transition: none;
  }
}

.stack__lightbox-item.stack__cell {
  position: absolute;
  top: 0;
  left: 0;
  width: auto;
  height: auto;
  aspect-ratio: auto;
  margin: 0;
  overflow: visible;
  border: 0;
  background: transparent;
  visibility: hidden;
  transition: none;
  will-change: transform;
}

.stack--view-flip .stack__lightbox-item,
.stack--flipping .stack__lightbox-item,
.stack--lb-handoff .stack__lightbox-item {
  opacity: 0 !important;
  transition: none !important;
}

.stack__lightbox-item .stack__cell-frame,
.stack__lightbox-item .stack__cell-hit {
  overflow: visible;
}

.stack__lightbox-item .stack__cell-frame {
  inset: 0;
}

.stack__lightbox-item .stack__cell-figure,
.stack__lightbox-item .stack__cell-hit,
.stack__lightbox-item .stack__cell-image {
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
}

.stack__lightbox-item .stack__cell-image {
  object-fit: contain;
}

.stack__close-global {
  position: fixed;
  bottom: calc(20px + var(--stack-enquiry-bar, 3.25rem));
  left: 60px;
  z-index: 430;
  margin: 0;
  padding: 0.45rem 1.05rem;
  border: 1px solid color-mix(in srgb, currentColor 70%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--background-color, var(--cream)) 88%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  color: var(--text-color);
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition:
    opacity 0.4s ease,
    transform 0.4s ease,
    border-color 0.2s ease;
}

.stack__corner {
  position: fixed;
  right: 60px;
  bottom: calc(20px + var(--stack-enquiry-bar, 3.25rem));
  z-index: 430;
  display: flex;
  align-items: center;
  gap: 20px;
  overflow: visible;
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition:
    opacity 0.4s ease,
    transform 0.4s ease;
}

.stack__corner--visible {
  opacity: 1;
  pointer-events: auto;
  transform: none;
}

.stack__upload {
  position: relative;
  overflow: visible;
}

.stack__upload-note {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  z-index: 0;
  margin: 0;
  overflow: visible;
  pointer-events: none;
  opacity: 1;
  transition: opacity 0.16s ease;
}

.stack__corner--visible .stack__upload-dissolve {
  pointer-events: auto;
}

.stack__upload-note--leaving {
  opacity: 0;
  pointer-events: none;
}

.stack__upload-global {
  position: relative;
  z-index: 1;
}

.stack__upload-dissolve {
  overflow: visible;
  font-family: var(--lacquer);
  font-size: clamp(1.35rem, 2.8vw, 1.85rem);
  font-weight: 400;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: var(--charcoal);
  white-space: nowrap;
}

.stack__upload-dissolve :deep(.dissolve-text__measure) {
  font: inherit;
  letter-spacing: inherit;
  color: inherit;
}

.stack__undo-global,
.stack__tidy-global,
.stack__upload-global {
  margin: 0;
  padding: 0.45rem 1.05rem;
  border: 1px solid color-mix(in srgb, currentColor 70%, transparent);
  border-radius: 0;
  background: color-mix(in srgb, var(--background-color, var(--cream)) 88%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease;
}

.stack__undo-global {
  display: inline-flex;
  align-items: center;
  color: var(--charcoal);
}

.stack__undo-global-icon {
  display: none;
}

.stack__tidy-global,
.stack__upload-global {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: var(--text-color);
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
}

.stack__tidy-global {
  position: fixed;
  left: 60px;
  bottom: calc(20px + var(--stack-enquiry-bar, 3.25rem));
  z-index: 430;
  opacity: 0;
  pointer-events: none;
  transform: translateY(8px);
  transition:
    opacity 0.4s ease,
    transform 0.4s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.stack__tidy-global--visible {
  opacity: 1;
  pointer-events: auto;
  transform: none;
}

.stack__tidy-global:disabled {
  cursor: default;
}

.stack__tidy-global--visible:disabled {
  opacity: 0.4;
  pointer-events: none;
}

.stack__upload-global svg {
  margin-right: -5px;
}

.stack__upload-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.stack__close-global--visible {
  opacity: 1;
  pointer-events: auto;
  transform: none;
}

.stack__undo-global:hover,
.stack__tidy-global:hover:not(:disabled),
.stack__upload-global:hover,
.stack__close-global:hover {
  color: var(--text-color);
  border-color: currentColor;
}

.stack--view-flip [data-stack-id] {
  opacity: 0 !important;
  transition: none !important;
}

:global(.stack__view-flyer) {
  position: fixed;
  margin: 0;
  object-fit: contain;
  pointer-events: none;
  border-radius: 2px;
}

.stack__freeform-dots {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-color: color-mix(in srgb, var(--charcoal) 22%, transparent);
  -webkit-mask-image:
    repeating-linear-gradient(#000 0, #000 2px, transparent 2px, transparent 48px),
    repeating-linear-gradient(
      90deg,
      #000 0,
      #000 2px,
      transparent 2px,
      transparent 48px
    );
  -webkit-mask-composite: source-in;
  mask-image:
    repeating-linear-gradient(#000 0, #000 2px, transparent 2px, transparent 48px),
    repeating-linear-gradient(
      90deg,
      #000 0,
      #000 2px,
      transparent 2px,
      transparent 48px
    );
  mask-composite: intersect;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.stack__freeform-dots--on {
  opacity: 1;
}

.stack__freeform-dots--leaving {
  opacity: 0;
  transition-duration: 0.2s;
}

.stack__freeform {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: var(--header-height) 28px 120px;
  box-sizing: border-box;
}

.stack__freeform-tip {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 0.35em;
  margin: 0;
  padding: var(--header-height) 28px 120px;
  box-sizing: border-box;
  text-align: center;
  pointer-events: none;
  opacity: 0;
  filter: blur(8px);
  transition:
    opacity 0.9s ease,
    filter 0.9s ease;
}

.stack__freeform-tip--ready {
  opacity: 1;
  filter: blur(0);
}

.stack__freeform-tip--gone {
  opacity: 0;
  filter: blur(10px);
  transition-duration: 1.1s;
}

.stack__freeform-tip--leaving {
  opacity: 0;
  filter: none;
  pointer-events: none;
  transition: opacity 0.16s ease;
}

.stack__freeform-dissolve {
  max-width: none;
  width: max-content;
  font-family: var(--lacquer);
  font-size: clamp(1.35rem, 2.8vw, 1.85rem);
  font-weight: 400;
  line-height: 1.25;
  letter-spacing: 0.01em;
  color: var(--charcoal);
  overflow: visible;
}

.stack__freeform-dissolve :deep(.dissolve-text__measure) {
  font: inherit;
  letter-spacing: inherit;
  color: inherit;
}

.stack__freeform-plane {
  position: relative;
  width: 100%;
  height: 100%;
}

.stack__free-card.stack__cell {
  position: absolute;
  aspect-ratio: auto;
  overflow: visible;
  border: 0;
  background: transparent;
}

.stack__free-card .stack__cell-frame {
  inset: 0;
  overflow: visible;
}

.stack__free-card .stack__cell-figure,
.stack__free-card .stack__cell-hit,
.stack__free-card .stack__cell-image {
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
}

.stack__free-card .stack__cell-hit,
.stack__free-card .stack__cell-image {
  -webkit-user-drag: none;
  user-select: none;
}

.stack__free-card .stack__cell-hit {
  cursor: grab;
  cursor: -webkit-grab;
}

.stack__free-card .stack__cell-image {
  object-fit: contain;
  pointer-events: none;
}

.stack__free-handle {
  position: absolute;
  z-index: 4;
  width: 10px;
  height: 10px;
  background: var(--elevated-bg);
  border: 0.05em solid var(--charcoal);
  border-radius: 0;
  opacity: 0;
  transform: translate(-50%, -50%);
  touch-action: none;
  transition: opacity 0.12s ease;
  border-radius:10px;
}

.stack__free-handle::before {
  content: '';
  position: absolute;
  inset: -10px;
}

.stack__free-card:hover .stack__free-handle,
.stack__free-card--handles .stack__free-handle {
  opacity: 1;
}

.stack__free-handle--tl {
  top: 0;
  left: 0;
  cursor: nwse-resize;
}

.stack__free-handle--tr {
  top: 0;
  left: 100%;
  cursor: nesw-resize;
}

.stack__free-handle--bl {
  top: 100%;
  left: 0;
  cursor: nesw-resize;
}

.stack__free-handle--br {
  top: 100%;
  left: 100%;
  cursor: nwse-resize;
}

/* Full-width enquiry — rises after disperse */
.stack__enquiry {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 435;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 3.25rem;
  padding: 0.9rem var(--gutter) calc(0.9rem + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  border: 0;
  background: var(--red);
  color: #fff;
  cursor: pointer;
  pointer-events: none;
  transform: translateY(100%);
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.stack__enquiry--visible {
  pointer-events: auto;
  transform: translateY(0);
}

.stack__enquiry:disabled {
  opacity: 0.55;
  cursor: default;
}

.stack__enquiry:hover:not(:disabled) {
  filter: brightness(0.95);
}

.stack__close {
  flex-shrink: 0;
  width: 25px;
  height: 25px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid currentColor;
  background: var(--elevated-bg, #fff);
  color: var(--charcoal);
  box-sizing: border-box;
  cursor: pointer;
}

.stack__close:hover {
  color: var(--accent, var(--charcoal));
  border-color: currentColor;
}

.stack__close-icon {
  position: relative;
  display: block;
  width: 11px;
  height: 11px;
}

.stack__close-icon::before,
.stack__close-icon::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 100%;
  height: 1px;
  background: currentColor;
}

.stack__close-icon::before {
  transform: translate(-50%, -50%) rotate(45deg);
}

.stack__close-icon::after {
  transform: translate(-50%, -50%) rotate(-45deg);
}

.stack__title {
  margin: 0;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--mono);
  font-size: 16px;
  font-weight: 400;
  font-style: normal;
  letter-spacing: normal;
  line-height: 1.5;
  color: var(--charcoal);
  caret-color: var(--charcoal);
  outline: none;
}

.stack__title[contenteditable='true'] {
  cursor: text;
  overflow: visible;
  text-overflow: clip;
}

.stack__count {
  margin: 0;
  font-size: var(--text-xs);
  color: var(--muted);
}

.stack__confirm {
  position: fixed;
  inset: 0;
  z-index: 430;
  display: grid;
  place-items: center;
  padding: var(--gutter);
  box-sizing: border-box;
  background: color-mix(in srgb, var(--charcoal) 28%, transparent);
  pointer-events: auto;
}

.stack__confirm-box {
  width: 100%;
  max-width: 22rem;
  padding: 1.5rem;
  background: var(--panel-bg, var(--warm-white));
  border: 1px solid var(--grid-line);
  box-sizing: border-box;
}

.stack__confirm-title {
  margin: 0 0 0.5rem;
  font-size: var(--text-lg);
  color: var(--charcoal);
}

.stack__confirm-text {
  margin: 0 0 1.5rem;
  font-size: var(--text-sm);
  color: var(--muted);
}

.stack__confirm-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.stack__confirm-actions .btn {
  width: 100%;
  border-radius: 0;
  border: 1px solid var(--grid-line);
}

.stack__control-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
}

.stack__link {
  padding: 0;
  border: 0;
  background: transparent;
  font-size: var(--text-xs);
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.stack__link:hover:not(:disabled) {
  color: var(--charcoal);
}

.stack__link:disabled {
  opacity: 0.4;
  cursor: default;
}

.stack__controls .btn {
  width: 100%;
  border-radius: 0;
  border: 1px solid var(--grid-line);
}

.stack__controls .btn:disabled {
  opacity: 0.4;
  pointer-events: none;
}

@media (max-width: 767px) {
  .stack:not(.stack--open) {
    display: none;
  }

  .stack,
  .stack.stack--open {
    top: var(--header-height);
  }

  .stack__toolbar {
    top: var(--header-height);
    border-top: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  }

  .stack__stage,
  .stack__stage--visible {
    transform: none;
    transition: none;
  }

  .stack__backdrop,
  .stack__stage--visible .stack__backdrop {
    opacity: 1;
    transition: none;
  }

  .stack__controls {
    width: auto;
    left: var(--gutter);
    right: var(--gutter);
  }

  .stack__toolbar {
    --stack-toolbar-pad: var(--gutter);
    grid-template-columns: 1fr auto 1fr;
    gap: 0.45rem;
  }

  .stack__toolbar .stack__close {
    visibility: hidden;
    pointer-events: none;
  }

  .stack__toolbar-center {
    justify-self: center;
    max-width: none;
  }

  .stack__toolbar-actions {
    gap: 0.55rem;
  }

  .stack__toolbar-create {
    padding: 0.4rem 0.75rem;
  }

  .stack__dock {
    display: none;
  }

  .stack__grid--list {
    border-left: 0;
    border-right: 0;
  }

  .stack__grid--list .stack__grid-track {
    width: 100%;
    justify-content: stretch;
  }

  .stack__grid--list .stack__grid-track::before {
    content: none;
  }

  .stack__grid--list .stack__cell {
    display: grid;
    grid-template-columns: 4.75rem minmax(0, 1fr) 2.75rem;
    align-items: center;
    column-gap: 0.75rem;
    width: 100%;
    height: 4.75rem;
    aspect-ratio: auto;
    overflow: visible;
    padding: 0 var(--gutter);
    border-right: 0;
    border-left: 0;
    border-bottom-color: var(--grid-line);
    box-sizing: border-box;
  }

  .stack__grid--list .stack__cell-media {
    position: relative;
    inset: auto;
    width: 3.5rem;
    height: 3.5rem;
    justify-self: start;
  }

  .stack__grid--list .stack__cell-frame {
    inset: 0;
  }

  .stack__grid--list .stack__cell-copy {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
  }

  .stack__grid--list .stack__cell-minus {
    display: grid;
    position: relative;
    justify-self: center;
    opacity: 1;
    pointer-events: auto;
  }

  .stack__grid--list .stack__cell-ctrl {
    display: none;
  }

  .stack__grid--list .stack__cell--undo .stack__undo:not(.stack__undo--list) {
    display: none;
  }

  .stack__grid--list .stack__undo--list {
    display: block;
    justify-self: start;
    text-align: left;
  }

  .stack__grid--list .stack__cell--undo-leaving .stack__undo--list {
    opacity: 0;
  }

  .stack__grid--list .stack__cell--upload {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    cursor: pointer;
    border-bottom-color: var(--grid-line);
  }

  .stack__grid--list .stack__cell--upload span {
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .stack__upload-note {
    display: none;
  }

  .stack__lightbox-remove {
    display: block;
    position: absolute;
    top: calc(100% + 0.7rem);
    left: 50%;
    transform: translateX(-50%);
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--red);
    cursor: pointer;
    pointer-events: none;
    white-space: nowrap;
  }

  .stack__lightbox--settled .stack__lightbox-remove {
    pointer-events: auto;
  }

  .stack__lightbox-item .stack__cell-ctrl,
  .stack__lightbox-item:hover .stack__cell-ctrl,
  .stack__lightbox-item:focus-within .stack__cell-ctrl {
    opacity: 0;
    pointer-events: none;
  }

  .stack__lightbox-item .stack__cell-hit,
  .stack__lightbox-item .stack__cell-image {
    cursor: default;
  }
}
</style>
