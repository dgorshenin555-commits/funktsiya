"use client";

// === Связи экрана: сессия из store, рабочие данные и команды из workspace ===
import * as React from "react";
import { SCREENS } from "./registry";
import { authUrl } from "./links";
import { useApp } from "@/lib/store";
import { useWorkspace } from "@/lib/workspace-context";
import { OBJECT_TYPE_LABELS, STAGE_LABELS, SCALE_LABELS } from "@/lib/constants";
import { DIRECTIONS, getDirectionSections } from "@/lib/directions";
import "./workflow.css";
const { useState } = React;

// === Отображение дат и выбор разделов: в команды уходят только выбранные коды ===
const STATUS = {draft:"Черновик",published:"Опубликована",in_progress:"В работе",completed:"Завершена",cancelled:"Отменена"};
const MEMBER = {invited:"Ожидает согласия",active:"Участвует",declined:"Отказался",removed:"Исключён"};
const REVIEW = {submitted:"На проверке",revision:"На доработке",accepted:"Принято"};
const FIELDS = {title:"Название",description:"Описание",objectType:"Тип объекта",region:"Регион",stage:"Стадия",direction:"Направление",sections:"Разделы",scale:"Состав команды",budget:"Бюджет",deadline:"Срок",requirements:"Требования",contactName:"Контактное лицо"};
const MATERIAL = ["description","objectType","stage","direction","sections","scale","budget","deadline","requirements"];
const date = value => {
  if (!value) return "Не указан";
  const ru = String(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const d = ru ? new Date(+ru[3], +ru[2]-1, +ru[1]) : new Date(value);
  return Number.isNaN(d.getTime()) ? "Дата не распознана" : new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"}).format(d);
};
const inputDate = value => value ? date(value) : "";
function parseDate(value) {
  if (!value.trim()) return "";
  const m = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) throw new Error("Введите срок в формате ДД.ММ.ГГГГ");
  const d = new Date(+m[3], +m[2]-1, +m[1]);
  if (d.getDate() !== +m[1] || d.getMonth() !== +m[2]-1 || d.getFullYear() !== +m[3]) throw new Error("Проверьте дату срока");
  return `${m[3]}-${m[2]}-${m[1]}`;
}
function Sections({ options, value, onChange, disabled = false }) {
  return <div className="wf-checks">{options.map(s => <label key={s}><input type="checkbox" checked={value.includes(s)} disabled={disabled} onChange={e => onChange(e.target.checked ? [...value,s] : value.filter(v => v !== s))}/><span>{s}</span></label>)}</div>;
}
function Field({ label, children }) { return children?.type === Sections ? <div className="wf-field" role="group" aria-label={label}><span>{label}</span>{children}</div> : <label className="wf-field"><span>{label}</span>{children}</label>; }

