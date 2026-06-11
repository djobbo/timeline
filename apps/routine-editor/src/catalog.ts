import { apparatusData, vt2025 } from "cop-data";
import type { Apparatus, CompetitionLevel, ElementRef, ElementValue } from "routine-core";
import { parseVaultIdInput } from "routine-core";

export type CatalogEntry = {
  readonly copId: string;
  readonly name: string;
  readonly value: ElementValue | number;
  readonly elementGroup: string;
  readonly restricted: boolean;
  readonly ref: ElementRef;
};

export const loadCatalog = (apparatus: Apparatus, level: CompetitionLevel): CatalogEntry[] => {
  if (apparatus === "VT") {
    return vt2025.vaults.flatMap((vault) => {
      const ref = parseVaultIdInput(vault.vaultId);
      if (!ref) return [];
      return [
        {
          copId: vault.vaultId,
          name: vault.name,
          value: vault.value,
          elementGroup: "VT",
          restricted: vault.restrictions.some((r) => r.levels.includes(level)),
          ref,
        },
      ];
    });
  }

  const data = apparatusData[apparatus];
  if (!data) return [];

  return data.elements.map((element) => ({
    copId: element.copId,
    name: element.name,
    value: element.value,
    elementGroup: element.elementGroup,
    restricted: element.restrictions.some((r) => r.levels.includes(level)),
    ref: {
      group: element.group,
      number: element.number,
      ...(element.variant !== undefined ? { variant: element.variant } : {}),
      copId: element.copId,
    },
  }));
};

export const filterCatalog = (
  entries: readonly CatalogEntry[],
  search: string,
  group: string | null,
): CatalogEntry[] => {
  const query = search.trim().toLowerCase();
  return entries.filter((entry) => {
    if (group && entry.ref.group !== group) return false;
    if (!query) return true;
    return entry.copId.toLowerCase().includes(query) || entry.name.toLowerCase().includes(query);
  });
};

export const catalogGroups = (apparatus: Apparatus): string[] => {
  if (apparatus === "VT") return ["VT"];
  const data = apparatusData[apparatus];
  if (!data) return [];
  const groups = new Set(data.elements.map((el) => el.group));
  return [...groups].sort();
};
