import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapApiService } from '../../services/jets-seat-map-api.service';
import { resetCachedEnvironmentInfo } from '../../services/environment.service';
import { IApiSeatmapResponse, IConfig, IFlight, IPassenger, ISeatData, TSeatAvailability } from '../../types';

// Data of the seat events, like in the React lib. Real services, only the API answer is replaced.

const flight: IFlight = {
  id: 'flight-1',
  airlineCode: 'AA',
  flightNo: '100',
  departureDate: '2026-06-01',
  departure: 'JFK',
  arrival: 'LAX',
  cabinClass: 'A',
};

const API_ANSWER = {
  seatDetails: {
    decks: [
      {
        rows: [
          {
            number: 1,
            name: 'Economy',
            classCode: 'E',
            seatScheme: 'SS',
            seatType: 3,
            topOffset: 0,
            seats: [
              {
                letter: 'A',
                topOffset: 0,
                leftOffset: 0,
                score: 6,
                width: '45 cm',
                additionalFeatures: { notSuitableForInfants: '-' },
                features: { extraLegroom: '+', nearGalley: '-' },
              },
              { letter: 'B', topOffset: 0, leftOffset: 100, score: 6 },
            ],
          },
        ],
        bulks: [],
        exits: [],
      },
    ],
  },
} as unknown as IApiSeatmapResponse;

const PRICED: TSeatAvailability = [{ label: '1A', price: 50, currency: 'USD' }];
const NO_PRICE = [{ label: '1A', currency: 'USD' }] as unknown as TSeatAvailability;
const NO_PRICE_NO_CURRENCY = [{ label: '1A' }] as unknown as TSeatAvailability;

