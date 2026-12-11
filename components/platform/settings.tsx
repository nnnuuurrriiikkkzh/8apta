"use client";
import Link from "next/link";
import { NotificationPreferences } from "./communication";
import { PasswordSettings } from "@/components/auth/account-security";
import { useState } from "react";
import { PlatformSettings } from "@/components/admin/platform";
import { useDemoSession } from "@/components/auth/demo-session";
import { Heading, Modal, Notice, Panel } from "./ui";

export function Settings({admin=false}:{admin?:boolean}) {
 const {signedIn,signOut}=useDemoSession();const [error,setError]=useState("");const [logout,setLogout]=useState(false);
 if(admin)return <PlatformSettings/>;
 return <><Heading title="Мои настройки" text="Уведомления и управление входом."/><Notice error>{error}</Notice><div className="space-y-5"><NotificationPreferences/><PasswordSettings/><Panel><h2 className="text-xl font-semibold">Текущий сеанс</h2><p className="my-4 text-sm text-muted">Этот браузер · {signedIn?"Вход активен":"Вход не выполнен"}</p>{signedIn?<button className="btn btn-light" onClick={()=>setLogout(true)}>Завершить сеанс</button>:<Link href="/login" className="btn btn-primary">Войти</Link>}<p className="mt-4 text-xs leading-6 text-muted">После выхода компании, вакансии, резюме и отклики останутся в аккаунте. При смене пароля остальные сеансы завершаются.</p></Panel></div>{logout&&<Modal title="Выйти из аккаунта?" onClose={()=>setLogout(false)}><p className="text-sm text-muted">Будет завершён вход в этом браузере.</p><div className="mt-6 flex gap-3"><button className="btn btn-primary" onClick={async()=>{if(await signOut()){window.location.replace("/");}else{setError("Не удалось завершить сеанс. Попробуйте снова.");setLogout(false);}}}>Выйти</button><button className="btn btn-light" onClick={()=>setLogout(false)}>Отмена</button></div></Modal>}</>;
}
