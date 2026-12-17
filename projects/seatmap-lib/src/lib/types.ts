// ─── Cabin / Passenger / Lang ────────────────────────────────────────────────
export type TCabinClass = 'E' | 'P' | 'B' | 'F' | 'A';
export type TPassengerType = 'ADT' | 'CHD' | 'INF';
export type TLang =
  | 'EN'
  | 'RU'
  | 'CN'
  | 'DE'
  | 'FR'
  | 'FR-CA'
  | 'ES'
  | 'IT'
  | 'PT'
  | 'PT-BR'
  | 'AR'
  | 'JA'
  | 'KO'
  | 'TR'
  | 'NL'
  | 'PL'
  | 'CS'
  | 'UK'
  | 'VI'
  | 'BG'
  | 'DA'
  | 'EL'
  | 'ET'
  | 'HE'
  | 'HU'
  | 'ID'
  | 'LT'
  | 'LV'
  | 'NO'
  | 'RO'
  | 'SV';
export type TUnits = 'metric' | 'imperials';

// ─── Seat types ───────────────────────────────────────────────────────────────
export type TSeatType = 'seat' | 'aisle' | 'empty' | 'index';
export type TSeatStatus = 'available' | 'unavailable' | 'selected' | 'preferred' | 'extra' | 'disabled';
// `'n'` (north / no-rotation) is the React default for unrotated seats —
// see jets-seatmap-react-lib-pub/src/components/Seat/__fixtures__/seatData.js.
// `''` is the internal carry-over for "no rotation" from older API payloads;
// both render identically (default branch in jets-seat.component.ts's
// _computeRotation switch). The publicly emitted shape always normalises '' → 'n'.
export type TSeatRotation = 'n' | 'nw' | 'nw45' | 'ne' | 'ne45' | 's' | 'se' | 'sw' | '';

// ─── Flight ───────────────────────────────────────────────────────────────────
export interface IFlight {
  id: string;
  airlineCode: string;
  flightNo: string;
  departureDate: string;
  departure: string;
  arrival: string;
  cabinClass: TCabinClass;
  passengerType?: string;
  planeCode?: number | string;
  startRow?: string;
  endRow?: string;
  /** Exit row numbers on the left side; the API looks for a seat map with such exit rows. */
  exitRowsLeft?: number[];
  /** Exit row numbers on the right side; the API looks for a seat map with such exit rows. */
  exitRowsRight?: number[];
}

