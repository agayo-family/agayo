export type SeasonalSelection = {
  version: number;
  event: { id: string; title: string } | null;
};

export type SeasonalSelectionChange = {
  enabled: boolean;
  expectedVersion: number;
  expectedEventId: string | null;
  replace: boolean;
};
