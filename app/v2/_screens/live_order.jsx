"use client";

// === Связи экрана: сессия из store, рабочие данные и команды из workspace ===
import * as React from "react";
import { SCREENS } from "./registry";
import { authUrl } from "./links";
import { IMG } from "../_assets";
import { Icon } from "../../_orders/icons";
import { useApp } from "@/lib/store";
import { useWorkspace } from "@/lib/workspace-context";
import { OBJECT_TYPE_LABELS, STAGE_LABELS, SCALE_LABELS } from "@/lib/constants";
import { DIRECTIONS, getDirectionSections, migrateDirectionSpecializations } from "@/lib/directions";
import "./workflow.css";
const { useState, useEffect, useRef } = React;

// === Отображение дат и выбор разделов: в команды уходят только выбранные коды ===
const STATUS = {draft:"Черновик",published:"Опубликована",in_progress:"В работе",completed:"Завершена",cancelled:"Отменена"};
const MEMBER = {invited:"Ожидает согласия",active:"Участвует",declined:"Отказался",removed:"Исключён"};
const REVIEW = {submitted:"На проверке",revision:"На доработке",accepted:"Принято"};
const FIELDS = {title:"Название проекта",description:"Описание проекта",objectType:"Тип объекта",region:"Регион",stage:"Стадия",direction:"Направление",sections:"Разделы",scale:"Состав команды",budget:"Бюджет",deadline:"Срок",requirements:"Требования"};
const MATERIAL = ["description","objectType","stage","direction","sections","scale","budget","deadline","requirements"];
const date = value => {
  if (!value) return "Не указан";
  const ru = String(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const d = ru ? new Date(+ru[3], +ru[2]-1, +ru[1]) : new Date(value);
  return Number.isNaN(d.getTime()) ? "Дата не распознана" : new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"}).format(d);
};
// === Message metadata and attachment presentation reuse the existing date formatter ===
const initials = value => (value || "Участник").trim().split(/\s+/).slice(0,2).map(v => v[0]).join("").toUpperCase();
const messageTime = value => { const d = new Date(value); return value && !Number.isNaN(d.getTime()) ? date(value) + " · " + new Intl.DateTimeFormat("ru-RU",{hour:"2-digit",minute:"2-digit"}).format(d) : "Дата не указана"; };
const fileSize = size => size < 1024 ? size + " Б" : new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}).format(size / (size < 1048576 ? 1024 : 1048576)) + (size < 1048576 ? " КБ" : " МБ");
const fileIcon = name => /\.(dwg|dxf)$/i.test(name) ? "layers" : /\.(ifc|rvt)$/i.test(name) ? "bim" : "file";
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

// === Tabs keep their forms mounted, so unsent text and selected files survive switching ===
const PROJECT_TABS = [["description","Описание"],["executors","Исполнители"],["messages","Коммуникации"],["results","Результаты и замечания"],["files","Файлы"],["approvals","Согласования"]];
function ProjectPanel({ id, active, children, embedded = false }) {
  if (embedded) return <section aria-label="Участие в проекте" className="wf-tabpanel" hidden={active !== "description"}>{children}</section>;
  return <div id={`wf-panel-${id}`} role="tabpanel" aria-labelledby={`wf-tab-${id}`} className="wf-tabpanel" hidden={active !== id}>{children}</div>;
}

