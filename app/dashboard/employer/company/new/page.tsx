import { CompanyProfile } from "@/components/platform/company-profile";
export const metadata = { title: "Добавить компанию" };
export default function Page() { return <CompanyProfile createNew />; }

// This workspace waits for the signed-in account and its server catalog.
export const instant = false;
