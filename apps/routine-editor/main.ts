import type { Apparatus, CompetitionLevel, Diagnostic, LintReport } from "routine-core";
import { runLintString } from "routine-lint";

const SYNTAX_HINTS: Record<Apparatus, string> = {
  FX: "Elements: I.1, connections: II.1+III.3, floor segments: (NW→SW I.5), (→NE II.3)",
  PH: "Elements: I.1, connections: II.1+II.3, no floor segments",
  SR: "Elements: I.1, connections: II.1+III.1",
  PB: "Elements: I.1, connections: III.1+III.2",
  HB: "Elements: I.1, connections: II.1+II.3",
  VT: "Vault IDs: 5.2 or 5.2, 6.0 for two-vault mode",
};

const input = document.getElementById("routine-input") as HTMLTextAreaElement;
const apparatusSelect = document.getElementById("apparatus") as HTMLSelectElement;
const levelSelect = document.getElementById("level") as HTMLSelectElement;
const vaultCountLabel = document.getElementById("vault-count-label") as HTMLLabelElement;
const vaultCountSelect = document.getElementById("vault-count") as HTMLSelectElement;
const syntaxHint = document.getElementById("syntax-hint") as HTMLParagraphElement;
const scoreBreakdown = document.getElementById("score-breakdown") as HTMLDListElement;
const scoreTotal = document.getElementById("score-total") as HTMLParagraphElement;
const diagnosticsList = document.getElementById("diagnostics-list") as HTMLUListElement;

let debounceTimer: ReturnType<typeof setTimeout> | undefined;

const renderDiagnostic = (d: Diagnostic): HTMLLIElement => {
  const li = document.createElement("li");
  li.className = d.severity;
  li.innerHTML = `<span class="code">${d.code}</span> ${d.message}`;
  return li;
};

const renderScore = (report: LintReport, apparatus: Apparatus) => {
  scoreBreakdown.replaceChildren();
  if (apparatus === "VT") {
    appendRow("Vault value", report.score.total.toFixed(1));
  } else {
    appendRow("Element values", report.score.elementValueTotal.toFixed(1));
    appendRow("Group requirements", report.score.groupRequirements.total.toFixed(1));
    appendRow("Connection bonus", report.score.connectionBonus.total.toFixed(1));
  }
  scoreTotal.textContent = `Total: ${report.score.total.toFixed(1)}`;
};

const appendRow = (label: string, value: string) => {
  const dt = document.createElement("dt");
  dt.textContent = label;
  const dd = document.createElement("dd");
  dd.textContent = value;
  scoreBreakdown.append(dt, dd);
};

const lint = async () => {
  const apparatus = apparatusSelect.value as Apparatus;
  const level = levelSelect.value as CompetitionLevel;
  const source = input.value.trim();

  syntaxHint.textContent = SYNTAX_HINTS[apparatus];
  vaultCountLabel.hidden = apparatus !== "VT";

  if (!source) {
    scoreBreakdown.replaceChildren();
    scoreTotal.textContent = "";
    diagnosticsList.replaceChildren();
    return;
  }

  try {
    const report = await runLintString(source, {
      apparatus,
      level,
      cycle: "2025-2028",
      ...(apparatus === "VT" ? { vaultCount: Number(vaultCountSelect.value) as 1 | 2 } : {}),
    });

    renderScore(report, apparatus);
    diagnosticsList.replaceChildren(...report.diagnostics.map(renderDiagnostic));
  } catch (error) {
    scoreBreakdown.replaceChildren();
    scoreTotal.textContent = "";
    diagnosticsList.replaceChildren();
    const li = document.createElement("li");
    li.className = "error";
    li.textContent = error instanceof Error ? error.message : String(error);
    diagnosticsList.append(li);
  }
};

const scheduleLint = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => void lint(), 300);
};

input.addEventListener("input", scheduleLint);
apparatusSelect.addEventListener("change", () => {
  if (apparatusSelect.value === "VT") {
    input.placeholder = "5.2";
  } else {
    input.placeholder = "I.19, (NW→SW II.1+III.3), I.61";
  }
  scheduleLint();
});
levelSelect.addEventListener("change", scheduleLint);
vaultCountSelect.addEventListener("change", scheduleLint);

input.value = "I.19, (NW→SW II.1+III.3), I.61";
void lint();
