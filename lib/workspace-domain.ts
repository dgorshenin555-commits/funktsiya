import type { Order, OrderResponse, User } from './types';
import { DIRECTIONS, getDirectionSections } from './directions';

// === Локальная модель: заявки, команда, диалог и неизменяемые версии результатов ===
export interface WorkspaceOrder extends Order { direction?: string; paused?: boolean; archived?: boolean; demo?: boolean; requirements?: string; contactName?: string; candidateIds?: string[]; }
export interface Member {id:string;orderId:string;userId:string;userName:string;sections:string[];status:'invited'|'active'|'declined'|'removed';budget?:string;deadline?:string;durationDays?:string;createdAt:string;}
export interface Response extends OrderResponse {sections:string[];}
export interface Attachment {id:string;orderId:string;name:string;size:number;type:string;authorId:string;scope:'source'|'message'|'result';createdAt:string;hidden?:boolean;}
export interface Message {id:string;orderId:string;authorId:string;authorName:string;text:string;attachmentIds:string[];createdAt:string;}
export interface Submission {id:string;orderId:string;section:string;authorId:string;text:string;attachmentIds:string[];version:number;status:'submitted'|'revision'|'accepted';reviewComment?:string;createdAt:string;reviewedAt?:string;}
export interface Change {id:string;orderId:string;memberId?:string;patch:Record<string,any>;before:Record<string,any>;reason:string;requiredApprovers:string[];approvedBy:string[];status:'pending'|'accepted'|'rejected';createdAt:string;}
export interface HistoryEvent {id:string;orderId:string;actorId:string;actorName:string;text:string;createdAt:string;}
export interface WorkspaceData {orders:WorkspaceOrder[];responses:Response[];members:Member[];messages:Message[];submissions:Submission[];changes:Change[];attachments:Attachment[];events:HistoryEvent[];}
export type Command = {type:string;[key:string]:any};
export const emptyWorkspace = ():WorkspaceData => ({orders:[],responses:[],members:[],messages:[],submissions:[],changes:[],attachments:[],events:[]});
export const isExecutor = (u:User|null|undefined) => !!u && (u.role==='designer'||u.role==='expert');
export const uid = () => crypto.randomUUID();
function rule(ok:unknown,message:string):asserts ok {if(!ok)throw new Error(message);}
const text = (v:unknown) => typeof v==='string' ? v.trim() : '';
// === Days remain decimal text: no calendar conversion or arbitrary upper bound. ===
function duration(v:unknown):string {const value=text(v);rule(v===undefined||v===''||(typeof v==='string'&&/^[0-9]+$/.test(v)),'Срок в днях должен состоять только из цифр');return value;}
const distinct = (v:unknown):string[] => Array.isArray(v)?[...new Set(v.filter((s):s is string=>typeof s==='string'&&!!s.trim()).map(s=>s.trim()))]:[];
const liveMember = (m:Member) => m.status==='active'||m.status==='invited';
const editable=['title','description','objectType','region','stage','direction','sections','scale','budget','deadline','requirements','contactName'];
const simple=['title','region','contactName'];

