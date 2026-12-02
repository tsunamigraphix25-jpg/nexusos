import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Loader2, Plus, RotateCcw, Trash2, ArrowUp, ArrowDown, Check, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type Task = { id:string; title:string; status:string; priority:string; due_at:string|null; estimated_minutes:number|null; project_id:string|null; };
type Plan = { id:string; plan_date:string; available_minutes:number; notes:string|null; };
type PlanItem = { id:string; plan_id:string; task_id:string; position:number; planned_minutes:number; is_protected:boolean; intervention_id:string|null; };

const localDate = (date:Date) => {
 const y=date.getFullYear(),m=String(date.getMonth()+1).padStart(2,"0"),d=String(date.getDate()).padStart(2,"0");
 return y+"-"+m+"-"+d;
};
const priorityRank:Record<string,number> = {urgent:0,high:1,normal:2,low:3};
const durationLabel = (minutes:number) => minutes>=60 ? Math.floor(minutes/60)+"h"+(minutes%60?" "+(minutes%60)+"m":"") : minutes+"m";

export function DailyPlanningPage(){
 const [date,setDate]=useState(localDate(new Date()));
 const [plan,setPlan]=useState<Plan|null>(null);
 const [items,setItems]=useState<PlanItem[]>([]);
 const [tasks,setTasks]=useState<Task[]>([]);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [showAvailable,setShowAvailable]=useState(false);

 async function load(){
  if(!supabase)return;
  setLoading(true);setError("");
  const {data:userData}=await supabase.auth.getUser();
  const userId=userData.user?.id;
  if(!userId){setError("Please sign in again to load your daily plan.");setLoading(false);return;}
  let {data:found,error:e}=await supabase.from("daily_plans").select("id,plan_date,available_minutes,notes").eq("plan_date",date).maybeSingle();
  if(e){setError(e.message);setLoading(false);return;}
  if(!found){
   const created=await supabase.from("daily_plans").insert({user_id:userId,plan_date:date,available_minutes:240}).select("id,plan_date,available_minutes,notes").single();
   if(created.error){setError(created.error.message);setLoading(false);return;}
   found=created.data;
  }
  const [i,t]=await Promise.all([
   supabase.from("daily_plan_items").select("id,plan_id,task_id,position,planned_minutes,is_protected,intervention_id").eq("plan_id",found.id).order("position"),
   supabase.from("tasks").select("id,title,status,priority,due_at,estimated_minutes,project_id").order("due_at",{ascending:true,nullsFirst:false})
  ]);
  if(i.error)setError(i.error.message);else setItems((i.data??[]) as PlanItem[]);
  if(t.error)setError(t.error.message);else setTasks((t.data??[]) as Task[]);
  setPlan(found as Plan);setLoading(false);
 }
 useEffect(()=>{void load();},[date]);
 const plannedTasks=useMemo(()=>items.map(item=>({item,task:tasks.find(t=>t.id===item.task_id)})).filter(x=>x.task),[items,tasks]);
 const plannedMinutes=items.reduce((sum,item)=>sum+item.planned_minutes,0);
 const availableTasks=tasks.filter(t=>(t.status==="todo"||t.status==="in_progress")&&!items.some(i=>i.task_id===t.id)).sort((a,b)=>{
  const ad=a.due_at?new Date(a.due_at).getTime():Number.MAX_SAFE_INTEGER;
  const bd=b.due_at?new Date(b.due_at).getTime():Number.MAX_SAFE_INTEGER;
  return ad-bd || (priorityRank[a.priority]??2)-(priorityRank[b.priority]??2);
 });
 const dayLabel=new Intl.DateTimeFormat("en",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(date+"T12:00:00"));
 async function addTask(task:Task){
  if(!supabase||!plan)return;setSaving(true);setError("");
  const {error:e}=await supabase.from("daily_plan_items").insert({plan_id:plan.id,task_id:task.id,position:items.length,planned_minutes:task.estimated_minutes??30});
  if(e)setError(e.message);else await load();
  setSaving(false);
 }
 async function removeItem(item:PlanItem){
  if(!supabase)return;setSaving(true);
  const {error:e}=await supabase.from("daily_plan_items").delete().eq("id",item.id);
  if(e)setError(e.message);else await load();setSaving(false);
 }
 async function changeMinutes(item:PlanItem,value:number){
  if(!supabase||value<1)return;setSaving(true);
  const {error:e}=await supabase.from("daily_plan_items").update({planned_minutes:value}).eq("id",item.id);
  if(e)setError(e.message);else await load();setSaving(false);
 }
 async function changeCapacity(value:number){
  if(!supabase||!plan||value<1||value>1440)return;setSaving(true);
  const {error:e}=await supabase.from("daily_plans").update({available_minutes:value}).eq("id",plan.id);
  if(e)setError(e.message);else setPlan({...plan,available_minutes:value});setSaving(false);
 }
 async function moveItem(index:number,direction:-1|1){
  if(!supabase)return;const next=index+direction;if(next<0||next>=items.length)return;
  const ordered=[...items];[ordered[index],ordered[next]]=[ordered[next],ordered[index]];
  setSaving(true);
  const results=await Promise.all(ordered.map((item,position)=>supabase!.from("daily_plan_items").update({position}).eq("id",item.id)));
  const failed=results.find(r=>r.error);
  if(failed?.error)setError(failed.error.message);else setItems(ordered.map((item,position)=>({...item,position})));
  setSaving(false);
 }
 return <div className="work-view daily-plan-view">
  <div className="work-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> DECIDE / PRIORITISE / PLAN</div><h1>Daily plan<span>.</span></h1><p>Choose what matters today, then check whether it fits the time you actually have.</p></div><button className="secondary-button" onClick={()=>void load()} disabled={loading}><RotateCcw size={14}/> Refresh</button></div>
  <div className="daily-date-bar"><button className="daily-date-arrow" aria-label="Previous day" onClick={()=>{const d=new Date(date+"T12:00:00");d.setDate(d.getDate()-1);setDate(localDate(d));}}><ChevronLeft size={17}/></button><div><span>PLANNING FOR</span><strong>{dayLabel}</strong></div><button className="daily-date-arrow" aria-label="Next day" onClick={()=>{const d=new Date(date+"T12:00:00");d.setDate(d.getDate()+1);setDate(localDate(d));}}><ChevronRight size={17}/></button><input aria-label="Choose planning date" type="date" value={date} onChange={e=>setDate(e.target.value)}/><button className="daily-today" onClick={()=>setDate(localDate(new Date()))}>Today</button></div>
  {error&&<div className="auth-error inbox-error">{error}</div>}
  {loading?<div className="inbox-empty"><Loader2 className="spin"/>Loading your daily plan…</div>:plan&&<>
   <div className="daily-stats">
    <div><span>PLANNED WORK</span><strong>{durationLabel(plannedMinutes)}</strong><small>{items.length} {items.length===1?"task":"tasks"} selected</small></div>
    <div><span>AVAILABLE TIME</span><strong>{durationLabel(plan.available_minutes)}</strong><button onClick={()=>setShowAvailable(!showAvailable)}>{showAvailable?"Hide settings":"Adjust capacity"}</button></div>
    <div className={plannedMinutes>plan.available_minutes?"daily-over-capacity":""}><span>REMAINING CAPACITY</span><strong>{durationLabel(Math.max(0,plan.available_minutes-plannedMinutes))}</strong><small>{plannedMinutes>plan.available_minutes?durationLabel(plannedMinutes-plan.available_minutes)+" over capacity":"Time left in your day"}</small></div>
   </div>
   {showAvailable&&<div className="daily-capacity-editor"><label>How many minutes can you realistically give to planned work today?<input type="number" min="1" max="1440" value={plan.available_minutes} onChange={e=>setPlan({...plan,available_minutes:Number(e.target.value)})}/></label><button className="primary-button" onClick={()=>void changeCapacity(plan.available_minutes)} disabled={saving}>Save available time</button><span>Use focused work time, not every waking hour.</span></div>}
   {plannedMinutes>plan.available_minutes&&<div className="daily-overload-note">Your plan is larger than your available time. Remove a task, reduce its estimate, or increase your available time if your day genuinely allows it.</div>}
   <div className="daily-plan-columns">
    <section className="daily-panel"><div className="daily-panel-heading"><div><span className="section-overline">YOUR COMMITMENT</span><h2>Today's priorities</h2></div><span className="daily-count">{items.length}</span></div>
     {plannedTasks.length===0?<div className="daily-empty"><CalendarDays size={22}/><strong>Start with one important task.</strong><p>Add tasks from the list. Put the most important one first.</p></div>:<div className="daily-priority-list">{plannedTasks.map(({item,task},index)=><article className="daily-priority-item" key={item.id}><div className="daily-position">{String(index+1).padStart(2,"0")}</div><div className="daily-priority-body"><strong>{task!.title}</strong>{item.is_protected&&<span className="daily-protected-label"><ShieldCheck size={13}/> Protected academic priority</span>}<div className="daily-task-meta"><span className={"priority-label priority-"+task!.priority}>{task!.priority}</span>{task!.due_at&&<span>Due {new Intl.DateTimeFormat("en",{month:"short",day:"numeric"}).format(new Date(task!.due_at))}</span>}</div><label>Planned time <span><input type="number" min="1" max="1440" value={item.planned_minutes} onChange={e=>{const value=Number(e.target.value);setItems(old=>old.map(x=>x.id===item.id?{...x,planned_minutes:value}:x));}} onBlur={()=>void changeMinutes(item,items.find(x=>x.id===item.id)?.planned_minutes??item.planned_minutes)}/><small>min</small></span></label></div><div className="daily-item-actions"><button title="Move up" aria-label="Move up" disabled={index===0||saving} onClick={()=>void moveItem(index,-1)}><ArrowUp size={14}/></button><button title="Move down" aria-label="Move down" disabled={index===items.length-1||saving} onClick={()=>void moveItem(index,1)}><ArrowDown size={14}/></button><button title={item.is_protected?"Reconcile this academic intervention before removing":"Remove from today's plan"} aria-label={item.is_protected?"Protected academic priority":"Remove from today's plan"} disabled={saving||item.is_protected} onClick={()=>void removeItem(item)}><Trash2 size={14}/></button></div></article>)}</div>}
    </section>
    <section className="daily-panel daily-available-panel"><div className="daily-panel-heading"><div><span className="section-overline">OPEN TASKS</span><h2>What could you work on?</h2></div><span className="daily-count">{availableTasks.length}</span></div>
     {availableTasks.length===0?<div className="daily-empty"><Check size={22}/><strong>You're all caught up.</strong><p>There are no other open tasks to add.</p></div>:<div className="daily-candidate-list">{availableTasks.map(task=><article className="daily-candidate" key={task.id}><div><strong>{task.title}</strong><div className="daily-task-meta"><span className={"priority-label priority-"+task.priority}>{task.priority}</span>{task.due_at&&<span>Due {new Intl.DateTimeFormat("en",{month:"short",day:"numeric"}).format(new Date(task.due_at))}</span>}{task.estimated_minutes&&<span><Clock3 size={11}/>{durationLabel(task.estimated_minutes)}</span>}</div></div><button aria-label={"Add "+task.title+" to plan"} onClick={()=>void addTask(task)} disabled={saving}><Plus size={15}/></button></article>)}</div>}
    </section>
   </div>
   <p className="daily-footnote">Your daily plan is saved automatically. Protected academic priorities remain until their intervention is reconciled. Removing an ordinary task does not delete it or change its status.</p>
  </>}
 </div>;
}
