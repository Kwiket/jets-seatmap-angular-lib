import { describe, it, expect } from 'vitest';
import { bulkTemplateService, IBulkStyle, SUPPORTED_BULKS_COUNT } from './bulk-template.service';

const style: IBulkStyle = { baseColor: '#000', cutColor: '#fff', stickerColor: '#000', bulkFloorIconColor: '#000' };

describe('SUPPORTED_BULKS_COUNT', () => {
  it('should count every bulk template except the fallback one', () => {
    expect(SUPPORTED_BULKS_COUNT).toBe(29);
    expect(bulkTemplateService.getBulkIcon(SUPPORTED_BULKS_COUNT, style)).not.toBe('');
    expect(bulkTemplateService.getBulkIcon(SUPPORTED_BULKS_COUNT + 1, style)).toBe('');
  });
});

describe('getBulkIcon icon color', () => {
  const colors: IBulkStyle = { ...style, stickerColor: '#111111', bulkFloorIconColor: '#222222' };

  it.each(['26', '27', '28'])('should paint floor icon #%s with bulkFloorIconColor', id => {
    const svg = bulkTemplateService.getBulkIcon(id, colors);
    expect(svg).toContain('#222222');
    expect(svg).not.toContain('#111111');
  });

  it('should paint the icons of bulk #29 with bulkIconColor', () => {
    const svg = bulkTemplateService.getBulkIcon('29', colors);
    expect(svg.match(/#111111/g)).toHaveLength(2);
    expect(svg).not.toContain('#222222');
  });
});