// === Доступ внутри локального тестового контура ===
// Проверки применяются и к командам, и к чтению файлов: скрытой кнопки недостаточно.
export function canParticipate(d:WorkspaceData,o:WorkspaceOrder,userId:string):boolean {
  return o.customerId===userId||d.members.some(m=>m.orderId===o.id&&m.userId===userId&&liveMember(m))||d.responses.some(r=>r.orderId===o.id&&r.designerId===userId);
}
// === Общий чат видят заказчик и команда; отклик не раскрывает рабочую переписку. ===
export function canUseProjectChat(d:WorkspaceData,o:WorkspaceOrder,userId:string):boolean {
  return o.customerId===userId || d.members.some(m=>m.orderId===o.id&&m.userId===userId&&liveMember(m));
}
export function directionOf(o:Partial<WorkspaceOrder>):string {return o.direction || (o.stage==='RD'?'rd':'pd');}
function validOrder(o:WorkspaceOrder) {
  rule(text(o.title),'Укажите название заявки');
  rule(['commercial','private','industrial','residential','linear','buildings'].includes(o.objectType),'Выберите тип объекта');
  rule(['single','team','org'].includes(o.scale),'Выберите тип привлечения');
  rule(DIRECTIONS.some(d=>d.code===directionOf(o)),'Выберите направление работ');
  rule(o.sections.length>0,'Выберите хотя бы один раздел');
  const allowed=getDirectionSections(directionOf(o) as any,o.objectType==='linear'?'linear_object':'capital_building').map(s=>s.code||s.number);
  rule(o.sections.every(s=>allowed.includes(s)),'Разделы не соответствуют направлению и типу объекта');
}
function accepted(d:WorkspaceData,o:WorkspaceOrder,section:string) {return d.submissions.some(s=>s.orderId===o.id&&s.section===section&&s.status==='accepted');}
function cleanPatch(p:Record<string,any>,keys:string[]) {
  const result:Record<string,any>={};
  rule(p&&typeof p==='object'&&!Array.isArray(p),'Нет изменений');
  for(const k of Object.keys(p)) {rule(keys.includes(k),'Это поле нельзя изменить: '+k);result[k]=k==='sections'?distinct(p[k]):k==='durationDays'?duration(p[k]):text(p[k]);}
  rule(Object.keys(result).length>0,'Нет изменений');return result;
}
function validatePatch(d:WorkspaceData,o:WorkspaceOrder,p:Record<string,any>) {
  const next={...o,...p};
  validOrder(next);
  if(o.scale==='team'&&next.scale!=='team')rule(d.members.filter(m=>m.orderId===o.id&&liveMember(m)).length<=1,'В команде несколько участников: сначала завершите или снимите назначения');
  const dropped=o.sections.filter(s=>!next.sections.includes(s));
  rule(dropped.every(s=>!accepted(d,o,s)),'Принятые разделы нельзя исключить; создайте отдельный запрос на дополнительные работы');
}
function updateOrder(d:WorkspaceData,o:WorkspaceOrder,p:Record<string,any>){
  validatePatch(d,o,p);Object.assign(o,p);
  // При согласованном исключении разделов снимаем привязки, но не удаляем версии результата.
  for(const m of d.members.filter(m=>m.orderId===o.id&&liveMember(m))){m.sections=m.sections.filter(s=>o.sections.includes(s));if(!m.sections.length)m.status='removed';}
  // Исключение непринятого объёма может оставить только уже принятые разделы.
  if(o.sections.length&&o.sections.every(sec=>accepted(d,o,sec)))o.status='completed';
}

