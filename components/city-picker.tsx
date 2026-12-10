"use client";
import { useId, useState, type AriaAttributes } from "react";
import { cities, cityOptions, cityRegions, majorCities } from "@/lib/cities";
import { Icon } from "./icon";
import { useSelectionPopover } from "./use-selection-popover";

type Props = AriaAttributes & {
  id?: string; name?: string; value: string[]; onChange: (cities: string[]) => void;
  multiple?: boolean; required?: boolean; disabled?: boolean; className?: string; placeholder?: string;
};

export function CityPicker({ id, name, value, onChange, multiple = false, required = false, disabled = false, className = "field", placeholder = "Выбери город", ...aria }: Props) {
  const uid = useId(); const panelId = `${uid}-panel`;
  const { trigger, panel, search, open, setOpen, position, close, toggle: togglePopover } = useSelectionPopover();
  const [query, setQuery] = useState(""); const [region, setRegion] = useState(""); const [invalid, setInvalid] = useState(false);
  const selected = [...new Set(value.filter(Boolean))];
  const matches = (city: string) => city.toLocaleLowerCase("ru").replaceAll("ё", "е").includes(query.trim().toLocaleLowerCase("ru").replaceAll("ё", "е"));
  const legacy = selected.filter(city => !cities.includes(city));
  function choose(city: string) {
    setInvalid(false); onChange(multiple ? selected.includes(city) ? selected.filter(item => item !== city) : [...selected, city] : [city]);
    if (!multiple) close();
  }
  function toggle() {
    if (!open) setQuery(""); togglePopover();
  }
  function chips(inPanel: boolean) {
    return selected.length > 0 && <div className={`flex flex-wrap gap-2 ${inPanel ? "max-h-28 overflow-y-auto" : "mt-3"}`} aria-label="Выбранные города">{selected.map(city => <span key={city} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#d9e5c5] bg-[#eef4e4] py-1 pl-2.5 pr-1 text-xs font-normal text-ink"><span className="min-w-0 break-words">{city}</span><button type="button" disabled={disabled} aria-label={`Убрать город ${city}`} className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-[#dce8c8]" onClick={() => onChange(selected.filter(item => item !== city))}><Icon name="close" className="size-3" /></button></span>)}</div>;
  }
  function cityRow(city: string) {
    return <label key={city} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-normal transition-colors hover:bg-[#f0f5e8] ${selected.includes(city) ? "bg-[#edf4e1] text-ink" : "text-[#526457]"}`}><input type={multiple ? "checkbox" : "radio"} name={multiple ? undefined : `${uid}-choice`} checked={selected.includes(city)} onChange={() => choose(city)} className="size-4 shrink-0 accent-ink" /><span>{city}</span></label>;
  }
  return <div className="min-w-0">
    {multiple ? selected.map(city => name && <input key={city} type="hidden" name={name} value={city} disabled={disabled} />) : <select aria-hidden="true" tabIndex={-1} name={name} value={selected[0] || ""} required={required} disabled={disabled} className="sr-only" onChange={event => { setInvalid(false); onChange(event.target.value ? [event.target.value] : []); }} onInvalid={event => { event.preventDefault(); setInvalid(true); trigger.current?.focus(); }}><option value="" />{cityOptions(selected[0]).map(city => <option key={city}>{city}</option>)}</select>}
    <button {...aria} ref={trigger} id={id} type="button" role="combobox" disabled={disabled} aria-expanded={open} aria-controls={panelId} aria-haspopup="dialog" aria-required={required} aria-invalid={invalid || aria["aria-invalid"]} aria-describedby={[aria["aria-describedby"], invalid ? `${uid}-error` : ""].filter(Boolean).join(" ") || undefined} onClick={toggle} onKeyDown={event => { if (!open && ["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); toggle(); } }} className={`${className} flex items-center justify-between gap-3 text-left font-normal ${open ? "!border-[#8ca96b] ring-2 ring-[#e4edda]" : ""}`}><span className="min-w-0 truncate">{multiple ? selected.length ? `Города: ${selected.length}` : placeholder : selected[0] || placeholder}</span><Icon name="pin" className="size-4 shrink-0 text-muted" /></button>
    {multiple && !open && chips(false)}{invalid && <p id={`${uid}-error`} className="mt-2 text-xs text-red-800">Выбери город из списка.</p>}
    <div ref={panel} popover="auto" id={panelId} role="dialog" aria-label={multiple ? "Выбор городов" : "Выбор города"} onToggle={event => setOpen(event.newState === "open")} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }} className="fixed m-0 overflow-hidden rounded-2xl border border-[#dce4d3] bg-white p-0 text-ink shadow-[0_16px_60px_#183d3225]" style={position}>
      <div className="flex max-h-[inherit] flex-col"><div className="border-b border-line p-4"><div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm font-semibold">{multiple ? "Где ищешь работу?" : "Выбери город"}</p><button type="button" aria-label="Закрыть выбор городов" className="rounded p-1.5 hover:bg-paper" onClick={close}><Icon name="close" className="size-4" /></button></div><input ref={search} type="search" aria-label="Поиск города" placeholder="Название города" className="field !py-2.5 text-sm" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} /></div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          {majorCities.some(matches) && <section className="mb-3"><h3 className="px-3 pb-2 text-[11px] font-semibold tracking-wide text-muted uppercase">Главные города</h3>{majorCities.filter(matches).map(cityRow)}</section>}
          {cityRegions.filter(group => group.cities.some(matches)).map(group => <section key={group.id} className="border-t border-line"><button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left text-sm font-medium" aria-expanded={Boolean(query.trim()) || region === group.id} onClick={() => setRegion(region === group.id ? "" : group.id)}><span>{group.name}</span><span className="text-xs text-muted">{group.cities.filter(matches).length} {region === group.id || query.trim() ? "−" : "+"}</span></button>{(region === group.id || query.trim()) && <div className="pb-2">{group.cities.filter(matches).map(cityRow)}</div>}</section>)}
          {legacy.filter(matches).map(cityRow)}{![...cities, ...legacy].some(matches) && <p className="px-3 py-6 text-center text-sm text-muted">Город не найден. Попробуй другое название.</p>}
        </div>
        <div className="border-t border-line bg-[#fafbf7] p-4">{multiple && <><p className="mb-2 text-xs text-muted">Выбрано городов: {selected.length || "все"}</p>{chips(true)}</>}<div className={`flex items-center justify-between gap-3 ${multiple ? "mt-3" : ""}`}>{(!required || multiple) && <button type="button" className="text-xs text-muted underline" disabled={!selected.length} onClick={() => { onChange([]); if (!multiple) close(); }}>{multiple ? "Очистить все" : "Любой город"}</button>}<button type="button" onClick={close} className="btn btn-primary ml-auto !min-h-0 !px-4 !py-2 text-xs">Готово</button></div></div>
      </div>
    </div>
  </div>;
}
