const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const iconExports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/_orders/icons.tsx', 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText, { exports: iconExports, require: () => ({ default: React }) });

// === Render real role screens with an isolated workspace, without browser persistence ===
const owner = { id: 'customer', name: 'Заказчик теста', role: 'customer' };
const order = { id: 'own', customerId: owner.id, customerName: owner.name, title: 'Магазин', description: 'Торговый центр. Тестовое описание', objectType: 'commercial', direction: 'rd', stage: 'RD', scale: 'single', sections: ['АР'], status: 'published', createdAt: '2026-11-24', deadline: '2026-12-01' };
function screen(file, user, orders, extraData = {}) {
  const registry = {};
  const workspace = { ready: true, data: { orders, responses: [], members: [], submissions: [], attachments: [], events: [], changes: [], messages: [], ...extraData }, users: [] };
  const mocks = {
    '@/lib/workspace-context': { useWorkspace: () => workspace },
    '@/lib/store': { useApp: () => ({ user }) },
    '@/lib/order-matching': { matchesOrderProfile: () => false },
    '@/lib/directions': { DIRECTIONS: [], getDirectionSections: () => [{ code: 'АР', name: 'Архитектурные решения' }], LEGACY_TO_DIRECTIONS: () => [], migrateDirectionSpecializations: () => [] },
    '@/lib/constants': { OBJECT_TYPE_LABELS: { commercial: 'Коммерческая недвижимость' }, STAGE_LABELS: { RD: 'РД' }, SCALE_LABELS: { single: 'Один специалист' } },
    './links': { authUrl: () => '/v2/auth', V2_HOME: '/v2' },
    './workspace-hub': file.endsWith('new_design.jsx') ? screen('app/v2/_screens/workspace-hub.jsx', user, orders, extraData) : {},
    './registry': { SCREENS: registry },
    '../_assets': { IMG: { 'hero-commercial-2.png': '/test-commercial.png' } },
    '../../_orders/icons': iconExports,
  };
  const result = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React } }).outputText;
  vm.runInNewContext(code, { exports: result, require: name => {
    if (name === 'react') return React;
    if (name.endsWith('.css')) return {};
    if (mocks[name]) return mocks[name];
    throw new Error('Unexpected dependency: ' + name);
  } });
  return { ...registry, ...result };
}

// === Ownership is mandatory: no чужие projects, demo switch or search in the customer list ===
test('customer projects show only owned real projects, including archive', () => {
  const orders = [order, { ...order, id: 'other', customerId: 'other', title: 'Чужой проект' }, { ...order, id: 'demo', demo: true, title: 'Демо проект' }, { ...order, id: 'archived', archived: true, title: 'Мой архив' }];
  const { CustomerProjects } = screen('app/v2/_screens/workspace-hub.jsx', owner, orders);
  assert.equal(typeof CustomerProjects, 'function', 'Separate customer project list is available');
  const html = renderToStaticMarkup(React.createElement(CustomerProjects, { user: owner, go() {}, openLive() {} }));
  assert.match(html, /Список проектов/);
  assert.match(html, /Разместить заявку/);
  assert.match(html, /Магазин/);
  assert.match(html, /Мой архив/);
  assert.doesNotMatch(html, /Чужой проект|Демо проект|<input|Поиск|Заявки на площадке/);
});

test('customer with no own projects sees an empty state, not the public catalog', () => {
  const { CustomerProjects } = screen('app/v2/_screens/workspace-hub.jsx', owner, [{ ...order, customerId: 'other' }]);
  assert.equal(typeof CustomerProjects, 'function', 'Separate customer project list is available');
  const html = renderToStaticMarkup(React.createElement(CustomerProjects, { user: owner, go() {}, openLive() {} }));
  assert.match(html, /У вас пока нет проектов/);
  assert.doesNotMatch(html, /Магазин/);
});

