import type { CompanyMember, TeamRequest } from "./company-team";
import type { Company, Platform, Vacancy } from "./platform";

export type Catalog = {
  companyMembers: CompanyMember[];
  teamRequests: TeamRequest[];
  companies: Company[];
  jobs: Vacancy[];
  activeCompanyId: string | null;
  viewerId: string | null;
  history: Platform["history"];
};
export const emptyCatalog: Catalog = { companyMembers: [], teamRequests: [], companies: [], jobs: [], activeCompanyId: null, viewerId: null, history: [] };
