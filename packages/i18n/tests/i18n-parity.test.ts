import { describe, expect, it } from 'bun:test';
import { getAllKeys } from '../src/index';

describe('i18n key parity', () => {
  it('has 100% key parity between en and bn', () => {
    const enKeys = getAllKeys('en');
    const bnKeys = getAllKeys('bn');
    expect(enKeys).toEqual(bnKeys);
    expect(enKeys.length).toBeGreaterThan(80);
  });
});
