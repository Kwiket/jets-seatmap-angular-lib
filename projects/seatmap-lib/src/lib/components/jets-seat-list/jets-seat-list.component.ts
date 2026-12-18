import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IColorTheme, IDeckData, IRowData, ISeatData, ISeatFeature, TLang } from '../../types';
import { CLASS_CODE_MAP, LOCALES_MAP } from '../../constants';
import { computeSeatPosition, TSeatPosition } from '../../utils/a11y';

/**
 * Sort keys consumed by the `<select>` filter above the table. Matches the
 * <option value> attributes in the template.
 */
export type TSeatListSortKey = 'row' | 'priceAsc' | 'priceDesc';

/**
 * Internal shape: an `ISeatData` enriched with the row's display name / id
 * so the Row column can render a value without a second lookup. Kept as a
 * type alias rather than exporting a new public type — it never escapes
 * the list component.
 */
interface ISeatRow {
  seat: ISeatData;
  row: IRowData;
  /** Passenger-facing row number (e.g. '43'), derived from the seat number. */
  rowNumber: string;
  position: TSeatPosition | null;
  deckIndex: number;
}

/** Position filter values for the single `<select>` (window / aisle are mutually exclusive). */
export type TSeatPositionFilter = 'all' | 'window' | 'aisle';

/**
 * Accessible alternative to the 2D seat grid. Renders all seats as a
 * semantic `<table>` with a `<fieldset>` of filter checkboxes and a sort
 * `<select>` above it.
 *
 * Outputs `seatSelected` / `seatUnselected` so the parent
 * `JetsSeatMapComponent` can reuse its existing tooltip handlers — which
 * also means LiveAnnouncer announcements fire for free.
 */
@Component({
  selector: 'sm-jets-seat-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './jets-seat-list.component.html',
  styleUrls: ['./jets-seat-list.component.scss'],
})
export class JetsSeatListComponent {
  @Input() content: IDeckData[] = [];
  @Input() lang: TLang = 'EN';
  @Input() colorTheme?: IColorTheme;
  @Input() showActions = true;
  @Input() isSelectAvailable = false;
  /** `config.currencySign`: wins over the seat's own currency in price labels (React parity). */
  @Input() currencySign = '';
  /**
   * Why the Select button of a seat is disabled: a text for screen readers ('' = disabled
   * without a text), `null` = enabled. When not set, `isSelectAvailable` alone decides.
   */
  @Input() selectDisabledReason?: (seat: ISeatData) => string | null;

  @Output() seatSelected = new EventEmitter<ISeatData>();
  @Output() seatUnselected = new EventEmitter<ISeatData>();

  // ─── Filter / sort state (driven by [(ngModel)] in the template) ────────
  /** 'all' or the index of a deck in `content`. */
  deckFilter = 'all';
  /** Window / aisle are mutually exclusive, so a single dropdown drives both. */
  positionFilter: TSeatPositionFilter = 'all';
  filterExtraLegroom = false;
  filterExitRow = false;
  sortKey: TSeatListSortKey = 'row';

  // ─── Computed views ──────────────────────────────────────────────────────

  /** Flatten content → all real seats, tagged with parent row info. */
  get flatSeats(): ISeatRow[] {
    const result: ISeatRow[] = [];
    for (const [deckIndex, deck] of (this.content || []).entries()) {
      for (const row of deck.rows || []) {
        for (const seat of row.seats || []) {
          if (seat.type !== 'seat') continue;
          result.push({
            seat,
            row,
            rowNumber: this._rowNumber(seat),
            position: computeSeatPosition(seat, row),
            deckIndex,
          });
        }
      }
    }
    return result;
  }

  /** Options of the deck filter; empty on a plane with one deck (no deck filter). */
  get decks(): { value: string; label: string }[] {
    if (!this.content || this.content.length < 2) return [];
    return this.content.map((deck, i) => ({
      value: String(i),
      label: `${this.deckFilterLabel} ${deck.number ?? i + 1}`,
    }));
  }

  /** Apply filter checkboxes then sort by the chosen key. */
  get filteredAndSortedSeats(): ISeatRow[] {
    const filtered = this.flatSeats.filter(entry => this._matchesFilters(entry));
    return this._sort(filtered);
  }

  /**
   * Whether any seat carries amenity features. When none do, the whole
   * Features column is "—" and gets hidden to keep the table compact.
   */
  get showFeaturesColumn(): boolean {
    return this.flatSeats.some(entry => this.featuresLabel(entry.seat) !== '—');
  }

  // ─── Cell helpers ────────────────────────────────────────────────────────

