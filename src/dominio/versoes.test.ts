import { expect, it } from 'vitest';
import { maisRecente } from './versoes';

it('compara versões por número e não por texto', () => {
  expect(maisRecente('v1.10.0', '1.9.3')).toBe(true);
  expect(maisRecente('v1.3.0', '1.3.0')).toBe(false);
  expect(maisRecente('v1.2.9', '1.3.0')).toBe(false);
  expect(maisRecente('teste', '1.3.0')).toBe(false);
});