// ─── Color theme ──────────────────────────────────────────────────────────────
export interface IColorTheme {
  // Seat
  seatAvailableColor?: string;
  seatUnavailableColor?: string;
  seatSelectedColor?: string;
  seatPreferredColor?: string;
  seatExtraColor?: string;
  seatLabelColor?: string;
  seatLabelTextShadow?: string;
  seatStrokeColor?: string;
  seatStrokeWidth?: number;
  seatUnavailableCrossColor?: string;
  seatSelectedStrokeColor?: string;
  seatArmrestColor?: string;
  seatBackingColor?: string;
  notAvailableSeatsColor?: string;
  // Fuselage
  /** Fill color for the full hull — nose, body and tail. Mirrors the React lib. */
  fuselageFillColor?: string;
  fuselageStrokeColor?: string;
  /** Stroke width in SVG units, clamped to 10–18 by mergeColorThemeWithConstraints. */
  fuselageStrokeWidth?: number;
  fuselageWindowsColor?: string;
  fuselageWingsColor?: string;
  fuselageNoseType?: 'default' | 'by-type';
  // Floor & background
  seatMapBackgroundColor?: string;
  floorColor?: string;
  seatmapFontColor?: string;
  // Bulk
  bulkIconColor?: string;
  bulkFloorIconColor?: string;
  bulkBaseColor?: string;
  bulkCutColor?: string;
  // Armrest / exit / hull
  armrestColor?: string;
  exitColor?: string;
  /**
   * @deprecated Prefer `fuselageFillColor` (body) / `fuselageWingsColor`
   * (wings). Still honoured as a fallback by both the fuselage fill and the
   * wings, so existing consumer themes keep their branded colour.
   */
  hullColor?: string;
  // Passenger badge
  defaultPassengerBadgeColor?: string;
  defaultPassengerBadgeLabelColor?: string;
  defaultPassengerBadgeBorderColor?: string;
  // Tooltip
  tooltipBackgroundColor?: string;
  tooltipHeaderColor?: string;
  tooltipBorderColor?: string;
  tooltipFontColor?: string;
  tooltipIconColor?: string;
  tooltipIconBorderColor?: string;
  tooltipIconBackgroundColor?: string;
  tooltipSelectButtonTextColor?: string;
  tooltipSelectButtonBackgroundColor?: string;
  tooltipCancelButtonTextColor?: string;
  tooltipCancelButtonBackgroundColor?: string;
  // Deck
  deckTitleColor?: string;
  deckLabelTitleColor?: string;
  deckHeightSpacing?: number;
  deckSeparation?: number;
  // Deck selector
  deckSelectorStrokeColor?: string;
  deckSelectorFillColor?: string;
  deckSelectorSize?: number;
  // Wings
  wingsWidth?: number;
  // Cabin titles
  cabinTitlesWidth?: number;
  cabinTitlesHighlightColors?: Record<string, string>;
  cabinTitlesLabelColor?: string;
  // Typography
  fontFamily?: string;
  // Exit icons
  exitIconUrlLeft?: string;
  exitIconUrlRight?: string;
  // Score-based seat coloring
  customSeatColorRanges?: Array<{ range: [number, number]; color: string }>;
  /**
   * Per-class flat colour palette. When a colour is set for a seat's cabin
   * class, available seats of that class render in it (below score ranges,
   * above the API seat colour). Data-driven counterpart to customSeatColorRanges.
   */
  customSeatColorClasses?: Partial<Record<TCabinClass, string>>;
  /** When true, theme seat colors override API-provided per-seat colors */
  forceThemeSeatColors?: boolean;
}

export type TScaleType = 'zoom' | 'scale';

// ─── WCAG 2.2 AA opt-in feature flags ─────────────────────────────────────────
/**
 * Per-feature toggles for the WCAG 2.2 AA refit. All flags default `false`
 * so an `IConfig` without `wcag.*` renders and behaves exactly like the
 * pre-WCAG library.
 *
 * The library exposes a `getWcagFlags(config)` helper that applies the
 * `enabled` shortcut and returns a fully-resolved `Required<IWcagConfig>`
 * for components to read.
 */
export interface IWcagConfig {
  /**
   * Shortcut: when `true`, every individual flag below defaults to `true`
   * unless it has been explicitly set to `false`. Default `false`.
   */
  enabled?: boolean;
  /**
   * Use the AA-contrast palette (`WCAG_COLOR_THEME`) as the base for
   * `config.colorTheme` merging instead of the historical `LEGACY_COLOR_THEME`.
   * Touches `seatLabelColor`, the seat status fills, and the disabled-seat
   * grey — see the contrast table above `WCAG_COLOR_THEME` in `constants.ts`.
   * Default `false`.
   */
  defaultColorTheme?: boolean;
  /**
   * Announce seat select / unselect / jump events through `@angular/cdk`'s
   * `LiveAnnouncer`. Without this flag the announcer is wired but never
   * called, so AT users get no live updates. Default `false`.
   */
  liveAnnouncer?: boolean;
  /**
   * Render a visible explanation line under a disabled Select button in
   * the built-in tooltip (e.g. "The seat is only for: adults"), wired to
   * the button via `aria-describedby`. Default `false`.
   */
  visibleRestrictionReason?: boolean;
  /**
   * Render the page-level landmarks expected by AT: an `<h2>` region
   * heading and a focus-on-skip-link that jumps past the entire seat map.
   * Default `false`.
   */
  landmarksAndSkipLink?: boolean;
  /**
   * Apply ARIA grid semantics (`role="grid"`, `role="row"`, `role="gridcell"`,
   * `aria-rowindex`, `aria-colindex`) to the decks, rows, and seats. Required
   * by the `gridSemantics` consumers (`keyboardNavigation`, the dialog
   * tooltip's described-by wiring on grid view). Default `false`.
   */
  gridSemantics?: boolean;
  /**
   * Activate the 2D arrow-key navigation across the seat grid backed by
   * `SeatGridNavigationService` (commits 7/11 of the WCAG plan). Includes
   * `Home`/`End` for row endpoints, `Ctrl+Arrow` for skim-jumps to the next
   * interactive cell, and roving-tabindex management. Default `false`.
   *
   * Implies `gridSemantics`: without `[aria-rowindex]/[aria-colindex]` the
   * navigation service has no way to identify cells. `getWcagFlags` returns
   * `keyboardNavigation = false` when `gridSemantics = false`.
   */
  keyboardNavigation?: boolean;
  /**
   * Render the built-in tooltip as a non-modal dialog (`role="dialog"` with
   * `aria-labelledby` + `aria-describedby`, `Escape` to dismiss, focus
   * return to the trigger seat). Default `false`.
   */
  tooltipDialog?: boolean;
  /**
   * Alternative render mode for the seat map. Mirrors the deprecated
   * top-level `config.alternativeView`; the top-level field is read as a
   * fallback when `wcag.alternativeView` is undefined. Default `undefined`
   * (treated as `'grid'`).
   */
  alternativeView?: 'grid' | 'list' | 'auto';
}