// === Редактор условий: точечный patch и согласование существенных изменений ===
function Editor({ order, assigned, busy, execute, close }) {
  const [form,setForm] = useState(() => Object.fromEntries(Object.keys(FIELDS).map(k => [k,k === "deadline" ? inputDate(order[k]) : order[k] ?? (k === "sections" ? [] : "")])));
  const [reason,setReason] = useState("");
  const [error,setError] = useState("");
  const options = (getDirectionSections(form.direction || (form.stage === "RD" ? "rd" : "pd"), form.objectType === "linear" ? "linear_object" : "capital_building") || []).map(s => s.code || s.number);
  const set = (key,value) => setForm(f => ({...f,[key]:value,...(["direction","objectType","stage"].includes(key) ? {sections:[]} : {})}));
  const save = async e => {
    e.preventDefault(); setError("");
    try {
      if (!form.title.trim() || !form.sections.length) throw new Error("Укажите название и хотя бы один раздел");
      if (form.sections.some(s => !options.includes(s))) throw new Error("Выберите разделы из справочника");
      const patch = {};
      for (const key of Object.keys(FIELDS)) {
        if (key === "deadline" && form[key] === inputDate(order.deadline)) continue;
        const value = key === "deadline" ? parseDate(form[key]) : form[key];
        if (JSON.stringify(value) !== JSON.stringify(order[key] ?? (key === "sections" ? [] : ""))) patch[key] = value;
      }
      if (!Object.keys(patch).length) throw new Error("Условия не изменены");
      const proposal = assigned && Object.keys(patch).some(k => MATERIAL.includes(k));
      if (proposal && (order.paused || order.status === "draft")) throw new Error("Согласование доступно после публикации и возобновления заявки. Название, регион и контакт можно изменить сейчас.");
      if (proposal && !reason.trim()) throw new Error("Укажите причину изменения условий");
      if (await execute({type:proposal ? "proposeChange" : "editOrder",orderId:order.id,patch,reason:reason.trim()},proposal ? "Изменения направлены на согласование" : "Условия сохранены")) close();
    } catch (err) { setError(err.message); }
  };
  return <form className="wf-card wf-editor" onSubmit={save}><h2>Редактирование условий</h2><p>Без согласования меняются только название, регион и контакт. Описание и остальные существенные условия после приглашения или назначения участников требуют согласования. Принятые результаты не переписываются.</p>
    <div className="wf-formgrid">{Object.entries(FIELDS).filter(([k]) => k !== "sections").map(([k,label]) => <Field label={label} key={k}>{k === "objectType" || k === "stage" || k === "scale" || k === "direction" ? <select value={form[k]} onChange={e => set(k,e.target.value)}><option value="">Выберите</option>{Object.entries(k === "objectType" ? OBJECT_TYPE_LABELS : k === "stage" ? STAGE_LABELS : k === "scale" ? SCALE_LABELS : Object.fromEntries(DIRECTIONS.map(d => [d.code,d.name]))).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select> : ["description","requirements"].includes(k) ? <textarea rows={3} value={form[k]} onChange={e => set(k,e.target.value)}/> : <input value={form[k]} aria-label={k === "deadline" ? "Срок ДД.ММ.ГГГГ" : label} onChange={e => set(k,e.target.value)}/>}</Field>)}</div>
    <Field label="Разделы"><Sections options={options} value={form.sections} onChange={v => set("sections",v)}/></Field>
    <Field label="Причина изменения"><textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}/></Field>{error && <p role="alert" className="wf-error">{error}</p>}
    <div className="wf-actions"><button disabled={busy}>Сохранить / направить на согласование</button><button type="button" className="wf-secondary" onClick={close}>Закрыть</button></div>
  </form>;
}

// === Персональные условия: меняем только бюджет/срок с согласия участника ===
function MemberConditions({ member, orderId, busy, execute }) {
  const [budget,setBudget] = useState(member.budget || "");
  const [deadline,setDeadline] = useState(inputDate(member.deadline));
  const [reason,setReason] = useState("");
  const [error,setError] = useState("");
  const save = async e => {
    e.preventDefault(); setError("");
    try {
      if (!reason.trim()) throw new Error("Укажите причину изменения условий участника");
      const patch = {};
      if (budget.trim() !== (member.budget || "").trim()) patch.budget = budget.trim();
      if (deadline !== inputDate(member.deadline)) patch.deadline = parseDate(deadline);
      if (!Object.keys(patch).length) throw new Error("Условия участника не изменены");
      if (await execute({type:"proposeChange",orderId,memberId:member.id,patch,reason:reason.trim()},"Изменение условий направлено участнику на согласование")) setReason("");
    } catch (err) { setError(err.message); }
  };
  return <details><summary>Изменить условия участника</summary><form className="wf-stack" onSubmit={save}>
    <Field label="Бюджет участника"><input value={budget} onChange={e => setBudget(e.target.value)}/></Field>
    <Field label="Срок участника, ДД.ММ.ГГГГ"><input value={deadline} onChange={e => setDeadline(e.target.value)}/></Field>
    <Field label="Причина изменения"><textarea required rows={2} value={reason} onChange={e => setReason(e.target.value)}/></Field>
    {error && <p role="alert" className="wf-error">{error}</p>}
    <button disabled={busy || !reason.trim()}>Направить участнику на согласование</button>
  </form></details>;
}

