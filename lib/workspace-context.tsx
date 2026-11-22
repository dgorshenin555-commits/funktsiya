'use client';
import React,{createContext,useContext,useEffect,useRef,useState} from 'react';
import {useApp} from './store';
import {emptyWorkspace,type WorkspaceData,type Attachment,type Command} from './workspace-domain';
import type {User} from './types';
import {readWorkspace,publicUsers,subscribeWorkspace,commitWorkspace,uploadWorkspace,downloadWorkspace} from './workspace-db';

// === Рабочие экраны читают общий снимок; запись выполняется только явной командой ===
interface WorkspaceContextValue {data:WorkspaceData;users:User[];ready:boolean;error:string;run:(command:Command)=>Promise<WorkspaceData>;upload:(orderId:string,file:File,scope:Attachment['scope'])=>Promise<Attachment>;download:(id:string)=>Promise<void>;}
const Context=createContext<WorkspaceContextValue|null>(null);
export function WorkspaceProvider({children}:{children:React.ReactNode}) {
  const {user}=useApp();
  const [data,setData]=useState(emptyWorkspace),[users,setUsers]=useState<User[]>([]),[ready,setReady]=useState(false),[error,setError]=useState('');
  const generation=useRef(0);
  async function refresh(){const n=++generation.current;try{const next=await readWorkspace();if(n===generation.current){setData(next);setUsers(publicUsers());setReady(true);}}catch(e){setError(e instanceof Error?e.message:'Ошибка чтения');}}
  useEffect(()=>{void refresh();const unsub=subscribeWorkspace(()=>void refresh());const reload=()=>void refresh();window.addEventListener('storage',reload);window.addEventListener('focus',reload);return()=>{unsub();generation.current++;window.removeEventListener('storage',reload);window.removeEventListener('focus',reload);};},[]);
  useEffect(()=>{setUsers(publicUsers());},[user]);
  async function run(command:Command){try{const next=await commitWorkspace(user,command);++generation.current;setData(next);setError('');return next;}catch(e){setError(e instanceof Error?e.message:'Ошибка сохранения');throw e;}}
  async function upload(orderId:string,file:File,scope:Attachment['scope']){try{const a=await uploadWorkspace(user,orderId,file,scope);await refresh();setError('');return a;}catch(e){setError(e instanceof Error?e.message:'Ошибка загрузки');throw e;}}
  return <Context.Provider value={{data,users,ready,error,run,upload,download:id=>downloadWorkspace(user,id)}}>{children}</Context.Provider>;
}
export function useWorkspace(){const value=useContext(Context);if(!value)throw new Error('WorkspaceProvider не подключён');return value;}
