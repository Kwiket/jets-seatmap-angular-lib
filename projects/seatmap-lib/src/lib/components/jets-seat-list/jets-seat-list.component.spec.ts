import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { JetsSeatListComponent } from './jets-seat-list.component';
import { IDeckData, ISeatData } from '../../types';
import { ENTITY_STATUS_MAP, ENTITY_TYPE_MAP } from '../../constants';

function makeSeat(overrides: Partial<ISeatData> = {}): ISeatData {
  return {
    id: 'seat',
    letter: 'A',
    type: ENTITY_TYPE_MAP.seat,
    status: ENTITY_STATUS_MAP.available,
    size: 32,
    number: '1A',
    color: '#4CAF50',
    seatIconType: 0,
    price: 10,
    currency: '€',
    ...overrides,
  };
}

function makeContent(): IDeckData[] {
  return [
    {
      rows: [
        {
          id: 'r1',
          name: '1',
          seats: [
            makeSeat({ id: 's-1a', letter: 'A', number: '1A', price: 30 }),
            makeSeat({ id: 's-1b', letter: 'B', number: '1B', price: 10, type: ENTITY_TYPE_MAP.aisle }),
            makeSeat({ id: 's-1c', letter: 'C', number: '1C', price: 20 }),
          ],
        },
        { id: 'r2', name: '2', seats: [makeSeat({ id: 's-2a', letter: 'A', number: '2A', price: 5 })] },
      ],
      number: 1,
      scale: 1,
    },
  ];
}