// ─── Component overrides ──────────────────────────────────────────────────────
import type { Type } from '@angular/core';
export interface IComponentOverrides {
  JetsSeat?: Type<unknown>;
  JetsTooltip?: Type<unknown>;
  JetsTooltipView?: Type<unknown>;
  JetsNotInit?: Type<unknown>;
}

// ─── Config ───────────────────────────────────────────────────────────────────
export interface IConfig {
  width: number;
  lang: TLang;
  apiUrl: string;
  apiAppId: string;
  apiKey: string | (() => string);
  /** Authorization header scheme prepended to the bearer token. Default: 'Bearer'. */
  apiAuthorizationScheme?: string;
  /** Arbitrary metadata propagated into the API request body. */
  apiMetadata?: Record<string, unknown>;
  units?: TUnits;
  colorTheme?: IColorTheme;
  builtInTooltip?: boolean;
  builtInDeckSelector?: boolean;
  horizontal?: boolean;
  rightToLeft?: boolean;
  visibleFuselage?: boolean;
  /** Show/hide the nose independently. When undefined, falls back to visibleFuselage. */
  visibleNose?: boolean;
  /** Show/hide the tail independently. When undefined, falls back to visibleFuselage. */
  visibleTail?: boolean;
  visibleWings?: boolean;
  visibleCabinTitles?: boolean;
  singleDeckMode?: boolean;
  tooltipOnHover?: boolean;
  visibleSeatPriceLabels?: boolean;
  /**
   * When true, cabin partitions (bulks) render flat — both halves of the
   * SVG (base body and top cap) use `bulkCutColor`, hiding the pseudo-3D
   * upper/lower split. Default false keeps the existing two-tone look.
   */
  flatBulks?: boolean;
  currencySign?: string;
  externalPassengerManagement?: boolean;
  scaleType?: TScaleType;
  customCabinTitles?: Record<string, string>;
  hiddenSeatFeatures?: string[];
  componentOverrides?: IComponentOverrides;
  /**
   * Render mode: 'grid' (default) shows the visual map; 'list' shows an
   * accessible semantic table; 'auto' switches to 'list' below 480px.
   *
   * @deprecated Prefer `config.wcag.alternativeView`. The top-level field is
   * read as a fallback for one release cycle so existing consumers continue
   * to work; new code should set `wcag.alternativeView` directly.
   */
  alternativeView?: 'grid' | 'list' | 'auto';
  /**
   * WCAG 2.2 AA opt-in features. All flags default `false` so the rendered
   * DOM, visual output, and runtime behaviour with `config.wcag` unset (or
   * empty) match the pre-WCAG library exactly — making the WCAG sweep
   * additive rather than breaking.
   *
   * Shortcut: setting `wcag.enabled = true` turns on every individual flag
   * that has not been explicitly set to `false`. Individual flags always
   * win over `enabled`, so partial opt-out remains possible:
   *
   *   `{ wcag: { enabled: true, liveAnnouncer: false } }` — full WCAG sweep
   *   except the LiveAnnouncer.
   *
   * Always-on improvements (not gated by any flag): `aria-hidden` on
   * decorative SVGs, accessible-name builder + locale dictionaries,
   * `prefers-reduced-motion` CSS, `forced-colors` CSS. None of these change
   * visible layout or break existing consumers.
   */
  wcag?: IWcagConfig;
  /**
   * Minimum gap (in native API coordinate units) inserted between a row's
   * physical bbox and a neighbouring bulk (galley/lavatory partition) when the
   * source API places them with overlap. The preparer only adjusts a bulk when
   * it actually overlaps a row — already-spaced layouts pass through untouched.
   *
   * Default is `0`: the collision pass is off and bulks use the raw API
   * coordinates, like the React lib (seats may overlap a bulk, as there).
   * A value above `0` turns it on: a bulk that overlaps a row is moved / made
   * smaller so that this gap stays between them (`4` is about 2-3 px at typical deck
   * scale, the default before). The algorithm silently skips a bulk whose
   * adjustment would shrink it below 8 units or 20 % of its original height.
   */
  partitionGap?: number;
}

