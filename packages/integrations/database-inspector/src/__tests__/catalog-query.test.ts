import { describe, expect, it } from 'vitest';

import {
  applyCatalogNameAndLimit,
  clampCatalogLimit,
  DEFAULT_CATALOG_LIMIT,
  MAX_CATALOG_LIMIT,
  normalizeNameContains,
} from '../catalog-query.js';
import type { DatabaseObjectSummary } from '../types.js';

function object(name: string): DatabaseObjectSummary {
  return {
    id: `dbo.${name}`,
    schema: 'dbo',
    name,
    kind: 'table',
    definitionAvailable: true,
    dependencySupport: 'none',
  };
}

describe('normalizeNameContains', () => {
  it('ignores searches shorter than 2 characters', () => {
    expect(normalizeNameContains(undefined)).toBeUndefined();
    expect(normalizeNameContains('')).toBeUndefined();
    expect(normalizeNameContains('a')).toBeUndefined();
  });

  it('lowercases a usable search', () => {
    expect(normalizeNameContains(' Emp ')).toBe('emp');
  });
});

describe('clampCatalogLimit', () => {
  it('leaves omitted limits uncapped and clamps explicit values', () => {
    expect(clampCatalogLimit(undefined)).toBeUndefined();
    expect(clampCatalogLimit(0)).toBe(1);
    expect(clampCatalogLimit(DEFAULT_CATALOG_LIMIT)).toBe(DEFAULT_CATALOG_LIMIT);
    expect(clampCatalogLimit(9999)).toBe(MAX_CATALOG_LIMIT);
  });
});

describe('applyCatalogNameAndLimit', () => {
  const objects = [object('Employee'), object('Employer'), object('LeaveRequest')];

  it('filters by nameContains and reports truncation', () => {
    const result = applyCatalogNameAndLimit(objects, { nameContains: 'emp', limit: 1 });

    expect(result.objects.map((item) => item.name)).toEqual(['Employee']);
    expect(result.truncated).toBe(true);
    expect(result.warnings[0]).toContain('truncated');
  });

  it('returns the full filtered set when under the limit', () => {
    const result = applyCatalogNameAndLimit(objects, { nameContains: 'leave' });

    expect(result.objects.map((item) => item.name)).toEqual(['LeaveRequest']);
    expect(result.truncated).toBe(false);
    expect(result.warnings).toEqual([]);
  });
});
