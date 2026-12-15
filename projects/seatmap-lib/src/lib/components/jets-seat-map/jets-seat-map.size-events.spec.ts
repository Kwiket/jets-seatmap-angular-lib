import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapApiService } from '../../services/jets-seat-map-api.service';
import {
  IApiDeck,
  IApiSeatmapResponse,
  IConfig,
  IFlight,
  IInitialLayoutData,
  ILayoutData,
  IPassenger,
  TSeatAvailability,
} from '../../types';

/** Two economy rows `S-S`; `lastRowOffset` sets the deck height. */
function makeDeck(firstRow: number, lastRowOffset = 400): IApiDeck {
  const seats = () => [
    { letter: 'A', topOffset: 0 },
    { letter: 'B', topOffset: 0 },
  ];
  return {
    rows: [
      { number: firstRow, topOffset: 0, seatScheme: 'S-S', classCode: 'E', seatType: 1, seats: seats() },
      {
        number: firstRow + 1,
        topOffset: lastRowOffset,
        seatScheme: 'S-S',
        classCode: 'E',
        seatType: 1,
        seats: seats(),
      },
    ],
  };
}

const ONE_DECK: IApiSeatmapResponse = { decks: [makeDeck(1)], plane: { model: '788' } };
const TWO_DECKS: IApiSeatmapResponse = { decks: [makeDeck(1), makeDeck(20, 200)] };

const COLOR_THEME = { fuselageStrokeWidth: 10, deckHeightSpacing: 0, deckSeparation: 50, wingsWidth: 85 };

