export type ConstraintKind = 'PRIMARY KEY' | 'UNIQUE' | 'CHECK' | 'FOREIGN KEY';

export interface ColumnSchema {
  name: string
  type: string
  isNullable: boolean
  identity?: string
  defaultExpression?: string
  defaultConstraintName?: string
  collation?: string
  computedExpression?: string
  isPersisted?: boolean
  isSparse?: boolean
}

export interface ConstraintSchema {
  name: string
  key: string
  kind: ConstraintKind
  definition: string
}

export interface IndexSchema {
  name: string
  key: string
  definition: string
}

export interface TableSchema {
  name: string
  normalizedName: string
  columns: ColumnSchema[]
  constraints: ConstraintSchema[]
  indexes: IndexSchema[]
}

export interface ParsedSchema {
  tables: TableSchema[]
  warnings: string[]
}

export type ColumnProperty = 'type' | 'nullability' | 'identity' | 'default' | 'defaultConstraint' | 'collation' | 'computed' | 'persisted' | 'sparse';

export interface PropertyChange {
  property: ColumnProperty
  valueA: string
  valueB: string
}

export interface ColumnComparison {
  name: string
  changes: PropertyChange[]
}

export interface ObjectDiff<T> {
  key: string
  name: string
  a?: T
  b?: T
  changed: boolean
}

export interface TableComparison {
  name: string
  columnsOnlyInA: ColumnSchema[]
  columnsOnlyInB: ColumnSchema[]
  changedColumns: ColumnComparison[]
  constraints: ObjectDiff<ConstraintSchema>[]
  indexes: ObjectDiff<IndexSchema>[]
  differenceCount: number
}

export interface SchemaComparison {
  tablesOnlyInA: TableSchema[]
  tablesOnlyInB: TableSchema[]
  tables: TableComparison[]
  tableCount: number
  differenceCount: number
}

interface Identifier {
  display: string
  normalized: string
  end: number
}

/* -------------------------------------------------------------------------- */
/* Low level SQL scanning helpers                                             */
/* -------------------------------------------------------------------------- */

function skipString(input: string, start: number): number {
  let i = start + 1;

  while (i < input.length) {
    if (input[i] === '\'') {
      if (input[i + 1] === '\'') {
        i += 2;
        continue;
      }

      return i + 1;
    }

    i++;
  }

  return i;
}

function skipBracket(input: string, start: number): number {
  let i = start + 1;

  while (i < input.length) {
    if (input[i] === ']') {
      if (input[i + 1] === ']') {
        i += 2;
        continue;
      }

      return i + 1;
    }

    i++;
  }

  return i;
}

function skipDoubleQuoted(input: string, start: number): number {
  let i = start + 1;

  while (i < input.length) {
    if (input[i] === '"') {
      if (input[i + 1] === '"') {
        i += 2;
        continue;
      }

      return i + 1;
    }

    i++;
  }

  return i;
}

export function stripSqlComments(input: string): string {
  let output = '';
  let i = 0;

  while (i < input.length) {
    const char = input[i];

    if (char === '\'') {
      const end = skipString(input, i);
      output += input.slice(i, end);
      i = end;
      continue;
    }

    if (char === '[') {
      const end = skipBracket(input, i);
      output += input.slice(i, end);
      i = end;
      continue;
    }

    if (char === '"') {
      const end = skipDoubleQuoted(input, i);
      output += input.slice(i, end);
      i = end;
      continue;
    }

    if (char === '-' && input[i + 1] === '-') {
      while (i < input.length && input[i] !== '\n') {
        i++;
      }
      output += '\n';
      continue;
    }

    if (char === '/' && input[i + 1] === '*') {
      i += 2;
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
        i++;
      }
      i += 2;
      output += ' ';
      continue;
    }

    output += char;
    i++;
  }

  return output;
}

/** Replaces string literals and quoted identifiers with spaces, keeping indexes intact. */
function maskLiterals(input: string): string {
  let output = '';
  let i = 0;

  while (i < input.length) {
    const char = input[i];

    if (char === '\'') {
      const end = skipString(input, i);
      output += ' '.repeat(end - i);
      i = end;
      continue;
    }

    if (char === '[') {
      const end = skipBracket(input, i);
      output += ' '.repeat(end - i);
      i = end;
      continue;
    }

    if (char === '"') {
      const end = skipDoubleQuoted(input, i);
      output += ' '.repeat(end - i);
      i = end;
      continue;
    }

    output += char;
    i++;
  }

  return output;
}

