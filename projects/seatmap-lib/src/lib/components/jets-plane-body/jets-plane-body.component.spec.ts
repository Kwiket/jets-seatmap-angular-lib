import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsPlaneBodyComponent } from './jets-plane-body.component';
import { IDeckData } from '../../types';

function makeDeck(): IDeckData {
  return { rows: [], number: 1 };
}

describe('JetsPlaneBodyComponent', () => {
  let fixture: ComponentFixture<JetsPlaneBodyComponent>;
  let component: JetsPlaneBodyComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsPlaneBodyComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsPlaneBodyComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    component.decks = [makeDeck()];
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render with visibleFuselage enabled (default)', () => {
    component.decks = [makeDeck()];
    component.visibleFuselage = true;
    fixture.detectChanges();
    expect(component.visibleFuselage).toBe(true);
  });

  it('should respect visibleFuselage=false', () => {
    component.decks = [makeDeck()];
    component.visibleFuselage = false;
    fixture.detectChanges();
    expect(component.visibleFuselage).toBe(false);
  });

  it('should respect visibleNose and visibleTail overrides', () => {
    component.decks = [makeDeck()];
    component.visibleNose = false;
    component.visibleTail = false;
    fixture.detectChanges();
    expect(component.visibleNose).toBe(false);
    expect(component.visibleTail).toBe(false);
  });

  it('should pass noseType through', () => {
    component.decks = [makeDeck()];
    component.noseType = 'by-type';
    fixture.detectChanges();
    expect(component.noseType).toBe('by-type');
  });

  // ─── Horizontal layout ───────────────────────────────────────────────────
  const fuselageEl = () => fixture.nativeElement.querySelector('.jets-plane-body__fuselage') as HTMLElement;
  // DOM order of the three structural blocks, top→bottom.
  const blockOrder = (): string[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.jets-nose, .jets-plane-body__fuselage, .jets-tail')).map(el =>
      (el as HTMLElement).classList.contains('jets-nose')
        ? 'nose'
        : (el as HTMLElement).classList.contains('jets-tail')
          ? 'tail'
          : 'fuselage'
    );

  // The map turns the whole plane once. A second rotation in here makes Chrome
  // blur the cabin on screens with a pixel ratio of 1.
  it.each([
    ['vertical', false, false],
    ['horizontal left to right', true, false],
    ['horizontal right to left', true, true],
  ])('has the order nose, fuselage, tail and no own rotation: %s', (_name, horizontal, rightToLeft) => {
    component.decks = [makeDeck()];
    fixture.componentRef.setInput('horizontal', horizontal);
    fixture.componentRef.setInput('rightToLeft', rightToLeft);
    fixture.detectChanges();

    expect(blockOrder()).toEqual(['nose', 'fuselage', 'tail']);
    const parts = [
      fuselageEl(),
      fixture.nativeElement.querySelector('.jets-nose'),
      fixture.nativeElement.querySelector('.jets-tail'),
    ];
    parts.forEach(el => expect(el.style.transform).not.toContain('rotate'));
  });
});
