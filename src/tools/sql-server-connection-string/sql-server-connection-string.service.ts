export type SqlAuthMode = 'windows' | 'sql' | 'entra';

export type EntraAuthMethod =
  | 'Active Directory Default'
  | 'Active Directory Managed Identity'
  | 'Active Directory Interactive'
  | 'Active Directory Service Principal'
  | 'Active Directory Integrated'
  | 'Active Directory Workload Identity'
  | 'Active Directory Device Code Flow';

export type EncryptOption = 'Optional' | 'Mandatory' | 'Strict';

export interface SqlConnectionOptions {
  dataSource: string
  initialCatalog: string
  authMode: SqlAuthMode
  entraAuthMethod: EntraAuthMethod
  userId: string
  password: string
  encrypt: EncryptOption
  trustServerCertificate: boolean
  hostNameInCertificate: string
  applicationName: string
  applicationIntent: 'ReadWrite' | 'ReadOnly'
  multiSubnetFailover: boolean
  connectTimeout: number
  commandTimeout: number
  pooling: boolean
  minPoolSize: number
  maxPoolSize: number
  multipleActiveResultSets: boolean
  packetSize: number
  connectRetryCount: number
  connectRetryInterval: number
}

export interface ConnectionStringEntry {
  key: string
  value: string
  originalKey: string
}

export interface ConnectionStringWarning {
  type: 'warning' | 'error' | 'info'
  message: string
}

export interface ParsedConnectionString {
  entries: ConnectionStringEntry[]
  authMode?: SqlAuthMode
  authenticationMethod?: string
  warnings: ConnectionStringWarning[]
}

const keywordAliases: Record<string, string> = {
  'data source': 'Data Source',
  'server': 'Data Source',
  'address': 'Data Source',
  'addr': 'Data Source',
  'network address': 'Data Source',
  'initial catalog': 'Initial Catalog',
  'database': 'Initial Catalog',
  'attachdbfilename': 'AttachDbFilename',
  'extended properties': 'AttachDbFilename',
  'initial file name': 'AttachDbFilename',
  'user instance': 'User Instance',
  'failover partner': 'Failover Partner',
  'current language': 'Current Language',
  'language': 'Current Language',
  'application name': 'Application Name',
  'app': 'Application Name',
  'workstation id': 'Workstation ID',
  'wsid': 'Workstation ID',
  'application intent': 'Application Intent',
  'applicationintent': 'Application Intent',
  'authentication': 'Authentication',
  'integrated security': 'Integrated Security',
  'trusted_connection': 'Integrated Security',
  'user id': 'User ID',
  'uid': 'User ID',
  'user': 'User ID',
  'password': 'Password',
  'pwd': 'Password',
  'persist security info': 'Persist Security Info',
  'server spn': 'Server SPN',
  'failover partner spn': 'Failover Partner SPN',
  'encrypt': 'Encrypt',
  'trust server certificate': 'Trust Server Certificate',
  'trustservercertificate': 'Trust Server Certificate',
  'host name in certificate': 'Host Name In Certificate',
  'hostnameincertificate': 'Host Name In Certificate',
  'server certificate': 'Server Certificate',
  'column encryption setting': 'Column Encryption Setting',
  'columnencryption': 'Column Encryption Setting',
  'attestation protocol': 'Attestation Protocol',
  'enclave attestation url': 'Enclave Attestation Url',
  'multi subnet failover': 'Multi Subnet Failover',
  'multisubnetfailover': 'Multi Subnet Failover',
  'ip address preference': 'IP Address Preference',
  'ipaddresspreference': 'IP Address Preference',
  'packet size': 'Packet Size',
  'packetsize': 'Packet Size',
  'connect timeout': 'Connect Timeout',
  'connection timeout': 'Connect Timeout',
  'connecttimeout': 'Connect Timeout',
  'timeout': 'Connect Timeout',
  'command timeout': 'Command Timeout',
  'connect retry count': 'Connect Retry Count',
  'connectretrycount': 'Connect Retry Count',
  'connect retry interval': 'Connect Retry Interval',
  'connectretryinterval': 'Connect Retry Interval',
  'pooling': 'Pooling',
  'min pool size': 'Min Pool Size',
  'max pool size': 'Max Pool Size',
  'connection idle timeout': 'Connection Idle Timeout',
  'load balance timeout': 'Load Balance Timeout',
  'connection lifetime': 'Load Balance Timeout',
  'pool blocking period': 'Pool Blocking Period',
  'poolblockingperiod': 'Pool Blocking Period',
  'enlist': 'Enlist',
  'transaction binding': 'Transaction Binding',
  'multiple active result sets': 'Multiple Active Result Sets',
  'multipleactiveresultsets': 'Multiple Active Result Sets',
  'type system version': 'Type System Version',
  'replication': 'Replication',
  'network library': 'Network Library',
  'net': 'Network Library',
  'network': 'Network Library',
  'connection reset': 'Connection Reset',
  'transparent network ip resolution': 'Transparent Network IP Resolution',
};

