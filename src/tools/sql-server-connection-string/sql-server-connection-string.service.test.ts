import { describe, expect, it } from 'vitest';
import type { SqlConnectionOptions } from './sql-server-connection-string.service';
import { buildConnectionString, parseConnectionString, quoteValue } from './sql-server-connection-string.service';

const baseOptions: SqlConnectionOptions = {
  dataSource: 'localhost',
  initialCatalog: '',
  authMode: 'windows',
  entraAuthMethod: 'Active Directory Default',
  userId: '',
  password: '',
  encrypt: 'Mandatory',
  trustServerCertificate: false,
  hostNameInCertificate: '',
  applicationName: '',
  applicationIntent: 'ReadWrite',
  multiSubnetFailover: false,
  connectTimeout: 15,
  commandTimeout: 30,
  pooling: true,
  minPoolSize: 0,
  maxPoolSize: 100,
  multipleActiveResultSets: false,
  packetSize: 8000,
  connectRetryCount: 1,
  connectRetryInterval: 10,
};

describe('sql-server-connection-string', () => {
  describe('buildConnectionString', () => {
    it('builds a Windows authentication string without credentials', () => {
      const result = buildConnectionString(baseOptions);

      expect(result).toBe('Data Source=localhost;Integrated Security=True;Encrypt=Mandatory');
      expect(result).not.toContain('User ID');
      expect(result).not.toContain('Password');
    });

    it('builds a SQL login string', () => {
      const result = buildConnectionString({ ...baseOptions, authMode: 'sql', userId: 'sa', password: 'secret' });

      expect(result).toBe('Data Source=localhost;User ID=sa;Password=secret;Encrypt=Mandatory');
      expect(result).not.toContain('Integrated Security');
    });

    it('builds an Entra ID service principal string with client id and secret', () => {
      const result = buildConnectionString({
        ...baseOptions,
        authMode: 'entra',
        entraAuthMethod: 'Active Directory Service Principal',
        userId: 'client-id',
        password: 'client-secret',
      });

      expect(result).toContain('Authentication=Active Directory Service Principal');
      expect(result).toContain('User ID=client-id');
      expect(result).toContain('Password=client-secret');
    });

    it('builds a managed identity string without credentials', () => {
      const result = buildConnectionString({
        ...baseOptions,
        authMode: 'entra',
        entraAuthMethod: 'Active Directory Managed Identity',
      });

      expect(result).toContain('Authentication=Active Directory Managed Identity');
      expect(result).not.toContain('User ID');
      expect(result).not.toContain('Password');
    });

    it('never emits a password for methods that do not accept one', () => {
      const result = buildConnectionString({
        ...baseOptions,
        authMode: 'entra',
        entraAuthMethod: 'Active Directory Interactive',
        password: 'stale-password',
      });

      expect(result).not.toContain('Password');
    });

    it('emits non-default advanced options only', () => {
      const result = buildConnectionString({
        ...baseOptions,
        applicationName: 'MyApp',
        applicationIntent: 'ReadOnly',
        multiSubnetFailover: true,
        connectTimeout: 30,
        pooling: false,
        multipleActiveResultSets: true,
        packetSize: 4096,
        connectRetryCount: 3,
        connectRetryInterval: 5,
      });

      expect(result).toContain('Application Name=MyApp');
      expect(result).toContain('Application Intent=ReadOnly');
      expect(result).toContain('Multi Subnet Failover=True');
      expect(result).toContain('Connect Timeout=30');
      expect(result).toContain('Pooling=False');
      expect(result).toContain('Multiple Active Result Sets=True');
      expect(result).toContain('Packet Size=4096');
      expect(result).toContain('Connect Retry Count=3');
      expect(result).toContain('Connect Retry Interval=5');
      expect(buildConnectionString(baseOptions)).not.toContain('Pooling');
    });

    it('ignores trust server certificate when encryption is strict', () => {
      const result = buildConnectionString({ ...baseOptions, encrypt: 'Strict', trustServerCertificate: true });

      expect(result).toContain('Encrypt=Strict');
      expect(result).not.toContain('Trust Server Certificate');
    });
  });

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

    it('round-trips a value with semicolons, quotes and braces', () => {
      const connectionString = buildConnectionString({
        ...baseOptions,
        authMode: 'sql',
        userId: 'sa',
        password: 'p;a\'s"s}s',
      });
      const parsed = parseConnectionString(connectionString);

      expect(parsed.entries.find(({ key }) => key === 'Password')?.value).toBe('p;a\'s"s}s');
    });

    it('preserves leading and trailing spaces in passwords', () => {
      const connectionString = buildConnectionString({ ...baseOptions, authMode: 'sql', userId: 'sa', password: ' secret ' });
      const parsed = parseConnectionString(connectionString);

      expect(connectionString).toContain('Password=\' secret \'');
      expect(parsed.entries.find(({ key }) => key === 'Password')?.value).toBe(' secret ');
    });
  });
});