function parseIdentifierPart(input: string, start: number): { value: string; end: number } | undefined {
  let i = start;

  while (i < input.length && /\s/.test(input[i])) {
    i++;
  }

  if (i >= input.length) {
    return undefined;
  }

  const char = input[i];

  if (char === '[') {
    const end = skipBracket(input, i);
    return { value: input.slice(i + 1, end - 1).replace(/]]/g, ']'), end };
  }

  if (char === '"') {
    const end = skipDoubleQuoted(input, i);
    return { value: input.slice(i + 1, end - 1).replace(/""/g, '"'), end };
  }

  const match = /^[A-Za-z_#@$][\w#@$]*/.exec(input.slice(i));

  if (!match) {
    return undefined;
  }

  return { value: match[0], end: i + match[0].length };
}

function parseQualifiedIdentifier(input: string, start: number): Identifier | undefined {
  const parts: string[] = [];
  let i = start;

  for (;;) {
    const part = parseIdentifierPart(input, i);

    if (!part) {
      return parts.length > 0 ? { display: parts.join('.'), normalized: parts.join('.').toLowerCase(), end: i } : undefined;
    }

    parts.push(part.value);
    i = part.end;

    let j = i;
    while (j < input.length && /\s/.test(input[j])) {
      j++;
    }

    if (input[j] !== '.') {
      break;
    }

    i = j + 1;
  }

  const display = parts.join('.');

  return { display, normalized: display.toLowerCase(), end: i };
}

function extractParentheses(input: string, start: number): { content: string; raw: string; end: number } | undefined {
  let i = start;

  while (i < input.length && /\s/.test(input[i])) {
    i++;
  }

  if (input[i] !== '(') {
    return undefined;
  }

  const openIndex = i;
  let depth = 0;

  while (i < input.length) {
    const char = input[i];

    if (char === '\'') {
      i = skipString(input, i);
      continue;
    }

    if (char === '[') {
      i = skipBracket(input, i);
      continue;
    }

    if (char === '"') {
      i = skipDoubleQuoted(input, i);
      continue;
    }

    if (char === '(') {
      depth++;
    }
    else if (char === ')') {
      depth--;

      if (depth === 0) {
        return {
          content: input.slice(openIndex + 1, i),
          raw: input.slice(openIndex, i + 1),
          end: i + 1,
        };
      }
    }

    i++;
  }

  return undefined;
}

function splitTopLevel(input: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (char === '\'') {
      const end = skipString(input, i);
      current += input.slice(i, end);
      i = end - 1;
      continue;
    }

    if (char === '[') {
      const end = skipBracket(input, i);
      current += input.slice(i, end);
      i = end - 1;
      continue;
    }

    if (char === '"') {
      const end = skipDoubleQuoted(input, i);
      current += input.slice(i, end);
      i = end - 1;
      continue;
    }

    if (char === '(') {
      depth++;
    }
    else if (char === ')') {
      depth--;
    }

    if (char === separator && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }

    current += char;
  }

  parts.push(current);

  return parts;
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function lowerOutsideStrings(value: string): string {
  let output = '';
  let i = 0;

  while (i < value.length) {
    if (value[i] === '\'') {
      const end = skipString(value, i);
      output += value.slice(i, end);
      i = end;
      continue;
    }

    output += value[i].toLowerCase();
    i++;
  }

  return output;
}

function stripBrackets(value: string): string {
  return value.replace(/\[([^\]]*)\]/g, '$1');
}

function stripOuterParentheses(value: string): string {
  let result = value.trim();

  for (;;) {
    if (!result.startsWith('(') || !result.endsWith(')')) {
      return result;
    }

    const parentheses = extractParentheses(result, 0);

    if (!parentheses || parentheses.end !== result.length) {
      return result;
    }

    result = parentheses.content.trim();
  }
}

