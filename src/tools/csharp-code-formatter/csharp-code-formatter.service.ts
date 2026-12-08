export type CSharpAction = 'none' | 'minify' | 'beautify';

export interface CSharpProcessOptions {
  action: CSharpAction
  removeComments: boolean
  removeRegions: boolean
  indentSize: number
}

type SegmentType = 'code' | 'string' | 'char' | 'line-comment' | 'block-comment' | 'directive';

interface Segment {
  type: SegmentType
  text: string
}

interface Token {
  text: string
  kind: 'word' | 'literal' | 'punct'
}

/* -------------------------------------------------------------------------- */
/* C# lexical scanner                                                         */
/* -------------------------------------------------------------------------- */

function skipCharLiteral(input: string, start: number): number {
  let i = start + 1;

  while (i < input.length) {
    if (input[i] === '\\') {
      i += 2;
      continue;
    }

    if (input[i] === '\'' || input[i] === '\n') {
      return i + 1;
    }

    i++;
  }

  return i;
}

function getStringPrefix(input: string, start: number): { prefix: string; quoteIndex: number } | undefined {
  let i = start;
  let prefix = '';

  while (i < input.length && (input[i] === '$' || input[i] === '@')) {
    prefix += input[i];
    i++;
  }

  return input[i] === '"' ? { prefix, quoteIndex: i } : undefined;
}

function skipInterpolationHole(input: string, start: number): number {
  let depth = 1;
  let i = start;

  while (i < input.length && depth > 0) {
    const char = input[i];

    if (char === '"' || char === '@' || char === '$') {
      const info = getStringPrefix(input, i);

      if (info) {
        i = skipStringLike(input, i);
        continue;
      }
    }

    if (char === '\'') {
      i = skipCharLiteral(input, i);
      continue;
    }

    if (char === '/' && input[i + 1] === '/') {
      while (i < input.length && input[i] !== '\n') {
        i++;
      }
      continue;
    }

    if (char === '/' && input[i + 1] === '*') {
      const end = input.indexOf('*/', i + 2);
      i = end === -1 ? input.length : end + 2;
      continue;
    }

    if (char === '{') {
      depth++;
    }
    else if (char === '}') {
      depth--;
    }

    i++;
  }

  return i;
}

function skipRegularString(input: string, start: number, interpolated: boolean): number {
  let i = start;

  while (i < input.length) {
    const char = input[i];

    if (char === '\\') {
      i += 2;
      continue;
    }

    if (char === '"') {
      return i + 1;
    }

    if (interpolated && char === '{') {
      if (input[i + 1] === '{') {
        i += 2;
        continue;
      }

      i = skipInterpolationHole(input, i + 1);
      continue;
    }

    if (interpolated && char === '}' && input[i + 1] === '}') {
      i += 2;
      continue;
    }

    i++;
  }

  return i;
}

function skipVerbatimString(input: string, start: number, interpolated: boolean): number {
  let i = start;

  while (i < input.length) {
    const char = input[i];

    if (char === '"') {
      if (input[i + 1] === '"') {
        i += 2;
        continue;
      }

      return i + 1;
    }

    if (interpolated && char === '{') {
      if (input[i + 1] === '{') {
        i += 2;
        continue;
      }

      i = skipInterpolationHole(input, i + 1);
      continue;
    }

    if (interpolated && char === '}' && input[i + 1] === '}') {
      i += 2;
      continue;
    }

    i++;
  }

  return i;
}

function skipRawString(input: string, quoteIndex: number, quoteCount: number): number {
  const closingPattern = new RegExp(`"{${quoteCount},}`, 'g');
  closingPattern.lastIndex = quoteIndex + quoteCount;
  const match = closingPattern.exec(input);

  return match ? match.index + match[0].length : input.length;
}

function skipStringLike(input: string, start: number): number {
  const info = getStringPrefix(input, start);

  if (!info) {
    return start + 1;
  }

  const { prefix, quoteIndex } = info;
  let quoteCount = 0;

  while (input[quoteIndex + quoteCount] === '"') {
    quoteCount++;
  }

  if (quoteCount >= 3) {
    return skipRawString(input, quoteIndex, quoteCount);
  }

  if (prefix.includes('@')) {
    return skipVerbatimString(input, quoteIndex + 1, prefix.includes('$'));
  }

  return skipRegularString(input, quoteIndex + 1, prefix.includes('$'));
}

