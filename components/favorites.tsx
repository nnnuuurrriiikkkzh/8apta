"use client";
import { createContext, useContext, useRef, useState } from "react";
import { Icon } from "./icon";
import { useRequireSignIn } from "./auth/require-sign-in";
import { useDemoSession } from "./auth/demo-session";
import { changeCommunication, useCommunication } from "./platform/communication-store";
import type { SavedItems } from "@/lib/saved";
const Context=createContext<{ids:string[];availableIds:string[];ready:boolean;error:string;refresh:()=>Promise<void>;toggle:(id:string)=>Promise<void>}>({ids:[],availableIds:[],ready:false,error:"",refresh:async()=>{},toggle:async()=>{}});
export function FavoritesProvider({children}:{children:React.ReactNode}){
 const {signedIn}=useDemoSession(),remote=useCommunication<SavedItems>("/api/saved"),requireSignIn=useRequireSignIn();
 const pending=useRef(new Set<string>());
 async function toggle(id:string){if(!requireSignIn()||pending.current.has(id))return;if(!remote.data)throw new Error("Сначала дождитесь загрузки избранного или обновите страницу.");pending.current.add(id);
 try{await changeCommunication("/api/favorites","POST",{jobId:id,saved:!remote.data.ids.includes(id)});await remote.refresh();}finally{pending.current.delete(id);}}
 return <Context.Provider value={{ids:signedIn?remote.data?.ids||[]:[],availableIds:signedIn?remote.data?.availableIds||[]:[],ready:remote.ready,error:remote.error,refresh:remote.refresh,toggle}}>{children}</Context.Provider>;
}
export const useFavorites=()=>useContext(Context);
export function SaveButton({id,label=false}:{id:string;label?:boolean}){
 const {ids,toggle,ready}=useFavorites(),{signedIn}=useDemoSession(),[busy,setBusy]=useState(false),[error,setError]=useState("");const saved=ids.includes(id);
 return <span className={label?"block w-full":"relative inline-block"}><button disabled={busy||(signedIn&&!ready)} onClick={async()=>{setBusy(true);setError("");try{await toggle(id);}catch(err){setError((err as Error).message);}finally{setBusy(false);}}} aria-pressed={saved} aria-label={saved?"Убрать из избранного":"Сохранить вакансию"} title={saved?"Убрать из избранного":"Сохранить вакансию"} className={`flex items-center justify-center gap-2 rounded-lg border p-2.5 transition-colors ${saved?"border-ink/20 bg-lime/50 text-ink":"border-line bg-white text-muted hover:border-ink/40"} ${label?"w-full py-3 text-sm font-medium":""}`}><Icon name="bookmark" className={saved?"fill-current":""}/>{label&&(busy?"Сохраняем…":saved?"В избранном":"Сохранить вакансию")}</button>{error&&<span role="alert" className="absolute right-0 z-20 mt-2 block w-64 rounded-xl border border-red-200 bg-white p-3 text-xs text-red-700 shadow-lg">{error}</span>}</span>;
}
