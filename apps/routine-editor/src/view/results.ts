import { Option } from "effect";
import type { Html } from "foldkit/html";
import { html } from "foldkit/html";
import type { Apparatus, Diagnostic, LintReport } from "routine-core";
import type { Message, Model } from "../messages.ts";

const scoreBreakdownRows = (apparatus: Apparatus, report: LintReport): ReadonlyArray<Html> => {
  const h = html<Message>();
  const entries =
    apparatus === "VT"
      ? [{ label: "Vault value", value: report.score.total.toFixed(1) }]
      : [
          { label: "Element values", value: report.score.elementValueTotal.toFixed(1) },
          {
            label: "Group requirements",
            value: report.score.groupRequirements.total.toFixed(1),
          },
          {
            label: "Connection bonus",
            value: report.score.connectionBonus.total.toFixed(1),
          },
        ];

  return entries.flatMap(({ label, value }) => [h.dt([], [label]), h.dd([], [value])]);
};

const diagnosticItemView = (diagnostic: Diagnostic): Html => {
  const h = html<Message>();

  return h.li(
    [h.Class(diagnostic.severity)],
    [h.span([h.Class("code")], [diagnostic.code]), ` ${diagnostic.message}`],
  );
};

export const resultsPanelView = (model: Model): Html => {
  const h = html<Message>();

  const scoreChildren = Option.match(model.maybeReport, {
    onNone: () => [
      h.dl([h.Id("score-breakdown")], []),
      h.p([h.Id("score-total"), h.Class("total")], []),
    ],
    onSome: (report) => [
      h.dl([h.Id("score-breakdown")], scoreBreakdownRows(model.apparatus, report)),
      h.p([h.Id("score-total"), h.Class("total")], [`Total: ${report.score.total.toFixed(1)}`]),
    ],
  });

  const diagnosticsChildren = Option.match(model.maybeLintError, {
    onSome: (error) => h.ul([h.Id("diagnostics-list")], [h.li([h.Class("error")], [error])]),
    onNone: () =>
      Option.match(model.maybeReport, {
        onNone: () => h.ul([h.Id("diagnostics-list")], []),
        onSome: (report) =>
          h.ul(
            [h.Id("diagnostics-list")],
            report.diagnostics.map((diagnostic) => diagnosticItemView(diagnostic)),
          ),
      }),
  });

  return h.aside(
    [h.Class("results-panel")],
    [
      h.section([h.Id("score-panel")], [h.h2([], ["D-Score"]), ...scoreChildren]),
      h.section([h.Id("diagnostics-panel")], [h.h2([], ["Diagnostics"]), diagnosticsChildren]),
    ],
  );
};
