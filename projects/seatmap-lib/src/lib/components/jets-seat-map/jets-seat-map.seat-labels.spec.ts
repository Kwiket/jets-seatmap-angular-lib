/**
 * Seat screen reader name and state on a rendered map: with
 * `config.wcag.gridSemantics` on, selecting and unselecting a seat updates its
 * `aria-label` (passenger) and `aria-selected`; with the flag off seats carry
 * neither.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';

import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapService } from '../../services/jets-seat-map.service';
import { IConfig, IDeckData, ISeatData } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

function makeSeat(id: string, number: string, letter: string): ISeatData {
  return {
    id,
    letter,
    number,
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    color: '#4CAF50',
    seatIconType: 0,
  };
}

function makeDeck(): IDeckData {
  return {
    number: 1,
    rows: [{ id: 'row-1', seats: [makeSeat('s-1a', '1A', 'A'), makeSeat('s-1b', '1B', 'B')] }],
    extras: { exits: [], bulks: [], noseType: 'default' },
  };
}

function makeConfig(gridSemantics: boolean): IConfig {
  return {
    width: 350,
    lang: 'EN',
    apiUrl: 'https://test.api',
    apiAppId: 'test',
    apiKey: 'key',
    wcag: { gridSemantics },
  };
}

describe('JetsSeatMapComponent - seat screen reader name and state', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;

  beforeAll(() => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  async function setup(gridSemantics: boolean): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent, HttpClientTestingModule],
    }).compileComponents();
    const service = TestBed.inject(JetsSeatMapService);
    vi.spyOn(service, 'getSeatMapData').mockResolvedValue({ content: [makeDeck()], availableCabins: [] });

    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
    component.flight = {
      id: 'f-1',
      airlineCode: 'AA',
      flightNo: '100',
      departureDate: '2026-06-01',
      departure: 'JFK',
      arrival: 'LAX',
      cabinClass: 'A',
    };
    component.config = makeConfig(gridSemantics);
    component.passengers = [{ id: 'p1', passengerLabel: 'John Doe' }];
    await render();
  }

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  function seatButton(number: string): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector(
      `button[data-seat-number="${number}"]`
    ) as HTMLButtonElement;
  }

  function seatData(number: string): ISeatData {
    return component.content
      .flatMap(d => d.rows)
      .flatMap(r => r.seats)
      .find(s => s.number === number)!;
  }

  it('updates the label and aria-selected on select and unselect', async () => {
    await setup(true);
    expect(seatButton('1A').getAttribute('aria-label')).toBe('1A, window, available');
    expect(seatButton('1A').getAttribute('aria-selected')).toBe('false');

    component.onTooltipSelect(seatData('1A'));
    await render();
    expect(seatButton('1A').getAttribute('aria-label')).toBe('1A, window, selected for John Doe');
    expect(seatButton('1A').getAttribute('aria-selected')).toBe('true');

    component.onTooltipUnselect(seatData('1A'));
    await render();
    expect(seatButton('1A').getAttribute('aria-label')).toBe('1A, window, available');
    expect(seatButton('1A').getAttribute('aria-selected')).toBe('false');
  });

  it('sets no seat label or state when grid semantics are off', async () => {
    await setup(false);
    component.onTooltipSelect(seatData('1A'));
    await render();
    for (const number of ['1A', '1B']) {
      expect(seatButton(number).hasAttribute('aria-label')).toBe(false);
      expect(seatButton(number).hasAttribute('aria-selected')).toBe(false);
    }
  });
});