// === 4.docx: cabinet tabs and role boundaries must survive future UI exports ===
test('cabinet keeps replies and profile but has no empty overview tab', () => {
  for (const user of [owner, { id:'executor', role:'designer' }]) {
    const { WorkspaceTabs } = screen('app/v2/_screens/workspace-hub.jsx', user, []);
    const html = renderToStaticMarkup(React.createElement(WorkspaceTabs, {user,active:'set',go(){}}));
    assert.doesNotMatch(html,/Обзор/);assert.match(html,/Отклики|Мои отклики/);assert.match(html,/Переписка/);assert.match(html,/Уведомления/);assert.match(html,/aria-current="page">Профиль/);
  }
});

// === Public home remains the site landing page for guests and signed-in roles ===
test('home shows the site landing page without cabinet tabs for every role', () => {
  for (const user of [null, owner, {id:'executor',role:'designer'}, {id:'maker',role:'manufacturer'}]) {
    const { NewApp } = screen('app/v2/_screens/new_design.jsx', user, [order]);
    const html = renderToStaticMarkup(React.createElement(NewApp));
    assert.match(html,/Проектирование<br\/>без <em>слепых зон/);
    assert.doesNotMatch(html,/aria-label="Вкладки личного кабинета"|Результаты, ожидающие приёмки/);
    assert.match(html,/<a[^>]*href="\/v2"[^>]*aria-label="Функция — главная"/);
    if (user?.role === 'designer') assert.doesNotMatch(html,/Посмотреть исполнителей|Тарифы и комиссия|>Разместить заявку/);
  }
});
test('executor cannot enter the directory or view someone else through a profile link', () => {
  const user={id:'executor',role:'designer'};
  const {WorkspaceCatalog,WorkspaceProfile,executor}=screen('app/v2/_screens/workspace-hub.jsx',user,[]);
  const catalog=renderToStaticMarkup(React.createElement(WorkspaceCatalog,{user,go(){}}));
  const profile=renderToStaticMarkup(React.createElement(WorkspaceProfile,{userId:'other',go(){}}));
  assert.match(catalog,/Каталог доступен заказчику/);assert.doesNotMatch(catalog,/Найдено анкет/);
  assert.match(profile,/Доступен только свой профиль/);
  assert.equal(executor({role:'customer',executorCategories:['designer']}),false,'saved specializations do not override the selected role');
});
test('a mere responder cannot read team messages, results, approvals or working attachments', () => {
  const user={id:'responder',role:'designer'};
  const {LiveOrder}=screen('app/v2/_screens/live_order.jsx',user,[order],{
    responses:[{id:'r',orderId:order.id,designerId:user.id,sections:['АР']}],
    messages:[{id:'m',orderId:order.id,authorId:owner.id,text:'Приватный диалог команды',attachmentIds:['f']}],
    attachments:[{id:'f',orderId:order.id,scope:'message',name:'team-secret.pdf',size:1}],
    changes:[{id:'ch',orderId:order.id,reason:'Секретное согласование'}],
    submissions:[{id:'s',orderId:order.id,section:'АР',version:1,status:'submitted',text:'Приватная сдача',attachmentIds:[]}],
    events:[{id:'ev',orderId:order.id,text:'Приватная причина изменения',createdAt:'2026-11-29'}],
  });
  const html=renderToStaticMarkup(React.createElement(LiveOrder,{orderId:order.id,go(){}}));
  assert.doesNotMatch(html,/Приватный диалог команды|team-secret.pdf|Секретное согласование|Приватная сдача|Приватная причина изменения/);
  const {WorkspaceActivity}=screen('app/v2/_screens/workspace-hub.jsx',user,[order],{
    responses:[{id:'r',orderId:order.id,designerId:user.id,sections:['АР']}],
    events:[{id:'ev',orderId:order.id,text:'Приватная причина изменения',createdAt:'2026-11-29'}],
  });
  const notifications=renderToStaticMarkup(React.createElement(WorkspaceActivity,{user,view:'notifications',openLive(){}}));
  assert.doesNotMatch(notifications,/Приватная причина изменения/);
});

// === A project's stored title and description stay distinct; identity is shown to other roles ===
test('6.docx: overview has no duplicated work lists or identity banner', () => {
  for (const user of [owner, {id:'executor',role:'designer',name:'Исполнитель'}]) {
    const {WorkspaceHub}=screen('app/v2/_screens/workspace-hub.jsx',user,[order]);
    const html=renderToStaticMarkup(React.createElement(WorkspaceHub,{user,go(){},openLive(){}}));
    assert.doesNotMatch(html,/wh-stats|Рабочий стол|Разделы на проверке|<h1>Заказчик теста/);
  }
});

