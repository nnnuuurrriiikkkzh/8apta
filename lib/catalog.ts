import type { Company, Platform, Vacancy } from "./platform";

export type Catalog = {
  companies: Company[];
  jobs: Vacancy[];
  activeCompanyId: string | null;
  viewerId: string | null;
  history: Platform["history"];
};
export const emptyCatalog: Catalog = { companies: [], jobs: [], activeCompanyId: null, viewerId: null, history: [] };
