import {
  AfterViewChecked,
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  Output,
  Type,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import { IColorTheme, ISeatData, ISeatFeature, ITooltipData } from '../../types';
import { LOCALES_MAP } from '../../constants';

/**
 * Structured "why is Select disabled" payload, surfaced to AT (3.3.1 Error
 * Identification, 3.3.3 Error Suggestion) and to host code that wants to
 * react programmatically (e.g. analytics on blocked attempts).
 *
 * - `disabled: false` — Select is actionable. `reason` and `message` are absent.
 * - `disabled: true, reason: 'noPassengerLeft'` — host has no `nextPassenger`
 *   to assign (or `isSelectAvailable` is false for the broader "nothing to
 *   put here" cases).
 * - `disabled: true, reason: 'passengerTypeRestricted'` — `seat.passengerTypes`
 *   excludes `nextPassenger.passengerType` (e.g. infant on an exit row).
 * - `disabled: true, reason: 'other'` — disabled for an unclassified reason.
 */
export interface ISelectDisabledReason {
  disabled: boolean;
  reason?: 'noPassengerLeft' | 'passengerTypeRestricted' | 'other';
  /** Localised, ready-to-display human-readable explanation. */
  message?: string;
}

/** Counter for per-instance unique DOM ids — avoids `Math.random()` so it's SSR-deterministic. */
let _selectReasonUid = 0;
/**
 * Separate counter for the dialog-related ids (header label / amenities or
 * dimensions description target). Kept distinct from `_selectReasonUid` so
 * the two streams of ids stay independently monotonic and easy to reason
 * about in DOM dumps. Same module-scope pattern as `nextSeatMapInstanceId`.
 */
let _tooltipDialogUid = 0;

@Component({
  selector: 'sm-jets-tooltip',
  standalone: true,
  imports: [CommonModule, NgComponentOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (viewOverride) {
      <ng-container
        *ngComponentOutlet="
          viewOverride;
          inputs: {
            data: data,
            isSelectAvailable: isSelectAvailable,
            showActions: showActions,
            showPrice: showPrice,
            colorTheme: colorTheme,
            sidePanel: sidePanel,
            rightToLeft: rightToLeft,
            hiddenSeatFeatures: hiddenSeatFeatures,
          }
        "
      />
    } @else {
      <div
        class="jets-tooltip"
        [class.jets-tooltip--below]="!sidePanel && data.openBelow && !data.horizontal"
        [class.jets-tooltip--side-panel]="sidePanel"
        [class.jets-tooltip--horizontal]="data.horizontal"
        [class.jets-tooltip--hover]="!showActions && !sidePanel"
        [attr.role]="sidePanel ? 'region' : dialogMode ? 'dialog' : null"
        [attr.aria-modal]="!sidePanel && dialogMode ? 'false' : null"
        [attr.aria-label]="!sidePanel && dialogMode ? dialogLabel : null"
        [attr.aria-labelledby]="sidePanel ? headerTitleId : null"
        [attr.aria-describedby]="sidePanel && describedById ? describedById : null"
        (keydown)="dialogMode ? onDialogKeydown($event) : null"
        [style.top.px]="sidePanel ? null : data.top"
        [style.left.px]="data.horizontal ? data.left : null"
        [style.max-width.px]="data.horizontal && data.mapHeight ? data.mapHeight * 1.5 : null"
        [style.--arrow-left]="sidePanel ? null : data.left + 'px'"
        [style.font-family]="colorTheme?.fontFamily || null"
        [style.--tooltip-bg]="colorTheme?.tooltipBackgroundColor || null"
        [style.--tooltip-border]="colorTheme?.tooltipBorderColor || null"
        [style.--tooltip-font]="colorTheme?.tooltipFontColor || null"
        [style.--tooltip-header]="colorTheme?.tooltipHeaderColor || null"
        [style.--tooltip-icon]="colorTheme?.tooltipIconColor || null"
        [style.--tooltip-icon-border]="colorTheme?.tooltipIconBorderColor || null"
        [style.--tooltip-icon-bg]="colorTheme?.tooltipIconBackgroundColor || null"
      >
        <div class="jets-tooltip--body">
          <div class="jets-tooltip--content">
            <!-- Header -->
            <div class="jets-tooltip--header" [style.direction]="textDirection">
              <div class="jets-tooltip--header-title">
                <span [id]="headerTitleId"
                  >{{ data.seat.name || data.seat.rowName || getClassType() }} {{ data.seat.number }}</span
                >
                @if (hostPrice) {
                  <span class="jets-tooltip--header-price">{{ hostPrice }}</span>
                } @else if (hasNumericPrice() && getNumericPrice() > 0) {
                  <span class="jets-tooltip--header-price"
                    >{{ resolvedCurrency }}{{ currencySeparator }}{{ getNumericPrice() }}</span
                  >
                } @else if (getNumericPrice() === 0) {
                  <span class="jets-tooltip--header-price">Free</span>
                }
              </div>
              @if (passengerLine) {
                <div class="jets-tooltip--header-passenger">
                  {{ passengerLine }}
                </div>
              }
            </div>

            <!-- Amenities list -->
            @if (amenities.length) {
              <div class="jets-tooltip--amenities" [id]="amenitiesId" [style.direction]="textDirection">
                @for (amenity of amenities; track amenity.uniqId || amenity.key) {
                  <div
                    class="jets-tooltip--amenity"
                    [class.jets-tooltip--amenity-negative]="amenity.title === null"
                    [class]="amenity.cssClass || ''"
                  >
                    @if (isTitleShown(amenity)) {
                      <span class="jets-tooltip--amenity-title">{{ amenity.title }}</span>
                    } @else {
                      <span
                        class="jets-tooltip--amenity-icon"
                        [class]="amenity.cssClass ? amenity.cssClass + '-icon' : ''"
                        aria-hidden="true"
                        [innerHTML]="safeSvg(amenity.icon)"
                      ></span>
                    }
                    <span
                      class="jets-tooltip--amenity-text"
                      [class]="amenity.cssClass ? amenity.cssClass + '-label' : ''"
                      >{{ amenityText(amenity) }}</span
                    >
                  </div>
                }
              </div>
            }

            <!-- Seat dimensions (pitch / width / recline) -->
            @if (dimensions.length) {
              <div class="jets-tooltip--dimensions" [id]="dimensionsId">
                @for (dim of dimensions; track dim.uniqId || dim.key) {
                  <div class="jets-tooltip--dimension">
                    <div class="jets-tooltip--dim-icon" aria-hidden="true" [innerHTML]="safeSvg(dim.icon)"></div>
                    <div class="jets-tooltip--dim-label">{{ dim.title }}</div>
                    <div class="jets-tooltip--dim-value">{{ dim.value }}</div>
                  </div>
                }
              </div>
            }
          </div>

          <!-- Action buttons -->
          @if (showActions) {
            <div class="jets-tooltip--btns-block">
              <button
                class="jets-btn jets-tooltip--btn jets-cancel-btn"
                [style.color]="colorTheme?.tooltipCancelButtonTextColor || ''"
                [style.background-color]="colorTheme?.tooltipCancelButtonBackgroundColor || ''"
                (click)="close.emit()"
              >
                {{ locale['cancel'] }}
              </button>

              @if (data.seat.passenger) {
                <button
                  class="jets-btn jets-tooltip--btn jets-select-btn"
                  [style.color]="colorTheme?.tooltipSelectButtonTextColor || ''"
                  [style.background-color]="colorTheme?.tooltipSelectButtonBackgroundColor || ''"
                  [disabled]="!!data.seat.passenger.readOnly"
                  (click)="unselect.emit(data.seat)"
                >
                  {{ locale['unselect'] }}
                </button>
              } @else {
                @let _reason = getSelectDisabledReason();
                <button
                  class="jets-btn jets-tooltip--btn jets-select-btn"
                  [class.jets-select-btn--aria-disabled]="_reason.disabled"
                  [style.color]="colorTheme?.tooltipSelectButtonTextColor || ''"
                  [style.background-color]="colorTheme?.tooltipSelectButtonBackgroundColor || ''"
                  [attr.aria-disabled]="_reason.disabled ? 'true' : null"
                  [attr.aria-describedby]="
                    showSelectRestrictionReason && _reason.disabled && _reason.message ? selectReasonId : null
                  "
                  (click)="onSelectClick(_reason)"
                >
                  {{ locale['select'] }}
                </button>
              }
            </div>
            @let _bottomReason = data.seat.passenger ? null : getSelectDisabledReason();
            @if (showSelectRestrictionReason && _bottomReason && _bottomReason.disabled && _bottomReason.message) {
              <p class="jets-tooltip--select-reason" [id]="selectReasonId" [style.direction]="textDirection">
                {{ _bottomReason.message }}
              </p>
            }
          }
        </div>
      </div>
    }
  `,
  styleUrls: ['./jets-tooltip.component.scss'],
})
export class JetsTooltipComponent implements AfterViewInit, AfterViewChecked {
  private sanitizer = inject(DomSanitizer);
  private host: ElementRef<HTMLElement> = inject(ElementRef);

  /**
   * Optional override for the tooltip view (presentational layer). When provided,
   * the override component receives `data`, `isSelectAvailable`, `showActions`,
   * `showPrice`, `colorTheme`, `sidePanel` as inputs. Mirrors React's
   * componentOverrides.JetsTooltipView.
   */
  @Input() viewOverride?: Type<unknown> | null;

  @Input() data!: ITooltipData;
  @Input() isSelectAvailable = false;
  @Input() showPrice = false;
  @Input() colorTheme?: IColorTheme;
  @Input() sidePanel = false;
  @Input() showActions = true;
  @Input() rightToLeft = false;
  /**
   * Global currency override (from `config.currencySign`). When set, the
   * tooltip header shows this string instead of the per-seat `data.seat.currency`,
   * mirroring the behaviour of the per-seat price pill.
   */
  @Input() currencyOverride?: string;
  /**
   * WCAG opt-in: render a visible explanation line under a disabled Select
   * button (e.g. "The seat is only for: adults") and wire it to the button
   * via `aria-describedby`. Default `false` keeps the pre-WCAG silent-disabled
   * behaviour. The parent component flips this via `config.wcag.visibleRestrictionReason`.
   */
  @Input() showSelectRestrictionReason = false;
  /**
   * WCAG opt-in: render the (non-sidePanel) tooltip with the full dialog
   * contract, like the React lib — `role="dialog"`, `aria-modal="false"` and
   * `aria-label` (the seat title) on the wrapper, focus on the last enabled
   * button, Arrow / Home / End move between the enabled buttons. The parent
   * flips this via `config.wcag.tooltipDialog`.
   *
   * Escape is not handled here: it bubbles to the seat map, which closes the
   * tooltip only with `config.wcag.keyboardNavigation` (same as the React lib).
   * Sidepanel mode is unaffected - it always carries `role="region"`.
   */
  @Input() dialogMode = false;

  /** Config-level override wins over per-seat currency; falls back to the seat's own currency. */
  get resolvedCurrency(): string {
    if (this.currencyOverride != null && this.currencyOverride !== '') {
      return this.currencyOverride;
    }
    return this.data?.seat?.currency ?? '';
  }

  /**
   * Header price like the React lib: "<currency> <price>", always with a space
   * ("USD 29", "€ 29"). No currency: the number only.
   */
  get currencySeparator(): string {
    return this.resolvedCurrency ? ' ' : '';
  }

  /**
   * Feature keys (e.g. 'nearGalley', 'audioVideo') to omit from the tooltip's
   * amenities/dimensions lists. Mirrors React's `params.hiddenSeatFeatures`.
   */
  @Input() hiddenSeatFeatures: string[] = [];
  @Output() select = new EventEmitter<ISeatData>();
  @Output() unselect = new EventEmitter<ISeatData>();
  @Output() close = new EventEmitter<void>();
  /**
   * Fired when the user clicks the Select button while it is disabled (the
   * disabled state is rendered via `aria-disabled` so the click event still
   * reaches us — native `disabled` would swallow it). Host code (the seat
   * map's LiveAnnouncer, commit 9) consumes this to announce the reason via
   * a polite live-region so AT users hear *why* nothing happened.
   */
  @Output() selectAttemptBlocked = new EventEmitter<{
    seat: ISeatData;
    reason: NonNullable<ISelectDisabledReason['reason']>;
    message: string;
  }>();

  /** Stable per-instance id so multiple tooltips on a page don't collide. */
  readonly selectReasonId = `jets-tooltip-select-reason-${++_selectReasonUid}`;

  // ─── Dialog ARIA ids (commit 11) ───────────────────────────────────────
  // The non-sidePanel branch renders as `role="dialog"` (non-modal — see the
  // Decisions log entry 2026-06-04: the map is not overlaid, click-outside
  // closes the tooltip, so `aria-modal="true"` would lie about the contract).
  // The sidePanel branch is rendered inline in the page and uses `role="region"`
  // with the same `aria-labelledby` so AT users get a navigable landmark.
  /** Id of the visible seat label inside the header — target of `aria-labelledby`. */
  readonly _dialogUid = ++_tooltipDialogUid;
  readonly headerTitleId = `jets-tooltip-title-${this._dialogUid}`;
  readonly amenitiesId = `jets-tooltip-amenities-${this._dialogUid}`;
  readonly dimensionsId = `jets-tooltip-dimensions-${this._dialogUid}`;

  /**
   * `aria-describedby` target chosen from whichever descriptive block is
   * actually rendered. Prefers amenities (richer content) and falls back to
   * dimensions; returns `null` when neither is present so we don't dangle a
   * pointer to a missing id (some screen readers warn about that).
   */
  get describedById(): string | null {
    if (this.amenities.length) return this.amenitiesId;
    if (this.dimensions.length) return this.dimensionsId;
    return null;
  }

  /** Dialog name: the header title text without the price, like the React lib. */
  get dialogLabel(): string | null {
    const seat = this.data?.seat;
    const title = `${seat?.name || seat?.rowName || this.getClassType()} ${seat?.number ?? ''}`.trim();
    return title || null;
  }

  get locale(): Record<string, string> {
    return LOCALES_MAP[this.data?.lang] || LOCALES_MAP['EN'];
  }

  get textDirection(): 'rtl' | 'ltr' {
    return this.rightToLeft ? 'rtl' : 'ltr';
  }

  /** Seat dimensions (pitch, width, recline) — comes pre-split from the preparer. */
  get dimensions(): ISeatFeature[] {
    // React parity (TooltipGlobal.js:249): `hiddenSeatFeatures` hides features only, never measurements.
    return this.data.seat.measurements || [];
  }

  /**
   * Cap on the combined `features + additionalProps` list rendered in the
   * tooltip. Mirrors React's `DEFAULT_FEATURES_RENDER_LIMIT`
   * (`jets-seatmap-react-lib-pub/src/common/constants.js:123`).
   */
  private static readonly FEATURES_RENDER_LIMIT = 12;

  /**
   * Passenger types eligible to be rendered as a seat-restriction line
   * ("The seat is only for: …"). Mirrors React's `DEFAULT_SEAT_PASSENGER_TYPES`
   * (`jets-seatmap-react-lib-pub/src/common/constants.js:121`) and
   * `TooltipGlobal.js#restrictionsLabel`.
   */
  private static readonly DEFAULT_PASSENGER_TYPES = ['ADT', 'CHD', 'INF'];

  /**
   * Seat-restriction line shown under the header when the seat is reserved
   * for a subset of `DEFAULT_PASSENGER_TYPES` (e.g. "The seat is only for:
   * adults"). Empty when all default types are allowed or none of the seat's
   * `passengerTypes` overlap with them. React parity: `TooltipGlobal.js:147-154`.
   * The slot is shared with `data.seat.passenger.passengerLabel` — when a
   * passenger is assigned, the label wins (React `passengerLabel || restrictionsLabel`).
   */
  /**
   * React parity (TooltipGlobal.js:235-238, 275): for a held seat the
   * passenger's label, else "Passenger <id>" (localized); for a free seat the
   * restriction text.
   */
  get passengerLine(): string {
    const passenger = this.data?.seat?.passenger;
    if (passenger) return passenger.passengerLabel || `${this.locale['passenger']} ${passenger.id}`;
    return this.restrictionsLabel;
  }

  /**
   * React parity (service.js:150): a price the host passes in
   * `passenger.seat.price` is shown as is in the header of the held seat.
   * The "<currency> 0" the map itself sends for a seat without a price is not shown.
   */
  get hostPrice(): string | number | undefined {
    const seat = this.data?.seat;
    const held = seat?.passenger?.seat;
    if (seat?.price == null && held?.priceValue === 0 && held.price === `${held.currency} 0`) return undefined;
    return held?.price || undefined;
  }

  get restrictionsLabel(): string {
    const passengerTypes = this.data?.seat?.passengerTypes;
    if (!passengerTypes?.length) return '';
    const allowed = JetsTooltipComponent.DEFAULT_PASSENGER_TYPES;
    const filtered = passengerTypes.filter(t => allowed.includes(t));
    if (filtered.length >= allowed.length) return '';
    const typeStrings = filtered.map(t => this.locale[t] || t);
    return `${this.locale['seatRestrictions']}: ${typeStrings.join(', ')}`;
  }

  /**
   * Amenities (audioVideo, power, wifi, nearGalley, …) — comes pre-split from
   * the preparer. Integrator-defined `availability.additionalProps` are
   * appended after the API amenities, matching React's
   * `TooltipGlobal.js#finalListOfFeatures`. `hiddenSeatFeatures` filters API
   * features only — React does not apply it to additionalProps either.
   */
  get amenities(): ISeatFeature[] {
    const features = (this.data.seat.features ?? []).filter(f => !this.isFeatureHidden(f));
    const additional = this.data.seat.additionalProps ?? [];
    return [...features, ...additional].slice(0, JetsTooltipComponent.FEATURES_RENDER_LIMIT);
  }

  private isFeatureHidden(f: ISeatFeature): boolean {
    return !!f.key && this.hiddenSeatFeatures.includes(f.key);
  }

  /**
   * React parity: when the API ships a free-form `summary` for a flight-level
   * amenity (entertainment, wifi, power), that backend-localized text wins
   * over the built-in locale title. Falls back to `title` only when `value`
   * is boolean/numeric/null/empty — covers seat-level features whose `value`
   * is a bare `true` flag with no API summary attached.
   * Reference: jets-seatmap-react-lib-pub/src/components/TooltipGlobal/TooltipGlobal.view.js:89
   * (the React view renders `{value}` directly; we add the title fallback so
   * the boolean-flag case still shows a readable label instead of empty text.)
   */
  amenityText(amenity: ISeatFeature): string | null {
    const v = amenity.value;
    if (typeof v === 'string' && v.length > 0) return v;
    if (typeof v === 'number') return String(v);
    return amenity.title ?? null;
  }

  /** React parity (TooltipGlobal.view.js): a text feature without an icon has its title in the place of the icon. */
  isTitleShown({ icon, title, value }: ISeatFeature): boolean {
    return !icon && !!title && typeof value === 'string' && value.length > 0;
  }

  /**
   * `ISeatData.price` is loose-typed (`number | string`) because the public
   * emit payload replaces it with a formatted string. Internally — inside the
   * built-in tooltip — only the numeric form is meaningful.
   */
  hasNumericPrice(): boolean {
    return typeof this.data?.seat?.price === 'number';
  }
  getNumericPrice(): number {
    const p = this.data?.seat?.price;
    return typeof p === 'number' ? p : NaN;
  }

  /** `icon` field already holds a full SVG string — wrap it for `[innerHTML]`. */
  safeSvg(svg: string | undefined): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg ?? '');
  }

  getClassType(): string {
    if (!this.data?.seat) return '';
    return this.data.seat.classType || 'Seat';
  }

  /**
   * Boolean facade preserved for backwards compatibility: existing templates
   * and `componentOverrides.JetsTooltip` consumers may still call this from
   * their overrides as `[disabled]="isSelectDisabled()"`. New code (and our
   * own template) reads `getSelectDisabledReason()` for the structured shape.
   */
  isSelectDisabled(): boolean {
    return this.getSelectDisabledReason().disabled;
  }

  /**
   * Structured "why disabled" — see {@link ISelectDisabledReason}. Used by
   * the template to render a visible reason under the Select button and to
   * tie it via `aria-describedby` (WCAG 3.3.1 / 3.3.3).
   */
  getSelectDisabledReason(): ISelectDisabledReason {
    const seat = this.data?.seat;
    const nextPassenger = this.data?.nextPassenger;

    // Passenger-type restriction takes priority: even if isSelectAvailable
    // happens to be false alongside, the actionable explanation for the user
    // is "wrong passenger type", not "queue empty".
    if (
      nextPassenger?.passengerType &&
      seat?.passengerTypes?.length &&
      !seat.passengerTypes.includes(nextPassenger.passengerType)
    ) {
      return {
        disabled: true,
        reason: 'passengerTypeRestricted',
        message: this.buildRestrictedPassengerTypeMessage(seat.passengerTypes),
      };
    }

    if (!this.isSelectAvailable) {
      return {
        disabled: true,
        reason: 'noPassengerLeft',
        message: this.buildNoPassengerLeftMessage(),
      };
    }

    return { disabled: false };
  }

  /**
   * Click handler for the Select button. Because the button is rendered with
   * `aria-disabled` (not native `disabled`) so AT can still focus it and the
   * click event still fires, we gate the actual `select.emit()` here and, on
   * a blocked click, emit `selectAttemptBlocked` for the host's LiveAnnouncer.
   */
  onSelectClick(reason: ISelectDisabledReason): void {
    if (reason.disabled) {
      if (reason.reason && reason.message) {
        this.selectAttemptBlocked.emit({
          seat: this.data.seat,
          reason: reason.reason,
          message: reason.message,
        });
      }
      return;
    }
    this.select.emit(this.data.seat);
  }

  /**
   * React parity (`SeatMap.js` `getSelectDisabledReason`): "<seatRestrictions>: <the seat's
   * passenger types, localized>", e.g. "The seat is only for: children, infants". No known
   * type left: no text.
   */
  private buildRestrictedPassengerTypeMessage(passengerTypes: string[]): string {
    const allowed = JetsTooltipComponent.DEFAULT_PASSENGER_TYPES;
    const typeStrings = passengerTypes.filter(t => allowed.includes(t)).map(t => this.locale[t] || t);
    if (!typeStrings.length) return '';
    return `${this.locale['seatRestrictions']}: ${typeStrings.join(', ')}`;
  }

  /** React parity: the locale `noPassengerToSelect` text. */
  private buildNoPassengerLeftMessage(): string {
    return this.locale['noPassengerToSelect'];
  }

  /** Data and size of the last horizontal placement: place again only when one of them changes. */
  private _placed: { data: ITooltipData; width: number; height: number } | null = null;

  /**
   * Horizontal layout: place the tooltip beside the seat, like the React lib.
   * It needs its own rendered size, so it runs after the view is checked and
   * writes the position straight to the element (no second change detection,
   * no visible jump). Right of the seat by default; left of the seat when the
   * seat is in the right half (`preferLeft`) and the tooltip fits there. Top:
   * 2.5% of the map height, moved down only as far as needed to keep the
   * tooltip's bottom 16px below the seat top. The arrow points at the seat.
   */
  ngAfterViewChecked(): void {
    const data = this.data;
    if (!data?.horizontal || !data.seatBox || this.sidePanel || this.viewOverride) return;
    const tip = this.host.nativeElement.querySelector<HTMLElement>('.jets-tooltip');
    if (!tip) return;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const placed = this._placed;
    if (placed && placed.data === data && placed.width === width && placed.height === height) return;
    this._placed = { data, width, height };

    const seat = data.seatBox;
    const margin = (data.mapHeight ?? 0) * 0.025;
    const toLeft = !!data.preferLeft && width < seat.left;
    const left = toLeft ? seat.left - width - 8 : seat.right;
    const top = margin + Math.max(0, seat.top + 16 - height);
    const arrowTop = Math.min(Math.max((seat.top + seat.bottom) / 2 - top, 16), Math.max(height - 16, 16));

    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tip.style.setProperty('--arrow-top', `${arrowTop}px`);
    tip.classList.toggle('jets-tooltip--to-left', toLeft);
  }

  /**
   * On view init, drop keyboard focus on the primary action button so
   * keyboard / AT users land directly on the most likely next action
   * (WCAG 2.4.3 Focus Order). Skipped in `sidePanel` mode — that branch
   * is an inline page region, not a dialog, so auto-focus would steal
   * the cursor mid-scroll. `setTimeout(0)` defers past the current change
   * detection tick so the button is actually painted; `preventScroll`
   * stops the page from jumping when the tooltip is below the fold.
   */
  ngAfterViewInit(): void {
    if (this.sidePanel) return;
    // Auto-focus the primary action is the dialog-contract behaviour. Without
    // the flag the tooltip stays where it is and the user keeps focus on
    // the seat they hovered/clicked — pre-WCAG parity.
    if (!this.dialogMode) return;
    setTimeout(() => {
      try {
        // Like the React lib: focus the last enabled button (Select /
        // Unselect; Cancel when Select is blocked or read-only). With no
        // buttons at all focus stays on the trigger seat; Escape still closes.
        const btns = this._focusableButtons();
        btns[btns.length - 1]?.focus({ preventScroll: true });
      } catch {
        /* no-op: jsdom and old browsers may throw on focus options */
      }
    }, 0);
  }

  /**
   * Enabled action buttons, in DOM order (Cancel, Select / Unselect). A
   * blocked Select (`aria-disabled`) counts as disabled here, like the native
   * `disabled` Select of the React lib. Drives the auto-focus and key roving.
   */
  private _focusableButtons(): HTMLButtonElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLButtonElement>(
        '.jets-tooltip--btns-block button:not([disabled]):not([aria-disabled="true"])'
      )
    );
  }

  /**
   * Key roving between the dialog's enabled buttons, like the React lib:
   * ArrowRight / ArrowDown next, ArrowLeft / ArrowUp previous (wrapping),
   * Home first, End last. The tooltip lives inside the seat-grid container,
   * so `stopPropagation` keeps these keys from moving seat focus, and
   * `preventDefault` stops the page from scrolling. Tab still works natively.
   */
  onDialogKeydown(event: KeyboardEvent): void {
    if (!this.dialogMode) return;
    const btns = this._focusableButtons();
    if (btns.length === 0) return;
    const active = (typeof document !== 'undefined' ? document.activeElement : null) as HTMLButtonElement | null;
    const current = Math.max(active ? btns.indexOf(active) : -1, 0);
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (current + 1) % btns.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (current - 1 + btns.length) % btns.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = btns.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    btns[next].focus({ preventScroll: true });
  }
}