// ─── Passenger ────────────────────────────────────────────────────────────────
export interface IPassenger {
  readonly id: string;
  /**
   * Seat assignment as exposed by the lib. Mirrors React's `passenger.seat`
   * payload (service.js:44-63):
   *
   *   - `seatLabel`  — required, e.g. `'33A'`.
   *   - `price`      — formatted string (e.g. `'USD 33'`) when the lib emits
   *                    the value. Loose-typed to also accept a raw `number`
   *                    so integrator-provided fixtures (which historically
   *                    only carried a numeric price) keep type-checking.
   *   - `currency`   — the currency sign carried into the formatted `price`.
   *   - `priceValue` — the raw numeric price.
   *
   * `null` in the events when the passenger has no seat any more (React parity).
   */
  seat?: { price?: string | number; seatLabel: string; currency?: string; priceValue?: number } | null;
  passengerType?: TPassengerType;
  passengerLabel?: string;
  passengerColor?: string;
  abbr?: string;
  /**
   * When true, the built-in passenger management treats the assignment as
   * frozen: the tooltip's Unselect button is disabled, the seat-click path
   * is a no-op, and the passenger is never returned as the "next" candidate
   * for a new seat. React parity: TooltipGlobal.view.js:133 (disabled),
   * SeatMap.js:312 (click no-op), service.js:198 (skipped in getNextPassenger).
   */
  readOnly?: boolean;
}

// ─── Availability ─────────────────────────────────────────────────────────────
export type TSeatAvailability = Array<{
  label: string;
  price: number;
  currency: string;
  color?: string;
  // `string[]` — React's availability item passes the whole array straight
  // through to `seat.passengerTypes`. Older Angular code over-wrapped this
  // value into a 2-D array (`[["ADT","CHD","INF"]]`); the type was the
  // single-string carry-over from an even older shape that no real caller
  // (demo or sandbox API) ever produced.
  onlyForPassengerType?: string[];
  /**
   * Integrator-defined extra rows rendered alongside the seat's amenities in the
   * tooltip (e.g. "Priority boarding", "Free meal"). React parity: the demo and
   * tests use `{ label, icon, cssClass }`; `icon` is a key into
   * `SEAT_FEATURES_ICONS` (e.g. 'wifi', 'power'). `null` falls back to the dot
   * icon. Items from a per-seat entry and from the wildcard (`label: '*'`) are
   * concatenated, entry first.
   */
  additionalProps?: Array<{
    label: string;
    icon?: string | null;
    cssClass?: string;
  }>;
}>;