// shortcut: this is a pragmatic lexer, not the full C# spec. Raw interpolated strings are treated as opaque.
function scanCSharp(input: string): Segment[] {
  const segments: Segment[] = [];
  let i = 0;
  let codeStart = 0;

  const flushCode = (end: number) => {
    if (end > codeStart) {
      segments.push({ type: 'code', text: input.slice(codeStart, end) });
    }
  };

  while (i < input.length) {
    const char = input[i];
    const next = input[i + 1];

    if (char === '/' && next === '/') {
      flushCode(i);
      let end = input.indexOf('\n', i);
      if (end === -1) {
        end = input.length;
      }
      segments.push({ type: 'line-comment', text: input.slice(i, end) });
      i = end;
      codeStart = i;
      continue;
    }

    if (char === '/' && next === '*') {
      flushCode(i);
      const end = input.indexOf('*/', i + 2);
      const segmentEnd = end === -1 ? input.length : end + 2;
      segments.push({ type: 'block-comment', text: input.slice(i, segmentEnd) });
      i = segmentEnd;
      codeStart = i;
      continue;
    }

    if (char === '#') {
      let lineStart = i;
      while (lineStart > 0 && input[lineStart - 1] !== '\n') {
        lineStart--;
      }

      if (/^\s*$/.test(input.slice(lineStart, i))) {
        flushCode(i);
        let end = input.indexOf('\n', i);
        if (end === -1) {
          end = input.length;
        }
        segments.push({ type: 'directive', text: input.slice(i, end).trimEnd() });
        i = end;
        codeStart = i;
        continue;
      }
    }

    if (char === '\'') {
      flushCode(i);
      const end = skipCharLiteral(input, i);
      segments.push({ type: 'char', text: input.slice(i, end) });
      i = end;
      codeStart = i;
      continue;
    }

    if (char === '"' || char === '@' || char === '$') {
      const info = getStringPrefix(input, i);

      if (info) {
        flushCode(i);
        const end = skipStringLike(input, i);
        segments.push({ type: 'string', text: input.slice(i, end) });
        i = end;
        codeStart = i;
        continue;
      }
    }

    i++;
  }

  flushCode(input.length);

  return segments;
}

/* -------------------------------------------------------------------------- */
/* Cleaning                                                                   */
/* -------------------------------------------------------------------------- */

export function removeCSharpComments(code: string): string {
  return scanCSharp(code)
    .map((segment) => {
      if (segment.type === 'line-comment') {
        return '';
      }

      if (segment.type === 'block-comment') {
        const lineBreaks = (segment.text.match(/\n/g) ?? []).length;
        return lineBreaks > 0 ? '\n'.repeat(lineBreaks) : ' ';
      }

      return segment.text;
    })
    .join('');
}