test('manufacturer overview does not offer customer project creation', () => {
  const user={id:'maker',role:'manufacturer'};
  const {WorkspaceHub}=screen('app/v2/_screens/workspace-hub.jsx',user,[]);
  const html=renderToStaticMarkup(React.createElement(WorkspaceHub,{user,go(){},openLive(){}}));
  assert.doesNotMatch(html,/Разместить заявку/);
});

test('6.docx: executor sees own participation tab and compact application conditions', () => {
  const {LiveOrder}=screen('app/v2/_screens/live_order.jsx',{id:'executor',role:'designer'},[order]);
  const html=renderToStaticMarkup(React.createElement(LiveOrder,{orderId:order.id,go(){}}));
  assert.doesNotMatch(html,/>Исполнители<|Контактное лицо|Перейти к переписке|Отклики · 0/);
  assert.match(html,/aria-label="Участие в проекте"/);
  assert.equal((html.match(/role="tab"/g) || []).length, 5);
  assert.doesNotMatch(html,/<dt>Отклики<\/dt>/);
  assert.match(html, /Рабочая документация \/ <abbr[^>]*title="Архитектурные решения"[^>]*>АР/);
  assert.match(html,/inputMode="numeric"/i);
});

test('owner detail labels project fields and hides own customer name', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order]);
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /<h1>Магазин<\/h1>/);
  assert.doesNotMatch(html, /<span class="lbl">Название проекта<\/span>/);
  assert.match(html, /Описание проекта/);
  assert.match(html, /Торговый центр\. Тестовое описание/);
  assert.match(html, /Мои проекты/);
  assert.doesNotMatch(html, /Заказчик:|Заказчик теста/);
});

test('executor detail still shows customer and return to applications', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', { id: 'executor', role: 'designer' }, [order]);
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /Заказчик: Заказчик теста/);
  assert.match(html, /К заявкам/);
});

// === The old compact layout uses live data and keeps private panels protected ===
test('project detail exposes six tabs, a compact overview, a timeline and a sidebar', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order]);
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.equal((html.match(/role="tab"/g) || []).length, 6);
  assert.match(html, /role="tablist"/);
  assert.match(html, /wf-detail-grid/);
  assert.match(html, /Таймлайн работы/);
  assert.match(html, /wf-timeline/);
  assert.match(html, /aria-current="step"/);
  assert.match(html, /Требуются исполнители/);
  assert.match(html, /Иллюстрация типа объекта/);
  assert.match(html, /id="wf-panel-description"[^>]*role="tabpanel"/);
  assert.match(html, /id="wf-panel-messages"[^>]*hidden=""/);
  assert.doesNotMatch(html, /BIM-модель|Индекс доверия|Архитектор|ГАП/);
});

// === Reference 3.docx: compact rich project cards and real message/result/file rows ===
test('customer project cards include thumbnail, description, icons and publication date without response deadline', () => {
  const { CustomerProjects } = screen('app/v2/_screens/workspace-hub.jsx', owner, [{ ...order, deadline: '30.09.2026' }]);
  const html = renderToStaticMarkup(React.createElement(CustomerProjects, { user: owner, go() {}, openLive() {} }));
  assert.match(html, /wh-project-card/);
  assert.match(html, /<img/);
  assert.match(html, /Торговый центр\. Тестовое описание/);
  assert.doesNotMatch(html, /30\.09\.2026/);
  assert.match(html, /24\.11\.2026/);
  assert.match(html, /<svg/);
});

test('messages render as own and incoming bubbles with real authors and timestamps', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order], {
    messages: [
      { id: 'mine', orderId: order.id, authorId: owner.id, text: 'Моё сообщение', createdAt: '2026-11-24T06:30:00Z', attachmentIds: [] },
      { id: 'other', orderId: order.id, authorId: 'designer', authorName: 'Архивный автор', text: 'Ответ исполнителя', createdAt: '2026-11-24T06:31:00Z', attachmentIds: [] },
    ],
  });
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /wf-chat-row is-me/);
  assert.match(html, /wf-bubble/);
  assert.match(html, /Архивный автор/);
  assert.match(html, /<time/);
  assert.match(html, /24\.11\.2026/);
  assert.match(html, /Коммуникации/);
  assert.doesNotMatch(html, />Обсудить</);
});

