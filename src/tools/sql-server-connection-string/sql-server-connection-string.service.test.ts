import { describe, expect, it } from 'vitest';
import { parseConnectionString, quoteValue, setConnectionStringValue } from './sql-server-connection-string.service';

describe('sql-server-connection-string', () => {
  describe('quoteValue', () => {
    it('quotes values that need it', () => {
      expect(quoteValue('simple')).toBe('simple');
      expect(quoteValue('a;b')).toBe('\'a;b\'');
      expect(quoteValue('a\'b')).toBe('"a\'b"');
      expect(quoteValue('a\'"b')).toBe('{a\'"b}');
      expect(quoteValue('a}"\'b')).toBe('{a}}"\'b}');
    });
  });

  describe('parseConnectionString', () => {
    it('normalizes aliases and detects Windows authentication', () => {
      const parsed = parseConnectionString('SERVER=db;database=shop;Trusted_Connection=yes;PWD=secret;Encrypt=Strict;TrustServerCertificate=true');

      expect(parsed.entries.map(({ key }) => key)).toEqual([
        'Data Source',
        'Initial Catalog',
        'Integrated Security',
        'Password',
        'Encrypt',
        'Trust Server Certificate',
      ]);
      expect(parsed.entries[0].value).toBe('db');
      expect(parsed.authMode).toBe('windows');
      expect(parsed.warnings.some(({ message }) => message.includes('ignored'))).toBe(true);
      expect(parsed.warnings.some(({ message }) => message.includes('Encrypt=Strict'))).toBe(true);
    });

    it('keeps the last value when a keyword is repeated through an alias', () => {
      const parsed = parseConnectionString('Server=a;Data Source=b');

      expect(parsed.entries).toHaveLength(1);
      expect(parsed.entries[0].value).toBe('b');
    });

    it('parses quoted values containing semicolons and quotes', () => {
      const parsed = parseConnectionString('Password=\'a;b\';User ID="x;y";Server=db');

      expect(parsed.entries.find(({ key }) => key === 'Password')?.value).toBe('a;b');
      expect(parsed.entries.find(({ key }) => key === 'User ID')?.value).toBe('x;y');
    });

    it('parses brace-escaped values', () => {
      const parsed = parseConnectionString('Password={a}}b};Server=db');

      expect(parsed.entries.find(({ key }) => key === 'Password')?.value).toBe('a}b');
    });

    it('reports Authentication combined with Integrated Security as an error', () => {
      const parsed = parseConnectionString('Authentication=Active Directory Default;Integrated Security=true');

      expect(parsed.authMode).toBe('entra');
      expect(parsed.warnings.some(({ type, message }) => type === 'error' && message.includes('Integrated Security'))).toBe(true);
    });

    it('reports a password on a method that does not accept one', () => {
      const parsed = parseConnectionString('Authentication=Active Directory Interactive;Password=secret');

      expect(parsed.warnings.some(({ type, message }) => type === 'error' && message.includes('not allowed'))).toBe(true);
    });

    it('reports unknown keywords', () => {
      const parsed = parseConnectionString('Server=db;Foo=bar');

      expect(parsed.warnings.some(({ message }) => message.includes('Unknown keyword "Foo"'))).toBe(true);
    });

    it('reports an invalid pool size range', () => {
      const parsed = parseConnectionString('Min Pool Size=10;Max Pool Size=5');

      expect(parsed.warnings.some(({ type, message }) => type === 'error' && message.includes('Min Pool Size'))).toBe(true);
    });
  });

  describe('setConnectionStringValue', () => {
    it('adds a key to an empty string', () => {
      expect(setConnectionStringValue('', 'Data Source', 'localhost')).toBe('Data Source=localhost');
    });

    it('updates an existing key and keeps the other entries', () => {
      expect(setConnectionStringValue('Server=db;Database=shop;Encrypt=Strict', 'Data Source', 'other'))
        .toBe('Data Source=other;Initial Catalog=shop;Encrypt=Strict');
    });

    it('removes a key when the value is undefined', () => {
      expect(setConnectionStringValue('Server=db;Encrypt=Strict', 'Encrypt', undefined)).toBe('Data Source=db');
    });

    it('keeps unknown keys', () => {
      expect(setConnectionStringValue('Server=db;Foo=bar', 'Data Source', 'other')).toBe('Data Source=other;Foo=bar');
    });

    it('quotes values that need it and round-trips them', () => {
      const withValue = setConnectionStringValue('', 'Password', 'p;a\'s"s}s');

      expect(withValue).toBe('Password={p;a\'s"s}}s}');
      expect(parseConnectionString(withValue).entries[0].value).toBe('p;a\'s"s}s');
    });

    it('preserves leading and trailing spaces in passwords', () => {
      const withValue = setConnectionStringValue('', 'Password', ' secret ');

      expect(withValue).toBe('Password=\' secret \'');
      expect(parseConnectionString(withValue).entries[0].value).toBe(' secret ');
    });
  });
});
