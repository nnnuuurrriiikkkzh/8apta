import { defaultSiteSettings, type SiteSettingsValue } from "./platform-config";
import type { CompanyMember, TeamRequest } from "./company-team";
import type { Company, Platform, Vacancy } from "./platform";

export type Catalog = {
  settings: SiteSettingsValue;
  categories: string[];
  companyMembers: CompanyMember[];
  teamRequests: TeamRequest[];
  companies: Company[];
  jobs: Vacancy[];
  activeCompanyId: string | null;
  viewerId: string | null;
  history: Platform["history"];
};
export const emptyCatalog: Catalog = { settings: defaultSiteSettings, categories: [], companyMembers: [], teamRequests: [], companies: [], jobs: [], activeCompanyId: null, viewerId: null, history: [] };