const knownKeywords = new Set(Object.values(keywordAliases));

function splitIntoSegments(input: string): string[] {
  const segments: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBraces = false;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inSingleQuote) {
      current += char;
      if (char === '\'') {
        inSingleQuote = false;
      }
      continue;
    }

    if (inDoubleQuote) {
      current += char;
      if (char === '"') {
        inDoubleQuote = false;
      }
      continue;
    }

    if (inBraces) {
      if (char === '}') {
        if (input[i + 1] === '}') {
          current += '}}';
          i++;
        }
        else {
          inBraces = false;
          current += char;
        }
      }
      else {
        current += char;
      }
      continue;
    }

    if (char === '\'') {
      inSingleQuote = true;
      current += char;
      continue;
    }

    if (char === '"') {
      inDoubleQuote = true;
      current += char;
      continue;
    }

    if (char === '{' && /=\s*$/.test(current)) {
      inBraces = true;
      current += char;
      continue;
    }

    if (char === ';') {
      segments.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  segments.push(current);
  return segments;
}

function unquoteValue(value: string): string {
  if (value.length >= 2 && value.startsWith('\'') && value.endsWith('\'')) {
    return value.slice(1, -1);
  }

  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1);
  }

  if (value.length >= 2 && value.startsWith('{') && value.endsWith('}')) {
    return value.slice(1, -1).replace(/}}/g, '}');
  }

  return value;
}

