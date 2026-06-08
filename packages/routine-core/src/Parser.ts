import { Context, Data, Effect, Layer } from "effect";
import type { SourceSpan } from "./SourceSpan.ts";
import type { ElementRef } from "./ElementRef.ts";
import type { Corner } from "./Routine.ts";
import {
  makeConnection,
  makeElement,
  makeLineSegment,
  makeRoutine,
  type ConnectionNode,
  type ElementNode,
  type LineSegmentNode,
  type Routine,
} from "./Routine.ts";
import { LexError, tokenize, type Token } from "./Lexer.ts";

export class ParseError extends Data.TaggedError("ParseError")<{
  message: string;
  span?: SourceSpan;
}> {}

export type ParseDiagnostic = {
  readonly message: string;
  readonly span?: SourceSpan;
};

export type ParseResult = {
  readonly routine: Routine;
  readonly diagnostics: readonly ParseDiagnostic[];
};

type ParserMode = "strict" | "permissive";

class TokenStream {
  private index = 0;

  constructor(readonly tokens: readonly Token[]) {}

  peek(): Token {
    return this.tokens[this.index] ?? this.tokens[this.tokens.length - 1]!;
  }

  advance(): Token {
    const token = this.peek();
    if (token.type !== "EOF") this.index++;
    return token;
  }

  at(type: Token["type"]): boolean {
    return this.peek().type === type;
  }

  rewind(): void {
    if (this.index > 0) this.index--;
  }

  expect(type: Token["type"], message: string, mode: ParserMode): Token {
    const token = this.peek();
    if (token.type !== type) {
      if (mode === "permissive") {
        return token;
      }
      throw new ParseError({ message, span: token.span });
    }
    return this.advance();
  }
}

const parseElement = (stream: TokenStream, mode: ParserMode): ElementNode => {
  const token = stream.peek();
  if (token.type === "VaultId" && typeof token.value === "string") {
    stream.advance();
    const vaultId = token.value;
    const [major, minor] = vaultId.split(".");
    return makeElement({ group: "VT", number: major!, variant: minor, copId: vaultId }, token.span);
  }
  const elemToken = stream.expect("ElementRef", "Expected element reference", mode);
  if (elemToken.type !== "ElementRef" || typeof elemToken.value === "string" || !elemToken.value) {
    throw new ParseError({ message: "Expected element reference", span: elemToken.span });
  }
  return makeElement(elemToken.value as ElementRef, elemToken.span);
};

const parseConnection = (stream: TokenStream, mode: ParserMode): ConnectionNode => {
  const first = parseElement(stream, mode);
  const elements: ElementNode[] = [first];
  const span = first.span;
  while (stream.at("Plus")) {
    stream.advance();
    elements.push(parseElement(stream, mode));
  }
  if (elements.length < 2) {
    throw new ParseError({ message: "Connection requires at least two elements", span });
  }
  return makeConnection(elements, span);
};

const parseLineSegmentContent = (
  stream: TokenStream,
  mode: ParserMode,
): ElementNode | ConnectionNode => {
  const elem = parseElement(stream, mode);
  if (stream.at("Plus")) {
    stream.rewind();
    return parseConnection(stream, mode);
  }
  return elem;
};

const parseLineSegment = (stream: TokenStream, mode: ParserMode): LineSegmentNode => {
  const open = stream.expect("OpenParen", "Expected '('", mode);
  let from: Corner | undefined;
  let fromImplicit = false;

  if (stream.at("Arrow")) {
    fromImplicit = true;
    stream.advance();
  } else {
    const fromToken = stream.expect("Corner", "Expected corner", mode);
    if (fromToken.type !== "Corner" || typeof fromToken.value !== "string") {
      throw new ParseError({ message: "Expected corner", span: fromToken.span });
    }
    from = fromToken.value as Corner;
    stream.expect("Arrow", "Expected arrow", mode);
  }

  const toToken = stream.expect("Corner", "Expected corner", mode);
  if (toToken.type !== "Corner" || typeof toToken.value !== "string") {
    throw new ParseError({ message: "Expected corner", span: toToken.span });
  }

  const elements: (ElementNode | ConnectionNode)[] = [];
  if (stream.at("ElementRef") || stream.at("VaultId")) {
    elements.push(parseLineSegmentContent(stream, mode));
  }

  while (stream.at("Comma")) {
    stream.advance();
    elements.push(parseLineSegmentContent(stream, mode));
  }

  stream.expect("CloseParen", "Expected ')'", mode);
  return makeLineSegment(toToken.value as Corner, elements, {
    ...(from !== undefined ? { from } : {}),
    ...(fromImplicit ? { fromImplicit: true } : {}),
    span: open.span,
  });
};

