import { describe, it, expect } from 'vitest';
import { lightSide, relightEditPrompt } from '@/lib/server/gen/inputs';
import { EDIT_TOOL_MODEL } from '@/lib/catalog/models';
import { quote } from '@/config/pricing';
import { CREDIT_USD_FLOOR } from '@/config/price-table';

describe('relight', () => {
  it('maps the light pad to a side', () => {
    expect(lightSide(0.1, 0.5)).toBe('Left');
    expect(lightSide(0.9, 0.5)).toBe('Right');
    expect(lightSide(0.5, 0.08)).toBe('Top');
    expect(lightSide(0.5, 0.95)).toBe('Bottom');
    expect(lightSide(0.5, 0.5)).toBe('None');
  });
  it('tells the model the light the user set and to keep everything else', () => {
    const t = relightEditPrompt('', { temperature: 3000, intensity: 90, lightX: 0.1, lightY: 0.5 });
    expect(t).toContain('warm golden');
    expect(t).toContain('strong');
    expect(t).toContain('from the left side');
    expect(t).toContain('change only the lighting');
    expect(relightEditPrompt('sunset "glow"', {})).toContain('Lighting mood: sunset glow.');
  });
  it('runs on Nano Banana for 6 credits with ≥ 2.5× margin', () => {
    expect(EDIT_TOOL_MODEL.relight).toBe('nano-banana');
    const q = quote('edit.image', { tool: 'relight' }, { plan: 'free', planMaxResolution: '720p', planBoostIncluded: false } as never);
    expect(q.total).toBe(6);
    expect((q.total * CREDIT_USD_FLOOR) / 0.039).toBeGreaterThanOrEqual(2.5);
  });
});