// ─── Seat feature ─────────────────────────────────────────────────────────────
/**
 * Shape mirrors React's prepared feature/measurement item.
 * - `key`: stable feature identifier matching the API (e.g. 'audioVideo', 'nearGalley', 'pitch').
 * - `icon`: full inline SVG string (looked up from SEAT_FEATURES_ICONS / SEAT_MEASUREMENTS_ICONS).
 *   Integrators render it via `innerHTML`. Never just the icon key.
 * - `title`: short localized label (e.g. 'Audio / Video', 'Pitch'). `null` for negative amenities
 *   — in that case the localized phrase moves to `value` (matches React's pros/cons convention).
 * - `value`: for measurements, the formatted dimension (e.g. '198 cm'). For positive amenities,
 *   the raw API value (true | string). For negative amenities, the localized phrase.
 * - `uniqId`: per-item identifier; useful as a React/Angular `*ngFor` track key.
 */
export interface ISeatFeature {
  key?: string;
  icon?: string;
  title: string | null;
  value?: string | number | boolean | null;
  uniqId?: string;
  /**
   * Optional CSS class — carried by integrator-defined `additionalProps` items
   * (`availability[].additionalProps[].cssClass`). API-derived features and
   * measurements never set it.
   */
  cssClass?: string;
}

// ─── Rendered seat ────────────────────────────────────────────────────────────
export interface ISeatData {
  id: string;
  /**
   * Per-item identifier (React parity). Generated when the seat is prepared,
   * stable for the lifetime of that seat instance. Integrators can use it as
   * a `*ngFor` track key or to correlate `tooltipRequested` payloads with
   * subsequent `seatSelected` events.
   */
  uniqId?: string;
  letter: string;
  type: TSeatType;
  status: TSeatStatus;
  size: number;
  /** Internal seat number (e.g. '6L'). Renamed to `label` in the public emit payload. */
  number?: string;
  /** Emitted alias for `number` (React parity). Present on `tooltipRequested.seat`. */
  label?: string;
  /** Cabin-class single-letter code from the API row (F/B/P/E). */
  classCode?: string;
  /** Composite identifier `${classCode}-${seatIconType}` — matches React's `seatType`. */
  seatType?: string;
  color?: string;
  originalColor?: string;
  rotation?: TSeatRotation;
  /** `null` (or no key) when nobody holds the seat. */
  passenger?: IPassenger | null;
  /**
   * Internally the lib treats `price` as a number. On the public emit payload
   * (`tooltipRequested.seat`) it is replaced with the formatted string
   * `${currency} ${priceValue}` (e.g. '$ 29') — see `priceValue` for the
   * raw number. Typed loose so both internal and emit shapes type-check.
   * `null` in the seat events of an unavailable seat.
   */
  price?: number | string | null;
  /** Raw numeric price, set with `availability`: `0` when the seat has no price. */
  priceValue?: number;
  /** Currency symbol or code (e.g. '$', 'EUR'). */
  currency?: string;
  features?: ISeatFeature[];
  measurements?: ISeatFeature[];
  additionalProps?: ISeatFeature[];
  passengerTypes?: string[];
  classType?: string;
  seatIconType?: number;
  rowName?: string;
  name?: string;
  topOffset?: number;
  leftOffset?: number;
  score?: number;
  seatWidth?: number;
  seatHeight?: number;
  /** Fields of the API seat, as the API sends them. Ready texts are in `measurements`. */
  pitch?: string | number;
  width?: string | number;
  recline?: string | number;
  additionalFeatures?: Record<string, string>;
  seatClass?: string;
}

// ─── Rendered row ─────────────────────────────────────────────────────────────
export interface IRowData {
  id: string;
  seats: ISeatData[];
  topOffset?: number;
  name?: string;
  cabinTitle?: string;
  cabinClassCode?: string;
}

// ─── Deck extras ──────────────────────────────────────────────────────────────
export interface IExitData {
  type: 'left' | 'right';
  topOffset: number;
}

export interface IBulkData {
  id?: string;
  type?: number;
  width?: number;
  height?: number;
  xOffset?: number;
  topOffset?: number;
  align?: 'left' | 'right' | 'center';
  stickerType?: string;
}

export interface IWingsInfo {
  topOffset?: number;
  height?: number;
  level?: number;
  visibleWingsLeadings?: boolean;
}

export interface IDeckExtras {
  exits?: IExitData[];
  bulks?: IBulkData[];
  wingsInfo?: IWingsInfo;
  noseType?: string;
  planeBodyHeight?: number;
}