// === Анкета кандидата: реальные сведения, без рейтингов и выдуманного стажа. ===
function ExecutorInfo({profile}) {
  const specs = migrateDirectionSpecializations(profile);
  return <div className="wf-executor-info"><div className="wf-row"><span className="wf-chat-avatar" aria-hidden="true">{initials(profile.name)}</span><h3>{profile.name}</h3></div><p>{profile.company || "Частный специалист"} · {profile.region || "Регион не указан"}</p>{specs.map(s => <p key={s.direction+s.objectType}><b>{DIRECTIONS.find(d => d.code === s.direction)?.name || s.direction}</b> · {s.objectType === "linear_object" ? "Линейные объекты" : "Капитальные объекты"}<br/>{s.sections.join(", ") || "Разделы не указаны"}</p>)}{!specs.length && <p>Специализация не указана</p>}{profile.sroNumber && <p>СРО: {profile.sroNumber}</p>}<p>{profile.description || "Описание опыта не заполнено"}</p></div>;
}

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
  return <form id="wf-editor" className="wf-card wf-editor" onSubmit={save}><h2>Редактирование условий</h2><p>Без согласования меняются только название и регион. Описание и остальные существенные условия после приглашения или назначения участников требуют согласования. Принятые результаты не переписываются.</p>
    <div className="wf-formgrid">{Object.entries(FIELDS).filter(([k]) => k !== "sections").map(([k,label]) => <Field label={label} key={k}>{k === "objectType" || k === "stage" || k === "scale" || k === "direction" ? <select value={form[k]} onChange={e => set(k,e.target.value)}><option value="">Выберите</option>{Object.entries(k === "objectType" ? OBJECT_TYPE_LABELS : k === "stage" ? STAGE_LABELS : k === "scale" ? SCALE_LABELS : Object.fromEntries(DIRECTIONS.map(d => [d.code,d.name]))).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select> : ["description","requirements"].includes(k) ? <textarea rows={2} value={form[k]} onChange={e => set(k,e.target.value)}/> : <input value={form[k]} aria-label={k === "deadline" ? "Срок ДД.ММ.ГГГГ" : label} onChange={e => set(k,e.target.value)}/>}</Field>)}</div>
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
  const [responseError,setResponseError] = useState("");
  const [tab,setTab] = useState("description");
  const chatLog = useRef(null);
  useEffect(() => { if (tab === "messages" && chatLog.current) chatLog.current.scrollTop = chatLog.current.scrollHeight; }, [tab,data?.messages?.length]);
  // === Opening the editor moves the actual scroll container to the form. ===
  useEffect(() => { if (editing) document.getElementById("wf-editor")?.scrollIntoView({block:"start",behavior:"smooth"}); }, [editing]);
  const [shortlistOnly,setShortlistOnly] = useState(false);
  const [comparison,setComparison] = useState([]), [compareOpen,setCompareOpen] = useState(false);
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
  // === The response shortcut and form share the same eligibility conditions. ===
  const canRespond = !owner && !locked && (o.status === "published" || o.scale === "team") && !responded && !mine && !invited;
  const openResponse = () => {
    setTab(executor ? "description" : "executors");
    requestAnimationFrame(() => { const form = document.getElementById("wf-response-form"); form?.scrollIntoView({block:"center",behavior:"smooth"}); form?.querySelector("textarea")?.focus({preventScroll:true}); });
  };
  const projectTabs = PROJECT_TABS.filter(([id]) => !executor || id !== "executors");
  const sections = o.sections || [];
  const liveMembers = members.filter(m => ["active","invited"].includes(m.status));
  const availableSections = sections.filter(s => !liveMembers.some(m => m.sections.includes(s)) && !submissions.some(v => v.section === s && v.status === "accepted"));
  const canAssign = !locked && (o.scale === "team" || !liveMembers.length) && availableSections.length > 0;
  const candidates = users.filter(u => u.id !== o.customerId && ["designer","expert"].includes(u.role) );
  // === Общий чат имеет явный состав; кандидат/отклик не является назначением. ===
  const chatAccess = !!user && (owner || !!mine || !!invited);
  const chatUsers = [...new Set([o.customerId,...liveMembers.map(m => m.userId)])];
  const hasRecipients = liveMembers.length > 0;
  const candidateIds = o.candidateIds || [];
  const chooseCandidate = u => {
    const response = responses.find(r => r.designerId === u.id);
    setCandidate(u.id); setInviteBudget(response?.proposedBudget || ""); setInviteDeadline(response?.proposedDeadline ? date(response.proposedDeadline) : "");
    setInviteSections((response?.sections || []).filter(s => availableSections.includes(s)));
    requestAnimationFrame(() => document.getElementById("wf-invite-form")?.scrollIntoView({block:"center",behavior:"smooth"}));
  };
  const assignSections = r => o.scale !== "team" ? sections : (assignments[r.id] || r.sections || sections).filter(s => availableSections.includes(s));
  const submittable = mine ? mine.sections.filter(s => { const last = submissions.filter(v => v.section === s).sort((a,b) => b.version-a.version)[0]; return !last || last.status === "revision"; }) : [];
  const canReview = !o.archived && o.status !== "cancelled";
  const canEdit = owner && !o.archived && !["completed","cancelled"].includes(o.status);
  const name = id => users.find(u => u.id === id)?.name || members.find(m => m.userId === id)?.userName || (id === o.customerId ? o.customerName : "Участник");
  // === File rows and accessible upload labels keep the existing storage commands ===
  const files = ids => <ul className="wf-files">{ids.map(id => {const f = attachments.find(a => a.id === id && !a.hidden); return f ? <li className="wf-file-row" key={id}><span className="wf-file-icon" aria-hidden="true"><Icon name={fileIcon(f.name)} size={22}/></span><div className="wf-file-info"><button type="button" className="wf-link" onClick={() => perform(() => download(id))}>{f.name}</button><small>{fileSize(f.size)} · {date(f.createdAt)}</small></div><button type="button" className="wf-icon-button" aria-label={"Скачать " + f.name} title={"Скачать " + f.name} onClick={() => perform(() => download(id))}><span aria-hidden="true"><Icon name="download" size={18}/></span></button></li> : null;})}</ul>;
  const picker = (scope,setFiles,label) => <label className="wf-upload"><span aria-hidden="true"><Icon name={scope === "message" ? "paperclip" : "plus"} size={18}/></span><span>{label}</span><input className="wf-file-input" aria-label={label} type="file" multiple disabled={busy || (scope === "result" ? locked : o.archived)} onChange={e => uploadFiles(e,scope,setFiles)}/></label>;
  const requiredReason = async (type,extra = {}) => {
    if (!reason.trim()) {setNotice({error:true,text:"Укажите причину действия в поле управления проектом"}); return;}
    if (await execute({type,orderId:o.id,reason:reason.trim(),...extra})) setReason("");
  };
  // === Overview derives illustration, required sections and progress from this order only ===
  const cover = IMG[({industrial:"hero-industrial-2.png",private:"hero-private-2.png",commercial:"hero-commercial-2.png"})[o.objectType]];
  const directory = getDirectionSections(o.direction || (o.stage === "RD" ? "rd" : "pd"), o.objectType === "linear" ? "linear_object" : "capital_building") || [];
  const requiredSections = sections.map(code => ({code,name:directory.find(s => (s.code || s.number) === code)?.name || code}));
  const milestones = [["Проект размещён",o.status !== "draft"],["Исполнители назначены",members.some(m => m.status === "active")],["Все разделы приняты",o.status === "completed"]];
  // Files become shared only after a message or result references them.
  const comparedResponses = responses.filter(r => comparison.includes(r.id));
  const sharedFileIds = new Set(chatAccess ? [...related("messages").flatMap(m => m.attachmentIds || []), ...submissions.flatMap(v => v.attachmentIds || [])] : []);
  const otherFiles = attachments.filter(f => f.scope !== "source" && !f.hidden && sharedFileIds.has(f.id));
  const privateNotice = <section className="wf-card"><p>Материалы проекта доступны после отклика или приглашения в команду.</p></section>;
  const teamNotice = <section className="wf-card"><p>Рабочие материалы доступны заказчику и приглашённым или назначенным участникам команды.</p></section>;
  const tabKeyboard = event => {
    const index = projectTabs.findIndex(([id]) => event.target.id === "wf-tab-" + id);
    if (index < 0 || !["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? projectTabs.length-1 : (index + (event.key === "ArrowRight" ? 1 : -1) + projectTabs.length) % projectTabs.length;
    setTab(projectTabs[next][0]);
    document.getElementById("wf-tab-" + projectTabs[next][0])?.focus();
  };
  return <div className="scroll"><main className="wrap page wf wf-detail" aria-busy={busy}>
    <button className="wf-link" onClick={() => go("reqs")}>{user?.role === "customer" ? "← Мои проекты" : "← К заявкам"}</button>
    {/* Compact title, status and conversation shortcut follow the old page's placement. */}
    <header className="wf-heading wf-heading--compact"><div className="wf-heading-row"><div className="wf-project-title"><h1>{o.title}</h1></div><div className="wf-title-actions">{(o.status !== "published" || o.paused || o.archived) && <span className="wf-badge">{STATUS[o.status]}{o.paused ? " · На паузе" : ""}{o.archived ? " · Архив" : ""}</span>}</div></div><small>Создан {date(o.createdAt)}</small></header>
    {(notice || error) && <div role={notice?.error || error ? "alert" : "status"} className={notice?.error || error ? "wf-error wf-card" : "wf-notice wf-card"}>{notice?.text || String(error.message || error)}</div>}
    {cover && <figure className="wf-cover"><img src={cover} alt={"Иллюстрация: " + (OBJECT_TYPE_LABELS[o.objectType] || "объект проекта")} /><figcaption>Иллюстрация типа объекта · {OBJECT_TYPE_LABELS[o.objectType] || o.objectType}</figcaption></figure>}
    <div className="wf-tabs" role="tablist" aria-label="Разделы проекта" onKeyDown={tabKeyboard}>{projectTabs.map(([id,label]) => <button key={id} type="button" id={"wf-tab-" + id} role="tab" aria-controls={"wf-panel-" + id} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{label}</button>)}</div>
    <div className="wf-detail-grid"><div className="wf-main">
      <ProjectPanel id="description" active={tab}>
        <section className="wf-card wf-overview"><div className="wf-row"><h2>{owner ? "Условия проекта" : "Условия заявки"}</h2>{canRespond && executor && <button onClick={openResponse}>Откликнуться</button>}{canEdit && <button disabled={busy} onClick={() => setEditing(v => !v)}>Редактировать</button>}</div><dl className="wf-spec">{[["Тип объекта",OBJECT_TYPE_LABELS[o.objectType] || o.objectType],["Регион",o.region],["Стадия / разделы",(STAGE_LABELS[o.stage] || o.stage) + " / " + sections.join(", ")],["Направление",DIRECTIONS.find(d => d.code === (o.direction || (o.stage === "RD" ? "rd" : "pd")))?.name],["Состав",SCALE_LABELS[o.scale] || o.scale],["Требования",o.requirements]].map(([k,v]) => <div key={k}><dt>{k}</dt><dd>{v || "Не указано"}</dd></div>)}</dl><div className="wf-budget"><strong>{o.budget || "По согласованию"}</strong><span className="wf-badge">{o.deadline ? "До " + date(o.deadline) : "Срок по согласованию"}</span></div><div className="wf-description"><h3>Описание проекта</h3><p>{o.description || "Описание не указано"}</p></div></section>
    {canEdit && editing && <Editor order={o} assigned={liveMembers.length > 0} busy={busy} execute={execute} close={() => setEditing(false)}/>}
        <section className="wf-card"><h2>Таймлайн работы</h2><ol className="wf-progress wf-timeline">{milestones.map(([label,done],index) => <li key={label} aria-current={index === milestones.reduce((last,[,finished],i) => finished ? i : last,-1) ? "step" : undefined} className={done ? "is-done" : ""}><span className="wf-timeline-dot" aria-hidden="true">{done && <Icon name="check" size={14}/>}</span><span className="wf-timeline-label">{label}</span></li>)}</ol>{chatAccess && <details className="wf-event-history"><summary>История действий</summary><ol className="wf-history">{related("events").map(e => <li key={e.id}><small>{date(e.createdAt)} · {e.actorName}</small><p>{e.text}</p></li>)}</ol>{!related("events").length && <p>Действий пока нет.</p>}</details>}</section>
      </ProjectPanel>
      <ProjectPanel id="executors" active={tab} embedded={executor}>{/* === Команда: приглашения подтверждает получатель, назначения по разделам === */}
    <section className="wf-card"><h2>Команда и разделы</h2>{!members.length && <p>Участники ещё не назначены.</p>}{members.map(m => <article className="wf-item" key={m.id}><div className="wf-row"><b>{m.userName}</b><span className="wf-badge">{MEMBER[m.status]}</span></div><p>{m.sections.join(", ")}</p>{m.budget && <p>Бюджет: {m.budget}</p>}{m.deadline && <p>Срок: {date(m.deadline)}</p>}{m.userId === user?.id && m.status === "invited" && <div className="wf-actions"><button disabled={busy || locked} onClick={() => execute({type:"acceptInvite",memberId:m.id},"Вы приняли приглашение")}>Принять приглашение</button><button className="wf-secondary" disabled={busy || locked} onClick={() => execute({type:"declineInvite",memberId:m.id},"Вы отказались от приглашения")}>Отказаться</button></div>}{owner && ["active","invited"].includes(m.status) && !submissions.some(v => m.sections.includes(v.section) && v.status === "accepted") && !locked && <button className="wf-secondary" disabled={busy} onClick={() => requiredReason("removeMember",{memberId:m.id})}>Исключить с причиной из блока управления</button>}{owner && ["active","invited"].includes(m.status) && !locked && <MemberConditions key={JSON.stringify([m.id,m.budget,m.deadline])} member={m} orderId={o.id} busy={busy} execute={execute}/>}</article>)}
    {/* === Карточки кандидатов заменяют выбор по одному ФИО; приглашение требует явного объёма. === */}
    {owner && <div className="wf-candidates"><div className="wf-row"><h3>Подбор исполнителей</h3><label><input type="checkbox" checked={shortlistOnly} onChange={e => setShortlistOnly(e.target.checked)}/> Только список проекта ({candidateIds.length})</label></div><p className="wf-muted">Откликнувшиеся исполнители находятся ниже. Здесь можно пригласить зарегистрированного специалиста или отложить его в список проекта. Список не даёт доступа к материалам.</p>{candidates.filter(u => !shortlistOnly || candidateIds.includes(u.id)).map(u => {const response = responses.find(r => r.designerId === u.id);return <article className="wf-candidate-card" key={u.id}><ExecutorInfo profile={u}/><aside><b>Предложение по проекту</b><p>{response?.proposedBudget || "Бюджет пока не предложен"}</p><p>Срок: {response?.proposedDeadline ? date(response.proposedDeadline) : "Не предложен"}</p><div className="wf-actions">{liveMembers.some(m => m.userId === u.id) ? <p className="wf-badge">{MEMBER[liveMembers.find(m => m.userId === u.id).status]}</p> : canAssign && <button disabled={busy} onClick={() => chooseCandidate(u)}>Пригласить {u.name}</button>}<button className="wf-secondary" aria-pressed={candidateIds.includes(u.id)} disabled={busy || o.archived} onClick={() => execute({type:"toggleCandidate",orderId:o.id,userId:u.id},candidateIds.includes(u.id) ? "Удалён из списка проекта" : "Добавлен в список проекта")}>{candidateIds.includes(u.id) ? "Убрать из списка проекта" : "В список проекта"}</button></div></aside></article>;})}{!candidates.filter(u => !shortlistOnly || candidateIds.includes(u.id)).length && <p>Кандидатов пока нет.</p>}</div>}
    {owner && canAssign && candidate && <form id="wf-invite-form" className="wf-stack wf-invite-form" onSubmit={e => {e.preventDefault(); perform(async () => {const due = parseDate(inviteDeadline); if (await execute({type:"invite",orderId:o.id,userId:candidate,sections:o.scale === "team" ? inviteSections.filter(s => availableSections.includes(s)) : sections,...(inviteBudget ? {budget:inviteBudget} : {}),...(due ? {deadline:due} : {})},"Приглашение отправлено. Ожидаем согласия участника.")) {setCandidate("");setInviteSections([]);}});}}><div className="wf-row"><h3>Приглашение: {name(candidate)}</h3><button type="button" className="wf-link" onClick={() => setCandidate("")}>Отменить приглашение</button></div><p>Разделы резервируются при приглашении. Работа доступна после согласия получателя.</p><Field label="Разделы участника"><Sections options={availableSections} value={o.scale === "team" ? inviteSections : sections} onChange={setInviteSections} disabled={o.scale !== "team"}/></Field><Field label="Бюджет участника"><input value={inviteBudget} onChange={e => setInviteBudget(e.target.value)}/></Field><Field label="Срок участника, ДД.ММ.ГГГГ"><input value={inviteDeadline} onChange={e => setInviteDeadline(e.target.value)}/></Field><button disabled={busy || !candidate || (o.scale === "team" && !inviteSections.some(s => availableSections.includes(s)))}>Отправить приглашение</button></form>}
    </section>{/* === Отклики: все категории исполнителя, выбор разделов заказчиком === */}
    <section className="wf-card"><div className="wf-row">{owner && <h2>Отклики · {responses.length}</h2>}{owner && responses.length > 1 && <button className="wf-secondary" disabled={comparedResponses.length < 2} onClick={() => setCompareOpen(true)}>Сравнить отклики ({comparedResponses.length})</button>}</div>
    {owner && compareOpen && comparedResponses.length >= 2 && <div className="wf-comparison" role="region" aria-label="Сравнение откликов"><div className="wf-row"><h3>Сравнение откликов</h3><button className="wf-link" onClick={() => setCompareOpen(false)}>Закрыть сравнение</button></div><p className="wf-muted">Только сведения из предложений исполнителей.</p><div className="wf-table-scroll"><table><thead><tr><th scope="col">Параметр</th>{comparedResponses.map(r => <th scope="col" key={r.id}>{r.designerName}</th>)}</tr></thead><tbody>{[["Стоимость",r => r.proposedBudget || "Не указана"],["Срок",r => r.proposedDeadline ? date(r.proposedDeadline) : "Не указан"],["Разделы",r => (r.sections || []).join(", ") || "Не указаны"],["Предложение",r => r.message || "Не указано"]].map(([label,value]) => <tr key={label}><th scope="row">{label}</th>{comparedResponses.map(r => <td key={r.id}>{value(r)}</td>)}</tr>)}</tbody></table></div></div>}{responses.filter(r => owner || r.designerId === user?.id).map(r => <article className="wf-item wf-response-card" key={r.id}><ExecutorInfo profile={users.find(u => u.id === r.designerId) || {name:r.designerName,company:r.designerCompany}}/>{owner && <label className="wf-compare-check"><input type="checkbox" aria-label={"Сравнить отклик " + r.designerName} checked={comparison.includes(r.id)} disabled={!comparison.includes(r.id) && comparedResponses.length >= 4} onChange={e => setComparison(prev => e.target.checked ? prev.length < 4 ? [...prev,r.id] : prev : prev.filter(id => id !== r.id))}/> В сравнение</label>}<b>{r.designerName}</b><small> · {date(r.createdAt)}</small><p>{r.message}</p><p>{(r.sections || []).join(", ")}{r.proposedBudget ? ` · ${r.proposedBudget}` : ""}{r.proposedDeadline ? ` · до ${date(r.proposedDeadline)}` : ""}</p>{owner && canAssign && !liveMembers.some(m => m.userId === r.designerId) && <><Sections options={availableSections} disabled={o.scale !== "team"} value={assignSections(r)} onChange={v => setAssignments(a => ({...a,[r.id]:v}))}/><button disabled={busy || !assignSections(r).length} onClick={() => execute({type:"assignResponse",responseId:r.id,sections:assignSections(r)},o.scale === "team" ? "Приглашение отправлено исполнителю" : "Исполнитель назначен по собственному отклику")}>{o.scale === "team" ? "Пригласить на разделы" : "Назначить исполнителя"}</button><p className="wf-muted">{o.scale === "team" ? "Получатель должен принять приглашение." : "Для одного исполнителя собственный отклик считается согласием: назначение сразу активно."}</p></>}</article>)}
    {canRespond && (user ? executor ? <form id="wf-response-form" className="wf-stack" onSubmit={e => {e.preventDefault();setResponseError("");(async () => {try {const due = parseDate(deadline);if (await execute({type:"respond",orderId:o.id,message:responseText.trim(),sections:o.scale === "team" ? responseSections : sections,...(budget ? {budget} : {}),...(due ? {deadline:due} : {})},"Отклик отправлен")) setResponseText("");} catch (err) {setResponseError(err.message);} })();}}><h3>Отклик на заявку</h3><p>Предложите свои условия: стоимость, срок и состав работ.</p><Field label="Предложение"><textarea required rows={3} value={responseText} onChange={e => setResponseText(e.target.value)}/></Field><Field label="Разделы">{o.scale === "team" ? <Sections options={sections} value={responseSections} onChange={setResponseSections}/> : <span>Все разделы заявки: {sections.join(", ")}</span>}</Field><Field label="Предлагаемый бюджет"><input inputMode="numeric" pattern="[0-9]*" value={budget} onChange={e => setBudget(e.target.value.replace(/[^0-9]/g,""))}/></Field><Field label="Предлагаемый срок, ДД.ММ.ГГГГ"><input placeholder="ДД.ММ.ГГГГ" aria-invalid={!!responseError} aria-describedby={responseError ? "wf-response-error" : undefined} value={deadline} onChange={e => {setDeadline(e.target.value);setResponseError("");}}/></Field>{responseError && <p id="wf-response-error" role="alert" className="wf-error">{responseError}</p>}<button disabled={busy || !responseText.trim() || (o.scale === "team" && !responseSections.length)}>Отправить отклик</button></form> : <p>Для отклика нужен профиль исполнителя любой категории.</p> : <a href={authUrl()}>Войти, чтобы откликнуться</a>)}{responded && !owner && <p>Ваш отклик отправлен. Исходные файлы доступны сейчас, общий чат команды — после приглашения.</p>}
    </section></ProjectPanel>
      <ProjectPanel id="messages" active={tab}>{chatAccess ? <><section className="wf-card wf-chat"><h2>Переписка по проекту</h2><div className="wf-chat-audience"><b>Общий чат команды</b><p>Сообщения видят: {chatUsers.map(id => id === user?.id ? "Вы" : name(id)).join(", ")}.</p><p>Кандидаты и откликнувшиеся без приглашения этот чат не видят.</p>{!hasRecipients && <p role="status">Вы пока единственный участник. Пригласите исполнителя во вкладке «Исполнители», чтобы начать переписку.</p>}</div><div className="wf-chat-log" ref={chatLog}>{related("messages").map(m => <article className={"wf-chat-row" + (m.authorId === user?.id ? " is-me" : "")} key={m.id}><span className="wf-chat-avatar" aria-hidden="true">{initials(m.authorName || name(m.authorId))}</span><div className="wf-chat-content"><div className="wf-bubble"><b>{m.authorId === user?.id ? "Вы" : (m.authorName || name(m.authorId))}</b>{m.text && <p>{m.text}</p>}{files(m.attachmentIds || [])}</div><time dateTime={m.createdAt}>{messageTime(m.createdAt)}</time></div></article>)}{!related("messages").length && <p className="wf-muted">Сообщений пока нет.</p>}</div>{!o.archived && hasRecipients && <form className="wf-chat-form" onSubmit={async e => {e.preventDefault();if (await execute({type:"message",orderId:o.id,text:chat.trim(),attachmentIds:chatFiles},"Сообщение отправлено")) {setChat("");setChatFiles([]);}}}><div className="wf-chat-compose"><label className="wf-chat-input"><span className="wf-sr-only">Сообщение</span><textarea rows={2} placeholder="Написать сообщение…" value={chat} onChange={e => setChat(e.target.value)}/></label><button aria-label="Отправить сообщение" disabled={busy || (!chat.trim() && !chatFiles.length)}><span aria-hidden="true"><Icon name="send" size={18}/></span>Отправить</button></div><div className="wf-chat-attachments">{picker("message",setChatFiles,"Прикрепить файлы к сообщению")}</div>{files(chatFiles)}</form>}</section></> : <section className="wf-card"><p>Общий чат доступен заказчику и приглашённым или назначенным участникам проекта.</p></section>}</ProjectPanel>
      <ProjectPanel id="results" active={tab}>{/* === Сдачи по разделам: все версии сохранены, принятая версия защищена === */}
    {chatAccess && <section className="wf-card"><div className="wf-row"><h2>Результаты и замечания</h2><small>{sections.filter(s => submissions.filter(v => v.section === s).sort((a,b) => b.version-a.version)[0]?.status === "revision").length} на доработке · Разделов: {sections.length}</small></div>{[...new Set([...sections,...submissions.map(v => v.section)])].map(s => {const history = submissions.filter(v => v.section === s).sort((a,b) => b.version-a.version);return <div className="wf-section wf-result-card" key={s}><div className="wf-result-row" data-status={history[0]?.status || "pending"}><span className="wf-section-code">{s}</span><div className="wf-result-copy"><b>{requiredSections.find(item => item.code === s)?.name || s}</b><p>{history[0]?.reviewComment || history[0]?.text || "Результат ещё не загружен"}</p></div><span className="wf-result-status">{history.length ? REVIEW[history[0].status] : "Ожидает сдачи"}</span></div>{history.length > 0 && <details className="wf-result-history" open={history[0].status !== "accepted"}><summary>История версий · {history.length}</summary>{history.map(v => <article className="wf-item" key={v.id}><b>Версия {v.version} · {REVIEW[v.status]}</b><small> · {name(v.authorId)} · {date(v.createdAt)}</small><p>{v.text}</p>{files(v.attachmentIds || [])}{v.reviewComment && <blockquote>Комментарий заказчика: {v.reviewComment}</blockquote>}{owner && v.id === history[0].id && v.status === "submitted" && canReview && <div className="wf-stack"><Field label={`Комментарий к версии ${v.version} раздела ${s}`}><textarea value={comments[v.id] || ""} onChange={e => setComments(c => ({...c,[v.id]:e.target.value}))}/></Field><div className="wf-actions"><button disabled={busy} onClick={() => execute({type:"review",orderId:o.id,submissionId:v.id,decision:"accept",comment:comments[v.id] || ""},"Раздел принят")}>Принять раздел</button><button className="wf-secondary" disabled={busy || !comments[v.id]?.trim()} onClick={() => execute({type:"review",orderId:o.id,submissionId:v.id,decision:"revision",comment:comments[v.id].trim()},"Возвращено на доработку")}>Вернуть с замечаниями</button></div></div>}</article>)}</details>}</div>;})}
    {mine && !locked && submittable.length > 0 && <form className="wf-stack" onSubmit={async e => {e.preventDefault();if (await execute({type:"submit",orderId:o.id,section,text:resultText.trim(),attachmentIds:resultFiles},"Версия отправлена на проверку")) {setResultText("");setResultFiles([]);}}}><h3>Сдать результат</h3><Field label="Назначенный вам раздел"><select required value={section} onChange={e => {setSection(e.target.value);setResultFiles([]);}}><option value="">Выберите раздел</option>{submittable.map(s => <option key={s}>{s}</option>)}</select></Field><Field label="Описание версии"><textarea required value={resultText} onChange={e => setResultText(e.target.value)} rows={3}/></Field>{picker("result",setResultFiles,"Загрузить файлы результата")}{files(resultFiles)}<p className="wf-muted">После отправки дождитесь проверки. После возврата можно сдавать новые версии без ограничения. Принятый раздел повторно не сдаётся.</p><button disabled={busy || !section || !resultText.trim() || !resultFiles.length || !submittable.includes(section)}>Сдать раздел с файлами</button></form>}</section>}{!chatAccess && teamNotice}</ProjectPanel>
      <ProjectPanel id="files" active={tab}>{access ? <section className="wf-card"><div className="wf-row"><h2>Файлы проекта</h2>{owner && !o.archived && picker("source",null,"Загрузить исходные файлы")}</div>{files(attachments.filter(f => f.scope === "source" && !f.hidden).map(f => f.id))}{!attachments.some(f => f.scope === "source" && !f.hidden) && <p className="wf-muted">Исходные файлы ещё не добавлены.</p>}{otherFiles.length > 0 && <h3>Файлы переписки и результатов</h3>}{files(otherFiles.map(f => f.id))}{!otherFiles.length && <p className="wf-muted">Других файлов пока нет.</p>}</section> : privateNotice}</ProjectPanel>
      <ProjectPanel id="approvals" active={tab}>{chatAccess && <section className="wf-card"><h2>Изменения и согласования</h2>{!related("changes").length && <p>Предложений об изменениях пока нет.</p>}{related("changes").map(c => <article className="wf-item wf-approval-card" key={c.id}><span className="wf-file-icon" aria-hidden="true"><Icon name="file" size={22}/></span><div><b>{c.status === "pending" ? "На согласовании" : c.status === "accepted" ? "Согласовано" : "Отклонено"}</b><small> · {date(c.createdAt)}</small><p>Причина: {c.reason}</p><dl>{Object.entries(c.patch).map(([k,v]) => <div key={k}><dt>{FIELDS[k] || k}</dt><dd>{k === "deadline" ? date(v) : Array.isArray(v) ? v.join(", ") : String(v)}</dd></div>)}</dl><ul>{c.requiredApprovers.map(id => <li key={id}>{name(id)} — {c.approvedBy.includes(id) ? "Согласовано" : c.status === "rejected" ? "Согласование закрыто" : "Ожидается голос"}</li>)}</ul>{c.status === "pending" && !locked && c.requiredApprovers.includes(user?.id) && !c.approvedBy.includes(user?.id) && <div className="wf-actions"><button disabled={busy} onClick={() => execute({type:"voteChange",changeId:c.id,accept:true},"Ваше согласие записано")}>Согласовать</button><button className="wf-secondary" disabled={busy} onClick={() => execute({type:"voteChange",changeId:c.id,accept:false},"Изменение отклонено")}>Отклонить</button></div>}</div></article>)}</section>}{!chatAccess && teamNotice}</ProjectPanel>
    </div><aside className="wf-sidebar" aria-label="Сводка и управление проектом">
      {!owner && <section className="wf-card"><h2>Заказчик</h2><strong>Заказчик: {o.customerName}</strong><p>{o.region || "Регион не указан"}</p></section>}
      <section className="wf-card"><h2>Сводка проекта</h2><dl className="wf-summary"><div><dt>Бюджет</dt><dd>{o.budget || "По согласованию"}</dd></div><div><dt>Срок</dt><dd>{o.deadline ? date(o.deadline) : "По согласованию"}</dd></div><div><dt>Разделы</dt><dd>{sections.length}</dd></div>{owner && <div><dt>Отклики</dt><dd>{responses.length}</dd></div>}</dl></section>
      <section className="wf-card"><h2>Требуются исполнители</h2>{!requiredSections.length && <p>Разделы не указаны.</p>}<ul className="wf-required">{requiredSections.map(s => <li key={s.code}>{owner ? <button className="wf-required-link" title={s.code+" — "+s.name} onClick={() => go("pick",{section:s.code})}><span className="wf-required-icon" aria-hidden="true"><Icon name="user" size={18}/></span><span className="wf-required-name"><b>{s.code}</b>{s.name !== s.code && <span>{s.name}</span>}</span><span className="wf-required-arrow" aria-hidden="true"><Icon name="chevR" size={16}/></span></button> : <div className="wf-required-link" title={s.code+" — "+s.name}><span className="wf-required-icon" aria-hidden="true"><Icon name="user" size={18}/></span><span className="wf-required-name"><b>{s.code}</b>{s.name !== s.code && <span>{s.name}</span>}</span></div>}</li>)}</ul></section>
      {owner && <section className="wf-card"><h2>Управление проектом</h2><Field label="Причина паузы, отмены или исключения участника"><textarea value={reason} onChange={e => setReason(e.target.value)} rows={2}/></Field><div className="wf-actions">{!o.archived && !["completed","cancelled"].includes(o.status) && <>{o.paused ? <button disabled={busy} onClick={() => execute({type:"resumeOrder",orderId:o.id},"Работа возобновлена")}>Возобновить</button> : o.status !== "draft" && <button disabled={busy} onClick={() => requiredReason("pauseOrder")}>Приостановить</button>}<button className="wf-secondary" disabled={busy} onClick={() => requiredReason("cancelOrder")}>Отменить с причиной</button></>}{!o.archived && ["completed","cancelled"].includes(o.status) && <button disabled={busy} onClick={() => execute({type:"archiveOrder",orderId:o.id},"Проект в архиве")}>В архив</button>}{o.status === "draft" && !responses.length && !members.length && <button className="wf-secondary" disabled={busy} onClick={async () => {if (await execute({type:"deleteDraft",orderId:o.id},"Черновик удалён")) go("reqs");}}>Удалить черновик</button>}</div></section>}
    </aside></div>
  </main></div>;

}
Object.assign(SCREENS,{LiveOrder});
