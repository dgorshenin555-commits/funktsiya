const ts = require('typescript');
require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(require('fs').readFileSync(filename, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, filename);
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {emptyWorkspace, applyCommand} = require('../lib/workspace-domain.ts');
const customer={id:'c',name:'Заказчик',role:'customer'};
const first={id:'e1',name:'Первый',role:'expert',executorCategories:['calculator']};
const second={id:'e2',name:'Второй',role:'designer',executorCategories:['designer']};
const outsiders={id:'x',name:'Посторонний',role:'customer'};
const users=[customer,first,second,outsiders];
function send(d,u,c){return applyCommand(d,u,c,users);}
function project(scale='team') {return send(emptyWorkspace(),customer,{type:'createOrder',order:{id:'o',title:'Проект',description:'Задание',objectType:'commercial',region:'',direction:'pd',stage:'PD',scale,sections:['АР','КР'],status:'published'}});}
function active(){let d=project();d=send(d,first,{type:'respond',orderId:'o',message:'Могу',sections:['АР']});const r=d.responses[0];d=send(d,customer,{type:'assignResponse',responseId:r.id,sections:['АР']});d=send(d,first,{type:'acceptInvite',memberId:d.members[0].id});return d;}

// === 4.docx: candidates do not receive team access; chat has actual recipients ===
test('список кандидатов проекта меняет только владелец, без назначения и доступа',()=>{
  const original=project();
  let d=send(original,customer,{type:'toggleCandidate',orderId:'o',userId:first.id});
  assert.deepEqual(d.orders[0].candidateIds,[first.id]);
  assert.equal(d.members.length,0);
  assert.equal(original.orders[0].candidateIds,undefined);
  assert.throws(()=>send(d,first,{type:'toggleCandidate',orderId:'o',userId:second.id}));
  assert.throws(()=>send(d,customer,{type:'toggleCandidate',orderId:'o',userId:outsiders.id}));
  assert.deepEqual(send(d,customer,{type:'toggleCandidate',orderId:'o',userId:first.id}).orders[0].candidateIds,[]);
});
test('общий чат доступен команде, а отклик и список кандидатов не дают доступа',()=>{
  assert.throws(()=>send(project(),customer,{type:'message',orderId:'o',text:'Некому читать'}),/участник/);
  let d=send(active(),second,{type:'respond',orderId:'o',message:'Предложение',sections:['КР']});
  assert.throws(()=>send(d,second,{type:'message',orderId:'o',text:'Не в команде'}),/команд/);
  d=send(d,first,{type:'message',orderId:'o',text:'Привет команде'});
  assert.equal(d.messages[0].text,'Привет команде');
  d=send(d,customer,{type:'removeMember',memberId:d.members[0].id,reason:'Выход'});
  assert.throws(()=>send(d,first,{type:'message',orderId:'o',text:'Уже вышел'}),/команд/);
});
test('не-заказчик не создаёт заявку',()=>assert.throws(()=>send(emptyWorkspace(),first,{type:'createOrder',order:{}})));
test('все категории исполнителей могут откликаться',()=>assert.equal(send(project(),first,{type:'respond',orderId:'o',message:'Расчётчик',sections:['АР']}).responses.length,1));
test('двойной отклик блокируется',()=>{let d=send(project(),first,{type:'respond',orderId:'o',message:'Да',sections:['АР']});assert.throws(()=>send(d,first,{type:'respond',orderId:'o',message:'Да',sections:['АР']}));});
test('команда требует согласия приглашённого',()=>{let d=project();d=send(d,customer,{type:'invite',orderId:'o',userId:first.id,sections:['АР']});assert.equal(d.members[0].status,'invited');assert.throws(()=>send(d,second,{type:'acceptInvite',memberId:d.members[0].id}));assert.equal(send(d,first,{type:'acceptInvite',memberId:d.members[0].id}).members[0].status,'active');});
test('нельзя назначить тот же раздел второму участнику',()=>{let d=active();assert.throws(()=>send(d,customer,{type:'invite',orderId:'o',userId:second.id,sections:['АР']}));});
test('исполнитель сдаёт только собственный раздел',()=>{let d=active();assert.throws(()=>send(d,first,{type:'submit',orderId:'o',section:'КР',text:'Чужое'}));});
test('многократные возвраты не стирают версии',()=>{let d=active();for(let i=0;i<3;i++){d=send(d,first,{type:'submit',orderId:'o',section:'АР',text:'Версия '+i,attachmentIds:[]});let s=d.submissions.at(-1);d=send(d,customer,{type:'review',orderId:'o',submissionId:s.id,decision:'revision',comment:'Поправить '+i});}d=send(d,first,{type:'submit',orderId:'o',section:'АР',text:'Итог'});assert.equal(d.submissions.length,4);assert.equal(d.submissions.at(-1).version,4);});
test('пустая причина возврата запрещена',()=>{let d=send(active(),first,{type:'submit',orderId:'o',section:'АР',text:'Результат'});assert.throws(()=>send(d,customer,{type:'review',orderId:'o',submissionId:d.submissions[0].id,decision:'revision',comment:''}));});
test('заявка завершена только после приёмки всех разделов',()=>{let d=active();d=send(d,customer,{type:'invite',orderId:'o',userId:second.id,sections:['КР']});d=send(d,second,{type:'acceptInvite',memberId:d.members[1].id});for(const [u,s] of [[first,'АР'],[second,'КР']]){d=send(d,u,{type:'submit',orderId:'o',section:s,text:'Готово'});d=send(d,customer,{type:'review',orderId:'o',submissionId:d.submissions.at(-1).id,decision:'accept'});if(s==='АР')assert.notEqual(d.orders[0].status,'completed');}assert.equal(d.orders[0].status,'completed');assert.throws(()=>send(d,second,{type:'submit',orderId:'o',section:'КР',text:'Перезапись'}));});
test('посторонний не меняет/не отменяет заявку и не пишет в диалог',()=>{const d=active();for(const c of [{type:'editOrder',orderId:'o',patch:{title:'Взлом'}},{type:'cancelOrder',orderId:'o',reason:'Нет'},{type:'message',orderId:'o',text:'Нет'}])assert.throws(()=>send(d,outsiders,c));});
test('после назначения бюджет требует согласия, название меняется с историей',()=>{let d=active();assert.throws(()=>send(d,customer,{type:'editOrder',orderId:'o',patch:{budget:'1 ₽'}}));d=send(d,customer,{type:'editOrder',orderId:'o',patch:{title:'Другое имя'}});assert.equal(d.orders[0].title,'Другое имя');assert.ok(d.events.length);d=send(d,customer,{type:'proposeChange',orderId:'o',patch:{budget:'200 ₽'},reason:'Новый объём'});assert.notEqual(d.orders[0].budget,'200 ₽');d=send(d,first,{type:'voteChange',changeId:d.changes[0].id,accept:true});assert.equal(d.orders[0].budget,'200 ₽');});
test('отказ от изменения сохраняет старые условия',()=>{let d=send(active(),customer,{type:'proposeChange',orderId:'o',patch:{deadline:'2026-12-01'},reason:'Срок'});d=send(d,first,{type:'voteChange',changeId:d.changes[0].id,accept:false});assert.notEqual(d.orders[0].deadline,'2026-12-01');assert.equal(d.changes[0].status,'rejected');});
test('пауза блокирует сдачу; отмена сохраняет историю',()=>{let d=send(active(),customer,{type:'pauseOrder',orderId:'o',reason:'Ждём данные'});assert.throws(()=>send(d,first,{type:'submit',orderId:'o',section:'АР',text:'Нет'}));d=send(d,customer,{type:'resumeOrder',orderId:'o'});d=send(d,customer,{type:'cancelOrder',orderId:'o',reason:'Не нужен'});assert.equal(d.orders.length,1);assert.equal(d.orders[0].status,'cancelled');assert.ok(d.events.length);});
test('нельзя удалить опубликованную заявку',()=>assert.throws(()=>send(project(),customer,{type:'deleteDraft',orderId:'o'})));

// === Regression: every supplied foreign key must exist and belong to the selected order ===
test('чужие и отсутствующие ссылки отклоняются до изменения заявки',()=>{
  let d=active();
  d=send(d,customer,{type:'proposeChange',orderId:'o',patch:{budget:'200'},reason:'Условия'});
  d=send(d,first,{type:'submit',orderId:'o',section:'АР',text:'Версия'});
  d=send(d,customer,{type:'addAttachment',attachment:{id:'file',orderId:'o',authorId:customer.id,name:'source.txt',size:1,scope:'source'}});
  d=send(d,outsiders,{type:'createOrder',order:{...d.orders[0],id:'foreign'}});
  const refs={responseId:d.responses[0].id,memberId:d.members[0].id,changeId:d.changes[0].id,attachmentId:'file',submissionId:d.submissions[0].id};
  for(const [key,id] of Object.entries(refs)){
    assert.throws(()=>send(d,outsiders,{type:'editOrder',orderId:'foreign',patch:{title:'Changed'},[key]:id}),/другой заявке/,key);
    assert.throws(()=>send(d,customer,{type:'editOrder',orderId:'o',patch:{title:'Changed'},[key]:'missing'}),/не найден/i,key);
  }
  assert.throws(()=>send(d,outsiders,{type:'removeMember',orderId:'foreign',memberId:refs.memberId,reason:'Remove'}),/другой заявке/);
  assert.throws(()=>send(d,outsiders,{type:'addAttachment',orderId:'foreign',attachment:{id:'wrong',orderId:'o',authorId:outsiders.id,name:'x',size:1,scope:'source'}}),/другой заявке/);
});

// === Regression: proposals must use the current set of affected live participants ===
test('добавление и снятие участников требуют нового предложения перед голосованием',()=>{
  for(const accept of [true,false]){
    let d=send(active(),customer,{type:'proposeChange',orderId:'o',patch:{budget:'200'},reason:'Условия'});
    const changeId=d.changes[0].id;
    d=send(d,customer,{type:'invite',orderId:'o',userId:second.id,sections:['КР']});
    assert.throws(()=>send(d,first,{type:'voteChange',changeId,accept}),/Состав участников изменился.*новое предложение/);
  }
  let d=active();
  d=send(d,customer,{type:'invite',orderId:'o',userId:second.id,sections:['КР']});
  d=send(d,customer,{type:'proposeChange',orderId:'o',patch:{budget:'200'},reason:'Условия'});
  const changeId=d.changes[0].id;
  d=send(d,second,{type:'declineInvite',memberId:d.members[1].id});
  assert.throws(()=>send(d,first,{type:'voteChange',changeId,accept:true}),/Состав участников изменился.*новое предложение/);
});
test('личное предложение не зависит от остальных участников, но требует живого назначения',()=>{
  let d=active();const memberId=d.members[0].id;
  d=send(d,customer,{type:'proposeChange',memberId,patch:{budget:'200'},reason:'Личные условия'});
  const changeId=d.changes[0].id;
  d=send(d,customer,{type:'invite',orderId:'o',userId:second.id,sections:['КР']});
  assert.equal(send(d,first,{type:'voteChange',changeId,accept:true}).members[0].budget,'200');
  d=send(d,customer,{type:'removeMember',memberId,reason:'Замена'});
  assert.throws(()=>send(d,first,{type:'voteChange',changeId,accept:true}),/Состав участников изменился.*новое предложение/);
});

// === Regression: removal cannot reopen closed or archived orders ===
test('снятие исполнителя запрещено в закрытой или архивной заявке',()=>{
  let d=send(project('single'),first,{type:'respond',orderId:'o',message:'Все разделы'});
  d=send(d,customer,{type:'assignResponse',responseId:d.responses[0].id});
  const memberId=d.members[0].id;
  for(const flags of [{status:'cancelled'},{status:'completed'},{archived:true}]){
    const closed=structuredClone(d);Object.assign(closed.orders[0],flags);
    assert.throws(()=>send(closed,customer,{type:'removeMember',memberId,reason:'Замена'}),/Заявка закрыта/);
  }
});

// === Regression: removing the final unaccepted section completes the remaining accepted scope ===
test('согласованное исключение непринятого раздела завершает заявку',()=>{
  let d=send(active(),first,{type:'submit',orderId:'o',section:'АР',text:'Итог'});
  d=send(d,customer,{type:'review',orderId:'o',submissionId:d.submissions[0].id,decision:'accept'});
  const history=structuredClone(d.submissions);
  d=send(d,customer,{type:'proposeChange',orderId:'o',patch:{sections:['АР']},reason:'КР больше не требуется'});
  d=send(d,first,{type:'voteChange',changeId:d.changes[0].id,accept:true});
  assert.equal(d.orders[0].status,'completed');
  assert.deepEqual(d.submissions,history);
});

test('выбор отклика не расширяет предложенный исполнителем объём',()=>{
  let d=send(project(),first,{type:'respond',orderId:'o',message:'Только АР',sections:['АР']});
  assert.throws(()=>send(d,customer,{type:'assignResponse',responseId:d.responses[0].id,sections:['КР']}));
  assert.throws(()=>send(project('single'),first,{type:'respond',orderId:'o',message:'Только АР',sections:['АР']}));
});

// === 7.docx: duration is independent of a calendar deadline and survives assignment. ===
test('срок отклика в днях сохраняется при назначении без превращения в дату',()=>{
 let d=send(project('single'),first,{type:'respond',orderId:'o',message:'Выполню',durationDays:'45'});
 assert.equal(d.responses[0].proposedDurationDays,'45');
 assert.equal(d.responses[0].proposedDeadline,'');
 d=send(d,customer,{type:'assignResponse',responseId:d.responses[0].id,sections:['АР','КР']});
 assert.equal(d.members[0].durationDays,'45');
});
test('срок в днях допускает только цифры без ограничения календарным форматом',()=>{
 for(const value of ['45 дней','-1','1.5','2026-12-01']) assert.throws(()=>send(project(),first,{type:'respond',orderId:'o',message:'Да',durationDays:value}),/цифр/);
 assert.equal(send(project(),first,{type:'respond',orderId:'o',message:'Да',durationDays:'3650'}).responses[0].proposedDurationDays,'3650');
});

test('изменение срока участника в днях проходит через согласование',()=>{
 let d=active();const id=d.members[0].id;
 d=send(d,customer,{type:'proposeChange',orderId:'o',memberId:id,patch:{durationDays:'60'},reason:'Дополнительный объём'});
 assert.equal(d.members[0].durationDays,'');
 d=send(d,first,{type:'voteChange',changeId:d.changes[0].id,accept:true});
 assert.equal(d.members[0].durationDays,'60');
});
