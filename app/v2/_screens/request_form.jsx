"use client";

/* Экран варианта Б. Источник: design-handoff-v2/request_form.jsx
   Первоначально импортирован скриптом tools/transform_jsx.py, но это был
   разовый перенос: дальше экран дописывается прямо здесь. Повторно
   генератор не гоняем — он вернёт файл к состоянию выгрузки. */
import * as React from "react";
import { SCREENS } from "./registry";
import { DIRECTIONS, getDirectionSections } from "@/lib/directions";
const STEPS = ["Тип объекта", "Регион и направление", "Разделы", "Бюджет и сроки", "Файлы"];
const STAGE_OPTS = DIRECTIONS.map(d => [d.code, d.name]);
const ATTRACT = ["Один специалист", "Команда", "Организация"];
const TYPES = [
  ["Коммерческая недвижимость", "building", "Офисы, ТЦ, склады, гостиницы"],
  ["Жилая недвижимость", "grid", "Многоквартирные дома, ЖК"],
  ["Промышленность", "factory", "Заводы, цехи, производства"],
  ["Линейные объекты", "globe", "Дороги, сети, трубопроводы"],
  ["Здания и сооружения", "layers", "Общественные и спец. объекты"],
  ["Частное строительство", "pin", "Дома, коттеджи, участки"],
];
const SUBTYPES = {
  "Коммерческая недвижимость": ["Офис", "Торговый центр", "Склад", "Гостиница", "Бизнес-центр", "Другое"],
  "Жилая недвижимость": ["Многоквартирный дом", "ЖК", "Апартаменты", "Таунхаусы", "Другое"],
  "Промышленность": ["Завод", "Цех", "Логистический комплекс", "Энергообъект", "Другое"],
  "Линейные объекты": ["Автодорога", "Инженерные сети", "Трубопровод", "ЛЭП", "Другое"],
  "Здания и сооружения": ["Школа / детсад", "Больница", "Спортобъект", "Админздание", "Другое"],
  "Частное строительство": ["Жилой дом", "Коттедж", "Баня / хозблок", "Участок", "Другое"],
};
/* Совместимые экспорты для старых экранов; мастер получает разделы по контексту CRM. */
const ALL_SECTIONS = getDirectionSections("pd").map(s => s.code);
const SECTION_NAMES = Object.fromEntries(getDirectionSections("pd").map(s => [s.code, s.name]));
/* Форма стартует пустой: всё, что видно в предпросмотре, должен выбрать сам
   заказчик — иначе он не понимает, откуда взялись данные в его заявке. */
const DEFAULTS = {
  type: "", subtype: "", title: "", region: "",
  stage: "", attract: "", sel: [], budget: "", due: "",
  byOffer: true, files: [], note: "",
};
const fmtRub = n => n.toLocaleString("ru-RU");
const sectPlural = n => { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return "разделов"; if (b > 1 && b < 5) return "раздела"; if (b === 1) return "раздел"; return "разделов"; };
const stageName = code => (STAGE_OPTS.find(s => s[0] === code) || [])[1] || code;
const exemptExpertise = type => type === "Частное строительство";
/* сколько шагов заполнено — для счётчика предпросмотра */
const filledCount = f => [f.type && f.title.trim(), DIRECTIONS.some(d => d.code === f.stage) && f.attract, f.sel.length, (f.byOffer || f.budget) && f.due ? 1 : (f.budget || f.due), f.files.length].filter(Boolean).length;
/* Готов ли шаг к переходу дальше. Обязательное — только то, без чего заявку
   нельзя показать исполнителям; подтип, бюджет, сроки и файлы необязательны. */
const canNext = (step, f) => {
  if (step === 0) return !!(f.type && f.title.trim());
  if (step === 1) return !!(DIRECTIONS.some(d => d.code === f.stage) && f.attract);
  if (step === 2) {
    if (!DIRECTIONS.some(d => d.code === f.stage)) return false;
    const valid = getDirectionSections(f.stage, f.type === "Линейные объекты" ? "linear_object" : "capital_building").map(s => s.code || s.number);
    return f.sel.length > 0 && f.sel.every(s => valid.includes(s));
  }
  return true;
};
/* поля мастера → карточка заявки в общем списке */
const buildRequest = f => ({
  id: "draft-" + Date.now(), mine: true,
  t: (f.title || "").trim() || [f.type, f.subtype].filter(Boolean).join(" · "),
  city: f.region || "Регион не указан", type: [f.type, f.subtype].filter(Boolean).join(" · "), stage: stageName(f.stage),
  secs: f.sel, budget: f.byOffer || !f.budget ? "ждём предложений" : f.budget + " ₽",
  days: f.due ? "до " + f.due : "по согласованию", resp: 0, publ: "только что",
  kind: "Проектирование", bids: [], attract: f.attract, files: f.files.length,
  note: (f.note || "").trim(), byOffer: f.byOffer, subtype: f.subtype, objType: f.type,
});

/* Стадии проектирования и разделы, которые к каждой относятся (ПП РФ №87 + практика ПИР).
   Используется и в мастере заявки, и в фильтрах списка заявок. */
const STAGE_TREE = DIRECTIONS.map(d => ({
  code: d.code, name: d.name, n: 0,
  secs: getDirectionSections(d.code).map(s => [s.code || s.number, s.name, 0]),
}));

SCREENS.REQ_FORM = {
  STEPS, STAGE_OPTS, ATTRACT, TYPES, SUBTYPES, ALL_SECTIONS, SECTION_NAMES,
  DEFAULTS, STAGE_TREE, fmtRub, sectPlural, stageName, exemptExpertise, filledCount, canNext, buildRequest,
};
