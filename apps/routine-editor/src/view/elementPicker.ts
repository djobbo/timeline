import { Option } from "effect";
import type { Html } from "foldkit/html";
import { html } from "foldkit/html";
import { catalogGroups, filterCatalog } from "../catalog.ts";
import type { Message, Model } from "../messages.ts";
import {
  ClosedPicker,
  PickedElement,
  PickerGroupChanged,
  PickerSearchChanged,
} from "../messages.ts";

export const elementPickerView = (model: Model): Html | "" => {
  if (!model.pickerOpen) return "";

  const h = html<Message>();
  const group = Option.getOrNull(model.pickerGroup);
  const entries = filterCatalog(model.catalog, model.pickerSearch, group).slice(0, 50);

  return h.div(
    [h.Class("picker-overlay")],
    [
      h.button([h.Class("picker-backdrop"), h.OnClick(ClosedPicker({}))], []),
      h.div(
        [h.Class("picker-panel")],
        [
          h.header(
            [h.Class("picker-header")],
            [
              h.h2([], ["Add element"]),
              h.button([h.Class("picker-close"), h.OnClick(ClosedPicker({}))], ["×"]),
            ],
          ),
          h.div(
            [h.Class("picker-filters")],
            [
              h.input([
                h.Class("picker-search"),
                h.Type("search"),
                h.Placeholder("Search by ID or name…"),
                h.Value(model.pickerSearch),
                h.OnInput((search) => PickerSearchChanged({ search })),
              ]),
              h.select(
                [
                  h.Class("picker-group"),
                  h.OnChange((value) => PickerGroupChanged({ group: value === "" ? null : value })),
                ],
                [
                  h.option([h.Value("")], ["All groups"]),
                  ...catalogGroups(model.apparatus).map((g) =>
                    h.option([h.Value(g), ...(group === g ? [h.Selected(true)] : [])], [g]),
                  ),
                ],
              ),
            ],
          ),
          h.ul(
            [h.Class("picker-list")],
            entries.map((entry) =>
              h.li(
                [
                  h.Class(entry.restricted ? "restricted" : ""),
                  h.OnClick(
                    PickedElement({
                      ref: entry.ref,
                      insertIndex: model.pickerInsertIndex,
                    }),
                  ),
                ],
                [
                  h.span([h.Class("picker-id")], [entry.copId]),
                  h.span([h.Class("picker-name")], [entry.name]),
                  h.span(
                    [h.Class("picker-value")],
                    [typeof entry.value === "number" ? entry.value.toFixed(1) : entry.value],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ],
  );
};
