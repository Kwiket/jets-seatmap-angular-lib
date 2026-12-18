/**
 * Localised texts of the seat map frame (hidden heading, skip link, list view
 * toggle), like the React lib: `gridLabel`, `skipSeatMap`, `viewAsList` / `viewAsMap`.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapService } from '../../services/jets-seat-map.service';
import { IConfig, IDeckData, ISeatData } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

function makeSeat(id: string, number: string): ISeatData {
  return {
    id,
    letter: number.slice(-1),
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number,
    color: '#4CAF50',
    seatIconType: 0,
  };
}

const DECK: IDeckData = {
  rows: [{ id: 'row-1', seats: [makeSeat('s-1a', '1A'), makeSeat('s-1b', '1B')] }],
  number: 1,
  title: 'Economy',
  extras: { exits: [], bulks: [], noseType: 'default' },
} as IDeckData;

function makeMockSeatMapService(content: IDeckData[]) {
  return {
    getSeatMapData: vi.fn().mockResolvedValue({ content, media: null, availableCabins: [] }),
    setAvailabilityHandler: vi.fn().mockReturnValue(content),
    setPassengersHandler: vi.fn().mockReturnValue(content),
    getNextPassenger: vi.fn().mockReturnValue(null),
    addAbbrToPassengers: vi.fn().mockImplementation((p: unknown[] | undefined) => p ?? []),
    collectAvailableSeats: vi.fn().mockReturnValue([]),
    collectAllSeats: vi.fn().mockReturnValue([]),
    getDeckIndexBySeatLabel: vi.fn().mockReturnValue(0),
    compareWithDecksSeatsInfo: vi.fn().mockReturnValue({ existingSeatLabels: [], nonExistingSeatLabels: [] }),
  };
}

describe('JetsSeatMapComponent · texts like the React lib', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;

  beforeAll(() => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  async function setup(lang: string): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent, HttpClientTestingModule],
      providers: [{ provide: JetsSeatMapService, useValue: makeMockSeatMapService([DECK]) }],
    }).compileComponents();
    fixture = TestBed.createComponent(JetsSeatMapComponent);
    fixture.componentInstance.flight = {
      id: 'f1',
      airlineCode: 'AA',
      flightNo: '100',
      departureDate: '2026-06-01',
      departure: 'JFK',
      arrival: 'LAX',
      cabinClass: 'A',
    };
    fixture.componentInstance.config = {
      width: 350,
      lang,
      apiUrl: 'https://test.api',
      apiAppId: 'test',
      apiKey: 'key',
      wcag: { enabled: true, alternativeView: 'auto' },
    } as IConfig;
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, selector: string) => el.querySelector(selector)?.textContent?.trim();

  it('uses the English texts by default', async () => {
    const el = await setup('EN');
    expect(text(el, '.jets-seat-map__heading')).toBe('Seat map');
    expect(text(el, '.jets-seat-map__skip-link')).toBe('Skip seat map');
  });

  it.each([
    ['de', 'Sitzplan'],
    ['da', 'Sædeoversigt'],
    ['IW', 'Seat map'], // known to the API, no built-in texts
    ['xx', 'Seat map'],
  ])('lang %s gives the heading "%s"', async (lang, heading) => {
    const el = await setup(lang);
    expect(text(el, '.jets-seat-map__heading')).toBe(heading);
  });

  it('gives the legend labels in the language of the map', async () => {
    await setup('sv');
    const component = fixture.componentInstance;
    component.availability = [{ label: '*', price: 0, currency: 'USD' }];
    expect(component.legendItems.map(item => item.label)).toEqual(['Ledig', 'Ej tillgänglig', 'Vald']);
  });

  it('loads again only when the language really changes', async () => {
    await setup('de');
    const service = TestBed.inject(JetsSeatMapService) as unknown as ReturnType<typeof makeMockSeatMapService>;
    expect(service.getSeatMapData).toHaveBeenCalledTimes(1);

    const change = async (lang: string) => {
      const config = { ...fixture.componentInstance.config, lang } as IConfig;
      fixture.componentRef.setInput('config', config);
      fixture.detectChanges();
      await fixture.whenStable();
    };
    await change('de');
    await change('DE');
    expect(service.getSeatMapData).toHaveBeenCalledTimes(1);
    await change('fr');
    expect(service.getSeatMapData).toHaveBeenCalledTimes(2);
  });

  it('translates the heading, skip link and toggle', async () => {
    const el = await setup('DE');
    expect(text(el, '.jets-seat-map__heading')).toBe('Sitzplan');
    expect(text(el, '.jets-seat-map__skip-link')).toBe('Sitzplan überspringen');

    expect(text(el, '.jets-seat-map__view-toggle')).toBe('Als Liste anzeigen');

    (el.querySelector('.jets-seat-map__view-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text(el, '.jets-seat-map__view-toggle')).toBe('Als Karte anzeigen');
  });

  it('keeps the heading without the cabin title', async () => {
    const el = await setup('EN');
    expect(text(el, '.jets-seat-map__heading')).not.toContain('Economy');
  });
});