function stripIndexOptions(definition: string): string {
  let result = definition;
  const masked = maskLiterals(result);
  const withMatch = /\bWITH\s*\(/i.exec(masked);

  if (withMatch) {
    const parentheses = extractParentheses(result, withMatch.index + withMatch[0].length - 1);

    if (parentheses) {
      result = result.slice(0, withMatch.index) + result.slice(parentheses.end);
    }
  }

  return result.replace(/\s+ON\s+(\[[^\]]+\]|"[^"]+"|[A-Za-z0-9_]+)\s*$/i, '');
}

function normalizeDefinition(value: string): string {
  return lowerOutsideStrings(normalizeWhitespace(stripBrackets(stripIndexOptions(value))));
}

function normalizeDefault(expression: string | undefined): string {
  if (!expression) {
    return '';
  }

  const result = lowerOutsideStrings(normalizeWhitespace(stripBrackets(stripOuterParentheses(expression))));

  return result === 'null' ? '' : result;
}

function normalizeColumnList(content: string): string {
  return splitTopLevel(content, ',')
    .map(item => normalizeWhitespace(stripBrackets(item)))
    .filter(Boolean)
    .join(', ');
}

function readExpression(input: string, start: number): { display: string; end: number } | undefined {
  let i = start;

  while (i < input.length && /\s/.test(input[i])) {
    i++;
  }

  if (i >= input.length) {
    return undefined;
  }

  if (input[i] === '(') {
    const parentheses = extractParentheses(input, i);

    return parentheses ? { display: parentheses.raw, end: parentheses.end } : undefined;
  }

  if (input[i] === '\'') {
    const end = skipString(input, i);
    return { display: input.slice(i, end), end };
  }

  if ((input[i] === 'N' || input[i] === 'n') && input[i + 1] === '\'') {
    const end = skipString(input, i + 1);
    return { display: input.slice(i, end), end };
  }

  let j = i;
  while (j < input.length && !/[\s,]/.test(input[j])) {
    j++;
  }

  return { display: input.slice(i, j), end: j };
}

/* -------------------------------------------------------------------------- */
/* Schema model helpers                                                       */
/* -------------------------------------------------------------------------- */

function getOrCreateTable(tables: Map<string, TableSchema>, identifier: Identifier): TableSchema {
  const existing = tables.get(identifier.normalized);

  if (existing) {
    return existing;
  }

  const table: TableSchema = {
    name: identifier.display,
    normalizedName: identifier.normalized,
    columns: [],
    constraints: [],
    indexes: [],
  };

  tables.set(identifier.normalized, table);

  return table;
}

function upsertColumn(table: TableSchema, column: ColumnSchema) {
  const existing = table.columns.find(item => item.name.toLowerCase() === column.name.toLowerCase());

  if (existing) {
    Object.assign(existing, column);
  }
  else {
    table.columns.push(column);
  }
}

function addConstraint(table: TableSchema, constraint: Omit<ConstraintSchema, 'key'>) {
  const definition = normalizeWhitespace(stripIndexOptions(constraint.definition));
  const key = constraint.name.toLowerCase();

  const existing = table.constraints.find(item => item.key === key);

  if (existing) {
    existing.definition = definition;
    existing.kind = constraint.kind;
  }
  else {
    table.constraints.push({ ...constraint, key, definition });
  }
}

function addIndex(table: TableSchema, index: Omit<IndexSchema, 'key'>) {
  const key = index.name.toLowerCase();
  const existing = table.indexes.find(item => item.key === key);

  if (existing) {
    existing.definition = index.definition;
  }
  else {
    table.indexes.push({ ...index, key });
  }
}

function getConstraintKind(definition: string): ConstraintKind | undefined {
  if (/^PRIMARY\s+KEY\b/i.test(definition)) {
    return 'PRIMARY KEY';
  }

  if (/^UNIQUE\b/i.test(definition)) {
    return 'UNIQUE';
  }

  if (/^CHECK\b/i.test(definition)) {
    return 'CHECK';
  }

  if (/^FOREIGN\s+KEY\b/i.test(definition)) {
    return 'FOREIGN KEY';
  }

  return undefined;
}

function findColumn(table: TableSchema, name: string): ColumnSchema | undefined {
  return table.columns.find(column => column.name.toLowerCase() === name.toLowerCase());
}

/* -------------------------------------------------------------------------- */
/* Column and constraint parsing                                              */
/* -------------------------------------------------------------------------- */

function parseColumnDefinition(definition: string, table: TableSchema): ColumnSchema | undefined {
  const nameIdentifier = parseIdentifierPart(definition, 0);

  if (!nameIdentifier) {
    return undefined;
  }

  const name = nameIdentifier.value;
  const rest = definition.slice(nameIdentifier.end).trim();
  const maskedRest = maskLiterals(rest);

  if (/^AS\b/i.test(rest)) {
    const asMatch = /^AS\s+/i.exec(rest);
    const expression = asMatch ? readExpression(rest, asMatch[0].length) : undefined;

    return {
      name,
      type: '',
      isNullable: !/\bNOT\s+NULL\b/i.test(maskedRest),
      computedExpression: expression?.display,
      isPersisted: /\bPERSISTED\b/i.test(maskedRest) || undefined,
    };
  }

  const typeIdentifier = parseIdentifierPart(rest, 0);

  if (!typeIdentifier) {
    return undefined;
  }

  let type = typeIdentifier.value.toLowerCase();
  let typeEnd = typeIdentifier.end;
  const typeArguments = extractParentheses(rest, typeEnd);

  if (typeArguments) {
    type += `(${splitTopLevel(typeArguments.content, ',').map(argument => argument.trim()).join(',')})`;
    typeEnd = typeArguments.end;
  }

  const remainder = rest.slice(typeEnd);
  const maskedRemainder = maskLiterals(remainder);

  const identityIndex = maskedRemainder.search(/\bIDENTITY\s*\(/i);
  const identityParentheses = identityIndex >= 0 ? extractParentheses(remainder, maskedRemainder.indexOf('(', identityIndex)) : undefined;

  const defaultIndex = maskedRemainder.search(/\bDEFAULT\b/i);
  let defaultExpression: string | undefined;
  let defaultConstraintName: string | undefined;

  if (defaultIndex >= 0) {
    const expression = readExpression(remainder, defaultIndex + 'DEFAULT'.length);
    defaultExpression = expression?.display;

    const beforeDefault = remainder.slice(0, defaultIndex);
    const constraintMatch = /CONSTRAINT\s+(\[[^\]]+\]|"(?:[^"]|"")*"|[^\s]+)\s*$/i.exec(beforeDefault);

    if (constraintMatch) {
      defaultConstraintName = constraintMatch[1].replace(/^\[|\]$/g, '').replace(/^"|"$/g, '');
    }
  }

  const collateIndex = maskedRemainder.search(/\bCOLLATE\b/i);
  const collation = collateIndex >= 0
    ? parseIdentifierPart(remainder, collateIndex + 'COLLATE'.length)?.value
    : undefined;

  const column: ColumnSchema = {
    name,
    type,
    isNullable: !/\bNOT\s+NULL\b/i.test(maskedRemainder),
    identity: identityParentheses ? identityParentheses.content.split(',').map(part => part.trim()).join(',') : undefined,
    defaultExpression,
    defaultConstraintName,
    collation,
    isSparse: /\bSPARSE\b/i.test(maskedRemainder) || undefined,
  };

  const primaryKeyIndex = maskedRemainder.search(/\bPRIMARY\s+KEY\b/i);

  if (primaryKeyIndex >= 0) {
    addConstraint(table, {
      name: `PK_inline_${name}`,
      kind: 'PRIMARY KEY',
      definition: remainder.slice(primaryKeyIndex).trim(),
    });
  }

  return column;
}

