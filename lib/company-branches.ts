import type { Company, Platform, Vacancy } from "./platform";
import { cities } from "./cities";
import { CompanyRegistrationError } from "./employer-company";

export type CompanyBranch = { id: string; name: string; city: string; address: string };
export function companyJob(company: Company, job: Vacancy) {
  return job.companyId ? job.companyId === company.id : job.company === company.name;
}
export function normalizeBranches(branches: CompanyBranch[]) {
  return branches.map(branch => ({ id: branch.id, name: branch.name.trim(), city: branch.city.trim(), address: branch.address.trim() }));
}
export function saveCompanyBranches(data: Platform, company: Company, input: CompanyBranch[]) {
  const branches = normalizeBranches(input); const ids = new Set<string>(); const locations = new Set<string>();
  for (const [index, branch] of branches.entries()) {
    if (!branch.id || ["headquarters", "legacy"].includes(branch.id) || ids.has(branch.id) || data.companies.some(other => other.id !== company.id && other.branches?.some(item => item.id === branch.id))) throw new CompanyRegistrationError("Не удалось определить филиал. Обнови страницу.");
    if (branch.name.length < 2 || branch.name.length > 100 || !cities.includes(branch.city) || branch.address.length < 3 || branch.address.length > 250) throw new CompanyRegistrationError(`Филиал ${index + 1}: укажи название от 2 символов, город из списка и адрес от 3 символов.`);
    const location = `${branch.name}|${branch.city}|${branch.address}`.toLocaleLowerCase("ru");
    if (locations.has(location)) throw new CompanyRegistrationError("Такой филиал уже добавлен. Проверь название и адрес.");
    locations.add(location); ids.add(branch.id);
  }
  const jobs = data.jobs.filter(job => companyJob(company, job));
  if (jobs.some(job => job.branchId && !ids.has(job.branchId))) throw new CompanyRegistrationError("Филиал используется в вакансиях. Сначала выбери для них другой офис или филиал.");
  company.branches = branches;
  for (const job of jobs) {
    const branch = branches.find(branch => branch.id === job.branchId);
    if (branch) Object.assign(job, { locationType: "branch", city: branch.city, branchName: branch.name, branchAddress: branch.address });
    else if (job.locationType === "headquarters") job.city = company.city;
  }
}
export function resolveJobLocation(company: Company, location: string, previous?: Vacancy) {
  if (location === "legacy" && previous && companyJob(company, previous) && !previous.locationType && !previous.branchId) {
    return { city: previous.city, locationType: undefined, branchId: undefined, branchName: undefined, branchAddress: undefined };
  }
  if (location === "headquarters") return { city: company.city, locationType: "headquarters" as const, branchId: undefined, branchName: undefined, branchAddress: undefined };
  const branch = company.branches?.find(branch => branch.id === location);
  if (!branch) throw new CompanyRegistrationError("Выбери существующий филиал этой компании. Список мог измениться.");
  return { city: branch.city, locationType: "branch" as const, branchId: branch.id, branchName: branch.name, branchAddress: branch.address };
}
