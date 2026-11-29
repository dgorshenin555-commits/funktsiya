"use client";

/* Экран варианта Б. Источник: design-handoff-v2/new_design_more.jsx
   Первоначально импортирован скриптом tools/transform_jsx.py, но это был
   разовый перенос: дальше экран дописывается прямо здесь. Повторно
   генератор не гоняем — он вернёт файл к состоянию выгрузки. */
import * as React from "react";
import { SCREENS } from "./registry";
import { authUrl } from "./links";
import { useApp } from "@/lib/store";
import { REGIONS } from "@/lib/constants";
import { DIRECTIONS, getDirectionSections, migrateDirectionSpecializations, directionLegacyCategories, specializationUnion } from "@/lib/directions";
const { useState } = React;
const Arr = ({ s = 14 }) => (<svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M9 4l4 4-4 4" /></svg>);
const Search = ({ s = 15 }) => (<svg width={s} height={s} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="7" cy="7" r="4.4" /><path d="M10.4 10.4L14 14" /></svg>);

/* ============ нормативы ============ */
const DOCS = [
  { c: "СП", n: "СП 30.13330.2020", t: "Внутренний водопровод и канализация зданий", st: "действует", ed: "ред. 2023", secs: "ВК" },
  { c: "СП", n: "СП 60.13330.2020", t: "Отопление, вентиляция и кондиционирование", st: "действует", ed: "ред. 2024", secs: "ОВ" },
  { c: "СП", n: "СП 63.13330.2018", t: "Бетонные и железобетонные конструкции", st: "действует", ed: "ред. 2022", secs: "КЖ" },
  { c: "ГОСТ", n: "ГОСТ 21.501-2018", t: "Правила выполнения рабочей документации АР и КЖ", st: "действует", ed: "ред. 2018", secs: "АР · КЖ" },
  { c: "ПП", n: "ПП РФ №87", t: "Состав разделов проектной документации", st: "действует", ed: "ред. 2025", secs: "все" },
  { c: "СП", n: "СП 52.13330.2016", t: "Естественное и искусственное освещение", st: "заменён", ed: "см. СП 52.13330.2025", secs: "ЭОМ" },
];
const D_CATS = ["Все", "ВК", "ОВ", "КЖ", "АР", "ЭОМ"];

function Standards() {
  const [c, setC] = useState("Все");
  const [doc, setDoc] = useState(null);
  const list = DOCS.filter(d => c === "Все" || d.secs.includes(c));
  return (
    <div className="scroll">
      <div className="wrap page">
        <div className="page__h">
          <span className="lbl">База знаний</span>
          <h1>Нормативы</h1>
          <p>Только актуальные редакции. Если документ заменён — мы сразу показываем, чем именно.</p>
        </div>
        <div className="chips">
          {D_CATS.map(t => <button key={t} className={"chip" + (c === t ? " on" : "")} onClick={() => setC(t)}>{t}</button>)}
          <span className="spacer" />
          <div className="omni" style={{ maxWidth: 320 }}><Search />Номер или тема документа</div>
        </div>
        <div className="docs">
          {list.map(d => (
            <div className="doc" key={d.n} onClick={() => setDoc(d)}>
              <span className="doc__c">{d.c}</span>
              <div>
                <h4>{d.n}</h4>
                <p>{d.t}</p>
              </div>
              <div className="row g12">
                <span className="tag solid">{d.secs}</span>
                <span className={"badge " + (d.st === "действует" ? "ok" : "old")}>{d.st === "действует" ? d.ed : "заменён"}</span>
                <button className="btn btn-line btn-sm">Открыть</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {doc && (
        <div className="drawer" onClick={() => setDoc(null)}>
          <div className="drawer__p" onClick={e => e.stopPropagation()}>
            <div className="drawer__h">
              <div>
                <span className="lbl">{doc.c} · {doc.ed}</span>
                <h2 style={{ marginTop: 8 }}>{doc.n}</h2>
                <p className="mut" style={{ margin: 0, fontSize: 14 }}>{doc.t}</p>
              </div>
              <button className="close" onClick={() => setDoc(null)}>✕</button>
            </div>
            <div className="drawer__b">
              <div className="box" style={{ display: "grid", gap: 10 }}>
                <span className="lbl">Коротко о главном</span>
                <p>Документ {doc.st === "действует" ? "действует" : "заменён — см. новую редакцию"}, относится к разделам {doc.secs}. В заявках встречается чаще всего в требованиях к составу проекта.</p>
              </div>
              <div>
                <h3 style={{ fontFamily: "var(--fd)", fontWeight: 500, fontSize: 18, letterSpacing: "-.03em", margin: "0 0 12px" }}>На что смотреть в первую очередь</h3>
                <div className="box">
                  {[["Раздел 5", "Требования к расчёту и исходным данным"], ["Раздел 7", "Оборудование и материалы: допустимые решения"], ["Приложение А", "Формы и примеры оформления"]].map(([a, b]) => (
                    <div className="set-row" key={a}><div><h4>{a}</h4><p>{b}</p></div><button className="btn btn-line btn-sm">К тексту</button></div>
                  ))}
                </div>
              </div>
              <div className="row g12" style={{ flexWrap: "wrap" }}>
                <button className="btn btn-ink">Открыть документ</button>
                <button className="btn btn-line">В избранное</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============ сообщения ============ */
const THREADS = [
  { n: "ТС", who: "ООО «Техносфера»", last: "Готовы начать с 15 августа, обмеры есть", on: true, w: "12:40" },
  { n: "ЭЦ", who: "ЭЦ «Проектстандарт»", last: "Замечания по КЖ во вложении", w: "вчера" },
  { n: "ИГ", who: "ИнжГрупп", last: "Уточните мощность ввода", w: "08 авг" },
];
const MSGS = [
  { t: "Здравствуйте! Посмотрели заявку по котельной — готовы взяться. Уточните, есть ли обмерные чертежи?", w: "11:58" },
  { me: true, t: "Добрый день. Обмеры есть, приложил в заявку. Интересует срок и стоимость по разделам ОВ и ЭОМ.", w: "12:12" },
  { t: "По ОВ и ЭОМ — 42 дня, 1 150 000 ₽ вместе с согласованием. Готовы начать с 15 августа.", w: "12:40" },
];

function Messages() {
  const [i, setI] = useState(0);
  const [call, setCall] = useState(false);
  return (
    <div className="scroll">
      <div className="wrap page">
        <div className="page__h">
          <span className="lbl">Общение</span>
          <h1>Сообщения</h1>
          <p>Вся переписка по заявке — в одном месте, вместе с файлами и договорённостями.</p>
        </div>
        <div className="chat">
          <div className="clist">
            {THREADS.map((t, k) => (
              <div className={"crow" + (k === i ? " on" : "")} key={t.n} onClick={() => setI(k)}>
                <div className="pini num" style={{ width: 36, height: 36, flex: "0 0 36px", borderRadius: 11, fontSize: 13 }}>{t.n}</div>
                <div style={{ minWidth: 0 }}>
                  <h4>{t.who}</h4>
                  <p>{t.last}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="cbody">
            <div className="cbody__h">
              <div className="pini num" style={{ width: 34, height: 34, flex: "0 0 34px", borderRadius: 10, fontSize: 12 }}>{THREADS[i].n}</div>
              <div><h4 style={{ margin: 0, fontSize: 15, fontWeight: 500 }}>{THREADS[i].who}</h4><span className="lbl">по заявке · котельная 4,2 МВт</span></div>
              <span className="spacer" />
              <button className="btn btn-line btn-sm" onClick={() => setCall(true)}>Видеозвонок</button>
            </div>
            <div className="msgs">
              {MSGS.map(m => <div className={"msg" + (m.me ? " me" : "")} key={m.t}>{m.t}<span>{m.w}</span></div>)}
            </div>
            <div className="cin">
              <input className="inp" style={{ height: 44 }} placeholder="Написать сообщение…" />
              <button className="btn btn-ink">Отправить</button>
            </div>
          </div>
        </div>
      </div>
      {call && <SCREENS.Call who={THREADS[i].who} onEnd={() => setCall(false)} />}
    </div>
  );
}

/* ============ тарифы ============ */
const PLANS = [
  { t: "Заказчик", p: "0 ₽", s: "навсегда", f: ["Публикация заявок без лимита", "Отклики и сравнение исполнителей", "Переписка и файлы", "Нормативы"], b: "Уже включено", line: true },
  { t: "Исполнитель", p: "4 900 ₽", s: "в месяц", f: ["Доступ ко всем заявкам", "Отклики без ограничений", "Бейдж проверенного исполнителя", "Профиль в каталоге"], b: "Подключить", hot: true },
  { t: "Компания", p: "по договору", s: "от 10 сотрудников", f: ["Команда и роли", "Свои шаблоны заявок", "Интеграции и API", "Персональный менеджер"], b: "Обсудить" },
];

function Pricing() {
  return (
    <div className="scroll">
      <div className="wrap page">
        <div className="page__h">
          <span className="lbl">Аккаунт</span>
          <h1>Тарифы</h1>
          <p>Заказчикам платформа бесплатна. Платят только исполнители — за доступ к заявкам.</p>
        </div>
        <div className="plans">
          {PLANS.map(p => (
            <div className={"plan" + (p.hot ? " hot" : "")} key={p.t}>
              <span className="lbl">{p.t}</span>
              <div><b className="p">{p.p}</b><div className="lbl" style={{ marginTop: 6 }}>{p.s}</div></div>
              <ul>{p.f.map(f => <li key={f}>{f}</li>)}</ul>
              <button className={"btn " + (p.hot ? "btn-acid" : "btn-line")} disabled={p.line} style={{ opacity: p.line ? .5 : 1 }}>{p.b}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============ настройки ============ */
/* Единственное место, где исполнитель может поправить свою анкету после
   регистрации (категории, разделы, стадии) — поэтому экран работает на
   реальных данных стора, а не на демо-строках, как остальной вариант Б. */
function Settings() {
  const { user, updateUser, logout } = useApp();
  const [nextRole, setNextRole] = useState(null);
  const roles = [["customer", "Заказчик"], ["designer", "Исполнитель"], ["manufacturer", "Производитель"]];

  /* Поля правим локально и отдаём в стор только по «Сохранить» —
     иначе каждый нажатый символ уходил бы в localStorage. */
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [region, setRegion] = useState("");
  const [sroNumber, setSroNumber] = useState("");
  const [description, setDescription] = useState("");
  const [dirs, setDirs] = useState([]);       // коды направлений: pd, rd, calc…
  const [specs, setSpecs] = useState([]);
  const [objType, setObjType] = useState("capital_building");
  const [saved, setSaved] = useState(""); // какой блок только что сохранён: "profile" | "spec"

  /* Стор гидратируется из localStorage уже после первого рендера,
     поэтому поля наполняем эффектом, а не начальным значением useState. */
  React.useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setCompany(user.company || "");
    setPhone(user.phone || "");
    setRegion(user.region || "");
    setSroNumber(user.sroNumber || "");
    setDescription(user.description || "");
    /* === Гидратация старых и новых анкет одной миграцией справочника. === */
    const entries = migrateDirectionSpecializations(user);
    setDirs([...new Set(entries.map(s => s.direction))]);
    setSpecs(entries);
  }, [user]);

  const tgl = (list, set, v) => set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  if (!user) {
    return (
      <div className="scroll">
        <div className="wrap page">
          <div className="page__h">
            <span className="lbl">Аккаунт</span>
            <h1>Вы не вошли</h1>
            <p>Войдите, чтобы управлять профилем и заявками.</p>
          </div>
          <a className="btn btn-ink" href={authUrl()}>Войти <Arr /></a>
        </div>
      </div>
    );
  }

  /* Роль в старых аккаунтах хранится без категорий — поэтому проверяем и её. */
  const isExecutor = user.role === "designer" || user.role === "expert";

  const saveProfile = () => {
    if (!name.trim()) return;
    updateUser({ name: name.trim(), company, phone, region, sroNumber, description });
    setSaved("profile");
  };
  const saveSpec = () => {
    const directionSpecializations = dirs.flatMap(direction => ["capital_building", "linear_object"].map(objectType => {
      const allowed = getDirectionSections(direction, objectType).map(s => s.code || s.number);
      const sections = specs.find(s => s.direction === direction && s.objectType === objectType)?.sections || [];
      return { direction, objectType, sections: sections.filter(s => allowed.includes(s)) };
    }));
    updateUser({ executorCategories: directionLegacyCategories(dirs), directionSpecializations, specializations: specializationUnion(directionSpecializations) });
    setSaved("spec");
  };

  return (
    <div className="scroll">
      <div className="wrap page">
        <div className="two">
          <div>
            <div className="page__h">
              <span className="lbl">Аккаунт</span>
              <h1>Мой профиль</h1>
              <p>Личные данные и специализация вашего аккаунта.</p>
            </div>
            <div className="box" style={{ marginBottom: 14 }}>
              <h3>Профиль</h3>
              {/* === Смена роли сохраняет id и историю, но меняет доступное меню. === */}
              <div className="field"><label>Роль на платформе</label><div className="picks">{roles.map(([role, label]) => <button type="button" key={role} className={"pick" + ((role === "designer" ? isExecutor : user.role === role) ? " on" : "")} aria-pressed={role === "designer" ? isExecutor : user.role === role} onClick={() => { if (!(role === "designer" ? isExecutor : user.role === role)) setNextRole(role); }}>{label}</button>)}</div></div>
              <div className="field"><label htmlFor="profile-name">ФИО / Название</label><input id="profile-name" className="inp" value={name} onChange={e => setName(e.target.value)} /></div>
              <div className="field"><label htmlFor="profile-company">Организация</label><input id="profile-company" className="inp" value={company} onChange={e => setCompany(e.target.value)} /></div>
              <div className="field"><label htmlFor="profile-phone">Телефон</label><input id="profile-phone" className="inp" value={phone} onChange={e => setPhone(e.target.value)} /></div>
              {/* Email — идентификатор аккаунта, менять его нельзя: по нему ищется пользователь при входе. */}
              <div className="field"><label htmlFor="profile-email">Email</label><input id="profile-email" className="inp" value={user.email} disabled /></div>
              <div className="field"><label htmlFor="profile-region">Регион</label>
                <select id="profile-region" className="inp" value={region} onChange={e => setRegion(e.target.value)}>
                  <option value="">Не указан</option>
                  {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="field"><label htmlFor="profile-sroNumber">Номер СРО</label><input id="profile-sroNumber" className="inp" value={sroNumber} onChange={e => setSroNumber(e.target.value)} /></div>
              <div className="field"><label htmlFor="profile-description">О себе / опыт работы</label><textarea id="profile-description" className="inp" rows={4} value={description} onChange={e => setDescription(e.target.value)} /></div>
              <div className="row g12" style={{ flexWrap: "wrap" }}>
                <button className="btn btn-ink" disabled={!name.trim()} onClick={saveProfile}>Сохранить</button>
                {saved === "profile" && <span className="lbl">Изменения сохранены</span>}
              </div>
            </div>

            {isExecutor && (
              <div className="box" style={{ marginBottom: 14 }}>
                <h3>Специализация</h3>
                {/* Направления и их состав разделов — справочник CRM по ГОСТ Р 21.101-2020
                    (замечание Дениса-4: «возьми структуру из проекта Управление проектом»).
                    Раньше здесь был один плоский список из 22 шифров вперемешку. */}
                <div className="field"><label>Направления работ</label>
                  <div className="picks">
                    {DIRECTIONS.map(d => (
                      <button key={d.code} type="button" title={d.hint}
                        aria-pressed={dirs.includes(d.code)} className={"pick" + (dirs.includes(d.code) ? " on" : "")}
                        onClick={() => tgl(dirs, setDirs, d.code)}>{d.name}</button>
                    ))}
                  </div>
                </div>
                {/* Разделы показываем только у направлений, где состав реально есть:
                    у «Эксперта» и «Чертёжника» в справочнике одна запись-заглушка. */}
                {dirs.map(code => {
                  const dir = DIRECTIONS.find(x => x.code === code);
                  const list = getDirectionSections(code, objType);
                  const secs = specs.find(s => s.direction === code && s.objectType === objType)?.sections || [];
                  const toggleSection = value => setSpecs(current => {
                    const rest = current.filter(s => s.direction !== code || s.objectType !== objType);
                    return [...rest, { direction: code, objectType: objType, sections: secs.includes(value) ? secs.filter(s => s !== value) : [...secs, value] }];
                  });
                  return (
                    <div className="field" key={code}>
                      <label>Разделы · {dir.name}</label>
                      {(
                        <div className="picks" style={{ marginBottom: 8 }}>
                          {[["capital_building", "Капитальные объекты"], ["linear_object", "Линейные объекты"]].map(([v, l]) => (
                            <button key={v} type="button"
                              className={"pick" + (objType === v ? " on" : "")}
                              onClick={() => setObjType(v)}>{l}</button>
                          ))}
                        </div>
                      )}
                      <div className="picks">
                        {list.map(sec => (
                          <button key={code + sec.number} type="button" title={sec.number + ". " + sec.name}
                            aria-pressed={secs.includes(sec.code || sec.number)} className={"pick" + (secs.includes(sec.code || sec.number) ? " on" : "")}
                            style={sec.parent ? { marginLeft: 14 } : undefined}
                            onClick={() => toggleSection(sec.code || sec.number)}>
                            {sec.code || sec.number} · {sec.name}
                          </button>
                        ))}
                      </div>
                      <p className="mut" style={{ fontSize: 13 }}>По этим разделам вам будут рекомендоваться заявки.</p>
                    </div>
                  );
                })}
                <div className="row g12" style={{ flexWrap: "wrap" }}>
                  <button className="btn btn-ink" onClick={saveSpec}>Сохранить специализацию</button>
                  {saved === "spec" && <span className="lbl">Изменения сохранены</span>}
                </div>
              </div>
            )}

          </div>
          <div className="box" style={{ display: "grid", gap: 12 }}>
            <span className="lbl">Аккаунт</span>
            <h3 style={{ margin: 0 }}>Вы вошли как {user.email}</h3>
            <p>Выход не удаляет данные — заявки и отклики останутся на месте.</p>
            <button className="btn btn-line" onClick={logout}>Выйти</button>
          </div>
        </div>
      </div>
      {nextRole && <div className="wh-modal-backdrop" onKeyDown={e => { if (e.key === "Escape") setNextRole(null); if (e.key === "Tab") { const buttons = [...e.currentTarget.querySelectorAll("button")]; if (e.shiftKey && document.activeElement === buttons[0]) {e.preventDefault();buttons.at(-1).focus();} else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {e.preventDefault();buttons[0].focus();} } }}><section className="box wh-role-dialog" role="dialog" aria-modal="true" aria-labelledby="role-confirm-title"><h2 id="role-confirm-title">Сменить роль на «{roles.find(([role]) => role === nextRole)?.[1]}»?</h2><p>Изменятся меню и доступные действия. Проекты, отклики, файлы и специализации сохранятся в вашем аккаунте.</p><p>Несохранённые изменения профиля будут сброшены. Сначала сохраните их или продолжите смену роли.</p><div className="wh-actions"><button className="btn btn-line" autoFocus onClick={() => setNextRole(null)}>Отмена</button><button className="btn btn-acid" onClick={() => {updateUser({role:nextRole});setNextRole(null);setSaved("");}}>Подтвердить смену роли</button></div></section></div>}
    </div>
  );
}

Object.assign(SCREENS, { Standards, Messages, Pricing, Settings });
