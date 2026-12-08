import { describe, expect, it } from 'vitest';
import {
  beautifyCSharp,
  minifyCSharp,
  processCSharp,
  removeCSharpComments,
  removeCSharpRegions,
} from './csharp-code-formatter.service';

describe('csharp-code-formatter', () => {
  describe('removeCSharpComments', () => {
    it('removes line, block and XML doc comments', () => {
      const input = `// line
int a = 1; // trailing
/* block
   comment */
/// <summary>doc</summary>
int b = 2;`;

      expect(removeCSharpComments(input)).toBe(`
int a = 1; 



int b = 2;`);
    });

    it('keeps comment-like text inside literals', () => {
      const input = 'var a = "// no"; var b = @"/* no */"; var c = \'/\';';
      expect(removeCSharpComments(input)).toBe(input);
    });

    it('handles interpolated strings with nested strings in holes', () => {
      const input = 'var s = $"{Foo("a//b")}"; // real comment';
      expect(removeCSharpComments(input)).toBe('var s = $"{Foo("a//b")}"; ');
    });

    it('replaces a block comment with a space to avoid merging tokens', () => {
      expect(removeCSharpComments('int/*x*/a;')).toBe('int a;');
    });
  });

  describe('removeCSharpRegions', () => {
    it('removes region directives and keeps other directives', () => {
      const input = '#region Setup\nint a = 1;\n#endregion\n#if DEBUG\nint b = 2;\n#endif';
      expect(removeCSharpRegions(input)).toBe('\nint a = 1;\n\n#if DEBUG\nint b = 2;\n#endif');
    });

    it('does not remove region-like text inside strings', () => {
      const input = 'var s = "#region";';
      expect(removeCSharpRegions(input)).toBe(input);
    });
  });

  describe('minifyCSharp', () => {
    it('collapses whitespace and removes comments', () => {
      expect(minifyCSharp('int  a = 1;\n\n// comment\nint b = 2;')).toBe('int a=1;int b=2;');
    });

    it('keeps string literals intact', () => {
      expect(minifyCSharp('var s = "a ; b // c"; // x')).toBe('var s="a ; b // c";');
    });

    it('keeps a space when tokens would merge into another operator', () => {
      expect(minifyCSharp('var x = a - -b;')).toBe('var x=a- -b;');
      expect(minifyCSharp('var y = a / *b;')).toBe('var y=a/ *b;');
    });

    it('keeps preprocessor directives on their own lines and removes regions', () => {
      expect(minifyCSharp('#region X\n#if DEBUG\nint a = 1;\n#endif\n#endregion')).toBe('#if DEBUG\nint a=1;\n#endif');
    });

    it('does not break the u8 suffix of a UTF-8 literal', () => {
      expect(minifyCSharp('var s = "hello"u8;')).toBe('var s="hello"u8;');
    });
  });

  describe('beautifyCSharp', () => {
    it('reindents code by brace depth', () => {
      const input = `class A {
void M() {
int a = 1;
if (a > 0) {
a++;
}
}
}`;
      const expected = `class A {
    void M() {
        int a = 1;
        if (a > 0) {
            a++;
        }
    }
}`;

      expect(beautifyCSharp(input)).toBe(expected);
    });

    it('supports a custom indent size', () => {
      expect(beautifyCSharp('if (x) {\ny();\n}', 2)).toBe('if (x) {\n  y();\n}');
    });

    it('keeps multi-line verbatim strings untouched', () => {
      const input = `var s = @"line1
   line2";
int a = 1;`;
      const expected = `var s = @"line1
   line2";
int a = 1;`;

      expect(beautifyCSharp(input)).toBe(expected);
    });

    it('ignores braces inside strings and comments', () => {
      const input = `void M() {
var s = "{";
// }
int a = 1;
}`;
      const expected = `void M() {
    var s = "{";
    // }
    int a = 1;
}`;

      expect(beautifyCSharp(input)).toBe(expected);
    });

    it('collapses repeated blank lines', () => {
      expect(beautifyCSharp('int a = 1;\n\n\n\nint b = 2;')).toBe('int a = 1;\n\nint b = 2;');
    });
  });

  describe('processCSharp', () => {
    const baseOptions = { action: 'none' as const, removeComments: false, removeRegions: false, indentSize: 4 };

    it('cleans without reformatting when the action is none', () => {
      const input = '#region X\nint a = 1; // c\n#endregion';
      expect(processCSharp(input, { ...baseOptions, removeComments: true, removeRegions: true })).toBe('\nint a = 1; \n');
    });

    it('minifies even when the comment option is off', () => {
      expect(processCSharp('int a = 1; // c', { ...baseOptions, action: 'minify' })).toBe('int a=1;');
    });

    it('beautifies after removing comments', () => {
      expect(processCSharp('if (x) {\n// c\ny();\n}', { ...baseOptions, action: 'beautify', removeComments: true })).toBe('if (x) {\n\n    y();\n}');
    });
  });
});
