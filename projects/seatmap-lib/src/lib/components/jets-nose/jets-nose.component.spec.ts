import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsNoseComponent } from './jets-nose.component';

describe('JetsNoseComponent', () => {
  let fixture: ComponentFixture<JetsNoseComponent>;
  let component: JetsNoseComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsNoseComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsNoseComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render with default noseType', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement).toBeTruthy();
  });

  it('should accept noseType="by-type"', () => {
    component.noseType = 'by-type';
    fixture.detectChanges();
    expect(component.noseType).toBe('by-type');
  });

  it('should respect the width input', () => {
    component.width = 480;
    fixture.detectChanges();
    expect(component.width).toBe(480);
  });

  it('should paint the nose with fuselageFillColor', () => {
    fixture.componentRef.setInput('colorTheme', { fuselageFillColor: '#abcdef' });
    fixture.detectChanges();
    const html: string = fixture.nativeElement.innerHTML;
    expect(html).toContain('#abcdef');
  });

  it('should scale stroke-width by fuselageStrokeWidth', () => {
    fixture.componentRef.setInput('width', 200);
    fixture.componentRef.setInput('colorTheme', { fuselageStrokeWidth: 18 });
    fixture.detectChanges();
    const html: string = fixture.nativeElement.innerHTML;
    expect(html).toContain('stroke-width:18');
  });

  const noseEl = () => fixture.nativeElement.querySelector('.jets-nose') as HTMLElement;

  it('does not overlap the fuselage in horizontal left to right only', () => {
    fixture.componentRef.setInput('horizontal', true);
    fixture.detectChanges();
    expect(noseEl().classList).toContain('jets-nose--ltr');

    fixture.componentRef.setInput('rightToLeft', true);
    fixture.detectChanges();
    expect(noseEl().classList).not.toContain('jets-nose--ltr');

    fixture.componentRef.setInput('horizontal', false);
    fixture.componentRef.setInput('rightToLeft', false);
    fixture.detectChanges();
    expect(noseEl().classList).not.toContain('jets-nose--ltr');
  });

  // Fuselage-join compensation: the nose is scaled up slightly so its outline
  // lines up with the fuselage border (closes the visible step at the join).
  it('scales the nose up to close the fuselage join', () => {
    fixture.componentRef.setInput('width', 360);
    fixture.componentRef.setInput('colorTheme', { fuselageStrokeWidth: 4 });
    fixture.detectChanges();
    const t = noseEl().style.transform;
    expect(t).toContain('scale(');
    const scale = Number(t.match(/scale\(([^)]+)\)/)?.[1]);
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeLessThan(1.05);
  });
});
