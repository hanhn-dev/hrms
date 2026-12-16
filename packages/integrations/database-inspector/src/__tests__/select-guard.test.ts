import { describe, expect, it } from 'vitest';

import {
  assertSelectOnly,
  wrapSelectForSqliteLimit,
  wrapSelectForSqlServerLimit,
} from '../select-guard.js';

describe('assertSelectOnly', () => {
  it('accepts a plain SELECT', () => {
    expect(assertSelectOnly('SELECT 1')).toBe('SELECT 1');
  });

  it('rejects DML and EXEC', () => {
    expect(() => assertSelectOnly('INSERT INTO T VALUES (1)')).toThrow(/SELECT/i);
    expect(() => assertSelectOnly('SELECT 1; UPDATE T SET x = 1')).toThrow(/semicolon/i);
    expect(() => assertSelectOnly('SELECT * FROM t WHERE 1=1 EXEC sp_help')).toThrow(/forbidden/i);
  });
});

describe('wrapSelectForSqlServerLimit', () => {
  it('wraps a plain SELECT with TOP', () => {
    expect(wrapSelectForSqlServerLimit('SELECT Id FROM dbo.Employee', 5)).toContain('SELECT TOP (5)');
  });
});

describe('wrapSelectForSqliteLimit', () => {
  it('wraps a plain SELECT with LIMIT', () => {
    expect(wrapSelectForSqliteLimit('SELECT Id FROM Employee', 5)).toContain('LIMIT 5');
  });
});
