import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapService } from '../../services/jets-seat-map.service';
import { IConfig, IDeckData, IFlight, IPassenger, ISeatData, TSeatAvailability } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

// Selection state when the host passes a new `availability` or `passengers`
// list. Uses the real service, only the API load is replaced.

const flight: IFlight = {
  id: 'flight-1',
  airlineCode: 'AA',
  flightNo: '100',
  departureDate: '2026-06-01',
  departure: 'JFK',
  arrival: 'LAX',
  cabinClass: 'A',
};

function makeConfig(overrides: Partial<IConfig> = {}): IConfig {
  return { width: 350, lang: 'EN', apiUrl: 'https://test.api', apiAppId: 'test', apiKey: 'key', ...overrides };
}

function makeSeat(number: string, letter: string): ISeatData {
  return {
    id: `seat-${number}`,
    letter,
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number,
    color: '#4CAF50',
    seatIconType: 0,
  };
}

function makeContent(): IDeckData[] {
  return [{ number: 1, rows: [{ id: 'row-1', seats: [makeSeat('1A', 'A'), makeSeat('1B', 'B')] }] }];
}

const AVAILABILITY: TSeatAvailability = [
  { label: '1A', price: 10, currency: 'USD' },
  { label: '1B', price: 10, currency: 'USD' },
];

