import type { Html } from "foldkit/html";
import { html } from "foldkit/html";
import type { Apparatus } from "routine-core";
import { Option } from "effect";
import type { Message, Model } from "../messages.ts";
import { ToggledSourcePanel, UpdatedRoutineSource } from "../messages.ts";

const SYNTAX_HINTS: Record<Apparatus, string> = {
  FX: "Elements: I.1, connections: II.1+III.3, floor segments: (NW→SW I.5), (→NE II.3)",
  PH: "Elements: I.1, connections: II.1+II.3, no floor segments",
  SR: "Elements: I.1, connections: II.1+III.1",
  PB: "Elements: I.1, connections: III.1+III.2",
  HB: "Elements: I.1, connections: II.1+II.3",
  VT: "Vault IDs: 5.2 or 5.2, 6.0 for two-vault mode",
};

const routinePlaceholder = (apparatus: Apparatus): string =>
  apparatus === "VT" ? "5.2" : "I.19, (NW→SW II.1+III.3), I.61";

export const sourcePanelView = (model: Model): Html => {
  const h = html<Message>();
  const parseError = Option.getOrNull(model.sourceParseError);

  return h.section(
    [h.Class("source-panel")],
    [
      h.button(
        [h.Class("source-toggle"), h.OnClick(ToggledSourcePanel({}))],
        [`${model.sourceExpanded ? "▼" : "▶"} Source text`],
      ),
      ...(model.sourceExpanded
        ? [
            h.textarea(
              [
                h.Id("routine-input"),
                h.Spellcheck(false),
                h.Placeholder(routinePlaceholder(model.apparatus)),
                h.Value(model.routineSource),
                h.OnInput((source) => UpdatedRoutineSource({ source })),
              ],
              [],
            ),
            parseError ? h.p([h.Class("source-error")], [parseError]) : "",
            h.p([h.Id("syntax-hint"), h.Class("hint")], [SYNTAX_HINTS[model.apparatus]]),
          ]
        : []),
    ],
  );
};