// ─── Rendered deck ────────────────────────────────────────────────────────────
export interface IDeckData {
  rows: IRowData[];
  number?: number;
  title?: string;
  extras?: IDeckExtras;
  /** Scale factor to convert API coordinate units → rendered pixels */
  scale?: number;
  /** Rendered deck content width in px (for fuselage border calculation) */
  deckWidth?: number;
  /** Native (unscaled) targetDeckWidth — used to compute per-deck floor narrowing */
  nativeDeckWidth?: number;
  /** Native seats-only row width (no aisles) — feeds `displayScale`,
   *  matches React `data-helper.js:_calculateSeatMapScale` denominator. */
  biggestSeatRowWidth?: number;
}

// ─── Legend ──────────────────────────────────────────────────────────────────
export interface ILegendItem {
  label: string;
  color: string;
  borderColor?: string;
  icon?: 'cross' | 'checkmark';
}

// ─── Tooltip ─────────────────────────────────────────────────────────────────
export interface ITooltipData {
  seat: ISeatData;
  top: number;
  left: number;
  nextPassenger: IPassenger | null;
  lang: TLang;
  openBelow?: boolean;
  /** Horizontal layout — the tooltip counter-rotates so it stays upright and
   *  on-screen while the map itself is rotated 90deg. `top`/`left` then carry
   *  the seat's layout-space position (immune to the CSS rotation). */
  horizontal?: boolean;
  /** Horizontal layout only: the seat's box relative to the map container, in px. */
  seatBox?: { left: number; right: number; top: number; bottom: number };
  /** Horizontal layout only: the map container's on-screen height, in px. */
  mapHeight?: number;
  /** Horizontal layout only: the seat is in the right half of the element around the map, so the
   *  tooltip opens to the left of the seat when it fits there. */
  preferLeft?: boolean;
}

// ─── Events ──────────────────────────────────────────────────────────────────
/**
 * A single seat entry inside `IAvailableSeatsData.availableSeats` as returned
 * by the Quicket API. Mirrors React's `ISeat` (public contract).
 */
export interface ISeat {
  currency: string;
  label: string;
  price: number;
}

/**
 * Read-only availability bundle returned by the Quicket API as the
 * `{ id: 'availabilityData', availableSeats: […] }` element of the response
 * array. Mirrors React's `IAvailableSeatsData`.
 */
export interface IAvailableSeatsData {
  availableSeats: ISeat[];
}

/**
 * Payload of `seatMapInited` event — layout data emitted when the seatmap is
 * rendered and again after a `config.width` change. Matches React's onSeatMapInited.
 *
 * When the seatmap fails to load, `seatMapInited` still fires (React parity):
 * `error` carries the message and the layout fields are `undefined`.
 */
export interface IInitialLayoutData {
  /**
   * Native (unscaled) height of the whole plane: all decks, nose and tail, spacing. For the deck on screen use
   * `layoutUpdated`. `horizontal: true` swaps height and width. `undefined` on error.
   */
  heightInPx?: number;
  /** Native (unscaled) outer width of the plane. `horizontal: true` swaps height and width. `undefined` on error. */
  widthInPx?: number;
  scaleFactor?: number;
  decksCount?: number;
  currentDeckIndex?: number;
  /** Media assets (cabin photos, panoramas) loaded along with the seatmap. */
  media?: IMediaData | null;
  /**
   * Read-only seat availability data received from the Quicket API
   * (`{ availableSeats: [{ label, currency, price }, …] }`). Distinct from the
   * integrator-provided `availability` Input — that one controls per-seat
   * status/colour overrides, while this field surfaces what the API itself
   * reports as available for the requested flight. Mirrors React's
   * `onSeatMapInited({ availabilityData })`.
   */
  availabilityData?: IAvailableSeatsData;
  /** Present only when the seatmap failed to build. Omitted otherwise (React parity). */
  error?: string;
  /** All cabin classes detected in the source data (before any cabin-class filtering). `undefined` on error. */
  allCabins?: { code: string; title: string }[];
  /** Plane data from the API (model, brand, nose type, etc.). `null` when the API has none. Omitted on error. */
  plane?: IPlaneData | null;
}

