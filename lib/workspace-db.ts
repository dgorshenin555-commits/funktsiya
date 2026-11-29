import type { User } from './types';
import { MOCK_ORDERS, MOCK_RESPONSES } from './mock-data';
import { applyCommand, canParticipate, canUseProjectChat, emptyWorkspace, uid, type Attachment, type Command, type WorkspaceData } from './workspace-domain';

// === Общая база вкладок: команды и файлы фиксируются одной транзакцией ===
let connection: Promise<IDBDatabase> | undefined;
const channel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('funktsiya-workspace') : null;
const listeners = new Set<() => void>();
channel?.addEventListener('message', () => listeners.forEach(f => f()));
function announce() { listeners.forEach(f => f()); channel?.postMessage('updated'); }
export function subscribeWorkspace(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function database() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve,reject) => {
    const req = indexedDB.open('funktsiya-workspace-v1',1);
    req.onupgradeneeded = () => { req.result.createObjectStore('state'); req.result.createObjectStore('blobs'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { connection=undefined; reject(new Error('Не удалось открыть локальную базу')); };
    req.onblocked = () => reject(new Error('Закройте старые вкладки приложения и повторите'));
  });
  return connection;
}
export function publicUsers(): User[] {
  const rows = JSON.parse(localStorage.getItem('pm_users') || '[]');
  return rows.map(({password,recoveryCode,...user}: User) => user);
}
function migrated(): WorkspaceData {
  const d=emptyWorkspace();
  const old=JSON.parse(localStorage.getItem('pm_state') || '{}');
  d.orders=(Array.isArray(old.orders)?old.orders:MOCK_ORDERS).map((o:any)=>({...o,direction:o.direction||(o.stage==='RD'?'rd':'pd'),demo:MOCK_ORDERS.some(m=>m.id===o.id)}));
  d.responses=(Array.isArray(old.responses)?old.responses:MOCK_RESPONSES).map((r:any)=>({...r,sections:r.sections||d.orders.find(o=>o.id===r.orderId)?.sections||[]}));
  for(const o of d.orders) if(o.assignedDesignerId) d.members.push({id:uid(),orderId:o.id,userId:o.assignedDesignerId,userName:o.assignedDesignerName||'Исполнитель',sections:[...o.sections],status:'active',createdAt:o.createdAt});
  return d;
}
// === Инициализация без автоматической перезаписи: пустая база тоже является данными ===
export async function readWorkspace(): Promise<WorkspaceData> {
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('state','readwrite'), store=tx.objectStore('state');
    let data:WorkspaceData;
    const req=store.get('current');
    req.onsuccess=()=>{try{data=req.result??migrated();if(!req.result)store.put(data,'current');}catch(e){tx.abort();reject(e);}};
    tx.oncomplete=()=>resolve(data);
    tx.onabort=()=>reject(tx.error||new Error('Чтение базы прервано'));
  });
}
export async function commitWorkspace(actor:User|null,command:Command,file?:File):Promise<WorkspaceData> {
  const db=await database();
  const users=publicUsers();
  const currentActor=actor ? users.find(u=>u.id===actor.id)||null : null;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['state','blobs'],'readwrite'), state=tx.objectStore('state');
    let data:WorkspaceData, failure:unknown;
    state.get('current').onsuccess=e=>{try{
      data=applyCommand((e.target as IDBRequest).result??migrated(),currentActor,command,users);
      if(file)tx.objectStore('blobs').put(file,command.attachment.id);
      state.put(data,'current');
    }catch(err){failure=err;tx.abort();}};
    tx.oncomplete=()=>{announce();resolve(data);};
    tx.onabort=()=>reject(failure||tx.error||new Error('Не удалось сохранить изменения'));
  });
}
export async function uploadWorkspace(actor:User|null,orderId:string,file:File,scope:Attachment['scope']) {
  if(!actor)throw new Error('Войдите в аккаунт');
  const attachment:Attachment={id:uid(),orderId,name:file.name,size:file.size,type:file.type,authorId:actor.id,scope,createdAt:new Date().toISOString()};
  await commitWorkspace(actor,{type:'addAttachment',attachment},file);
  return attachment;
}
// === Файл выдаётся только участнику заявки; байты хранятся отдельно от метаданных ===
export async function downloadWorkspace(actor:User|null,id:string) {
  const data=await readWorkspace(), attachment=data.attachments.find(a=>a.id===id&&!a.hidden);
  const order=data.orders.find(o=>o.id===attachment?.orderId);
  if(!actor||!order||!attachment||!canParticipate(data,order,actor.id))throw new Error('Нет доступа к файлу');
  // Рабочие вложения и незавершённые загрузки не раскрываются другим откликнувшимся.
  if(attachment.scope!=='source'&&attachment.authorId!==actor.id) {
    if(!canUseProjectChat(data,order,actor.id))throw new Error('Нет доступа к рабочему файлу');
    const shared=data.messages.some(m=>m.attachmentIds.includes(id))||data.submissions.some(s=>s.attachmentIds.includes(id));
    if(!shared)throw new Error('Файл ещё не отправлен');
  }
  const db=await database();
  const blob=await new Promise<Blob>((resolve,reject)=>{const req=db.transaction('blobs').objectStore('blobs').get(id);req.onsuccess=()=>req.result?resolve(req.result):reject(new Error('Файл не найден в локальной базе'));req.onerror=()=>reject(req.error);});
  const url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download=attachment.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
