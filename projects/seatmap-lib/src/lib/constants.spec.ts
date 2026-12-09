import { describe, it, expect } from 'vitest';
import { DEFAULT_SUPPORTED_FEATURES } from './constants';

describe('DEFAULT_SUPPORTED_FEATURES', () => {
  it('should list the 40 seat features of the React lib in the same order', () => {
    expect(DEFAULT_SUPPORTED_FEATURES).toEqual([
      'audioVideo',
      'babyBassinet',
      'bassinet',
      'doNotRecline',
      'exitRow',
      'extraLegroom',
      'getColdByExit',
      'invertedSeat',
      'limitedOverheadStorage',
      'limitedRecline',
      'misalignedWindow',
      'narrower',
      'nearGalley',
      'nearLavatory',
      'nearStairs',
      'noFloorStorage',
      'noOverheadStorage',
      'noWindow',
      'personalTvInArmrest',
      'powerPlug',
      'prereclinedSeat',
      'reservedCrewSeat',
      'restrictedLegroom',
      'standardSeat',
      'storageBoxBetweenWall',
      'trayTableInArmrest',
      'usbPlug',
      'usbPowerPlug',
      'wifiEnabled',
      'wingInWindow',
      'extraRoomSideStorage',
      'nearBassinetLocation',
      'noisyPlace',
      'sideArmrestOnDoor',
      'storageBinUnderWindow',
      'extraPrivacy',
      'additionalSpace',
      'additionalStorage',
      'minibar',
      'rowConvertsToBed',
    ]);
    expect(DEFAULT_SUPPORTED_FEATURES).toHaveLength(40);
  });
});