  positionLabel(entry: ISeatRow): string {
    const loc = this._locale();
    switch (entry.position) {
      case 'window':
        return loc['seatPositionWindow'] || 'window';
      case 'aisle':
        return loc['seatPositionAisle'] || 'aisle';
      case 'middle':
        return loc['seatPositionMiddle'] || 'middle';
      default:
        return '—';
    }
  }

  /**
   * React parity (SeatList.js `featuresLabel`): comma-joined amenity texts.
   * The text is in `title`, or in `value` for the "-" features (`title: null`).
   * Dimensions (pitch / width / recline) live in `seat.measurements`.
   */
  featuresLabel(seat: ISeatData): string {
    const titles = (seat.features || []).map(f => f.title || f.value).filter(t => !!t && t !== true);
    return titles.length ? titles.join(', ') : '—';
  }

  /** React parity (SeatList.js:334): full class name on every row ("Business"), not the code. */
  cabinLabel(seat: ISeatData): string {
    const code = seat.classCode ?? '';
    return CLASS_CODE_MAP[code] || code || '—';
  }

  /** React parity (service.js:92-98, SeatList.js:87-91): "<currency> <price>", e.g. "USD 29". */
  priceLabel(seat: ISeatData): string {
    const loc = this._locale();
    if (seat.price == null) return '—';
    if (seat.price === 0) return loc['free'] || 'free';
    const currency = (this.currencySign || seat.currency || '').trim();
    return currency ? `${currency} ${seat.price}` : String(seat.price);
  }

  /** A seat the user can never select (no availability for it). */
  isUnavailable(seat: ISeatData): boolean {
    return seat.status === 'unavailable' || seat.status === 'disabled';
  }

  get unavailableLabel(): string {
    return this.loc['unavailable'] || 'Unavailable';
  }

  /**
   * Label for the (enabled) Select button — encodes availability + price in
   * one control so a separate Status / Price column isn't needed:
   *   - paid seat  -> the formatted price (e.g. 'USD 33');
   *   - free / unpriced seat → the plain "Select" word.
   * Unavailable seats never reach this — they render a disabled
   * `unavailableLabel` button instead.
   */
  selectButtonLabel(seat: ISeatData): string {
    const price = seat.price;
    if (typeof price === 'number' && price > 0) return this.priceLabel(seat);
    return this.selectLabel;
  }

  /** The disabled reason goes into the accessible name, like in the React lib. */
  selectAriaLabel(seat: ISeatData): string | null {
    const reason = this.selectDisabledReason?.(seat);
    return reason ? `${this.selectButtonLabel(seat)}, ${reason}` : null;
  }

  // ─── Locale facades for the template ────────────────────────────────────

  get loc(): Record<string, string> {
    return this._locale();
  }

  /**
   * Filter checkbox labels. Falls back to English literals where the
   * locale key is missing. TODO(commit 17 docs): add dedicated locale keys
   * for 'filterWindow' / 'filterAisle' / 'filterExtraLegroom' / 'filterExitRow'
   * / 'sortBy' / 'sortByRow' / 'sortByPriceAsc' / 'sortByPriceDesc' /
   * 'filters' / 'showAsList'.
   */
  get filterWindowLabel(): string {
    return this.loc['filterWindow'] || this.loc['seatPositionWindow']?.replace(/^./, c => c.toUpperCase()) || 'Window';
  }

  get filterAisleLabel(): string {
    return this.loc['filterAisle'] || this.loc['seatPositionAisle']?.replace(/^./, c => c.toUpperCase()) || 'Aisle';
  }

  get deckFilterLabel(): string {
    return this.loc['deck'] || 'Deck';
  }

  get allDecksLabel(): string {
    return this.loc['allDecks'] || 'All decks';
  }

  /** Label for the position dropdown (replaces the window / aisle checkboxes). */
  get positionFilterLabel(): string {
    return this.loc['position'] || 'Position';
  }

  /** "All" option in the position dropdown — no window/aisle restriction. */
  get positionAllLabel(): string {
    return this.loc['allPositions'] || this.loc['all'] || 'All';
  }

  get filterExtraLegroomLabel(): string {
    return this.loc['filterExtraLegroom'] || this.loc['extra_legroom'] || 'Extra legroom';
  }

  get filterExitRowLabel(): string {
    return this.loc['filterExitRow'] || this.loc['exitRow'] || 'Exit row';
  }

  get sortLabel(): string {
    return this.loc['sortBy'] || 'Sort by';
  }

  get sortByRowLabel(): string {
    return this.loc['sortByRow'] || this.loc['row'] || 'Row';
  }

