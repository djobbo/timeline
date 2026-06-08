import { Data } from "effect";
import type { SourceSpan } from "./SourceSpan.ts";
import { spanBetween } from "./SourceSpan.ts";
import type { ElementRef } from "./ElementRef.ts";
import { makeElementRef } from "./ElementRef.ts";

export type TokenType =
  | "ElementRef"
  | "Plus"
  | "Comma"
  | "OpenParen"
  | "CloseParen"
  | "Arrow"
  | "Corner"
  | "VaultId"
  | "EOF";

export type Token = {
  readonly type: TokenType;
  readonly span: SourceSpan;
  readonly value?: ElementRef | string;
};

export class LexError extends Data.TaggedError("LexError")<{
  message: string;
  span?: SourceSpan;
}> {}

const ROMAN_GROUPS = ["IV", "III", "II", "I"] as const;
const CORNERS = ["NW", "NE", "SW", "SE"] as const;

const skipWhitespace = (source: string, line: number, column: number) => {
  let rest = source;
  let col = column;
  while (rest.length > 0 && /\s/.test(rest[0]!)) {
    rest = rest.slice(1);
    col++;
  }
  return { rest, line, column: col };
};

const skipComment = (source: string, line: number, column: number) => {
  if (!source.startsWith("//")) return { rest: source, line, column };
  const eol = source.indexOf("\n");
  if (eol === -1) return { rest: "", line, column: column + source.length };
  return { rest: source.slice(eol + 1), line: line + 1, column: 0 };
};

const parseElementRef = (
  source: string,
  line: number,
  column: number,
): { token: Token; rest: string; line: number; column: number } | null => {
  for (const group of ROMAN_GROUPS) {
    if (!source.startsWith(group)) continue;
    let rest = source.slice(group.length);
    let col = column + group.length;
    if (!rest.startsWith(".")) continue;
    rest = rest.slice(1);
    col++;

    const ngMatch = /^(\?)/.exec(rest);
    if (ngMatch) {
      const len = ngMatch[0].length;
      const endCol = col + len;
      return {
        token: {
          type: "ElementRef",
          value: makeElementRef(group, "?"),
          span: spanBetween(line, column, line, endCol),
        },
        rest: rest.slice(len),
        line,
        column: endCol,
      };
    }

    const numMatch = /^(\d+)([a-z])?/.exec(rest);
    if (numMatch) {
      const [, number, variant] = numMatch;
      const len = numMatch[0].length;
      const endCol = col + len;
      return {
        token: {
          type: "ElementRef",
          value: makeElementRef(group, number!, variant),
          span: spanBetween(line, column, line, endCol),
        },
        rest: rest.slice(len),
        line,
        column: endCol,
      };
    }
  }
  return null;
};

const parseVaultId = (
  source: string,
  line: number,
  column: number,
): { token: Token; rest: string; line: number; column: number } | null => {
  const match = /^(\d+\.\d+)/.exec(source);
  if (!match) return null;
  const len = match[0].length;
  return {
    token: {
      type: "VaultId",
      value: match[1]!,
      span: spanBetween(line, column, line, column + len),
    },
    rest: source.slice(len),
    line,
    column: column + len,
  };
};

const singleCharToken = (
  type: TokenType,
  char: string,
  source: string,
  line: number,
  column: number,
): { token: Token; rest: string; line: number; column: number } => ({
  token: { type, span: spanBetween(line, column, line, column + 1) },
  rest: source.slice(1),
  line,
  column: column + 1,
});

export const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  let rest = source;
  let line = 0;
  let column = 0;

  while (rest.length > 0) {
    ({ rest, line, column } = skipWhitespace(rest, line, column));
    if (rest.length === 0) break;

    ({ rest, line, column } = skipComment(rest, line, column));
    if (rest.length === 0) break;
    ({ rest, line, column } = skipWhitespace(rest, line, column));
    if (rest.length === 0) break;

    if (rest.startsWith("->")) {
      tokens.push({
        type: "Arrow",
        span: spanBetween(line, column, line, column + 2),
      });
      column += 2;
      rest = rest.slice(2);
      continue;
    }

    if (rest.startsWith("→")) {
      tokens.push({
        type: "Arrow",
        span: spanBetween(line, column, line, column + 1),
      });
      column += 1;
      rest = rest.slice(1);
      continue;
    }

    const cornerMatch = CORNERS.find((corner) => rest.startsWith(corner));
    if (cornerMatch) {
      tokens.push({
        type: "Corner",
        value: cornerMatch,
        span: spanBetween(line, column, line, column + cornerMatch.length),
      });
      column += cornerMatch.length;
      rest = rest.slice(cornerMatch.length);
      continue;
    }

    const vault = parseVaultId(rest, line, column);
    if (vault) {
      tokens.push(vault.token);
      ({ rest, line, column } = vault);
      continue;
    }

    const elem = parseElementRef(rest, line, column);
    if (elem) {
      tokens.push(elem.token);
      ({ rest, line, column } = elem);
      continue;
    }

    switch (rest[0]) {
      case "+":
        tokens.push(singleCharToken("Plus", "+", rest, line, column).token);
        ({ rest, column } = singleCharToken("Plus", "+", rest, line, column));
        continue;
      case ",":
        tokens.push(singleCharToken("Comma", ",", rest, line, column).token);
        ({ rest, column } = singleCharToken("Comma", ",", rest, line, column));
        continue;
      case "(":
        tokens.push(singleCharToken("OpenParen", "(", rest, line, column).token);
        ({ rest, column } = singleCharToken("OpenParen", "(", rest, line, column));
        continue;
      case ")":
        tokens.push(singleCharToken("CloseParen", ")", rest, line, column).token);
        ({ rest, column } = singleCharToken("CloseParen", ")", rest, line, column));
        continue;
      default:
        throw new LexError({
          message: `Unexpected character: ${rest[0]}`,
          span: spanBetween(line, column, line, column + 1),
        });
    }
  }

  tokens.push({ type: "EOF", span: spanBetween(line, column, line, column) });
  return tokens;
};

export const stripComments = (source: string): string =>
  source
    .split("\n")
    .map((line) => {
      const idx = line.indexOf("//");
      return idx >= 0 ? line.slice(0, idx) : line;
    })
    .join("\n");
