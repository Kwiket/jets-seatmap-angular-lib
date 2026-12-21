import { describe, it, expect, beforeEach, afterEach, onTestFinished, vi } from 'vitest';
import { Component, Input, inject } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { JetsSeatMapComponent } from './jets-seat-map.component';
import { JetsSeatMapService } from '../../services/jets-seat-map.service';
import { resetCachedEnvironmentInfo } from '../../services/environment.service';
import { IConfig, IDeckData, IFlight, IPassenger, ISeatData, TSeatAvailability } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

// ─── Test data factories ────────────────────────────────────────────────────

function makeFlight(overrides: Partial<IFlight> = {}): IFlight {
  return {
    id: 'test-flight-1',
    airlineCode: 'AA',
    flightNo: '100',
    departureDate: '2026-06-01',
    departure: 'JFK',
    arrival: 'LAX',
    cabinClass: 'A',
    ...overrides,
  };
}

function makeConfig(overrides: Partial<IConfig> = {}): IConfig {
  return {
    width: 350,
    lang: 'EN',
    apiUrl: 'https://test.api',
    apiAppId: 'test',
    apiKey: 'key',
    ...overrides,
  };
}

function makeSeat(overrides: Partial<ISeatData> = {}): ISeatData {
  return {
    id: 'seat-0-0',
    letter: 'A',
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number: '1A',
    color: '#4CAF50',
    seatIconType: 0,
    ...overrides,
  };
}

function makeAisle(): ISeatData {
  return {
    id: 'aisle-0-1',
    letter: '',
    type: ENTITY_TYPE_MAP.aisle,
    status: ENTITY_STATUS_MAP.unavailable,
    size: 20,
  };
}

function makeDeckData(seats?: ISeatData[]): IDeckData {
  return {
    rows: [
      {
        id: 'row-0',
        seats: seats ?? [
          makeSeat({ id: 'seat-0-0', number: '1A', letter: 'A' }),
          makeAisle(),
          makeSeat({ id: 'seat-0-2', number: '1B', letter: 'B' }),
        ],
      },
    ],
    number: 1,
    extras: {
      exits: [{ type: 'left', topOffset: 0 }],
      bulks: [],
      noseType: 'default',
    },
  };
}

function makeMultiDeckData(): IDeckData[] {
  return [
    { ...makeDeckData(), number: 1, title: 'Upper deck' },
    {
      rows: [
        {
          id: 'row-1',
          seats: [makeSeat({ id: 'seat-1-0', number: '20A', letter: 'A' })],
        },
      ],
      number: 2,
      title: 'Lower deck',
    },
  ];
}

// ─── Custom parts for componentOverrides click tests ───────────────────────

@Component({
  selector: 'test-custom-seat',
  standalone: true,
  template: `<button type="button" class="custom-seat" (click)="onClick($event)">{{ data?.number }}</button>`,
})
class CustomSeatComponent {
  @Input() data?: ISeatData;
  @Input() colorTheme: unknown;
  @Input() showPrice: unknown;
  @Input() currencyOverride: unknown;
  @Input() scale: unknown;
  @Input() ariaLabel: unknown;
  @Input() ariaSelected: unknown;
  @Input() ariaDisabled: unknown;
  @Input() rovingTabindex: unknown;
  @Input() colIndex: unknown;
  @Input() rowIndex: unknown;
  @Input() lang: unknown;
  private map = inject(JetsSeatMapComponent);
  onClick(event: Event): void {
    this.map.onSeatClick({ seat: this.data!, element: event.currentTarget as HTMLElement, event });
  }
}

@Component({
  selector: 'test-custom-tooltip',
  standalone: true,
  template: `<div class="custom-tooltip">Custom tooltip</div>`,
})
class CustomTooltipComponent {
  @Input() data: unknown;
  @Input() isSelectAvailable: unknown;
  @Input() showActions: unknown;
  @Input() showPrice: unknown;
  @Input() colorTheme: unknown;
  @Input() rightToLeft: unknown;
  @Input() hiddenSeatFeatures: unknown;
  @Input() currencyOverride: unknown;
  @Input() showSelectRestrictionReason: unknown;
  @Input() dialogMode: unknown;
  @Input() sidePanel: unknown;
}

// ─── Mock JetsSeatMapService ────────────────────────────────────────────────────

function createMockJetsSeatMapService(content: IDeckData[] = [makeDeckData()]) {
  return {
    getSeatMapData: vi.fn().mockResolvedValue({ content, media: null, availableCabins: [] }),
    setAvailabilityHandler: vi.fn().mockReturnValue(content),
    setPassengersHandler: vi.fn().mockReturnValue(content),
    selectSeatHandler: vi.fn().mockReturnValue({ data: content, passengers: [] }),
    unselectSeatHandler: vi.fn().mockReturnValue({ data: content, passengers: [] }),
    getNextPassenger: vi.fn().mockReturnValue(null),
    addAbbrToPassengers: vi.fn().mockImplementation((p: IPassenger[] | undefined) => p ?? []),
    collectAvailableSeats: vi.fn().mockReturnValue([]),
    collectAllSeats: vi.fn().mockReturnValue([]),
    calculateTooltipData: vi.fn().mockReturnValue({
      seat: makeSeat(),
      top: 100,
      left: 50,
      nextPassenger: null,
      lang: 'EN',
    }),
    getDeckIndexBySeatLabel: vi.fn().mockReturnValue(0),
    compareWithDecksSeatsInfo: vi.fn().mockImplementation((labels: string[]) => ({
      existingSeatLabels: labels?.map(l => l.toUpperCase()) ?? [],
      nonExistingSeatLabels: [],
    })),
  };
}

// ─── Tests ──────────────────────────────────────────────────────────────────

