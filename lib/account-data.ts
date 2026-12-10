import { initialPlatform, type Platform, type Role } from "./platform";
import type { SeekerData } from "./seeker";

export type AccountIdentity = { id: string; name: string; email: string; role: Role };

// Temporary local modules get a clean workspace for each real account.
// Old demo storage is deliberately not imported into a signed-in user's workspace.
export function accountPlatform(user: AccountIdentity | null): Platform {
  return {
    ...structuredClone(initialPlatform), seekerDemoVersion: 1,
    applications: [], messages: [], notifications: [], reports: [], history: [], searches: [],
    supportTickets: [], companyMembers: [], teamRequests: [], moderatorApplications: [],
    users: user ? [{ ...user, blocked: false }] : [],
    employerAccountId: user?.id, seekerAccountId: user?.id,
    employerCompanyId: null, activeCompanyIds: {},
  };
}

export function accountSeeker(user: AccountIdentity | null): SeekerData {
  return { version: 1, demoVersion: 1,
    profile: { name: user?.name || "", email: user?.email || "", title: "", phone: "", city: "", bio: "", avatar: "" },
    resumes: [],
  };
}
