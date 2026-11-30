import { useEffect, useMemo, useState } from "react";
import { Check, CirclePlay, Clock3, Loader2, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { supabase } from "./lib/supabase";

type Task = { id:string; title:string; description:string|null; status:string; priority:string; next_action:string|null; estimated_minutes:number|null; };
type Session = { id:string; task_id:string; status:"active"|"paused"|"completed"; started_at:string|null; elapsed_seconds:number; current_step:string|null; reflection:string|null; };
const formatTime = (seconds:number) => {
  const safe=Math.max(0,Math.floor(seconds)), h=Math.floor(safe/3600), m=Math.floor((safe%3600)/60), s=safe%60;
  return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":");
};

export function FocusRoomPage() {
  const [tasks,setTasks]=useState<Task[]>([]);
  const [session,setSession]=useState<Session|null>(null);
  const [selected,setSelected]=useState("");
  const [step,setStep]=useState("");
  const [reflection,setReflection]=useState("");
  const [elapsed,setElapsed]=useState(0);
  const [now,setNow]=useState(Date.now());
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [showReflection,setShowReflection]=useState(false);

  const activeTask=useMemo(()=>tasks.find(t=>t.id===(session?.task_id??selected))??null,[tasks,session,selected]);
  const runningSeconds=session?.status==="active"&&session.started_at
    ? session.elapsed_seconds+Math.max(0,Math.floor((now-new Date(session.started_at).getTime())/1000))
    : session?.elapsed_seconds??elapsed;

  async function load() {
    if(!supabase)return;
    setLoading(true);setError("");
    const [t,s]=await Promise.all([
      supabase.from("tasks").select("id,title,description,status,priority,next_action,estimated_minutes").in("status",["todo","in_progress"]).order("created_at",{ascending:false}),
      supabase.from("task_sessions").select("id,task_id,status,started_at,elapsed_seconds,current_step,reflection").in("status",["active","paused"]).order("updated_at",{ascending:false}).limit(1)
    ]);
    if(t.error)setError(t.error.message);else setTasks((t.data??[]) as Task[]);
    if(s.error)setError(s.error.message);else if(s.data?.[0]){const found=s.data[0] as Session;setSession(found);setSelected(found.task_id);setStep(found.current_step??"");setElapsed(found.elapsed_seconds);}
    setLoading(false);
  }
  useEffect(()=>{void load();},[]);
  useEffect(()=>{if(session?.status!=="active")return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[session?.status,session?.started_at]);

  async function saveTaskStep(value:string){
    setStep(value);
    if(!supabase||!session)return;
    const {error:e}=await supabase.from("task_sessions").update({current_step:value}).eq("id",session.id);
    if(e)setError(e.message);
  }
  async function start() {
    if(!supabase||!selected)return;
    setSaving(true);setError("");
    const {data:userData}=await supabase.auth.getUser();
    if(session?.status==="paused"){
      const {data,error:e}=await supabase.from("task_sessions").update({status:"active",started_at:new Date().toISOString(),current_step:step}).eq("id",session.id).select("id,task_id,status,started_at,elapsed_seconds,current_step,reflection").single();
      if(e)setError(e.message);else setSession(data as Session);
    } else {
      const task=tasks.find(t=>t.id===selected);
      const firstStep=task?.next_action??"Open the task and decide on the smallest useful first step.";
      const {data,error:e}=await supabase.from("task_sessions").insert({user_id:userData.user?.id,task_id:selected,status:"active",started_at:new Date().toISOString(),elapsed_seconds:0,current_step:firstStep}).select("id,task_id,status,started_at,elapsed_seconds,current_step,reflection").single();
      if(e)setError(e.message);else {setSession(data as Session);setStep(firstStep);await supabase.from("tasks").update({status:"in_progress"}).eq("id",selected);}
    }
    setSaving(false);
  }
  async function pause() {
    if(!supabase||!session)return;
    setSaving(true);
    const {error:e}=await supabase.from("task_sessions").update({status:"paused",started_at:null,elapsed_seconds:runningSeconds,current_step:step}).eq("id",session.id);
    if(e)setError(e.message);else {setSession({...session,status:"paused",started_at:null,elapsed_seconds:runningSeconds,current_step:step});setElapsed(runningSeconds);}
    setSaving(false);
  }
  async function finishSession() {
    if(!supabase||!session)return;
    setSaving(true);
    const {error:e}=await supabase.from("task_sessions").update({status:"completed",started_at:null,elapsed_seconds:runningSeconds,current_step:step,reflection:reflection.trim()||null}).eq("id",session.id);
    if(e)setError(e.message);else {setSession(null);setSelected("");setStep("");setReflection("");setElapsed(0);setShowReflection(false);await load();}
    setSaving(false);
  }
  async function updateStep() {
    if(!supabase||!session)return;
    setSaving(true);
    const {error:e}=await supabase.from("task_sessions").update({current_step:step}).eq("id",session.id);
    if(!e&&activeTask)await supabase.from("tasks").update({next_action:step.trim()||null}).eq("id",activeTask.id);
    if(e)setError(e.message);setSaving(false);
  }

  return <div className="work-view focus-room">
    <div className="work-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> BEGIN / FOCUS / RESUME</div><h1>Focus room<span>.</span></h1><p>A quieter place to turn a task into one clear next step, then give it your attention.</p></div></div>
    {error&&<div className="auth-error inbox-error">{error}</div>}
    {loading?<div className="inbox-empty"><Loader2 className="spin"/>Loading your tasks…</div>:session&&activeTask?
      <section className="focus-session-card">
        <div className="focus-session-top"><span className="focus-live"><i/>{session.status==="active"?"SESSION IN PROGRESS":"SESSION PAUSED"}</span><span className="focus-priority">{activeTask.priority} priority</span></div>
        <div className="focus-session-label">CURRENT TASK</div><h2>{activeTask.title}</h2>
        {activeTask.description&&<p className="focus-task-description">{activeTask.description}</p>}
        <div className="focus-clock">{formatTime(runningSeconds)}</div><div className="focus-clock-caption">TIME INVESTED IN THIS SESSION</div>
        <div className="focus-step-box"><label htmlFor="focus-step">THE STEP I'M WORKING ON</label><textarea id="focus-step" rows={3} value={step} onChange={e=>setStep(e.target.value)} placeholder="Write one small, concrete action…"/><button className="secondary-button" onClick={()=>void updateStep()} disabled={saving}>Save step</button></div>
        {!showReflection?<div className="focus-session-actions">{session.status==="active"?<button className="secondary-button" onClick={()=>void pause()} disabled={saving}><Pause size={15}/> Pause and save</button>:<button className="primary-button" onClick={()=>void start()} disabled={saving}><Play size={15}/> Resume session</button>}<button className="primary-button" onClick={()=>setShowReflection(true)} disabled={saving}><Check size={15}/> Finish session</button></div>:<div className="focus-reflection"><label htmlFor="focus-reflection">What did you move forward? (optional)</label><textarea id="focus-reflection" rows={3} value={reflection} onChange={e=>setReflection(e.target.value)} placeholder="Capture what you completed or learned…"/><div className="work-form-actions"><button className="secondary-button" onClick={()=>setShowReflection(false)}>Back</button><button className="primary-button" onClick={()=>void finishSession()} disabled={saving}>Save session</button></div></div>}
      </section>
    :<div className="focus-start-layout"><section className="focus-start-card"><div className="inbox-empty-icon"><Sparkles/></div><h2>Start smaller. Move forward.</h2><p>Choose one open task. NexusOS will help you focus on the next physical action, not the whole mountain.</p><label className="focus-select-label" htmlFor="focus-task">CHOOSE A TASK</label><select id="focus-task" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select an open task…</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select>{selected&&<div className="focus-selected-hint">{tasks.find(t=>t.id===selected)?.next_action??"No next action yet. You can define one after starting."}</div>}<button className="primary-button focus-start-button" onClick={()=>void start()} disabled={!selected||saving}><CirclePlay size={16}/> Start focus session</button></section><aside className="focus-guide"><div className="eyebrow">A SIMPLE WAY IN</div><div><span>01</span><strong>Choose one task</strong><p>Don't plan the whole day here. Just choose what matters now.</p></div><div><span>02</span><strong>Define the next step</strong><p>Make it physical and specific. Something you can begin in two minutes.</p></div><div><span>03</span><strong>Work, pause, resume</strong><p>Your session is saved so an interruption doesn't erase your progress.</p></div></aside></div>}
  </div>;
}