describe('JetsSeatMapComponent: passengers and seat selection', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;

  const seat = (number: string) => component.content[0].rows[0].seats.find(s => s.number === number)!;
  const passenger = (id: string) => component.passengersList.find(p => p.id === id)!;

  async function load(inputs: { availability?: TSeatAvailability; passengers?: IPassenger[]; config?: IConfig }) {
    fixture.componentRef.setInput('flight', flight);
    fixture.componentRef.setInput('config', inputs.config ?? makeConfig());
    if (inputs.availability) fixture.componentRef.setInput('availability', inputs.availability);
    if (inputs.passengers) fixture.componentRef.setInput('passengers', inputs.passengers);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function set(name: 'availability' | 'passengers', value: unknown) {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent, HttpClientTestingModule],
    }).compileComponents();

    const service = TestBed.inject(JetsSeatMapService);
    vi.spyOn(service, 'getSeatMapData').mockImplementation(async () => ({
      content: makeContent(),
      availableCabins: [],
    }));

    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
  });

  it('keeps a selected seat selected after a new availability', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1' }] });
    component.onTooltipSelect(seat('1A'));

    set('availability', [{ label: '1A', price: 20, currency: 'USD' }, AVAILABILITY[1]]);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);
    expect(seat('1A').passenger?.id).toBe('p1');
    expect(passenger('p1').seat?.seatLabel).toBe('1A');
  });

  it('frees the passenger when a new availability makes the seat unavailable', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1' }] });
    component.onTooltipSelect(seat('1A'));

    set('availability', [AVAILABILITY[1]]);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.unavailable);
    expect(seat('1A').passenger).toBeNull();
    expect(passenger('p1').seat).toBeNull();
    expect(component.isSelectAvailable).toBe(true);
  });

  it('makes a seat available when the new passengers list no longer holds it', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }] });
    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);

    set('passengers', [{ id: 'p1', seat: { seatLabel: '1B' } }]);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.available);
    expect(seat('1A').passenger).toBeNull();
    expect(seat('1B').status).toBe(ENTITY_STATUS_MAP.selected);
  });

  it('makes every selected seat available for an empty passengers list', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }] });

    set('passengers', []);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.available);
  });

  it('drops the seat of a passenger that points to an unavailable seat on load', async () => {
    const spy = vi.fn();
    component.passengersChanged.subscribe(spy);

    await load({ availability: [AVAILABILITY[1]], passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }] });

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.unavailable);
    expect(passenger('p1').seat).toBeNull();
    expect(spy).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'p1', seat: null })]);
  });

  it('works without a passengers input when availability changes', async () => {
    await load({ availability: AVAILABILITY });

    set('availability', [AVAILABILITY[0]]);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.available);
    expect(seat('1B').status).toBe(ENTITY_STATUS_MAP.unavailable);
    expect(component.passengersList).toEqual([]);
  });

  it('keeps host-managed seats with externalPassengerManagement', async () => {
    await load({
      config: makeConfig({ externalPassengerManagement: true }),
      availability: AVAILABILITY,
      passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }],
    });
    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);

    set('availability', [{ label: '1A', price: 20, currency: 'USD' }, AVAILABILITY[1]]);
    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);

    set('passengers', [{ id: 'p1' }]);
    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.available);
  });

  it('sends no passengersChanged when availability or passengers change', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }] });
    const passengersChanged = vi.fn();
    const tooltipChanged = vi.fn();
    component.passengersChanged.subscribe(passengersChanged);
    component.activeTooltipChanged.subscribe(tooltipChanged);

    set('passengers', [{ id: 'p1' }]);
    set('availability', [AVAILABILITY[1]]);

    expect(passengersChanged).not.toHaveBeenCalled();
    expect(tooltipChanged).toHaveBeenCalledTimes(1); // availability only, as before
  });

  describe('select buttons in the list view and in the tooltip', () => {
    const LIST = makeConfig({ width: 700, wcag: { alternativeView: 'list' } });
    const ADT: IPassenger = { id: 'p1', passengerType: 'ADT' };
    const all = (selector: string) =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(selector));
    const listButtons = () =>
      (all('sm-jets-seat-list tbody button') as HTMLButtonElement[]).map(b => [
        b.textContent?.trim(),
        b.disabled ? 'off' : 'on',
        b.getAttribute('aria-label'),
      ]);
    const openTooltip = () => {
      component.onSeatClick({ seat: seat('1A'), element: fixture.nativeElement });
      fixture.detectChanges();
    };

    it('list without availability and passengers: buttons are off with a reason', async () => {
      await load({ config: LIST });
      const off = ['Select', 'off', 'Select, No passenger available to select'];
      expect(listButtons()).toEqual([off, off]);
    });

    it('list without availability: a waiting passenger can select and unselect a seat', async () => {
      await load({ config: LIST, passengers: [ADT] });
      const spy = vi.fn();
      component.seatSelected.subscribe(spy);
      expect(listButtons()[0]).toEqual(['Select', 'on', null]);

      all('sm-jets-seat-list tbody button')[0].click();
      fixture.detectChanges();
      expect(spy.mock.calls[0][0][0].seat.seatLabel).toBe('1A');
      expect(listButtons().map(b => b.slice(0, 2))).toEqual([
        ['Unselect', 'on'],
        ['Select', 'off'],
      ]);

      all('sm-jets-seat-list tbody button')[0].click();
      fixture.detectChanges();
      expect(passenger('p1').seat).toBeFalsy();
      expect(listButtons()[1]).toEqual(['Select', 'on', null]);
    });

    it('list with an empty availability: every seat is "Unavailable"', async () => {
      await load({ config: LIST, availability: [], passengers: [ADT] });
      const off = ['Unavailable', 'off', null];
      expect(listButtons()).toEqual([off, off]);
    });

    it('list: a seat for another passenger type is off with a reason', async () => {
      await load({
        config: LIST,
        availability: [{ ...AVAILABILITY[0], onlyForPassengerType: ['CHD', 'INF'] }, AVAILABILITY[1]],
        passengers: [ADT],
      });
      expect(listButtons()).toEqual([
        ['USD 10', 'off', 'USD 10, The seat is only for: children, infants'],
        ['USD 10', 'on', null],
      ]);
    });

    it('list: with no passenger left that reason comes before the passenger type', async () => {
      await load({ config: LIST, availability: [{ ...AVAILABILITY[0], onlyForPassengerType: ['CHD'] }] });
      expect(listButtons()[0][2]).toBe('USD 10, No passenger available to select');
    });

    it('tooltip without availability shows the buttons; Select is on only with a waiting passenger', async () => {
      await load({ passengers: [ADT] });
      openTooltip();
      expect(all('sm-jets-tooltip .jets-tooltip--btns-block button').length).toBe(2);
      expect(all('sm-jets-tooltip [aria-disabled="true"]').length).toBe(0);

      set('passengers', []);
      openTooltip();
      expect(all('sm-jets-tooltip .jets-tooltip--btns-block button').length).toBe(2);
      expect(all('sm-jets-tooltip [aria-disabled="true"]').length).toBe(1);
    });

    it('a seat selected before availability arrives stays selected when it is listed', async () => {
      await load({ passengers: [ADT] });
      component.onTooltipSelect(seat('1A'));
      set('availability', AVAILABILITY);
      expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);
      expect(seat('1A').price).toBe(10);
      expect(passenger('p1').seat?.seatLabel).toBe('1A');
    });

    it('a seat selected before availability arrives is freed when it is not listed', async () => {
      await load({ passengers: [ADT] });
      component.onTooltipSelect(seat('1A'));
      set('availability', [AVAILABILITY[1]]);
      expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.unavailable);
      expect(passenger('p1').seat).toBeFalsy();
    });

    it.each([false, true])('the list view keeps config.width (horizontal: %s)', async horizontal => {
      await load({ config: { ...LIST, horizontal } });
      const map = all('.jets-seat-map')[0];
      expect(map.style.width).toBe('700px');
      expect(map.style.maxWidth).toBe('100%');
      fixture.componentRef.setInput('config', { ...LIST, horizontal, width: 400 });
      fixture.detectChanges();
      expect(map.style.width).toBe('400px');
    });

    it('the map view has no max-width', async () => {
      await load({});
      expect(all('.jets-seat-map')[0].style.maxWidth).toBe('');
    });
  });
});
