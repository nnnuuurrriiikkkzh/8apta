"use client";
import { useRef, useState } from "react";
import { useDemoSession } from "@/components/auth/demo-session";
import { changeCommunication } from "./communication-store";
import { savedImportInput } from "@/lib/saved";
import { Notice } from "./ui";
export function SavedImport(){
 const {userId,signedIn}=useDemoSession(),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");const pending=useRef(false);
 if(!signedIn)return null;
 return <details className="my-4 rounded-xl border border-line p-4 text-sm"><summary className="cursor-pointer text-muted">Сохранения из прежней версии сайта</summary><p className="mt-3 text-xs leading-6 text-muted">Можно перенести избранное и поиски этого аккаунта из браузера. Исходные данные останутся на устройстве. Недоступные вакансии будут пропущены.</p><Notice error>{error}</Notice><Notice>{notice}</Notice><button disabled={busy} className="btn btn-light mt-3" onClick={async()=>{if(pending.current)return;pending.current=true;setBusy(true);setError("");setNotice("");try{
 const favorites=JSON.parse(localStorage.getItem(`jobhub-favorites-v2:${userId}`)||"[]");
 const raw=localStorage.getItem(`jobhub-local-v4:${userId}`)||localStorage.getItem(`jobhub-local-v3:${userId}`)||localStorage.getItem(`jobhub-platform-v2:${userId}`)||"{}";
 const local=JSON.parse(raw);const searches=(local.searches||[]).map((s:{name:string;query:string})=>({name:s.name,query:s.query,alerts:true}));
 const parsed=savedImportInput.safeParse({favorites,searches});if(!parsed.success)throw new Error("Не удалось прочитать старые сохранения. Данные в браузере не изменены.");
 if(!parsed.data.favorites.length&&!parsed.data.searches.length){setNotice("Для этого аккаунта старых сохранений в браузере нет.");return;}
 const result=await changeCommunication("/api/saved/import","POST",parsed.data);setNotice(`Сохранения перенесены в аккаунт.${result.skipped?` Недоступных вакансий пропущено: ${result.skipped}.`:""}`);
 }catch(err){setError((err as Error).message);}finally{pending.current=false;setBusy(false);}}}>{busy?"Переносим…":"Перенести сохранения"}</button></details>;
}