/** Payload of `layoutUpdated` event — emitted whenever the layout is recomputed. */
export interface ILayoutData {
  /**
   * Native (unscaled) height of the plane as shown: the deck on screen (all decks with `singleDeckMode: false`), nose
   * and tail, spacing. `horizontal: true` swaps height and width.
   */
  heightInPx: number;
  /** Native (unscaled) outer width of the plane. `horizontal: true` swaps height and width. */
  widthInPx: number;
  scaleFactor: number;
  decksCount: number;
  currentDeckIndex: number;
}

/** Payload of `tooltipRequested` event. */
export interface ITooltipRequestData {
  seat: ISeatData;
  element: HTMLElement;
  /** DOM event that triggered the request (click or hover). */
  event?: Event;
}

/** Payload of `seatMouseLeave` event. */
export interface ISeatMouseLeaveData {
  seat: ISeatData;
  element: HTMLElement;
  event?: Event;
}

/** Payload of `seatMouseClick` event (external passenger management + hover tooltip mode). */
export interface ISeatMouseClickData {
  seat: ISeatData;
  element: HTMLElement;
  event?: Event;
}

/** Payload of `seatMouseEnter` event (Angular-only extension). */
export interface ISeatMouseEnterData {
  seat: ISeatData;
  element: HTMLElement;
  event?: Event;
}

/** Payload of `availabilityApplied` event. */
export interface IExistingSeatsLabelsInfo {
  existingSeatLabels: string[];
  nonExistingSeatLabels: string[];
}

// ─── API request ─────────────────────────────────────────────────────────────
export interface IApiFlightRequest {
  id: string;
  airlineCode: string;
  flightNo: string;
  departureDate: string;
  departure: string;
  arrival: string;
  cabinClass: TCabinClass;
  passengerType?: string;
  planeCode?: number | string;
  startRow?: string;
  endRow?: string;
  /** Exit row numbers on the left side; the API looks for a seat map with such exit rows. */
  exitRowsLeft?: number[];
  /** Exit row numbers on the right side; the API looks for a seat map with such exit rows. */
  exitRowsRight?: number[];
  lang?: TLang;
  units?: TUnits;
}

// ─── New API response types (/flight/features/plane/seatmap) ──────────────────
export interface IApiSeat {
  letter?: string;
  seatNumber?: string;
  /** SVG icon variant (0-4+) */
  type?: number | string;
  /** Actual API field name for seat icon type */
  seatType?: number;
  classType?: string;
  topOffset?: number;
  leftOffset?: number;
  color?: string;
  score?: number;
  name?: string;
  rotation?: string;
  /** Seat dimensions at top level (API returns these outside features) */
  pitch?: string | number;
  width?: string | number;
  recline?: string | number;
  available?: boolean;
  passengerTypes?: string[];
  features?: {
    wifiEnabled?: boolean;
    powerOutlet?: boolean;
    usbPort?: boolean;
    audioVideo?: boolean;
    extraLegroom?: boolean | string;
    restrictedLegroom?: boolean | string;
    bluetooth?: boolean;
    bassinet?: boolean | string;
    exitRow?: boolean | string;
    noFloorStorage?: boolean | string;
    trayTableInArmrest?: boolean | string;
    limitedRecline?: boolean | string;
    nearLavatory?: boolean | string;
    nearGalley?: boolean | string;
    wingInWindow?: boolean | string;
    misalignedWindow?: boolean | string;
    getColdByExit?: boolean | string;
    pitch?: number | string;
    width?: number | string;
    recline?: number | string;
    [key: string]: boolean | string | number | undefined;
  };
}

export interface IApiRow {
  seats?: IApiSeat[];
  topOffset?: number;
  name?: string;
  id?: string;
  /** Row number (may not be sequential) */
  number?: number;
  cabinClass?: string;
  /** Actual API field name for cabin class */
  classCode?: string;
  /** Legacy: seat scheme string like "SS-SSS" */
  seatScheme?: string;
  /** Legacy: row-level seat type number (indexes into SEAT_SIZE_BY_TYPE) */
  seatType?: number;
  /** Legacy: per-seat data array aligned to seatScheme */
  apiSeats?: IApiSeatLegacy[];
}

