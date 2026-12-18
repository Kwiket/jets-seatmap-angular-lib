import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IDeckData, IColorTheme } from '../../types';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { LOCALES_MAP } from '../../constants';

const BUTTON_SVG = (stroke: string) => `
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" viewBox="0 0 384.97 384.97">
<g><g>
  <path fill="${stroke}" d="M360.909,0H24.061C10.767,0,0,10.767,0,24.061v336.848c0,13.293,10.767,24.061,24.061,24.061h336.848
    c13.281,0,24.061-10.767,24.061-24.061V24.061C384.97,10.767,374.191,0,360.909,0z M360.909,360.909H24.061V24.061h336.848
    V360.909z"/>
  <path fill="${stroke}" d="M59.935,240.666c0,6.785,5.883,12.151,12.56,11.97h239.92
    c10.671,0.289,16.602-12.872,8.927-20.476l-120.291-119.1c-4.74-4.692-12.403-4.523-17.191,0L63.664,232.065
    C61.379,234.242,59.935,237.274,59.935,240.666z M192.461,138.589l91.021,90.119H101.427L192.461,138.589z"/>
</g></g>
</svg>`;

@Component({
  selector: 'sm-jets-deck-selector',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- One toggle for any number of decks, like the React lib: each click
         opens the next deck in a circle. A plain element by default; a
         keyboard-operable switch only with wcag.landmarksAndSkipLink. -->
    @if (decks.length >= 2) {
      @if (switchSemantics) {
        <div
          class="jets-deck-selector jets-deck-selector--switch"
          role="switch"
          tabindex="0"
          [attr.aria-checked]="activeIndex !== 0 ? 'true' : 'false'"
          [attr.aria-label]="switchLabel"
          [style.transform]="iconRotation"
          [style.background]="fillColor"
          [style.height.px]="selectorSize"
          [style.width.px]="selectorSize"
          [style.left]="rightToLeft ? 'auto' : '0'"
          [style.right]="rightToLeft ? '0' : 'auto'"
          (click)="onToggle()"
          (keydown)="onSwitchKeydown($event)"
        >
          <span aria-hidden="true" style="display: contents" [innerHTML]="iconSvg"></span>
        </div>
      } @else {
        <div
          class="jets-deck-selector jets-deck-selector--switch"
          [style.transform]="iconRotation"
          [style.background]="fillColor"
          [style.height.px]="selectorSize"
          [style.width.px]="selectorSize"
          [style.left]="rightToLeft ? 'auto' : '0'"
          [style.right]="rightToLeft ? '0' : 'auto'"
          (click)="onToggle()"
          [innerHTML]="iconSvg"
        ></div>
      }
    }
  `,
  styles: [
    `
      :host {
        display: contents;
      }

      .jets-deck-selector {
        position: absolute;
        padding: 5px;
        margin: 5px;
        border-radius: 3px;
        background-color: rgba(128, 128, 128, 0.5);
        z-index: 1000;
        cursor: pointer;
        line-height: 0;
      }

      /* Visible keyboard focus, like the React lib: a two-tone white + magenta
         ring that stays legible on any seat colour or the deck floor. */
      .jets-deck-selector:focus-visible {
        outline: none;
        box-shadow:
          0 0 0 2px #ffffff,
          0 0 0 5px #d81b60;
      }

      /* Windows High Contrast / forced-colors mode.
         The inline SVG icon uses a parameterised fill that the browser
         strips under forced-colors, leaving an invisible clickable area.
         Render the selector as a ButtonFace/ButtonText box so users can
         still see and operate it. */
      @media (forced-colors: active) {
        .jets-deck-selector {
          forced-color-adjust: none;
          background: ButtonFace !important;
          border: 1px solid ButtonText;
        }

        .jets-deck-selector :is(svg, path) {
          fill: ButtonText !important;
        }
      }
    `,
  ],
})
export class JetsDeckSelectorComponent implements OnChanges {
  @Input() decks: IDeckData[] = [];
  @Input() activeIndex = 0;
  @Input() lang = 'EN';
  @Input() colorTheme?: IColorTheme;
  /** Like the React lib: the selector sits top-right instead of top-left. */
  @Input() rightToLeft = false;
  /**
   * @deprecated No longer used: the selector is one toggle for any number of
   * decks. Kept so existing bindings still compile.
   */
  @Input() deckPanelIdBase = 'jets-deck-panel';
  /**
   * When true (the seat map passes `wcag.landmarksAndSkipLink`), the toggle
   * is a `role="switch"` with a label, a Tab stop and Enter / Space.
   * When false it is a plain clickable element, like the React lib.
   */
  @Input() switchSemantics = false;
  @Output() selectDeck = new EventEmitter<number>();

  iconSvg: SafeHtml = '';

  constructor(private sanitizer: DomSanitizer) {}

  ngOnChanges(): void {
    const stroke = this.colorTheme?.deckSelectorStrokeColor ?? 'rgba(50, 50, 50, 0.5)';
    this.iconSvg = this.sanitizer.bypassSecurityTrustHtml(BUTTON_SVG(stroke));
  }

  get fillColor(): string {
    return this.colorTheme?.deckSelectorFillColor ?? '#fff';
  }

  get selectorSize(): number {
    return (this.colorTheme?.deckSelectorSize as number) ?? 25;
  }

  /** Like the React lib: the icon is turned on any deck but the first. */
  get iconRotation(): string {
    return `rotate(${this.activeIndex !== 0 ? 180 : 0}deg)`;
  }

  // ─── Localisation helpers ────────────────────────────────────────────────
  private get locale(): Record<string, string> {
    return LOCALES_MAP[this.lang] || LOCALES_MAP['EN'] || {};
  }

  /** Label for the switch, like the React lib (locale `switchDeck`). */
  get switchLabel(): string {
    return this.locale['switchDeck'] || 'Switch deck';
  }

  /** Enter / Space toggle the switch (`switchSemantics` only). */
  onSwitchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      this.onToggle();
    }
  }

  onToggle(): void {
    if (this.decks.length < 2) return;
    const next = (this.activeIndex + 1) % this.decks.length;
    this.selectDeck.emit(next);
  }
}
