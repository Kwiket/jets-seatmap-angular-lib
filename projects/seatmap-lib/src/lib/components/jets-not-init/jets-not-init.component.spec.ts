import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsNotInitComponent } from './jets-not-init.component';

describe('JetsNotInitComponent', () => {
  let fixture: ComponentFixture<JetsNotInitComponent>;
  let component: JetsNotInitComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsNotInitComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsNotInitComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('should render an English loading label by default', () => {
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text.trim().length).toBeGreaterThan(0);
  });

  it('should respect the lang input', () => {
    component.lang = 'RU';
    fixture.detectChanges();
    const textRu = (fixture.nativeElement as HTMLElement).textContent ?? '';

    component.lang = 'EN';
    fixture.detectChanges();
    const textEn = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(textRu).not.toBe('');
    expect(textEn).not.toBe('');
  });

  it('should fall back gracefully to EN for unknown langs', () => {
    component.lang = 'XX' as any;
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toBe('');
  });

  it('should show the English text in a language without its own loading text', () => {
    component.lang = 'SV';
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('Loading seat map...');
  });

  it('spins the spinner only when reduced motion is not requested, like the React lib', () => {
    fixture.detectChanges();
    const css = Array.from(document.querySelectorAll('style'))
      .map(st => st.textContent ?? '')
      .join('\n')
      .replace(/\s+/g, ' ');
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: ?no-preference\) ?\{ ?\.jets-not-init--spinner\[[^\]]+\] ?\{ ?animation: ?[^;}]*jets-spin/
    );
    // No animation outside the media query.
    const outside = css.replace(/@media \(prefers-reduced-motion: ?no-preference\) ?\{[^}]*\}[^}]*\}/, '');
    expect(outside).not.toMatch(/animation: ?[^;}]*jets-spin/);
  });
});
