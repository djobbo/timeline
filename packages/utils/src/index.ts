import { Effect, Match } from "effect";
import * as Schema from "effect/Schema";
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

const def = {
  apparatus: [
    {
      name: "FX",
      groups: [
        {
          name: "I",
          elements: [
            {
              name: "1",
              description: "1",
            },
            {
              name: "2",
              description: "2",
            },
            {
              name: "3",
              description: "3",
            },
          ],
        },
      ],
    },
  ],
};

const routine = Effect.succeed([
  {
    apparatusId: "FX",
    groupId: "I",
    numberId: "1",
  },
  {
    apparatusId: "FX",
    groupId: "I",
    numberId: "2",
  },
  {
    apparatusId: "FX",
    groupId: "I",
    numberId: "3",
  },
] as const);

const TokenType = Schema.Literals([
  "ElementIdentifier",
  "BinaryOperator",
  "OpenParen",
  "CloseParen",
  "EOF",
]);

type TokenType = Schema.Schema.Type<typeof TokenType>;

type BaseToken = {
  line: number;
  column: number;
  length: number;
};

type ElementIdentifierToken = BaseToken & {
  type: "ElementIdentifier";
  value: {
    apparatus: string;
    group: string;
    number: string;
  };
};

type CommaToken = BaseToken & {
  type: "Comma";
  value: ",";
};

type OpenParenToken = BaseToken & {
  type: "OpenParen";
  value: "(";
};

type CloseParenToken = BaseToken & {
  type: "CloseParen";
  value: ")";
};

type EOFToken = BaseToken & {
  type: "EOF";
};

type Token = ElementIdentifierToken | CommaToken | OpenParenToken | CloseParenToken | EOFToken;

class Lexer extends Context.Service<Lexer>()("Lexer", {
  make: Effect.gen(function* () {
    yield* Effect.log("Lexer.make");

    return {
      tokenize: Effect.fn(function* (routine: string) {
        yield* Effect.log("Lexer.tokenize");

        const tokens = yield* Stream.runCollect(
          Stream.unfold(
            { source: routine as string | null, line: 0, column: 0 },
            Effect.fn(function* ({ source, line, column }) {
              yield* Effect.log(`Lexer.tokenize: ${source}`);
              if (source === "") {
                const token: Token = {
                  type: "EOF",
                  line,
                  column,
                  length: 0,
                };
                return [token, { source: null, line, column }];
              }

              if (!source) return;

              const elementIdentifier = /^([a-zA-Z]+):([a-zA-Z]+):([0-9]+)/.exec(source);
              if (elementIdentifier) {
                const [, apparatus, group, number] = elementIdentifier;
                const token: Token = {
                  type: "ElementIdentifier",
                  value: {
                    apparatus,
                    group,
                    number,
                  },
                  line,
                  column,
                  length: elementIdentifier[0].length,
                };
                return [
                  token,
                  {
                    source: source.slice(elementIdentifier[0].length),
                    line,
                    column: column + elementIdentifier[0].length,
                  },
                ];
              }

              const token = Match.value(source).pipe(
                Match.when(
                  (val) => val.startsWith(","),
                  (): Token => {
                    return { type: "Comma", value: ",", line, column, length: 1 };
                  },
                ),
                Match.when(
                  (val) => val.startsWith("("),
                  (): Token => {
                    return { type: "OpenParen", value: "(", line, column, length: 1 };
                  },
                ),
                Match.when(
                  (val) => val.startsWith(")"),
                  (): Token => {
                    return { type: "CloseParen", value: ")", line, column, length: 1 };
                  },
                ),
                Match.orElseAbsurd,
              );
              return [
                token,
                { source: source.slice(token.length), line, column: column + token.length },
              ];
            }),
          ),
        );

        return tokens;
      }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

class Parser extends Context.Service<Parser>()("Parser", {
  make: Effect.gen(function* () {
    return {
      parse: Effect.fn(function* (routine: string) {
        const lexer = yield* Lexer;
        const tokens = yield* lexer.tokenize(routine);
        return tokens;
      }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
const parseRoutine = Effect.fn(function* (routine: string) {
  const parser = yield* Parser;
  return yield* parser.parse(routine);
});

void parseRoutine("FX:I:1,FX:I:2,FX:I:3") //
  .pipe(Effect.tap((result) => Effect.log(JSON.stringify(result, null, 2))))
  .pipe(Effect.provide(Lexer.layer))
  .pipe(Effect.provide(Parser.layer))
  .pipe(Effect.runPromise);