export function quoteValue(value: string): string {
  const needsQuoting = /[;"'{}]/.test(value) || /^\s|\s$/.test(value);

  if (!needsQuoting) {
    return value;
  }

  if (!value.includes('\'')) {
    return `'${value}'`;
  }

  if (!value.includes('"')) {
    return `"${value}"`;
  }

  return `{${value.replace(/}/g, '}}')}}`;
}

export function buildConnectionString(options: SqlConnectionOptions): string {
  const pairs: { key: string; value: string }[] = [];

  const add = (key: string, value: string | number | undefined) => {
    if (value === undefined) {
      return;
    }

    const stringValue = String(value);
    if (stringValue === '') {
      return;
    }

    pairs.push({ key, value: stringValue });
  };

  add('Data Source', options.dataSource.trim());
  add('Initial Catalog', options.initialCatalog.trim());

  if (options.authMode === 'windows') {
    add('Integrated Security', 'True');
  }
  else if (options.authMode === 'sql') {
    add('User ID', options.userId.trim());
    add('Password', options.password);
  }
  else {
    add('Authentication', options.entraAuthMethod);

    if (options.entraAuthMethod === 'Active Directory Service Principal') {
      add('User ID', options.userId.trim());
      add('Password', options.password);
    }
    else if (options.entraAuthMethod === 'Active Directory Managed Identity') {
      add('User ID', options.userId.trim());
    }
  }

  add('Encrypt', options.encrypt);

  if (options.encrypt !== 'Strict' && options.trustServerCertificate) {
    add('Trust Server Certificate', 'True');
  }

  if (!options.trustServerCertificate) {
    add('Host Name In Certificate', options.hostNameInCertificate.trim());
  }

  add('Application Name', options.applicationName.trim());

  if (options.applicationIntent !== 'ReadWrite') {
    add('Application Intent', options.applicationIntent);
  }

  if (options.multiSubnetFailover) {
    add('Multi Subnet Failover', 'True');
  }

  if (options.connectTimeout !== 15) {
    add('Connect Timeout', options.connectTimeout);
  }

  if (options.commandTimeout !== 30) {
    add('Command Timeout', options.commandTimeout);
  }

  if (!options.pooling) {
    add('Pooling', 'False');
  }
  else {
    if (options.minPoolSize !== 0) {
      add('Min Pool Size', options.minPoolSize);
    }

    if (options.maxPoolSize !== 100) {
      add('Max Pool Size', options.maxPoolSize);
    }
  }

  if (options.multipleActiveResultSets) {
    add('Multiple Active Result Sets', 'True');
  }

  if (options.packetSize !== 8000) {
    add('Packet Size', options.packetSize);
  }

  if (options.connectRetryCount !== 1) {
    add('Connect Retry Count', options.connectRetryCount);
  }

  if (options.connectRetryInterval !== 10) {
    add('Connect Retry Interval', options.connectRetryInterval);
  }

  return pairs.map(({ key, value }) => `${key}=${quoteValue(value)}`).join(';');
}

export function validateConnectionOptions(options: SqlConnectionOptions): ConnectionStringWarning[] {
  const warnings: ConnectionStringWarning[] = [];

  if (options.pooling && options.minPoolSize > options.maxPoolSize) {
    warnings.push({ type: 'error', message: 'Min Pool Size cannot be greater than Max Pool Size.' });
  }

  if (options.packetSize < 512 || options.packetSize > 32768) {
    warnings.push({ type: 'error', message: 'Packet Size must be between 512 and 32768.' });
  }

  if (options.encrypt === 'Strict' && options.trustServerCertificate) {
    warnings.push({ type: 'warning', message: 'Trust Server Certificate is ignored when Encrypt=Strict.' });
  }

  if (options.trustServerCertificate && options.encrypt !== 'Strict') {
    warnings.push({ type: 'warning', message: 'Trusting the server certificate disables certificate validation. Use it for development only.' });
  }

  if (
    options.authMode === 'entra'
    && options.entraAuthMethod === 'Active Directory Service Principal'
    && (!options.userId.trim() || !options.password)
  ) {
    warnings.push({ type: 'warning', message: 'Service Principal authentication requires a client ID and a client secret.' });
  }

  return warnings;
}

export function parseConnectionString(input: string): ParsedConnectionString {
  const rawEntries: { key: string; value: string }[] = [];

  for (const segment of splitIntoSegments(input)) {
    const trimmed = segment.trim();
    if (!trimmed) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (key) {
      rawEntries.push({ key, value: unquoteValue(value) });
    }
  }

  const byCanonicalKey = new Map<string, ConnectionStringEntry>();

  for (const { key, value } of rawEntries) {
    const canonicalKey = keywordAliases[key.toLowerCase()] ?? key;

    // Last occurrence wins, like the SqlClient parser.
    byCanonicalKey.delete(canonicalKey);
    byCanonicalKey.set(canonicalKey, { key: canonicalKey, value, originalKey: key });
  }

  const entries = [...byCanonicalKey.values()];
  const getValue = (key: string) => entries.find(entry => entry.key === key)?.value;

  const authentication = getValue('Authentication');
  const integratedSecurity = getValue('Integrated Security');
  const isIntegratedSecurityEnabled = integratedSecurity !== undefined
    && ['true', 'yes', 'sspi'].includes(integratedSecurity.toLowerCase());
  const userId = getValue('User ID');
  const password = getValue('Password');
  const encrypt = getValue('Encrypt')?.toLowerCase();
  const trustServerCertificate = getValue('Trust Server Certificate')?.toLowerCase() === 'true';
  const minPoolSize = Number(getValue('Min Pool Size'));
  const maxPoolSize = Number(getValue('Max Pool Size'));
  const packetSize = Number(getValue('Packet Size'));

  const warnings: ConnectionStringWarning[] = [];

  if (authentication && isIntegratedSecurityEnabled) {
    warnings.push({ type: 'error', message: 'Authentication cannot be combined with Integrated Security=true: SqlConnection throws an ArgumentException.' });
  }
  else if (isIntegratedSecurityEnabled && (userId || password)) {
    warnings.push({ type: 'warning', message: 'User ID and Password are ignored when Integrated Security is enabled.' });
  }

  const passwordForbiddenMethods = [
    'active directory integrated',
    'active directory interactive',
    'active directory managed identity',
    'active directory msi',
    'active directory default',
    'active directory workload identity',
  ];

  if (authentication && password && passwordForbiddenMethods.includes(authentication.toLowerCase())) {
    warnings.push({ type: 'error', message: `Password is not allowed with Authentication=${authentication}.` });
  }

  if (authentication?.toLowerCase() === 'active directory device code flow' && (userId || password)) {
    warnings.push({ type: 'error', message: 'User ID and Password are not allowed with Active Directory Device Code Flow.' });
  }

  if (encrypt === 'strict' && trustServerCertificate) {
    warnings.push({ type: 'warning', message: 'Trust Server Certificate is ignored when Encrypt=Strict.' });
  }

  if (
    getValue('Min Pool Size') !== undefined
    && getValue('Max Pool Size') !== undefined
    && minPoolSize > maxPoolSize
  ) {
    warnings.push({ type: 'error', message: 'Min Pool Size cannot be greater than Max Pool Size.' });
  }

  if (getValue('Packet Size') !== undefined && (packetSize < 512 || packetSize > 32768)) {
    warnings.push({ type: 'error', message: 'Packet Size must be between 512 and 32768.' });
  }

  for (const entry of entries) {
    if (!knownKeywords.has(entry.key)) {
      warnings.push({ type: 'warning', message: `Unknown keyword "${entry.originalKey}": SqlClient would reject it.` });
    }
  }

  let authMode: SqlAuthMode | undefined;

  if (authentication?.toLowerCase() === 'sql password') {
    authMode = 'sql';
  }
  else if (authentication) {
    authMode = 'entra';
  }
  else if (isIntegratedSecurityEnabled) {
    authMode = 'windows';
  }
  else if (userId || password) {
    authMode = 'sql';
  }

  return {
    entries,
    authMode,
    authenticationMethod: authentication,
    warnings,
  };
}
