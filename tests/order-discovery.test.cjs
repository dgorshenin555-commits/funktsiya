// === 5.docx: exercise actual screens, with no persistence or real user data ===
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const matching = require('../lib/order-matching.ts');
const directions = require('../lib/directions.ts');
const actor = {id:'executor',role:'designer',name:'Исполнитель',executorCategories:['designer']};
const order = {id:'project',customerId:'customer',customerName:'Заказчик',title:'Проверяемая заявка',description:'Задание',objectType:'commercial',stage:'RD',direction:'rd',scale:'single',sections:['АР'],status:'published'};
function render(file, component, user=actor, orders=[order], extra={}) {
  const registry = {}, exports = {};
  const data = {orders,responses:[],members:[],messages:[],attachments:[],submissions:[],changes:[],events:[],...extra};
  const mocks = {
    react:React, './registry':{SCREENS:registry}, './links':{authUrl:()=>'/v2/auth'},
    '@/lib/order-matching':matching, '@/lib/directions':directions,
    '@/lib/store':{useApp:()=>({user})},
    '@/lib/workspace-context':{useWorkspace:()=>({data,users:[],ready:true})},
    '@/lib/constants':{OBJECT_TYPE_LABELS:{commercial:'Коммерческий'},STAGE_LABELS:{RD:'РД'},SCALE_LABELS:{single:'Один специалист'}},
    '../_assets':{IMG:{}}, '../../_orders/icons':{Icon:()=>null}, './workspace-hub':{},
  };
  const source = fs.readFileSync('app/v2/_screens/'+file,'utf8') + (component==='Reqs' ? '\nexport {Reqs};' : '');
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText,{exports,require:name=>{
    if(name.endsWith('.css')) return {};
    if(mocks[name]) return mocks[name];
    throw new Error('Unexpected dependency '+name);
  }});
  return renderToStaticMarkup(React.createElement(exports[component] || registry[component],{user,go(){},openLive(){},orderId:order.id,isExecutor:user?.role==='designer',pubs:orders.map(o=>({...o,source:o,t:o.title,city:'Москва',type:'Коммерческий',secs:o.sections,resp:0}))}));
}
test('dashboard does not recommend sectioned projects to an empty profile',()=>{
  const html=render('workspace-hub.jsx','WorkspaceHub');
  assert.doesNotMatch(html,/Проверяемая заявка/);
  assert.match(html,/Подходящие заявки/);
});
test('application list starts with profile filter enabled and no false matches',()=>{
  const html=render('new_design.jsx','Reqs');
  assert.match(html,/Мои направления и разделы/);
  assert.match(html,/type="checkbox"[^>]*checked=""/);
  assert.doesNotMatch(html,/Проверяемая заявка/);
});
test('matching project is visible with a filled profile',()=>{
  assert.match(render('new_design.jsx','Reqs',{...actor,directionSpecializations:[{direction:'rd',objectType:'capital_building',sections:['АР']}]}),/Проверяемая заявка/);
});
test('detail has a visible response CTA before hidden tabs',()=>{
  const html=render('live_order.jsx','LiveOrder');
  assert.match(html.split('hidden=""')[0],/>Откликнуться</);
});
test('response CTA is absent for owner, a repeated response and a closed project',()=>{
  assert.doesNotMatch(render('live_order.jsx','LiveOrder',{id:'customer',role:'customer'}),/>Откликнуться</);
  assert.doesNotMatch(render('live_order.jsx','LiveOrder',actor,[order],{responses:[{id:'response',orderId:order.id,designerId:actor.id,designerName:actor.name,sections:['АР']}]}),/>Откликнуться</);
  assert.doesNotMatch(render('live_order.jsx','LiveOrder',actor,[{...order,status:'completed'}]),/>Откликнуться</);
});

// === 7.docx: the real public list has top controls and no route into demo data. ===
test('application catalog exposes filters and view controls but no demo entry points',()=>{
 const html=render('new_design.jsx','Reqs',null,[order,{...order,id:'demo',title:'Демо-заявка',demo:true}]);
 assert.match(html,/aria-label="Фильтры заявок"/);assert.match(html,/aria-label="Вид заявок"/);
 assert.match(html,/>Список</);assert.match(html,/>Карточки</);assert.match(html,/Проверяемая заявка/);
 assert.doesNotMatch(html,/Демо-заявка|Демо-витрина|Показать демонстрационные|Срок:/);
 assert.ok(html.indexOf('requests-toolbar')<html.indexOf('application-grid'));
});
