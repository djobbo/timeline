import { Schema as S } from "effect";
import { m } from "foldkit/message";
import {
  Apparatus,
  CompetitionLevel,
  Corner,
  ElementRef,
  ElementValue,
  LintReport,
  Routine,
} from "routine-core";

const VaultCount = S.Literals([1, 2] as const);

export const SelectedApparatus = m("SelectedApparatus", { apparatus: Apparatus });
export const SelectedLevel = m("SelectedLevel", { level: CompetitionLevel });
export const SelectedVaultCount = m("SelectedVaultCount", { vaultCount: VaultCount });
export const SucceededLint = m("SucceededLint", {
  generation: S.Number,
  report: LintReport,
});
export const FailedLint = m("FailedLint", { generation: S.Number, error: S.String });

export const SelectedBlock = m("SelectedBlock", { clientId: S.Union([S.String, S.Null]) });
export const OpenedPicker = m("OpenedPicker", { insertIndex: S.Number });
export const ClosedPicker = m("ClosedPicker", {});
export const PickerSearchChanged = m("PickerSearchChanged", { search: S.String });
export const PickerGroupChanged = m("PickerGroupChanged", { group: S.Union([S.String, S.Null]) });
export const PickedElement = m("PickedElement", { ref: ElementRef, insertIndex: S.Number });

export const RequestedAppendElement = m("RequestedAppendElement", {});
export const RequestedAppendConnection = m("RequestedAppendConnection", {});
export const RequestedAppendLineSegment = m("RequestedAppendLineSegment", {});

export const RemovedBlock = m("RemovedBlock", { clientId: S.String });
export const MovedBlockLeft = m("MovedBlockLeft", { clientId: S.String });
export const MovedBlockRight = m("MovedBlockRight", { clientId: S.String });
export const MovedBlockToIndex = m("MovedBlockToIndex", {
  clientId: S.String,
  toIndex: S.Number,
});

export const UpdatedElementRef = m("UpdatedElementRef", {
  clientId: S.String,
  copIdInput: S.String,
  connectionElementIndex: S.optional(S.Number),
  segmentInnerIndex: S.optional(S.Number),
});

export const UpdatedLineSegmentCorners = m("UpdatedLineSegmentCorners", {
  clientId: S.String,
  from: S.optional(Corner),
  to: Corner,
});

export const MergedBlockWithNext = m("MergedBlockWithNext", { clientId: S.String });
export const SplitConnectionBlock = m("SplitConnectionBlock", {
  clientId: S.String,
  afterIndex: S.Number,
});

export const ToggledSourcePanel = m("ToggledSourcePanel", {});
export const UpdatedRoutineSource = m("UpdatedRoutineSource", { source: S.String });

const CatalogEntrySchema = S.Struct({
  copId: S.String,
  name: S.String,
  value: S.Union([ElementValue, S.Number]),
  elementGroup: S.String,
  restricted: S.Boolean,
  ref: ElementRef,
});

export const Model = S.Struct({
  apparatus: Apparatus,
  level: CompetitionLevel,
  vaultCount: VaultCount,
  routine: Routine,
  blockIds: S.Array(S.String),
  routineSource: S.String,
  selectedBlockId: S.Option(S.String),
  pickerOpen: S.Boolean,
  pickerInsertIndex: S.Number,
  pickerSearch: S.String,
  pickerGroup: S.Option(S.String),
  sourceExpanded: S.Boolean,
  sourceParseError: S.Option(S.String),
  catalog: S.Array(CatalogEntrySchema),
  lintGeneration: S.Number,
  maybeReport: S.Option(LintReport),
  maybeLintError: S.Option(S.String),
});
export type Model = typeof Model.Type;
export type VaultCount = typeof VaultCount.Type;

export const Message = S.Union([
  SelectedApparatus,
  SelectedLevel,
  SelectedVaultCount,
  SucceededLint,
  FailedLint,
  SelectedBlock,
  OpenedPicker,
  ClosedPicker,
  PickerSearchChanged,
  PickerGroupChanged,
  PickedElement,
  RequestedAppendElement,
  RequestedAppendConnection,
  RequestedAppendLineSegment,
  RemovedBlock,
  MovedBlockLeft,
  MovedBlockRight,
  MovedBlockToIndex,
  UpdatedElementRef,
  UpdatedLineSegmentCorners,
  MergedBlockWithNext,
  SplitConnectionBlock,
  ToggledSourcePanel,
  UpdatedRoutineSource,
]);
export type Message = typeof Message.Type;
