import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  Type,
  ViewChild,
  inject,
} from '@angular/core';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  IApiSeatmapResponse,
  IConfig,
  IDeckData,
  IExistingSeatsLabelsInfo,
  IFlight,
  IInitialLayoutData,
  ILayoutData,
  ILegendItem,
  IMediaData,
  IPassenger,
  ISeatData,
  ISeatFeature,
  ISeatMouseClickData,
  ISeatMouseEnterData,
  ISeatMouseLeaveData,
  ITooltipData,
  ITooltipRequestData,
  IWingsInfo,
  TSeatAvailability,
} from '../../types';
import {
  CLASS_CODE_MAP,
  DEFAULT_COLOR_THEME,
  DEFAULT_LANG,
  DEFAULT_SEAT_MAP_WIDTH,
  DEFAULT_UNITS,
  ENTITY_STATUS_MAP,
  LEGACY_COLOR_THEME,
  LOCALES_MAP,
  SCALE_TYPES,
  WCAG_COLOR_THEME,
} from '../../constants';
import { getWcagFlags, TResolvedWcagFlags } from '../../utils/wcag-flags';
import { getNativeRowHeight } from '../../utils/cabin-utils';
import { calculateMapSize } from '../../utils/map-size';
import { getEnvironmentInfo } from '../../services/environment.service';
import {
  JetsSeatMapService,
  clearPassengerSeatsOnUnavailable,
  getEventPrice,
} from '../../services/jets-seat-map.service';
import { SeatGridNavigationService, ICellPos } from '../../services/seat-grid-navigation.service';
import { JetsSeatMapPreparerService } from '../../services/jets-seat-map-preparer.service';
import { JetsDeckComponent } from '../jets-deck/jets-deck.component';
import { JetsTooltipComponent } from '../jets-tooltip/jets-tooltip.component';
import { JetsNotInitComponent } from '../jets-not-init/jets-not-init.component';
import { JetsNoDataComponent } from '../jets-no-data/jets-no-data.component';
import { JetsPlaneBodyComponent } from '../jets-plane-body/jets-plane-body.component';
import { JetsDeckSelectorComponent } from '../jets-deck-selector/jets-deck-selector.component';
import { JetsDeckSeparatorComponent } from '../jets-deck-separator/jets-deck-separator.component';
import { JetsWingComponent } from '../jets-wing/jets-wing.component';
import { JetsSeatListComponent } from '../jets-seat-list/jets-seat-list.component';

// Module-scope counter for stable per-instance IDs used by ARIA wiring
// (region heading, skip-link target, deck panel/tab id pairs). Restarting
// the counter on each app load is fine — IDs only need to be unique within
// the current document, not across reloads.
let _jetsSeatMapInstanceUid = 0;
const nextSeatMapInstanceId = (): string => `jets-seatmap-${++_jetsSeatMapInstanceUid}`;