function parseDefaultClause(definition: string): { expression: string; columnName?: string } | undefined {
  const match = /^DEFAULT\s+/i.exec(definition);

  if (!match) {
    return undefined;
  }

  const expression = readExpression(definition, match[0].length);

  if (!expression) {
    return undefined;
  }

  const afterExpression = definition.slice(expression.end);
  const forMatch = /^\s*FOR\s+/i.exec(afterExpression);
  const columnIdentifier = forMatch ? parseIdentifierPart(afterExpression, forMatch[0].length) : undefined;

  return { expression: expression.display, columnName: columnIdentifier?.value };
}

function parseTableLevelItem(table: TableSchema, definition: string) {
  let rest = definition.trim();
  let name: string | undefined;

  const constraintMatch = /^CONSTRAINT\s+/i.exec(rest);

  if (constraintMatch) {
    const identifier = parseIdentifierPart(rest, constraintMatch[0].length);

    if (identifier) {
      name = identifier.value;
      rest = rest.slice(identifier.end).trim();
    }
  }

  if (/^DEFAULT\b/i.test(rest)) {
    const parsedDefault = parseDefaultClause(rest);

    if (parsedDefault?.columnName) {
      const column = findColumn(table, parsedDefault.columnName);

      if (column) {
        column.defaultExpression = parsedDefault.expression;
        column.defaultConstraintName = name;
      }
    }

    return;
  }

  const kind = getConstraintKind(rest);

  if (!kind) {
    return;
  }

  addConstraint(table, {
    name: name ?? kind,
    kind,
    definition: rest,
  });
}

