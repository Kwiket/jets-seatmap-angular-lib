import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapApiService } from '../../services/jets-seat-map-api.service';
import { IApiDeck, IApiSeatmapResponse, IColorTheme, IConfig, IFlight } from '../../types';

/** Ten economy rows, 300 units apart; the wings start 1000 units below the first row. */
function makeDeck(firstRow: number): IApiDeck {
  return {
    rows: Array.from({ length: 10 }, (_, i) => ({
      number: firstRow + i,
      topOffset: i * 300,
      seatScheme: 'S-S',
      classCode: 'E',
      seatType: 1,
      seats: [
        { letter: 'A', topOffset: 0 },
        { letter: 'B', topOffset: 0 },
      ],
    })),
    wingsInfo: { topOffset: 1000, height: 900 },
  } as IApiDeck;
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe('JetsSeatMapComponent: deck spacing and wings', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;
  let getSeatmapData: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    getSeatmapData = vi.fn();
    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent],
      providers: [{ provide: JetsSeatMapApiService, useValue: { getSeatmapData } }],
    }).compileComponents();
    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  async function settle() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await tick();
    }
  }

  async function load(colorTheme: IColorTheme | undefined, decks = [makeDeck(1)], config: Partial<IConfig> = {}) {
    getSeatmapData.mockResolvedValue({ decks, plane: { model: '788' } } as IApiSeatmapResponse);
    fixture.componentRef.setInput('flight', { id: 'f1', cabinClass: 'A' } as IFlight);
    const api = { apiUrl: 'https://test.api', apiAppId: 'test', apiKey: 'key' };
    fixture.componentRef.setInput('config', { width: 400, lang: 'EN', ...api, colorTheme, ...config } as IConfig);
    await settle();
  }

  const px = (selector: string, prop: 'top' | 'paddingTop' | 'height', index = 0) =>
    parseFloat((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(selector)[index].style[prop]);
  const scale = () => component.content[0].scale!;
  /** Wing start counted from the first row, in native units. */
  const wingStart = (index = 0) => {
    const title = component.showDeckNumbers ? px('.jets-deck__title', 'height', index) : 0;
    const firstRow = px('.jets-deck', 'paddingTop', index) + title + px('.jets-deck__body', 'paddingTop', index);
    return (px('.jets-wings', 'top', index) - firstRow) / scale();
  };
  /** Positions are rounded to whole px. */
  const expectUnits = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1 / scale());

  it.each([
    ['not set', undefined, 200],
    ['not set in a theme', {}, 200],
    ['0', { deckHeightSpacing: 0 }, 0],
    ['100', { deckHeightSpacing: 100 }, 100],
  ])('should use the deck spacing for the deck and the wings: %s', async (_, colorTheme, spacing) => {
    await load(colorTheme);
    expect(px('.jets-deck', 'paddingTop')).toBe(Math.round(spacing * scale()));
    expectUnits(wingStart(), 1000 - spacing);
  });

  it('should start the wings at their own deck when all decks are shown', async () => {
    await load({ deckHeightSpacing: 100 }, [makeDeck(1), makeDeck(20)], { singleDeckMode: false });
    expect(component.showDeckNumbers).toBe(true);
    expectUnits(wingStart(0), 900);
    expectUnits(wingStart(1), 900);
  });

  it('should follow a new deck spacing without a request', async () => {
    await load({ deckHeightSpacing: 0 });
    fixture.componentRef.setInput('config', { ...component.config, colorTheme: { deckHeightSpacing: 300 } });
    await settle();
    expect(getSeatmapData).toHaveBeenCalledTimes(1);
    expect(px('.jets-deck', 'paddingTop')).toBe(Math.round(300 * scale()));
    expectUnits(wingStart(), 700);
  });

  it('should keep one theme object between checks', async () => {
    await load(undefined);
    expect(component.resolvedConfig.colorTheme).toBe(component.resolvedConfig.colorTheme);
  });
});
