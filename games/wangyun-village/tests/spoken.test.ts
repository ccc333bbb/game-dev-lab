import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { spoken } from '../src/spoken.ts';
import { voiceLines } from '../tools/voice-lines.ts';
import { DATA, root } from './helpers.ts';

it('每段 NPC 台詞和招呼有一份對應的 MP3，不留改稿前的舊聲音', () => {
  const dir = join(root, 'public/assets/voice'), lines = voiceLines(DATA);
  expect([...new Set(lines.map(l => l.id))].sort()).toEqual(Object.keys(DATA.npcs).sort());
  expect(readdirSync(dir).sort()).toEqual(lines.map(l => l.file).sort());
  for (const v of lines) {
    const b = readFileSync(join(dir, v.file));
    expect(b.length, v.file).toBeGreaterThan(1000);
    expect(b.subarray(0, 3).toString(), v.file).toBe('ID3');
  }
});
it('旁白和舞台動作不朗讀，只改括號內動作不會換聲音', () => {
  expect(spoken('gu', '（他轉過身。）')).toBeNull();
  expect(spoken('gu', '……')).toBeNull();
  expect(spoken('gu', '（笑）好。')).toEqual(spoken('gu', '好。'));
  expect(spoken('gu', '好。')).not.toEqual(spoken('lu', '好。'));
});
