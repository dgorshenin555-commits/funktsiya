// === Справочник направлений и разделов проектирования ===
// Источник: CRM.Sibres.com, миграции alembic/versions/b1d2e3f4a5c6_disciplines_reform.py
// (состав разделов ПД/РД) и d6e8f0a2b4c6_new_design_directions.py (Расчёты, Эксперт,
// Обследователь, Чертёжник, 3D-сканирование). Номенклатура — ГОСТ Р 21.101-2020.
// ВНИМАНИЕ: это копия справочника CRM, а не самостоятельные данные. Меняется справочник
// в CRM (новая миграция disciplines/design_stages) — этот файл надо обновить вручную.
// Внутренние роли CRM (ГИП, Пом. ГИПа, Администратор, Куратор) сюда не переносятся:
// это роли сотрудников бюро, а не направления работ.

// Машинные коды направлений. В CRM это ключи design_stages.key; 'pd' соответствует
// ключу 'proekt' — переименован, чтобы совпадать с подписью «ПД» в интерфейсе.
export type DirectionCode = 'pd' | 'rd' | 'calc' | 'expert' | 'survey' | 'draft' | 'scan3d';

// Типы объектов из CRM (project_object_types.key). Ключи оставлены как в источнике,
// чтобы не путать с локальным ObjectType из ./types — у него другой состав значений.
export type DirectionObjectType = 'capital_building' | 'linear_object';

export interface DirectionSection {
  /** Номер по ГОСТ, как в CRM: «5», «5.1», «10.3». Строка, потому что бывает составным. */
  number: string;
  /** Шифр раздела. null — в источнике шифра нет (встречается у подразделов линейных объектов). */
  code: string | null;
  name: string;
  /** Номер родительского раздела: подраздел показывается внутри родителя (ИОС → ЭОМ, ВК…). */
  parent?: string;
  /** Тематический блок А–Ж — только у РД; в CRM это disciplines.group_label. */
  group?: string;
}

export interface DirectionInfo {
  code: DirectionCode;
  name: string;
  /** Пояснение с карточки направления в CRM (frontend/src/pages/DisciplinesPage.tsx). */
  hint: string;
  /** true — состав разделов различается по типу объекта, геттеру нужен objectType. */
  byObjectType: boolean;
}

export const DIRECTIONS: DirectionInfo[] = [
  { code: 'pd', name: 'Проектная документация (ПД)', hint: 'Состав разделов для прохождения экспертизы (П).', byObjectType: true },
  { code: 'rd', name: 'Рабочая документация (РД)', hint: 'Состав разделов рабочей документации (РД), группировка по тематическим блокам А–Ж.', byObjectType: false },
  { code: 'calc', name: 'Расчёты', hint: 'Состав разделов направления «Расчёты».', byObjectType: false },
  { code: 'expert', name: 'Эксперт', hint: 'Состав разделов направления «Эксперт».', byObjectType: false },
  { code: 'survey', name: 'Обследователь', hint: 'Состав разделов направления «Обследователь».', byObjectType: false },
  { code: 'draft', name: 'Чертёжник', hint: 'Состав разделов направления «Чертёжник».', byObjectType: false },
  { code: 'scan3d', name: '3D-сканирование', hint: 'Состав разделов направления «3D-сканирование».', byObjectType: false },
];

// === ПД — объекты капитального строительства (здания) ===
// ИОС (5) — родительский раздел, 5.1–5.6 показываются внутри него.
export const PD_CAPITAL_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'ПЗ', name: 'Пояснительная записка' },
  { number: '2', code: 'ПЗУ', name: 'Схема планировочной организации земельного участка' },
  { number: '3', code: 'АР', name: 'Объемно-планировочные и архитектурные решения' },
  { number: '4', code: 'КР', name: 'Конструктивные решения' },
  { number: '5', code: 'ИОС', name: 'Сведения об инженерном оборудовании, сетях и системах ИТО' },
  { number: '5.1', code: 'ЭОМ', name: 'Система электроснабжения', parent: '5' },
  { number: '5.2', code: 'ВК', name: 'Система водоснабжения', parent: '5' },
  // ВК2 — так в CRM: водоотведение вынесено отдельным подразделом с производным шифром.
  { number: '5.3', code: 'ВК2', name: 'Система водоотведения', parent: '5' },
  { number: '5.4', code: 'ОВиК', name: 'Отопление, вентиляция и кондиционирование, тепловые сети', parent: '5' },
  { number: '5.5', code: 'СС', name: 'Сети связи', parent: '5' },
  { number: '5.6', code: 'ГС', name: 'Система газоснабжения', parent: '5' },
  { number: '6', code: 'ТХ', name: 'Технологические решения' },
  { number: '7', code: 'ПОС', name: 'Проект организации строительства' },
  { number: '8', code: 'ООС', name: 'Мероприятия по охране окружающей среды' },
  { number: '9', code: 'ПБ', name: 'Мероприятия по обеспечению пожарной безопасности' },
  { number: '10', code: 'ТБЭ', name: 'Требования к обеспечению безопасной эксплуатации' },
  { number: '11', code: 'ОДИ', name: 'Мероприятия по обеспечению доступа инвалидов' },
  { number: '12', code: 'СМ', name: 'Смета на строительство, реконструкцию, ремонт, снос' },
  { number: '13', code: 'ГОЧС', name: 'Перечень мероприятий по гражданской обороне' },
  { number: '14', code: 'ДПБ', name: 'Декларация промышленной безопасности' },
  { number: '15', code: 'ДБГ', name: 'Декларация безопасности гидротехнических сооружений' },
];