describe('JetsSeatListComponent', () => {
  let fixture: ComponentFixture<JetsSeatListComponent>;
  let component: JetsSeatListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JetsSeatListComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(JetsSeatListComponent);
    component = fixture.componentInstance;
    component.content = makeContent();
    fixture.detectChanges();
  });

  it('renders one <tr> per real seat (skips aisle/empty)', () => {
    const rows = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    // 3 real seats out of 4 (one is aisle)
    expect(rows.length).toBe(3);
  });

  it('renders a semantic table with caption and column headers', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('table caption')).toBeTruthy();
    const headers = root.querySelectorAll('thead th[scope="col"]');
    // Row, Seat, Cabin, Position, Action (Features hidden — none here).
    expect(headers.length).toBeGreaterThanOrEqual(5);
  });

  it('Row column shows the numeric row, not the internal row id', () => {
    const firstRowCell = (fixture.nativeElement as HTMLElement).querySelector('tbody tr .jets-seat-list__col-row');
    // Seat '1A' → row '1' (never 'r1' / 'row-0').
    expect(firstRowCell?.textContent?.trim()).toBe('1');
  });

  it('has no separate Price or Status column (merged into the action button)', () => {
    const headers = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('thead th')).map(th =>
      th.textContent?.trim()
    );
    expect(headers).not.toContain('Price');
    expect(headers).not.toContain('Status');
  });

  it('unavailable seat renders a disabled "Unavailable" button instead of Select', () => {
    component.content = [
      {
        rows: [
          { id: 'r', name: '9', seats: [makeSeat({ id: 'u', number: '9A', status: ENTITY_STATUS_MAP.unavailable })] },
        ],
        number: 1,
        scale: 1,
      },
    ];
    fixture.componentRef.setInput('isSelectAvailable', true);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('tbody tr button');
    expect(btn?.textContent?.trim()).toBe('Unavailable');
    expect(btn?.disabled).toBe(true);
  });

  it('paid available seat shows the price on the Select button, free seats show "Select"', () => {
    component.content = [
      {
        rows: [
          {
            id: 'r',
            name: '9',
            seats: [
              makeSeat({ id: 'paid', number: '9A', price: 33, currency: 'USD' }),
              makeSeat({ id: 'free', number: '9B', price: 0 }),
            ],
          },
        ],
        number: 1,
        scale: 1,
      },
    ];
    fixture.componentRef.setInput('isSelectAvailable', true);
    fixture.detectChanges();
    const btns = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody tr button')
    ).map(b => b.textContent?.trim());
    expect(btns[0]).toBe('USD 33');
    expect(btns[1]).toBe('Select');
  });

  function buttonLabels(seats: ISeatData[]): (string | undefined)[] {
    component.content = [{ rows: [{ id: 'r', name: '9', seats }], number: 1, scale: 1 }];
    fixture.componentRef.setInput('isSelectAvailable', true);
    fixture.detectChanges();
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody tr button')
    ).map(b => b.textContent?.trim());
  }

  it('config.currencySign wins over the seat currency in the price label (React parity)', () => {
    fixture.componentRef.setInput('currencySign', '€');
    expect(buttonLabels([makeSeat({ id: 'p', number: '9A', price: 29, currency: 'USD' })])).toEqual(['€ 29']);
  });

  it('price without any currency shows the bare number, never "undefined"', () => {
    expect(buttonLabels([makeSeat({ id: 'p', number: '9A', price: 29, currency: undefined })])).toEqual(['29']);
  });

  it('seat without a price shows "Select"', () => {
    expect(buttonLabels([makeSeat({ id: 'p', number: '9A', price: undefined, currency: undefined })])).toEqual([
      'Select',
    ]);
  });

  it('cabin cell shows the full class name on every row, whatever customCabinTitles say (React parity)', () => {
    component.content = [
      {
        rows: [
          { id: 'r1', name: '1', cabinTitle: 'Biz', seats: [makeSeat({ id: 'b1', number: '1A', classCode: 'B' })] },
          { id: 'r2', name: '2', seats: [makeSeat({ id: 'b2', number: '2A', classCode: 'B' })] },
          {
            id: 'r3',
            name: '20',
            cabinTitle: 'Premium',
            seats: [makeSeat({ id: 'p1', number: '20A', classCode: 'P' })],
          },
          { id: 'r4', name: '30', seats: [makeSeat({ id: 'e1', number: '30A', classCode: 'E' })] },
          { id: 'r5', name: '31', seats: [makeSeat({ id: 'x1', number: '31A', classCode: 'X' })] },
        ],
        number: 1,
        scale: 1,
      },
    ];
    fixture.detectChanges();
    const cabins = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')).map(tr =>
      tr.querySelectorAll('td')[2].textContent?.trim()
    );
    expect(cabins).toEqual(['Business', 'Business', 'Premium economy', 'Economy', 'X']);
  });

  it('hides the Features column when no seat carries features', () => {
    const headers = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('thead th')).map(th =>
      th.textContent?.trim()
    );
    expect(headers).not.toContain('Features');
  });

  it('shows the Features column when at least one seat has a feature', () => {
    component.content = [
      {
        rows: [
          {
            id: 'r1',
            name: '10',
            seats: [makeSeat({ id: 's', number: '10A', features: [{ key: 'wifi', title: 'Wi-Fi' }] })],
          },
        ],
        number: 1,
        scale: 1,
      },
    ];
    fixture.detectChanges();
    const headers = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('thead th')).map(th =>
      th.textContent?.trim()
    );
    expect(headers).toContain('Features');
  });

  it('positionFilter = window shows window seats and excludes middle seats', () => {
    // Row 5A | 5B | 5C → 5A first (window), 5C last (window), 5B middle.
    component.content = [
      {
        rows: [
          {
            id: 'r',
            name: '5',
            seats: [
              makeSeat({ id: 'a', number: '5A' }),
              makeSeat({ id: 'b', number: '5B' }),
              makeSeat({ id: 'c', number: '5C' }),
            ],
          },
        ],
        number: 1,
        scale: 1,
      },
    ];
    component.positionFilter = 'window';
    fixture.detectChanges();
    const seatCells = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr td:nth-child(2)')
    ).map(td => td.textContent?.trim());
    expect(seatCells).toEqual(['5A', '5C']);
  });

  it('Select click emits seatSelected with the seat', () => {
    const spy = vi.fn();
    component.seatSelected.subscribe(spy);
    fixture.componentRef.setInput('isSelectAvailable', true);
    fixture.detectChanges();
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody tr button');
    buttons[0].click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].id).toBe('s-1a');
  });

  it('Unselect click emits seatUnselected when a seat carries a passenger', () => {
    component.content = [
      {
        rows: [{ id: 'r1', name: '1', seats: [makeSeat({ id: 's-1a', passenger: { id: 'p1', abbr: 'JD' } })] }],
        number: 1,
        scale: 1,
      },
    ];
    fixture.detectChanges();
    const spy = vi.fn();
    component.seatUnselected.subscribe(spy);
    const btn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('tbody tr button');
    btn!.click();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].id).toBe('s-1a');
  });

  it('Select button is disabled when isSelectAvailable is false and seat has no passenger', () => {
    fixture.componentRef.setInput('isSelectAvailable', false);
    fixture.detectChanges();
    const btn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('tbody tr button');
    expect(btn?.disabled).toBe(true);
  });

  it('sortKey = priceAsc orders rows by price ascending', () => {
    component.sortKey = 'priceAsc';
    fixture.detectChanges();
    const cells = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')).map(tr =>
      tr.querySelector('td:nth-child(2)')?.textContent?.trim()
    );
    // Real seats: 1A (30), 1C (20), 2A (5). Asc → 2A, 1C, 1A.
    expect(cells).toEqual(['2A', '1C', '1A']);
  });

  const cells = (selector: string) =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(selector)).map(el => el.textContent?.trim());

  const showSeats = (seats: ISeatData[]) => {
    component.content = [{ rows: [{ id: 'r', name: '9', seats }], number: 1, scale: 1 }];
    fixture.detectChanges();
  };

  it('Features column shows title or value, never the boolean value or a measurement', () => {
    showSeats([
      makeSeat({
        id: 'f',
        number: '9A',
        features: [
          { key: 'wifi', title: 'Wi-Fi', value: true },
          { key: 'limitedRecline', title: null, value: 'Limited recline' },
          { key: 'unknown', title: null, value: true },
        ],
        measurements: [{ key: 'pitch', title: 'Pitch', value: '31' }],
      }),
      makeSeat({ id: 'n', number: '9B' }),
    ]);
    expect(cells('tbody .jets-seat-list__col-features')).toEqual(['Wi-Fi, Limited recline', '—']);
  });

  it('marks the columns that drop on a narrow list', () => {
    showSeats([makeSeat({ id: 'f', number: '9A', features: [{ key: 'wifi', title: 'Wi-Fi' }] })]);
    expect(cells('thead .jets-seat-list__col-cabin')).toEqual(['Cabin']);
    expect(cells('thead .jets-seat-list__col-position')).toEqual(['Position']);
    expect(cells('thead .jets-seat-list__col-features')).toEqual(['Features']);
  });

  describe('deck filter', () => {
    const twoDecks = (): IDeckData[] => [
      { rows: [{ id: 'a', seats: [makeSeat({ id: 'l', number: '33A' })] }], number: 1 },
      { rows: [{ id: 'b', seats: [makeSeat({ id: 'u', number: '1A' })] }], number: 2 },
    ];
    const deckSelect = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select[name="deckFilter"]');

    it('is not there on a plane with one deck', () => {
      expect(deckSelect()).toBeNull();
    });

    it('shows the seats of the chosen deck', async () => {
      fixture.componentRef.setInput('content', twoDecks());
      fixture.detectChanges();
      await fixture.whenStable();
      expect(cells('select[name="deckFilter"] option')).toEqual(['All decks', 'Deck 1', 'Deck 2']);
      expect(cells('tbody td:nth-child(2)')).toEqual(['33A', '1A']);

      deckSelect()!.value = '1';
      deckSelect()!.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(cells('tbody td:nth-child(2)')).toEqual(['1A']);
    });

    it('uses the list language', () => {
      fixture.componentRef.setInput('content', twoDecks());
      fixture.componentRef.setInput('lang', 'DE');
      fixture.detectChanges();
      expect(cells('select[name="deckFilter"] option')[0]).toBe('Alle Decks');
    });
  });

  describe('selectDisabledReason', () => {
    const button = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('tbody button')!;
    const setReason = (reason: string | null) => {
      fixture.componentRef.setInput('isSelectAvailable', true);
      fixture.componentRef.setInput('selectDisabledReason', () => reason);
      showSeats([makeSeat({ id: 'p', number: '9A', price: 29, currency: 'USD' })]);
    };

    it('disables the button, puts the reason into its name and blocks the select', () => {
      setReason('The seat is only for: children');
      const spy = vi.fn();
      component.seatSelected.subscribe(spy);
      component.onSelectClick(component.content[0].rows[0].seats[0]);
      expect(button().disabled).toBe(true);
      expect(button().getAttribute('aria-label')).toBe('USD 29, The seat is only for: children');
      expect(spy).not.toHaveBeenCalled();
    });

    it('disables the button without a text for an empty reason', () => {
      setReason('');
      expect(button().disabled).toBe(true);
      expect(button().hasAttribute('aria-label')).toBe(false);
    });

    it('leaves the button enabled for null', () => {
      setReason(null);
      expect(button().disabled).toBe(false);
      expect(button().hasAttribute('aria-label')).toBe(false);
    });
  });
});