/* -------------------------------------------------------------------------- */
/* Statement parsing                                                          */
/* -------------------------------------------------------------------------- */

type StatementKind = 'createTable' | 'alterTable' | 'createIndex';

function findStatementStarts(input: string): { index: number; kind: StatementKind }[] {
  const starts: { index: number; kind: StatementKind }[] = [];
  let i = 0;

  while (i < input.length) {
    const char = input[i];

    if (char === '\'') {
      i = skipString(input, i);
      continue;
    }

    if (char === '[') {
      i = skipBracket(input, i);
      continue;
    }

    if (char === '"') {
      i = skipDoubleQuoted(input, i);
      continue;
    }

    if (char === 'C' || char === 'c' || char === 'A' || char === 'a') {
      const chunk = input.slice(i, i + 80);

      if (/^CREATE\s+TABLE\b/i.test(chunk)) {
        starts.push({ index: i, kind: 'createTable' });
      }
      else if (/^ALTER\s+TABLE\b/i.test(chunk)) {
        starts.push({ index: i, kind: 'alterTable' });
      }
      else if (/^CREATE\s+(?:UNIQUE\s+)?(?:CLUSTERED\s+|NONCLUSTERED\s+)?INDEX\b/i.test(chunk)) {
        starts.push({ index: i, kind: 'createIndex' });
      }
    }

    i++;
  }

  return starts;
}

function parseCreateTable(chunk: string, tables: Map<string, TableSchema>, warnings: string[]) {
  const match = /^CREATE\s+TABLE\s+/i.exec(chunk);

  if (!match) {
    return;
  }

  const identifier = parseQualifiedIdentifier(chunk, match[0].length);

  if (!identifier) {
    warnings.push('Could not read the table name in a CREATE TABLE statement.');
    return;
  }

  const parentheses = extractParentheses(chunk, identifier.end);

  if (!parentheses) {
    warnings.push(`Could not read the body of table ${identifier.display}.`);
    return;
  }

  const table = getOrCreateTable(tables, identifier);

  for (const item of splitTopLevel(parentheses.content, ',')) {
    const definition = item.trim();

    if (!definition) {
      continue;
    }

    if (/^(CONSTRAINT|PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY|DEFAULT)\b/i.test(definition)) {
      parseTableLevelItem(table, definition);
    }
    else {
      const column = parseColumnDefinition(definition, table);

      if (column) {
        upsertColumn(table, column);
      }
    }
  }
}

function parseAlterTable(chunk: string, tables: Map<string, TableSchema>) {
  const match = /^ALTER\s+TABLE\s+/i.exec(chunk);

  if (!match) {
    return;
  }

  const identifier = parseQualifiedIdentifier(chunk, match[0].length);

  if (!identifier) {
    return;
  }

  let i = identifier.end;
  const afterName = chunk.slice(i);
  const withCheckMatch = /^\s*WITH\s+(?:NO)?CHECK\s+ADD\s+/i.exec(afterName);

  if (withCheckMatch) {
    i += withCheckMatch[0].length;
  }
  else {
    const addMatch = /^\s*ADD\s+/i.exec(afterName);

    if (!addMatch) {
      return;
    }

    i += addMatch[0].length;
  }

  const table = getOrCreateTable(tables, identifier);
  const remainder = chunk.slice(i);

  for (const item of splitTopLevel(remainder, ',')) {
    const definition = item.trim();

    if (!definition) {
      continue;
    }

    let rest = definition;
    let name: string | undefined;
    const constraintMatch = /^CONSTRAINT\s+/i.exec(rest);

    if (constraintMatch) {
      const nameIdentifier = parseIdentifierPart(rest, constraintMatch[0].length);

      if (nameIdentifier) {
        name = nameIdentifier.value;
        rest = rest.slice(nameIdentifier.end).trim();
      }
    }

    if (/^DEFAULT\b/i.test(rest)) {
      const parsedDefault = parseDefaultClause(rest);

      if (parsedDefault?.columnName) {
        const column = findColumn(table, parsedDefault.columnName);

        if (column) {
          column.defaultExpression = parsedDefault.expression;
          column.defaultConstraintName = name;
        }
      }

      continue;
    }

    const kind = getConstraintKind(rest);

    if (kind) {
      addConstraint(table, { name: name ?? kind, kind, definition: rest });
      continue;
    }

    const column = parseColumnDefinition(rest, table);

    if (column) {
      upsertColumn(table, column);
    }
  }
}

