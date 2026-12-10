import type { SeekerData } from "./seeker";
import type { Response } from "./platform";

export type Recruiting = { viewerId: string; seeker: SeekerData | null; applications: Response[] };
export const emptyRecruiting: Recruiting = { viewerId: "", seeker: null, applications: [] };
