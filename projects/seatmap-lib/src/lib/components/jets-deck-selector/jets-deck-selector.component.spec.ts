import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsDeckSelectorComponent } from './jets-deck-selector.component';
import { IDeckData } from '../../types';

function makeDeck(number: number, title?: string): IDeckData {
  return { rows: [], number, title };
}

describe('JetsDeckSelectorComponent', () => {
  let fixture: ComponentFixture<JetsDeckSelectorComponent>;
  let component: JetsDeckSelectorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsDeckSelectorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsDeckSelectorComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    component.decks = [makeDeck(1), makeDeck(2)];
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render with multi-deck input', () => {
    component.decks = [makeDeck(1, 'Upper'), makeDeck(2, 'Lower')];
    component.activeIndex = 0;
    fixture.detectChanges();
    expect(component.decks).toHaveLength(2);
  });

  it('should emit selectDeck event when emitted programmatically', () => {
    component.decks = [makeDeck(1), makeDeck(2)];
    fixture.detectChanges();

    const spy = vi.fn();
    component.selectDeck.subscribe(spy);
    component.selectDeck.emit(1);

    expect(spy).toHaveBeenCalledWith(1);
  });

  it('should respect activeIndex changes', () => {
    component.decks = [makeDeck(1), makeDeck(2)];
    component.activeIndex = 1;
    fixture.detectChanges();
    expect(component.activeIndex).toBe(1);
  });

  // ─── N=2: plain element by default, role=switch with the flag ──────────
  describe('N=2, switchSemantics off (default, like the React lib)', () => {
    beforeEach(() => {
      // setInput runs ngOnChanges, which builds the glyph.
      fixture.componentRef.setInput('decks', [makeDeck(1, 'Lower'), makeDeck(2, 'Upper')]);
      fixture.componentRef.setInput('activeIndex', 0);
      fixture.detectChanges();
    });

    it('renders a plain <div> with no role, no aria, no tab stop', () => {
      const el = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(el.tagName).toBe('DIV');
      expect(el.hasAttribute('role')).toBe(false);
      expect(el.hasAttribute('aria-checked')).toBe(false);
      expect(el.hasAttribute('aria-label')).toBe(false);
      expect(el.hasAttribute('tabindex')).toBe(false);
      expect(fixture.nativeElement.querySelector('button')).toBeNull();
      // Glyph sits straight in the element, like the React lib with WCAG off.
      expect(Array.from(el.children).some(c => c.tagName.toLowerCase() === 'svg')).toBe(true);
    });

    it('emits selectDeck with the next index on click', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      (fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement).click();
      expect(spy).toHaveBeenCalledWith(1);
    });

    it('ignores Enter / Space (not keyboard-operable without the flag)', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const el = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      expect(spy).not.toHaveBeenCalled();
      expect(ev.defaultPrevented).toBe(false);
    });
  });

  describe('N=2, switchSemantics on (wcag.landmarksAndSkipLink)', () => {
    beforeEach(() => {
      component.decks = [makeDeck(1, 'Lower'), makeDeck(2, 'Upper')];
      component.activeIndex = 0;
      fixture.componentRef.setInput('switchSemantics', true);
      fixture.detectChanges();
    });

    it('renders a <div role="switch"> with aria-checked reflecting activeIndex and a tab stop', () => {
      const el0 = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      expect(el0.tagName).toBe('DIV');
      expect(el0.getAttribute('aria-checked')).toBe('false');
      expect(el0.getAttribute('tabindex')).toBe('0');

      // Use componentRef.setInput so OnPush picks up the @Input change
      // (Angular 21 requires this for input mutations in tests).
      fixture.componentRef.setInput('activeIndex', 1);
      fixture.detectChanges();
      const el1 = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      expect(el1.getAttribute('aria-checked')).toBe('true');
    });

    it('labels the switch with the locale switchDeck text, like the React lib', () => {
      const el = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      expect(el.getAttribute('aria-label')).toBe('Switch deck');

      fixture.componentRef.setInput('lang', 'RU');
      fixture.detectChanges();
      expect(el.getAttribute('aria-label')).toBe('Переключить палубу');
    });

    it('hides the glyph from assistive tech', () => {
      const el = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      const span = el.querySelector('span[aria-hidden="true"]') as HTMLElement;
      expect(span.parentElement).toBe(el);
      expect(span).toBeTruthy();
      expect(span.querySelector('svg')).toBeTruthy();
    });

    it('emits selectDeck with the next index on click', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      (fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement).click();
      expect(spy).toHaveBeenCalledWith(1);
    });

    it('emits selectDeck on Enter key', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const el = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(spy).toHaveBeenCalledWith(1);
    });

    it('emits selectDeck on Space key and prevents default scroll', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const el = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
      const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
      expect(spy).toHaveBeenCalledWith(1);
      expect(ev.defaultPrevented).toBe(true);
    });
  });

  // ─── 3+ decks: one toggle, like the React lib ────────────────────────────
  describe('N>=3 (one toggle, like the React lib)', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('decks', [makeDeck(1, 'Main'), makeDeck(2, 'Upper'), makeDeck(3, 'Cargo')]);
      fixture.componentRef.setInput('activeIndex', 0);
      fixture.detectChanges();
    });

    it('renders one toggle and no tabs', () => {
      expect(fixture.nativeElement.querySelectorAll('.jets-deck-selector')).toHaveLength(1);
      expect(fixture.nativeElement.querySelector('[role="tablist"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[role="tab"]')).toBeNull();
    });

    it('opens the next deck in a circle on each click', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe((i: number) => {
        spy(i);
        fixture.componentRef.setInput('activeIndex', i);
        fixture.detectChanges();
      });
      const el = () => fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      el().click();
      el().click();
      el().click();
      expect(spy.mock.calls.map(c => c[0])).toEqual([1, 2, 0]);
    });

    it('turns the icon on every deck but the first', () => {
      const el = () => fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      const turns: string[] = [];
      for (const i of [0, 1, 2]) {
        fixture.componentRef.setInput('activeIndex', i);
        fixture.detectChanges();
        turns.push(el().style.transform);
      }
      expect(turns).toEqual(['rotate(0deg)', 'rotate(180deg)', 'rotate(180deg)']);
    });

    it('is a switch with wcag.landmarksAndSkipLink', () => {
      fixture.componentRef.setInput('switchSemantics', true);
      fixture.detectChanges();
      const el = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(el.getAttribute('role')).toBe('switch');
    });
  });

  describe('place', () => {
    beforeEach(() => {
      fixture.componentRef.setInput('decks', [makeDeck(1), makeDeck(2)]);
    });

    it('sits top-left by default', () => {
      fixture.detectChanges();
      const el = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(el.style.left).toBe('0px');
      expect(el.style.right).toBe('auto');
    });

    it('sits top-right with rightToLeft, like the React lib', () => {
      fixture.componentRef.setInput('rightToLeft', true);
      fixture.detectChanges();
      const el = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(el.style.left).toBe('auto');
      expect(el.style.right).toBe('0px');
    });
  });
});