@Component({
  selector: 'sm-jets-seat-map',
  standalone: true,
  imports: [
    CommonModule,
    NgComponentOutlet,
    JetsDeckComponent,
    JetsTooltipComponent,
    JetsNotInitComponent,
    JetsNoDataComponent,
    JetsPlaneBodyComponent,
    JetsDeckSelectorComponent,
    JetsDeckSeparatorComponent,
    JetsWingComponent,
    JetsSeatListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jets-seat-map.component.html',
  styleUrls: ['./jets-seat-map.component.scss'],
})
export class JetsSeatMapComponent implements OnInit, OnChanges, OnDestroy {
  @Input() flight!: IFlight;
  @Input() config!: IConfig;
  @Input() availability?: TSeatAvailability;
  @Input() passengers?: IPassenger[];
  @Input() currentDeckIndex = 0;
  /**
   * Scroll to a specific seat and open its tooltip. Matches React's seatJumpTo prop.
   * Reassigning the same value will not re-trigger the jump.
   */
  @Input() seatJumpTo?: { seatLabel: string };

  @Output() seatMapInited = new EventEmitter<IInitialLayoutData>();
  @Output() seatSelected = new EventEmitter<IPassenger[]>();
  @Output() seatUnselected = new EventEmitter<IPassenger[]>();
  @Output() tooltipRequested = new EventEmitter<ITooltipRequestData>();
  @Output() layoutUpdated = new EventEmitter<ILayoutData>();
  @Output() availabilityApplied = new EventEmitter<IExistingSeatsLabelsInfo>();
  @Output() deckChanged = new EventEmitter<number>();
  @Output() loadError = new EventEmitter<string>();
  @Output() seatMouseEnter = new EventEmitter<ISeatMouseEnterData>();
  /**
   * React parity: fired when the cursor leaves a seat **only while
   * `tooltipOnHover === true`**. In React (JetsSeat.js:128-129) the DOM
   * mouseleave listener is attached only in hover mode, so the callback
   * cannot fire outside it. Mirrors React's `onSeatMouseLeave`.
   */
  @Output() seatMouseLeave = new EventEmitter<ISeatMouseLeaveData>();
  /**
   * Fired when a seat is clicked while `externalPassengerManagement` and
   * `tooltipOnHover` are both enabled. Matches React's onSeatMouseClick.
   */
  @Output() seatMouseClick = new EventEmitter<ISeatMouseClickData>();
  @Output() activeTooltipChanged = new EventEmitter<ITooltipData | null>();
  @Output() legendReady = new EventEmitter<ILegendItem[]>();
  @Output() mediaReady = new EventEmitter<IMediaData | null>();
  @Output() passengersChanged = new EventEmitter<IPassenger[]>();
  @Output() selectAvailableChanged = new EventEmitter<boolean>();
  @Output() currencyDetected = new EventEmitter<string>();
  @Output() hasAvailabilityChanged = new EventEmitter<boolean>();

  @ViewChild('mapContainer') mapContainer!: ElementRef<HTMLElement>;
  private readonly hostEl: ElementRef<HTMLElement> = inject(ElementRef);
  /** Inner wrapper that carries the horizontal `rotate(90deg)`; the cabin
   *  content lives here while the tooltip stays in the un-rotated container. */
  @ViewChild('rotor') rotor?: ElementRef<HTMLElement>;

  content: IDeckData[] = [];
  media: IMediaData | null = null;
  isSeatMapInited = false;
  isLoading = false;
  error: string | null = null;

  // Cache for the merged colorTheme so `resolvedConfig.colorTheme` keeps a
  // stable reference across change-detection (see resolvedConfig).
  private _mergedThemeComputed = false;
  private _mergedThemeKey: IConfig['colorTheme'] = undefined;
  private _mergedThemeValue: IConfig['colorTheme'] = undefined;
  activeTooltip: ITooltipData | null = null;
  passengersList: IPassenger[] = [];
  activeDeckIndex = 0;

  /** Swapped container dimensions in horizontal mode (the rotor's pre-rotation
   *  size, measured post-render). `null` in vertical → falls back to width/auto.
   *  Mirrors React's outer container `width: scaledTotalDecksHeight`. */
  horizontalContainerWidth: number | null = null;
  horizontalContainerHeight: number | null = null;
  /** Pixels to nudge the rotor so its painted content (side cabin labels,
   *  wings, nose/tail caps that overflow the fuselage box) is pulled fully
   *  inside the reserved container instead of being clipped at the top/left. */
  horizontalOffsetX = 0;
  horizontalOffsetY = 0;

  private _flightId: string | null = null;
  private _prevLang: string | null = null;
  private _prevUnits: string | null = null;

  // ─── Alternative-view (list vs grid) state ──────────────────────────────
  /**
   * User toggle override. `null` means "follow config / viewport". Set when
   * the user clicks the toggle button so a viewport resize doesn't fight
   * the user's intent.
   */
  viewOverride: 'grid' | 'list' | null = null;

  /** Tracks `matchMedia('(max-width: 480px)').matches` for `'auto'` mode. */
  private _viewportNarrow = false;
  private _viewportMql: MediaQueryList | null = null;
  private _viewportMqlListener: ((e: MediaQueryListEvent) => void) | null = null;

  // ─── Per-instance ARIA identifiers ──────────────────────────────────────
  // Generated lazily via a module-level counter so multiple seat maps on the
  // same page get distinct ids for region heading, skip-link target, and
  // tab/tabpanel wiring.
  readonly instanceId: string = nextSeatMapInstanceId();
  readonly mapHeadingId: string = `${this.instanceId}-heading`;
  readonly afterId: string = `after-${this.instanceId}`;

  constructor(
    private seatmapService: JetsSeatMapService,
    private cdr: ChangeDetectorRef,
    private liveAnnouncer: LiveAnnouncer,
    private gridNav: SeatGridNavigationService
  ) {}

  // ─── Grid keyboard navigation state (commit 7) ──────────────────────────
  /**
   * Currently focused cell in the seat grid. Drives roving-tabindex (the
   * cell with `tabindex=0` is the only Tab entry point; arrow keys then
   * move focus within the grid). Updated on `focusin` from any seat and
   * by `onGridKeydown` after a successful nav move.
   */
  focusedCell: ICellPos = { deckIdx: 0, rowIdx: 0, colIdx: 0 };

  // ─── Tooltip dialog focus return (commit 11 / WCAG 2.4.3) ───────────────
  /**
   * The element that opened the tooltip (a seat `<div>` or list-row button).
   * Captured in `_showTooltip` and consumed by `onTooltipClose` / Select /
   * Unselect to restore keyboard focus back to the trigger when the dialog
   * goes away — same pattern as any non-modal dialog (a la `mat-menu`).
   * `null` while no tooltip is open.
   */
  private _lastTriggerElement: HTMLElement | null = null;

  /** Resolved WCAG flag set — single source of truth for every feature gate. */
  get wcagFlags(): TResolvedWcagFlags {
    return getWcagFlags(this.config);
  }

  get resolvedConfig(): IConfig {
    const env = getEnvironmentInfo();
    // Firefox doesn't fully support CSS zoom — force SCALE mode
    let scaleType = this.config?.scaleType;
    if (env.isFirefox && scaleType === SCALE_TYPES.ZOOM) {
      scaleType = SCALE_TYPES.SCALE as any;
    }
    // WCAG-AA palette is opt-in via `wcag.defaultColorTheme`. We DO NOT
    // pre-merge `WCAG_COLOR_THEME` into the resolved theme here — that would
    // populate every key (including deck-height padding, stroke widths,
    // wing dimensions) and make sub-components treat them as user overrides.
    // Instead the `wcagPalette` flag is plumbed to sub-components and they
    // pick `WCAG_COLOR_THEME` (vs `DEFAULT_COLOR_THEME`/`LEGACY_COLOR_THEME`)
    // as the fallback base for unset colour keys only — leaving structural
    // keys, `customSeatColorRanges`, and API-injected per-seat colours
    // untouched.
    // Cache the merged theme by the raw `config.colorTheme` reference. Without
    // this, `mergeColorThemeWithConstraints` builds a NEW object on every
    // change-detection, so `resolvedConfig.colorTheme` changes identity each
    // CD; every seat then sees a "new" `colorTheme` input, runs ngOnChanges and
    // rebuilds its inner SVG — which replaces the <path> between mousedown and
    // mouseup and swallows the first click. A stable reference fixes that (and
    // avoids rebuilding every seat on every tick).
    const rawTheme = this.config?.colorTheme;
    if (!this._mergedThemeComputed || this._mergedThemeKey !== rawTheme) {
      this._mergedThemeValue = JetsSeatMapPreparerService.mergeColorThemeWithConstraints(rawTheme);
      this._mergedThemeKey = rawTheme;
      this._mergedThemeComputed = true;
    }
    const colorTheme = this._mergedThemeValue;
    return {
      ...this.config,
      width: this.config?.width ?? DEFAULT_SEAT_MAP_WIDTH,
      // Upper-cased like React. A language without built-in texts is kept: the API may know it.
      lang: (this.config?.lang?.toUpperCase() || DEFAULT_LANG) as any,
      units: this.config?.units ?? (DEFAULT_UNITS as any),
      builtInTooltip: this.config?.builtInTooltip ?? true,
      builtInDeckSelector: this.config?.builtInDeckSelector ?? true,
      singleDeckMode: this.config?.singleDeckMode ?? true,
      visibleFuselage: this.config?.visibleFuselage ?? true,
      visibleSeatPriceLabels: this.config?.visibleSeatPriceLabels ?? false,
      flatBulks: this.config?.flatBulks ?? false,
      colorTheme,
      scaleType,
    };
  }

  /**
   * CSS transform for the horizontal rotor: rotate 90deg then lift by its own
   * height so the rotated cabin sits at the container's top-left. Angular bakes
   * the display scale into the deck rendering (not a wrapper zoom), so the
   * offset is a plain `translateY(-100%)` for both scale types — unlike React,
   * whose ZOOM wrapper needs `-100/scale%`.
   */
  get mapTransform(): string {
    if (!this.resolvedConfig.horizontal) return '';
    // The leading translate (applied last, in container space) pulls the
    // rotated content's top-left overflow back inside the reserved box so the
    // nose and side labels are not clipped. Zero until `_updateHorizontalDims`
    // measures the painted footprint.
    const tx = this.horizontalOffsetX || 0;
    const ty = this.horizontalOffsetY || 0;
    const lead = tx || ty ? `translate(${tx}px, ${ty}px) ` : '';
    return `${lead}rotate(90deg) translateY(-100%)`;
  }

  /** CSS transform-origin for horizontal layout */
  get mapTransformOrigin(): string {
    return this.resolvedConfig.horizontal ? 'top left' : '';
  }

  /** Language of the built-in texts. */
  get lang(): string {
    const lang = this.resolvedConfig.lang;
    return LOCALES_MAP[lang] ? lang : DEFAULT_LANG;
  }

  get showDeckNumbers(): boolean {
    return this.content.length > 1;
  }

  /** Like the React lib: only in single-deck mode with 2+ decks, never in the list view. */
  get showDeckSelector(): boolean {
    return this.resolvedConfig.builtInDeckSelector !== false && this._isSingleDeckMode && this.effectiveView !== 'list';
  }

  /** One deck at a time: `singleDeckMode` with 2+ decks (React `shouldShowOnlyOneDeck`). */
  private get _isSingleDeckMode(): boolean {
    return !!this.resolvedConfig.singleDeckMode && this.content.length > 1;
  }

  /**
   * Like the React lib `switchDeck(index)`: applies a deck index only in
   * single-deck mode and only when it is in range; anything else is ignored.
   */
  private _applyDeckIndex(index: number): boolean {
    if (!this._isSingleDeckMode || !Number.isInteger(index) || index < 0 || index >= this.content.length) {
      return false;
    }
    this.activeDeckIndex = index;
    return true;
  }

  /**
   * Like the React lib: horizontal + rightToLeft scrolls the element around
   * the map to its right end (where the nose is). Also tries the host's
   * parent, the box an integrator wraps around the component.
   */
  private _scrollRTL(): void {
    if (!(this.resolvedConfig.horizontal && this.resolvedConfig.rightToLeft)) return;
    const targets = [this.mapContainer?.nativeElement?.parentElement, this.hostEl.nativeElement.parentElement];
    for (const el of targets) {
      if (el) el.scrollLeft = el.scrollWidth;
    }
  }

  get showFuselage(): boolean {
    return this.resolvedConfig.visibleFuselage !== false;
  }

  get currencySign(): string {
    if (this.resolvedConfig.currencySign) return this.resolvedConfig.currencySign;
    for (const deck of this.content) {
      for (const row of deck.rows) {
        for (const seat of row.seats) {
          if (seat.currency) return seat.currency;
        }
      }
    }
    return '';
  }

  get hasAvailability(): boolean {
    return !!this.availability?.length;
  }

  /**
   * React parity (TooltipGlobal.js `shouldHideButtons`): in hover mode on a
   * non-touch device the tooltip shows no Cancel / Select buttons and is not
   * a dialog; a click on the seat selects it instead.
   */
  get hideTooltipButtons(): boolean {
    return !!this.resolvedConfig.tooltipOnHover && !getEnvironmentInfo().isTouchDevice;
  }

  /**
   * Whether there's a passenger queued to receive the next seat selection.
   * Computed (not a stored flag) so it's correct everywhere it's consumed —
   * notably the list view, which never opens a tooltip (where this used to be
   * the only place the flag was refreshed, leaving list Select buttons stuck
   * disabled even for available seats).
   */
  get isSelectAvailable(): boolean {
    return !!this.seatmapService.getNextPassenger(this.passengersList);
  }

  get legendItems(): ILegendItem[] {
    // Hide legend when availability is not provided (turned off)
    if (!this.availability?.length) return [];

    const theme = this.resolvedConfig.colorTheme ?? {};
    const locale = LOCALES_MAP[this.lang] || LOCALES_MAP['EN'];
    const items: ILegendItem[] = [];

    // Collect unique prices from availability
    const seenPrices = new Set<number>();
    for (const deck of this.content) {
      for (const row of deck.rows) {
        for (const seat of row.seats) {
          if (seat.type !== 'seat') continue;
          if (seat.status === 'available' && typeof seat.price === 'number' && !seenPrices.has(seat.price)) {
            seenPrices.add(seat.price);
            if (seat.price === 0) {
              const freeColor = seat.color || theme.seatAvailableColor || DEFAULT_COLOR_THEME.seatAvailableColor;
              items.push({
                label: `${locale['available']} (${locale['free'] || 'free'})`,
                color: freeColor,
                borderColor: freeColor === '#ffffff' || freeColor === '#fff' ? '#cccccc' : undefined,
              });
            } else {
              const currency = seat.currency || '';
              items.push({
                label: `${currency} ${seat.price}`,
                color: seat.color || theme.seatAvailableColor || DEFAULT_COLOR_THEME.seatAvailableColor,
              });
            }
          }
        }
      }
    }

    // If no priced seats found but there are available seats, add a generic available item
    if (items.length === 0) {
      const hasAvailable = this.content.some(d =>
        d.rows.some(r => r.seats.some(s => s.type === 'seat' && s.status === 'available'))
      );
      if (hasAvailable) {
        items.push({
          label: locale['available'],
          color: theme.seatAvailableColor || DEFAULT_COLOR_THEME.seatAvailableColor,
        });
      }
    }

    // Unavailable — notAvailableSeatsColor is the documented alias.
    items.push({
      label: locale['unavailable'],
      color: theme.notAvailableSeatsColor || theme.seatUnavailableColor || DEFAULT_COLOR_THEME.seatUnavailableColor,
      icon: 'cross',
    });

    // Selected
    items.push({
      label: locale['selected'],
      color: theme.seatSelectedColor || DEFAULT_COLOR_THEME.seatSelectedColor,
      icon: 'checkmark',
    });

    return items;
  }

  /** Horizontal left-to-right — the orientation that flips the cabin
   *  (nose/tail/decks). Mirrors React's `isHorizontal && !rightToLeft`. */
  get isHorizontalLtr(): boolean {
    return !!this.resolvedConfig.horizontal && !this.resolvedConfig.rightToLeft;
  }

  get visibleDecks(): IDeckData[] {
    if (this.resolvedConfig.singleDeckMode && this.content.length > 1) {
      // Single-deck mode shows the active deck regardless of orientation; the
      // reversed deckToShow in React resolves to the same deck, so no change.
      return [this.content[this.activeDeckIndex]].filter(Boolean);
    }
    // Stacked multi-deck: reverse the order in horizontal LTR so the decks read
    // correctly after the rotor's 90deg rotation (mirrors React decks.reverse()).
    if (this.isHorizontalLtr && this.content.length > 1) {
      return [...this.content].reverse();
    }
    return this.content;
  }

  get noseType(): string {
    return this.content[0]?.extras?.noseType ?? 'default';
  }

  // ─── A11y landmark / skip-link helpers ──────────────────────────────────
  /**
   * Visually-hidden <h2> text that names the region landmark: the localised
   * 'gridLabel' ("Seat map"), like the React lib.
   */
  get mapHeadingText(): string {
    const locale = LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
    return locale['gridLabel'] || 'Seat map';
  }

  /** Label for the visually-hidden-until-focus skip link: the 'skipSeatMap' locale key, like the React lib. */
  get skipLinkLabel(): string {
    const locale = LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
    return locale['skipSeatMap'] || 'Skip seat map';
  }

  // ─── Component overrides (React-parity API) ──────────────────────────────
  get tooltipOverride(): Type<unknown> | null {
    return this.resolvedConfig.componentOverrides?.JetsTooltip ?? null;
  }

  get tooltipViewOverride(): Type<unknown> | null {
    return this.resolvedConfig.componentOverrides?.JetsTooltipView ?? null;
  }

  get notInitOverride(): Type<unknown> | null {
    return this.resolvedConfig.componentOverrides?.JetsNotInit ?? null;
  }

  get seatOverride(): Type<unknown> | null {
    return this.resolvedConfig.componentOverrides?.JetsSeat ?? null;
  }

  /** Max nativeDeckWidth across all decks */
  get maxNativeDeckWidth(): number {
    return Math.max(...this.content.map(d => d.nativeDeckWidth ?? 0), 1);
  }

  /** Native-coordinate side space for wings/cabin titles (matches React sideSpace) */
  get sideSpaceNative(): number {
    const hasWings = this.content.some(d => d.extras?.wingsInfo?.height != null);
    const wingsW =
      this.resolvedConfig.visibleWings !== false && hasWings ? (this.resolvedConfig.colorTheme?.wingsWidth ?? 30) : 0;
    const cabinTitlesW =
      this.resolvedConfig.visibleCabinTitles !== false ? (this.resolvedConfig.colorTheme?.cabinTitlesWidth ?? 80) : 0;
    return Math.max(wingsW, cabinTitlesW);
  }

  /** Fuselage body width (config.width minus scaled side margins for wings/titles) */
  get fuselageBodyWidth(): number {
    if (!this.content.length) return this.resolvedConfig.width;
    const scale = this.content[0].scale ?? 1;
    return this.resolvedConfig.width - this.sideSpaceNative * 2 * scale;
  }

  /**
   * Display scale matching React's `params.scale` (data-helper.js:21,154-159):
   *   scale = config.width / (max(deck.width) + fuselageStrokeWidth*2)
   *
   * React applies this as a CSS `transform: scale` / `zoom` on the seat-map
   * wrapper (`SeatMap.js:426-439`), so every CSS px inside renders at
   * `value * scale`. We don't restructure the DOM into a scaled wrapper —
   * instead we pre-multiply the body border and the deck-floor lining by
   * this value, which is what the user perceptually compares (border /
   * lining thickness) against the React storybook. Rows are already
   * pre-scaled by the preparer itself.
   *
   * Returns 1 when no decks (matches React `|| 1` fallback) or no stroke.
   */
  get displayScale(): number {
    if (!this.content.length) return 1;
    const stroke = this.resolvedConfig.colorTheme?.fuselageStrokeWidth ?? 0;
    // Match React `data-helper.js:16,21`: scale = config.width / (max(deck.width) + stroke*2).
    // React's `deck.width` is the seats-only row width (aisles are zero when
    // computed with `maxRowWidth=0`), so we use `biggestSeatRowWidth` and NOT
    // `nativeDeckWidth` here — keeping displayScale denominator independent
    // of the aisle-inflated row-layout metric.
    const maxNative = Math.max(...this.content.map(d => d.biggestSeatRowWidth ?? d.nativeDeckWidth ?? 0));
    if (maxNative <= 0) return 1;
    return this.resolvedConfig.width / (maxNative + stroke * 2);
  }

  /**
   * Per-deck floor width as a CSS percentage string. The widest deck fills
   * the fuselage interior edge-to-edge (matches React PlaneBody/index.js,
   * where the deck-floor is 100 % of the body inner). Narrower decks (e.g.
   * A380 upper) shrink proportionally and let the body fill color show on
   * the sides.
   */
  getDeckFloorWidth(deck: IDeckData): string {
    const maxNative = this.maxNativeDeckWidth;
    const deckNative = deck.nativeDeckWidth ?? maxNative;
    if (deckNative >= maxNative) return '100%';
    const pct = Math.round((deckNative / maxNative) * 100);
    return `${pct}%`;
  }

  /**
   * `fuselageFillColor`-painted side lining on `.deck-floor` — mirrors React's
   * `borderWidth = max((innerWidth - deck.width)*0.5 - fuselageStrokeWidth, fuselageStrokeWidth)`
   * in `PlaneBody/index.js:88-92`. With box-sizing: border-box on the floor,
   * the border carves the inside, leaving a thin coloured strip between the
   * green fuselage outline and the dark cabin floor.
   *
   * Mirrors React's NaN-fallthrough: when `fuselageStrokeWidth` is undefined
   * the React formula returns NaN and the CSS border collapses to 0; we do
   * the same explicitly so the floor stays edge-to-edge of the body interior.
   */
  getDeckFloorLiningWidth(deck: IDeckData): number {
    const stroke = this.resolvedConfig.colorTheme?.fuselageStrokeWidth;
    if (typeof stroke !== 'number' || stroke <= 0) return 0;
    // The preparer's _computeDeckScale now reserves 4× the stroke (border +
    // lining) so the rendered deckWidth always fits inside the body interior
    // minus the lining. The React formula
    // `max((innerW - deck.width)*0.5 - fuselageStrokeWidth, fuselageStrokeWidth)`
    // simplifies here to `max(slack, stroke)` because the body border is
    // already carved out by `box-sizing: border-box`.
    //
    // Multiply by displayScale so the visible lining matches React's
    // CSS-zoom-scaled rendering — same as scaledStrokeWidth on the body.
    //
    // `fuselageBodyWidth` is in scaled CSS px, but the body border subtracted
    // here is `fuselageStrokeWidth * displayScale` (see jets-plane-body's
    // `scaledStrokeWidth`), not the raw config value — so scale `stroke` to the
    // same space, otherwise the lining is off by `2*stroke*(displayScale-1)`.
    const innerW = this.fuselageBodyWidth - 2 * stroke * this.displayScale;
    const deckW = deck.deckWidth ?? innerW;
    return Math.max((innerW - deckW) * 0.5, stroke) * this.displayScale;
  }

  getDeckFloorLiningColor(): string {
    return this.resolvedConfig.colorTheme?.fuselageFillColor ?? DEFAULT_COLOR_THEME.fuselageFillColor;
  }

  /**
   * Distance (px) the cabin label is pushed outward from its in-flow
   * anchor (the deck-floor right/left edge).
   *
   * Two independent contributions are summed:
   *
   *  - **Narrow-deck adjustment** — when the deck-floor is narrower than the
   *    widest deck (e.g. A380 upper) we push the label outward by the gap
   *    between deck-floor edge and fuselage edge so the label still appears
   *    at the fuselage, not at the deck floor.
   *
   *  - **`cabinTitlesWidth` push** — the consumer-controlled `cabinTitlesWidth`
   *    sets aside `cabinTitlesWidth*scale` px of side space outside the
   *    fuselage. Without this push the label would hug the fuselage edge and
   *    the consumer would see no visual effect from increasing
   *    `cabinTitlesWidth` (a React-parity regression: in the React lib a
   *    bigger `cabinTitlesWidth` clearly increases the gap between the label
   *    and the body). The push moves the label so its outer edge lands near
   *    the seatmap wrapper edge, leaving the cabin-title gutter visibly empty
   *    between the body and the label.
   */
  getDeckCabinLabelGap(deck: IDeckData): number {
    const maxNative = this.maxNativeDeckWidth;
    const deckNative = deck.nativeDeckWidth ?? maxNative;
    const floorRatio = deckNative >= maxNative ? 1 : deckNative / maxNative;
    const narrowDeckGap = (this.fuselageBodyWidth * (1 - floorRatio)) / 2;

    // `cabinTitlesWidth*scale` is the rendered cabin-title gutter width on
    // each side. The label is `LABEL_WIDTH` px wide and we want it to sit
    // `OUTER_INSET` px inside the wrapper edge, so the gap between the body
    // and the label is whatever is left over — directly proportional to the
    // consumer-set `cabinTitlesWidth`. Clamped to 0 so a small
    // cabinTitlesWidth (or one dominated by a larger wingsWidth) doesn't
    // pull the label INSIDE the body. The existing 8 px constant in the
    // label's CSS `right: calc(100% + 8px + …)` cancels out the deck-floor
    // border offset; it does NOT contribute to the outward push, so we do
    // not subtract it here.
    const scale = this.content.length ? (this.content[0].scale ?? 1) : 1;
    const cabinTitlesPx = (this.resolvedConfig.colorTheme?.cabinTitlesWidth ?? 0) * scale;
    const LABEL_WIDTH = 20;
    const OUTER_INSET = 4;
    const cabinTitlesPush = Math.max(0, cabinTitlesPx - LABEL_WIDTH - OUTER_INSET);

    return narrowDeckGap + cabinTitlesPush;
  }

  /**
   * Compute visible wing info for a deck (clip to deck bounds).
   * Moved from JetsDeckComponent to render wing as sibling of deck-floor
   * matching React's jets-deck-wrapper → deck-floor + JetsWing structure.
   */
  getDeckWingsInfo(deck: IDeckData): IWingsInfo | null {
    const wi = deck.extras?.wingsInfo;
    if (!wi || wi.topOffset == null || wi.height == null) return null;

    const rows = deck.rows;
    if (!rows.length) return null;

    // wi.topOffset is in React's adjusted coordinate space which includes
    // DEFAULT_DECK_TITLE_HEIGHT(80) + DEFAULT_INDEX_ROW_HEIGHT(120) = 200
    // native units. Angular handles these offsets separately, so subtract
    // React's offset to avoid double-counting.
    const REACT_FIRST_ELEMENT_OFFSET = 80 + 120;
    const adjustedTopOffset = wi.topOffset - REACT_FIRST_ELEMENT_OFFSET;

    const firstRowOffset = rows[0].topOffset ?? 0;
    const wingStart = firstRowOffset + adjustedTopOffset;
    const clippedStart = Math.max(0, wingStart);

    if (wi.height <= 0) return null;

    // Clip wing to deck bounds: don't let wings extend past the last row's bottom.
    // This prevents misplaced wings when the API returns wing coordinates for the
    // full aircraft but the deck only contains a subset of cabins (e.g. business only).
    const lastRow = rows[rows.length - 1];
    const lastRowOffset = lastRow.topOffset ?? 0;
    const lastRowNativeH = getNativeRowHeight(lastRow);
    const lastRowBottom = lastRowOffset + lastRowNativeH;

    // Wing doesn't overlap with visible rows at all — hide it
    if (clippedStart >= lastRowBottom) return null;

    // Clip wing height so it doesn't extend beyond the last row
    const clippedHeight = Math.min(wi.height, lastRowBottom - clippedStart);

    return {
      topOffset: clippedStart,
      height: clippedHeight,
      level: wi.level,
      visibleWingsLeadings: true,
    };
  }

  /**
   * Wing topAdjust from the deck-wrapper top.
   * Computes wing pixel position by walking rows and accumulating flow positions
   * (same Math.round rounding as jets-row margin-top), then interpolating the
   * wing's native start offset within the row flow grid. This avoids drift
   * between the flow-layout rows and the absolutely-positioned wing.
   */
  getDeckWingTopAdjust(deck: IDeckData): number {
    const scale = deck.scale ?? 1;
    const rows = deck.rows;
    if (!rows.length) return 0;

    // Title height (matches .jets-deck__title min-height)
    const titleHeight = this.showDeckNumbers ? 60 : 0;

    // Deck top padding (same as JetsDeckComponent.deckTopPadding)
    let minOffset = 0;
    const extras = deck.extras;
    if (extras?.bulks) {
      for (const b of extras.bulks) {
        if (b.topOffset != null && b.topOffset < minOffset) minOffset = b.topOffset;
      }
    }
    if (extras?.exits) {
      for (const e of extras.exits) {
        if (e.topOffset != null && e.topOffset < minOffset) minOffset = e.topOffset;
      }
    }
    const absMin = minOffset < 0 ? -minOffset : 0;
    const deckTopPadding = (absMin + 120) * scale;

    // Wing component computes: scaledTop = Math.round(topOffset * scale) + topAdjust
    // topOffset is already adjusted (200-unit correction) by getDeckWingsInfo().
    // topAdjust accounts for structural offsets: title + deck CSS padding + deckTopPadding.
    return titleHeight + 4 + deckTopPadding;
  }

  ngOnInit(): void {
    this._initViewportWatcher();
    this._loadSeatMap();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['currentDeckIndex'] && !changes['currentDeckIndex'].firstChange) {
      // Ignore out-of-range deck indices so an invalid integrator value doesn't
      // collapse `visibleDecks` to an empty list and render an empty fuselage.
      if (this._applyDeckIndex(this.currentDeckIndex)) {
        this.cdr.markForCheck();
        this._emitLayoutUpdated();
      }
    }

    if (changes['flight'] && !changes['flight'].firstChange) {
      this._loadSeatMap();
      return;
    }

    // React parity (SeatMap.js:382-394): `null` / `undefined` leaves the map
    // as it is; `[]` is applied and makes every seat unavailable.
    if (changes['availability'] && !changes['availability'].firstChange && this.isSeatMapInited && this.availability) {
      this.content = this.seatmapService.setAvailabilityHandler(this.content, this.availability, this.resolvedConfig);
      // React parity (SeatMap.js:390): passengers are applied again. The
      // current list is used, so hosts that do not pass `passengers` back
      // after a select keep their seats.
      this._setPassengers(this.passengersList);
      this.activeTooltip = null;
      this.activeTooltipChanged.emit(null);
      this.legendReady.emit(this.legendItems);
      this.hasAvailabilityChanged.emit(this.hasAvailability);
      this._emitAvailabilityApplied(this.availability);
      this.cdr.markForCheck();
    }

    if (changes['passengers'] && !changes['passengers'].firstChange && this.isSeatMapInited) {
      this._applyPassengers();
    }

    // Detect config changes that require a full re-prep.
    //   - lang / units: API returns different text/units, must refetch.
    //   - customCabinTitles: cabin labels are baked into row.cabinTitle by the
    //     preparer, so a stale prep keeps the previous titles in the DOM even
    //     though the new config object is in place.
    // Important: we *don't* gate this on `isSeatMapInited` — an integrator may
    // swap config while the initial load is still in-flight (e.g. e2e test
    // setup), and the stale in-flight prep would otherwise win on completion.
    // `_loadSeatMap` itself is guarded by a load-id so the second call cleanly
    // supersedes the first.
    if (changes['config'] && !changes['config'].firstChange) {
      const newLang = this.config?.lang?.toUpperCase();
      const newUnits = this.config?.units;
      const prevConfig = changes['config'].previousValue as IConfig | undefined;
      const customCabinTitlesChanged =
        JSON.stringify(prevConfig?.customCabinTitles) !== JSON.stringify(this.config?.customCabinTitles);
      if (
        (newLang && newLang !== this._prevLang) ||
        (newUnits && newUnits !== this._prevUnits) ||
        customCabinTitlesChanged
      ) {
        this._isSettingsReload = true;
        this._loadSeatMap();
        return;
      }
      this._redrawOnWidthChange();

      // Re-emit legend when colorTheme changes (colors affect legend swatches)
      if (this.isSeatMapInited) this.legendReady.emit(this.legendItems);

      // A settings-only config change (no reload) can flip the horizontal
      // layout — e.g. toggling `horizontal`/`rightToLeft`, or fuselage/nose/
      // tail visibility — which changes the rotated footprint. Re-measure the
      // swapped container dimensions after the view re-renders; otherwise the
      // container keeps its previous (often tall vertical) reservation and the
      // rotated strip leaves a large empty gap below it.
      if (this.isSeatMapInited) {
        setTimeout(() => this._updateHorizontalDims(), 0);
      }
    }

    // seatJumpTo: scroll to and open tooltip for a specific seat. Like React
    // (SeatMap.js:419-436), every new object jumps, also to the same seat again.
    if (changes['seatJumpTo'] && this.isSeatMapInited && this.seatJumpTo) {
      this._jumpToSeat(this.seatJumpTo.seatLabel);
    }
  }

  /**
   * React parity (SeatMap.js, effect on `configuration.width`): a new width
   * prepares the map again from the saved API answer, without a request, and
   * sends `seatMapInited` + `layoutUpdated` again. During a load nothing is
   * done here: `_loadSeatMap` uses the latest width.
   */
  private _redrawOnWidthChange(): void {
    if (!this.isSeatMapInited || this.isLoading || this.error || !this._apiResponse) return;
    if (this.resolvedConfig.width === this._preparedWidth) return;

    this.content = this._prepareContent(this._apiResponse);
    this._setPassengers(this.passengersList);
    if (this.activeTooltip) {
      this.activeTooltip = null;
      this.activeTooltipChanged.emit(null);
    }
    if (this.wcagFlags.keyboardNavigation) setTimeout(() => this._applyRovingTabindex(), 0);
    this.cdr.markForCheck();
    this._emitSeatMapInited();
  }

  private _prepareContent(apiResponse: IApiSeatmapResponse): IDeckData[] {
    const config = this.resolvedConfig;
    this._preparedWidth = config.width;
    return this.seatmapService.prepareSeatMapData(apiResponse, this.flight, this.availability, undefined, config)
      .content;
  }

  private _jumpToSeat(seatLabel: string): void {
    const label = String(seatLabel ?? '')
      .trim()
      .toUpperCase();
    // Find seat across all decks
    for (let di = 0; di < this.content.length; di++) {
      for (const row of this.content[di].rows) {
        for (const seat of row.seats) {
          if (label && seat.number?.toUpperCase() === label) {
            // Switch deck if needed
            if (di !== this.activeDeckIndex) {
              this.activeDeckIndex = di;
              this.deckChanged.emit(di);
              this._emitLayoutUpdated();
            }
            this.cdr.markForCheck();
            // Scroll into view after rendering
            setTimeout(() => {
              const el = this.mapContainer?.nativeElement?.querySelector(
                `[data-seat-number="${seat.number}"]`
              ) as HTMLElement;
              if (el) {
                const prefersReducedMotion =
                  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                el.scrollIntoView({
                  behavior: prefersReducedMotion ? 'auto' : 'smooth',
                  block: 'center',
                });
                // Like React (JetsSeat.js:198-206): open the tooltip in every
                // mode; a jump never selects a seat.
                this._showTooltip({ seat, element: el });
                this._announceMovedToSeat(seat);
              } else {
                this._announceSeatNotFound(seatLabel);
              }
            }, 150);
            return;
          }
        }
      }
    }
    // No seat matched the label in any deck. Like React (SeatMap.js:425-429),
    // close the open tooltip.
    if (this.activeTooltip) {
      this.activeTooltip = null;
      this.activeTooltipChanged.emit(null);
      this.cdr.markForCheck();
    }
    this._announceSeatNotFound(seatLabel);
  }

  ngOnDestroy(): void {
    this._flightId = null;
    this._teardownViewportWatcher();
  }

  // ─── Alternative-view (list vs grid) — commit 13 ────────────────────────

  /**
   * Resolved render mode. Reads `wcag.alternativeView` (with the deprecated
   * top-level `config.alternativeView` fallback handled inside `getWcagFlags`).
   * `viewOverride` (set by the toggle button) wins. `'auto'` follows the
   * live `_viewportNarrow` flag (`matchMedia('(max-width: 480px)')`).
   */
  get effectiveView(): 'grid' | 'list' {
    if (this.viewOverride) return this.viewOverride;
    const cfg = this.wcagFlags.alternativeView;
    if (cfg === 'list') return 'list';
    if (cfg === 'auto') return this._viewportNarrow ? 'list' : 'grid';
    return 'grid';
  }

  /**
   * Whether the user-facing toggle button should render. Only shown when the
   * host explicitly opted into `'auto'` — pinning `'grid'` / `'list'` (or
   * leaving the config alone, in which case `getWcagFlags` returns the
   * `'grid'` default) means the host picked a mode and the toggle stays
   * hidden. Pre-WCAG hosts never see the button.
   */
  get showViewToggle(): boolean {
    return this.wcagFlags.alternativeView === 'auto';
  }

  /** Localised label for the toggle button (English fallback), like the React lib. */
  get viewToggleLabel(): string {
    const locale = LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
    return this.effectiveView === 'list'
      ? locale['viewAsMap'] || 'View as map'
      : locale['viewAsList'] || 'View as list';
  }

  /** Flip user override; viewport changes will no longer override. */
  toggleView(): void {
    this.viewOverride = this.effectiveView === 'list' ? 'grid' : 'list';
    this.cdr.markForCheck();
  }

  private _initViewportWatcher(): void {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    this._viewportMql = window.matchMedia('(max-width: 480px)');
    this._viewportNarrow = this._viewportMql.matches;
    this._viewportMqlListener = (e: MediaQueryListEvent) => {
      this._viewportNarrow = e.matches;
      this.cdr.markForCheck();
    };
    this._viewportMql.addEventListener('change', this._viewportMqlListener);
  }

  private _teardownViewportWatcher(): void {
    if (this._viewportMql && this._viewportMqlListener) {
      this._viewportMql.removeEventListener('change', this._viewportMqlListener);
    }
    this._viewportMql = null;
    this._viewportMqlListener = null;
  }

  // ─── Grid keyboard navigation handlers (commit 7) ──────────────────────

  /**
   * Handle keydown bubbling up from any cell in the active grid. Delegates
   * the key → next-cell decision to `SeatGridNavigationService`, then
   * imperatively focuses the next cell + flips the roving tabindex. Escape
   * closes the tooltip; focus returns to the grid cell.
   */
  onGridKeydown(event: KeyboardEvent): void {
    const flags = this.wcagFlags;
    // Escape closes the tooltip under `keyboardNavigation` (React parity,
    // SeatMap.js `onGridKeydown`); focus then returns to the grid cell.
    if (flags.keyboardNavigation && event.key === 'Escape' && this.activeTooltip) {
      this.onTooltipClose();
      event.preventDefault();
      return;
    }

    // While the built-in tooltip is open as an interactive (click / Enter-
    // activated, non-hover) dialog, it owns the keyboard. Its action buttons
    // live inside this same container, so their Arrow / Home / End / Page keys
    // bubble up here — without this guard `gridNav.move` + `_focusCell` would
    // yank focus back onto a seat the moment the user tries to move between
    // the dialog buttons. Hover-follow tooltips (`tooltipOnHover`) keep focus
    // on the seat and must NOT suspend grid navigation, so they're excluded.
    if (flags.tooltipDialog && this.activeTooltip && !this.resolvedConfig.tooltipOnHover) {
      return;
    }

    // Arrow / Home / End / PageUp / PageDown nav lives under
    // `keyboardNavigation`. Without the flag the handler returns and the
    // browser sees the native key (default tab order) — pre-WCAG parity.
    if (!flags.keyboardNavigation) return;

    const rawKey = this.gridNav.classifyKey(event);
    if (!rawKey) return;

    // Remap arrows to the on-screen direction when the cabin is rotated
    // (horizontal). Vertical mode and non-arrow keys are unchanged.
    const key = this.gridNav.remapForOrientation(
      rawKey,
      this.resolvedConfig.horizontal ?? false,
      this.resolvedConfig.rightToLeft ?? false
    );

    const next = this.gridNav.move(this.focusedCell, key, this.content);
    if (next === this.focusedCell) return;

    event.preventDefault();
    event.stopPropagation();
    this.focusedCell = next;
    this._applyRovingTabindex();
    this._focusCell(next);
  }

  /**
   * Sync `focusedCell` to wherever the user actually clicked / Tab-landed.
   * Listens to bubbling `focusin` so a pointer-only user moves the roving
   * anchor too, keeping subsequent arrow nav consistent with their last
   * click.
   */
  onGridFocusin(event: FocusEvent): void {
    // Roving-tabindex focus tracking is keyboard-navigation behaviour. Like
    // the React lib it only tracks the cell: focus never opens a tooltip.
    if (!this.wcagFlags.keyboardNavigation) return;
    const el = event.target as HTMLElement | null;
    if (!el) return;
    const rowAttr = el.getAttribute?.('aria-rowindex');
    const colAttr = el.getAttribute?.('aria-colindex');
    if (rowAttr == null || colAttr == null) return;
    const rowIdx = parseInt(rowAttr, 10) - 1;
    const colIdx = parseInt(colAttr, 10) - 1;
    if (isNaN(rowIdx) || isNaN(colIdx)) return;
    // With `singleDeckMode: false` every deck renders at once, so the focused
    // seat may belong to a deck other than `activeDeckIndex`. Read the real
    // deck off the ancestor `.deck-wrapper[data-deck-index]` (single-deck mode
    // renders only the active deck, so the attribute resolves to it anyway).
    // Without this, arrow nav would index `decks[activeDeckIndex].rows` and
    // jump into the wrong deck.
    const deckAttr = el.closest?.('.deck-wrapper')?.getAttribute('data-deck-index');
    const parsedDeck = deckAttr != null ? parseInt(deckAttr, 10) : NaN;
    const deckIdx = !isNaN(parsedDeck) ? parsedDeck : this.activeDeckIndex;
    this.focusedCell = { deckIdx, rowIdx, colIdx };
    this._applyRovingTabindex();
  }

  /**
   * Walk every gridcell in the active map container and set `tabindex` so
   * exactly the focused cell carries `0` and every other carries `-1`.
   * Cheap DOM walk — at most a few hundred elements per deck.
   */
  private _applyRovingTabindex(): void {
    const container = this.mapContainer?.nativeElement;
    if (!container) return;
    const focusedRow = String(this.focusedCell.rowIdx + 1);
    const focusedCol = String(this.focusedCell.colIdx + 1);
    const cells = container.querySelectorAll<HTMLElement>('[role="gridcell"]');
    cells.forEach(cell => {
      const isFocused =
        cell.getAttribute('aria-rowindex') === focusedRow && cell.getAttribute('aria-colindex') === focusedCol;
      cell.setAttribute('tabindex', isFocused ? '0' : '-1');
    });
  }

  /**
   * Imperatively focus the cell at `pos`. Uses `aria-rowindex`/`-colindex`
   * (set by commit 6) so we don't depend on having a `data-seat-number`
   * (aisle / empty cells have no seat number).
   */
  private _focusCell(pos: ICellPos): void {
    const container = this.mapContainer?.nativeElement;
    if (!container) return;
    const row = String(pos.rowIdx + 1);
    const col = String(pos.colIdx + 1);
    const el = container.querySelector<HTMLElement>(
      `[role="gridcell"][aria-rowindex="${row}"][aria-colindex="${col}"]`
    );
    // Focus without the browser's scroll jump, then scroll only as much as
    // needed to show the cell (React parity, SeatMap.js `focusCell`).
    el?.focus?.({ preventScroll: true });
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  /**
   * Initialise / reset the roving anchor after a new map renders or the
   * active deck changes. Picks the first interactive seat in the active
   * deck (via `initialCell`), then applies the tabindex so Tab into the
   * grid lands on the right cell.
   */
  private _resetGridFocus(): void {
    if (!this.wcagFlags.keyboardNavigation) return;
    if (!this.content?.length) return;
    this.focusedCell = this.gridNav.initialCell(this.activeDeckIndex, this.content);
    // Defer to next tick so the rendered DOM matches the new `content`.
    setTimeout(() => this._applyRovingTabindex(), 0);
  }

  private _isSettingsReload = false;
  // Monotonic load counter. Each `_loadSeatMap` call captures the current
  // value at start and re-checks it after the async fetch. If a newer load
  // has been kicked off in the meantime, the older result is discarded.
  private _loadId = 0;
  /** API answer of the map on screen: source for the sizes in events and for a redraw. */
  private _apiResponse: IApiSeatmapResponse | null = null;
  /** `config.width` the current `content` was prepared for. */
  private _preparedWidth: number | null = null;
  /** The part of the `seatMapInited` payload that stays the same until the next load. */
  private _initedData: Pick<IInitialLayoutData, 'availabilityData' | 'allCabins' | 'plane'> = {};
  private _initedTimer: ReturnType<typeof setTimeout> | undefined;

  private async _loadSeatMap(): Promise<void> {
    if (!this.flight?.id) return;

    const loadId = ++this._loadId;
    const flightId = this.flight.id;
    this._flightId = flightId;
    this.isLoading = true;
    this.activeTooltip = null;
    this.error = null;
    const isSettingsReload = this._isSettingsReload;
    // Keep old content visible during settings-only reload to avoid flickering
    if (!this._isSettingsReload) {
      this.isSeatMapInited = false;
      this.content = [];
    }
    this._isSettingsReload = false;
    this.cdr.markForCheck();

    try {
      const passengersList = this.seatmapService.addAbbrToPassengers(this.passengers);
      this.passengersList = passengersList;

      this._preparedWidth = this.resolvedConfig.width;
      const result = await this.seatmapService.getSeatMapData(
        this.flight,
        this.availability,
        passengersList,
        this.resolvedConfig
      );

      if (this._flightId !== flightId) return;
      // If another _loadSeatMap kicked off while this one was awaiting (e.g.
      // a config change landed during the initial in-flight load), the newer
      // call owns the final state. Drop the stale result.
      if (this._loadId !== loadId) return;

      // If availability / passengers landed via @Input() while the
      // `getSeatMapData` fetch was awaiting, the result.content was prepared
      // with the *captured* values (likely the initial empty/undefined ones).
      // Re-apply the current inputs so the post-load DOM reflects them —
      // ngOnChanges' setAvailabilityHandler/applyPassengers branches were
      // gated on `isSeatMapInited` and got skipped during the in-flight
      // window. Both handlers are idempotent.
      let content = result.content;
      this._apiResponse = result.apiResponse ?? null;
      // The width changed during the load.
      if (this._apiResponse && this.resolvedConfig.width !== this._preparedWidth) {
        content = this._prepareContent(this._apiResponse);
      }
      if (this.availability) {
        content = this.seatmapService.setAvailabilityHandler(content, this.availability, this.resolvedConfig);
      }
      const lateList = this.seatmapService.addAbbrToPassengers(this.passengers);
      if (lateList?.length) {
        content = this.seatmapService.setPassengersHandler(content, lateList);
        this.passengersList = clearPassengerSeatsOnUnavailable(content, lateList);
      }
      this.content = content;
      // Like the React lib: a new plane applies `currentDeckIndex` (if valid).
      // A deck index that does not exist on this plane falls back to deck 1.
      if (!isSettingsReload) this._applyDeckIndex(this.currentDeckIndex);
      if (this.activeDeckIndex >= content.length) this.activeDeckIndex = 0;
      this.media = result.media || null;
      this.isSeatMapInited = true;
      this.isLoading = false;
      this._prevLang = this.resolvedConfig.lang;
      this._prevUnits = this.resolvedConfig.units ?? null;

      this._initedData = {
        // `availabilityData` is the read-only `{availableSeats: […]}` block
        // surfaced by the Quicket API itself (see
        // `JetsSeatMapApiService._postSeatmap`). Do not confuse with the
        // integrator-supplied `availability` Input — that one drives per-
        // seat status/colour overrides and lives in a different shape.
        availabilityData: result.availabilityData,
        allCabins: result.availableCabins,
        plane: result.plane,
      };
      this._emitSeatMapInited();

      // Seed the roving-tabindex anchor on the first interactive seat of the
      // active deck (commit 7). The applier defers a tick so it runs after
      // the grid DOM has materialised.
      this._resetGridFocus();

      this.mediaReady.emit(this.media);
      this.legendReady.emit(this.legendItems);
      this.passengersChanged.emit(this.passengersList);
      this.currencyDetected.emit(this.currencySign);
      this.hasAvailabilityChanged.emit(this.hasAvailability);
      if (this.availability?.length) {
        this._emitAvailabilityApplied(this.availability);
      }
    } catch (err: any) {
      if (this._flightId !== flightId) return;
      // React parity: the error text is the error message, like React `err.message`.
      // The API service builds `postData: <status> - <message>` / `getData: ...` for HTTP errors.
      const msg = err?.message ?? String(err);
      this.error = msg;
      this._apiResponse = null;
      this.isLoading = false;
      this.isSeatMapInited = true;
      this.loadError.emit(msg);
      // React parity: emit `seatMapInited` with `error` and undefined layout
      // fields, so consumers wiring only onSeatMapInited still receive errors.
      // Keys are present with `undefined` values to mirror React's payload
      // shape (visible in the React lib's console.log output).
      this.seatMapInited.emit({
        heightInPx: undefined,
        widthInPx: undefined,
        scaleFactor: undefined,
        decksCount: undefined,
        currentDeckIndex: undefined,
        error: msg,
      });
    } finally {
      this.cdr.markForCheck();
    }
  }

  /**
   * Emits `seatMapInited` + `layoutUpdated` after the next tick, so the DOM
   * shows the new content. Several changes in one tick give one pair.
   */
  private _emitSeatMapInited(): void {
    const flightId = this._flightId;
    clearTimeout(this._initedTimer);
    this._initedTimer = setTimeout(() => {
      if (this._flightId !== flightId || !this.isSeatMapInited) return;
      this._updateHorizontalDims();
      const payload: IInitialLayoutData = {
        ...this._buildLayoutData(true),
        media: this.media,
        ...this._initedData,
      };
      // React parity: omit the `error` key entirely when there is no error.
      if (this.error) payload.error = this.error;
      this.seatMapInited.emit(payload);
      this.layoutUpdated.emit(this._buildLayoutData());
      setTimeout(() => this._scrollRTL(), 0);
    }, 0);
  }

  /**
   * React parity (SeatMap.js): the size of the plane in native (unscaled)
   * units, swapped in the horizontal layout. `wholePlane` counts all decks
   * (`seatMapInited`); otherwise only the decks on screen (`layoutUpdated`).
   */
  private _buildLayoutData(wholePlane = false): ILayoutData {
    const scaleFactor = this.content[this.activeDeckIndex]?.scale ?? 1;
    const data = { scaleFactor, decksCount: this.content.length, currentDeckIndex: this.activeDeckIndex };

    const size = calculateMapSize(
      this._apiResponse?.decks ?? this._apiResponse?.seatDetails?.decks ?? [],
      this.content.map(deck => deck.nativeDeckWidth ?? 0),
      this.resolvedConfig
    );
    if (!size) return { ...this._measureLayout(scaleFactor), ...data };

    const height = this._isSingleDeckMode && !wholePlane ? size.deckHeights[this.activeDeckIndex] : size.totalHeight;
    return this.resolvedConfig.horizontal
      ? { heightInPx: size.innerWidth, widthInPx: height, ...data }
      : { heightInPx: height, widthInPx: size.innerWidth, ...data };
  }

  /** Fallback for API data without offsets: the active deck measured on screen. */
  private _measureLayout(scaleFactor: number): Pick<ILayoutData, 'heightInPx' | 'widthInPx'> {
    const container = this.mapContainer?.nativeElement;
    const activeDeckEl = container?.querySelector(
      `.deck-wrapper[data-deck-index="${this.activeDeckIndex}"]`
    ) as HTMLElement | null;
    const deckRect = activeDeckEl?.getBoundingClientRect();
    const containerRect = container?.getBoundingClientRect();
    const renderedHeight = deckRect?.height ?? containerRect?.height ?? 0;
    const renderedWidth = containerRect?.width ?? this.resolvedConfig.width;
    return {
      heightInPx: scaleFactor > 0 ? renderedHeight / scaleFactor : renderedHeight,
      widthInPx: scaleFactor > 0 ? renderedWidth / scaleFactor : renderedWidth,
    };
  }

  // setTimeout defers to next CD pass so DOM reflects new activeDeckIndex; flightId guards races with flight swap.
  private _emitLayoutUpdated(): void {
    const flightId = this._flightId;
    setTimeout(() => {
      if (this._flightId !== flightId || !this.isSeatMapInited) return;
      this._updateHorizontalDims();
      this.layoutUpdated.emit(this._buildLayoutData());
      setTimeout(() => this._scrollRTL(), 0);
    }, 0);
  }

  /**
   * In horizontal mode the rotor is rotated 90deg, so its rendered footprint is
   * its pre-rotation size swapped. Reserve that footprint on the un-rotated
   * container (otherwise it keeps the tall vertical height and leaves a huge
   * gap below). `offsetWidth/offsetHeight` are immune to the CSS transform.
   * Mirrors React's outer `width: scaledTotalDecksHeight, height: config.width`.
   */
  private _updateHorizontalDims(): void {
    const rotorEl = this.rotor?.nativeElement;
    const containerEl = this.mapContainer?.nativeElement;
    if (!(this.resolvedConfig.horizontal && rotorEl && containerEl)) {
      this.horizontalContainerWidth = null;
      this.horizontalContainerHeight = null;
      this.horizontalOffsetX = 0;
      this.horizontalOffsetY = 0;
      this.cdr.markForCheck();
      return;
    }

    // `offsetWidth/offsetHeight` only cover the fuselage box; the side cabin
    // labels and wings are absolutely positioned outside it and the nose/tail
    // caps bleed past it, so they are excluded. Measure the union of every
    // descendant's painted rect (screen coords, post-rotation) to reserve the
    // true footprint.
    const rotorRect = rotorEl.getBoundingClientRect();
    let minL = rotorRect.left;
    let minT = rotorRect.top;
    let maxR = rotorRect.right;
    let maxB = rotorRect.bottom;
    rotorEl.querySelectorAll('*').forEach(node => {
      const r = (node as HTMLElement).getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.right > maxR) maxR = r.right;
      if (r.bottom > maxB) maxB = r.bottom;
    });

    this.horizontalContainerWidth = Math.ceil(maxR - minL) || null;
    this.horizontalContainerHeight = Math.ceil(maxB - minT) || null;

    // Pull any content overflowing past the container's top-left back inside.
    // Compensate for the offset already applied so repeated measurements
    // converge instead of oscillating (content rects include the live offset).
    const containerRect = containerEl.getBoundingClientRect();
    this.horizontalOffsetX = Math.max(0, Math.ceil(containerRect.left - minL + this.horizontalOffsetX));
    this.horizontalOffsetY = Math.max(0, Math.ceil(containerRect.top - minT + this.horizontalOffsetY));
    this.cdr.markForCheck();
  }

  getDeckIndex(deck: IDeckData): number {
    return this.content.indexOf(deck);
  }

  private _emitAvailabilityApplied(availability: TSeatAvailability): void {
    const labels = availability.map(item => item.label).filter(label => label !== '*');
    const info = this.seatmapService.compareWithDecksSeatsInfo(labels, this.content);
    this.availabilityApplied.emit(info);
  }

  private _applyPassengers(): void {
    this._setPassengers(this.seatmapService.addAbbrToPassengers(this.passengers));
    this.activeTooltip = null;
    this.cdr.markForCheck();
  }

  private _setPassengers(list: IPassenger[]): void {
    this.content = this.seatmapService.setPassengersHandler(this.content, list);
    this.passengersList = clearPassengerSeatsOnUnavailable(this.content, list);
  }

  onSeatMouseEnter(payload: { seat: ISeatData; element: HTMLElement; event?: Event }): void {
    if (this._isInteractiveSeat(payload.seat)) this.seatMouseEnter.emit(payload);

    // tooltipOnHover: show tooltip on hover (non-touch devices only).
    // Mirrors React's JetsSeat.js, where mouseEnter goes straight through
    // `showTooltip` and never through the click-handler — so hover does NOT
    // emit `seatMouseClick` even in external+hover mode.
    if (this.resolvedConfig.tooltipOnHover && !getEnvironmentInfo().isTouchDevice) {
      this._showTooltip(payload);
    }
  }

  onSeatMouseLeave(payload: { seat: ISeatData; element: HTMLElement; event?: Event }): void {
    // React parity (JetsSeat.js:128-129, SeatMap.js:408-414): the outward
    // `onSeatMouseLeave` only fires in hover-tooltip mode. In React the DOM
    // mouseleave listener itself is attached only when `tooltipOnHover === true`;
    // here the listener is always wired, so we gate the emit at this layer.
    if (!this.resolvedConfig.tooltipOnHover) return;

    // React parity (JetsSeat.js `onMouseLeave`, SeatMap.js `onTooltipClose`):
    // moving from the seat into the tooltip keeps it open and emits nothing;
    // any other leave emits `seatMouseLeave` and, on non-touch devices,
    // closes the tooltip at once.
    const { seat, element, event } = payload;
    if (this._isInsideTooltip((event as MouseEvent | undefined)?.relatedTarget)) return;

    // Emit the same enriched shape integrators see in tooltipRequested /
    // seatMouseClick — React-parity (JetsSeat.js routes both hover & click
    // through prepareSeatDataForEmit). Without this pass, mouseLeave would
    // hand back the raw internal seat (single-letter classType, numeric
    // price, missing passengerTypes/additionalProps).
    this.seatMouseLeave.emit({ seat: this._prepareSeatForEmit(seat), element, event });

    if (getEnvironmentInfo().isTouchDevice) return;
    // An unavailable seat opened no tooltip: nothing to close.
    if (!this.activeTooltip && !this._isInteractiveSeat(seat)) return;
    this.onTooltipClose();
  }

  /**
   * Cursor left the tooltip body in hover mode: close at once, no event
   * (React parity, TooltipGlobal.view.js `onMouseLeave`).
   */
  onTooltipMouseLeave(): void {
    if (!this.resolvedConfig.tooltipOnHover) return;
    if (getEnvironmentInfo().isTouchDevice) return;
    this.onTooltipClose();
  }

  private _isInsideTooltip(target: EventTarget | null | undefined): boolean {
    return !!(target as Element | null)?.closest?.('sm-jets-tooltip, .jets-seat-map__tooltip-host');
  }

  onSeatClick(payload: { seat: ISeatData; element: HTMLElement; event?: Event }): void {
    const { seat, element, event } = payload;

    // React parity (SeatMap.js:299-325): in hover-tooltip mode on a non-touch
    // device, an actual click bypasses the tooltip and either delegates to the
    // integrator (`externalPassengerManagement: true` → emit `seatMouseClick`)
    // or directly (un)selects the seat internally — regardless of
    // `builtInTooltip`. The non-hover path keeps opening the tooltip as before.
    const cfg = this.resolvedConfig;
    const shouldSelectOnClick = !!cfg.tooltipOnHover && !getEnvironmentInfo().isTouchDevice;

    if (shouldSelectOnClick) {
      if (cfg.externalPassengerManagement) {
        // React-parity payload contract: route through _prepareSeatForEmit so
        // integrators receive the same enriched shape that tooltipRequested
        // and seatMouseLeave do.
        this.seatMouseClick.emit({ seat: this._prepareSeatForEmit(seat), element, event });
        return;
      }
      // A seat that is not interactive only reaches here with grid semantics
      // off (see JetsSeatComponent.onClick). It can not be selected: React sends
      // `seatSelected` here although nobody gets the seat, we send nothing.
      if (!this._isInteractiveSeat(seat)) return;
      // Built-in passenger management. Mirrors React's SeatMap.js:311-321:
      // an occupied seat unselects (unless the occupant is readOnly), an empty
      // seat selects if there's a compatible next passenger waiting. No
      // tooltip is opened and no `tooltipRequested` is emitted — that branch
      // belongs to the non-hover click path only.
      if (seat.passenger) {
        if (seat.passenger.readOnly) return;
        this.onTooltipUnselect(seat);
        return;
      }
      if (this._isSeatSelectDisabled(seat)) return;
      this.onTooltipSelect(seat);
      return;
    }

    this._showTooltip(payload);
  }

  private _isInteractiveSeat(seat: ISeatData): boolean {
    return (
      seat.type === 'seat' &&
      (seat.status === 'available' ||
        seat.status === 'selected' ||
        seat.status === 'preferred' ||
        seat.status === 'extra')
    );
  }

  /**
   * React parity for SeatMap.js:416-424. A seat is "select-disabled" when
   * either there's no next passenger queued, or the next passenger's
   * `passengerType` is not in the seat's `passengerTypes` whitelist.
   */
  private _isSeatSelectDisabled(seat: ISeatData): boolean {
    const nextPassenger = this.seatmapService.getNextPassenger(this.passengersList);
    if (!nextPassenger) return true;
    return !!(
      nextPassenger.passengerType &&
      seat.passengerTypes?.length &&
      !seat.passengerTypes.includes(nextPassenger.passengerType)
    );
  }

  /**
   * React parity (SeatMap.js `getSelectDisabledReason`): why the list view cannot select this
   * seat for the next passenger; `null` = it can. Same texts as in the tooltip.
   */
  readonly listSelectDisabledReason = (seat: ISeatData): string | null => {
    if (!this._isSeatSelectDisabled(seat)) return null;
    const locale = LOCALES_MAP[this.lang] || LOCALES_MAP['EN'];
    if (!this.isSelectAvailable) return locale['noPassengerToSelect'];
    const types = (seat.passengerTypes ?? []).filter(type => ['ADT', 'CHD', 'INF'].includes(type));
    return types.length ? `${locale['seatRestrictions']}: ${types.map(type => locale[type] || type).join(', ')}` : '';
  };

  private _showTooltip(payload: { seat: ISeatData; element: HTMLElement; event?: Event }): void {
    const { seat, element, event } = payload;

    // React parity (SeatMap.js `showTooltip`): `tooltipRequested` is emitted
    // first; a seat that is not interactive gets no tooltip.
    if (!this._isInteractiveSeat(seat)) {
      this.tooltipRequested.emit({ seat: this._prepareSeatForEmit(seat), element, event });
      return;
    }

    // Record the element that opened the dialog so `onTooltipClose` (and the
    // Select / Unselect handlers below) can return focus to it when the
    // tooltip is dismissed (WCAG 2.4.3 Focus Order). Mirrors the standard
    // non-modal-dialog focus-return contract.
    this._lastTriggerElement = element;

    const nextPassenger = this.seatmapService.getNextPassenger(this.passengersList);

    const tooltipData = this.seatmapService.calculateTooltipData(
      seat,
      element,
      this.mapContainer.nativeElement,
      nextPassenger,
      this.lang,
      this.resolvedConfig.horizontal ?? false
    );
    this.activeTooltip = tooltipData;

    this.activeTooltipChanged.emit(this.activeTooltip);
    this.selectAvailableChanged.emit(this.isSelectAvailable);
    this.tooltipRequested.emit({ seat: this._prepareSeatForEmit(seat), element, event });
    this.cdr.markForCheck();
  }

  /**
   * Build the public `tooltipRequested.seat` payload from the lib's internal
   * seat record. Mirrors React's `prepareSeatDataForEmit` and is then enriched
   * to match the documented integrator contract:
   *
   *   - `label`     ← `number`
   *   - `classType` ← `CLASS_CODE_MAP[classCode]` (full word, e.g. 'Business')
   *   - `price`, `priceValue`, `currency` ← see `getEventPrice`
   *   - `passenger` ← the entry of the passenger list, so it has its `seat`
   *   - plus / minus features and `additionalProps`: `title: null`, the text in
   *     `value`. Only the event data: the tooltip and the list read the seat itself.
   *
   * Stripped: `id`, `topOffset`, `leftOffset`, `size`, `number`, `cabinTitle`
   * — layout-only or renamed fields not part of the public contract.
   */
  private _prepareSeatForEmit(seat: ISeatData): ISeatData {
    const {
      number,
      topOffset: _to,
      leftOffset: _lo,
      size: _sz,
      id: _id,
      cabinTitle: _ct,
      rotation,
      classCode,
      color,
      originalColor,
      price: _pr,
      currency: _cu,
      passenger,
      features,
      measurements,
      ...rest
    } = seat as ISeatData & { cabinTitle?: string };

    // React-parity: every emitted seat carries `rotation` with `'n'` (north /
    // no-rotation) as the default — see Seat/__fixtures__/seatData.js. The
    // earlier "drop the field" approach matched the wrong seat (an unrotated
    // 70E) and was a regression for any integrator inspecting the payload
    // shape. Normalise the legacy empty-string to `'n'` here.
    const emittedRotation = !rotation || (rotation as string) === '' ? 'n' : rotation;

    // `classType` becomes the full word ('Business'), `classCode` stays single-letter.
    const code = (classCode || rest.classType || 'E').toString();
    const classTypeFull = CLASS_CODE_MAP[code.toLowerCase()] || CLASS_CODE_MAP[code] || code;

    // Defensive fallback: the contract is `color: string` (not optional). The
    // availability handler was the historic culprit that produced `color:
    // undefined`; even though that's now fixed, fall back through
    // `originalColor` → theme's seat-available colour → DEFAULT_COLOR_THEME so
    // a downstream regression cannot ship an undefined colour again.
    const theme = this.resolvedConfig.colorTheme ?? {};
    const resolvedColor = color ?? originalColor ?? theme.seatAvailableColor ?? DEFAULT_COLOR_THEME.seatAvailableColor;

    // React parity (data-preparer.js `_prepareSeatFeatures`): a feature without an
    // own text has `title: null` and its name in `value`.
    const toEventFeature = (f: ISeatFeature): ISeatFeature =>
      f.value === true ? { ...f, title: null, value: f.title } : f;

    const eventPrice = getEventPrice(seat, this.resolvedConfig.currencySign);
    const holder = passenger && (this.passengersList.find(p => p.id === passenger.id) ?? passenger);
    // React parity (service.js `setPassengersHandler`): the price of the passenger wins.
    const passengerPrice = seat.status === ENTITY_STATUS_MAP.selected ? holder?.seat?.price : undefined;

    // React-parity: when the API/availability don't restrict the seat, fall
    // back to DEFAULT_SEAT_PASSENGER_TYPES (`['ADT', 'CHD', 'INF']`) — see
    // jets-seatmap-react-lib-pub/src/common/constants.js:121 + service.js:100.
    const passengerTypes = (rest as ISeatData).passengerTypes ?? ['ADT', 'CHD', 'INF'];

    const emitted = {
      ...(rest as ISeatData),
      label: number,
      classCode: code,
      classType: classTypeFull,
      color: resolvedColor,
      originalColor: originalColor ?? resolvedColor,
      ...eventPrice,
      price: passengerPrice || eventPrice.price,
      passenger: holder,
      passengerTypes,
      rotation: emittedRotation,
      features: (features ?? []).map(toEventFeature),
      measurements: measurements ?? [],
      additionalProps: ((rest as ISeatData).additionalProps ?? []).map(f => ({ ...f, title: f.title || null })),
    };

    // Strip any remaining undefined-valued keys so the payload only carries
    // fields the lib actually has data for. Mirrors how integrators would
    // hand-craft a JSON contract — present keys mean "set", missing keys
    // mean "unset" — instead of `{ price: undefined }` style noise.
    for (const k of Object.keys(emitted) as Array<keyof typeof emitted>) {
      if (emitted[k] === undefined) delete emitted[k];
    }
    return emitted;
  }

  onTooltipSelect(seat: ISeatData): void {
    // TODO(commit 10): announce restriction reason when select is blocked
    // (commit 10 owns the tooltip restriction-reasoning flow and will expose
    //  a hook here so we can route the reason through LiveAnnouncer).
    const nextPassenger = this.seatmapService.getNextPassenger(this.passengersList);
    const { data, passengers } = this.seatmapService.selectSeatHandler(
      this.content,
      seat,
      this.passengersList,
      this.resolvedConfig.currencySign
    );
    this.content = data;
    this.passengersList = passengers;
    this.activeTooltip = null;
    this.seatSelected.emit(passengers);
    this.activeTooltipChanged.emit(null);
    this.passengersChanged.emit(passengers);
    this.legendReady.emit(this.legendItems);
    this._announceSeatSelected(seat, nextPassenger);
    this._restoreFocusToTrigger();
    this.cdr.markForCheck();
  }

  onTooltipUnselect(seat: ISeatData): void {
    // React parity: readOnly occupants cannot be unseated through the built-in
    // tooltip path. The Unselect button is rendered disabled, but we guard the
    // handler too in case a viewOverride bypasses the disabled attribute or the
    // call arrives from the side-panel delegation path.
    if (seat.passenger?.readOnly) return;
    const { data, passengers } = this.seatmapService.unselectSeatHandler(this.content, seat, this.passengersList);
    this.content = data;
    this.passengersList = passengers;
    this.activeTooltip = null;
    this.seatUnselected.emit(passengers);
    this.activeTooltipChanged.emit(null);
    this.passengersChanged.emit(passengers);
    this.legendReady.emit(this.legendItems);
    this._announceSeatCleared(seat);
    this._restoreFocusToTrigger();
    this.cdr.markForCheck();
  }

  onTooltipClose(): void {
    this.activeTooltip = null;
    this.activeTooltipChanged.emit(null);
    this._restoreFocusToTrigger();
    this.cdr.markForCheck();
  }

  /**
   * After a tooltip closes, return keyboard focus to the focused grid cell so
   * grid navigation resumes, then clear the stored trigger. Deferred via
   * `setTimeout(0)` so the tooltip DOM has time to detach. Wrapped in
   * try/catch so a focus glitch never throws.
   * WCAG 2.4.3 (Focus Order). React parity (SeatMap.js
   * `returnFocusToTriggerSeat`).
   *
   * Skipped when:
   *   - no tooltip was opened (e.g. selection from the list view); OR
   *   - `wcag.keyboardNavigation` is off; OR
   *   - `tooltipOnHover` is on (hover tooltips are excluded, as in React).
   */
  private _restoreFocusToTrigger(): void {
    const trigger = this._lastTriggerElement;
    this._lastTriggerElement = null;
    if (!trigger) return;
    if (!this.wcagFlags.keyboardNavigation) return;
    if (this.resolvedConfig.tooltipOnHover) return;
    setTimeout(() => {
      try {
        this._focusCell(this.focusedCell);
      } catch {
        /* no-op: jsdom / disconnected node may throw on focus options */
      }
    }, 0);
  }

  /**
   * Bound to the (keydown.escape) listener on the tooltip host element(s).
   * Routes through `onTooltipClose` only with `keyboardNavigation` on (React
   * parity) - otherwise the keydown bubbles to the host page so consumers' own Escape
   * handlers (modal dismiss, dropdown close, etc.) keep working.
   */
  onTooltipHostEscape(event: Event): void {
    if (!this.wcagFlags.keyboardNavigation) return;
    this.onTooltipClose();
    event.stopPropagation();
  }

  onMapClick(event: MouseEvent): void {
    if (!this.activeTooltip) return;
    const target = event.target as HTMLElement;
    // If click is on a seat or inside tooltip, let the seat/tooltip handler deal with it
    if (target.closest('.jets-seat--seat, .jets-tooltip')) return;
    // Custom parts from componentOverrides do not carry the built-in class names:
    // a click inside a custom seat or custom tooltip must not close the tooltip either.
    if (this.seatOverride && target.closest('.jets-row__seats')) return;
    if (
      (this.tooltipOverride || this.tooltipViewOverride) &&
      target.closest('.jets-seat-map__tooltip-host, sm-jets-tooltip')
    )
      return;
    this.onTooltipClose();
  }

  onSidePanelUnselect(seatStub: ISeatData): void {
    // Find the full seat data from content by seat number
    const seatNumber = seatStub.number;
    if (!seatNumber) return;
    for (const deck of this.content) {
      for (const row of deck.rows) {
        const seat = row.seats.find(s => s.number === seatNumber);
        if (seat) {
          this.onTooltipUnselect(seat);
          return;
        }
      }
    }
  }

  onDeckSelect(index: number): void {
    this.activeDeckIndex = index;
    this.activeTooltip = null;
    this.deckChanged.emit(index);
    this.cdr.markForCheck();
    this._emitLayoutUpdated();
    // Re-anchor the roving tabindex to the first interactive seat of the new
    // deck (commit 7). Focus itself stays where it is, like the React lib.
    // Best-effort via try/catch - never fail a deck switch over a DOM glitch.
    if (!this.wcagFlags.keyboardNavigation) return;
    setTimeout(() => {
      try {
        this.focusedCell = this.gridNav.initialCell(index, this.content);
        this._applyRovingTabindex();
      } catch {
        /* no-op: best-effort focus restoration */
      }
    }, 0);
  }

  /**
   * Skip-link click handler. Default <a href="#id"> behaviour would jump
   * but most ids on this page belong to non-focusable elements; we want the
   * after-region <span tabindex="-1"> to actually take focus so the next
   * Tab continues into the page rather than back into the seat map.
   */
  onSkipLinkClick(event: Event): void {
    event.preventDefault();
    const target = document.getElementById(this.afterId);
    if (!target) return;
    target.focus({ preventScroll: true });
    // Bring the target into view so sighted keyboard users see they jumped.
    target.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }

  // ─── A11y live announcements ────────────────────────────────────────────
  //
  // All announcements use `polite` politeness — the seat-map is not an
  // emergency UI, so assertive would over-interrupt the screen reader user.
  // Strings are pulled from LOCALES_MAP via _a11yLocale() with an English
  // fallback so missing keys never silently swallow announcements.

  private _a11yLocale(): Record<string, string> {
    return LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
  }

  private _announce(message: string): void {
    // Gate live announcements behind `wcag.liveAnnouncer`. Without the flag
    // the call is a no-op so consumers don't pick up surprise screen-reader
    // chatter just from upgrading to a WCAG release. The cdk LiveAnnouncer
    // is still injected unconditionally — its only cost is a hidden DOM
    // node, and removing the injection would mean a service-construction
    // gate per call site.
    if (!this.wcagFlags.liveAnnouncer) return;
    // LiveAnnouncer manipulates a live-region DOM node; if the host page
    // tore that down (or we fire from a stray timer after teardown) we
    // don't want the announcement failure to surface as a hard error.
    try {
      this.liveAnnouncer.announce(message, 'polite');
    } catch {
      /* no-op: announcement is best-effort */
    }
  }

  private _passengerLabel(passenger: IPassenger | null | undefined): string {
    if (!passenger) return 'passenger';
    return passenger.passengerLabel || passenger.abbr || 'passenger';
  }

  private _announceSeatSelected(seat: ISeatData, passenger: IPassenger | null | undefined): void {
    const locale = this._a11yLocale();
    const seatWord = locale['seat'] || 'Seat';
    const selectedFor = locale['seatSelectedFor'] || 'selected for';
    const number = seat.number ?? '';
    const passengerLabel = this._passengerLabel(passenger);
    const currency = seat.currency ?? '';
    const price = seat.price;
    const pricePart = price != null ? `, ${currency}${price}` : '';
    const message = `${seatWord} ${number} ${selectedFor} ${passengerLabel}${pricePart}`.trim();
    this._announce(message);
  }

  private _announceSeatCleared(seat: ISeatData): void {
    const locale = this._a11yLocale();
    const seatWord = locale['seat'] || 'Seat';
    // No dedicated `seatCleared` key in LOCALES_MAP — fall back to English
    // wording. Localised key can be added later without changing call sites.
    const clearedWord = locale['seatCleared'] || 'cleared';
    const number = seat.number ?? '';
    const message = `${seatWord} ${number} ${clearedWord}`.trim();
    this._announce(message);
  }

  private _announceMovedToSeat(seat: ISeatData): void {
    const locale = this._a11yLocale();
    // `moveToSeat` is the imperative ("Move to seat") — reuse it as the
    // base phrase; switch to a dedicated `movedToSeat` key once localised.
    const movedTo = locale['movedToSeat'] || locale['moveToSeat'] || 'Moved to seat';
    const number = seat.number ?? '';
    const message = `${movedTo} ${number}`.trim();
    this._announce(message);
  }

  private _announceSeatNotFound(label: string): void {
    const locale = this._a11yLocale();
    const seatWord = locale['seat'] || 'Seat';
    const notFound = locale['seatNotFound'] || 'not found';
    const message = `${seatWord} ${label} ${notFound}`.trim();
    this._announce(message);
  }
}