test('real result statuses and files use structured rows, without demo remarks', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order], {
    submissions: [{ id: 'v1', orderId: order.id, section: 'АР', authorId: 'designer', text: 'Версия АР', version: 1, status: 'revision', reviewComment: 'Уточнить план', attachmentIds: ['file'], createdAt: '2026-11-24T06:30:00Z' }],
    attachments: [{ id: 'file', orderId: order.id, authorId: 'designer', name: 'Plan.pdf', scope: 'result', size: 2048, createdAt: '2026-11-24T06:30:00Z' }],
  });
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /wf-result-row/);
  assert.match(html, /data-status="revision"/);
  assert.match(html, /Уточнить план/);
  assert.match(html, /wf-file-row/);
  assert.match(html, /Скачать Plan.pdf/);
  assert.doesNotMatch(html, /Замечания экспертизы|Схема электроснабжения принята/);
});

test('non-participant cannot see private files, history, messages or approvals', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', { id: 'outsider', role: 'designer' }, [order]);
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /доступны после отклика или приглашения/);
  assert.doesNotMatch(html, /Сообщение<\/span>|Загрузить файлы результата|История действий|Изменения и согласования/);
});

test('aggregate file list includes sent attachments but never unfinished uploads', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order], {
    attachments: [
      { id: 'draft', orderId: order.id, authorId: 'executor', name: 'Unsent-draft.txt', scope: 'result', size: 10 },
      { id: 'sent', orderId: order.id, authorId: 'executor', name: 'Sent-message.txt', scope: 'message', size: 10 },
    ],
    messages: [{ id: 'message', orderId: order.id, authorId: 'executor', text: 'Shared', attachmentIds: ['sent'] }],
  });
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /Sent-message.txt/);
  assert.doesNotMatch(html, /Unsent-draft.txt/);
});

test('owner can select actual responses for comparison without fabricated ratings', () => {
  const { LiveOrder } = screen('app/v2/_screens/live_order.jsx', owner, [order], {
    responses: ['a','b'].map(id => ({ id, orderId: order.id, designerId: id, designerName: 'Исполнитель ' + id, message: 'Реальное предложение', sections: ['АР'], proposedBudget: '100 000 ₽' })),
  });
  const html = renderToStaticMarkup(React.createElement(LiveOrder, { orderId: order.id, go() {} }));
  assert.match(html, /Сравнить отклики/);
  assert.match(html, /Сравнить отклик Исполнитель a/);
  assert.doesNotMatch(html, /Индекс доверия|Безопасная сделка|Эталон/);
});

// === 7.docx: display durations faithfully and hide the old response cutoff. ===
test('project conditions show publication and full stage but no response cutoff',()=>{
 const {LiveOrder}=screen('app/v2/_screens/live_order.jsx',owner,[order]);
 const html=renderToStaticMarkup(React.createElement(LiveOrder,{orderId:order.id,go(){}}));
 assert.match(html,/Опубликован 24\.11\.2026/);
 assert.match(html,/Рабочая документация/);
 assert.doesNotMatch(html,/01\.12\.2026|До 01|Срок по согласованию/);
});
test('owner responses show days and preserve a legacy calendar proposal',()=>{
 const responses=[{id:'new',orderId:order.id,designerId:'e1',designerName:'Новый',sections:['АР'],proposedDurationDays:'45'}, {id:'old',orderId:order.id,designerId:'e2',designerName:'Старый',sections:['АР'],proposedDeadline:'2026-12-20'}];
 const {LiveOrder}=screen('app/v2/_screens/live_order.jsx',owner,[order],{responses});
 const html=renderToStaticMarkup(React.createElement(LiveOrder,{orderId:order.id,go(){}}));
 assert.match(html,/45 дн\./);assert.match(html,/20\.12\.2026/);assert.doesNotMatch(html,/Дата не распознана/);
});
