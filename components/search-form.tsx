"use client";
import { useState } from "react";
import { Icon } from "./icon";
import { CityPicker } from "./city-picker";
export function SearchForm({ query = "", cities, onCitiesChange, filters = [] }: { query?: string; cities?: string[]; onCitiesChange?: (cities: string[]) => void; filters?: [string, string][] }) {
  const [localCities, setLocalCities] = useState<string[]>([]);
  return <form action="/jobs" method="get" role="search" className="rounded-2xl border border-line bg-white p-3 shadow-[0_8px_25px_#183d3205]">
    {filters.filter(([key]) => key !== "city").map(([key, value]) => <input key={`${key}-${value}`} type="hidden" name={key} value={value} />)}
    <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(190px,260px)_auto]">
      <label className="flex min-h-12 min-w-0 items-center gap-3 px-3 py-3"><Icon name="search" className="shrink-0 text-muted" /><input key={query} name="q" defaultValue={query} aria-label="Должность, навык или компания" placeholder="Должность, навык или компания" className="w-full min-w-0 bg-transparent text-sm outline-none" /></label>
      <CityPicker multiple name="city" value={cities ?? localCities} onChange={onCitiesChange ?? setLocalCities} aria-label="Города поиска" placeholder="Все города" className="field min-h-12 !bg-[#f6f8f2]" />
      <button className="btn btn-primary min-h-12">Найти <Icon name="arrow" className="size-4" /></button>
    </div>
  </form>;
}
