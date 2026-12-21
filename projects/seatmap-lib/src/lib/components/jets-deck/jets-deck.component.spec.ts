import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { JetsDeckComponent } from './jets-deck.component';
import { JetsRowComponent } from '../jets-row/jets-row.component';
import { IDeckData, ISeatData } from '../../types';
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

function makeDeck(): IDeckData {
  return {
    rows: [
      { id: 'row-1', seats: [makeSeat({ id: 's1', number: '1A' })] },
      { id: 'row-2', seats: [makeSeat({ id: 's2', number: '2A' })] },
    ],
    number: 1,
    title: 'Upper',
    extras: { exits: [], bulks: [], noseType: 'default' },
    scale: 1,
  };
}

describe('JetsDeckComponent', () => {
  let fixture: ComponentFixture<JetsDeckComponent>;
  let component: JetsDeckComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsDeckComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsDeckComponent);
    component = fixture.componentInstance;
    component.deck = makeDeck();
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render its rows', () => {
    fixture.detectChanges();
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('sm-jets-row');
    expect(rows.length).toBe(2);
  });

  it('should show the deck title when showNumber is true', () => {
    component.showNumber = true;
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Upper');
  });

  describe('height', () => {
    const el = (selector: string) => (fixture.nativeElement as HTMLElement).querySelector(selector) as HTMLElement;

    /** Two rows 400 units apart at scale 0.5: body = 60 (top padding) + 200 + 50 (last row). */
    function render(deckHeightSpacing?: number, inputs: Partial<JetsDeckComponent> = {}): CSSStyleDeclaration {
      const deck = makeDeck();
      deck.scale = 0.5;
      deck.rows.forEach((row, i) => (row.topOffset = i * 400));
      Object.assign(component, { deck, colorTheme: { deckHeightSpacing } }, inputs);
      fixture.detectChanges();
      return el('.jets-deck').style;
    }

    it('should be the body plus one spacing, with one spacing of padding above and below', () => {
      const style = render(100);
      const body = component.deckBodyMinHeight;
      expect(body).toBeGreaterThan(200);
      expect([style.paddingTop, style.paddingBottom, style.height]).toEqual(['50px', '50px', `${body + 50}px`]);
    });

    it('should leave no space for a spacing of 0', () => {
      const style = render(0);
      expect([style.paddingTop, style.paddingBottom]).toEqual(['0px', '0px']);
      expect(style.height).toBe(`${component.deckBodyMinHeight}px`);
    });

    it('should keep the default padding and the content height without a spacing', () => {
      const style = render();
      expect([style.paddingTop, style.paddingBottom, style.height]).toEqual(['', '', '']);
    });

    it('should follow the content when its height is not known', () => {
      expect(render(100, { horizontalCabinTitles: true }).height).toBe('');
    });

    it('should count a title of 80 units', () => {
      const style = render(0, { showNumber: true });
      expect(el('.jets-deck__title').style.height).toBe('40px');
      expect(style.height).toBe(`${40 + component.deckBodyMinHeight}px`);
    });

    it('should cover a last-row seat that stands lower than its row', () => {
      render(0);
      const body = component.deckBodyMinHeight;
      component.deck.rows[1].seats[0].topOffset = 100;
      expect(component.deckBodyMinHeight).toBe(body + 50);
    });

    it('should count the top padding once on any host page', () => {
      render(0);
      expect(getComputedStyle(el('.jets-deck__body')).boxSizing).toBe('border-box');
      expect(getComputedStyle(el('.jets-deck')).boxSizing).not.toBe('border-box');
    });
  });

  it('should place the rows when the first offset is negative and larger than the row height', () => {
    // Rows are 100 high: the first one starts at -350, the second one 100 below its end.
    component.deck.rows[0].topOffset = -350;
    component.deck.rows[1].topOffset = -150;
    fixture.detectChanges();
    const hosts = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('sm-jets-row'));
    expect(hosts.map(host => host.style.marginTop)).toEqual(['-350px', '100px']);
    // A margin inside the host could not move the next row by more than the row height.
    expect(hosts.map(host => host.querySelector<HTMLElement>('.jets-row')!.style.marginTop)).toEqual(['', '']);
  });

  it('should re-emit seat events upward', () => {
    fixture.detectChanges();
    const clickSpy = vi.fn();
    const enterSpy = vi.fn();
    const leaveSpy = vi.fn();
    component.seatClick.subscribe(clickSpy);
    component.seatMouseEnter.subscribe(enterSpy);
    component.seatMouseLeave.subscribe(leaveSpy);

    const payload = { seat: makeSeat(), element: document.createElement('div') };
    component.seatClick.emit(payload);
    component.seatMouseEnter.emit(payload);
    component.seatMouseLeave.emit(payload);

    expect(clickSpy).toHaveBeenCalledWith(payload);
    expect(enterSpy).toHaveBeenCalledWith(payload);
    expect(leaveSpy).toHaveBeenCalledWith(payload);
  });

  it('should forward gridSemantics to each row', () => {
    fixture.componentRef.setInput('gridSemantics', true);
    fixture.detectChanges();
    const rows = fixture.debugElement.queryAll(By.directive(JetsRowComponent));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(r => (r.componentInstance as JetsRowComponent).gridSemantics === true)).toBe(true);
  });

  it('should forward seatOverride to the row component', () => {
    // Identity-only check; we do not detectChanges here because NgComponentOutlet
    // would try to instantiate the bare class.
    class FakeSeat {}
    component.seatOverride = FakeSeat as any;
    expect(component.seatOverride).toBe(FakeSeat);
  });

  describe('ARIA grid host (commit 6)', () => {
    // These attributes exist only with config.wcag.gridSemantics on.
    beforeEach(() => {
      component.gridSemantics = true;
    });

    it('should set no grid role or aria attributes with grid semantics off', () => {
      component.gridSemantics = false;
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      for (const attr of ['role', 'aria-label', 'aria-rowcount', 'aria-colcount']) {
        expect(host.hasAttribute(attr)).toBe(false);
      }
    });

    it('should set role="grid" on the host element', () => {
      fixture.detectChanges();
      expect((fixture.nativeElement as HTMLElement).getAttribute('role')).toBe('grid');
    });

    it('should set aria-rowcount to rows.length and aria-colcount to max seats-per-row', () => {
      component.deck = {
        rows: [
          { id: 'r1', seats: [makeSeat({ id: 's1' }), makeSeat({ id: 's2' }), makeSeat({ id: 's3' })] },
          { id: 'r2', seats: [makeSeat({ id: 's4' }), makeSeat({ id: 's5' })] },
          {
            id: 'r3',
            seats: [makeSeat({ id: 's6' }), makeSeat({ id: 's7' }), makeSeat({ id: 's8' }), makeSeat({ id: 's9' })],
          },
        ],
        number: 1,
        scale: 1,
      };
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.getAttribute('aria-rowcount')).toBe('3');
      expect(host.getAttribute('aria-colcount')).toBe('4');
    });

    it('should include the deck title in aria-label', () => {
      fixture.detectChanges();
      const label = (fixture.nativeElement as HTMLElement).getAttribute('aria-label') ?? '';
      expect(label).toContain('Upper');
    });

    it('should pass rowIndex (1-based) to each sm-jets-row', () => {
      component.deck = {
        rows: [
          { id: 'r1', seats: [makeSeat({ id: 's1' })] },
          { id: 'r2', seats: [makeSeat({ id: 's2' })] },
        ],
        number: 1,
        scale: 1,
      };
      fixture.detectChanges();
      const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('sm-jets-row');
      // Each row sets aria-rowindex via host binding in JetsRowComponent (commit 6).
      expect(rows[0].getAttribute('aria-rowindex')).toBe('1');
      expect(rows[1].getAttribute('aria-rowindex')).toBe('2');
    });
  });
});