  get sortByPriceAscLabel(): string {
    return this.loc['sortByPriceAsc'] || `${this.loc['price'] || 'Price'} ↑`;
  }

  get sortByPriceDescLabel(): string {
    return this.loc['sortByPriceDesc'] || `${this.loc['price'] || 'Price'} ↓`;
  }

  get filtersLegend(): string {
    return this.loc['filters'] || 'Filters';
  }

  get tableCaption(): string {
    return this.loc['allSeats'] || 'All seats';
  }

  get selectLabel(): string {
    return this.loc['select'] || 'Select';
  }

  get unselectLabel(): string {
    return this.loc['unselect'] || 'Unselect';
  }

  // ─── Output emitters (template wiring) ───────────────────────────────────

  onSelectClick(seat: ISeatData): void {
    if (this._isSelectDisabled(seat)) return;
    this.seatSelected.emit(seat);
  }

  onUnselectClick(seat: ISeatData): void {
    this.seatUnselected.emit(seat);
  }

  /**
   * The Select button is disabled when the seat is free and cannot be given to the
   * next passenger: nobody is queued, or `selectDisabledReason` says no.
   * Exposed publicly so the template can read it inside `[disabled]`.
   */
  isSelectDisabled(seat: ISeatData): boolean {
    return this._isSelectDisabled(seat);
  }

  trackByEntry(_: number, entry: ISeatRow): string {
    return entry.seat.id;
  }

  // ─── Internals ───────────────────────────────────────────────────────────

  private _locale(): Record<string, string> {
    return LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
  }

  private _matchesFilters(entry: ISeatRow): boolean {
    if (this.deckFilter !== 'all' && String(entry.deckIndex) !== this.deckFilter) return false;
    if (this.positionFilter === 'window' && entry.position !== 'window') return false;
    if (this.positionFilter === 'aisle' && entry.position !== 'aisle') return false;
    if (this.filterExtraLegroom && !this._hasExtraLegroom(entry.seat)) return false;
    if (this.filterExitRow && !this._hasExitRow(entry.seat)) return false;
    return true;
  }

  /**
   * Passenger-facing row number for the Row column — the numeric prefix of the
   * seat number ('43A' → '43'). Falls back to the seat's `rowName`, never to
   * the internal `row.id` ('row-0'), which is meaningless to users.
   */
  private _rowNumber(seat: ISeatData): string {
    const fromNumber = (seat.number || '').match(/\d+/)?.[0];
    if (fromNumber) return fromNumber;
    return seat.rowName ?? '';
  }

  private _sort(entries: ISeatRow[]): ISeatRow[] {
    const copy = entries.slice();
    switch (this.sortKey) {
      case 'priceAsc':
        return copy.sort((a, b) => this._priceKey(a.seat) - this._priceKey(b.seat));
      case 'priceDesc':
        return copy.sort((a, b) => this._priceKey(b.seat) - this._priceKey(a.seat));
      case 'row':
      default:
        // Stable preserve the natural deck/row/seat order from `flatSeats`.
        return copy;
    }
  }

  private _priceKey(seat: ISeatData): number {
    // Treat missing prices as +Infinity so they sink to the bottom in
    // ascending order and to the top in descending (consistent UX).
    // `seat.price` is loose-typed (number | string) for the public emit shape;
    // internally it's always numeric, but narrow defensively.
    const p = seat.price;
    return typeof p === 'number' ? p : Number.POSITIVE_INFINITY;
  }

  private _hasExtraLegroom(seat: ISeatData): boolean {
    if (seat.status === 'extra') return true;
    return this._hasFeatureMatching(
      seat,
      f =>
        f.key === 'extra_legroom' ||
        f.key === 'extraLegroom' ||
        f.title === 'Extra legroom' ||
        f.title === 'extra_legroom'
    );
  }

  private _hasExitRow(seat: ISeatData): boolean {
    return this._hasFeatureMatching(seat, f => f.key === 'exitRow' || f.title === 'Exit row');
  }

  private _hasFeatureMatching(seat: ISeatData, predicate: (f: ISeatFeature) => boolean): boolean {
    const lists: Array<ISeatFeature[] | undefined> = [seat.features, seat.additionalProps, seat.measurements];
    for (const list of lists) {
      if (!list) continue;
      for (const feature of list) {
        if (predicate(feature)) return true;
      }
    }
    return false;
  }

  private _isSelectDisabled(seat: ISeatData): boolean {
    if (seat.passenger) return false;
    if (this.isUnavailable(seat)) return true;
    if (this.selectDisabledReason) return this.selectDisabledReason(seat) !== null;
    return !this.isSelectAvailable;
  }
}
