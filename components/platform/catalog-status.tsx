"use client";
import { usePlatform } from "./store";

export function CatalogStatus() {
  const { error, refresh } = usePlatform();
  if (!error) return null;
  return <div className="shell py-3" role="alert"><div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p>{error}</p><button type="button" className="font-semibold underline" onClick={() => void refresh()}>Повторить загрузку</button></div></div>;
}
