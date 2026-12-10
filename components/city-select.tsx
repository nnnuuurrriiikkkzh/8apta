"use client";
import { useState, type AriaAttributes } from "react";
import { CityPicker } from "./city-picker";

type Props = AriaAttributes & { id?: string; name?: string; value?: string; defaultValue?: string; onValueChange?: (city: string) => void; required?: boolean; disabled?: boolean; className?: string; placeholder?: string };
export function CitySelect({ value, defaultValue = "", onValueChange, ...props }: Props) {
  const [local, setLocal] = useState(defaultValue);
  const current = value ?? local;
  return <CityPicker {...props} value={current ? [current] : []} onChange={values => { const next = values[0] || ""; setLocal(next); onValueChange?.(next); }} />;
}
