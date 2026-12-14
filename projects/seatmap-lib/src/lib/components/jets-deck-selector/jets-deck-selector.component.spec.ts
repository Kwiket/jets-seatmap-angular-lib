import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsDeckSelectorComponent } from './jets-deck-selector.component';
import { IDeckData } from '../../types';

function makeDeck(number: number, title?: string): IDeckData {
  return { rows: [], number, title };
}

/**
 * Wait one macrotask + flush change detection. The component schedules a
 * setTimeout(0) after arrow-key navigation to focus the next tab; tests
 * need to await that tick before asserting on focus / selectDeck order.
 */
async function flushMicroAndMacro(fixture: ComponentFixture<unknown>): Promise<void> {
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  fixture.detectChanges();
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

  // ─── N>=3: role=tablist semantics ───────────────────────────────────────
  describe('N>=3 (tablist mode)', () => {
    beforeEach(() => {
      component.decks = [makeDeck(1, 'Main'), makeDeck(2, 'Upper'), makeDeck(3, 'Cargo')];
      component.activeIndex = 0;
      fixture.detectChanges();
    });

    it('renders a <div role="tablist"> with one role=tab button per deck', () => {
      const tablist = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;
      expect(tablist).toBeTruthy();
      const tabs = tablist.querySelectorAll('button[role="tab"]');
      expect(tabs).toHaveLength(3);
    });

    it('marks only the active tab with aria-selected="true" and roving tabindex=0', () => {
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      expect(tabs[0].getAttribute('aria-selected')).toBe('true');
      expect(tabs[0].getAttribute('tabindex')).toBe('0');
      expect(tabs[1].getAttribute('aria-selected')).toBe('false');
      expect(tabs[1].getAttribute('tabindex')).toBe('-1');
    });

    it('exposes aria-controls on each tab pointing at the matching deck-panel id', () => {
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      const base = component.deckPanelIdBase;
      tabs.forEach((t, i) => {
        expect(t.getAttribute('aria-controls')).toBe(`${base}-${i}`);
      });
    });

    it('emits selectDeck with next index on ArrowRight', async () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      expect(spy).toHaveBeenCalledWith(1);
    });

    it('emits selectDeck with previous index on ArrowLeft (wraps to last)', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
      expect(spy).toHaveBeenCalledWith(2); // wraps from 0 → last (2)
    });

    it('emits selectDeck with 0 on Home', () => {
      component.activeIndex = 2;
      fixture.detectChanges();
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
      expect(spy).toHaveBeenCalledWith(0);
    });

    it('emits selectDeck with last index on End', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
      expect(spy).toHaveBeenCalledWith(2);
    });

    it('moves DOM focus to the new tab after arrow-key navigation', async () => {
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      // Manually flip activeIndex (caller would do this on selectDeck) so the
      // roving tabindex is correct on the target before focus.
      component.selectDeck.subscribe((i: number) => {
        component.activeIndex = i;
        fixture.detectChanges();
      });
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      await flushMicroAndMacro(fixture);
      const refreshed = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      expect(document.activeElement).toBe(refreshed[1]);
    });

    it('click on a non-active tab emits selectDeck with its index', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[2].click();
      expect(spy).toHaveBeenCalledWith(2);
    });

    it('click on the active tab does NOT emit selectDeck', () => {
      const spy = vi.fn();
      component.selectDeck.subscribe(spy);
      const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]') as NodeListOf<HTMLButtonElement>;
      tabs[0].click();
      expect(spy).not.toHaveBeenCalled();
    });
  });
});
