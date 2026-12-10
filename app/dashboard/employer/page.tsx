import type { Metadata } from "next";
import { Suspense } from "react";
import { Overview } from "@/components/platform/overview";
export const metadata: Metadata = { title: "Кабинет работодателя" };
export default function Page() { return <Suspense fallback={<p role="status" className="p-8">Загрузка…</p>}><Overview area="employer" /></Suspense>; }

// This workspace waits for the signed-in account and its server catalog.
export const instant = false;
