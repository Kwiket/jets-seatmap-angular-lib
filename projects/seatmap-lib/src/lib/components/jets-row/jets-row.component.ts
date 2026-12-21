import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  Type,
} from '@angular/core';
import { CommonModule, NgComponentOutlet } from '@angular/common';
import { ISeatData, IRowData, IColorTheme } from '../../types';
import { DEFAULT_LANG, ENTITY_STATUS_MAP, ENTITY_TYPE_MAP, LOCALES_MAP } from '../../constants';
import { buildSeatAriaLabel, computeSeatPosition } from '../../utils/a11y';
import { JetsSeatComponent } from '../jets-seat/jets-seat.component';

/** Screen reader name and state of one seat, built when grid semantics are on. */
interface ISeatA11y {
  label: string;
  selected: boolean | null;
  disabled: boolean;
}

@Component({
  selector: 'sm-jets-row',
  standalone: true,
  imports: [CommonModule, NgComponentOutlet, JetsSeatComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    // Grid roles only with config.wcag.gridSemantics (same as the React lib).
    '[attr.role]': "gridSemantics ? 'row' : null",
    '[attr.aria-rowindex]': 'gridSemantics ? (rowIndex ?? null) : null',
    // On the host: a negative margin inside it moves the next rows by the row height at most.
    '[style.margin-top.px]': 'rowMarginTop',
  },
  template: `
    <div class="jets-row" [class.jets-row--has-offset]="row.topOffset != null">
      <div class="jets-row__seats">
        @for (seat of row.seats; track seat.id; let i = $index) {
          @let a11y = seatA11y[i];
          @if (seatOverride) {
            <ng-container
              *ngComponentOutlet="
                seatOverride;
                inputs: {
                  data: seat,
                  colorTheme: colorTheme,
                  showPrice: showPrice,
                  currencyOverride: currencyOverride,
                  scale: scale,
                  ariaLabel: a11y ? a11y.label : ariaLabel,
                  ariaSelected: a11y ? a11y.selected : ariaSelected,
                  ariaDisabled: a11y ? a11y.disabled : ariaDisabled,
                  rovingTabindex: rovingTabindex,
                  colIndex: i + 1,
                  rowIndex: rowIndex,
                  lang: lang,
                }
              "
            />
          } @else {
            <sm-jets-seat
              [data]="seat"
              [colorTheme]="colorTheme"
              [wcagPalette]="wcagPalette"
              [showPrice]="showPrice"
              [currencyOverride]="currencyOverride"
              [scale]="scale"
              [ariaLabel]="a11y ? a11y.label : ariaLabel"
              [ariaSelected]="a11y ? a11y.selected : ariaSelected"
              [ariaDisabled]="a11y ? a11y.disabled : ariaDisabled"
              [rovingTabindex]="rovingTabindex"
              [colIndex]="i + 1"
              [rowIndex]="rowIndex"
              [lang]="lang"
              [gridSemantics]="gridSemantics"
              (seatClick)="seatClick.emit($event)"
              (seatMouseEnter)="seatMouseEnter.emit($event)"
              (seatMouseLeave)="seatMouseLeave.emit($event)"
            />
          }
        }
      </div>
    </div>
  `,
  styles: [
    `
      .jets-row {
        display: flex;
        flex-direction: row;
        align-items: center;
        width: 100%;
      }

      .jets-row__seats {
        display: flex;
        flex-direction: row;
        align-items: center;
        flex: 1;
        justify-content: center;
      }
    `,
  ],
})
export class JetsRowComponent implements OnChanges {
  @Input() row!: IRowData;
  @Input() colorTheme?: IColorTheme;
  /** Forwarded to `JetsSeatComponent` — selects WCAG vs LEGACY palette fallback. */
  @Input() wcagPalette = false;
  @Input() showPrice = false;
  @Input() currencyOverride?: string;
  @Input() prevRowTopOffset?: number;
  @Input() prevRowHeight = 0;
  @Input() scale = 1;
  /** Override component for the seat, propagated from componentOverrides.JetsSeat. */
  @Input() seatOverride?: Type<unknown> | null;

  // ─── A11y pass-throughs (WCAG commit 5) ─────────────────────────────
  // Plumbing for the grid scaffold (commit 6) and roving tabindex (commit 7).
  // The parent map (`jets-seat-map`) wires real values in commit 6; here we
  // simply forward whatever it provides down to the seat.
  @Input() ariaLabel?: string;
  @Input() ariaSelected?: boolean | null;
  @Input() ariaDisabled?: boolean;
  @Input() rovingTabindex?: number;
  /**
   * @deprecated colIndex is computed per-seat from the @for index (1-based) in commit 6.
   * The input is preserved for API stability but no longer flows through to seats.
   */
  @Input() colIndex?: number;
  /** 1-based row index for `aria-rowindex` (commit 6 grid scaffold). */
  @Input() rowIndex?: number;
  /** Language tag forwarded to seat for non-seat aria-labels (commit 6). */
  @Input() lang: string = DEFAULT_LANG;
  /**
   * `config.wcag.gridSemantics`. When true, each real seat gets its own
   * `aria-label`, `aria-selected` and `aria-disabled` (same rules as the React
   * lib); the row-level `ariaLabel` / `ariaSelected` / `ariaDisabled` inputs
   * are then used only for non-seat cells.
   */
  @Input() gridSemantics = false;
  @Output() seatClick = new EventEmitter<{
    seat: ISeatData;
    element: HTMLElement;
    event?: Event;
  }>();
  @Output() seatMouseEnter = new EventEmitter<{
    seat: ISeatData;
    element: HTMLElement;
    event?: Event;
  }>();
  @Output() seatMouseLeave = new EventEmitter<{
    seat: ISeatData;
    element: HTMLElement;
    event?: Event;
  }>();

  /** Per-seat screen reader name and state, by seat index; `null` for non-seat cells or when grid semantics are off. */
  seatA11y: Array<ISeatA11y | null> = [];

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['row'] || changes['lang'] || changes['gridSemantics']) {
      this.seatA11y = this._buildSeatA11y();
    }
  }

  private _buildSeatA11y(): Array<ISeatA11y | null> {
    if (!this.gridSemantics || !this.row) return [];
    const locale = LOCALES_MAP[this.lang] ?? LOCALES_MAP[DEFAULT_LANG] ?? {};
    return this.row.seats.map(seat => {
      if (seat.type !== ENTITY_TYPE_MAP.seat) return null;
      const isSelected =
        seat.status === ENTITY_STATUS_MAP.selected ||
        seat.status === ENTITY_STATUS_MAP.preferred ||
        seat.status === ENTITY_STATUS_MAP.extra;
      const isInteractive = isSelected || seat.status === ENTITY_STATUS_MAP.available;
      return {
        label: buildSeatAriaLabel(seat, computeSeatPosition(seat, this.row), locale),
        selected: isInteractive ? isSelected : null,
        disabled: !isInteractive,
      };
    });
  }

  /**
   * Margin-top that positions this row so its top is at topOffset × scale
   * in the deck's coordinate space. Subtracts the previous row's rendered
   * height so accumulated flow heights don't push rows further down.
   */
  get rowMarginTop(): number | null {
    if (this.row.topOffset == null || this.prevRowTopOffset == null) return null;
    const diff = (this.row.topOffset - this.prevRowTopOffset) * this.scale;
    return Math.round(diff - this.prevRowHeight);
  }
}