export interface IApiExit {
  type: 'left' | 'right';
  topOffset: number;
}

export interface IApiBulk {
  id?: string;
  type?: number;
  width?: number;
  height?: number;
  xOffset?: number;
  topOffset?: number;
  align?: 'left' | 'right' | 'center';
  stickerType?: string;
  iconType?: string;
}

export interface IApiWingsInfo {
  level?: number;
  height?: number;
  topOffset?: number;
}

export interface IApiPlane {
  model?: string;
  brand?: string;
  noseType?: string;
}

export interface IApiDeck {
  rows: IApiRow[];
  exits?: IApiExit[];
  bulks?: IApiBulk[];
  wingsInfo?: IApiWingsInfo;
  id?: string;
  number?: number;
  title?: string;
  cabinClass?: string;
}

export interface IApiAvailability {
  seatNumber?: string;
  price?: number;
  currency?: string;
  available?: boolean;
  passengerType?: string;
}

/** Primary API response format */
export interface IApiSeatmapResponse {
  plane?: IApiPlane;
  decks?: IApiDeck[];
  availabilities?: IApiAvailability[];
  /** Legacy cabin metadata */
  cabin?: IApiCabin;
  /** Per-class cabin metadata (keyed by class code: F, B, P, E) */
  cabinsByClass?: Record<string, IApiCabin>;
  /** Legacy nested format */
  seatDetails?: { decks: IApiDeck[] };
  /** Media assets (seat photos, cabin photos) from API */
  media?: IMediaData;
  /**
   * Read-only availability data extracted from the
   * `{ id: 'availabilityData', availableSeats: […] }` element of the API
   * response array. Read in `JetsSeatMapApiService._postSeatmap`, forwarded
   * verbatim into the `seatMapInited` payload.
   */
  availabilityData?: IAvailableSeatsData;
  /** Flight-level amenities */
  entertainment?: { exists?: boolean; cost?: string; deliveryType?: string; summary?: string };
  wifi?: { exists?: boolean; cost?: string; summary?: string };
  power?: {
    exists?: boolean;
    summary?: string;
    type?: string;
    usbPort?: boolean;
    powerOutlet?: boolean;
  };
  /**
   * Amenities per cabin class (keyed by class code: F, B, P, E). When set, a seat shows the amenities
   * of its own class and the flight-level ones above are not used.
   */
  amenitiesByClass?: Record<string, Pick<IApiSeatmapResponse, 'entertainment' | 'wifi' | 'power'>>;
}

// ─── Legacy types ─────────────────────────────────────────────────────────────
export interface IApiSeatLegacy {
  number?: string;
  available?: boolean;
  features?: string[];
  type?: string;
  passengerTypes?: string[];
}

export interface IApiCabin {
  pitch?: number;
  width?: number;
  recline?: number;
}

/** @deprecated Use IApiSeatmapResponse */
export interface IApiResponse extends IApiSeatmapResponse {}

// ─── Media ──────────────────────────────────────────────────────────────────
export interface IMediaPhotoItem {
  file: string;
  thumb: string;
  size?: { w: number; h: number };
  thumbSize?: { w: number; h: number };
  description?: string;
}

export interface IMediaPanoItem {
  file: string; // iframe URL (viewer.quicket.io)
  rawFile?: string;
  thumb: string;
  thumbSize?: { w: number; h: number };
  description?: string;
}

export interface IMediaData {
  photoData?: IMediaPhotoItem[];
  panoData?: IMediaPanoItem[];
}

/** Plane data sent by the API, as received. Mirrors React's `IPlaneData`. */
export interface IPlaneData {
  id?: string;
  brand?: string;
  model?: string;
  summary?: string;
  name?: string;
  windowSize?: string;
  isWideBody?: boolean;
  seatmapExists?: boolean;
  noseType?: string;
}

export interface IGalleryItem {
  type: 'photo' | 'pano';
  src: string;
  thumb: string;
  description?: string;
}
