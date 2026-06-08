import type { CopDataFile, CopElement, VaultDataFile, VaultEntry } from "routine-core";
import { validateCopData, validateVaultData } from "routine-core";
import fxData from "../fx-2025-2028.json" with { type: "json" };
import phData from "../ph-2025-2028.json" with { type: "json" };
import srData from "../sr-2025-2028.json" with { type: "json" };
import pbData from "../pb-2025-2028.json" with { type: "json" };
import hbData from "../hb-2025-2028.json" with { type: "json" };
import vtData from "../vt-2025-2028.json" with { type: "json" };

export { validateCopData, validateVaultData } from "routine-core";

export const fx2025 = fxData as CopDataFile;
export const ph2025 = phData as CopDataFile;
export const sr2025 = srData as CopDataFile;
export const pb2025 = pbData as CopDataFile;
export const hb2025 = hbData as CopDataFile;
export const vt2025 = vtData as VaultDataFile;

export const apparatusData: Record<string, CopDataFile> = {
  FX: fx2025,
  PH: ph2025,
  SR: sr2025,
  PB: pb2025,
  HB: hb2025,
};

export const buildLookup = (data: CopDataFile): Map<string, CopElement> => {
  const errors = validateCopData(data);
  if (errors.length > 0) {
    throw new Error(`Invalid cop-data for ${data.apparatus}: ${errors.join(", ")}`);
  }
  return new Map(data.elements.map((el) => [el.copId, el]));
};

export const buildVaultLookup = (data: VaultDataFile): Map<string, VaultEntry> => {
  const errors = validateVaultData(data);
  if (errors.length > 0) {
    throw new Error(`Invalid vault data: ${errors.join(", ")}`);
  }
  return new Map(data.vaults.map((v) => [v.vaultId, v]));
};

export const STUB_ELEMENTS: CopElement[] = [
  {
    copId: "I.19",
    group: "I",
    number: "19",
    name: "Handstand (2 s.)",
    value: "B",
    elementGroup: "I",
    tags: [],
    restrictions: [],
  },
  {
    copId: "II.1",
    group: "II",
    number: "1",
    name: "Salto forward tucked",
    value: "B",
    elementGroup: "II",
    tags: ["salto", "forward"],
    restrictions: [],
  },
  {
    copId: "III.3",
    group: "III",
    number: "3",
    name: "Salto backward straight",
    value: "D",
    elementGroup: "III",
    tags: ["salto", "backward"],
    restrictions: [],
  },
  {
    copId: "IV.3",
    group: "IV",
    number: "3",
    name: "Salto with 2/1 turn tucked",
    value: "D",
    elementGroup: "IV",
    tags: ["salto", "turn"],
    restrictions: [],
  },
];

export { fxData, phData, srData, pbData, hbData, vtData };