// === ПД — линейные объекты ===
// В CRM у разделов 10.1–10.5 parent_id не заполнен, хотя нумерация подсказывает вложенность
// в раздел 10 — самого раздела 10 в источнике нет. Оставлено как в источнике, без parent.
export const PD_LINEAR_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'ПЗ', name: 'Пояснительная записка' },
  { number: '2', code: 'ППО', name: 'Проект полосы отвода' },
  { number: '3', code: 'ТКР', name: 'Технологические и конструктивные решения линейного объекта. Искусственные сооружения' },
  { number: '4', code: 'ИЛО', name: 'Здания, строения и сооружения, входящие в инфраструктуру линейного объекта' },
  { number: '5', code: 'ПОС', name: 'Проект организации строительства' },
  { number: '6', code: 'ООС', name: 'Мероприятия по охране окружающей среды' },
  { number: '7', code: 'ПБ', name: 'Мероприятия по обеспечению пожарной безопасности' },
  { number: '8', code: 'ТБЭ', name: 'Требования к безопасной эксплуатации линейного объекта' },
  { number: '9', code: 'СМ', name: 'Смета на строительство и др.' },
  // Шифра в CRM нет — code NULL.
  { number: '10.1', code: null, name: 'Проект противопожарных расстояний и разрывов от лесных насаждений' },
  { number: '10.2', code: null, name: 'Мероприятия по защите от шума, вибрации' },
  { number: '10.3', code: 'ГОЧС', name: 'Мероприятия по ГО и ЧС' },
  { number: '10.4', code: 'ТБ', name: 'Требования к безопасной эксплуатации' },
  { number: '10.5', code: 'ОДИ', name: 'Мероприятия по доступу инвалидов' },
];

