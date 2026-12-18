import { describe, expect, it } from 'vitest';
import { calculateMapSize } from './map-size';
import { JetsSeatMapPreparerService } from '../services/jets-seat-map-preparer.service';
import { IApiDeck, IApiRow, IApiSeat, IConfig } from '../types';

const seat = (letter: string, topOffset = 0): IApiSeat => ({ letter, topOffset });
const row = (
  number: number,
  topOffset: number,
  seatScheme: string,
  classCode: string,
  seatType: number,
  seats: IApiSeat[]
): IApiRow => ({ number, topOffset, seatScheme, classCode, seatType, seats });

/** Rows are out of order on purpose: the API does not sort them. */
const mainDeck = (): IApiDeck => ({
  rows: [
    row(1, 0, 'S-S', 'B', 3, [seat('A', -40), seat('C')]),
    row(11, 600, 'SS-SS', 'E', 1, [seat('A'), seat('B'), seat('C'), seat('D', 30)]),
    row(10, 400, 'SS-SS', 'E', 1, [seat('A'), seat('B'), seat('C'), seat('D')]),
  ],
  bulks: [
    { id: '1', topOffset: -100, height: 80 },
    { id: '2', topOffset: 760, height: 90 },
  ],
  exits: [{ type: 'left', topOffset: 300 }],
  wingsInfo: { topOffset: 100, height: 300 },
});

const upperDeck = (): IApiDeck => ({
  rows: [row(20, 0, 'S-S', 'E', 1, [seat('A'), seat('C')]), row(21, 150, 'S-S', 'E', 1, [seat('A'), seat('C')])],
  bulks: [],
  exits: [{ type: 'left', topOffset: 400 }],
});

function size(decks: IApiDeck[], overrides: Partial<IConfig> = {}, theme: IConfig['colorTheme'] = {}) {
  const config = {
    width: 400,
    visibleFuselage: true,
    visibleWings: true,
    visibleCabinTitles: true,
    singleDeckMode: true,
    ...overrides,
    colorTheme: {
      fuselageStrokeWidth: 10,
      deckHeightSpacing: 0,
      deckSeparation: 0,
      wingsWidth: 85,
      cabinTitlesWidth: 80,
      ...theme,
    },
  } as IConfig;
  const content = new JetsSeatMapPreparerService().prepareContent({ decks }, config);
  return calculateMapSize(
    decks,
    content.map(deck => deck.nativeDeckWidth!),
    config
  );
}

function expectSize(actual: ReturnType<typeof size>, innerWidth: number, totalHeight: number, deckHeights: number[]) {
  expect(actual!.innerWidth).toBeCloseTo(innerWidth, 5);
  expect(actual!.totalHeight).toBeCloseTo(totalHeight, 5);
  expect(actual!.deckHeights).toHaveLength(deckHeights.length);
  deckHeights.forEach((height, i) => expect(actual!.deckHeights[i]).toBeCloseTo(height, 5));
}

// The expected numbers come from the React lib for the same decks and settings.
describe('calculateMapSize', () => {
  it('should count the deck, nose and tail on a one-deck plane', () => {
    expectSize(size([mainDeck()]), 689, 2034.6, [2034.6]);
  });

  it('should give the whole plane and each deck on a two-deck plane', () => {
    const theme = { deckHeightSpacing: 200, deckSeparation: 50 };
    expectSize(size([mainDeck(), upperDeck()], {}, theme), 689, 3664.6, [2914.6, 2514.6]);
  });

  it('should add the deck separation when all decks are shown', () => {
    const theme = { deckHeightSpacing: 200, deckSeparation: 50 };
    expectSize(size([mainDeck(), upperDeck()], { singleDeckMode: false }, theme), 689, 3714.6, [2964.6, 2564.6]);
  });

  it('should not count nose and tail when the fuselage is hidden', () => {
    expectSize(size([mainDeck()], { visibleFuselage: false }), 689, 1070, [1070]);
  });

  it('should count only the visible part when nose or tail is hidden', () => {
    expect(size([mainDeck()], { visibleTail: false })!.totalHeight).toBeCloseTo(1070 + 689, 5);
    expect(size([mainDeck()], { visibleNose: false })!.totalHeight).toBeCloseTo(1070 + 689 * 0.4, 5);
  });

  it('should limit the wings to a quarter of the map width', () => {
    expectSize(size([mainDeck()], { width: 200, visibleCabinTitles: false }), 619, 1936.6, [1936.6]);
  });

  it('should count no wings on a plane without wings', () => {
    expectSize(size([upperDeck()], { visibleCabinTitles: false }), 430, 1272, [1272]);
  });

  it('should use the cabin titles width when wings are hidden', () => {
    expectSize(size([mainDeck()], { visibleWings: false }), 679, 2020.6, [2020.6]);
  });

  it('should use the default theme and draw everything when nothing is set', () => {
    const decks = [mainDeck()];
    const config = { width: 400 } as IConfig;
    const content = new JetsSeatMapPreparerService().prepareContent({ decks }, config);
    const result = calculateMapSize(decks, [content[0].nativeDeckWidth!], config)!;

    // cabin titles 80, stroke 12, spacing 200
    expect(result.innerWidth).toBeCloseTo(455 + 44 + 160 + 24, 5);
    expect(result.totalHeight).toBeCloseTo(1070 + 683 * 1.4 + 400, 5);
  });

  it('should keep the deck index and count 0 for a deck without rows', () => {
    const result = size([{ rows: [] }, upperDeck()])!;
    const hull = result.innerWidth * 1.4;

    expect(result.deckHeights).toHaveLength(2);
    expect(result.deckHeights[0]).toBeCloseTo(hull, 5);
    expect(result.deckHeights[1]).toBeCloseTo(750 + hull, 5);
  });

  it('should return null when rows have no offsets', () => {
    expect(size([{ rows: [{ seats: [{ letter: 'A' }], classCode: 'E' }] }])).toBeNull();
  });

  it('should return null without decks', () => {
    expect(calculateMapSize([], [], { width: 400 } as IConfig)).toBeNull();
  });
});
