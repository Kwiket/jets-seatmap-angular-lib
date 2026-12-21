import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Component, Input } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { JetsRowComponent } from './jets-row.component';
import { IRowData, ISeatData } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

function makeSeat(overrides: Partial<ISeatData> = {}): ISeatData {
  return {
    id: 'seat-0',
    letter: 'A',
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number: '1A',
    color: '#4CAF50',
    seatIconType: 0,
    ...overrides,
  };
}

function makeRow(seats?: ISeatData[]): IRowData {
  return {
    id: 'row-0',
    seats: seats ?? [makeSeat()],
  };
}

describe('JetsRowComponent', () => {
  let fixture: ComponentFixture<JetsRowComponent>;
  let component: JetsRowComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsRowComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsRowComponent);
    component = fixture.componentInstance;
    component.row = makeRow();
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render the seat container element', () => {
    fixture.detectChanges();
    const root = (fixture.nativeElement as HTMLElement).querySelector('.jets-row');
    expect(root).toBeTruthy();
  });

  it('should render an sm-jets-seat per seat when no seatOverride is set', () => {
    component.row = makeRow([makeSeat({ id: 'a', number: '1A' }), makeSeat({ id: 'b', number: '1B' })]);
    fixture.detectChanges();
    const seats = (fixture.nativeElement as HTMLElement).querySelectorAll('sm-jets-seat');
    expect(seats.length).toBe(2);
  });

  it('should re-emit seatClick from the inner seat', () => {
    const spy = vi.fn();
    component.seatClick.subscribe(spy);

    const payload = { seat: makeSeat(), element: document.createElement('div'), event: new MouseEvent('click') };
    component.seatClick.emit(payload);

    expect(spy).toHaveBeenCalledWith(payload);
  });

  it('should re-emit seatMouseEnter and seatMouseLeave', () => {
    const enterSpy = vi.fn();
    const leaveSpy = vi.fn();
    component.seatMouseEnter.subscribe(enterSpy);
    component.seatMouseLeave.subscribe(leaveSpy);

    const payload = { seat: makeSeat(), element: document.createElement('div') };
    component.seatMouseEnter.emit(payload);
    component.seatMouseLeave.emit(payload);

    expect(enterSpy).toHaveBeenCalledWith(payload);
    expect(leaveSpy).toHaveBeenCalledWith(payload);
  });

  describe('vertical position', () => {
    /** Margin of the row host at scale 0.5. */
    function hostMargin(topOffset?: number): string {
      component.row = { ...makeRow(), topOffset };
      component.scale = 0.5;
      component.prevRowTopOffset = 0;
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).style.marginTop;
    }

    it('should move a first row with a negative offset up', () => {
      expect(hostMargin(-112)).toBe('-56px');
    });

    it('should not move a first row at 0', () => {
      expect(hostMargin(0)).toBe('0px');
    });

    it('should set no margin without an offset', () => {
      expect(hostMargin()).toBe('');
    });
  });

  describe('ARIA row host (commit 6)', () => {
    // These attributes exist only with config.wcag.gridSemantics on.
    beforeEach(() => {
      component.gridSemantics = true;
    });

    it('should set no role or aria-rowindex with grid semantics off', () => {
      component.gridSemantics = false;
      component.rowIndex = 7;
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.hasAttribute('role')).toBe(false);
      expect(host.hasAttribute('aria-rowindex')).toBe(false);
    });

    it('should set role="row" on the host element', () => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).getAttribute('role')).toBe('row');
    });

    it('should reflect rowIndex via aria-rowindex', () => {
      component.rowIndex = 7;
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).getAttribute('aria-rowindex')).toBe('7');
    });

    it('should omit aria-rowindex when rowIndex is undefined', () => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).hasAttribute('aria-rowindex')).toBe(false);
    });

    it('should pass per-seat colIndex (1-based) from the @for index', () => {
      component.row = makeRow([
        makeSeat({ id: 'a', number: '1A' }),
        makeSeat({ id: 'b', number: '1B' }),
        makeSeat({ id: 'c', number: '1C' }),
      ]);
      fixture.detectChanges();
      const seats = (fixture.nativeElement as HTMLElement).querySelectorAll('sm-jets-seat');
      // Each seat's inner button receives aria-colindex; commit 5 binds it via [attr.aria-colindex].
      const btn0 = seats[0].querySelector('button');
      const btn1 = seats[1].querySelector('button');
      const btn2 = seats[2].querySelector('button');
      expect(btn0?.getAttribute('aria-colindex')).toBe('1');
      expect(btn1?.getAttribute('aria-colindex')).toBe('2');
      expect(btn2?.getAttribute('aria-colindex')).toBe('3');
    });
  });

  describe('seat screen reader name and state', () => {
    function aisle(id: string): ISeatData {
      return { id, letter: '', type: ENTITY_TYPE_MAP.aisle, status: ENTITY_STATUS_MAP.unavailable, size: 20 };
    }

    function render(seats: ISeatData[], gridSemantics = true, lang = 'EN'): HTMLButtonElement[] {
      fixture.componentRef.setInput('row', makeRow(seats));
      fixture.componentRef.setInput('gridSemantics', gridSemantics);
      fixture.componentRef.setInput('lang', lang);
      fixture.detectChanges();
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('sm-jets-seat button'));
    }

    const row3 = () => [
      makeSeat({ id: 'a', number: '1A', letter: 'A', price: 25, currency: '$' }),
      makeSeat({ id: 'b', number: '1B', letter: 'B' }),
      makeSeat({ id: 'c', number: '1C', letter: 'C' }),
      aisle('x'),
      makeSeat({ id: 'd', number: '1D', letter: 'D' }),
      makeSeat({ id: 'e', number: '1E', letter: 'E' }),
    ];

    it('labels available seats with position and price (EN)', () => {
      const btns = render(row3());
      expect(btns.map(b => b.getAttribute('aria-label'))).toEqual([
        '1A, window, available, $25',
        '1B, middle, available',
        '1C, aisle, available',
        '1D, aisle, available',
        '1E, window, available',
      ]);
      expect(btns.every(b => b.getAttribute('aria-selected') === 'false')).toBe(true);
      expect(btns.some(b => b.hasAttribute('aria-disabled'))).toBe(false);
    });

    it('labels a selected seat with its passenger and sets aria-selected', () => {
      const [btn] = render([
        makeSeat({ status: ENTITY_STATUS_MAP.selected, passenger: { id: 'p1', passengerLabel: 'John Doe' } }),
      ]);
      expect(btn.getAttribute('aria-label')).toBe('1A, window, selected for John Doe');
      expect(btn.getAttribute('aria-selected')).toBe('true');
    });

    it('uses "selected" without a passenger', () => {
      const [btn] = render([makeSeat({ status: ENTITY_STATUS_MAP.selected })]);
      expect(btn.getAttribute('aria-label')).toBe('1A, window, selected');
      expect(btn.getAttribute('aria-selected')).toBe('true');
    });

    it('marks unavailable and disabled seats as aria-disabled without aria-selected', () => {
      const btns = render([
        makeSeat({ id: 'a', status: ENTITY_STATUS_MAP.unavailable }),
        makeSeat({ id: 'b', number: '1B', status: ENTITY_STATUS_MAP.disabled }),
      ]);
      expect(btns[0].getAttribute('aria-label')).toBe('1A, window, unavailable');
      expect(btns[1].getAttribute('aria-label')).toBe('1B, window, unavailable');
      for (const b of btns) {
        expect(b.getAttribute('aria-disabled')).toBe('true');
        expect(b.hasAttribute('aria-selected')).toBe(false);
      }
    });

    it('names the passenger-type restriction and the exit row', () => {
      const [btn] = render([makeSeat({ passengerTypes: ['INF'], features: [{ key: 'exitRow', title: 'Exit row' }] })]);
      expect(btn.getAttribute('aria-label')).toBe('1A, window, exit row, not available for infants');
    });

    it('names extra legroom for an extra seat', () => {
      const [btn] = render([makeSeat({ status: ENTITY_STATUS_MAP.extra })]);
      expect(btn.getAttribute('aria-label')).toBe('1A, window, extra legroom, selected');
      expect(btn.getAttribute('aria-selected')).toBe('true');
    });

    it('uses the config language (DE)', () => {
      const btns = render(
        [
          makeSeat({ id: 'a', number: '1A' }),
          makeSeat({ id: 'b', number: '1B', status: ENTITY_STATUS_MAP.unavailable }),
          makeSeat({ id: 'c', number: '1C', passengerTypes: ['INF'] }),
        ],
        true,
        'DE'
      );
      expect(btns.map(b => b.getAttribute('aria-label'))).toEqual([
        '1A, Fenster, verfügbar',
        '1B, Mitte, nicht verfügbar',
        '1C, Fenster, nicht verfügbar für Kleinkinder',
      ]);
    });

    it('sets no seat label or state when grid semantics are off', () => {
      const btns = render(row3(), false);
      for (const b of btns) {
        expect(b.hasAttribute('aria-label')).toBe(false);
        expect(b.hasAttribute('aria-selected')).toBe(false);
        expect(b.hasAttribute('aria-disabled')).toBe(false);
      }
    });

    it('updates the label and state when the row data changes', () => {
      let [btn] = render([makeSeat()]);
      expect(btn.getAttribute('aria-selected')).toBe('false');
      [btn] = render([
        makeSeat({ status: ENTITY_STATUS_MAP.selected, passenger: { id: 'p1', passengerLabel: 'Ann' } }),
      ]);
      expect(btn.getAttribute('aria-label')).toBe('1A, window, selected for Ann');
      expect(btn.getAttribute('aria-selected')).toBe('true');
    });

    it('passes the same values to a custom seat', () => {
      @Component({ selector: 'test-custom-seat', standalone: true, template: '' })
      class CustomSeatComponent {
        @Input() data?: ISeatData;
        @Input() colorTheme?: unknown;
        @Input() showPrice?: boolean;
        @Input() currencyOverride?: string;
        @Input() scale?: number;
        @Input() ariaLabel?: string;
        @Input() ariaSelected?: boolean | null;
        @Input() ariaDisabled?: boolean;
        @Input() rovingTabindex?: number;
        @Input() colIndex?: number;
        @Input() rowIndex?: number;
        @Input() lang?: string;
      }
      fixture.componentRef.setInput('seatOverride', CustomSeatComponent);
      render([makeSeat({ id: 'a' }), makeSeat({ id: 'b', number: '1B', status: ENTITY_STATUS_MAP.unavailable })]);
      const custom = fixture.debugElement
        .queryAll(By.directive(CustomSeatComponent))
        .map(d => d.componentInstance as CustomSeatComponent);
      expect(custom.map(c => [c.ariaLabel, c.ariaSelected, c.ariaDisabled])).toEqual([
        ['1A, window, available', false, false],
        ['1B, window, unavailable', null, true],
      ]);
    });
  });
});