export function removeCSharpRegions(code: string): string {
  return scanCSharp(code)
    .map(segment => (segment.type === 'directive' && /^#\s*(region|endregion)\b/i.test(segment.text) ? '' : segment.text))
    .join('');
}

/* -------------------------------------------------------------------------- */
/* Minify                                                                     */
/* -------------------------------------------------------------------------- */

const operators = [
  '>>>=',
  '<<=',
  '>>=',
  '??=',
  '=>',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  '??',
  '?.',
  '?[',
  '::',
  '->',
  '..',
];

const mergeablePairs = new Set([
  '++', '--', '==', '!=', '<=', '>=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '<<', '>>', '=>', '->', '??', '?.', '?[', '::', '..', '//', '/*',
]);

function isWordCharacter(char: string): boolean {
  return /[\p{L}\p{N}_@]/u.test(char);
}

function tokenizeCode(code: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < code.length) {
    const char = code[i];

    if (/\s/.test(char)) {
      i++;
      continue;
    }

    if (isWordCharacter(char)) {
      let j = i;
      while (j < code.length && isWordCharacter(code[j])) {
        j++;
      }
      tokens.push({ text: code.slice(i, j), kind: 'word' });
      i = j;
      continue;
    }

    const operator = operators.find(candidate => code.startsWith(candidate, i));

    if (operator) {
      tokens.push({ text: operator, kind: 'punct' });
      i += operator.length;
      continue;
    }

    tokens.push({ text: char, kind: 'punct' });
    i++;
  }

  return tokens;
}

function needsSpace(previous: Token | undefined, current: Token): boolean {
  if (!previous) {
    return false;
  }

  const previousLastChar = previous.text[previous.text.length - 1];
  const currentFirstChar = current.text[0];

  if (previous.kind === 'word' && (current.kind === 'word' || current.kind === 'literal')) {
    return true;
  }

  if (previous.kind === 'literal' && current.kind === 'word' && !/^u8$/i.test(current.text)) {
    return true;
  }

  return mergeablePairs.has(`${previousLastChar}${currentFirstChar}`);
}

export function minifyCSharp(code: string): string {
  const segments = scanCSharp(code);
  let output = '';
  let previous: Token | undefined;

  const append = (token: Token) => {
    if (needsSpace(previous, token)) {
      output += ' ';
    }

    output += token.text;
    previous = token;
  };

  for (const segment of segments) {
    if (segment.type === 'line-comment' || segment.type === 'block-comment') {
      continue;
    }

    if (segment.type === 'directive') {
      if (/^#\s*(region|endregion)\b/i.test(segment.text)) {
        continue;
      }

      output = output.trimEnd();
      output += `${output ? '\n' : ''}${segment.text.trim()}\n`;
      previous = undefined;
      continue;
    }

    if (segment.type === 'string' || segment.type === 'char') {
      append({ text: segment.text, kind: 'literal' });
      continue;
    }

    for (const token of tokenizeCode(segment.text)) {
      append(token);
    }
  }

  return output.trim();
}

/* -------------------------------------------------------------------------- */
/* Beautify                                                                   */
/* -------------------------------------------------------------------------- */

interface LineInfo {
  text: string
  startsInsideLiteral: boolean
  braceDelta: number
}

function countBraces(code: string): number {
  const opens = (code.match(/\{/g) ?? []).length;
  const closes = (code.match(/\}/g) ?? []).length;

  return opens - closes;
}

function buildLines(segments: Segment[]): LineInfo[] {
  const lines: LineInfo[] = [];
  let text = '';
  let startsInsideLiteral = false;
  let braceDelta = 0;
  let atLineStart = true;

  const pushLine = () => {
    lines.push({ text, startsInsideLiteral, braceDelta });
    text = '';
    startsInsideLiteral = false;
    braceDelta = 0;
    atLineStart = true;
  };

  for (const segment of segments) {
    const canReindent = segment.type === 'code' || segment.type === 'line-comment' || segment.type === 'directive';
    const parts = segment.text.split('\n');

    for (let index = 0; index < parts.length; index++) {
      if (index > 0) {
        pushLine();
      }

      const part = parts[index];

      if (part.length === 0) {
        continue;
      }

      if (atLineStart) {
        startsInsideLiteral = !canReindent;
        atLineStart = false;
      }

      text += part;

      if (segment.type === 'code') {
        braceDelta += countBraces(part);
      }
    }
  }

  pushLine();

  return lines;
}

export function beautifyCSharp(code: string, indentSize = 4): string {
  const normalized = code.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const lines = buildLines(scanCSharp(normalized));
  const output: string[] = [];
  let depth = 0;

  for (const line of lines) {
    if (line.startsInsideLiteral) {
      output.push(line.text);
      depth = Math.max(0, depth + line.braceDelta);
      continue;
    }

    const content = line.text.trim();

    if (!content) {
      if (output.length > 0 && output[output.length - 1] !== '') {
        output.push('');
      }
      continue;
    }

    if (content.startsWith('#')) {
      output.push(content);
      continue;
    }

    const leadingCloseBrace = content.startsWith('}');
    const indentDepth = Math.max(0, depth - (leadingCloseBrace ? 1 : 0));

    output.push(`${' '.repeat(indentDepth * indentSize)}${content}`);
    depth = Math.max(0, depth + line.braceDelta);
  }

  while (output.length > 0 && output[output.length - 1] === '') {
    output.pop();
  }

  return output.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

export function processCSharp(code: string, options: CSharpProcessOptions): string {
  let result = code;

  if (options.removeRegions) {
    result = removeCSharpRegions(result);
  }

  if (options.removeComments) {
    result = removeCSharpComments(result);
  }

  if (options.action === 'minify') {
    return minifyCSharp(result);
  }

  if (options.action === 'beautify') {
    return beautifyCSharp(result, options.indentSize);
  }

  return result;
}