function makeConfig(overrides: Partial<IConfig> = {}): IConfig {
  return {
    width: 400,
    lang: 'EN',
    apiUrl: 'https://test.api',
    apiAppId: 'test',
    apiKey: 'key',
    visibleFuselage: false,
    visibleCabinTitles: false,
    colorTheme: COLOR_THEME,
    ...overrides,
  };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

describe('JetsSeatMapComponent: sizes in events', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;
  let getSeatmapData: ReturnType<typeof vi.fn>;
  let events: [string, IInitialLayoutData | ILayoutData][];

  beforeEach(() => {
    getSeatmapData = vi.fn();
    TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent],
      providers: [{ provide: JetsSeatMapApiService, useValue: { getSeatmapData } }],
    });
    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
    events = [];
    component.seatMapInited.subscribe(e => events.push(['seatMapInited', e]));
    component.layoutUpdated.subscribe(e => events.push(['layoutUpdated', e]));
  });

  afterEach(() => fixture.destroy());

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await tick();
    await tick();
    fixture.detectChanges();
    await tick();
  }

  async function load(response: IApiSeatmapResponse, config = makeConfig(), inputs: Record<string, unknown> = {}) {
    getSeatmapData.mockResolvedValue(response);
    fixture.componentRef.setInput('flight', { id: 'f1', cabinClass: 'A' } as IFlight);
    fixture.componentRef.setInput('config', config);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    await settle();
  }

  const sizes = () => events.map(([name, e]) => [name, Math.round(e.heightInPx!), Math.round(e.widthInPx!)]);
  const seat = (number: string) =>
    component.content.flatMap(d => d.rows.flatMap(r => r.seats)).find(s => s.number === number)!;

  // The formula itself is covered in map-size.spec.ts.
  const planeWidth = () => Math.round(component.content[0].nativeDeckWidth! + 44 + 20);

  describe('values', () => {
    it('should send the same size in both events on a one-deck plane', async () => {
      await load(ONE_DECK);
      const height = Math.round((events[0][1] as ILayoutData).heightInPx);
      expect(height).toBeGreaterThan(400);
      expect(sizes()).toEqual([
        ['seatMapInited', height, planeWidth()],
        ['layoutUpdated', height, planeWidth()],
      ]);
    });

    it('should count nose and tail', async () => {
      await load(ONE_DECK);
      const deckOnly = events[0][1].heightInPx!;
      events = [];
      await load(ONE_DECK, makeConfig({ visibleFuselage: true, width: 401 }));
      expect(events[0][1].heightInPx).toBeCloseTo(deckOnly + planeWidth() * 1.4, 5);
    });

    it('should send the whole plane in seatMapInited and the deck on screen in layoutUpdated', async () => {
      await load(TWO_DECKS);
      const [whole, first] = events.map(([, e]) => e.heightInPx!);
      events = [];

      component.onDeckSelect(1);
      await settle();

      expect(events.map(([name]) => name)).toEqual(['layoutUpdated']);
      const second = events[0][1].heightInPx!;
      expect(first - second).toBe(200);
      expect(whole).toBe(first + second);
    });

    it('should send the whole plane in both events when all decks are shown', async () => {
      await load(TWO_DECKS, makeConfig({ singleDeckMode: false }));
      expect(events[0][1].heightInPx).toBe(events[1][1].heightInPx);
    });

    it('should swap height and width in the horizontal layout', async () => {
      await load(TWO_DECKS);
      const vertical = sizes();
      fixture.destroy();
      fixture = TestBed.createComponent(JetsSeatMapComponent);
      component = fixture.componentInstance;
      events = [];
      component.seatMapInited.subscribe(e => events.push(['seatMapInited', e]));
      component.layoutUpdated.subscribe(e => events.push(['layoutUpdated', e]));

      await load(TWO_DECKS, makeConfig({ horizontal: true }));
      expect(sizes()).toEqual(vertical.map(([name, h, w]) => [name, w, h]));
    });

    it('should send the same size in the list view', async () => {
      await load(ONE_DECK);
      const grid = sizes();
      events = [];
      await load(ONE_DECK, makeConfig({ width: 401, wcag: { enabled: true, alternativeView: 'list' } }));
      expect(sizes()).toEqual(grid);
    });
  });

  describe('width change', () => {
    it('should redraw the map without a request and send both events once', async () => {
      await load(ONE_DECK);
      const seatSize = seat('1A').size;
      const inited = events[0][1] as IInitialLayoutData;
      events = [];

      fixture.componentRef.setInput('config', makeConfig({ width: 200 }));
      await settle();

      expect(getSeatmapData).toHaveBeenCalledTimes(1);
      expect(seat('1A').size).toBeCloseTo(seatSize / 2, 0);
      expect(events.map(([name]) => name)).toEqual(['seatMapInited', 'layoutUpdated']);
      const again = events[0][1] as IInitialLayoutData;
      expect(again.scaleFactor).toBeCloseTo(inited.scaleFactor! / 2, 5);
      expect(again.plane).toBe(inited.plane);
      expect(again.allCabins).toEqual(inited.allCabins);
      expect('error' in again).toBe(false);
    });

    it('should keep passengers, availability and the active deck', async () => {
      const passengers: IPassenger[] = [{ id: 'p1', passengerLabel: 'Ann Lee', seat: { seatLabel: '20A' } }];
      const availability: TSeatAvailability = [{ label: '*', price: 29, currency: 'USD', color: 'red' }];
      await load(TWO_DECKS, makeConfig(), { passengers, availability });
      component.onDeckSelect(1);
      await settle();
      const before = seat('20A');
      events = [];

      fixture.componentRef.setInput('config', makeConfig({ width: 250 }));
      await settle();

      const after = seat('20A');
      expect(after.size).not.toBe(before.size);
      expect(after.status).toBe('selected');
      expect(after.passenger?.id).toBe('p1');
      expect(seat('20B').price).toBe(29);
      expect(seat('20B').color).toBe('red');
      expect(events.map(([, e]) => e.currentDeckIndex)).toEqual([1, 1]);
    });

    it('should keep a seat the user selected on the map', async () => {
      await load(ONE_DECK, makeConfig(), { passengers: [{ id: 'p1', passengerLabel: 'Ann Lee' }] });
      component.onTooltipSelect(seat('2B'));
      await settle();
      expect(seat('2B').status).toBe('selected');

      fixture.componentRef.setInput('config', makeConfig({ width: 250 }));
      await settle();

      expect(seat('2B').status).toBe('selected');
      expect(seat('2B').passenger?.id).toBe('p1');
    });

    it('should close an open tooltip', async () => {
      await load(ONE_DECK);
      component.activeTooltip = { seat: seat('1A'), top: 0, left: 0, nextPassenger: null, lang: 'EN' };
      const closed = vi.fn();
      component.activeTooltipChanged.subscribe(closed);

      fixture.componentRef.setInput('config', makeConfig({ width: 250 }));
      await settle();

      expect(component.activeTooltip).toBeNull();
      expect(closed).toHaveBeenCalledTimes(1);
      expect(closed).toHaveBeenCalledWith(null);
    });

    it('should send one pair with the last width for several changes in one tick', async () => {
      await load(ONE_DECK);
      const scale = events[0][1].scaleFactor!;
      events = [];

      for (const width of [300, 250, 200]) {
        fixture.componentRef.setInput('config', makeConfig({ width }));
        fixture.detectChanges();
      }
      await settle();

      expect(events).toHaveLength(2);
      expect(events[0][1].scaleFactor).toBeCloseTo(scale / 2, 5);
    });

    it('should do nothing when the width stays the same', async () => {
      await load(ONE_DECK);
      events = [];
      const content = component.content;

      fixture.componentRef.setInput('config', makeConfig({ currencySign: '$' }));
      await settle();

      expect(events).toEqual([]);
      expect(component.content).toBe(content);
    });

    it('should use the latest width when it changes during the load', async () => {
      await load(ONE_DECK);
      events = [];
      let answer!: (response: IApiSeatmapResponse) => void;
      getSeatmapData.mockReturnValue(new Promise(resolve => (answer = resolve)));
      fixture.componentRef.setInput('flight', { id: 'f2', cabinClass: 'A' } as IFlight);
      fixture.detectChanges();
      fixture.componentRef.setInput('config', makeConfig({ width: 200 }));
      fixture.detectChanges();
      answer(ONE_DECK);
      await settle();

      expect(getSeatmapData).toHaveBeenCalledTimes(2);
      expect(events).toHaveLength(2);
      expect(events[0][1].scaleFactor).toBeCloseTo(200 / (component.content[0].nativeDeckWidth! + 44 + 40), 5);
    });

    it('should send one pair when the width changes together with the language', async () => {
      await load(ONE_DECK);
      events = [];
      fixture.componentRef.setInput('config', makeConfig({ width: 200, lang: 'DE' }));
      await settle();

      expect(getSeatmapData).toHaveBeenCalledTimes(2);
      expect(events.map(([name]) => name)).toEqual(['seatMapInited', 'layoutUpdated']);
    });

    it('should do nothing after a load error', async () => {
      await load(ONE_DECK);
      getSeatmapData.mockRejectedValue(new Error('postData: 400'));
      fixture.componentRef.setInput('flight', { id: 'f2', cabinClass: 'A' } as IFlight);
      await settle();
      events = [];

      fixture.componentRef.setInput('config', makeConfig({ width: 200 }));
      await settle();

      expect(events).toEqual([]);
    });
  });
});