const parseItem = (
  stream: TokenStream,
  mode: ParserMode,
): ElementNode | ConnectionNode | LineSegmentNode => {
  if (stream.at("OpenParen")) {
    return parseLineSegment(stream, mode);
  }
  const elem = parseElement(stream, mode);
  if (stream.at("Plus")) {
    stream.rewind();
    return parseConnection(stream, mode);
  }
  return elem;
};

const parseRoutineInternal = (tokens: readonly Token[], mode: ParserMode): Routine => {
  const stream = new TokenStream(tokens);
  const nodes: (ElementNode | ConnectionNode | LineSegmentNode)[] = [];

  if (!stream.at("EOF")) {
    nodes.push(parseItem(stream, mode));
    while (stream.at("Comma")) {
      stream.advance();
      if (!stream.at("EOF")) {
        nodes.push(parseItem(stream, mode));
      }
    }
  }

  if (!stream.at("EOF") && mode === "strict") {
    throw new ParseError({ message: "Unexpected tokens after routine", span: stream.peek().span });
  }

  return makeRoutine(nodes);
};

export const parseTokens = (tokens: readonly Token[], mode: ParserMode = "strict"): Routine =>
  parseRoutineInternal(tokens, mode);

export const parseTokensPermissive = (tokens: readonly Token[]): ParseResult => {
  const diagnostics: ParseDiagnostic[] = [];
  try {
    const routine = parseRoutineInternal(tokens, "permissive");
    return { routine, diagnostics };
  } catch (error) {
    if (error instanceof ParseError) {
      diagnostics.push({ message: error.message, span: error.span });
      return { routine: makeRoutine([]), diagnostics };
    }
    throw error;
  }
};

export const parseSource = (source: string, mode: ParserMode = "strict"): Routine => {
  try {
    return parseTokens(tokenize(source), mode);
  } catch (error) {
    if (error instanceof LexError) {
      throw new ParseError({ message: error.message, span: error.span });
    }
    throw error;
  }
};

export const encodeRoutine = (routine: Routine): string => {
  const encodeNode = (node: ElementNode | ConnectionNode | LineSegmentNode): string => {
    switch (node._tag) {
      case "Element":
        return node.ref.copId;
      case "Connection":
        return node.elements.map((el) => el.ref.copId).join("+");
      case "LineSegment": {
        const inner = node.elements.map(encodeNode).join(", ");
        const path =
          node.fromImplicit === true || node.from === undefined
            ? `→${node.to}`
            : `${node.from}→${node.to}`;
        return `(${path} ${inner})`;
      }
    }
  };
  return routine.nodes.map(encodeNode).join(", ");
};

export class Parser extends Context.Service<Parser>()("routine-core/Parser", {
  make: Effect.succeed({
    parse: (source: string) => Effect.sync(() => parseSource(source)),
    parsePermissive: (source: string) =>
      Effect.sync(() => {
        const tokens = tokenize(source);
        return parseTokensPermissive(tokens);
      }),
    parseTokens: (tokens: readonly Token[]) => Effect.sync(() => parseTokens(tokens)),
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
  static readonly layerPermissive = this.layer;
}

export class RoutineCodec extends Context.Service<RoutineCodec>()("routine-core/RoutineCodec", {
  make: Effect.succeed({
    decode: (source: string) => Effect.sync(() => parseSource(source)),
    encode: (routine: Routine) => Effect.sync(() => encodeRoutine(routine)),
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

export class LexerService extends Context.Service<LexerService>()("routine-core/Lexer", {
  make: Effect.succeed({
    tokenize: (source: string) => Effect.sync(() => tokenize(source)),
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

export const parseVaultSource = (source: string): Routine => {
  const parts = source
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const nodes = parts.map((part) => {
    const match = /^(\d+\.\d+)$/.exec(part);
    if (!match) {
      throw new ParseError({ message: `Invalid vault id: ${part}` });
    }
    const vaultId = match[1]!;
    const [major, minor] = vaultId.split(".");
    return makeElement({
      group: "VT",
      number: major!,
      variant: minor,
      copId: vaultId,
    });
  });
  return makeRoutine(nodes);
};

export const encodeVaultRoutine = (routine: Routine): string =>
  routine.nodes
    .filter((n): n is ElementNode => n._tag === "Element")
    .map((n) => n.ref.copId)
    .join(", ");