// === РД — единый список, тип объекта не влияет ===
// Иерархии нет: вместо родителя у РД тематический блок А–Ж (group).
export const RD_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'АР', name: 'Архитектурные решения', group: 'А. Архитектурно-строительные решения' },
  { number: '2', code: 'АС', name: 'Архитектурно-строительные решения', group: 'А. Архитектурно-строительные решения' },
  { number: '3', code: 'АВ', name: 'Автомобильные дороги', group: 'А. Архитектурно-строительные решения' },
  { number: '4', code: 'АГ', name: 'Автодорожные мосты, путепроводы, эстакады', group: 'А. Архитектурно-строительные решения' },
  { number: '5', code: 'КР', name: 'Конструктивные решения (сборные)', group: 'Б. Конструктивные решения' },
  { number: '6', code: 'КЖ', name: 'Конструкции железобетонные', group: 'Б. Конструктивные решения' },
  { number: '7', code: 'КМ', name: 'Конструкции металлические', group: 'Б. Конструктивные решения' },
  { number: '8', code: 'КД', name: 'Конструкции деревянные', group: 'Б. Конструктивные решения' },
  { number: '9', code: 'КМД', name: 'Конструкции металлические деталировочные', group: 'Б. Конструктивные решения' },
  { number: '10', code: 'КТ', name: 'Конструкции тюбинги, тоннельные', group: 'Б. Конструктивные решения' },
  { number: '11', code: 'ВК', name: 'Внутренний водопровод и канализация', group: 'В. Внутренние инженерные системы' },
  { number: '12', code: 'ОВ', name: 'Отопление, вентиляция и кондиционирование', group: 'В. Внутренние инженерные системы' },
  { number: '13', code: 'ОК', name: 'Отопление и канализация (объединённый)', group: 'В. Внутренние инженерные системы' },
  { number: '14', code: 'ГС', name: 'Внутреннее газоснабжение', group: 'В. Внутренние инженерные системы' },
  { number: '15', code: 'ЭО', name: 'Электроснабжение (силовое и освещение)', group: 'В. Внутренние инженерные системы' },
  { number: '16', code: 'ЭМ', name: 'Электрооборудование (силовое)', group: 'В. Внутренние инженерные системы' },
  { number: '17', code: 'ЭС', name: 'Электроосвещение', group: 'В. Внутренние инженерные системы' },
  { number: '18', code: 'СС', name: 'Сети связи', group: 'В. Внутренние инженерные системы' },
  { number: '19', code: 'СКС', name: 'Структурированные кабельные системы', group: 'В. Внутренние инженерные системы' },
  { number: '20', code: 'АК', name: 'Автоматизация и диспетчеризация', group: 'В. Внутренние инженерные системы' },
  { number: '21', code: 'ОС', name: 'Охранно-пожарная сигнализация и СОУЭ', group: 'В. Внутренние инженерные системы' },
  { number: '22', code: 'ВН', name: 'Видеонаблюдение и контроль доступа', group: 'В. Внутренние инженерные системы' },
  { number: '23', code: 'РТ', name: 'Радио- и телевидение, часофикация', group: 'В. Внутренние инженерные системы' },
  { number: '24', code: 'НВ', name: 'Наружные сети водоснабжения', group: 'Г. Внешние инженерные сети' },
  { number: '25', code: 'НК', name: 'Наружные сети канализации', group: 'Г. Внешние инженерные сети' },
  { number: '26', code: 'НТ', name: 'Наружные сети теплоснабжения', group: 'Г. Внешние инженерные сети' },
  { number: '27', code: 'НГ', name: 'Наружные сети газоснабжения', group: 'Г. Внешние инженерные сети' },
  { number: '28', code: 'НЭ', name: 'Наружные сети электроснабжения', group: 'Г. Внешние инженерные сети' },
  { number: '29', code: 'НС', name: 'Наружные сети связи', group: 'Г. Внешние инженерные сети' },
  { number: '30', code: 'ТХ', name: 'Технологические решения', group: 'Д. Технологические и специальные разделы' },
  { number: '31', code: 'ТМ', name: 'Технология монтажа', group: 'Д. Технологические и специальные разделы' },
  { number: '32', code: 'ОД', name: 'Озеленение и дендрология', group: 'Д. Технологические и специальные разделы' },
  { number: '33', code: 'БЛ', name: 'Благоустройство территории', group: 'Д. Технологические и специальные разделы' },
  { number: '34', code: 'АД', name: 'Антикоррозийная защита', group: 'Д. Технологические и специальные разделы' },
  { number: '35', code: 'АКР', name: 'Акустические решения', group: 'Д. Технологические и специальные разделы' },
  { number: '36', code: 'ТР', name: 'Транспортные решения внутриплощадочные', group: 'Д. Технологические и специальные разделы' },
  { number: '37', code: 'ПС', name: 'Противопожарные мероприятия', group: 'Д. Технологические и специальные разделы' },
  { number: '38', code: 'ПОС', name: 'Проект организации строительства (рабочий)', group: 'Е. Организация строительства и демонтажа' },
  { number: '39', code: 'ПДР', name: 'Проект производства работ', group: 'Е. Организация строительства и демонтажа' },
  { number: '40', code: 'ИР', name: 'Исходные данные', group: 'Ж. Прилагаемые и ссылочные документы' },
  { number: '41', code: 'СМ', name: 'Сметная документация', group: 'Ж. Прилагаемые и ссылочные документы' },
  { number: '42', code: 'ОП', name: 'Оборудование, изделия и материалы', group: 'Ж. Прилагаемые и ссылочные документы' },
  { number: '43', code: 'ГЭ', name: 'Энергоэффективность', group: 'Ж. Прилагаемые и ссылочные документы' },
  { number: '44', code: 'ЗЧ', name: 'Запасные части', group: 'Ж. Прилагаемые и ссылочные документы' },
  { number: '45', code: 'ЭД', name: 'Электродеталировка', group: 'Ж. Прилагаемые и ссылочные документы' },
];

// === Расчёты ===
export const CALC_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'РАСЧ-К', name: 'Конструктивные расчеты (прочность и устойчивость, прогрессивное разрушение) — ЛИРА/СКАД' },
  { number: '2', code: 'РАСЧ-АЭРО', name: 'Аэродинамические расчеты' },
  { number: '3', code: 'РАСЧ-ГИДР', name: 'Гидравлические расчеты' },
];

// === Эксперт ===
// В CRM состава разделов нет — одна запись-заглушка с названием самого направления.
export const EXPERT_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'ЭКСП', name: 'Эксперт' },
];

