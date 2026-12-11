"use client";
import { employerCompany } from "@/lib/employer-company";
import { CompanyLink } from "@/components/company-link";
import { useState } from "react";
import { audit } from "@/lib/platform";
import { usePlatform } from "./store";
import { Badge, Heading, Modal, Notice, Panel } from "./ui";

export { Users } from "@/components/admin/users";

export function Roles() {
 const rows:[string,boolean[]][]=[["Просмотр вакансий",[true,true,true,true,true]],["Резюме и отклики",[false,true,false,false,false]],["Управление своей компанией",[false,false,true,false,false]],["Модерация контента",[false,false,false,true,true]],["Назначение ролей",[false,false,false,false,true]]];
 return <><Heading title="Роли и доступ" text="Серверные права доступа. Для назначения роли конкретному пользователю открой раздел «Пользователи»."/><Panel><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><caption className="sr-only">Матрица прав доступа</caption><thead><tr>{["Возможность","Гость","Соискатель","Работодатель","Модератор","Админ"].map(x=><th key={x} className="border-b border-line p-3 font-semibold">{x}</th>)}</tr></thead><tbody>{rows.map(([name,flags])=><tr key={name}><th scope="row" className="border-b border-line p-3 font-normal">{name}</th>{flags.map((value,i)=><td key={i} className="border-b border-line p-3">{value?"Да":"—"}</td>)}</tr>)}</tbody></table></div><p className="mt-5 text-xs leading-6 text-muted">Права проверяются на сервере при каждом запросе. Роли команды компании назначаются отдельно и не дают доступа к админке сайта. Приватные резюме и отклики доступны соискателю и уполномоченным сотрудникам компании.</p></Panel></>;
}

export { ManagedCategories as Categories } from "@/components/admin/platform";

export function Subscriptions() {
 const {data,update}=usePlatform();const [selected,setSelected]=useState<"Free"|"Premium"|null>(null);const [error,setError]=useState("");
 return <><Heading title="Тарифы и подписки" text="Демонстрация выбора тарифа. Цены учебные, списаний и платёжной интеграции нет."/><div className="grid gap-5 md:grid-cols-2">{(["Free","Premium"] as const).map(plan=><Panel key={plan} className={plan==="Premium"?"border-[#a6bf76] bg-[#f4f8ed]":""}><div className="flex justify-between gap-3"><h2 className="text-2xl font-semibold">{plan}</h2>{data.subscription===plan&&<Badge tone="green">Текущий тариф</Badge>}</div><p className="mt-5 text-4xl font-semibold">{plan==="Free"?"0":"14 900"}<span className="text-sm font-normal text-muted"> ₸ / месяц</span></p><ul className="my-7 space-y-3 text-sm">{(plan==="Free"?["Базовые публикации","Просмотр откликов","Чат с кандидатами"]:["Расширенные публикации","Приоритетное размещение","Расширенная аналитика","Поддержка команды"]).map(x=><li key={x}>✓ {x}</li>)}</ul><button disabled={data.subscription===plan} className="btn btn-primary w-full" onClick={()=>setSelected(plan)}>{data.subscription===plan?"Подключён":`Выбрать ${plan}`}</button></Panel>)}</div><Panel className="mt-6"><h2 className="font-semibold">Подписка компании</h2><p className="mt-3 text-sm text-muted">{employerCompany(data)?<CompanyLink id={employerCompany(data)!.id}/>:"Компания работодателя не зарегистрирована"} · {data.subscription} · демонстрационный режим</p><p className="mt-2 text-xs leading-6 text-muted">Ограничения тарифов показаны для презентации UI. Реального биллинга, списаний и продления нет.</p></Panel>{selected&&<Modal title={`Перейти на ${selected}?`} onClose={()=>setSelected(null)}><p className="text-sm leading-6 text-muted">Изменится только выбранный тариф в интерфейсе. Банковская карта не требуется.</p><Notice error>{error}</Notice><div className="mt-6 flex gap-3"><button className="btn btn-primary" onClick={()=>{const failure=update(d=>{d.subscription=selected;audit(d,`Демотариф изменён на ${selected}`,"Администратор");});setError(failure||"");if(!failure)setSelected(null);}}>Подтвердить выбор</button><button className="btn btn-light" onClick={()=>setSelected(null)}>Отмена</button></div></Modal>}</>;
}