function parseCreateIndex(chunk: string, tables: Map<string, TableSchema>) {
  const match = /^CREATE\s+(UNIQUE\s+)?(CLUSTERED\s+|NONCLUSTERED\s+)?INDEX\s+/i.exec(chunk);

  if (!match) {
    return;
  }

  const nameIdentifier = parseIdentifierPart(chunk, match[0].length);

  if (!nameIdentifier) {
    return;
  }

  const onMatch = /^\s*ON\s+/i.exec(chunk.slice(nameIdentifier.end));

  if (!onMatch) {
    return;
  }

  const tableIdentifier = parseQualifiedIdentifier(chunk, nameIdentifier.end + onMatch[0].length);

  if (!tableIdentifier) {
    return;
  }

  const columns = extractParentheses(chunk, tableIdentifier.end);

  if (!columns) {
    return;
  }

  const rest = chunk.slice(columns.end);
  const maskedRest = maskLiterals(rest);

  const includeIndex = maskedRest.search(/\bINCLUDE\s*\(/i);
  let include = '';

  if (includeIndex >= 0) {
    const includeParentheses = extractParentheses(rest, maskedRest.indexOf('(', includeIndex));

    if (includeParentheses) {
      include = ` INCLUDE (${normalizeColumnList(includeParentheses.content)})`;
    }
  }

  const whereIndex = maskedRest.search(/\bWHERE\b/i);
  const where = whereIndex >= 0
    ? ` WHERE ${normalizeWhitespace(stripIndexOptions(rest.slice(whereIndex + 'WHERE'.length)))}`
    : '';

  const unique = match[1] ? 'UNIQUE ' : '';
  const indexType = match[2] ? `${match[2].trim().toUpperCase()} ` : '';
  const definition = `${unique}${indexType}(${normalizeColumnList(columns.content)})${include}${where}`;

  addIndex(getOrCreateTable(tables, tableIdentifier), { name: nameIdentifier.value, definition });
}

export function parseSqlServerSchema(script: string): ParsedSchema {
  const tables = new Map<string, TableSchema>();
  const warnings: string[] = [];
  const batches = stripSqlComments(script).split(/^\s*GO\s*$/im);

  for (const batch of batches) {
    const starts = findStatementStarts(batch);

    for (let index = 0; index < starts.length; index++) {
      const start = starts[index];
      const end = index + 1 < starts.length ? starts[index + 1].index : batch.length;
      const chunk = batch.slice(start.index, end);

      if (start.kind === 'createTable') {
        parseCreateTable(chunk, tables, warnings);
      }
      else if (start.kind === 'alterTable') {
        parseAlterTable(chunk, tables);
      }
      else {
        parseCreateIndex(chunk, tables);
      }
    }
  }

  // shortcut: full T-SQL grammar is not implemented; only the statements SSMS emits for tables are parsed.
  return { tables: [...tables.values()], warnings };
}

/* -------------------------------------------------------------------------- */
/* Comparison                                                                 */
/* -------------------------------------------------------------------------- */

function getShortName(normalizedName: string): string {
  const parts = normalizedName.split('.');
  return parts[parts.length - 1];
}

function compareColumns(a: ColumnSchema, b: ColumnSchema): PropertyChange[] {
  const changes: PropertyChange[] = [];

  const push = (
    property: ColumnProperty,
    valueA: string | undefined,
    valueB: string | undefined,
    normalize: (value: string) => string = (value: string) => normalizeWhitespace(value.toLowerCase()),
  ) => {
    const rawA = valueA ?? '';
    const rawB = valueB ?? '';

    if (normalize(rawA) !== normalize(rawB)) {
      changes.push({ property, valueA: rawA, valueB: rawB });
    }
  };

  push('type', a.type, b.type);
  push('nullability', a.isNullable ? 'NULL' : 'NOT NULL', b.isNullable ? 'NULL' : 'NOT NULL');
  push('identity', a.identity, b.identity);
  push('default', a.defaultExpression, b.defaultExpression, normalizeDefault);
  push('defaultConstraint', a.defaultConstraintName, b.defaultConstraintName);
  push('collation', a.collation, b.collation);
  push('computed', a.computedExpression, b.computedExpression, normalizeDefault);
  push('persisted', a.isPersisted ? 'true' : '', b.isPersisted ? 'true' : '');
  push('sparse', a.isSparse ? 'true' : '', b.isSparse ? 'true' : '');

  return changes;
}

function compareObjects<T extends { key: string; name: string }>(
  aItems: T[],
  bItems: T[],
  getDefinition: (item: T) => string,
): ObjectDiff<T>[] {
  const aMap = new Map(aItems.map(item => [item.key, item]));
  const bMap = new Map(bItems.map(item => [item.key, item]));
  const keys = new Set([...aMap.keys(), ...bMap.keys()]);
  const diffs: ObjectDiff<T>[] = [];

  for (const key of keys) {
    const a = aMap.get(key);
    const b = bMap.get(key);
    const changed = a !== undefined && b !== undefined && normalizeDefinition(getDefinition(a)) !== normalizeDefinition(getDefinition(b));

    if (!a || !b || changed) {
      diffs.push({ key, name: a?.name ?? b?.name ?? key, a, b, changed });
    }
  }

  return diffs.sort((left, right) => left.name.localeCompare(right.name));
}

function compareTable(a: TableSchema, b: TableSchema): TableComparison {
  const bColumns = new Map(b.columns.map(column => [column.name.toLowerCase(), column]));
  const aColumns = new Map(a.columns.map(column => [column.name.toLowerCase(), column]));

  const columnsOnlyInA = a.columns.filter(column => !bColumns.has(column.name.toLowerCase()));
  const columnsOnlyInB = b.columns.filter(column => !aColumns.has(column.name.toLowerCase()));
  const changedColumns: ColumnComparison[] = [];

  for (const [key, columnA] of aColumns) {
    const columnB = bColumns.get(key);

    if (!columnB) {
      continue;
    }

    const changes = compareColumns(columnA, columnB);

    if (changes.length > 0) {
      changedColumns.push({ name: columnA.name, changes });
    }
  }

  const constraints = compareObjects(a.constraints, b.constraints, constraint => `${constraint.kind} ${constraint.definition}`);
  const indexes = compareObjects(a.indexes, b.indexes, index => index.definition);

  const differenceCount
    = columnsOnlyInA.length
      + columnsOnlyInB.length
      + changedColumns.reduce((sum, column) => sum + column.changes.length, 0)
      + constraints.length
      + indexes.length;

  return {
    name: a.name === b.name ? a.name : `${a.name} ↔ ${b.name}`,
    columnsOnlyInA,
    columnsOnlyInB,
    changedColumns,
    constraints,
    indexes,
    differenceCount,
  };
}

export function compareSchemas(a: ParsedSchema, b: ParsedSchema): SchemaComparison {
  const bByFullName = new Map(b.tables.map(table => [table.normalizedName, table]));
  const bByShortName = new Map<string, TableSchema[]>();

  for (const table of b.tables) {
    const shortName = getShortName(table.normalizedName);
    const list = bByShortName.get(shortName) ?? [];
    list.push(table);
    bByShortName.set(shortName, list);
  }

  const matchedB = new Set<TableSchema>();
  const tables: TableComparison[] = [];
  const tablesOnlyInA: TableSchema[] = [];

  for (const tableA of a.tables) {
    let tableB = bByFullName.get(tableA.normalizedName);

    if (!tableB) {
      const candidates = bByShortName.get(getShortName(tableA.normalizedName)) ?? [];

      if (candidates.length === 1 && !matchedB.has(candidates[0])) {
        tableB = candidates[0];
      }
    }

    if (!tableB) {
      tablesOnlyInA.push(tableA);
      continue;
    }

    matchedB.add(tableB);
    tables.push(compareTable(tableA, tableB));
  }

  const tablesOnlyInB = b.tables.filter(table => !matchedB.has(table));
  const differenceCount
    = tablesOnlyInA.length
      + tablesOnlyInB.length
      + tables.reduce((sum, table) => sum + table.differenceCount, 0);

  return {
    tablesOnlyInA,
    tablesOnlyInB,
    tables,
    tableCount: tables.length,
    differenceCount,
  };
}
