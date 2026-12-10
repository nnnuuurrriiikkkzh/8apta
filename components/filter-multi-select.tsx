"use client";

import { useId, useState } from "react";
import { Icon } from "./icon";
import { useSelectionPopover } from "./use-selection-popover";

type Props = {
  label: string;
  placeholder: string;
  options: readonly string[];
  value: string[];
  onChange: (values: string[]) => void;
};

export function FilterMultiSelect({ label, placeholder, options, value, onChange }: Props) {
  const id = useId();
  const panelId = `${id}-panel`;
  const { trigger, panel, search, open, setOpen, position, close, toggle } = useSelectionPopover();
  const [query, setQuery] = useState("");
  const selected = [...new Set(value.filter(Boolean))];
  const normalize = (text: string) => text.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
  const choices = [...new Set([...options, ...selected])].filter(option => normalize(option).includes(normalize(query)));

  function openPicker() { if (!open) setQuery(""); toggle(); }
  function choose(option: string) {
    onChange(selected.includes(option) ? selected.filter(item => item !== option) : [...selected, option]);
  }
  function chips(inPanel: boolean) {
    return selected.length > 0 && <div className={`flex flex-wrap gap-2 ${inPanel ? "max-h-24 overflow-y-auto" : "mt-3"}`} aria-label={`Выбрано: ${label}`}>
      {selected.map(option => <span key={option} className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#d9e5c5] bg-[#eef4e4] py-1 pl-2.5 pr-1 text-xs font-normal text-ink">
        <span className="min-w-0 break-words">{option}</span>
        <button type="button" aria-label={`Убрать вариант ${option}`} className="flex size-6 shrink-0 items-center justify-center rounded-md hover:bg-[#dce8c8]" onClick={() => onChange(selected.filter(item => item !== option))}><Icon name="close" className="size-3" /></button>
      </span>)}
    </div>;
  }

  return <div className="min-w-0">
    <label htmlFor={id} className="mb-3 block text-sm font-semibold">{label}</label>
    <button ref={trigger} id={id} type="button" role="combobox" aria-expanded={open} aria-controls={panelId} aria-haspopup="dialog" onClick={openPicker} onKeyDown={event => { if (!open && ["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); openPicker(); } }} className={`field flex items-center justify-between gap-3 text-left font-normal ${open ? "!border-[#8ca96b] ring-2 ring-[#e4edda]" : ""}`}>
      <span className="min-w-0 truncate">{selected.length ? `Выбрано: ${selected.length}` : placeholder}</span><Icon name="filter" className="size-4 shrink-0 text-muted" />
    </button>
    {!open && chips(false)}
    <div ref={panel} id={panelId} popover="auto" role="dialog" aria-label={`Выбор: ${label}`} onToggle={event => setOpen(event.newState === "open")} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }} style={position} className="fixed m-0 overflow-hidden rounded-2xl border border-[#dce4d3] bg-white p-0 text-ink shadow-[0_16px_60px_#183d3225]">
      <div className="flex max-h-[inherit] flex-col">
        <div className="shrink-0 border-b border-line p-4">
          <div className="mb-2 flex items-center justify-between gap-3"><p className="text-sm font-semibold">{label}</p><button type="button" aria-label="Закрыть выбор" className="rounded p-1.5 hover:bg-paper" onClick={close}><Icon name="close" className="size-4" /></button></div>
          <p className="mb-3 text-xs text-muted">Можно отметить несколько вариантов.</p>
          <input ref={search} type="search" aria-label={`Поиск: ${label}`} placeholder="Поиск по списку" className="field !py-2.5 text-sm" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
          {choices.map(option => <label key={option} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-normal transition-colors hover:bg-[#f0f5e8] ${selected.includes(option) ? "bg-[#edf4e1] text-ink" : "text-[#526457]"}`}><input type="checkbox" checked={selected.includes(option)} onChange={() => choose(option)} className="size-4 shrink-0 accent-ink" /><span className="min-w-0 break-words">{option}</span></label>)}
          {!choices.length && <p className="px-3 py-6 text-center text-sm text-muted">Ничего не найдено. Попробуй другое название.</p>}
        </div>
        <div className="shrink-0 border-t border-line bg-[#fafbf7] p-4">
          <p className="mb-2 text-xs text-muted" aria-live="polite">{selected.length ? `Выбрано: ${selected.length}` : "Все варианты"}</p>
          {chips(true)}
          <div className="mt-3 flex items-center justify-between gap-3"><button type="button" disabled={!selected.length} onClick={() => onChange([])} className="text-xs text-muted underline">Очистить все</button><button type="button" onClick={close} className="btn btn-primary !min-h-0 !px-4 !py-2 text-xs">Готово</button></div>
        </div>
      </div>
    </div>
  </div>;
}