describe('JetsSeatMapComponent', () => {
  let fixture: ComponentFixture<JetsSeatMapComponent>;
  let component: JetsSeatMapComponent;
  let mockService: ReturnType<typeof createMockJetsSeatMapService>;

  // jsdom does not implement scrollIntoView — stub it so _jumpToSeat doesn't crash
  // when triggered through ngOnChanges.
  beforeAll(() => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
  });

  beforeEach(async () => {
    mockService = createMockJetsSeatMapService();

    await TestBed.configureTestingModule({
      imports: [JetsSeatMapComponent, HttpClientTestingModule],
      providers: [{ provide: JetsSeatMapService, useValue: mockService }],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsSeatMapComponent);
    component = fixture.componentInstance;
    component.flight = makeFlight();
    component.config = makeConfig();
  });

  // ─── Rendering tests ───────────────────────────────────────────────────

  describe('Rendering', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should show loading state initially', () => {
      fixture.detectChanges();
      const el = fixture.nativeElement as HTMLElement;
      // Before data loads, shows not-init or loading component
      expect(el.querySelector('.jets-seat-map')).toBeTruthy();
    });

    it('should render seat map after data loads', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.isSeatMapInited).toBe(true);
      expect(component.content).toHaveLength(1);
    });

    it('should apply container width from config', async () => {
      component.config = makeConfig({ width: 500 });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const mapEl = fixture.nativeElement.querySelector('.jets-seat-map') as HTMLElement;
      expect(mapEl.style.width).toBe('500px');
    });

    it('should apply background color from color theme', async () => {
      component.config = makeConfig({
        colorTheme: { seatMapBackgroundColor: '#FF0000' },
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const mapEl = fixture.nativeElement.querySelector('.jets-seat-map') as HTMLElement;
      expect(mapEl.style.backgroundColor).toBe('rgb(255, 0, 0)');
    });

    it('should show no-data state when content is empty', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [],
        media: null,
        availableCabins: [],
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.isSeatMapInited).toBe(true);
      expect(component.content).toHaveLength(0);
      const noData = fixture.nativeElement.querySelector('sm-jets-no-data');
      expect(noData).toBeTruthy();
    });

    it('should show only the no-data view on API failure, without the error text (React parity)', async () => {
      mockService.getSeatMapData.mockRejectedValue(new Error('postData: 500 - Server Error'));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.error).toBe('postData: 500 - Server Error');
      expect(fixture.nativeElement.querySelector('sm-jets-no-data')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.jets-seat-map__error')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('Server Error');
    });

    it('should not render if flight has no id', async () => {
      component.flight = makeFlight({ id: '' });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(mockService.getSeatMapData).not.toHaveBeenCalled();
    });
  });

  // ─── Prop variations ──────────────────────────────────────────────────

  describe('Prop variations', () => {
    it('should pass availability to service', async () => {
      const availability: TSeatAvailability = [{ label: '1A', price: 50, currency: 'USD' }];
      component.availability = availability;
      fixture.detectChanges();
      await fixture.whenStable();

      expect(mockService.getSeatMapData).toHaveBeenCalledWith(
        component.flight,
        availability,
        expect.anything(),
        expect.anything()
      );
    });

    it('should pass passengers to service', async () => {
      const passengers: IPassenger[] = [{ id: 'p1', passengerLabel: 'Test' }];
      component.passengers = passengers;
      fixture.detectChanges();
      await fixture.whenStable();

      expect(mockService.addAbbrToPassengers).toHaveBeenCalledWith(passengers);
    });

    it('should set active deck index from input after load', async () => {
      mockService.getSeatMapData.mockResolvedValue({ content: makeMultiDeckData(), media: null, availableCabins: [] });
      component.currentDeckIndex = 1;
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component.activeDeckIndex).toBe(1);
    });

    it('should turn the horizontal map once: -90deg left to right, 90deg right to left', () => {
      component.config = makeConfig({ horizontal: true });
      expect(component.mapTransform).toBe('rotate(-90deg) translateX(-100%)');

      component.config = makeConfig({ horizontal: true, rightToLeft: true });
      expect(component.mapTransform).toBe('rotate(90deg) translateY(-100%)');
    });

    it('should not mirror seat layout when config.rightToLeft is true', () => {
      component.config = makeConfig({ rightToLeft: true });
      fixture.detectChanges();

      // RTL should NOT apply CSS direction to the container — that would
      // flip the row order and mirror seat labels. RTL affects only tooltip
      // text and horizontal-mode orientation.
      const containerEl = fixture.nativeElement.querySelector('.jets-seat-map');
      expect(containerEl?.style?.direction || '').toBe('');
      expect(component.resolvedConfig.rightToLeft).toBe(true);
    });

    it('should default builtInTooltip to true', () => {
      expect(component.resolvedConfig.builtInTooltip).toBe(true);
    });

    it('should default builtInDeckSelector to true', () => {
      expect(component.resolvedConfig.builtInDeckSelector).toBe(true);
    });

    it('should default visibleFuselage to true', () => {
      expect(component.resolvedConfig.visibleFuselage).toBe(true);
    });

    it('should use provided lang', () => {
      component.config = makeConfig({ lang: 'DE' });
      expect(component.lang).toBe('DE');
    });

    it('should default to EN lang', () => {
      expect(component.lang).toBe('EN');
    });
  });

  // ─── Output events ────────────────────────────────────────────────────

  describe('Output events', () => {
    it('should emit seatMapInited after successful load', async () => {
      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      // seatMapInited is dispatched via setTimeout(0) to capture DOM size
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          decksCount: 1,
          currentDeckIndex: 0,
        })
      );
    });

    it('should emit layoutUpdated after load', async () => {
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(spy).toHaveBeenCalled();
    });

    it('should emit loadError on API failure', async () => {
      mockService.getSeatMapData.mockRejectedValue(new Error('getData: 403 - Forbidden'));

      const spy = vi.fn();
      component.loadError.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(spy).toHaveBeenCalled();
      expect(spy.mock.calls[0][0]).toContain('403');
    });

    it('should emit tooltipRequested on seat click', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const spy = vi.fn();
      component.tooltipRequested.subscribe(spy);

      const seat = makeSeat();
      const el = document.createElement('div');
      component.onSeatClick({ seat, element: el });

      // Public emit shape mirrors the React-parity integrator contract:
      //   - `number → label`, layout-only fields (`id`, `size`, `topOffset`,
      //     `leftOffset`, `cabinTitle`) stripped.
      //   - `classType` becomes the full word ('Economy', 'Business', …).
      //   - `priceValue` carries the raw number; `price` becomes a formatted string.
      //   - features/measurements default to empty arrays.
      //   - `passengerTypes` defaults to React's `['ADT', 'CHD', 'INF']`.
      //   - `rotation` is present and defaults to 'n' (React fixtures).
      const { id: _id, size: _size, number: _number, ...rest } = seat;
      const expectedSeat = {
        ...rest,
        label: seat.number,
        classCode: 'E',
        classType: 'Economy',
        color: seat.color,
        originalColor: seat.color,
        passengerTypes: ['ADT', 'CHD', 'INF'],
        rotation: 'n',
        features: [],
        measurements: [],
        additionalProps: [],
      };
      expect(spy).toHaveBeenCalledWith({ seat: expectedSeat, element: el, event: undefined });
    });

    it('should emit seatSelected after seat selection', async () => {
      const updatedPassengers = [{ id: 'p1', seat: { price: 50, seatLabel: '1A' } }];
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: updatedPassengers,
      });

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const spy = vi.fn();
      component.seatSelected.subscribe(spy);

      component.onTooltipSelect(makeSeat());
      expect(spy).toHaveBeenCalledWith(updatedPassengers);
    });

    it('should emit seatUnselected after seat unselection', async () => {
      const updatedPassengers = [{ id: 'p1' }];
      mockService.unselectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: updatedPassengers,
      });

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const spy = vi.fn();
      component.seatUnselected.subscribe(spy);

      component.onTooltipUnselect(makeSeat());
      expect(spy).toHaveBeenCalledWith(updatedPassengers);
    });

    it('onTooltipUnselect is a no-op when the occupant is readOnly (React parity)', async () => {
      // React parity: TooltipGlobal.view.js disables the Unselect button, and
      // the SeatMap container itself never reaches unselectSeatHandler for a
      // readOnly passenger. This test guards the container path: even if a
      // viewOverride dispatched the click, we must not unseat the passenger.
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const spy = vi.fn();
      component.seatUnselected.subscribe(spy);

      const readOnlyOccupant: IPassenger = { id: 'p0', passengerLabel: 'Alex', readOnly: true };
      component.onTooltipUnselect(makeSeat({ passenger: readOnlyOccupant }));

      expect(spy).not.toHaveBeenCalled();
      expect(mockService.unselectSeatHandler).not.toHaveBeenCalled();
    });

    it('should emit deckChanged on deck selection', () => {
      const spy = vi.fn();
      component.deckChanged.subscribe(spy);

      component.onDeckSelect(1);
      expect(spy).toHaveBeenCalledWith(1);
      expect(component.activeDeckIndex).toBe(1);
    });

    it('should emit seatMouseEnter', () => {
      const spy = vi.fn();
      component.seatMouseEnter.subscribe(spy);

      const event = { seat: makeSeat(), element: document.createElement('div') };
      component.onSeatMouseEnter(event);
      expect(spy).toHaveBeenCalledWith(event);
    });

    // React parity (JetsSeat.js:128-129, SeatMap.js:408-414): the outward
    // `onSeatMouseLeave` callback only fires through `onTooltipClose`, and the
    // DOM mouseleave listener that calls it is attached only when
    // `tooltipOnHover === true`. The React test
    // `JetsSeat.integration.test.js:38-54` codifies this — "should not trigger
    // onMouseEnter and onMouseLeave handlers by default".
    it('should emit seatMouseLeave with the enriched (prepared) seat shape when tooltipOnHover=true', () => {
      component.config = makeConfig({ tooltipOnHover: true });
      const spy = vi.fn();
      component.seatMouseLeave.subscribe(spy);

      const seat = makeSeat();
      const element = document.createElement('div');
      component.onSeatMouseLeave({ seat, element });

      // React-parity: mouseLeave runs through prepareSeatDataForEmit, so the
      // payload uses the public shape (`label`, full `classType`, default
      // passengerTypes, empty arrays) — not the raw internal seat.
      expect(spy).toHaveBeenCalledTimes(1);
      const arg = spy.mock.calls[0][0];
      expect(arg.element).toBe(element);
      expect(arg.seat.label).toBe(seat.number);
      expect(arg.seat.classType).toBe('Economy');
      expect(arg.seat.passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
      expect(arg.seat.features).toEqual([]);
      expect(arg.seat).not.toHaveProperty('id');
      expect(arg.seat).not.toHaveProperty('size');
      // React-parity: rotation is present with 'n' (north / no-rotation) default.
      expect(arg.seat.rotation).toBe('n');
    });

    it('should NOT emit seatMouseLeave when tooltipOnHover is unset/false', () => {
      // Default config has no tooltipOnHover — emit must be suppressed.
      const spy = vi.fn();
      component.seatMouseLeave.subscribe(spy);

      component.onSeatMouseLeave({ seat: makeSeat(), element: document.createElement('div') });
      expect(spy).not.toHaveBeenCalled();

      component.config = makeConfig({ tooltipOnHover: false });
      component.onSeatMouseLeave({ seat: makeSeat(), element: document.createElement('div') });
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // ─── Multi-deck support ───────────────────────────────────────────────

  describe('Multi-deck support', () => {
    beforeEach(async () => {
      const multiDeck = makeMultiDeckData();
      mockService.getSeatMapData.mockResolvedValue({
        content: multiDeck,
        media: null,
        availableCabins: [],
      });

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('should render multiple decks', () => {
      expect(component.content).toHaveLength(2);
    });

    it('should show deck numbers for multi-deck', () => {
      expect(component.showDeckNumbers).toBe(true);
    });

    it('should show deck selector by default for multi-deck', () => {
      expect(component.showDeckSelector).toBe(true);
    });

    it('should switch decks when onDeckSelect is called', () => {
      component.onDeckSelect(1);
      expect(component.activeDeckIndex).toBe(1);
    });

    it('should show single deck in singleDeckMode', () => {
      component.config = makeConfig({ singleDeckMode: true });
      expect(component.visibleDecks).toHaveLength(1);
    });

    // Horizontal LTR reverses the stacking order so decks read correctly once
    // the rotor is rotated 90deg (mirrors React PlaneBody decks.reverse()).
    it('reverses deck order in horizontal LTR (stacked multi-deck)', () => {
      component.config = makeConfig({ singleDeckMode: false, horizontal: true, rightToLeft: false });
      expect(component.visibleDecks.map(d => d.number)).toEqual([2, 1]);
    });

    it('keeps deck order in horizontal RTL', () => {
      component.config = makeConfig({ singleDeckMode: false, horizontal: true, rightToLeft: true });
      expect(component.visibleDecks.map(d => d.number)).toEqual([1, 2]);
    });

    it('keeps deck order in vertical multi-deck', () => {
      component.config = makeConfig({ singleDeckMode: false, horizontal: false });
      expect(component.visibleDecks.map(d => d.number)).toEqual([1, 2]);
    });

    it('should hide deck selector when builtInDeckSelector is false', () => {
      component.config = makeConfig({ builtInDeckSelector: false });
      expect(component.showDeckSelector).toBe(false);
    });

    // Like the React lib (SeatMap.js:277-278, 905): the selector exists only
    // in single-deck mode and never in the list view.
    it('should hide deck selector when singleDeckMode is false', () => {
      fixture.componentRef.setInput('config', makeConfig({ singleDeckMode: false }));
      fixture.detectChanges();
      expect(component.showDeckSelector).toBe(false);
      expect(fixture.nativeElement.querySelector('.jets-deck-selector')).toBeNull();
    });

    it('should hide deck selector in the list view', () => {
      fixture.componentRef.setInput('config', makeConfig({ wcag: { alternativeView: 'list' } }));
      fixture.detectChanges();
      expect(component.showDeckSelector).toBe(false);
      expect(fixture.nativeElement.querySelector('.jets-deck-selector')).toBeNull();
    });

    it('renders the deck selector inside the map, with no header strip above it', () => {
      const selector = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(selector.closest('.jets-seat-map')).toBeTruthy();
      expect(fixture.nativeElement.querySelector('.jets-seatmap-header')).toBeNull();
    });

    it('places the deck selector top-right in RTL', () => {
      fixture.componentRef.setInput('config', makeConfig({ rightToLeft: true }));
      fixture.detectChanges();
      const selector = fixture.nativeElement.querySelector('.jets-deck-selector') as HTMLElement;
      expect(selector.style.right).toBe('0px');
      expect(selector.style.left).toBe('auto');
    });

    it('moves the view toggle to the left in RTL', () => {
      fixture.componentRef.setInput('config', makeConfig({ rightToLeft: true, wcag: { alternativeView: 'auto' } }));
      fixture.detectChanges();
      const toggle = fixture.nativeElement.querySelector('.jets-seat-map__view-toggle') as HTMLElement;
      expect(toggle.classList).toContain('jets-seat-map__view-toggle--rtl');
    });

    it('should not show deck selector with only one deck', async () => {
      mockService.getSeatMapData.mockResolvedValue({ content: [makeDeckData()], media: null, availableCabins: [] });
      component.flight = makeFlight({ id: 'one-deck' });
      component.ngOnChanges({
        flight: { previousValue: null, currentValue: component.flight, firstChange: false, isFirstChange: () => false },
      } as any);
      await fixture.whenStable();
      fixture.detectChanges();
      expect(component.showDeckSelector).toBe(false);
    });
  });

  describe('currentDeckIndex on load (React parity)', () => {
    const loadWith = async (index: number, config: Partial<IConfig> = {}) => {
      mockService.getSeatMapData.mockResolvedValue({ content: makeMultiDeckData(), media: null, availableCabins: [] });
      component.config = makeConfig(config);
      component.currentDeckIndex = index;
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);
      fixture.detectChanges();
      await fixture.whenStable();
      await new Promise(r => setTimeout(r, 0));
      fixture.detectChanges();
      return spy;
    };

    it('opens the given deck', async () => {
      const spy = await loadWith(1);
      expect(component.activeDeckIndex).toBe(1);
      expect(spy.mock.calls[0][0]).toMatchObject({ currentDeckIndex: 1 });
    });

    for (const bad of [5, -1, 1.5]) {
      it(`ignores ${bad} (out of range): deck 1 is shown, never an empty map`, async () => {
        const spy = await loadWith(bad);
        expect(component.activeDeckIndex).toBe(0);
        expect(component.visibleDecks).toHaveLength(1);
        expect(spy.mock.calls[0][0]).toMatchObject({ currentDeckIndex: 0 });
      });
    }

    it('is ignored when singleDeckMode is false', async () => {
      await loadWith(1, { singleDeckMode: false });
      expect(component.activeDeckIndex).toBe(0);
    });

    it('is ignored on a later change when singleDeckMode is false', async () => {
      await loadWith(0, { singleDeckMode: false });
      component.currentDeckIndex = 1;
      component.ngOnChanges({
        currentDeckIndex: { previousValue: 0, currentValue: 1, firstChange: false, isFirstChange: () => false },
      } as any);
      expect(component.activeDeckIndex).toBe(0);
    });
  });

  describe('horizontal + rightToLeft scroll (React parity)', () => {
    let box: HTMLElement;
    beforeEach(() => {
      // The integrator's box around the map; jsdom has no layout, so fake a
      // scrollable width.
      box = document.createElement('div');
      Object.defineProperty(box, 'scrollWidth', { value: 2000 });
      box.appendChild(fixture.nativeElement);
      document.body.appendChild(box);
      mockService.getSeatMapData.mockResolvedValue({ content: makeMultiDeckData(), media: null, availableCabins: [] });
    });
    afterEach(() => box.remove());

    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      for (let i = 0; i < 3; i++) await new Promise(r => setTimeout(r, 0));
    };

    it('scrolls the box around the map to the right end after load and after a deck switch', async () => {
      component.config = makeConfig({ horizontal: true, rightToLeft: true });
      await settle();
      expect(box.scrollLeft).toBe(2000);

      box.scrollLeft = 0;
      component.onDeckSelect(1);
      await settle();
      expect(box.scrollLeft).toBe(2000);
    });

    for (const config of [
      { horizontal: true, rightToLeft: false },
      { horizontal: false, rightToLeft: true },
    ]) {
      it(`does not scroll with ${JSON.stringify(config)}`, async () => {
        component.config = makeConfig(config);
        await settle();
        expect(box.scrollLeft).toBe(0);
      });
    }
  });

  // ─── Tooltip state ────────────────────────────────────────────────────

  describe('Tooltip', () => {
    it('should open tooltip on seat click', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(component.activeTooltip).toBeTruthy();
    });

    it('should close tooltip on onTooltipClose', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(component.activeTooltip).toBeTruthy();

      component.onTooltipClose();
      expect(component.activeTooltip).toBeNull();
    });

    it('should close tooltip on deck switch', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      component.onDeckSelect(1);
      expect(component.activeTooltip).toBeNull();
    });

    it('should close tooltip after seat selection', async () => {
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [],
      });

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      component.onTooltipSelect(makeSeat());
      expect(component.activeTooltip).toBeNull();
    });
  });

  // ─── Tooltip focus return (commit 11 / WCAG 2.4.3) ────────────────────
  describe('Tooltip focus return', () => {
    beforeEach(() => {
      // Focus return belongs to keyboard navigation (React parity).
      component.config = makeConfig({ wcag: { gridSemantics: true, keyboardNavigation: true } });
    });

    it('_showTooltip records the trigger element as _lastTriggerElement', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const trigger = document.createElement('div');
      component.onSeatClick({ seat: makeSeat(), element: trigger });

      // Field is private; cast to any in the test only.
      expect((component as any)._lastTriggerElement).toBe(trigger);
    });

    it('onTooltipClose schedules a focus restoration on the focused grid cell', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const trigger = document.createElement('button');
      const focusCellSpy = vi.spyOn(component as any, '_focusCell').mockImplementation(() => {});

      vi.useFakeTimers();
      try {
        component.onSeatClick({ seat: makeSeat(), element: trigger });
        (component as any).focusedCell = { deckIdx: 0, rowIdx: 2, colIdx: 1 };
        component.onTooltipClose();
        // Restoration is deferred via setTimeout(0) so the tooltip DOM has
        // time to detach before focus moves.
        expect(focusCellSpy).not.toHaveBeenCalled();
        vi.advanceTimersByTime(10);
        expect(focusCellSpy).toHaveBeenCalledWith({ deckIdx: 0, rowIdx: 2, colIdx: 1 });
        // After restoration, the stored reference is cleared.
        expect((component as any)._lastTriggerElement).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });

    it('returns no focus with keyboardNavigation off, even with tooltipDialog on', async () => {
      component.config = makeConfig({ wcag: { gridSemantics: true, tooltipDialog: true } });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const focusCellSpy = vi.spyOn(component as any, '_focusCell').mockImplementation(() => {});
      vi.useFakeTimers();
      try {
        component.onSeatClick({ seat: makeSeat(), element: document.createElement('button') });
        component.onTooltipClose();
        vi.advanceTimersByTime(10);
        expect(focusCellSpy).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('Escape follows keyboardNavigation (React parity)', () => {
    const openTooltip = () => ({ seat: makeSeat(), top: 0, left: 0, nextPassenger: null, lang: 'EN' }) as any;

    it('grid Escape closes the tooltip with keyboardNavigation on and tooltipDialog off', () => {
      component.config = makeConfig({ wcag: { gridSemantics: true, keyboardNavigation: true } });
      component.activeTooltip = openTooltip();
      const closeSpy = vi.spyOn(component, 'onTooltipClose');
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeSpy).toHaveBeenCalled();
    });

    it('grid Escape does nothing with tooltipDialog on and keyboardNavigation off', () => {
      component.config = makeConfig({ wcag: { gridSemantics: true, tooltipDialog: true } });
      component.activeTooltip = openTooltip();
      const closeSpy = vi.spyOn(component, 'onTooltipClose');
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeSpy).not.toHaveBeenCalled();
    });

    it('tooltip Escape follows the same rule', () => {
      const closeSpy = vi.spyOn(component, 'onTooltipClose');
      component.config = makeConfig({ wcag: { gridSemantics: true, tooltipDialog: true } });
      component.onTooltipHostEscape(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeSpy).not.toHaveBeenCalled();
      component.config = makeConfig({ wcag: { gridSemantics: true, keyboardNavigation: true } });
      component.onTooltipHostEscape(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Click on a seat that is not interactive (React parity)', () => {
    beforeEach(async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('emits tooltipRequested once and opens no tooltip', () => {
      const spy = vi.fn();
      component.tooltipRequested.subscribe(spy);
      component.onSeatClick({
        seat: makeSeat({ number: '9A', status: 'unavailable' }),
        element: document.createElement('div'),
      });
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].seat.status).toBe('unavailable');
      expect(component.activeTooltip).toBeNull();
    });

    it('does nothing in hover mode (no select, no event)', () => {
      // Force a non-touch environment: hover mode only applies there.
      resetCachedEnvironmentInfo();
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      const touchDescriptor = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');
      if (touchDescriptor) delete proto['ontouchstart'];
      Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, get: () => 0 });
      onTestFinished(() => {
        if (touchDescriptor) Object.defineProperty(proto, 'ontouchstart', touchDescriptor);
        resetCachedEnvironmentInfo();
      });

      component.config = makeConfig({ tooltipOnHover: true });
      const requested = vi.fn();
      const selected = vi.fn();
      component.tooltipRequested.subscribe(requested);
      component.seatSelected.subscribe(selected);
      component.onSeatClick({
        seat: makeSeat({ number: '9A', status: 'unavailable' }),
        element: document.createElement('div'),
      });
      expect(requested).not.toHaveBeenCalled();
      expect(selected).not.toHaveBeenCalled();
    });
  });

  describe('grid keyboard navigation vs open dialog', () => {
    beforeEach(async () => {
      // `enabled` turns on gridSemantics + keyboardNavigation + tooltipDialog;
      // tooltipOnHover stays false, so any open tooltip is an activation dialog.
      component.config = makeConfig({ wcag: { enabled: true } });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      // Deterministic 1×2 grid so ArrowRight has a seat to move to.
      (component as any).content = [
        { rows: [{ id: 'r0', seats: [makeSeat({ number: '1A' }), makeSeat({ number: '1B' })] }] },
      ];
      (component as any).focusedCell = { deckIdx: 0, rowIdx: 0, colIdx: 0 };
    });

    it('ArrowRight moves the focused cell when no tooltip is open', () => {
      component.activeTooltip = null;
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect((component as any).focusedCell).toEqual({ deckIdx: 0, rowIdx: 0, colIdx: 1 });
    });

    it('ArrowRight does NOT move the grid while an activation dialog is open', () => {
      component.activeTooltip = { seat: makeSeat() } as any;
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect((component as any).focusedCell).toEqual({ deckIdx: 0, rowIdx: 0, colIdx: 0 });
    });
  });

  // ─── Edge cases ───────────────────────────────────────────────────────

  describe('Edge cases', () => {
    it('should handle undefined availability gracefully', async () => {
      component.availability = undefined;
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.isSeatMapInited).toBe(true);
    });

    it('should handle undefined passengers gracefully', async () => {
      component.passengers = undefined;
      fixture.detectChanges();
      await fixture.whenStable();

      expect(component.isSeatMapInited).toBe(true);
    });

    it('should handle empty flight object', async () => {
      component.flight = makeFlight({ id: '' });
      fixture.detectChanges();
      await fixture.whenStable();

      expect(mockService.getSeatMapData).not.toHaveBeenCalled();
    });

    it('should ignore stale responses after flight change', async () => {
      // Start first load
      let resolveFirst: (v: { content: IDeckData[]; media: null; availableCabins: never[] }) => void;
      const firstPromise = new Promise<{
        content: IDeckData[];
        media: null;
        availableCabins: never[];
      }>(r => (resolveFirst = r));
      mockService.getSeatMapData.mockReturnValueOnce(firstPromise);

      fixture.detectChanges();

      // Change flight before first load completes
      const secondContent = [makeDeckData([makeSeat({ number: '99Z' })])];
      mockService.getSeatMapData.mockResolvedValueOnce({
        content: secondContent,
        media: null,
        availableCabins: [],
      });

      component.flight = makeFlight({ id: 'flight-2' });
      component.ngOnChanges({
        flight: {
          currentValue: component.flight,
          previousValue: makeFlight(),
          firstChange: false,
          isFirstChange: () => false,
        },
      });

      await fixture.whenStable();
      fixture.detectChanges();

      // Resolve stale first request
      resolveFirst!({ content: [makeDeckData()], media: null, availableCabins: [] });
      await fixture.whenStable();
      fixture.detectChanges();

      // Should use second flight's data, not stale first
      expect(component.content).toEqual(secondContent);
    });

    it('should not crash with empty decks array from API', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [],
        media: null,
        availableCabins: [],
      });
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.content).toEqual([]);
      expect(component.isSeatMapInited).toBe(true);
    });
  });

  // ─── React-parity API ─────────────────────────────────────────────────

  describe('availabilityApplied (React parity)', () => {
    async function ready() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }

    it('should emit availabilityApplied when availability changes via ngOnChanges', async () => {
      await ready();
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);

      component.availability = [
        { label: '1A', price: 10, currency: 'USD' },
        { label: '1B', price: 10, currency: 'USD' },
      ];
      mockService.compareWithDecksSeatsInfo.mockReturnValueOnce({
        existingSeatLabels: ['1A', '1B'],
        nonExistingSeatLabels: [],
      });
      component.ngOnChanges({
        availability: {
          currentValue: component.availability,
          previousValue: undefined,
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });

      expect(spy).toHaveBeenCalledWith({
        existingSeatLabels: ['1A', '1B'],
        nonExistingSeatLabels: [],
      });
    });

    it('should exclude wildcard entries from compared labels', async () => {
      await ready();
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);

      component.availability = [
        { label: '*', price: 5, currency: 'USD' },
        { label: '1A', price: 10, currency: 'USD' },
      ];
      component.ngOnChanges({
        availability: {
          currentValue: component.availability,
          previousValue: undefined,
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });

      expect(mockService.compareWithDecksSeatsInfo).toHaveBeenLastCalledWith(['1A'], component.content);
    });

    it('should apply an empty availability list and emit availabilityApplied', async () => {
      await ready();
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);
      mockService.setAvailabilityHandler.mockClear();

      component.availability = [];
      component.ngOnChanges({
        availability: {
          currentValue: [],
          previousValue: [{ label: '1A', price: 10, currency: 'USD' }],
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });
      await fixture.whenStable();

      expect(mockService.setAvailabilityHandler).toHaveBeenCalledWith(expect.anything(), [], component.resolvedConfig);
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('should keep the map as it is when availability is cleared (no reload)', async () => {
      component.availability = [{ label: '1A', price: 10, currency: 'USD' }];
      await ready();
      mockService.getSeatMapData.mockClear();
      mockService.setAvailabilityHandler.mockClear();

      component.availability = undefined;
      component.ngOnChanges({
        availability: {
          currentValue: undefined,
          previousValue: [{ label: '1A', price: 10, currency: 'USD' }],
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });
      await fixture.whenStable();

      expect(mockService.getSeatMapData).not.toHaveBeenCalled();
      expect(mockService.setAvailabilityHandler).not.toHaveBeenCalled();
    });

    it('should NOT emit availabilityApplied when availability is cleared', async () => {
      component.availability = [{ label: '1A', price: 10, currency: 'USD' }];
      await ready();
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);

      component.availability = undefined;
      component.ngOnChanges({
        availability: {
          currentValue: undefined,
          previousValue: [{ label: '1A', price: 10, currency: 'USD' }],
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });
      await fixture.whenStable();

      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('seatMouseClick (external management + hover tooltip mode)', () => {
    // jsdom's HTMLElement prototype has `ontouchstart`, so the default
    // environment reads as touch. The contract here is non-touch-only, so we
    // force the env and reset the cached signal before each test.
    let savedDescriptor: PropertyDescriptor | undefined;
    let hadOntouchstart = false;

    beforeEach(() => {
      resetCachedEnvironmentInfo();
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      hadOntouchstart = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
      if (hadOntouchstart) {
        savedDescriptor = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');
        delete proto['ontouchstart'];
      }
      Object.defineProperty(navigator, 'maxTouchPoints', {
        configurable: true,
        get: () => 0,
      });
    });

    afterEach(() => {
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      if (hadOntouchstart && savedDescriptor) {
        Object.defineProperty(proto, 'ontouchstart', savedDescriptor);
      }
      resetCachedEnvironmentInfo();
    });

    async function ready() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }

    it('should emit seatMouseClick and skip tooltipRequested in external+hover mode', async () => {
      component.config = makeConfig({
        externalPassengerManagement: true,
        tooltipOnHover: true,
        builtInTooltip: false,
      });
      await ready();

      const clickSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatMouseClick.subscribe(clickSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      const evt = new MouseEvent('click');
      const seat = makeSeat();
      const element = document.createElement('div');
      component.onSeatClick({ seat, element, event: evt });

      expect(clickSpy).toHaveBeenCalledTimes(1);
      // React-parity: seatMouseClick runs through prepareSeatDataForEmit, so
      // the seat is the public enriched shape (full classType, default
      // passengerTypes), not the raw internal seat.
      const arg = clickSpy.mock.calls[0][0];
      expect(arg.element).toBe(element);
      expect(arg.event).toBe(evt);
      expect(arg.seat.label).toBe(seat.number);
      expect(arg.seat.classType).toBe('Economy');
      expect(arg.seat.passengerTypes).toEqual(['ADT', 'CHD', 'INF']);
      // React-parity: rotation default 'n' is part of the emit shape.
      expect(arg.seat.rotation).toBe('n');
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
    });

    it('should NOT emit seatMouseClick in default click mode', async () => {
      await ready();

      const clickSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatMouseClick.subscribe(clickSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });

      expect(clickSpy).not.toHaveBeenCalled();
      expect(tooltipSpy).toHaveBeenCalled();
    });

    it('should emit seatMouseClick even when builtInTooltip is left at its default (true)', async () => {
      // Regression: React's onSeatMouseClick branch does NOT check builtInTooltip
      // (SeatMap.js:303-308 has the equivalent guard commented out). Earlier the
      // Angular port mistakenly required `builtInTooltip === false`, so consumers
      // who flipped only externalPassengerManagement + tooltipOnHover saw two
      // tooltipRequested events instead of seatMouseClick.
      component.config = makeConfig({
        externalPassengerManagement: true,
        tooltipOnHover: true,
        // builtInTooltip left undefined → resolves to true
      });
      await ready();

      const clickSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatMouseClick.subscribe(clickSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatClick({
        seat: makeSeat(),
        element: document.createElement('div'),
        event: new MouseEvent('click'),
      });

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
    });

    it('should emit tooltipRequested (not seatMouseClick) on hover in external+hover mode', async () => {
      // Hovering goes through `_showTooltip` directly — mirroring React's
      // JetsSeat.js, where mouseEnter calls `showTooltip`, not `onSeatClick`.
      component.config = makeConfig({
        externalPassengerManagement: true,
        tooltipOnHover: true,
      });
      await ready();

      const clickSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatMouseClick.subscribe(clickSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatMouseEnter({
        seat: makeSeat(),
        element: document.createElement('div'),
        event: new MouseEvent('mouseenter'),
      });

      expect(clickSpy).not.toHaveBeenCalled();
      expect(tooltipSpy).toHaveBeenCalledTimes(1);
    });
  });

  // ─── Click-select in hover mode without external passenger management ──
  //
  // React parity (SeatMap.js:299-325): when `tooltipOnHover` is on and
  // `externalPassengerManagement` is OFF on a non-touch device, a click on
  // a seat directly (un)selects it without going through the tooltip. This
  // covers rows 2 and 3 of the configuration table:
  //   row 2: builtInTooltip:true,  tooltipOnHover:true → hover shows tooltip,
  //          click selects.
  //   row 3: builtInTooltip:false, tooltipOnHover:true → no tooltip,
  //          click selects.
  describe('seat click select/unselect (tooltipOnHover, internal management)', () => {
    let savedDescriptor: PropertyDescriptor | undefined;
    let hadOntouchstart = false;

    beforeEach(() => {
      resetCachedEnvironmentInfo();
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      hadOntouchstart = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
      if (hadOntouchstart) {
        savedDescriptor = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');
        delete proto['ontouchstart'];
      }
      Object.defineProperty(navigator, 'maxTouchPoints', {
        configurable: true,
        get: () => 0,
      });
    });

    afterEach(() => {
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      if (hadOntouchstart && savedDescriptor) {
        Object.defineProperty(proto, 'ontouchstart', savedDescriptor);
      }
      resetCachedEnvironmentInfo();
    });

    async function ready() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }

    it('row 2 (builtInTooltip:true, tooltipOnHover:true): click selects the seat instead of opening tooltip', async () => {
      const passenger: IPassenger = { id: 'p1', passengerLabel: 'A' };
      mockService.getNextPassenger.mockReturnValue(passenger);
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [{ ...passenger, seat: { price: 0, seatLabel: '1A' } }],
      });
      component.config = makeConfig({
        builtInTooltip: true,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const selectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      const clickSpy = vi.fn();
      component.seatSelected.subscribe(selectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);
      component.seatMouseClick.subscribe(clickSpy);

      const seat = makeSeat();
      component.onSeatClick({ seat, element: document.createElement('div') });

      expect(selectedSpy).toHaveBeenCalledTimes(1);
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(clickSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
      expect(mockService.selectSeatHandler).toHaveBeenCalled();
    });

    it('row 3 (builtInTooltip:false, tooltipOnHover:true): click selects the seat with no tooltip', async () => {
      const passenger: IPassenger = { id: 'p1', passengerLabel: 'A' };
      mockService.getNextPassenger.mockReturnValue(passenger);
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [{ ...passenger, seat: { price: 0, seatLabel: '1A' } }],
      });
      component.config = makeConfig({
        builtInTooltip: false,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const selectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatSelected.subscribe(selectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });

      expect(selectedSpy).toHaveBeenCalledTimes(1);
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
    });

    it('click on a seat that already has a passenger unselects it (no tooltipRequested)', async () => {
      const occupant: IPassenger = { id: 'p0', passengerLabel: 'X' };
      mockService.unselectSeatHandler.mockReturnValue({ data: [makeDeckData()], passengers: [] });
      component.config = makeConfig({
        builtInTooltip: true,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const unselectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatUnselected.subscribe(unselectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      const seat = makeSeat({ passenger: occupant });
      component.onSeatClick({ seat, element: document.createElement('div') });

      expect(unselectedSpy).toHaveBeenCalledTimes(1);
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(mockService.unselectSeatHandler).toHaveBeenCalled();
    });

    it('click on a readOnly-passenger seat is a no-op (no select, unselect, or tooltipRequested)', async () => {
      // React parity: SeatMap.js:312-314 — readOnly passenger blocks unselect.
      const occupant = { id: 'p0', passengerLabel: 'X', readOnly: true } as IPassenger;
      component.config = makeConfig({
        builtInTooltip: true,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const unselectedSpy = vi.fn();
      const selectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatUnselected.subscribe(unselectedSpy);
      component.seatSelected.subscribe(selectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      const seat = makeSeat({ passenger: occupant });
      component.onSeatClick({ seat, element: document.createElement('div') });

      expect(unselectedSpy).not.toHaveBeenCalled();
      expect(selectedSpy).not.toHaveBeenCalled();
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(mockService.unselectSeatHandler).not.toHaveBeenCalled();
    });

    it('click is a no-op when there is no next passenger to seat (no tooltipRequested either)', async () => {
      // React's isSeatSelectDisabled returns true when there's nobody to seat —
      // the click silently aborts. The tooltipRequested fallback must NOT fire.
      mockService.getNextPassenger.mockReturnValue(null);
      component.config = makeConfig({
        builtInTooltip: true,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const selectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatSelected.subscribe(selectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });

      expect(selectedSpy).not.toHaveBeenCalled();
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(mockService.selectSeatHandler).not.toHaveBeenCalled();
    });

    it('click is a no-op when next passenger type does not match seat.passengerTypes', async () => {
      // React parity: isSeatSelectDisabled also rejects when next passenger's
      // type isn't allowed on the seat.
      const passenger: IPassenger = { id: 'p1', passengerLabel: 'A', passengerType: 'INF' };
      mockService.getNextPassenger.mockReturnValue(passenger);
      component.config = makeConfig({
        builtInTooltip: true,
        tooltipOnHover: true,
        externalPassengerManagement: false,
      });
      await ready();

      const selectedSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatSelected.subscribe(selectedSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      const seat = makeSeat({ passengerTypes: ['ADT'] });
      component.onSeatClick({ seat, element: document.createElement('div') });

      expect(selectedSpy).not.toHaveBeenCalled();
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(mockService.selectSeatHandler).not.toHaveBeenCalled();
    });
  });

  describe('seatJumpTo @Input tracking', () => {
    function makeSeatJumpToChange(curr: unknown, prev: unknown) {
      return {
        seatJumpTo: {
          currentValue: curr,
          previousValue: prev,
          firstChange: prev === undefined,
          isFirstChange: () => prev === undefined,
        } as any,
      };
    }

    beforeEach(async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    });

    it('should jump when seatJumpTo is set after init', () => {
      const spy = vi.spyOn(component as any, '_jumpToSeat').mockImplementation(() => {});
      component.seatJumpTo = { seatLabel: '1A' };
      component.ngOnChanges(makeSeatJumpToChange({ seatLabel: '1A' }, undefined));
      expect(spy).toHaveBeenCalledWith('1A');
    });

    it('should jump again when a new object with the same seatLabel is passed (React parity)', () => {
      component.seatJumpTo = { seatLabel: '1A' };
      component.ngOnChanges(makeSeatJumpToChange({ seatLabel: '1A' }, undefined));

      const spy = vi.spyOn(component as any, '_jumpToSeat').mockImplementation(() => {});
      component.seatJumpTo = { seatLabel: '1A' };
      component.ngOnChanges(makeSeatJumpToChange({ seatLabel: '1A' }, { seatLabel: '1A' }));
      expect(spy).toHaveBeenCalledWith('1A');
    });

    it('should NOT jump on unrelated config-only changes', () => {
      const spy = vi.spyOn(component as any, '_jumpToSeat').mockImplementation(() => {});
      const next = makeConfig({ colorTheme: { floorColor: '#000' } });
      component.config = next;
      component.ngOnChanges({
        config: {
          currentValue: next,
          previousValue: makeConfig(),
          firstChange: false,
          isFirstChange: () => false,
        } as any,
      });
      expect(spy).not.toHaveBeenCalled();
    });

    it('should do nothing when seatJumpTo is cleared (tooltip stays)', () => {
      const tooltip = { seat: makeSeat() } as any;
      component.activeTooltip = tooltip;
      const spy = vi.spyOn(component as any, '_jumpToSeat');
      component.seatJumpTo = undefined;
      component.ngOnChanges(makeSeatJumpToChange(undefined, { seatLabel: '1A' }));
      expect(spy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBe(tooltip);
    });

    describe('jump result (React parity)', () => {
      let seatEl: HTMLElement;

      function stubSeatElement(): void {
        seatEl = document.createElement('div');
        seatEl.setAttribute('data-seat-number', '1A');
        Object.defineProperty(component, 'mapContainer', {
          value: { nativeElement: { querySelector: (sel: string) => (sel.includes('"1A"') ? seatEl : null) } },
          configurable: true,
        });
      }

      function jump(seatLabel: string): void {
        vi.useFakeTimers();
        try {
          component.seatJumpTo = { seatLabel };
          component.ngOnChanges(makeSeatJumpToChange({ seatLabel }, undefined));
          vi.advanceTimersByTime(160);
        } finally {
          vi.useRealTimers();
        }
      }

      function spies() {
        const tooltipRequested = vi.fn();
        const seatSelected = vi.fn();
        const seatMouseClick = vi.fn();
        const activeTooltipChanged = vi.fn();
        component.tooltipRequested.subscribe(tooltipRequested);
        component.seatSelected.subscribe(seatSelected);
        component.seatMouseClick.subscribe(seatMouseClick);
        component.activeTooltipChanged.subscribe(activeTooltipChanged);
        return { tooltipRequested, seatSelected, seatMouseClick, activeTooltipChanged };
      }

      let savedDescriptor: PropertyDescriptor | undefined;
      let hadOntouchstart = false;

      beforeEach(() => {
        // Non-touch device, so `tooltipOnHover` is active (same setup as the hover-mode click tests).
        resetCachedEnvironmentInfo();
        const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
        hadOntouchstart = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
        if (hadOntouchstart) {
          savedDescriptor = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');
          delete proto['ontouchstart'];
        }
        Object.defineProperty(navigator, 'maxTouchPoints', {
          configurable: true,
          get: () => 0,
        });
        stubSeatElement();
        // A passenger is waiting, so a select would be possible if the jump tried one.
        mockService.getNextPassenger.mockReturnValue({ id: 'p1', passengerType: 'ADT' } as any);
      });

      afterEach(() => {
        const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
        if (hadOntouchstart && savedDescriptor) {
          Object.defineProperty(proto, 'ontouchstart', savedDescriptor);
        }
        resetCachedEnvironmentInfo();
      });

      it('opens the tooltip and emits tooltipRequested in click mode', () => {
        const s = spies();
        jump('1A');
        expect(s.tooltipRequested).toHaveBeenCalledTimes(1);
        expect(s.tooltipRequested.mock.calls[0][0].seat.label).toBe('1A');
        expect(s.tooltipRequested.mock.calls[0][0].element).toBe(seatEl);
        expect(component.activeTooltip).not.toBeNull();
        expect(s.seatSelected).not.toHaveBeenCalled();
      });

      it('opens the tooltip and does not select the seat in hover mode', () => {
        component.config = makeConfig({ tooltipOnHover: true });
        expect(component.hideTooltipButtons).toBe(true); // hover mode on a non-touch device
        const s = spies();
        jump('1A');
        expect(s.tooltipRequested).toHaveBeenCalledTimes(1);
        expect(component.activeTooltip).not.toBeNull();
        expect(s.seatSelected).not.toHaveBeenCalled();
        expect(mockService.selectSeatHandler).not.toHaveBeenCalled();
      });

      it('opens the tooltip and does not emit seatMouseClick in hover mode with externalPassengerManagement', () => {
        component.config = makeConfig({ tooltipOnHover: true, externalPassengerManagement: true });
        expect(component.hideTooltipButtons).toBe(true);
        const s = spies();
        jump('1A');
        expect(s.tooltipRequested).toHaveBeenCalledTimes(1);
        expect(s.seatMouseClick).not.toHaveBeenCalled();
      });

      it('trims and upper-cases the label', () => {
        const s = spies();
        jump(' 1a ');
        expect(s.tooltipRequested).toHaveBeenCalledTimes(1);
        expect(s.tooltipRequested.mock.calls[0][0].seat.label).toBe('1A');
      });

      it('opens the tooltip again for the same seat', () => {
        const s = spies();
        jump('1A');
        component.activeTooltip = null;
        jump('1A');
        expect(s.tooltipRequested).toHaveBeenCalledTimes(2);
        expect(component.activeTooltip).not.toBeNull();
      });

      for (const label of ['99Z', '', '   ']) {
        it(`closes the open tooltip when the label is not found (${JSON.stringify(label)})`, () => {
          component.activeTooltip = { seat: makeSeat() } as any;
          const s = spies();
          jump(label);
          expect(component.activeTooltip).toBeNull();
          expect(s.activeTooltipChanged).toHaveBeenCalledWith(null);
          expect(s.tooltipRequested).not.toHaveBeenCalled();
        });
      }

      it('emits nothing for an unknown label when no tooltip is open', () => {
        const s = spies();
        jump('99Z');
        expect(s.activeTooltipChanged).not.toHaveBeenCalled();
        expect(s.tooltipRequested).not.toHaveBeenCalled();
      });
    });
  });

  describe('componentOverrides', () => {
    it('should expose all four override slots through resolvedConfig', () => {
      // Use plain classes only as identity markers; we never render them in this test,
      // so we don't need @Component decorators.
      class FakeSeat {}
      class FakeTooltip {}
      class FakeTooltipView {}
      class FakeNotInit {}
      component.config = makeConfig({
        componentOverrides: {
          JetsSeat: FakeSeat as any,
          JetsTooltip: FakeTooltip as any,
          JetsTooltipView: FakeTooltipView as any,
          JetsNotInit: FakeNotInit as any,
        },
      });

      // No detectChanges() — avoid NgComponentOutlet rendering the fake classes.
      expect(component.seatOverride).toBe(FakeSeat);
      expect(component.tooltipOverride).toBe(FakeTooltip);
      expect(component.tooltipViewOverride).toBe(FakeTooltipView);
      expect(component.notInitOverride).toBe(FakeNotInit);
    });

    it('should return null for override getters when componentOverrides is unset', () => {
      // detectChanges is safe here because no overrides are set.
      fixture.detectChanges();
      expect(component.seatOverride).toBeNull();
      expect(component.tooltipOverride).toBeNull();
      expect(component.tooltipViewOverride).toBeNull();
      expect(component.notInitOverride).toBeNull();
    });
  });

  describe('componentOverrides: clicks inside custom parts', () => {
    async function load(config: IConfig) {
      component.config = config;
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
      fixture.detectChanges();
    }

    function el(selector: string): HTMLElement {
      return fixture.nativeElement.querySelector(selector) as HTMLElement;
    }

    function openTooltip() {
      component.onSeatClick({ seat: makeSeat(), element: el('.jets-row__seats') });
      fixture.detectChanges();
    }

    it('passes no buttons and no dialog mode to the tooltip when buttons are hidden (hover mode)', async () => {
      await load(makeConfig({ wcag: { tooltipDialog: true } }));
      component.availability = [{ label: '*', price: 29, currency: 'USD' }];
      vi.spyOn(component, 'hideTooltipButtons', 'get').mockReturnValue(true);
      openTooltip();

      const tooltip = el('sm-jets-tooltip .jets-tooltip');
      expect(tooltip).toBeTruthy();
      expect(tooltip.querySelector('.jets-tooltip--btns-block')).toBeNull();
      expect(tooltip.getAttribute('role')).toBeNull();
    });

    it('passes buttons and dialog mode to the tooltip in click mode', async () => {
      await load(makeConfig({ wcag: { tooltipDialog: true } }));
      component.availability = [{ label: '*', price: 29, currency: 'USD' }];
      openTooltip();

      const tooltip = el('sm-jets-tooltip .jets-tooltip');
      expect(tooltip.querySelector('.jets-tooltip--btns-block')).toBeTruthy();
      expect(tooltip.getAttribute('role')).toBe('dialog');
      expect(tooltip.querySelector('.jets-tooltip--close-btn')).toBeNull();
    });

    it('passes showActions false to a custom tooltip when buttons are hidden', async () => {
      await load(makeConfig({ componentOverrides: { JetsTooltip: CustomTooltipComponent } }));
      component.availability = [{ label: '*', price: 29, currency: 'USD' }];
      vi.spyOn(component, 'hideTooltipButtons', 'get').mockReturnValue(true);
      openTooltip();

      const custom = fixture.debugElement.query(d => d.componentInstance instanceof CustomTooltipComponent);
      expect((custom.componentInstance as CustomTooltipComponent).showActions).toBe(false);
    });

    it('keeps the tooltip open after a real click on a custom seat', async () => {
      await load(makeConfig({ componentOverrides: { JetsSeat: CustomSeatComponent } }));

      el('.custom-seat').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeTruthy();
    });

    it('keeps the tooltip open after a click inside a custom tooltip', async () => {
      await load(makeConfig({ componentOverrides: { JetsTooltip: CustomTooltipComponent } }));
      openTooltip();

      el('.custom-tooltip').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeTruthy();
    });

    it('keeps the tooltip open after a click inside a custom tooltip view', async () => {
      await load(makeConfig({ componentOverrides: { JetsTooltipView: CustomTooltipComponent } }));
      openTooltip();

      el('.custom-tooltip').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeTruthy();
    });

    it('still closes the tooltip on a click on the empty map with custom parts set', async () => {
      await load(
        makeConfig({ componentOverrides: { JetsSeat: CustomSeatComponent, JetsTooltip: CustomTooltipComponent } })
      );
      openTooltip();

      el('.jets-seat-map').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeNull();
    });

    it('without overrides, a click in the seat row outside a seat still closes the tooltip', async () => {
      await load(makeConfig());
      openTooltip();

      el('.jets-row__seats').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeNull();
    });

    it('without overrides, a click on a built-in seat keeps the tooltip open', async () => {
      await load(makeConfig());
      openTooltip();

      el('.jets-seat--seat').click();
      fixture.detectChanges();

      expect(component.activeTooltip).toBeTruthy();
    });
  });

  describe('Extended payloads (React parity)', () => {
    async function load() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }

    it('should emit layoutUpdated with ILayoutData fields', async () => {
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);
      await load();

      expect(spy).toHaveBeenCalledTimes(1);
      const payload = spy.mock.calls[0][0];
      expect(payload).toMatchObject({
        decksCount: 1,
        currentDeckIndex: 0,
      });
      expect(typeof payload.heightInPx).toBe('number');
      expect(typeof payload.widthInPx).toBe('number');
      expect(typeof payload.scaleFactor).toBe('number');
    });

    it('should re-emit layoutUpdated on onDeckSelect with the new currentDeckIndex', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: makeMultiDeckData(),
        media: null,
        availableCabins: [],
      });
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);
      await load();
      spy.mockClear();

      component.onDeckSelect(1);
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toMatchObject({ currentDeckIndex: 1, decksCount: 2 });
    });

    it('should re-emit layoutUpdated when currentDeckIndex Input changes', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: makeMultiDeckData(),
        media: null,
        availableCabins: [],
      });
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);
      await load();
      spy.mockClear();

      component.currentDeckIndex = 1;
      component.ngOnChanges({
        currentDeckIndex: {
          previousValue: 0,
          currentValue: 1,
          firstChange: false,
          isFirstChange: () => false,
        },
      } as any);
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toMatchObject({ currentDeckIndex: 1 });
    });

    it('should ignore currentDeckIndex Input when out of range (no empty render)', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: makeMultiDeckData(),
        media: null,
        availableCabins: [],
      });
      const layoutSpy = vi.fn();
      const deckChangedSpy = vi.fn();
      component.layoutUpdated.subscribe(layoutSpy);
      component.deckChanged.subscribe(deckChangedSpy);
      await load();
      layoutSpy.mockClear();

      // makeMultiDeckData yields 2 decks → valid indices are 0 and 1; 5 is out of range.
      component.currentDeckIndex = 5;
      component.ngOnChanges({
        currentDeckIndex: {
          previousValue: 0,
          currentValue: 5,
          firstChange: false,
          isFirstChange: () => false,
        },
      } as any);
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(component.activeDeckIndex).toBe(0);
      expect(component.visibleDecks.length).toBe(1);
      expect(layoutSpy).not.toHaveBeenCalled();
      expect(deckChangedSpy).not.toHaveBeenCalled();
    });

    it('should emit layoutUpdated with scaleFactor of active deck (not deck 0)', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [
          { ...makeDeckData(), number: 1, scale: 0.5 },
          { ...makeDeckData(), number: 2, scale: 0.8 },
        ],
        media: null,
        availableCabins: [],
      });
      const spy = vi.fn();
      component.layoutUpdated.subscribe(spy);
      await load();
      spy.mockClear();

      component.onDeckSelect(1);
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy.mock.calls[0][0].scaleFactor).toBe(0.8);
    });

    it('should emit seatMapInited with new public contract (allCabins, availabilityData, no legacy fields)', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [makeDeckData()],
        media: { photoData: [] },
        availableCabins: [{ code: 'E', title: 'Economy' }],
      });

      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);
      await load();

      const payload = spy.mock.calls[0][0];
      expect(payload).toMatchObject({
        decksCount: 1,
        currentDeckIndex: 0,
        allCabins: [{ code: 'E', title: 'Economy' }],
        media: { photoData: [] },
      });
      expect(typeof payload.heightInPx).toBe('number');
      expect(typeof payload.widthInPx).toBe('number');
      expect(typeof payload.scaleFactor).toBe('number');

      // availabilityData key is always present (mirrors React); undefined when no Input
      expect('availabilityData' in payload).toBe(true);
      expect(payload.availabilityData).toBeUndefined();

      // error key omitted entirely when no error (React parity)
      expect('error' in payload).toBe(false);

      // Removed legacy Angular-only fields
      expect('availableSeats' in payload).toBe(false);
      expect('allSeats' in payload).toBe(false);
      expect('availableCabins' in payload).toBe(false);
    });

    it('should emit seatMapInited with the plane data from the API, as is (React parity)', async () => {
      const plane = {
        id: 'p1',
        brand: 'Boeing',
        model: '788',
        summary: 'Boeing 787-8',
        name: 'Boeing B788',
        windowSize: 'Standard',
        isWideBody: true,
        seatmapExists: true,
        noseType: 'B787',
      };
      mockService.getSeatMapData.mockResolvedValue({
        content: [makeDeckData()],
        media: null,
        availableCabins: [{ code: 'E', title: 'Economy' }],
        plane,
      });

      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);
      await load();

      const payload = spy.mock.calls[0][0];
      expect(payload.plane).toBe(plane);
      expect(payload.allCabins).toEqual([{ code: 'E', title: 'Economy' }]);
    });

    it('should emit plane: null when the API has no plane data (React parity)', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [makeDeckData()],
        media: null,
        availableCabins: [],
        plane: null,
      });

      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);
      await load();

      const payload = spy.mock.calls[0][0];
      expect('plane' in payload).toBe(true);
      expect(payload.plane).toBeNull();
    });

    it('should emit availabilityData from the API response (NOT from the availability Input)', async () => {
      // The `availability` Input controls per-seat status/colour overrides
      // (see `JetsSeatMapService.setAvailabilityHandler`). The `availabilityData`
      // emitted on `seatMapInited` is a different beast: it's the read-only
      // `{ availableSeats: [...] }` block that the Quicket API ships in its
      // response array (React parity — api.js:101-104). Mixing the two was the
      // bug behind "Fix: onSeatMapInited object data".
      const apiAvailabilityData = {
        availableSeats: [
          { label: '53H', currency: 'EUR', price: 0 },
          { label: '53J', currency: 'EUR', price: 0 },
        ],
      };
      mockService.getSeatMapData.mockResolvedValue({
        content: [makeDeckData()],
        media: null,
        availableCabins: [],
        availabilityData: apiAvailabilityData,
      });

      // Set the Input too, to prove it does NOT leak into payload.availabilityData.
      component.availability = [{ label: '1A', price: 10, currency: 'EUR' }] as TSeatAvailability;

      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);
      await load();

      const payload = spy.mock.calls[0][0];
      expect(payload.availabilityData).toBe(apiAvailabilityData);
      // Sanity: the per-seat Input must not have been smuggled in.
      expect(payload.availabilityData).not.toEqual(component.availability);
    });

    it('should measure heightInPx/widthInPx on screen when the API data has no offsets', async () => {
      // jsdom's getBoundingClientRect returns zeros; stub it to a known rendered size
      // so we can assert the inverse-scale calculation.
      const fakeRect: DOMRect = {
        width: 200,
        height: 1000,
        top: 0,
        left: 0,
        right: 200,
        bottom: 1000,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      };
      const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(fakeRect);

      try {
        mockService.getSeatMapData.mockResolvedValue({
          content: [{ ...makeDeckData(), scale: 0.5 }],
          media: null,
          availableCabins: [],
        });

        const spy = vi.fn();
        component.seatMapInited.subscribe(spy);
        await load();

        const payload = spy.mock.calls[0][0];
        expect(payload.scaleFactor).toBe(0.5);
        // 1000 (rendered) / 0.5 (scale) = 2000 (native)
        expect(payload.heightInPx).toBe(2000);
        // 200 (rendered) / 0.5 (scale) = 400 (native)
        expect(payload.widthInPx).toBe(400);
      } finally {
        rectSpy.mockRestore();
      }
    });

    it('should emit seatMapInited with error payload when load fails (React parity)', async () => {
      mockService.getSeatMapData.mockRejectedValue(
        new Error('postData: 400 - arrival must be shorter than or equal to 3 characters')
      );
      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      const payload = spy.mock.calls[0][0];
      // React format: `postData: {status} - {message}`
      expect(payload.error).toBe('postData: 400 - arrival must be shorter than or equal to 3 characters');
      // Layout fields are undefined for error payload (React parity — see screenshot of React lib)
      expect(payload.heightInPx).toBeUndefined();
      expect(payload.widthInPx).toBeUndefined();
      expect(payload.scaleFactor).toBeUndefined();
      expect(payload.decksCount).toBeUndefined();
      expect(payload.currentDeckIndex).toBeUndefined();
      // No plane key on the error payload (React parity)
      expect('plane' in payload).toBe(false);
    });

    it('should pass the login error text as is (React parity)', async () => {
      mockService.getSeatMapData.mockRejectedValue(new Error('Unable to authenticate'));
      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0].error).toBe('Unable to authenticate');
    });

    it('should still emit loadError on API failure (backwards compatibility)', async () => {
      mockService.getSeatMapData.mockRejectedValue(
        new Error('postData: 400 - arrival must be shorter than or equal to 3 characters')
      );
      const spy = vi.fn();
      component.loadError.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0][0]).toBe('postData: 400 - arrival must be shorter than or equal to 3 characters');
    });

    it('should emit seatMapInited error payload for non-HTTP throws', async () => {
      mockService.getSeatMapData.mockRejectedValue(new Error('boom'));
      const spy = vi.fn();
      component.seatMapInited.subscribe(spy);

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));

      expect(spy).toHaveBeenCalledTimes(1);
      // React parity: plain err.message, no `postData: ? -` prefix
      expect(spy.mock.calls[0][0].error).toBe('boom');
    });

    it('should propagate DOM event in tooltipRequested payload', async () => {
      await load();
      const spy = vi.fn();
      component.tooltipRequested.subscribe(spy);

      const evt = new MouseEvent('click');
      component.onSeatClick({
        seat: makeSeat(),
        element: document.createElement('div'),
        event: evt,
      });
      expect(spy.mock.calls[0][0].event).toBe(evt);
    });
  });

  describe('Additional @Output events', () => {
    async function load() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await new Promise(r => setTimeout(r, 0));
    }

    it('should emit activeTooltipChanged on seat click and on close', async () => {
      await load();
      const spy = vi.fn();
      component.activeTooltipChanged.subscribe(spy);

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(spy).toHaveBeenCalled();
      const lastOpen = spy.mock.calls[spy.mock.calls.length - 1][0];
      expect(lastOpen).not.toBeNull();

      component.onTooltipClose();
      expect(spy.mock.calls[spy.mock.calls.length - 1][0]).toBeNull();
    });

    it('should emit legendReady after load', async () => {
      const spy = vi.fn();
      component.legendReady.subscribe(spy);
      await load();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit mediaReady after load', async () => {
      mockService.getSeatMapData.mockResolvedValue({
        content: [makeDeckData()],
        media: { photoData: [{ file: 'a.jpg', thumb: 'a.jpg' }] },
        availableCabins: [],
      });
      const spy = vi.fn();
      component.mediaReady.subscribe(spy);
      await load();
      expect(spy).toHaveBeenCalledWith({ photoData: [{ file: 'a.jpg', thumb: 'a.jpg' }] });
    });

    it('should emit passengersChanged after load', async () => {
      const spy = vi.fn();
      component.passengersChanged.subscribe(spy);
      await load();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit currencyDetected after load', async () => {
      const spy = vi.fn();
      component.currencyDetected.subscribe(spy);
      await load();
      expect(spy).toHaveBeenCalled();
    });

    it('should emit hasAvailabilityChanged after load', async () => {
      const spy = vi.fn();
      component.hasAvailabilityChanged.subscribe(spy);
      component.availability = [{ label: '1A', price: 10, currency: 'USD' }];
      await load();
      expect(spy).toHaveBeenCalledWith(true);
    });

    it('should emit availabilityApplied after initial load when availability is provided', async () => {
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);
      component.availability = [
        { label: '1A', price: 10, currency: 'USD' },
        { label: '99Z', price: 10, currency: 'USD' },
      ];
      mockService.compareWithDecksSeatsInfo.mockReturnValueOnce({
        existingSeatLabels: ['1A'],
        nonExistingSeatLabels: ['99Z'],
      });
      await load();
      expect(spy).toHaveBeenCalledWith({
        existingSeatLabels: ['1A'],
        nonExistingSeatLabels: ['99Z'],
      });
      // Wildcard must be filtered out before passing labels to the comparator.
      expect(mockService.compareWithDecksSeatsInfo).toHaveBeenCalledWith(['1A', '99Z'], component.content);
    });

    it('should NOT emit availabilityApplied after initial load when availability is empty', async () => {
      const spy = vi.fn();
      component.availabilityApplied.subscribe(spy);
      component.availability = undefined;
      await load();
      expect(spy).not.toHaveBeenCalled();
    });

    it('should emit selectAvailableChanged on seat click', async () => {
      await load();
      const spy = vi.fn();
      component.selectAvailableChanged.subscribe(spy);

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(spy).toHaveBeenCalled();
    });
  });

  // ─── Touch device behaviour (tooltipOnHover) ──────────────────────────
  //
  // `onSeatMouseEnter` and `onSeatMouseLeave` check `getEnvironmentInfo().isTouchDevice`
  // to decide whether `tooltipOnHover` should open/close the tooltip on hover.
  // On touch devices, hover is suppressed because synthesized hover events are
  // unreliable. Angular's unit-test builder forbids `vi.mock` for relative
  // imports, so we control `isTouchDevice` via the real underlying signals
  // (navigator.maxTouchPoints + HTMLElement.prototype.ontouchstart) and reset
  // the cached result between scenarios.

  describe('Touch device behaviour', () => {
    let savedMaxTouchPointsDescriptor: PropertyDescriptor | undefined;
    let savedOntouchstartDescriptor: PropertyDescriptor | undefined;
    let hadOntouchstart = false;

    async function ready() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    function applyTouchEnv(isTouchDevice: boolean): void {
      resetCachedEnvironmentInfo();
      Object.defineProperty(navigator, 'maxTouchPoints', {
        configurable: true,
        get: () => (isTouchDevice ? 5 : 0),
      });

      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      if (isTouchDevice) {
        if (!Object.prototype.hasOwnProperty.call(proto, 'ontouchstart')) {
          Object.defineProperty(proto, 'ontouchstart', {
            value: null,
            configurable: true,
            writable: true,
          });
        }
      } else if (Object.prototype.hasOwnProperty.call(proto, 'ontouchstart')) {
        delete proto['ontouchstart'];
      }
    }

    beforeEach(() => {
      savedMaxTouchPointsDescriptor =
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(navigator), 'maxTouchPoints') ??
        Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');

      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      hadOntouchstart = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
      savedOntouchstartDescriptor = hadOntouchstart
        ? Object.getOwnPropertyDescriptor(proto, 'ontouchstart')
        : undefined;
    });

    afterEach(() => {
      if (savedMaxTouchPointsDescriptor) {
        Object.defineProperty(navigator, 'maxTouchPoints', savedMaxTouchPointsDescriptor);
      }

      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      const nowHas = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
      if (hadOntouchstart && !nowHas && savedOntouchstartDescriptor) {
        Object.defineProperty(proto, 'ontouchstart', savedOntouchstartDescriptor);
      } else if (!hadOntouchstart && nowHas) {
        delete proto['ontouchstart'];
      }

      resetCachedEnvironmentInfo();
    });

    it('suppresses hover-open when tooltipOnHover=true on touch device', async () => {
      applyTouchEnv(true);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();

      const enterSpy = vi.fn();
      const tooltipSpy = vi.fn();
      component.seatMouseEnter.subscribe(enterSpy);
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatMouseEnter({
        seat: makeSeat(),
        element: document.createElement('div'),
      });

      expect(enterSpy).toHaveBeenCalledTimes(1);
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
    });

    it('suppresses hover-close when tooltipOnHover=true on touch device', async () => {
      applyTouchEnv(true);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();

      // Click path does not consult isTouchDevice — tooltip opens normally.
      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(component.activeTooltip).toBeTruthy();

      const leaveSpy = vi.fn();
      const activeChangedSpy = vi.fn();
      component.seatMouseLeave.subscribe(leaveSpy);
      component.activeTooltipChanged.subscribe(activeChangedSpy);

      component.onSeatMouseLeave({
        seat: makeSeat(),
        element: document.createElement('div'),
      });

      expect(leaveSpy).toHaveBeenCalledTimes(1);
      // Tooltip must remain open and no close emit on touch.
      expect(component.activeTooltip).toBeTruthy();
      expect(activeChangedSpy).not.toHaveBeenCalled();
    });

    function tooltipEl(): HTMLElement {
      const host = document.createElement('sm-jets-tooltip');
      const inner = document.createElement('div');
      host.appendChild(inner);
      return inner;
    }

    it('opens on hover and closes at once on leave, like React (non-touch)', async () => {
      applyTouchEnv(false);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();

      const tooltipSpy = vi.fn();
      component.tooltipRequested.subscribe(tooltipSpy);
      component.onSeatMouseEnter({ seat: makeSeat(), element: document.createElement('div') });
      expect(tooltipSpy).toHaveBeenCalledTimes(1);
      expect(component.activeTooltip).toBeTruthy();

      const leaveSpy = vi.fn();
      const closedSpy = vi.fn();
      component.seatMouseLeave.subscribe(leaveSpy);
      component.activeTooltipChanged.subscribe(closedSpy);
      component.onSeatMouseLeave({
        seat: makeSeat(),
        element: document.createElement('div'),
        event: new MouseEvent('mouseleave', { relatedTarget: document.body }),
      });

      expect(leaveSpy).toHaveBeenCalledTimes(1);
      expect(component.activeTooltip).toBeNull();
      expect(closedSpy).toHaveBeenCalledWith(null);
    });

    it('keeps the tooltip open and emits no seatMouseLeave when the pointer moves into the tooltip', async () => {
      applyTouchEnv(false);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();
      component.onSeatMouseEnter({ seat: makeSeat(), element: document.createElement('div') });

      const leaveSpy = vi.fn();
      component.seatMouseLeave.subscribe(leaveSpy);
      component.onSeatMouseLeave({
        seat: makeSeat(),
        element: document.createElement('div'),
        event: new MouseEvent('mouseleave', { relatedTarget: tooltipEl() }),
      });

      expect(leaveSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeTruthy();
    });

    it('closes at once with no seatMouseLeave when the pointer leaves the tooltip', async () => {
      applyTouchEnv(false);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();
      component.onSeatMouseEnter({ seat: makeSeat(), element: document.createElement('div') });

      const leaveSpy = vi.fn();
      component.seatMouseLeave.subscribe(leaveSpy);
      component.onTooltipMouseLeave();

      expect(leaveSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();
    });

    it('tooltip mouseleave does nothing in click mode', async () => {
      applyTouchEnv(false);
      component.config = makeConfig({ tooltipOnHover: false });
      await ready();
      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });

      component.onTooltipMouseLeave();
      expect(component.activeTooltip).toBeTruthy();
    });

    it('hides tooltip buttons only in hover mode on a non-touch device', async () => {
      applyTouchEnv(false);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();
      expect(component.hideTooltipButtons).toBe(true);

      component.config = makeConfig({ tooltipOnHover: false });
      await ready();
      expect(component.hideTooltipButtons).toBe(false);

      applyTouchEnv(true);
      component.config = makeConfig({ tooltipOnHover: true });
      await ready();
      expect(component.hideTooltipButtons).toBe(false);
    });

    it('tooltipOnHover=false on touch device — click still opens, hover does not', async () => {
      applyTouchEnv(true);
      component.config = makeConfig({ tooltipOnHover: false });
      await ready();

      const tooltipSpy = vi.fn();
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onSeatMouseEnter({
        seat: makeSeat(),
        element: document.createElement('div'),
      });
      expect(tooltipSpy).not.toHaveBeenCalled();
      expect(component.activeTooltip).toBeNull();

      component.onSeatClick({ seat: makeSeat(), element: document.createElement('div') });
      expect(tooltipSpy).toHaveBeenCalledTimes(1);
      expect(component.activeTooltip).toBeTruthy();
    });
  });

  // ─── LiveAnnouncer (WCAG 4.1.3 status messages, commit 9) ─────────────
  //
  // Verifies that the polite live region fires the expected English string
  // for each of the three a11y events: select, unselect, jump. Restriction
  // announcements are intentionally NOT covered here — commit 10 owns the
  // restriction-reasoning hook in the tooltip and will route through this
  // same LiveAnnouncer once the hook exists.
  describe('LiveAnnouncer (a11y)', () => {
    let announceSpy: ReturnType<typeof vi.fn>;

    beforeEach(async () => {
      announceSpy = vi.fn().mockResolvedValue(undefined);

      // Replace CDK's root LiveAnnouncer with a mock so we don't depend on
      // jsdom DOM-region behaviour and can assert exact message strings.
      // Build a fresh TestBed for this describe block — the outer beforeEach
      // already configured one without the LiveAnnouncer override.
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [JetsSeatMapComponent, HttpClientTestingModule],
        providers: [
          { provide: JetsSeatMapService, useValue: mockService },
          { provide: LiveAnnouncer, useValue: { announce: announceSpy, clear: vi.fn() } },
        ],
      }).compileComponents();

      fixture = TestBed.createComponent(JetsSeatMapComponent);
      component = fixture.componentInstance;
      component.flight = makeFlight();
      // LiveAnnouncer is opt-in — explicitly enable for this describe block.
      component.config = makeConfig({ wcag: { liveAnnouncer: true } });

      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    });

    it('announces select with passenger label and price (polite)', () => {
      const passenger: IPassenger = { id: 'p1', passengerLabel: 'John Doe' };
      mockService.getNextPassenger.mockReturnValue(passenger);
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [passenger],
      });

      component.onTooltipSelect(makeSeat({ number: '14C', price: 12, currency: '€' }));

      expect(announceSpy).toHaveBeenCalledWith('Seat 14C selected for John Doe, €12', 'polite');
    });

    it('falls back to passenger.abbr when passengerLabel is missing', () => {
      const passenger: IPassenger = { id: 'p1', abbr: 'JD' };
      mockService.getNextPassenger.mockReturnValue(passenger);
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [passenger],
      });

      component.onTooltipSelect(makeSeat({ number: '14C', price: 12, currency: '€' }));

      expect(announceSpy).toHaveBeenCalledWith('Seat 14C selected for JD, €12', 'polite');
    });

    it('falls back to "passenger" when neither label nor abbr is set', () => {
      mockService.getNextPassenger.mockReturnValue(null);
      mockService.selectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [],
      });

      component.onTooltipSelect(makeSeat({ number: '14C', price: 12, currency: '€' }));

      expect(announceSpy).toHaveBeenCalledWith('Seat 14C selected for passenger, €12', 'polite');
    });

    it('announces unselect with the seat number (polite)', () => {
      mockService.unselectSeatHandler.mockReturnValue({
        data: [makeDeckData()],
        passengers: [],
      });

      component.onTooltipUnselect(makeSeat({ number: '14C' }));

      expect(announceSpy).toHaveBeenCalledWith('Seat 14C cleared', 'polite');
    });

    it('announces jump-to-seat once the seat is located in the DOM', async () => {
      // The seat 1A is in the default mock deck data.
      const triggerEl = document.createElement('div');
      triggerEl.setAttribute('data-seat-number', '1A');
      // Stub mapContainer.querySelector to find our element regardless of
      // whether the deck rendered in jsdom layout.
      Object.defineProperty(component, 'mapContainer', {
        value: {
          nativeElement: {
            querySelector: (sel: string) => (sel.includes('1A') ? triggerEl : null),
          },
        },
        configurable: true,
      });

      vi.useFakeTimers();
      try {
        (component as any)._jumpToSeat('1A');
        // _jumpToSeat schedules a 150ms timeout before locating the element
        // and emitting the announcement.
        vi.advanceTimersByTime(160);
      } finally {
        vi.useRealTimers();
      }

      expect(announceSpy).toHaveBeenCalledWith('Moved to seat 1A', 'polite');
    });

    it('announces "not found" when the seat label has no match', () => {
      (component as any)._jumpToSeat('99Z');
      expect(announceSpy).toHaveBeenCalledWith('Seat 99Z not found', 'polite');
    });
  });

  // ─── Grid keyboard nav integration (commit 7) ──────────────────────────

  describe('Grid keyboard navigation (commit 7)', () => {
    beforeEach(() => {
      component.config = makeConfig({
        wcag: { gridSemantics: true, keyboardNavigation: true, tooltipDialog: true },
      });
      component.content = [
        {
          rows: [
            {
              id: 'r1',
              name: '1',
              seats: [
                makeSeat({ id: 's-1a', number: '1A', letter: 'A' }),
                makeSeat({ id: 's-1b', number: '1B', letter: 'B' }),
                makeSeat({ id: 's-1c', number: '1C', letter: 'C' }),
              ],
            },
            {
              id: 'r2',
              name: '2',
              seats: [
                makeSeat({ id: 's-2a', number: '2A', letter: 'A' }),
                makeSeat({ id: 's-2b', number: '2B', letter: 'B' }),
                makeSeat({ id: 's-2c', number: '2C', letter: 'C' }),
              ],
            },
          ],
          number: 1,
          scale: 1,
        },
      ];
      component.focusedCell = { deckIdx: 0, rowIdx: 0, colIdx: 0 };
      // Stub mapContainer so the imperative DOM walk (`_applyRovingTabindex`,
      // `_focusCell`) doesn't throw on a missing native element.
      Object.defineProperty(component, 'mapContainer', {
        value: { nativeElement: { querySelector: () => null, querySelectorAll: () => [] } },
        configurable: true,
      });
    });

    it('ArrowRight advances colIdx and prevents default', () => {
      const ev = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true });
      const preventSpy = vi.spyOn(ev, 'preventDefault');
      component.onGridKeydown(ev);
      expect(component.focusedCell).toMatchObject({ deckIdx: 0, rowIdx: 0, colIdx: 1 });
      expect(preventSpy).toHaveBeenCalled();
    });

    it('ArrowDown advances rowIdx', () => {
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.focusedCell).toMatchObject({ deckIdx: 0, rowIdx: 1, colIdx: 0 });
    });

    it('Home jumps to first column of current row', () => {
      component.focusedCell = { deckIdx: 0, rowIdx: 1, colIdx: 2 };
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'Home' }));
      expect(component.focusedCell.colIdx).toBe(0);
    });

    it('Ctrl+End jumps to last cell of the deck', () => {
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'End', ctrlKey: true }));
      expect(component.focusedCell).toMatchObject({ rowIdx: 1, colIdx: 2 });
    });

    it('moves focus without a scroll jump and scrolls the cell into view minimally', () => {
      const cell = document.createElement('button');
      const focusSpy = vi.spyOn(cell, 'focus');
      const scrollSpy = vi.fn();
      (cell as any).scrollIntoView = scrollSpy;
      Object.defineProperty(component, 'mapContainer', {
        value: { nativeElement: { querySelector: () => cell, querySelectorAll: () => [] } },
        configurable: true,
      });
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(scrollSpy).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
    });

    it('a deck switch re-seeds the roving tabindex but does not move focus', () => {
      const focusCellSpy = vi.spyOn(component as any, '_focusCell');
      const rovingSpy = vi.spyOn(component as any, '_applyRovingTabindex');
      vi.useFakeTimers();
      try {
        component.onDeckSelect(0);
        vi.advanceTimersByTime(10);
        expect(rovingSpy).toHaveBeenCalled();
        expect(focusCellSpy).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('Escape with an open tooltip closes it', () => {
      component.activeTooltip = { seat: makeSeat(), top: 0, left: 0, nextPassenger: null, lang: 'EN' } as any;
      const closeSpy = vi.spyOn(component, 'onTooltipClose');
      component.onGridKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(closeSpy).toHaveBeenCalled();
    });

    it('ignores unrelated keys (typing letters does not move focus)', () => {
      const ev = new KeyboardEvent('keydown', { key: 'a' });
      const preventSpy = vi.spyOn(ev, 'preventDefault');
      component.onGridKeydown(ev);
      expect(component.focusedCell).toMatchObject({ deckIdx: 0, rowIdx: 0, colIdx: 0 });
      expect(preventSpy).not.toHaveBeenCalled();
    });

    it('focusin on a gridcell with aria-rowindex/colindex updates focusedCell', () => {
      const el = document.createElement('button');
      el.setAttribute('aria-rowindex', '2');
      el.setAttribute('aria-colindex', '3');
      const ev = { target: el } as unknown as FocusEvent;
      component.onGridFocusin(ev);
      expect(component.focusedCell).toMatchObject({ rowIdx: 1, colIdx: 2 });
    });

    it("focusin records the focused seat's real deck from the ancestor .deck-wrapper", () => {
      // singleDeckMode=false renders every deck at once; a seat in deck 1 must
      // record deckIdx=1 even while activeDeckIndex is still 0, otherwise arrow
      // nav would index the wrong deck's rows.
      component.activeDeckIndex = 0;
      const wrapper = document.createElement('div');
      wrapper.className = 'deck-wrapper';
      wrapper.setAttribute('data-deck-index', '1');
      const el = document.createElement('button');
      el.setAttribute('aria-rowindex', '2');
      el.setAttribute('aria-colindex', '3');
      wrapper.appendChild(el);
      component.onGridFocusin({ target: el } as unknown as FocusEvent);
      expect(component.focusedCell).toMatchObject({ deckIdx: 1, rowIdx: 1, colIdx: 2 });
    });
  });

  // ─── Hover tooltip — focus-aware + hoverable (commit 8 / SC 1.4.13) ────
  //
  // Covers the three behaviour changes layered on top of the existing
  // hover-tooltip path: (a) focusin opens the tooltip when tooltipOnHover
  // is on, (b) onSeatMouseLeave defers the close so the cursor can land on
  // the tooltip, (c) tooltip mouseenter/mouseleave cancel/re-arm the close.
  describe('Hover tooltip a11y (commit 8)', () => {
    let savedDescriptor: PropertyDescriptor | undefined;
    let hadOntouchstart = false;

    beforeEach(() => {
      // The focus-driven hover tooltip path depends on the keyboard-nav
      // wiring (`onGridFocusin`) and the dialog focus contract.
      component.config = makeConfig({
        wcag: { gridSemantics: true, keyboardNavigation: true, tooltipDialog: true },
      });
      // Force non-touch — the hover/focus paths short-circuit on touch.
      resetCachedEnvironmentInfo();
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      hadOntouchstart = Object.prototype.hasOwnProperty.call(proto, 'ontouchstart');
      if (hadOntouchstart) {
        savedDescriptor = Object.getOwnPropertyDescriptor(proto, 'ontouchstart');
        delete proto['ontouchstart'];
      }
      Object.defineProperty(navigator, 'maxTouchPoints', {
        configurable: true,
        get: () => 0,
      });

      // Minimal in-memory content the focusin handler can resolve a seat from.
      component.content = [
        {
          rows: [
            {
              id: 'r1',
              seats: [
                makeSeat({ id: 's-1a', number: '1A', letter: 'A' }),
                makeSeat({ id: 's-1b', number: '1B', letter: 'B' }),
              ],
            },
          ],
          number: 1,
          scale: 1,
        },
      ];
      component.focusedCell = { deckIdx: 0, rowIdx: 0, colIdx: 0 };
      Object.defineProperty(component, 'mapContainer', {
        value: { nativeElement: { querySelector: () => null, querySelectorAll: () => [] } },
        configurable: true,
      });
    });

    afterEach(() => {
      const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
      if (hadOntouchstart && savedDescriptor) {
        Object.defineProperty(proto, 'ontouchstart', savedDescriptor);
      }
      resetCachedEnvironmentInfo();
    });

    function makeGridcellFocusEvent(rowIdx = 1, colIdx = 1): FocusEvent {
      const el = document.createElement('button');
      el.setAttribute('aria-rowindex', String(rowIdx));
      el.setAttribute('aria-colindex', String(colIdx));
      return { target: el } as unknown as FocusEvent;
    }

    it('onGridFocusin does NOT open the tooltip even with tooltipOnHover=true (React parity)', () => {
      component.config = makeConfig({
        tooltipOnHover: true,
        wcag: { gridSemantics: true, keyboardNavigation: true, tooltipDialog: true },
      });
      const tooltipSpy = vi.fn();
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onGridFocusin(makeGridcellFocusEvent(1, 1));

      expect(component.activeTooltip).toBeNull();
      expect(tooltipSpy).not.toHaveBeenCalled();
    });

    it('onGridFocusin does NOT open the tooltip when tooltipOnHover is off', () => {
      component.config = makeConfig({ tooltipOnHover: false });
      const tooltipSpy = vi.fn();
      component.tooltipRequested.subscribe(tooltipSpy);

      component.onGridFocusin(makeGridcellFocusEvent(1, 1));

      expect(component.activeTooltip).toBeNull();
      expect(tooltipSpy).not.toHaveBeenCalled();
    });
  });
});
