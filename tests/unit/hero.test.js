import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PEOPLE } from '../../shared/ai/persona.js';
import { cleanProfile, equip, freshProfile, kitOf } from '../../shared/rules/profile.js';
import { SALVAGERS } from '../../src/render/salvager.js';

describe('Wren', () => {
  it('is in every locker, including saves from before she existed', () => {
    const old = { ...freshProfile(), owned: ['odile', 'juno'], equipped: { ...freshProfile().equipped, outfit: 'juno' } };
    const now = cleanProfile(JSON.parse(JSON.stringify(old)));
    expect(now.owned).toContain('wren'); expect(now.equipped.outfit).toBe('juno');
    expect(kitOf(equip(now, 'wren').equipped).who).toBe('wren');
  });
  it('every character has a model and a way of fighting', () => {
    for (const who of Object.keys(SALVAGERS)) {
      expect(fs.existsSync(`public/assets/models/${who}.glb`), who).toBe(true);
      expect(PEOPLE[who]?.style, who).toBeTruthy();
    }
  });
});
