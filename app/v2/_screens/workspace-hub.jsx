"use client";

/* === Рабочие экраны /v2: читают общий workspace, сессию получают из оболочки. === */
import * as React from "react";
import { useWorkspace } from "@/lib/workspace-context";
import { useApp } from "@/lib/store";
import { matchesOrderProfile } from "@/lib/order-matching";
import { DIRECTIONS, LEGACY_TO_DIRECTIONS, migrateDirectionSpecializations } from "@/lib/directions";
import { authUrl } from "./links";
import { IMG } from "../_assets";
import { Icon } from "../../_orders/icons";
import { OBJECT_TYPE_LABELS } from "@/lib/constants";
import "./workspace-hub.css";
const { useState } = React;

/* === Селекторы: участие, роли и CRM-специализации; демо не попадает в работу. === */
export const executor = u => !!u && (u.role === "designer" || u.role === "expert");
export function belongsToActor(data, order, user) {
  return !!user && (order.customerId === user.id || order.assignedDesignerId === user.id ||
    (data?.members || []).some(m => m.orderId === order.id && m.userId === user.id && ["active", "invited"].includes(m.status)) ||
    (data?.responses || []).some(r => r.orderId === order.id && r.designerId === user.id));
}
const specializations = u => migrateDirectionSpecializations(u);
const directions = u => [...new Set([...LEGACY_TO_DIRECTIONS(u.executorCategories || []), ...specializations(u).map(s => s.direction)])];
const sections = u => [...new Set([...(u.specializations || []), ...specializations(u).flatMap(s => s.sections)])];
const directionName = code => DIRECTIONS.find(d => d.code === code)?.name || code;
const date = value => {
  if (!value) return "Не указан";
  const ru = String(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const d = ru ? new Date(+ru[3], +ru[2]-1, +ru[1]) : new Date(value);
  return Number.isNaN(d.getTime()) ? "Не указан" : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
};
const statusName = { published: "Открыта", in_progress: "В работе", completed: "Завершена", draft: "Черновик", cancelled: "Отменена" };

/* === Постоянные вкладки кабинета: обе роли возвращаются к обзору одним нажатием. === */
export function WorkspaceTabs({ user, active, go }) {
  const tabs = [["home", "Обзор"], ...(user.role === "customer" ? [["reqs", "Мои проекты"], ["myresponses", "Отклики"]] : executor(user) ? [["myresponses", "Мои отклики"], ["work", "В работе"]] : []), ["msg", "Переписка"], ["notifications", "Уведомления"], ["set", "Профиль"]];
  return <nav className="wrap wh-cabinet-tabs" aria-label="Вкладки личного кабинета">{tabs.map(([id,label]) => <button key={id} className={active === id ? "on" : ""} aria-current={active === id ? "page" : undefined} onClick={() => go(id)}>{label}</button>)}</nav>;
}

/* === Отклики, работы и уведомления содержат только реальные записи пользователя. === */
export function WorkspaceActivity({ user, view, openLive }) {
  const { data, ready, error } = useWorkspace();
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (!user) return <SignIn />;
  const owned = new Set(data.orders.filter(o => !o.demo && o.customerId === user.id).map(o => o.id));
  const accessible = data.orders.filter(o => !o.demo && belongsToActor(data, o, user));
  const responses = data.responses.filter(r => data.orders.some(o => o.id === r.orderId && !o.demo) && (user.role === "customer" ? owned.has(r.orderId) : r.designerId === user.id));
  const events = data.events.filter(e => accessible.some(o => o.id === e.orderId && (o.customerId === user.id || data.members.some(m => m.orderId === o.id && m.userId === user.id && ["active","invited"].includes(m.status))))).slice().reverse();
  const title = view === "work" ? "В работе" : view === "notifications" ? "Уведомления" : user.role === "customer" ? "Отклики на мои проекты" : "Мои отклики";
  return <div className="scroll"><main className="wrap page wh"><h1>{title}</h1>{view === "work" ? <OrderList title="Активные работы" orders={accessible.filter(o => !o.archived && !["completed","cancelled"].includes(o.status) && data.members.some(m => m.orderId === o.id && m.userId === user.id && m.status === "active"))} openLive={openLive} /> : view === "notifications" ? <section className="box">{!events.length && <p>Новых событий пока нет.</p>}{events.map(e => <article className="wh-event" key={e.id}><button className="wh-name" onClick={() => openLive(e.orderId)}>{data.orders.find(o => o.id === e.orderId)?.title}</button><p>{e.text}</p><small>{date(e.createdAt)}</small></article>)}</section> : <div className="wh-grid">{!responses.length && <p>Откликов пока нет.</p>}{responses.map(r => <article className="box" key={r.id}><h2>{r.designerName}</h2><p>{r.designerCompany || "Частный специалист"}</p><p>{r.message}</p><p>Разделы: {(r.sections || []).join(", ")}</p><p>Бюджет: {r.proposedBudget || "Не указан"} · Срок: {date(r.proposedDeadline)}</p><button className="btn btn-line" onClick={() => openLive(r.orderId)}>Проект: {data.orders.find(o => o.id === r.orderId)?.title}</button></article>)}</div>}</main></div>;
}

/* === Общая оболочка: доступное состояние загрузки, ошибки базы и входа. === */
export function WorkspaceGate({ ready, error }) {
  return <div className="scroll"><div className="wrap page wh"><div className="box" role={error ? "alert" : "status"}>
    <h2>{error ? "Рабочая база недоступна" : "Загрузка рабочего кабинета…"}</h2>
    {error && <><p>{error.message || String(error)}</p><p>Разрешите IndexedDB в браузере и повторите загрузку.</p><button className="btn btn-line" onClick={() => window.location.reload()}>Повторить</button></>}
  </div></div></div>;
}
function SignIn() {
  return <div className="scroll"><div className="wrap page wh"><h1>Войдите в аккаунт</h1><a className="btn btn-acid" href={authUrl()}>Войти</a></div></div>;
}
function OrderList({ title, orders, openLive, projects = false, empty = projects ? "Пока нет проектов" : "Пока нет заявок" }) {
  return <section className="box wh-list"><h2>{title} <span className="lbl">{orders.length}</span></h2>
    {!orders.length && <p>{empty}</p>}
    {orders.map(o => <button key={o.id} className="wh-order" onClick={() => openLive(o.id)}>
      <span><span className="wh-badge">{projects ? "Название проекта" : "Рабочая заявка"}</span><b>{o.title}</b><span className="lbl">{o.region || "Регион не указан"} · {(o.sections || []).join(", ") || "Разделы не указаны"}</span></span>
      <span>{o.archived ? "В архиве" : o.paused ? "На паузе" : projects ? ({published:"Опубликован",in_progress:"В работе",completed:"Завершён",draft:"Черновик",cancelled:"Отменён"}[o.status] || o.status) : statusName[o.status] || o.status}<small>Срок: {date(o.deadline)}</small></span>
    </button>)}
  </section>;
}

/* === Проекты заказчика: только свои реальные записи, без каталога, демо и поиска. === */
export function CustomerProjects({ user, go, openLive, flash, onFlashOff }) {
  const { data, ready, error } = useWorkspace();
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (!user) return <SignIn />;
  const owned = data.orders.filter(o => !o.demo && o.customerId === user.id);
  return <div className="scroll"><main className="wrap page wh">
    <div className="page__h"><span className="lbl">Рабочий стол заказчика</span><h1>Мои проекты</h1><p>Ваши проекты, отклики исполнителей, файлы и результаты работ.</p><div className="wh-actions"><button className="btn btn-acid" onClick={() => go("new")}>Разместить заявку</button></div></div>
    {flash && <div className="box" role="status"><p>Проект «{flash}» опубликован.</p><button className="btn btn-line" onClick={onFlashOff}>Закрыть сообщение</button></div>}
    {/* Rich cards use this customer's live projects and response counts; no public search. */}
    <section aria-label="Список проектов" className="wh-projects"><h2>Список проектов <span className="lbl">{owned.length}</span></h2>{!owned.length && <div className="box"><p>У вас пока нет проектов. Создайте первый проект, чтобы подобрать исполнителей.</p></div>}{owned.map(o => {
      const image = IMG[({commercial:"hero-commercial-2.png",industrial:"hero-industrial-2.png",private:"hero-private-2.png"})[o.objectType]];
      const count = data.responses.filter(r => r.orderId === o.id).length;
      return <article className="box wh-project-card" key={o.id}><button className="wh-order wh-project-open" aria-label={"Открыть проект " + o.title} onClick={() => openLive(o.id)}><span className="wh-project-thumb">{image ? <img src={image} alt=""/> : <Icon name="building" size={42}/>}</span><span className="wh-project-body"><span className="wh-project-heading"><strong className="wh-project-name">{o.title}</strong><span className="wh-project-status">{o.archived ? "В архиве" : o.paused ? "На паузе" : ({published:"Опубликован",in_progress:"В работе",completed:"Завершён",draft:"Черновик",cancelled:"Отменён"}[o.status] || o.status)}</span></span>{o.description && <span className="wh-project-description">{o.description}</span>}<span className="wh-project-meta"><span><Icon name="pin" size={15}/>{o.region || "Регион не указан"}</span><span><Icon name="building" size={15}/>{OBJECT_TYPE_LABELS[o.objectType] || o.objectType}</span><span><Icon name="clock" size={15}/>Срок: {date(o.deadline)}</span></span><span className="wh-project-sections">{(o.sections || []).map(code => <span key={code}>{code}</span>)}</span><span className="wh-project-footer"><strong><Icon name="wallet" size={17}/>{o.budget || "Ждём предложений"}</strong><span><Icon name="comment" size={16}/>Отклики: {count}</span></span></span></button></article>;
    })}</section>
  </main></div>;
}

/* === Кабинеты: все числа из актуальных записей; заказчик и исполнитель имеют свои подборки. === */
export function WorkspaceHub({ user, go, openLive }) {
  const { data, ready, error } = useWorkspace();
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (!user) return <SignIn />;
  const real = data.orders.filter(o => !o.demo);
  const owned = real.filter(o => o.customerId === user.id);
  const memberOrders = status => real.filter(o => data.members.some(m => m.orderId === o.id && m.userId === user.id && m.status === status));
  const responded = real.filter(o => data.responses.some(r => r.orderId === o.id && r.designerId === user.id));
  const active = real.filter(o => o.status !== "completed" && !o.archived && (o.assignedDesignerId === user.id || data.members.some(m => m.orderId === o.id && m.userId === user.id && m.status === "active")));
  const specs = specializations(user);
  const recommended = real.filter(o => o.status === "published" && !o.paused && !o.archived && !belongsToActor(data, o, user) &&
    matchesOrderProfile(o, user));
  const ownedIds = new Set(owned.map(o => o.id));
  const responses = data.responses.filter(r => ownedIds.has(r.orderId));
  // Одна последняя версия на раздел: исторические сдачи не завышают счётчик проверки.
  const latest = new Map();
  data.submissions.filter(s => ownedIds.has(s.orderId)).forEach(s => {
    const key = s.orderId + ":" + s.section, previous = latest.get(key);
    if (!previous || s.version > previous.version) latest.set(key, s);
  });
  const reviewOrders = owned.filter(o => [...latest.values()].some(s => s.orderId === o.id && s.status === "submitted"));
  const isExec = executor(user);
  const counters = isExec ? [["Активные", active.length], ["Приглашения", memberOrders("invited").length], ["Мои отклики", responded.length]] : [["Мои проекты", owned.length], ["Отклики", responses.length], ["Разделы на проверке", [...latest.values()].filter(s => s.status === "submitted").length]];
  return <div className="scroll"><div className="wrap page wh">
    <div className="page__h"><span className="lbl">{isExec ? "Рабочий стол исполнителя" : "Рабочий стол заказчика"}</span><h1>{user.name}</h1>
      <div className="wh-actions">{user.role === "customer" && <button className="btn btn-acid" onClick={() => go("new")}>Разместить заявку</button>}{isExec && <button className="btn btn-line" onClick={() => go("reqs")}>Все заявки</button>}</div>
    </div>
    {isExec && <section className="wh-recommended"><OrderList title="Подходящие заявки" orders={recommended} openLive={openLive} />{!specs.some(s => s.sections.length) && <p>Уточните разделы в <button className="wh-name" onClick={() => go("set")}>своём профиле</button>, чтобы получать точную подборку.</p>}</section>}
    <div className="wh-stats">{counters.map(([label, value]) => <div className="box" key={label}><b>{value}</b><span>{label}</span></div>)}</div>
    <div className="wh-grid">{isExec ? <><OrderList title="Активные работы" orders={active} openLive={openLive} /><OrderList title="Приглашения" orders={memberOrders("invited")} openLive={openLive} /><OrderList title="Мои отклики" orders={responded} openLive={openLive} /></> : <><OrderList title="Мои проекты" orders={owned} openLive={openLive} projects /><OrderList title="Разделы на проверке" orders={reviewOrders} openLive={openLive} projects /><OrderList projects title="Проекты с откликами" orders={owned.filter(o => responses.some(r => r.orderId === o.id))} openLive={openLive} /></>}</div>
  </div></div>;
}

/* === Каталог: только безопасные зарегистрированные анкеты; демонстрации отдельной вкладкой. === */
export function WorkspaceCatalog({ user, go, openProfile, DemoPick, initialSection = "" }) {
  const { data, users, ready, error, run } = useWorkspace();
  const [demo, setDemo] = useState(false), [query, setQuery] = useState(""), [direction, setDirection] = useState(""), [section, setSection] = useState(initialSection);
  const [orderId, setOrderId] = useState(""), [selected, setSelected] = useState([]), [pending, setPending] = useState(false), [notice, setNotice] = useState(null);
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (user && user.role !== "customer") return <div className="wrap page wh"><h1>Каталог доступен заказчику</h1><button className="btn btn-line" onClick={() => go("set")}>Мой профиль</button></div>;
  const teamOrders = data.orders.filter(o => !o.demo && o.customerId === user?.id && o.scale === "team" && ["published", "in_progress"].includes(o.status) && !o.paused && !o.archived);
  const order = teamOrders.find(o => o.id === orderId);
  const occupied = data.members.filter(m => m.orderId === orderId && ["active", "invited"].includes(m.status)).flatMap(m => m.sections);
  const available = (order?.sections || []).filter(s => !occupied.includes(s));
  const validSections = selected.filter(s => available.includes(s));
  const profiles = (users || []).filter(executor).filter(u => (!query.trim() || [u.name, u.company].join(" ").toLowerCase().includes(query.trim().toLowerCase())) &&
    (!direction || directions(u).includes(direction)) && (!section.trim() || specializations(u).filter(s => !direction || s.direction === direction).some(s => s.sections.some(code => code.toLowerCase().includes(section.trim().toLowerCase())))));
  const invite = async target => {
    if (pending || !order || !validSections.length) return;
    setPending(true); setNotice(null);
    try { await run({ type: "invite", orderId: order.id, userId: target.id, sections: validSections }); setSelected([]); setNotice({ text: "Приглашение отправлено", ok: true }); }
    catch (e) { setNotice({ text: e.message || String(e), ok: false }); }
    finally { setPending(false); }
  };
  return <div className="scroll"><div className="wrap page wh"><h1>Исполнители</h1>
    <div className="wh-actions"><button className={"btn " + (!demo ? "btn-acid" : "btn-line")} onClick={() => setDemo(false)}>Зарегистрированные исполнители</button><button className={"btn " + (demo ? "btn-acid" : "btn-line")} onClick={() => setDemo(true)}>Демонстрационные анкеты</button></div>
    {demo ? <div className="wh-demo"><p className="wh-badge wh-badge--demo">Демонстрационные анкеты · не зарегистрированные пользователи</p>{DemoPick && <DemoPick go={go} />}</div> : <>
      <div className="wh-filters"><label>Имя или организация<input className="inp" value={query} onChange={e => setQuery(e.target.value)} /></label><label>Направление<select className="inp" value={direction} onChange={e => setDirection(e.target.value)}><option value="">Все направления</option>{DIRECTIONS.map(d => <option key={d.code} value={d.code}>{d.name}</option>)}</select></label><label>Раздел<input className="inp" placeholder="Например, АР" value={section} onChange={e => setSection(e.target.value)} /></label></div>
      {teamOrders.length > 0 && <section className="box"><h2>Приглашение в команду</h2><label>Мой командный проект<select className="inp" value={orderId} onChange={e => { setOrderId(e.target.value); setSelected([]); setNotice(null); }}><option value="">Выберите проект</option>{teamOrders.map(o => <option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
        {order && <fieldset><legend>Разделы для приглашения</legend><div className="wh-actions">{available.map(s => <label key={s}><input type="checkbox" checked={selected.includes(s)} onChange={e => setSelected(prev => e.target.checked ? [...prev, s] : prev.filter(x => x !== s))} /> {s}</label>)}</div>{!available.length && <p>Все разделы уже закреплены или ожидают подтверждения.</p>}</fieldset>}
      </section>}
      {notice && <p role={notice.ok ? "status" : "alert"}>{notice.text}</p>}
      <p className="lbl">Найдено анкет: {profiles.length}</p><div className="wh-grid">{profiles.map(u => <article className="box wh-profile" key={u.id}><span className="wh-badge">Зарегистрированный исполнитель</span><h2><button className="wh-name" onClick={() => openProfile(u.id)}>{u.name}</button></h2><p>{u.company || "Частный специалист"}</p><p>{directions(u).map(directionName).join(" · ") || "Направления не указаны"}</p><p>{sections(u).join(", ") || "Разделы не указаны"}</p><p>{u.region || "Работает без ограничения региона"}</p><div className="wh-actions"><button className="btn btn-line" onClick={() => openProfile(u.id)}>Профиль</button>{order && u.id !== user?.id && <button className="btn btn-acid" disabled={pending || !validSections.length} onClick={() => invite(u)}>{pending ? "Отправка…" : "Пригласить"}</button>}</div></article>)}</div>
      {!profiles.length && <p>Подходящих зарегистрированных исполнителей пока нет.</p>}
    </>}
  </div></div>;
}

/* === Профиль: выбранный userId, без подстановки чужой демонстрационной анкеты. === */
export function WorkspaceProfile({ userId, go }) {
  const { user } = useApp();
  const { users, ready, error } = useWorkspace();
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (user && user.role !== "customer" && user.id !== userId) return <div className="wrap page wh"><h1>Доступен только свой профиль</h1><button className="btn btn-line" onClick={() => go("set")}>Мой профиль</button></div>;
  const profile = (users || []).find(u => u.id === userId);
  return <div className="scroll"><div className="wrap page wh">{user?.id !== userId && <button className="btn btn-line" onClick={() => go("pick")}>Каталог исполнителей</button>}
    {!profile ? <p role="status">Анкета не найдена.</p> : <article className="box wh-profile"><span className="wh-badge">Зарегистрированный пользователь</span><h1>{profile.name}</h1><p>{profile.company || "Организация не указана"}</p><p>{profile.region || "Регион не ограничен"}</p><h2>Направления и разделы</h2>{specializations(profile).map(s => <p key={s.direction + s.objectType}><b>{directionName(s.direction)}</b> · {s.objectType === "linear_object" ? "Линейные объекты" : "Капитальные объекты"}<br />{s.sections.join(", ") || "Разделы не указаны"}</p>)}{user?.id === profile.id && <button className="btn btn-acid" onClick={() => go("set")}>Редактировать в настройках</button>}</article>}
  </div></div>;
}

/* === Переписка: только доступные actor заявки; чат и история остаются внутри LiveOrder. === */
export function WorkspaceMessages({ user, openLive }) {
  const { data, ready, error } = useWorkspace();
  if (!ready) return <WorkspaceGate ready={ready} error={error} />;
  if (!user) return <SignIn />;
  const accessible = data.orders.filter(o => !o.demo && belongsToActor(data, o, user));
  return <div className="scroll"><div className="wrap page wh"><h1>Переписка по заявкам</h1><p>Откройте заявку, чтобы перейти к её рабочему диалогу.</p><OrderList title="Доступные заявки" orders={accessible} openLive={openLive} /></div></div>;
}
