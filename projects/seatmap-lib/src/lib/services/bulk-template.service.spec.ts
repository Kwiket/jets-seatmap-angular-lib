import { describe, it, expect } from 'vitest';
import { bulkTemplateService, IBulkStyle, SUPPORTED_BULKS_COUNT } from './bulk-template.service';

const style: IBulkStyle = { baseColor: '#000', cutColor: '#fff', stickerColor: '#000', bulkFloorIconColor: '#000' };

describe('SUPPORTED_BULKS_COUNT', () => {
  it('should count every bulk template except the fallback one', () => {
    expect(SUPPORTED_BULKS_COUNT).toBeGreaterThan(0);
    expect(bulkTemplateService.getBulkIcon(SUPPORTED_BULKS_COUNT, style)).not.toBe('');
    expect(bulkTemplateService.getBulkIcon(SUPPORTED_BULKS_COUNT + 1, style)).toBe('');
  });
});
