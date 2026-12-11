import type { Metadata } from "next";
import { Suspense } from "react";
import { PlatformHistory } from "@/components/admin/platform";
import { History } from "@/components/platform/reports";
import { UserAccessHistory } from "@/components/admin/users";
export const metadata: Metadata = { title: "Журнал действий" };
export default function Page() { return <Suspense fallback={<p role="status" className="p-8">Загрузка…</p>}><History accessHistory={<><PlatformHistory/><UserAccessHistory/></>} /></Suspense>; }