// === Обследователь ===
export const SURVEY_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'ОБС-ИД', name: 'Сбор исходных данных (ИД)' },
  { number: '2', code: 'ОБС-НЗ', name: 'Обследование неразрушающими методами зданий' },
  { number: '3', code: 'ОБС-НС', name: 'Обследование неразрушающими методами сооружений' },
];

// === Чертёжник ===
// Как и у «Эксперта», в CRM своего состава разделов нет — одна запись-заглушка.
export const DRAFT_SECTIONS: DirectionSection[] = [
  { number: '1', code: 'ЧЕРТ', name: 'Чертежник' },
];

// === 3D-сканирование ===
export const SCAN3D_SECTIONS: DirectionSection[] = [
  { number: '1', code: '3Д-ПОЛЕ', name: '3D Полевой' },
  { number: '2', code: '3Д-КАМ', name: '3D Камеральная обработка' },
  { number: '3', code: '3Д-DWG', name: '3D моделирование в DWG' },
];

/**
 * Разделы направления. objectType учитывается только у ПД (у остальных направлений
 * в CRM object_type_id = NULL), по умолчанию — капитальные объекты.
 */
export function getDirectionSections(
  direction: DirectionCode,
  objectType: DirectionObjectType = 'capital_building',
): DirectionSection[] {
  switch (direction) {
    case 'pd':
      return objectType === 'linear_object' ? PD_LINEAR_SECTIONS : PD_CAPITAL_SECTIONS;
    case 'rd':
      return RD_SECTIONS;
    case 'calc':
      return CALC_SECTIONS;
    case 'expert':
      return EXPERT_SECTIONS;
    case 'survey':
      return SURVEY_SECTIONS;
    case 'draft':
      return DRAFT_SECTIONS;
    case 'scan3d':
      return SCAN3D_SECTIONS;
  }
}

// Плоский список шифров для поиска и фильтров. Шифры повторяются между направлениями
// (СМ, ПОС, ВК…), поэтому список уникальный; разделы без шифра пропущены.
export const DIRECTION_SECTION_CODES: string[] = Array.from(
  new Set(
    DIRECTIONS.flatMap((d) =>
      (d.byObjectType
        ? [...getDirectionSections(d.code, 'capital_building'), ...getDirectionSections(d.code, 'linear_object')]
        : getDirectionSections(d.code)
      ).flatMap((s) => (s.code ? [s.code] : [])),
    ),
  ),
);

// === Совместимость с прежними категориями исполнителя ===
// До перехода на справочник CRM анкета хранила свои коды (designer, surveyor,
// calculator, draftsman, scan3d, expert). Разворачиваем их в направления, чтобы
// у зарегистрированных раньше исполнителей выбор не обнулился. «Проектировщик»
// раскрывается в два направления: он ведёт и проектную, и рабочую документацию.
const LEGACY_MAP: Record<string, DirectionCode[]> = {
  designer: ['pd', 'rd'],
  surveyor: ['survey'],
  calculator: ['calc'],
  draftsman: ['draft'],
  scan3d: ['scan3d'],
  expert: ['expert'],
};

export function LEGACY_TO_DIRECTIONS(saved?: string[] | null): DirectionCode[] {
  if (!saved || saved.length === 0) return [];
  const known = new Set(DIRECTIONS.map((d) => d.code));
  const out = new Set<DirectionCode>();
  for (const v of saved) {
    if (known.has(v as DirectionCode)) out.add(v as DirectionCode);
    else (LEGACY_MAP[v] || []).forEach((d) => out.add(d));
  }
  return [...out];
}

// === Миграция профиля: только заявленные категории и точные шифры ===
export function migrateDirectionSpecializations(user: import('./types').User): import('./types').DirectionSpecialization[] {
  if (user.directionSpecializations) return user.directionSpecializations.map(s => ({ ...s, sections: [...s.sections] }));
  const dirs = LEGACY_TO_DIRECTIONS(user.executorCategories?.length ? user.executorCategories : user.role === 'designer' ? ['designer'] : user.role === 'expert' ? ['expert'] : []);
  return dirs.flatMap(direction => (['capital_building', 'linear_object'] as DirectionObjectType[]).map(objectType => ({
    direction, objectType,
    sections: getDirectionSections(direction, objectType).map(s => s.code || s.number).filter(s => (user.specializations || []).includes(s)),
  })));
}

export function directionLegacyCategories(directions: DirectionCode[]): import('./types').ExecutorCategory[] {
  return Object.entries(LEGACY_MAP).filter(([, codes]) => codes.some(c => directions.includes(c))).map(([category]) => category as import('./types').ExecutorCategory);
}

export function specializationUnion(entries: import('./types').DirectionSpecialization[]): string[] {
  return [...new Set(entries.flatMap(s => s.sections))];
}
