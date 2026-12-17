import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JetsSeatMapService, clearPassengerSeatsOnUnavailable } from './jets-seat-map.service';
import { JetsSeatMapApiService } from './jets-seat-map-api.service';
import { JetsSeatMapPreparerService } from './jets-seat-map-preparer.service';
import { IApiSeatmapResponse, IConfig, IDeckData, IFlight, IPassenger, ISeatData, TSeatAvailability } from '../types';
import { DEFAULT_COLOR_THEME, ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../constants';

function makeSeat(overrides: Partial<ISeatData> = {}): ISeatData {
  return {
    id: 'seat-0-0',
    letter: 'A',
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number: '1A',
    color: '#4CAF50',
    ...overrides,
  };
}

function makeAisle(id = 'aisle-0-1'): ISeatData {
  return {
    id,
    letter: '',
    type: ENTITY_TYPE_MAP.aisle,
    status: ENTITY_STATUS_MAP.unavailable,
    size: 20,
  };
}

function makeDeck(seats: ISeatData[]): IDeckData {
  return {
    rows: [{ id: 'row-0', seats }],
    number: 1,
  };
}

function makePassenger(overrides: Partial<IPassenger> = {}): IPassenger {
  return { id: 'p1', passengerLabel: 'John Doe', ...overrides };
}

describe('JetsSeatMapService', () => {
  let service: JetsSeatMapService;

  beforeEach(() => {
    const apiService = {} as JetsSeatMapApiService;
    const preparer = new JetsSeatMapPreparerService();
    service = new JetsSeatMapService(apiService, preparer);
  });

  // ─── setAvailabilityHandler ───────────────────────────────────────────────

  describe('setAvailabilityHandler', () => {
    it('should mark seats as available with price when availability matches', () => {
      const seat = makeSeat({ status: ENTITY_STATUS_MAP.unavailable });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [{ label: '1A', price: 50, currency: 'USD' }];

      const result = service.setAvailabilityHandler(content, availability);
      const resultSeat = result[0].rows[0].seats[0];

      expect(resultSeat.status).toBe(ENTITY_STATUS_MAP.available);
      expect(resultSeat.price).toBe(50);
      expect(resultSeat.currency).toBe('USD');
    });

    it('should mark seats unavailable when not in availability list', () => {
      const seat = makeSeat({ number: '2B' });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [{ label: '1A', price: 50, currency: 'USD' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.unavailable);
    });

    it('should apply wildcard availability to all seats', () => {
      const seats = [makeSeat({ number: '1A' }), makeSeat({ number: '1B', id: 'seat-0-1', letter: 'B' })];
      const content = [makeDeck(seats)];
      const availability: TSeatAvailability = [{ label: '*', price: 0, currency: 'EUR' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[1].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[0].currency).toBe('EUR');
    });

    it('should apply seat color from availability', () => {
      const seat = makeSeat();
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [{ label: '1A', price: 100, currency: 'USD', color: '#FF0000' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].color).toBe('#FF0000');
    });

    it('should not modify aisle/empty seats', () => {
      const aisle = makeAisle();
      const content = [makeDeck([aisle])];
      const availability: TSeatAvailability = [{ label: '*', price: 0, currency: 'USD' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].type).toBe(ENTITY_TYPE_MAP.aisle);
    });

    it('should return content unchanged for null or undefined availability', () => {
      const content = [makeDeck([makeSeat()])];
      expect(service.setAvailabilityHandler(content, null)).toBe(content);
      expect(service.setAvailabilityHandler(content, undefined)).toBe(content);
    });

    it('should make every seat unavailable for an empty availability list', () => {
      const content = [makeDeck([makeSeat({ number: '1A' }), makeSeat({ number: '1B', id: 'seat-0-1' })])];
      const result = service.setAvailabilityHandler(content, []);
      expect(result[0].rows[0].seats.map(s => s.status)).toEqual([
        ENTITY_STATUS_MAP.unavailable,
        ENTITY_STATUS_MAP.unavailable,
      ]);
    });

    it('should be case-insensitive for seat labels', () => {
      const seat = makeSeat({ number: '12A' });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [{ label: '12a', price: 25, currency: 'GBP' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[0].price).toBe(25);
    });

    // ─── colour / price / currency rules (React parity) ─────────────────────

    describe('colour, price and currency', () => {
      // jsdom has no `CSS` API: a small stub stands in for the browser check.
      const VALID = ['#00FF00', '#FF0000', '#0000FF', 'rebeccapurple', 'rgb(1, 2, 3)'];
      beforeEach(() => vi.stubGlobal('CSS', { supports: (_: string, v: string) => VALID.includes(v) }));
      afterEach(() => vi.unstubAllGlobals());

      // Entries may omit `price` / `currency` at run time (plain JS callers);
      // the cast lets the tests cover that.
      const seatOf = (
        availability: Array<Partial<TSeatAvailability[number]>>,
        seat = makeSeat({ number: '38B', originalColor: '#0000FF', color: '#0000FF' }),
        config?: IConfig
      ) =>
        service.setAvailabilityHandler([makeDeck([seat])], availability as TSeatAvailability, config)[0].rows[0]
          .seats[0];

      it('should use the wildcard colour for an entry without colour (38B case)', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'USD', color: '#00FF00' },
          { label: '38B', price: 70, currency: 'USD' },
        ]);
        expect(seat.color).toBe('#00FF00');
        expect(seat.price).toBe(70);
      });

      it('should prefer the entry colour over the wildcard colour', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'USD', color: '#00FF00' },
          { label: '38B', price: 70, currency: 'USD', color: '#FF0000' },
        ]);
        expect(seat.color).toBe('#FF0000');
      });

      it('should keep the seat colour when neither entry nor wildcard has a colour', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'USD' },
          { label: '38B', price: 70, currency: 'USD' },
        ]);
        expect(seat.color).toBe('#0000FF');
      });

      it('should keep the seat colour for a seat matched only by a wildcard without colour', () => {
        const seat = seatOf([{ label: '*', price: 50, currency: 'USD' }]);
        expect(seat.status).toBe(ENTITY_STATUS_MAP.available);
        expect(seat.color).toBe('#0000FF');
      });

      it('should ignore an invalid colour and keep the seat colour', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'USD', color: '#00FF00' },
          { label: '38B', price: 70, currency: 'USD', color: 'not-a-colour' },
        ]);
        expect(seat.color).toBe('#0000FF');
      });

      it('should accept any valid CSS colour', () => {
        expect(seatOf([{ label: '38B', price: 1, currency: 'USD', color: 'rebeccapurple' }]).color).toBe(
          'rebeccapurple'
        );
        expect(seatOf([{ label: '38B', price: 1, currency: 'USD', color: 'rgb(1, 2, 3)' }]).color).toBe('rgb(1, 2, 3)');
      });

      it('should accept any non-empty colour when the CSS API is missing', () => {
        vi.unstubAllGlobals();
        expect(seatOf([{ label: '38B', price: 1, currency: 'USD', color: 'not-a-colour' }]).color).toBe('not-a-colour');
      });

      it('should take price and currency from the wildcard per field', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'EUR' },
          { label: '38B', color: '#FF0000' },
        ]);
        expect(seat.price).toBe(50);
        expect(seat.currency).toBe('EUR');
      });

      it('should keep an entry price of 0 instead of the wildcard price', () => {
        const seat = seatOf([
          { label: '*', price: 50, currency: 'EUR' },
          { label: '38B', price: 0 },
        ]);
        expect(seat.price).toBe(0);
        expect(seat.currency).toBe('EUR');
      });

      it('should drop the price when there is no currency anywhere', () => {
        const seat = seatOf([{ label: '38B', price: 70 }]);
        expect(seat.status).toBe(ENTITY_STATUS_MAP.available);
        expect(seat.price).toBeUndefined();
      });

      it('should keep the price without seat currency when config.currencySign is set', () => {
        const seat = seatOf([{ label: '38B', price: 70 }], undefined, { currencySign: '$' } as IConfig);
        expect(seat.price).toBe(70);
      });

      it('should leave the price empty when neither entry nor wildcard has a price', () => {
        const seat = seatOf([{ label: '38B', currency: 'USD' }]);
        expect(seat.price).toBeUndefined();
      });
    });

    describe('selected seats', () => {
      const passenger = makePassenger({ seat: { seatLabel: '1A' } });
      const selectedSeat = () => makeSeat({ status: ENTITY_STATUS_MAP.selected, passenger });

      it('should keep a selected seat selected when its own entry is in the list', () => {
        const result = service.setAvailabilityHandler(
          [makeDeck([selectedSeat()])],
          [{ label: '1A', price: 10, currency: 'USD' }]
        );
        const seat = result[0].rows[0].seats[0];
        expect(seat.status).toBe(ENTITY_STATUS_MAP.selected);
        expect(seat.passenger).toEqual(passenger);
      });

      it('should make a selected seat available without passenger when only the wildcard matches', () => {
        const result = service.setAvailabilityHandler(
          [makeDeck([selectedSeat()])],
          [{ label: '*', price: 10, currency: 'USD' }]
        );
        const seat = result[0].rows[0].seats[0];
        expect(seat.status).toBe(ENTITY_STATUS_MAP.available);
        expect(seat.passenger).toBeNull();
      });
    });

    describe('seats missing from the list', () => {
      it('should clear price, passenger and extra data and use the unavailable colour', () => {
        const seat = makeSeat({
          number: '2B',
          price: 30,
          currency: 'USD',
          passenger: makePassenger(),
          passengerTypes: ['ADT'],
          additionalProps: [{ title: 'x' } as any],
        });
        const result = service.setAvailabilityHandler([makeDeck([seat])], [{ label: '1A', price: 1, currency: 'USD' }]);
        const out = result[0].rows[0].seats[0];

        expect(out.status).toBe(ENTITY_STATUS_MAP.unavailable);
        expect(out.price).toBeUndefined();
        expect(out.currency).toBeUndefined();
        expect(out.passenger).toBeNull();
        expect(out.passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
        expect(out.additionalProps).toBeUndefined();
        expect(out.color).toBe(DEFAULT_COLOR_THEME.seatUnavailableColor);
      });

      it('should use colorTheme.notAvailableSeatsColor from config', () => {
        const config = { colorTheme: { notAvailableSeatsColor: '#123456' } } as IConfig;
        const result = service.setAvailabilityHandler([makeDeck([makeSeat({ number: '2B' })])], [], config);
        expect(result[0].rows[0].seats[0].color).toBe('#123456');
      });

      it('should not change seats matched by a wildcard without colour to the unavailable colour', () => {
        const seat = makeSeat({ number: '2B', originalColor: '#0000FF', color: '#0000FF' });
        const result = service.setAvailabilityHandler([makeDeck([seat])], [{ label: '*', price: 5, currency: 'USD' }]);
        expect(result[0].rows[0].seats[0].color).toBe('#0000FF');
      });
    });

    // ─── additionalProps wiring (React parity) ──────────────────────────────
    // React's service.js#setAvailabilityHandler concatenates entry+wildcard
    // additionalProps and runs them through prepareSeatAdditionalProps before
    // attaching to the seat. The Angular handler used to ignore the field
    // entirely; these specs lock in the parity.

    it('should attach additionalProps from a matching availability entry', () => {
      const seat = makeSeat();
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [
        {
          label: '1A',
          price: 50,
          currency: 'USD',
          additionalProps: [
            { label: 'Priority boarding', icon: null },
            { label: 'Free Wi-Fi', icon: 'wifi' },
          ],
        },
      ];

      const result = service.setAvailabilityHandler(content, availability);
      const props = result[0].rows[0].seats[0].additionalProps;
      expect(props).toHaveLength(2);
      expect(props![0].value).toBe('Priority boarding');
      expect(props![1].value).toBe('Free Wi-Fi');
      // Prepared shape: title='' (not null), uniqId set, icon resolved to SVG.
      expect(props!.every(p => p.title === '')).toBe(true);
      expect(props!.every(p => typeof p.uniqId === 'string' && p.uniqId.length > 0)).toBe(true);
    });

    it('should attach wildcard additionalProps when there is no per-seat entry', () => {
      const seat = makeSeat({ number: '9X' });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [
        {
          label: '*',
          price: 10,
          currency: 'USD',
          additionalProps: [{ label: 'Wildcard prop', icon: null }],
        },
      ];

      const result = service.setAvailabilityHandler(content, availability);
      const props = result[0].rows[0].seats[0].additionalProps;
      expect(props).toHaveLength(1);
      expect(props![0].value).toBe('Wildcard prop');
    });

    it('should concatenate entry then wildcard additionalProps when both are set', () => {
      const seat = makeSeat();
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [
        {
          label: '1A',
          price: 50,
          currency: 'USD',
          additionalProps: [{ label: 'Entry prop', icon: null }],
        },
        {
          label: '*',
          price: 10,
          currency: 'USD',
          additionalProps: [{ label: 'Wildcard prop', icon: null }],
        },
      ];

      const result = service.setAvailabilityHandler(content, availability);
      const props = result[0].rows[0].seats[0].additionalProps;
      expect(props).toHaveLength(2);
      expect(props![0].value).toBe('Entry prop');
      expect(props![1].value).toBe('Wildcard prop');
    });

    it('should leave additionalProps undefined when neither entry nor wildcard supplies any', () => {
      const seat = makeSeat();
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [{ label: '1A', price: 50, currency: 'USD' }];

      const result = service.setAvailabilityHandler(content, availability);
      expect(result[0].rows[0].seats[0].additionalProps).toBeUndefined();
    });

    // ─── onlyForPassengerType → passengerTypes (flat) ──────────────────────
    // The earlier handler wrapped `source.onlyForPassengerType` in another
    // array, producing `[["ADT","CHD","INF"]]`. The Select button in the
    // built-in tooltip then disabled itself because
    // `passengerTypes.includes(nextPassenger.passengerType)` could never be
    // true against a nested array. Lock in the flat shape so a future
    // regression here surfaces as a unit failure instead of a UI-only
    // "Select grayed out" bug.

    it('should set seat.passengerTypes from availability.onlyForPassengerType as a flat string[]', () => {
      const seat = makeSeat({ number: '20E' });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [
        { label: '20E', price: 33, currency: 'USD', onlyForPassengerType: ['ADT', 'CHD', 'INF'] },
      ];

      const result = service.setAvailabilityHandler(content, availability);
      const out = result[0].rows[0].seats[0];

      expect(out.passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
      // Guard against the legacy `[["ADT","CHD","INF"]]` nesting — every
      // element must be a string, none of them an array.
      expect(out.passengerTypes!.every(v => typeof v === 'string')).toBe(true);
    });

    it('should keep passengerTypes flat after re-running setAvailabilityHandler (idempotent)', () => {
      const seat = makeSeat({ number: '20E' });
      const content = [makeDeck([seat])];
      const availability: TSeatAvailability = [
        { label: '20E', price: 33, currency: 'USD', onlyForPassengerType: ['ADT', 'CHD', 'INF'] },
      ];

      const first = service.setAvailabilityHandler(content, availability);
      const second = service.setAvailabilityHandler(first, availability);
      const out = second[0].rows[0].seats[0];

      expect(out.passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
      expect(out.passengerTypes!.every(v => typeof v === 'string')).toBe(true);
    });

    // Regression for "works only once": a second SET AVAILABILITY must
    // replace `seat.passengerTypes` with the new restriction. The earlier
    // handler preserved the prior whitelist whenever it was truthy, so
    // tightening the rule from ['ADT','CHD','INF'] to ['ADT','CHD'] was
    // silently ignored — the tooltip kept showing no restriction line and
    // the Select-disabled gating against the new whitelist never engaged.
    it('should replace seat.passengerTypes on every run (React parity: service.js:100-103)', () => {
      const seat = makeSeat({ number: '20A' });
      const content = [makeDeck([seat])];
      const first = service.setAvailabilityHandler(content, [
        { label: '20A', price: 33, currency: 'USD', onlyForPassengerType: ['ADT', 'CHD', 'INF'] },
      ]);
      expect(first[0].rows[0].seats[0].passengerTypes).toEqual(['ADT', 'CHD', 'INF']);

      const second = service.setAvailabilityHandler(first, [
        { label: '20A', price: 33, currency: 'USD', onlyForPassengerType: ['ADT', 'CHD'] },
      ]);
      expect(second[0].rows[0].seats[0].passengerTypes).toEqual(['ADT', 'CHD']);
    });

    // React parity (service.js:100-103): when neither the entry nor a
    // wildcard carries `onlyForPassengerType`, the seat falls back to the
    // default ['ADT','CHD','INF']. The earlier handler emitted `undefined`,
    // which made restrictionsLabel and isSelectDisabled diverge from React.
    it('should default passengerTypes to [ADT,CHD,INF] when availability omits it', () => {
      const seat = makeSeat({ number: '20A' });
      const content = [makeDeck([seat])];
      const result = service.setAvailabilityHandler(content, [{ label: '20A', price: 33, currency: 'USD' }]);
      expect(result[0].rows[0].seats[0].passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
    });

    // React parity (service.js:100-103): wildcard `onlyForPassengerType`
    // applies when the entry lacks one — and a later wildcard-only refresh
    // still propagates, just like the named-entry case above.
    it("should fall back to wildcard's onlyForPassengerType when entry has none", () => {
      const seat = makeSeat({ number: '20A' });
      const content = [makeDeck([seat])];
      const result = service.setAvailabilityHandler(content, [
        { label: '20A', price: 33, currency: 'USD' },
        { label: '*', price: 0, currency: 'USD', onlyForPassengerType: ['CHD', 'INF'] },
      ]);
      expect(result[0].rows[0].seats[0].passengerTypes).toEqual(['CHD', 'INF']);
    });
  });

  // ─── setPassengersHandler ─────────────────────────────────────────────────

  describe('setPassengersHandler', () => {
    it('should assign passenger to matching seat', () => {
      const seat = makeSeat({ number: '3C' });
      const content = [makeDeck([seat])];
      const passenger = makePassenger({ seat: { price: 0, seatLabel: '3C' } });

      const result = service.setPassengersHandler(content, [passenger]);
      const resultSeat = result[0].rows[0].seats[0];

      expect(resultSeat.status).toBe(ENTITY_STATUS_MAP.selected);
      expect(resultSeat.passenger).toEqual(passenger);
    });

    it('should keep the availability colour of a seat it selects', () => {
      const seat = makeSeat({ number: '3C', color: '#00ff00', originalColor: '#0000ff' });
      const passenger = makePassenger({ seat: { price: 0, seatLabel: '3C' } });

      const resultSeat = service.setPassengersHandler([makeDeck([seat])], [passenger])[0].rows[0].seats[0];
      expect(resultSeat.status).toBe(ENTITY_STATUS_MAP.selected);
      expect(resultSeat.color).toBe('#00ff00');
    });

    it('should not modify seats without matching passenger', () => {
      const seat = makeSeat({ number: '4D' });
      const content = [makeDeck([seat])];
      const passenger = makePassenger({ seat: { price: 0, seatLabel: '5E' } });

      const result = service.setPassengersHandler(content, [passenger]);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[0].passenger).toBeUndefined();
    });

    it('should make every selected seat available for an empty list', () => {
      const seat = makeSeat({ status: ENTITY_STATUS_MAP.selected, passenger: makePassenger() });
      const result = service.setPassengersHandler([makeDeck([seat])], []);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[0].passenger).toBeNull();
    });

    it('should make a selected seat available when no passenger holds it any more', () => {
      const seat = makeSeat({ number: '3C', status: ENTITY_STATUS_MAP.selected, passenger: makePassenger() });
      const passenger = makePassenger({ seat: { seatLabel: '4D' } });

      const result = service.setPassengersHandler([makeDeck([seat])], [passenger]);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result[0].rows[0].seats[0].passenger).toBeNull();
    });

    it('should not put a passenger on an unavailable seat', () => {
      const seat = makeSeat({ number: '3C', status: ENTITY_STATUS_MAP.unavailable });
      const passenger = makePassenger({ seat: { seatLabel: '3C' } });

      const result = service.setPassengersHandler([makeDeck([seat])], [passenger]);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.unavailable);
      expect(result[0].rows[0].seats[0].passenger).toBeUndefined();
    });

    it('should be case-insensitive for seat labels', () => {
      const seat = makeSeat({ number: '1a' });
      const content = [makeDeck([seat])];
      const passenger = makePassenger({ seat: { price: 0, seatLabel: '1A' } });

      const result = service.setPassengersHandler(content, [passenger]);
      expect(result[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.selected);
    });
  });

  // ─── clearPassengerSeatsOnUnavailable ─────────────────────────────────────

  describe('clearPassengerSeatsOnUnavailable', () => {
    const content = [
      makeDeck([
        makeSeat({ number: '1A', status: ENTITY_STATUS_MAP.unavailable }),
        makeSeat({ id: 'seat-0-1', number: '1B', status: ENTITY_STATUS_MAP.available }),
      ]),
    ];

    it('should drop the seat of a passenger whose seat is unavailable and keep the others', () => {
      const p1 = makePassenger({ id: 'p1', seat: { seatLabel: '1a' } });
      const p2 = makePassenger({ id: 'p2', seat: { seatLabel: '1B' } });
      const p3 = makePassenger({ id: 'p3' });

      const result = clearPassengerSeatsOnUnavailable(content, [p1, p2, p3]);

      expect(result[0].seat).toBeNull();
      expect(result[1]).toBe(p2);
      expect(result[2]).toBe(p3);
      expect(p1.seat?.seatLabel).toBe('1a');
    });
  });

  // ─── selectSeatHandler ────────────────────────────────────────────────────

  describe('selectSeatHandler', () => {
    it('should select a seat for the next available passenger with React-parity payload', () => {
      // React parity (service.js:44-63): `passenger.seat` carries the formatted
      // price string, the numeric `priceValue`, the `currency`, and the
      // `seatLabel`. The Angular internal seat record stores `price` as a raw
      // number, so the handler is responsible for promoting it to the same
      // emitted shape React produces from its already-formatted seat record.
      const seat = makeSeat({ number: '5A', price: 100, currency: 'USD' });
      const content = [makeDeck([seat])];
      const passengers = [makePassenger()];

      const result = service.selectSeatHandler(content, seat, passengers);

      expect(result.passengers[0].seat).toEqual({
        price: 'USD 100',
        seatLabel: '5A',
        currency: 'USD',
        priceValue: 100,
      });
      expect(result.data[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.selected);
    });

    it('should omit currency in the formatted price when seat has no currency', () => {
      const seat = makeSeat({ number: '5A', price: 100, currency: undefined });
      const content = [makeDeck([seat])];
      const passengers = [makePassenger()];

      const result = service.selectSeatHandler(content, seat, passengers);

      expect(result.passengers[0].seat).toEqual({
        price: '100',
        seatLabel: '5A',
        priceValue: 100,
      });
    });

    it('should not select if all passengers have seats', () => {
      const seat = makeSeat({ number: '5A' });
      const content = [makeDeck([seat])];
      const passengers = [makePassenger({ seat: { price: 0, seatLabel: '3C' } })];

      const result = service.selectSeatHandler(content, seat, passengers);
      expect(result.data[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
    });

    it('should still attach the seat label when the seat has no price', () => {
      const seat = makeSeat({ number: '6B', price: undefined });
      const content = [makeDeck([seat])];
      const passengers = [makePassenger()];

      const result = service.selectSeatHandler(content, seat, passengers);

      // React parity: a seat with no `price` still produces `{ seatLabel }` —
      // there is no synthetic `price: 0` filler.
      expect(result.passengers[0].seat).toEqual({ seatLabel: '6B' });
    });
  });

  // ─── unselectSeatHandler ──────────────────────────────────────────────────

  describe('unselectSeatHandler', () => {
    it('should unselect a seat and remove assignment from passenger', () => {
      const seat = makeSeat({ number: '7C', status: ENTITY_STATUS_MAP.selected });
      const content = [makeDeck([seat])];
      const passengers = [makePassenger({ seat: { price: 50, seatLabel: '7C' } })];

      const result = service.unselectSeatHandler(content, seat, passengers);

      expect(result.passengers[0].seat).toBeNull();
      expect(result.data[0].rows[0].seats[0].status).toBe(ENTITY_STATUS_MAP.available);
      expect(result.data[0].rows[0].seats[0].passenger).toBeNull();
    });

    it('should not modify other passengers', () => {
      const seat = makeSeat({ number: '7C', status: ENTITY_STATUS_MAP.selected });
      const content = [makeDeck([seat])];
      const p1 = makePassenger({ id: 'p1', seat: { price: 50, seatLabel: '7C' } });
      const p2 = makePassenger({ id: 'p2', seat: { price: 30, seatLabel: '8D' } });

      const result = service.unselectSeatHandler(content, seat, [p1, p2]);
      expect(result.passengers[0].seat).toBeNull();
      expect(result.passengers[1].seat?.seatLabel).toBe('8D');
    });
  });

  // calculateTooltipData

  describe('calculateTooltipData', () => {
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

    // outer element (page) > sm-jets-seat-map > map container; the seat is positioned by its rect only.
    function setup(seatRect: DOMRect, outerRect = rect(0, 0, 1000, 500)) {
      const outer = document.createElement('div');
      const host = document.createElement('sm-jets-seat-map');
      const map = document.createElement('div');
      const seat = document.createElement('div');
      outer.appendChild(host);
      host.appendChild(map);
      map.appendChild(seat);
      document.body.appendChild(outer);
      outer.getBoundingClientRect = () => outerRect;
      map.getBoundingClientRect = () => rect(100, 50, 2000, 400);
      seat.getBoundingClientRect = () => seatRect;
      return { seat, map, outer };
    }

    beforeEach(() => vi.stubGlobal('innerHeight', 1000));
    afterEach(() => {
      vi.unstubAllGlobals();
      document.body.innerHTML = '';
    });

    it('vertical: returns only the existing fields (no horizontal data)', () => {
      const { seat, map } = setup(rect(300, 600, 30, 30));
      const data = service.calculateTooltipData(makeSeat(), seat, map, null, 'EN', false);
      expect(data).toEqual({
        seat: makeSeat(),
        top: 538,
        left: 207,
        nextPassenger: null,
        lang: 'EN',
        openBelow: false,
      });
    });

    it('horizontal: keeps top / left / openBelow and adds the seat box and map height', () => {
      const { seat, map } = setup(rect(300, 600, 30, 30));
      const data = service.calculateTooltipData(makeSeat(), seat, map, null, 'EN', true);
      expect(data).toMatchObject({ top: 538, left: 215, openBelow: false, horizontal: true, mapHeight: 400 });
      expect(data.seatBox).toEqual({ left: 200, right: 230, top: 550, bottom: 580 });
    });

    it('horizontal: prefers the left side only when the seat is past the centre of the element around the map', () => {
      const left = setup(rect(400, 100, 30, 30));
      expect(service.calculateTooltipData(makeSeat(), left.seat, left.map, null, 'EN', true).preferLeft).toBe(false);
      const right = setup(rect(600, 100, 30, 30));
      expect(service.calculateTooltipData(makeSeat(), right.seat, right.map, null, 'EN', true).preferLeft).toBe(true);
    });

    it('horizontal: uses the map box when the element around the map has no size', () => {
      // Map centre is 1100; the zero-size outer box would put every seat past its centre.
      const { seat, map } = setup(rect(600, 100, 30, 30), rect(0, 0, 0, 0));
      expect(service.calculateTooltipData(makeSeat(), seat, map, null, 'EN', true).preferLeft).toBe(false);
    });
  });

  // ─── getNextPassenger ─────────────────────────────────────────────────────

  describe('getNextPassenger', () => {
    it('should return the first passenger without a seat', () => {
      const p1 = makePassenger({ id: 'p1', seat: { price: 0, seatLabel: '1A' } });
      const p2 = makePassenger({ id: 'p2' });

      expect(service.getNextPassenger([p1, p2])?.id).toBe('p2');
    });

    it('should return null when all passengers have seats', () => {
      const p1 = makePassenger({ id: 'p1', seat: { price: 0, seatLabel: '1A' } });
      expect(service.getNextPassenger([p1])).toBeNull();
    });

    it('should return null for empty passengers array', () => {
      expect(service.getNextPassenger([])).toBeNull();
    });

    it('should count a passenger with a seat but no seat label as not seated', () => {
      const p1 = makePassenger({ id: 'p1', seat: {} as IPassenger['seat'] });
      expect(service.getNextPassenger([p1])?.id).toBe('p1');
    });

    it('should skip readOnly passengers and pick the next regular one (React parity)', () => {
      // React parity: service.js:198 — `!passenger.seat?.seatLabel && !passenger.readOnly`.
      const p1 = makePassenger({ id: 'p1', seat: { price: 0, seatLabel: '1A' } });
      const p2 = makePassenger({ id: 'p2', readOnly: true });
      const p3 = makePassenger({ id: 'p3' });

      expect(service.getNextPassenger([p1, p2, p3])?.id).toBe('p3');
    });

    it('should return null when the only seatless passenger is readOnly', () => {
      const p1 = makePassenger({ id: 'p1', seat: { price: 0, seatLabel: '1A' } });
      const p2 = makePassenger({ id: 'p2', readOnly: true });

      expect(service.getNextPassenger([p1, p2])).toBeNull();
    });
  });

  // ─── addAbbrToPassengers ──────────────────────────────────────────────────

  describe('addAbbrToPassengers', () => {
    it('should generate abbreviation from passenger label', () => {
      const result = service.addAbbrToPassengers([makePassenger({ passengerLabel: 'John Doe' })]);
      expect(result[0].abbr).toBe('JD');
    });

    it('should fall back to P{index} when no label', () => {
      const result = service.addAbbrToPassengers([makePassenger({ passengerLabel: undefined })]);
      expect(result[0].abbr).toBe('P1');
    });

    it('should truncate abbreviation to 2 characters', () => {
      const result = service.addAbbrToPassengers([makePassenger({ passengerLabel: 'Anna Maria Smith' })]);
      expect(result[0].abbr).toBe('AM');
    });

    it('should take the first 2 letters, upper-cased, of a one-word label (React parity)', () => {
      const result = service.addAbbrToPassengers([makePassenger({ passengerLabel: 'John' })]);
      expect(result[0].abbr).toBe('JO');
    });

    it('should keep the case of initials of a multi-word label (React parity)', () => {
      const result = service.addAbbrToPassengers([makePassenger({ passengerLabel: 'john snow' })]);
      expect(result[0].abbr).toBe('js');
    });

    it('should number unlabelled passengers by position', () => {
      const result = service.addAbbrToPassengers([
        makePassenger({ id: 'a', passengerLabel: undefined }),
        makePassenger({ id: 'b', passengerLabel: undefined }),
      ]);
      expect(result.map(p => p.abbr)).toEqual(['P1', 'P2']);
    });

    it('should return empty array for undefined input', () => {
      expect(service.addAbbrToPassengers(undefined)).toEqual([]);
    });

    it('should return empty array for empty array input', () => {
      expect(service.addAbbrToPassengers([])).toEqual([]);
    });
  });

  // ─── collectAvailableSeats ────────────────────────────────────────────────

  describe('collectAvailableSeats', () => {
    it('should return only available seat-type items', () => {
      const available = makeSeat({ status: ENTITY_STATUS_MAP.available });
      const unavailable = makeSeat({ id: 'seat-0-1', status: ENTITY_STATUS_MAP.unavailable });
      const aisle = makeAisle();

      const result = service.collectAvailableSeats([makeDeck([available, aisle, unavailable])]);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('seat-0-0');
    });

    it('should return empty array for no available seats', () => {
      const seat = makeSeat({ status: ENTITY_STATUS_MAP.unavailable });
      expect(service.collectAvailableSeats([makeDeck([seat])])).toEqual([]);
    });

    it('should collect across multiple decks', () => {
      const s1 = makeSeat({ id: 's1', number: '1A' });
      const s2 = makeSeat({ id: 's2', number: '10A' });
      const content = [makeDeck([s1]), makeDeck([s2])];

      expect(service.collectAvailableSeats(content)).toHaveLength(2);
    });
  });

  // ─── getDeckIndexBySeatLabel ──────────────────────────────────────────────

  describe('getDeckIndexBySeatLabel', () => {
    it('should find correct deck index for a seat', () => {
      const deck0 = makeDeck([makeSeat({ number: '1A' })]);
      const deck1 = makeDeck([makeSeat({ number: '20A' })]);

      expect(service.getDeckIndexBySeatLabel([deck0, deck1], '20A')).toBe(1);
    });

    it('should return 0 when seat is not found', () => {
      const content = [makeDeck([makeSeat({ number: '1A' })])];
      expect(service.getDeckIndexBySeatLabel(content, '99Z')).toBe(0);
    });

    it('should be case-insensitive', () => {
      const content = [makeDeck([makeSeat({ number: '5B' })])];
      expect(service.getDeckIndexBySeatLabel(content, '5b')).toBe(0);
    });
  });

  // ─── compareWithDecksSeatsInfo ────────────────────────────────────────────

  describe('compareWithDecksSeatsInfo', () => {
    it('should split labels into existing and non-existing buckets', () => {
      const content = [makeDeck([makeSeat({ number: '1A' }), makeSeat({ number: '1B', id: 's2', letter: 'B' })])];
      const result = service.compareWithDecksSeatsInfo(['1A', '1B', '99Z'], content);
      expect(result).toEqual({
        existingSeatLabels: ['1A', '1B'],
        nonExistingSeatLabels: ['99Z'],
      });
    });

    it('should be case-insensitive and uppercase the labels in the result', () => {
      const content = [makeDeck([makeSeat({ number: '1A' })])];
      const result = service.compareWithDecksSeatsInfo(['1a', 'zz'], content);
      expect(result.existingSeatLabels).toEqual(['1A']);
      expect(result.nonExistingSeatLabels).toEqual(['ZZ']);
    });

    it('should ignore non-seat entities (aisles, bulks) when matching', () => {
      const content = [makeDeck([makeAisle('aisle-0'), makeSeat({ number: '1A' })])];
      const result = service.compareWithDecksSeatsInfo(['1A'], content);
      expect(result.existingSeatLabels).toEqual(['1A']);
      expect(result.nonExistingSeatLabels).toEqual([]);
    });

    it('should return empty buckets when no labels are provided', () => {
      const content = [makeDeck([makeSeat({ number: '1A' })])];
      expect(service.compareWithDecksSeatsInfo([], content)).toEqual({
        existingSeatLabels: [],
        nonExistingSeatLabels: [],
      });
    });

    it('should return empty buckets when decks are empty', () => {
      expect(service.compareWithDecksSeatsInfo(['1A'], [])).toEqual({
        existingSeatLabels: [],
        nonExistingSeatLabels: [],
      });
    });
  });

  // ─── getSeatMapData ───────────────────────────────────────────────────────

  describe('getSeatMapData', () => {
    const flight = { id: 'f1', airlineCode: 'UA', flightNo: '953' } as IFlight;
    const config = { lang: 'EN' } as IConfig;

    function serviceWithApiResponse(response: IApiSeatmapResponse): JetsSeatMapService {
      const apiService = { getSeatmapData: async () => response } as unknown as JetsSeatMapApiService;
      return new JetsSeatMapService(apiService, new JetsSeatMapPreparerService());
    }

    it('sends all host flight fields, with lang and units from the config', async () => {
      const getSeatmapData = vi.fn().mockResolvedValue({});
      const apiService = { getSeatmapData } as unknown as JetsSeatMapApiService;
      const hostFlight = { ...flight, exitRowsLeft: [10, 20], exitRowsRight: [12], extra: 'x', lang: 'FR' };
      await new JetsSeatMapService(apiService, new JetsSeatMapPreparerService()).getSeatMapData(
        hostFlight,
        undefined,
        undefined,
        { ...config, units: 'metric' }
      );
      expect(getSeatmapData.mock.calls[0][0]).toEqual({ ...hostFlight, lang: 'EN', units: 'metric' });
    });

    it('returns the plane data from the API as is', async () => {
      const plane = { id: 'p1', brand: 'Boeing', model: '788', noseType: 'B787' };
      const result = await serviceWithApiResponse({ plane }).getSeatMapData(flight, undefined, undefined, config);
      expect(result.plane).toBe(plane);
    });

    it('keeps plane: null when the API sends null', async () => {
      const response = { plane: null } as unknown as IApiSeatmapResponse;
      const result = await serviceWithApiResponse(response).getSeatMapData(flight, undefined, undefined, config);
      expect(result.plane).toBeNull();
    });

    it('prepares the same content again from the saved API answer and does not change the answer', async () => {
      const response: IApiSeatmapResponse = {
        decks: [
          {
            rows: [
              {
                number: 2,
                topOffset: 150,
                seatScheme: 'S-S',
                classCode: 'E',
                seats: [{ letter: 'A' }, { letter: 'B' }],
              },
              { number: 1, topOffset: 0, seatScheme: 'S-S', classCode: 'E', seats: [{ letter: 'A' }, { letter: 'B' }] },
            ],
          },
        ],
      };
      const before = JSON.stringify(response);
      const mapConfig = { ...config, width: 400 };
      const svc = serviceWithApiResponse(response);
      const withoutIds = (content: IDeckData[]) => JSON.stringify(content, (k, v) => (k === 'uniqId' ? undefined : v));

      const loaded = await svc.getSeatMapData(flight, undefined, undefined, mapConfig);
      const again = svc.prepareSeatMapData(loaded.apiResponse!, flight, undefined, undefined, mapConfig);

      expect(withoutIds(again.content)).toBe(withoutIds(loaded.content));
      expect(again.availableCabins).toEqual(loaded.availableCabins);
      expect(JSON.stringify(response)).toBe(before);
    });
  });
});