// === Атомарная команда: чистая функция, вызов только внутри транзакции репозитория ===
export function applyCommand(input:WorkspaceData,actor:User|null,command:Command,users:User[]=[]):WorkspaceData {
  rule(actor?.id,'Войдите в аккаунт');const user=actor;
  const d:WorkspaceData=structuredClone(input);
  const now=new Date().toISOString();
  const event=(orderId:string,message:string)=>d.events.push({id:uid(),orderId,actorId:user.id,actorName:user.name,text:message,createdAt:now});
  if(command.type==='createOrder') {
    rule(user.role==='customer','Заявки создаёт заказчик');
    const v=command.order||{};const id=text(v.id)||uid();rule(!d.orders.some(o=>o.id===id),'Эта заявка уже создана');
    const o:WorkspaceOrder={id,title:text(v.title),description:text(v.description),objectType:v.objectType,region:text(v.region),scale:v.scale,stage:v.stage||'PD',direction:v.direction||directionOf(v),sections:distinct(v.sections),specialists:distinct(v.specialists),budget:text(v.budget),deadline:text(v.deadline),requirements:text(v.requirements),contactName:text(v.contactName),customerId:user.id,customerName:user.name,status:v.status==='draft'?'draft':'published',responsesCount:0,createdAt:now};
    if(o.status!=='draft')validOrder(o);d.orders.unshift(o);event(id,o.status==='draft'?'Создан черновик':'Заявка опубликована');return d;
  }
  const response=command.responseId?d.responses.find(r=>r.id===command.responseId):undefined;
  const member=command.memberId?d.members.find(m=>m.id===command.memberId):undefined;
  const change=command.changeId?d.changes.find(c=>c.id===command.changeId):undefined;
  const file=command.attachmentId?d.attachments.find(f=>f.id===command.attachmentId):undefined;
  const submission=command.submissionId?d.submissions.find(s=>s.id===command.submissionId):undefined;
  const orderId=command.orderId||response?.orderId||member?.orderId||change?.orderId||file?.orderId||submission?.orderId||command.attachment?.orderId;
  const o=d.orders.find(x=>x.id===orderId);rule(o,'Заявка не найдена');
  // === Все переданные ссылки проверяем до прав и мутаций: нельзя подменить заявку ===
  const references: [string, {orderId:string}|undefined][] = [
    ['responseId',response],['memberId',member],['changeId',change],['attachmentId',file],['submissionId',submission],
  ];
  for(const [key,record] of references) if(command[key]!==undefined) {
    rule(record,'Объект по ссылке '+key+' не найден');
    rule(record.orderId===o.id,'Объект по ссылке '+key+' принадлежит другой заявке');
  }
  if(command.attachment!==undefined)rule(command.attachment?.orderId===o.id,'Файл принадлежит другой заявке');
  const owner=()=>rule(o.customerId===user.id,'Это действие доступно только заказчику заявки');
  const open=()=>rule(!o.paused&&!o.archived&&!['completed','cancelled','draft'].includes(o.status),'Заявка сейчас недоступна для работы');
  const access=()=>rule(canParticipate(d,o,user.id),'Диалог и файлы доступны только участникам заявки');
  const ownFiles=(ids:unknown,scope:'message'|'result')=>{const arr=distinct(ids);rule(arr.every(id=>d.attachments.some(f=>f.id===id&&f.orderId===o.id&&f.authorId===user.id&&f.scope===scope&&!f.hidden)),'Выбраны недоступные файлы');return arr;};
  const addMember=(target:User,sections:unknown,active:boolean)=>{
    rule(isExecutor(target),'Выберите зарегистрированного исполнителя');
    const secs=distinct(sections);rule(secs.length&&secs.every(s=>o.sections.includes(s)),'Выберите разделы из заявки');
    const current=d.members.filter(m=>m.orderId===o.id&&liveMember(m));
    rule(!current.some(m=>m.userId===target.id),'Этот исполнитель уже приглашён или назначен');
    rule(o.scale==='team'||current.length===0,'Для этой заявки допускается только один исполнитель');
    if(o.scale!=='team')rule(secs.length===o.sections.length,'Один исполнитель должен вести все разделы заявки');
    rule(!current.some(m=>m.sections.some(s=>secs.includes(s))),'Раздел уже закреплён за другим исполнителем');
    rule(!secs.some(s=>accepted(d,o,s)),'Принятые разделы нельзя назначить повторно');
    d.members.push({id:uid(),orderId:o.id,userId:target.id,userName:target.name,sections:secs,status:active?'active':'invited',budget:text(command.budget)||response?.proposedBudget,deadline:text(command.deadline)||response?.proposedDeadline,durationDays:command.durationDays===undefined?response?.proposedDurationDays:duration(command.durationDays),createdAt:now});
    if(active){o.status='in_progress';if(o.scale!=='team'){o.assignedDesignerId=target.id;o.assignedDesignerName=target.name;}}
    event(o.id,(active?'Назначен исполнитель: ':'Приглашён исполнитель: ')+target.name+' · '+secs.join(', '));
  };
  switch(command.type) {
    // Список кандидатов — только выбор заказчика, без назначения и прав участника.
    case 'toggleCandidate': owner();rule(!o.archived,'Заявка в архиве'); {
      const ids=o.candidateIds||[];
      if(ids.includes(command.userId))o.candidateIds=ids.filter(id=>id!==command.userId);
      else {rule(users.some(u=>u.id===command.userId&&u.id!==o.customerId&&isExecutor(u)),'Выберите зарегистрированного исполнителя');o.candidateIds=[...ids,command.userId];}
    } break;
    case 'respond': {
      open();rule(isExecutor(user)&&user.id!==o.customerId,'Отклик доступен исполнителю на чужую заявку');
      rule(o.status==='published'||o.scale==='team','Исполнитель уже выбран');
      rule(text(command.message),'Напишите предложение');
      rule(!d.responses.some(r=>r.orderId===o.id&&r.designerId===user.id),'Вы уже откликались на эту заявку');
      const sections=distinct(command.sections?.length?command.sections:o.sections);rule(sections.length&&sections.every(s=>o.sections.includes(s)),'Выберите разделы из заявки');
      if(o.scale!=='team')rule(sections.length===o.sections.length,'Отклик на одного исполнителя должен охватывать все разделы');
      d.responses.push({id:uid(),orderId:o.id,designerId:user.id,designerName:user.name,designerCompany:user.company,message:text(command.message),sections,proposedBudget:text(command.budget),proposedDeadline:text(command.deadline),proposedDurationDays:duration(command.durationDays),createdAt:now});o.responsesCount=d.responses.filter(r=>r.orderId===o.id).length;event(o.id,'Получен отклик от '+user.name);break;
    }
    case 'invite': owner();open(); {const target=users.find(u=>u.id===command.userId);rule(target,'Исполнитель не найден');addMember(target,command.sections,false);} break;
    case 'assignResponse':owner();open();rule(response,'Отклик не найден');if(o.scale!=='team')rule(o.sections.every(s=>response.sections.includes(s)),'Отклик не охватывает все разделы: отправьте исполнителю приглашение на полный объём');rule(distinct(command.sections?.length?command.sections:response.sections).every(s=>response.sections.includes(s)),'Назначение не может расширять разделы отклика');{const target=users.find(u=>u.id===response.designerId)||({id:response.designerId,name:response.designerName,role:'designer'} as User);addMember(target,command.sections?.length?command.sections:(o.scale==='team'?response.sections:o.sections),o.scale!=='team');}break;
    case 'acceptInvite':case 'declineInvite':
      open();rule(member?.userId===user.id&&member.status==='invited','Приглашение недоступно');member.status=command.type==='acceptInvite'?'active':'declined';if(member.status==='active'){o.status='in_progress';if(o.scale!=='team'){o.assignedDesignerId=user.id;o.assignedDesignerName=user.name;}}event(o.id,member.status==='active'?'Приглашение принято: '+user.name:'Приглашение отклонено: '+user.name);break;
    case 'message':
      rule(canUseProjectChat(d,o,user.id),'Переписка доступна заказчику и команде проекта');rule(d.members.some(m=>m.orderId===o.id&&liveMember(m)),'Сначала пригласите участника проекта');rule(!o.archived,'Заявка в архиве');rule(text(command.text)||command.attachmentIds?.length,'Введите сообщение или прикрепите файл');d.messages.push({id:uid(),orderId:o.id,authorId:user.id,authorName:user.name,text:text(command.text),attachmentIds:ownFiles(command.attachmentIds,'message'),createdAt:now});break;
    case 'addAttachment': {
      const f=command.attachment as Attachment;access();rule(!o.archived,'Заявка в архиве');rule(['source','message','result'].includes(f.scope),'Неверный тип файла');rule(f.id&&f.authorId===user.id&&f.size>=0&&text(f.name),'Неверные данные файла');rule(!d.attachments.some(x=>x.id===f.id),'Файл уже существует');
      if(f.scope==='message')rule(canUseProjectChat(d,o,user.id),'Переписка доступна заказчику и команде проекта');
      if(f.scope==='source')owner();if(f.scope==='result'){open();rule(d.members.some(m=>m.orderId===o.id&&m.userId===user.id&&m.status==='active'),'Результат загружает назначенный исполнитель');}
      d.attachments.push({...f,createdAt:now});event(o.id,'Прикреплён файл «'+f.name+'»');break;
    }
    case 'hideAttachment':access();rule(file&&(file.authorId===user.id||o.customerId===user.id),'Файл недоступен');rule(!d.submissions.some(s=>s.attachmentIds.includes(file.id))&&!d.messages.some(m=>m.attachmentIds.includes(file.id)),'Использованный файл остаётся в истории; добавьте новую версию');file.hidden=true;event(o.id,'Файл скрыт из текущего списка: '+file.name);break;
    case 'submit': {
      open();const section=text(command.section);rule(d.members.some(m=>m.orderId===o.id&&m.userId===user.id&&m.status==='active'&&m.sections.includes(section)),'Этот раздел за вами не закреплён');
      const prev=d.submissions.filter(s=>s.orderId===o.id&&s.section===section);const last=prev.at(-1);rule(!last||last.status==='revision','Раздел уже на проверке или принят');const files=ownFiles(command.attachmentIds,'result');rule(text(command.text)||files.length,'Добавьте описание результата или файл');
      d.submissions.push({id:uid(),orderId:o.id,section,authorId:user.id,text:text(command.text),attachmentIds:files,version:(last?.version||0)+1,status:'submitted',createdAt:now});event(o.id,'Сдан раздел '+section+', версия '+((last?.version||0)+1));break;
    }
    case 'review': {
      owner();rule(!o.archived&&o.status!=='cancelled','Заявка недоступна');const s=d.submissions.find(s=>s.id===command.submissionId&&s.orderId===o.id);rule(s&&s.status==='submitted','Эта версия уже рассмотрена');rule(['accept','revision'].includes(command.decision),'Выберите решение');if(command.decision==='revision')rule(text(command.comment),'Укажите замечания для доработки');s.status=command.decision==='accept'?'accepted':'revision';s.reviewComment=text(command.comment);s.reviewedAt=now;
      if(o.sections.length&&o.sections.every(sec=>accepted(d,o,sec)))o.status='completed';event(o.id,(s.status==='accepted'?'Принят раздел ':'Возврат на доработку: ')+s.section+', версия '+s.version+(s.reviewComment?' · '+s.reviewComment:''));break;
    }
    case 'editOrder': {
      owner();rule(!o.archived&&!['completed','cancelled'].includes(o.status),'Заявка закрыта');const p=cleanPatch(command.patch,editable);const assigned=d.members.some(m=>m.orderId===o.id&&liveMember(m));rule(!assigned||Object.keys(p).every(k=>simple.includes(k)),'Изменение условий требует согласования с исполнителями');updateOrder(d,o,p);event(o.id,'Изменены поля: '+Object.keys(p).join(', '));break;
    }
    case 'proposeChange': {
      owner();open();const p=cleanPatch(command.patch,member?['budget','deadline','durationDays','sections']:editable);if(!member)validatePatch(d,o,p);else {rule(liveMember(member),'Назначение уже снято');rule(!('sections'in p),'Для изменения разделов снимите назначение и согласуйте новое');}
      rule(text(command.reason),'Объясните причину изменения');const approvers=distinct(member?[member.userId]:d.members.filter(m=>m.orderId===o.id&&liveMember(m)).map(m=>m.userId));rule(approvers.length,'У заявки ещё нет назначенных исполнителей — измените её напрямую');const target: any=member||o;
      d.changes.push({id:uid(),orderId:o.id,memberId:member?.id,patch:p,before:Object.fromEntries(Object.keys(p).map(k=>[k,target[k]])),reason:text(command.reason),requiredApprovers:approvers,approvedBy:[],status:'pending',createdAt:now});event(o.id,'Предложено изменение условий: '+text(command.reason));break;
    }
    case 'voteChange': {
      open();rule(change?.status==='pending'&&change.requiredApprovers.includes(user.id),'Нет изменений, ожидающих вашего согласия');rule(!change.approvedBy.includes(user.id),'Вы уже согласовали изменение');
      // === Голосование действительно только для актуального состава затронутых участников ===
      const affected=change.memberId?d.members.filter(m=>m.id===change.memberId&&m.orderId===o.id&&liveMember(m)):d.members.filter(m=>m.orderId===o.id&&liveMember(m));
      const approvers=distinct(affected.map(m=>m.userId));
      rule(approvers.length===change.requiredApprovers.length&&change.requiredApprovers.every(id=>approvers.includes(id)),'Состав участников изменился: заказчику нужно создать новое предложение');
      if(!command.accept){change.status='rejected';event(o.id,'Изменение условий отклонено: '+user.name);break;}
      const target:any=change.memberId?d.members.find(m=>m.id===change.memberId):o;rule(target,'Назначение не найдено');rule(Object.keys(change.before).every(k=>JSON.stringify(target[k])===JSON.stringify(change.before[k])),'Условия уже изменились: заказчику нужно создать новое предложение');
      if(change.memberId)rule(liveMember(target),'Назначение уже снято');
      change.approvedBy.push(user.id);if(change.requiredApprovers.every(id=>change.approvedBy.includes(id))){if(change.memberId)Object.assign(target,change.patch);else updateOrder(d,o,change.patch);change.status='accepted';event(o.id,'Изменение условий согласовано всеми участниками');}else event(o.id,'Изменение согласовано: '+user.name);break;
    }
    case 'removeMember':owner();rule(!o.archived&&!['completed','cancelled'].includes(o.status),'Заявка закрыта');rule(member&&liveMember(member),'Назначение недоступно');rule(text(command.reason),'Укажите причину снятия');rule(!member.sections.some(s=>accepted(d,o,s)),'Участник имеет принятые разделы; история назначения сохраняется');member.status='removed';if(o.assignedDesignerId===member.userId){delete o.assignedDesignerId;delete o.assignedDesignerName;o.status='published';}event(o.id,'Назначение снято: '+member.userName+' · '+text(command.reason));break;
    case 'pauseOrder':owner();open();rule(text(command.reason),'Укажите причину приостановки');o.paused=true;event(o.id,'Работы приостановлены: '+text(command.reason));break;
    case 'resumeOrder':owner();rule(o.paused&&!o.archived&&!['completed','cancelled'].includes(o.status),'Заявка не приостановлена');o.paused=false;event(o.id,'Работы возобновлены');break;
    case 'cancelOrder':owner();rule(!o.archived&&!['completed','cancelled'].includes(o.status),'Заявка уже закрыта');rule(text(command.reason),'Укажите причину отмены');o.status='cancelled';o.paused=false;event(o.id,'Заявка отменена: '+text(command.reason));break;
    case 'archiveOrder':owner();rule(['completed','cancelled'].includes(o.status),'В архив переносятся завершённые и отменённые заявки');o.archived=true;event(o.id,'Заявка перенесена в архив');break;
    case 'deleteDraft':owner();rule(o.status==='draft'&&!d.responses.some(r=>r.orderId===o.id),'Удаляется только черновик без откликов');d.orders=d.orders.filter(x=>x.id!==o.id);break;
    default:throw new Error('Неизвестное действие: '+command.type);
  }
  return d;
}