// === Рабочая заявка: права отображения, единый обработчик ошибок команд и файлов ===
function LiveOrder({go,orderId}) {
  const {user} = useApp();
  const {data,users = [],ready,error,run,upload,download} = useWorkspace();
  const [busy,setBusy] = useState(false), [notice,setNotice] = useState(null), [editing,setEditing] = useState(false);
  const [responseText,setResponseText] = useState(""), [responseSections,setResponseSections] = useState([]), [budget,setBudget] = useState(""), [deadline,setDeadline] = useState("");
  const [candidate,setCandidate] = useState(""), [inviteSections,setInviteSections] = useState([]), [inviteBudget,setInviteBudget] = useState(""), [inviteDeadline,setInviteDeadline] = useState("");
  const [assignments,setAssignments] = useState({}), [chat,setChat] = useState(""), [chatFiles,setChatFiles] = useState([]);
  const [section,setSection] = useState(""), [resultText,setResultText] = useState(""), [resultFiles,setResultFiles] = useState([]), [comments,setComments] = useState({});
  const [reason,setReason] = useState("");
  const execute = async (command,success) => {
    if (busy) return false;
    setBusy(true); setNotice(null);
    try { await run(command); setNotice({text:success || "Сохранено"}); return true; }
    catch (err) { setNotice({error:true,text:err.message || "Не удалось выполнить действие"}); return false; }
    finally { setBusy(false); }
  };
  const perform = async action => {
    try { await action(); } catch (err) { setNotice({error:true,text:err.message || "Не удалось выполнить действие"}); }
  };
  const uploadFiles = async (event,scope,setFiles) => {
    const files = Array.from(event.target.files || []); event.target.value = "";
    if (!files.length || busy) return;
    setBusy(true); setNotice(null);
    try {
      for (const file of files) { const saved = await upload(orderId,file,scope); if (setFiles) setFiles(ids => [...ids,saved.id]); }
      setNotice({text:"Файлы загружены"});
    } catch (err) { setNotice({error:true,text:err.message || "Не удалось загрузить файл"}); }
    finally { setBusy(false); }
  };
  if (!ready) return <div className="wf page"><p role="status">Загрузка заявки…</p>{error && <p role="alert">{String(error.message || error)}</p>}</div>;
  const o = data?.orders.find(x => x.id === orderId);
  if (!o) return <div className="wf page"><button onClick={() => go("reqs")}>← К заявкам</button><h1>Заявка не найдена</h1><p>Возможно, она удалена или ссылка устарела.</p></div>;
  const related = key => (data[key] || []).filter(x => x.orderId === o.id);
  const owner = user?.id === o.customerId;
  const members = related("members"), responses = related("responses"), submissions = related("submissions"), attachments = related("attachments");
  const mine = members.find(m => m.userId === user?.id && m.status === "active");
  const invited = members.find(m => m.userId === user?.id && m.status === "invited");
  const responded = responses.some(r => r.designerId === user?.id);
  const access = !!user && (owner || !!mine || !!invited || responded);
  const executor = !!user && ["designer","expert"].includes(user.role);
  const locked = !!o.paused || !!o.archived || ["completed","cancelled","draft"].includes(o.status);
  const sections = o.sections || [];
  const liveMembers = members.filter(m => ["active","invited"].includes(m.status));
  const availableSections = sections.filter(s => !liveMembers.some(m => m.sections.includes(s)) && !submissions.some(v => v.section === s && v.status === "accepted"));
  const canAssign = !locked && (o.scale === "team" || !liveMembers.length) && availableSections.length > 0;
  const candidates = users.filter(u => u.id !== o.customerId && ["designer","expert"].includes(u.role) && !liveMembers.some(m => m.userId === u.id));
  const assignSections = r => o.scale !== "team" ? sections : (assignments[r.id] || r.sections || sections).filter(s => availableSections.includes(s));
  const submittable = mine ? mine.sections.filter(s => { const last = submissions.filter(v => v.section === s).sort((a,b) => b.version-a.version)[0]; return !last || last.status === "revision"; }) : [];
  const canReview = !o.archived && o.status !== "cancelled";
  const canEdit = owner && !o.archived && !["completed","cancelled"].includes(o.status);
  const name = id => users.find(u => u.id === id)?.name || members.find(m => m.userId === id)?.userName || (id === o.customerId ? o.customerName : "Участник");
  const files = ids => <ul className="wf-files">{ids.map(id => {const f = attachments.find(a => a.id === id && !a.hidden); return f ? <li key={id}><button type="button" className="wf-link" onClick={() => perform(() => download(id))}>{f.name}</button> <small>{Math.ceil(f.size/1024)} КБ · {date(f.createdAt)}</small></li> : null;})}</ul>;
  const picker = (scope,setFiles,label) => <label className="wf-upload">{label}<input aria-label={label} type="file" multiple disabled={busy || (scope === "result" ? locked : o.archived)} onChange={e => uploadFiles(e,scope,setFiles)}/></label>;
  const requiredReason = async (type,extra = {}) => {
    if (!reason.trim()) {setNotice({error:true,text:"Укажите причину действия в поле управления заявкой"}); return;}
    if (await execute({type,orderId:o.id,reason:reason.trim(),...extra})) setReason("");
  };
  return <div className="scroll"><main className="wrap page wf" aria-busy={busy}>
    <button className="wf-link" onClick={() => go("reqs")}>← К заявкам</button>
    <header className="wf-heading"><span className="wf-badge">{STATUS[o.status] || o.status}{o.paused ? " · На паузе" : ""}{o.archived ? " · Архив" : ""}</span><h1>{o.title}</h1><p>{o.description}</p><small>Заказчик: {o.customerName} · Создана {date(o.createdAt)}</small></header>
    {(notice || error) && <div role={notice?.error || error ? "alert" : "status"} className={notice?.error || error ? "wf-error wf-card" : "wf-notice wf-card"}>{notice?.text || String(error.message || error)}</div>}
    <section className="wf-card"><div className="wf-row"><h2>Условия заявки</h2>{canEdit && <button disabled={busy} onClick={() => setEditing(v => !v)}>Редактировать</button>}</div><dl className="wf-spec">{[["Тип объекта",OBJECT_TYPE_LABELS[o.objectType] || o.objectType],["Регион",o.region],["Стадия",STAGE_LABELS[o.stage] || o.stage],["Направление",DIRECTIONS.find(d => d.code === (o.direction || (o.stage === "RD" ? "rd" : "pd")))?.name],["Состав",SCALE_LABELS[o.scale] || o.scale],["Бюджет",o.budget],["Срок",o.deadline ? date(o.deadline) : "По согласованию"],["Контактное лицо",o.contactName],["Требования",o.requirements]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v || "Не указано"}</dd></div>)}</dl><div className="wf-checks">{sections.map(s => <span className="wf-badge" key={s}>{s}</span>)}</div></section>
    {canEdit && editing && <Editor order={o} assigned={liveMembers.length > 0} busy={busy} execute={execute} close={() => setEditing(false)}/>}

    {/* === Команда: приглашения подтверждает получатель, назначения по разделам === */}
    <section className="wf-card"><h2>Команда и разделы</h2>{!members.length && <p>Участники ещё не назначены.</p>}{members.map(m => <article className="wf-item" key={m.id}><div className="wf-row"><b>{m.userName}</b><span className="wf-badge">{MEMBER[m.status]}</span></div><p>{m.sections.join(", ")}</p>{m.budget && <p>Бюджет: {m.budget}</p>}{m.deadline && <p>Срок: {date(m.deadline)}</p>}{m.userId === user?.id && m.status === "invited" && <div className="wf-actions"><button disabled={busy || locked} onClick={() => execute({type:"acceptInvite",memberId:m.id},"Вы приняли приглашение")}>Принять приглашение</button><button className="wf-secondary" disabled={busy || locked} onClick={() => execute({type:"declineInvite",memberId:m.id},"Вы отказались от приглашения")}>Отказаться</button></div>}{owner && ["active","invited"].includes(m.status) && !submissions.some(v => m.sections.includes(v.section) && v.status === "accepted") && !locked && <button className="wf-secondary" disabled={busy} onClick={() => requiredReason("removeMember",{memberId:m.id})}>Исключить с причиной из блока управления</button>}{owner && ["active","invited"].includes(m.status) && !locked && <MemberConditions key={JSON.stringify([m.id,m.budget,m.deadline])} member={m} orderId={o.id} busy={busy} execute={execute}/>}</article>)}
    {owner && canAssign && <details><summary>Пригласить зарегистрированного исполнителя</summary><form className="wf-stack" onSubmit={e => {e.preventDefault(); perform(async () => {const due = parseDate(inviteDeadline); if (await execute({type:"invite",orderId:o.id,userId:candidate,sections:o.scale === "team" ? inviteSections.filter(s => availableSections.includes(s)) : sections,...(inviteBudget ? {budget:inviteBudget} : {}),...(due ? {deadline:due} : {})},"Приглашение отправлено. Ожидаем согласия участника.")) {setCandidate("");setInviteSections([]);}});}}><p>Разделы резервируются при приглашении. Работа доступна после согласия получателя.</p><Field label="Исполнитель"><select required value={candidate} onChange={e => setCandidate(e.target.value)}><option value="">Выберите исполнителя</option>{candidates.map(u => <option key={u.id} value={u.id}>{u.name}{u.company ? ` · ${u.company}` : ""}</option>)}</select></Field>{!candidates.length && <p>Других зарегистрированных исполнителей пока нет.</p>}<Field label="Разделы участника"><Sections options={availableSections} value={o.scale === "team" ? inviteSections : sections} onChange={setInviteSections} disabled={o.scale !== "team"}/></Field><Field label="Бюджет участника"><input value={inviteBudget} onChange={e => setInviteBudget(e.target.value)}/></Field><Field label="Срок участника, ДД.ММ.ГГГГ"><input value={inviteDeadline} onChange={e => setInviteDeadline(e.target.value)}/></Field><button disabled={busy || !candidate || (o.scale === "team" && !inviteSections.some(s => availableSections.includes(s)))}>Отправить приглашение</button></form></details>}
    </section>

    {/* === Отклики: все категории исполнителя, выбор разделов заказчиком === */}
    <section className="wf-card"><h2>Отклики · {responses.length}</h2>{responses.filter(r => owner || r.designerId === user?.id).map(r => <article className="wf-item" key={r.id}><b>{r.designerName}</b><small> · {date(r.createdAt)}</small><p>{r.message}</p><p>{(r.sections || []).join(", ")}{r.proposedBudget ? ` · ${r.proposedBudget}` : ""}{r.proposedDeadline ? ` · до ${date(r.proposedDeadline)}` : ""}</p>{owner && canAssign && !liveMembers.some(m => m.userId === r.designerId) && <><Sections options={availableSections} disabled={o.scale !== "team"} value={assignSections(r)} onChange={v => setAssignments(a => ({...a,[r.id]:v}))}/><button disabled={busy || !assignSections(r).length} onClick={() => execute({type:"assignResponse",responseId:r.id,sections:assignSections(r)},o.scale === "team" ? "Приглашение отправлено исполнителю" : "Исполнитель назначен по собственному отклику")}>{o.scale === "team" ? "Пригласить на разделы" : "Назначить исполнителя"}</button><p className="wf-muted">{o.scale === "team" ? "Получатель должен принять приглашение." : "Для одного исполнителя собственный отклик считается согласием: назначение сразу активно."}</p></>}</article>)}
    {!owner && !locked && (o.status === "published" || o.scale === "team") && !responded && !mine && !invited && (user ? executor ? <form className="wf-stack" onSubmit={e => {e.preventDefault();perform(async () => {const due = parseDate(deadline);if (await execute({type:"respond",orderId:o.id,message:responseText.trim(),sections:o.scale === "team" ? responseSections : sections,...(budget ? {budget} : {}),...(due ? {deadline:due} : {})},"Отклик отправлен")) setResponseText("");});}}><h3>Предложить участие</h3><Field label="Предложение"><textarea required rows={3} value={responseText} onChange={e => setResponseText(e.target.value)}/></Field><Field label="Разделы">{o.scale === "team" ? <Sections options={sections} value={responseSections} onChange={setResponseSections}/> : <span>Все разделы заявки: {sections.join(", ")}</span>}</Field><Field label="Предлагаемый бюджет"><input value={budget} onChange={e => setBudget(e.target.value)}/></Field><Field label="Предлагаемый срок, ДД.ММ.ГГГГ"><input value={deadline} onChange={e => setDeadline(e.target.value)}/></Field><button disabled={busy || !responseText.trim() || (o.scale === "team" && !responseSections.length)}>Отправить отклик</button></form> : <p>Для отклика нужен профиль исполнителя любой категории.</p> : <a href={authUrl()}>Войти, чтобы откликнуться</a>)}{responded && !owner && <p>Ваш отклик отправлен. Вам доступны исходные файлы и общая переписка.</p>}
    </section>

    {/* === Приватные исходники и общая переписка участников/откликнувшихся === */}
    {access ? <><section className="wf-card"><h2>Исходные файлы</h2>{files(attachments.filter(f => f.scope === "source" && !f.hidden).map(f => f.id))}{!attachments.some(f => f.scope === "source" && !f.hidden) && <p>Исходные файлы ещё не добавлены.</p>}{owner && !o.archived && picker("source",null,"Добавить исходные файлы")}</section>
    <section className="wf-card"><h2>Общая переписка</h2><p className="wf-muted">Сообщения видны заказчику, приглашённым, участникам и исполнителям, отправившим отклик.</p>{related("messages").map(m => <article className="wf-item" key={m.id}><b>{m.authorName}</b><small> · {date(m.createdAt)}</small><p>{m.text}</p>{files(m.attachmentIds || [])}</article>)}{!related("messages").length && <p>Сообщений пока нет.</p>}{!o.archived && <form className="wf-stack" onSubmit={async e => {e.preventDefault();if (await execute({type:"message",orderId:o.id,text:chat.trim(),attachmentIds:chatFiles},"Сообщение отправлено")) {setChat("");setChatFiles([]);}}}><Field label="Сообщение"><textarea rows={3} value={chat} onChange={e => setChat(e.target.value)}/></Field>{picker("message",setChatFiles,"Прикрепить файлы к сообщению")}{files(chatFiles)}<button disabled={busy || (!chat.trim() && !chatFiles.length)}>Отправить сообщение</button></form>}</section></> : <section className="wf-card"><p>Исходники и переписка доступны после отклика или приглашения в команду.</p></section>}

    {/* === Сдачи по разделам: все версии сохранены, принятая версия защищена === */}
    {access && <section className="wf-card"><h2>Результаты по разделам</h2>{[...new Set([...sections,...submissions.map(v => v.section)])].map(s => {const history = submissions.filter(v => v.section === s).sort((a,b) => b.version-a.version);return <div className="wf-section" key={s}><h3>{s} <span className="wf-badge">{history.length ? REVIEW[history[0].status] : "Ожидает сдачи"}</span></h3>{history.map(v => <article className="wf-item" key={v.id}><b>Версия {v.version} · {REVIEW[v.status]}</b><small> · {name(v.authorId)} · {date(v.createdAt)}</small><p>{v.text}</p>{files(v.attachmentIds || [])}{v.reviewComment && <blockquote>Комментарий заказчика: {v.reviewComment}</blockquote>}{owner && v.id === history[0].id && v.status === "submitted" && canReview && <div className="wf-stack"><Field label={`Комментарий к версии ${v.version} раздела ${s}`}><textarea value={comments[v.id] || ""} onChange={e => setComments(c => ({...c,[v.id]:e.target.value}))}/></Field><div className="wf-actions"><button disabled={busy} onClick={() => execute({type:"review",orderId:o.id,submissionId:v.id,decision:"accept",comment:comments[v.id] || ""},"Раздел принят")}>Принять раздел</button><button className="wf-secondary" disabled={busy || !comments[v.id]?.trim()} onClick={() => execute({type:"review",orderId:o.id,submissionId:v.id,decision:"revision",comment:comments[v.id].trim()},"Возвращено на доработку")}>Вернуть с замечаниями</button></div></div>}</article>)}</div>;})}
    {mine && !locked && submittable.length > 0 && <form className="wf-stack" onSubmit={async e => {e.preventDefault();if (await execute({type:"submit",orderId:o.id,section,text:resultText.trim(),attachmentIds:resultFiles},"Версия отправлена на проверку")) {setResultText("");setResultFiles([]);}}}><h3>Сдать результат</h3><Field label="Назначенный вам раздел"><select required value={section} onChange={e => {setSection(e.target.value);setResultFiles([]);}}><option value="">Выберите раздел</option>{submittable.map(s => <option key={s}>{s}</option>)}</select></Field><Field label="Описание версии"><textarea required value={resultText} onChange={e => setResultText(e.target.value)} rows={3}/></Field>{picker("result",setResultFiles,"Загрузить файлы результата")}{files(resultFiles)}<p className="wf-muted">После отправки дождитесь проверки. После возврата можно сдавать новые версии без ограничения. Принятый раздел повторно не сдаётся.</p><button disabled={busy || !section || !resultText.trim() || !resultFiles.length || !submittable.includes(section)}>Сдать раздел с файлами</button></form>}</section>}

    {/* === Матрица согласования и жизненный цикл; окончательная авторизация в движке === */}
    {access && <section className="wf-card"><h2>Изменения и согласования</h2>{!related("changes").length && <p>Предложений об изменениях пока нет.</p>}{related("changes").map(c => <article className="wf-item" key={c.id}><b>{c.status === "pending" ? "На согласовании" : c.status === "accepted" ? "Согласовано" : "Отклонено"}</b><small> · {date(c.createdAt)}</small><p>Причина: {c.reason}</p><dl>{Object.entries(c.patch).map(([k,v]) => <div key={k}><dt>{FIELDS[k] || k}</dt><dd>{k === "deadline" ? date(v) : Array.isArray(v) ? v.join(", ") : String(v)}</dd></div>)}</dl><ul>{c.requiredApprovers.map(id => <li key={id}>{name(id)} — {c.approvedBy.includes(id) ? "Согласовано" : c.status === "rejected" ? "Согласование закрыто" : "Ожидается голос"}</li>)}</ul>{c.status === "pending" && !locked && c.requiredApprovers.includes(user?.id) && !c.approvedBy.includes(user?.id) && <div className="wf-actions"><button disabled={busy} onClick={() => execute({type:"voteChange",changeId:c.id,accept:true},"Ваше согласие записано")}>Согласовать</button><button className="wf-secondary" disabled={busy} onClick={() => execute({type:"voteChange",changeId:c.id,accept:false},"Изменение отклонено")}>Отклонить</button></div>}</article>)}</section>}
    {owner && <section className="wf-card"><h2>Управление заявкой</h2><Field label="Причина паузы, отмены или исключения участника"><textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}/></Field><div className="wf-actions">{!o.archived && !["completed","cancelled"].includes(o.status) && <>{o.paused ? <button disabled={busy} onClick={() => execute({type:"resumeOrder",orderId:o.id},"Работа возобновлена")}>Возобновить</button> : o.status !== "draft" && <button disabled={busy} onClick={() => requiredReason("pauseOrder")}>Приостановить</button>}<button className="wf-secondary" disabled={busy} onClick={() => requiredReason("cancelOrder")}>Отменить с причиной</button></>}{!o.archived && ["completed","cancelled"].includes(o.status) && <button disabled={busy} onClick={() => execute({type:"archiveOrder",orderId:o.id},"Заявка в архиве")}>В архив</button>}{o.status === "draft" && !responses.length && !members.length && <button className="wf-secondary" disabled={busy} onClick={async () => {if (await execute({type:"deleteDraft",orderId:o.id},"Черновик удалён")) go("reqs");}}>Удалить черновик</button>}</div></section>}
    {access && <section className="wf-card"><h2>История действий</h2><ol className="wf-history">{related("events").map(e => <li key={e.id}><small>{date(e.createdAt)} · {e.actorName}</small><p>{e.text}</p></li>)}</ol>{!related("events").length && <p>Действий пока нет.</p>}</section>}
  </main></div>;
}
Object.assign(SCREENS,{LiveOrder});
