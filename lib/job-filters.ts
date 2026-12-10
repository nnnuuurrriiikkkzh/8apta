export const multiValueJobFilters = ["city", "category", "format", "experience", "employment"] as const;

export const jobFilterOptions = {
  format: ["Удалённо", "Гибрид", "В офисе"],
  experience: ["Без опыта", "1–3 года", "3–6 лет", "Более 6 лет"],
  employment: ["Полная занятость", "Частичная занятость", "Стажировка"],
} as const;

export function selectedFilterValues(params: Pick<URLSearchParams, "getAll">, key: string) {
  return [...new Set(params.getAll(key).map(value => value.trim()).filter(Boolean))];
}