describe('JetsSeatMapComponent: data of the seat events', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;
  let events: [string, any][];

  const seat = (label: string): ISeatData => component.content[0].rows[0].seats.find(s => s.number === label)!;
  const element = () => fixture.nativeElement.querySelector('[data-seat-number]') as HTMLElement;
  const last = (name: string) => events.filter(([n]) => n === name).at(-1)?.[1];
  const clicked = (label: string) => {
    component.onSeatClick({ seat: seat(label), element: element() });
    return last('tooltipRequested').seat;
  };

  const tick = () => new Promise(resolve => setTimeout(resolve, 0));

  async function settle() {
    fixture.detectChanges();
    await tick();
    await tick();
    fixture.detectChanges();
    await tick();
  }

  async function load(
    inputs: { availability?: TSeatAvailability; passengers?: IPassenger[] } = {},
    config: Partial<IConfig> = {}
  ) {
    fixture.componentRef.setInput('flight', flight);
    fixture.componentRef.setInput('config', makeConfig(config));
    fixture.componentRef.setInput('availability', inputs.availability);
    fixture.componentRef.setInput('passengers', inputs.passengers ?? [{ id: 'p1' }, { id: 'p2' }]);
    await settle();
    events = [];
  }

  function makeConfig(overrides: Partial<IConfig>): IConfig {
    return { width: 350, lang: 'EN', apiUrl: 'https://test.api', apiAppId: 'test', apiKey: 'key', ...overrides };
  }

  const tooltipPrice = async () => {
    await settle();
    return fixture.nativeElement.querySelector('.jets-tooltip--header-price')?.textContent?.trim() ?? null;
  };

  // jsdom reads as a touch device (`ontouchstart`); hover mode needs a desktop.
  const proto = HTMLElement.prototype;
  const touchstart = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');

  afterEach(() => {
    if (touchstart) Object.defineProperty(proto, 'ontouchstart', touchstart);
    resetCachedEnvironmentInfo();
  });

  beforeEach(async () => {
    delete (proto as any).ontouchstart;
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 0 });
    resetCachedEnvironmentInfo();

    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent, HttpClientTestingModule],
    }).compileComponents();
    vi.spyOn(TestBed.inject(JetsSeatMapApiService), 'getSeatmapData').mockImplementation(async () =>
      structuredClone(API_ANSWER)
    );

    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
    events = [];
    for (const name of [
      'tooltipRequested',
      'seatMouseEnter',
      'seatMouseLeave',
      'seatMouseClick',
      'seatSelected',
      'seatUnselected',
      'activeTooltipChanged',
    ] as const) {
      (component[name] as any).subscribe((e: unknown) => events.push([name, e]));
    }
  });

  describe('features', () => {
    it('should send the text of plus and minus features in value, with title null', async () => {
      await load({ availability: PRICED });
      const features = clicked('1A').features;
      expect(features).toEqual([
        expect.objectContaining({ key: 'extraLegroom', title: null, value: 'Extra legroom' }),
        expect.objectContaining({ key: 'nearGalley', title: null, value: 'Close to galleys' }),
      ]);
    });

    it('should keep the plus features of the map data as they are, so the tooltip does not change', async () => {
      await load({ availability: PRICED });
      clicked('1A');
      expect(seat('1A').features![0]).toMatchObject({ title: 'Extra legroom', value: true });
      await settle();
      expect(fixture.nativeElement.querySelectorAll('.jets-tooltip--amenity-negative').length).toBe(1);
    });

    it('should send additionalProps with title null', async () => {
      await load({ availability: [{ ...PRICED[0], additionalProps: [{ label: 'Meal', icon: null }] }] as any });
      expect(clicked('1A').additionalProps).toEqual([expect.objectContaining({ title: null, value: 'Meal' })]);
    });
  });

  it('should send the API fields of the seat', async () => {
    await load({ availability: PRICED });
    expect(clicked('1A')).toMatchObject({
      width: '45 cm',
      additionalFeatures: { notSuitableForInfants: '-' },
      classType: 'Economy',
      seatType: 'E-3',
    });
    expect(clicked('1A')).not.toHaveProperty('size');
    expect(typeof seat('1A').size).toBe('number');
  });

  describe('price, currency and passenger', () => {
    it('should send null, 0 and null for an unavailable seat', async () => {
      await load({ availability: PRICED }, { currencySign: '$' });
      expect(clicked('1B')).toMatchObject({
        status: 'unavailable',
        price: null,
        priceValue: 0,
        currency: '$',
        passenger: null,
      });
    });

    it('should send no price fields without availability', async () => {
      await load({}, { currencySign: '$' });
      const data = clicked('1A');
      for (const key of ['price', 'priceValue', 'currency', 'passenger']) expect(data).not.toHaveProperty(key);
    });

    it('should use currencySign in the seat and in passenger.seat', async () => {
      await load({ availability: PRICED }, { currencySign: '$' });
      expect(clicked('1A')).toMatchObject({ price: '$ 50', priceValue: 50, currency: '$' });

      component.onTooltipSelect(seat('1A'));

      const held = { seatLabel: '1A', price: '$ 50', priceValue: 50, currency: '$' };
      expect(last('seatSelected')[0].seat).toEqual(held);
      expect(clicked('1A').passenger).toMatchObject({ id: 'p1', seat: held });
    });

    it('should show currencySign in the tooltip of a selected seat after a new availability', async () => {
      await load({ availability: PRICED }, { currencySign: '$' });
      component.onTooltipSelect(seat('1A'));
      fixture.componentRef.setInput('availability', [...PRICED]);
      await settle();
      clicked('1A');
      expect(await tooltipPrice()).toBe('$ 50');
    });

    it('should send the price of the passenger for a seat the host assigned', async () => {
      await load({ availability: PRICED, passengers: [{ id: 'p1', seat: { seatLabel: '1A', price: 'EUR 12' } }] });
      expect(clicked('1A')).toMatchObject({ price: 'EUR 12', priceValue: 50 });
    });

    it('should send price 0 for a seat listed without a price and show no price', async () => {
      await load({ availability: NO_PRICE });
      expect(clicked('1A')).toMatchObject({ price: 'USD 0', priceValue: 0, currency: 'USD' });
      expect(await tooltipPrice()).toBeNull();

      component.onTooltipSelect(seat('1A'));
      const passengers = last('seatSelected');
      expect(passengers[0].seat).toEqual({ seatLabel: '1A', price: 'USD 0', priceValue: 0, currency: 'USD' });

      // Also when the host gives the list back.
      fixture.componentRef.setInput('passengers', passengers);
      await settle();
      clicked('1A');
      expect(await tooltipPrice()).toBeNull();
    });

    it('should never send "undefined" when the currency is unknown', async () => {
      await load({ availability: NO_PRICE_NO_CURRENCY });
      const data = clicked('1A');
      expect(data).not.toHaveProperty('price');
      expect(data.priceValue).toBe(0);
      component.onTooltipSelect(seat('1A'));
      expect(last('seatSelected')[0].seat).toEqual({ seatLabel: '1A', priceValue: 0 });
      expect(JSON.stringify(events.map(([, e]) => e?.seat ?? e))).not.toContain('undefined');
    });
  });

  describe('select and unselect', () => {
    it('should send seat null after unselect, also without availability', async () => {
      for (const availability of [undefined, PRICED, NO_PRICE]) {
        await load({ availability });
        component.onTooltipSelect(seat('1A'));
        if (!availability) expect(last('seatSelected')[0].seat).toEqual({ seatLabel: '1A' });
        expect(clicked('1A').passenger.seat.seatLabel).toBe('1A');

        component.onTooltipUnselect(seat('1A'));

        expect(last('seatUnselected')[0]).toMatchObject({ id: 'p1', seat: null });
        expect(clicked('1A').passenger).toBeNull();
        // The freed passenger is the next one again.
        component.onTooltipSelect(seat('1B').status === 'available' ? seat('1B') : seat('1A'));
        expect(last('seatSelected')[0].seat).not.toBeNull();
        component.onTooltipUnselect(seat('1B').status === 'selected' ? seat('1B') : seat('1A'));
      }
    });

    it('should keep the event data after a width change', async () => {
      await load({ availability: PRICED }, { currencySign: '$' });
      component.onTooltipSelect(seat('1A'));
      component.onTooltipUnselect(seat('1A'));
      component.onTooltipSelect(seat('1A'));
      const mask = (data: unknown) => JSON.parse(JSON.stringify(data, (k, v) => (k === 'uniqId' ? 0 : v)));
      const before = mask(clicked('1A'));

      fixture.componentRef.setInput('config', makeConfig({ currencySign: '$', width: 200 }));
      await settle();

      expect(mask(clicked('1A'))).toEqual(before);
      component.onTooltipUnselect(seat('1A'));
      expect(last('seatUnselected')[0].seat).toBeNull();
    });
  });

  describe('unavailable seat in hover mode', () => {
    const payload = () => ({ seat: seat('1B'), element: element() });

    it('should send tooltipRequested and seatMouseLeave, open no tooltip and not select', async () => {
      await load({ availability: PRICED }, { tooltipOnHover: true });
      component.onSeatMouseEnter(payload());
      component.onSeatClick(payload());
      component.onSeatMouseLeave(payload());
      expect(events.map(([name]) => name)).toEqual(['tooltipRequested', 'seatMouseLeave']);
      expect(component.activeTooltip).toBeNull();
    });

    it('should send seatMouseClick with externalPassengerManagement', async () => {
      await load({ availability: PRICED }, { tooltipOnHover: true, externalPassengerManagement: true });
      component.onSeatClick(payload());
      expect(events.map(([name]) => name)).toEqual(['seatMouseClick']);
      expect(last('seatMouseClick').seat).toMatchObject({ label: '1B', status: 'unavailable' });
    });

    it('should send nothing without tooltipOnHover', async () => {
      await load({ availability: PRICED });
      component.onSeatMouseEnter(payload());
      component.onSeatMouseLeave(payload());
      expect(events).toEqual([]);
    });
  });
});
