export const newBlockId = (): string => crypto.randomUUID();

export const blockIdsForNodeCount = (count: number, existing: readonly string[] = []): string[] =>
  Array.from({ length: count }, (_, index) => existing[index] ?? newBlockId());

export const insertBlockId = (blockIds: readonly string[], index: number): string[] => {
  const next = [...blockIds];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, newBlockId());
  return next;
};

export const removeBlockId = (blockIds: readonly string[], index: number): string[] =>
  blockIds.filter((_, i) => i !== index);

export const moveBlockId = (
  blockIds: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] => {
  const next = [...blockIds];
  const [id] = next.splice(fromIndex, 1);
  if (!id) return next;
  const target = fromIndex < toIndex ? toIndex - 1 : toIndex;
  next.splice(Math.max(0, Math.min(target, next.length)), 0, id);
  return next;
};

export const blockIndexForId = (
  blockIds: readonly string[],
  clientId: string,
): number | undefined => {
  const index = blockIds.indexOf(clientId);
  return index >= 0 ? index : undefined;
};
