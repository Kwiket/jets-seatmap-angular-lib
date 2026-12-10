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
    expect(seat('1A').passenger).toBeUndefined();
    expect(passenger('p1').seat).toBeUndefined();
    expect(component.isSelectAvailable).toBe(true);
  });

  it('makes a seat available when the new passengers list no longer holds it', async () => {
    await load({ availability: AVAILABILITY, passengers: [{ id: 'p1', seat: { seatLabel: '1A' } }] });
    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.selected);

    set('passengers', [{ id: 'p1', seat: { seatLabel: '1B' } }]);

    expect(seat('1A').status).toBe(ENTITY_STATUS_MAP.available);
    expect(seat('1A').passenger).toBeUndefined();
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
    expect(passenger('p1').seat).toBeUndefined();
    expect(spy).toHaveBeenLastCalledWith([expect.not.objectContaining({ seat: expect.anything() })]);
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
});
