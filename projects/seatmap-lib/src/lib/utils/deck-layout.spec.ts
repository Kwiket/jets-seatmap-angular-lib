import { describe, expect, it } from 'vitest';
import { IDeckData, ISeatData } from '../types';
import { getCabinSubDeckWingTopAdjust } from './cabin-utils';
import { getDeckSpacingPx, getDeckTopPadding } from './deck-layout';

function makeDeck(offsets: { bulk?: number; exit?: number; seat?: number } = {}, scale = 0.5): IDeckData {
  return {
    number: 1,
    scale,
    rows: [{ id: 'r1', topOffset: 0, seats: [{ topOffset: offsets.seat } as ISeatData] }],
    extras: {
      bulks: offsets.bulk == null ? [] : [{ topOffset: offsets.bulk }],
      exits: offsets.exit == null ? [] : [{ type: 'left', topOffset: offsets.exit }],
    },
  } as IDeckData;
}

describe('deck layout', () => {
  it('should scale the deck spacing and tell "not set" from 0', () => {
    expect(getDeckSpacingPx(100, 0.3)).toBe(30);
    expect(getDeckSpacingPx(0, 0.3)).toBe(0);
    expect(getDeckSpacingPx(undefined, 0.3)).toBeNull();
    expect(getDeckSpacingPx(-50, 0.3)).toBe(0);
  });

  it('should leave 120 units above the highest bulk, exit or first-row seat', () => {
    expect(getDeckTopPadding(makeDeck())).toBe(60);
    expect(getDeckTopPadding(makeDeck({ bulk: -300, exit: -200, seat: -50 }))).toBe(210);
    expect(getDeckTopPadding(makeDeck({ bulk: -100, exit: -200, seat: -50 }))).toBe(160);
    expect(getDeckTopPadding(makeDeck({ bulk: 100, seat: -50 }))).toBe(85);
  });

  it('should keep the old wing offset of a cabin sub-deck without the spacing argument', () => {
    const deck = makeDeck({ bulk: -300 });
    expect(getCabinSubDeckWingTopAdjust(deck)).toBe(4 + 210);
    expect(getCabinSubDeckWingTopAdjust(deck, 0)).toBe(210);
    expect(getCabinSubDeckWingTopAdjust(deck, 200)).toBe(100 + 210);
  });
});
