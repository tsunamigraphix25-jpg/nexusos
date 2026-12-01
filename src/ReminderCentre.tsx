import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Bell, CalendarClock, Check, CheckCheck, Circle, Loader2, Plus, Trash2, X } from "lucide-react";
import { supabase } from "./lib/supabase";

type Reminder = {
  id: string; title: string; description: string | null; task_id: string | null;
  remind_at: string; status: "pending" | "completed" | "dismissed";
  acknowledged_at: string | null; resolved_at: string | null; created_at: string;
};
type Task = { id: string; title: string; status: string };

function localDateTime(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function tomorrowAtNine() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  return date;
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

export function ReminderCentrePage() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [view, setView] = useState<"active" | "history">("active");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [taskId, setTaskId] = useState("");
  const [remindAt, setRemindAt] = useState(() => localDateTime(new Date(Date.now() + 60 * 60 * 1000)));
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState("");

  async function load() {
    if (!supabase) return;
    setLoading(true); setError("");
    const [r, t] = await Promise.all([
      supabase.from("reminders").select("id,title,description,task_id,remind_at,status,acknowledged_at,resolved_at,created_at").order("remind_at", { ascending: true }),
      supabase.from("tasks").select("id,title,status").order("created_at", { ascending: false })
    ]);
    if (r.error) setError(r.error.message);
    else setReminders((r.data ?? []) as Reminder[]);
    if (!t.error) setTasks((t.data ?? []) as Task[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const now = Date.now();
  const active = useMemo(() => reminders.filter(r => r.status === "pending"), [reminders]);
  const history = useMemo(() => reminders.filter(r => r.status !== "pending"), [reminders]);
  const overdue = active.filter(r => new Date(r.remind_at).getTime() < now);
  const upcoming = active.filter(r => new Date(r.remind_at).getTime() >= now);
  const taskName = (id: string | null) => id ? tasks.find(t => t.id === id)?.title ?? "Linked task" : null;

  async function createReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !title.trim()) return;
    setSaving(true); setError("");
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) { setError("Your session has expired. Please sign in again."); setSaving(false); return; }
    const result = await supabase.from("reminders").insert({
      user_id: userId, title: title.trim(), description: description.trim() || null,
      task_id: taskId || null, remind_at: new Date(remindAt).toISOString()
    });
    if (result.error) setError(result.error.message);
    else {
      setTitle(""); setDescription(""); setTaskId(""); setShowForm(false);
      setRemindAt(localDateTime(new Date(Date.now() + 60 * 60 * 1000)));
      await load();
    }
    setSaving(false);
  }

  async function updateReminder(id: string, changes: Partial<Reminder>) {
    if (!supabase) return;
    setError("");
    const { error: updateError } = await supabase.from("reminders").update(changes).eq("id", id);
    if (updateError) setError(updateError.message);
    else await load();
  }

  async function snoozeReminder(id: string, minutes: number) {
    await updateReminder(id, { remind_at: new Date(Date.now() + minutes * 60 * 1000).toISOString(), acknowledged_at: null });
  }

  async function saveReschedule(id: string) {
    if (!rescheduleAt) return;
    await updateReminder(id, { remind_at: new Date(rescheduleAt).toISOString(), acknowledged_at: null });
    setRescheduleId(null);
    setRescheduleAt("");
  }

  async function removeReminder(id: string) {
    if (!supabase || !window.confirm("Delete this reminder permanently?")) return;
    const { error: deleteError } = await supabase.from("reminders").delete().eq("id", id);
    if (deleteError) setError(deleteError.message);
    else await load();
  }

  function reminderCard(reminder: Reminder) {
    const isOverdue = reminder.status === "pending" && new Date(reminder.remind_at).getTime() < Date.now();
    return <article className="reminder-card" key={reminder.id}>
      <div className={`reminder-card-icon ${isOverdue ? "reminder-overdue" : ""}`}><Bell size={17}/></div>
      <div className="reminder-card-main">
        <div className="reminder-card-heading"><strong>{reminder.title}</strong><span className={`reminder-status ${reminder.status === "pending" ? (isOverdue ? "is-overdue" : "is-pending") : "is-resolved"}`}>{reminder.status === "pending" ? (isOverdue ? "Overdue" : "Pending") : reminder.status}</span></div>
        {reminder.description && <p>{reminder.description}</p>}
        <div className="reminder-meta"><span><CalendarClock size={13}/> {formatDate(reminder.remind_at)}</span>{taskName(reminder.task_id) && <span><Circle size={8}/> {taskName(reminder.task_id)}</span>}{reminder.acknowledged_at && <span><CheckCheck size={13}/> Seen</span>}</div>
      </div>
      <div className="reminder-actions">
        {reminder.status === "pending" ? <>
          {!reminder.acknowledged_at && <button className="button-secondary button-small" onClick={() => void updateReminder(reminder.id, { acknowledged_at: new Date().toISOString() })}><CheckCheck size={14}/> Acknowledge</button>}
          <button className="button-primary button-small" onClick={() => void updateReminder(reminder.id, { status: "completed", resolved_at: new Date().toISOString() })}><Check size={14}/> Complete</button>
          <button className="icon-button" title="Dismiss reminder" aria-label="Dismiss reminder" onClick={() => void updateReminder(reminder.id, { status: "dismissed", resolved_at: new Date().toISOString() })}><X size={16}/></button>
        </> : <button className="icon-button" title="Delete reminder" aria-label="Delete reminder" onClick={() => void removeReminder(reminder.id)}><Trash2 size={15}/></button>}
      </div>
      {reminder.status === "pending" && <div className="reminder-schedule-tools">
        <span className="reminder-schedule-label">Snooze</span>
        <button type="button" onClick={() => void snoozeReminder(reminder.id, 15)}>15 min</button>
        <button type="button" onClick={() => void snoozeReminder(reminder.id, 60)}>1 hour</button>
        <button type="button" onClick={() => void snoozeReminder(reminder.id, 180)}>3 hours</button>
        <button type="button" onClick={() => void snoozeReminder(reminder.id, Math.max(1, Math.ceil((tomorrowAtNine().getTime() - Date.now()) / 60000)))}>Tomorrow 9 AM</button>
        <button type="button" className="reminder-custom-toggle" onClick={() => { setRescheduleId(rescheduleId === reminder.id ? null : reminder.id); setRescheduleAt(localDateTime(new Date(reminder.remind_at))); }}>Custom time</button>
        {rescheduleId === reminder.id && <div className="reminder-reschedule-form"><input aria-label="New reminder date and time" type="datetime-local" value={rescheduleAt} onChange={e => setRescheduleAt(e.target.value)}/><button type="button" className="button-primary button-small" disabled={!rescheduleAt} onClick={() => void saveReschedule(reminder.id)}>Save time</button></div>}
      </div>}
    </article>; 
  }

  return <section className="reminders-page">
    <div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-line"/> FOLLOW THROUGH</div><h1>Reminder centre</h1><p>Keep important commitments from slipping through the cracks.</p></div><button className="button-primary" onClick={() => setShowForm(v => !v)}><Plus size={16}/> New reminder</button></div>
    <div className="reminder-summary">
      <div><span>Pending</span><strong>{active.length}</strong></div>
      <div><span>Overdue</span><strong className={overdue.length ? "reminder-count-alert" : ""}>{overdue.length}</strong></div>
      <div><span>Upcoming</span><strong>{upcoming.length}</strong></div>
      <div><span>Resolved</span><strong>{history.length}</strong></div>
    </div>
    {showForm && <form className="reminder-form" onSubmit={createReminder}>
      <div className="reminder-form-heading"><div><h2>Create a reminder</h2><p>Choose when NexusOS should bring this back to your attention.</p></div><button type="button" className="icon-button" onClick={() => setShowForm(false)} aria-label="Close form"><X size={17}/></button></div>
      <label>What do you need to remember?<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Submit OSHE assignment"/></label>
      <label>Details <textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="Add context or a follow-up action (optional)"/></label>
      <div className="reminder-form-grid"><label>Remind me at<input required type="datetime-local" value={remindAt} onChange={e => setRemindAt(e.target.value)}/></label><label>Link to a task <select value={taskId} onChange={e => setTaskId(e.target.value)}><option value="">Standalone reminder</option>{tasks.filter(t => t.status !== "done" && t.status !== "cancelled").map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label></div>
      <div className="reminder-form-footer"><button type="button" className="button-secondary" onClick={() => setShowForm(false)}>Cancel</button><button className="button-primary" disabled={saving || !title.trim()}>{saving ? <><Loader2 size={15} className="spin"/> Saving…</> : <><Plus size={15}/> Save reminder</>}</button></div>
    </form>}
    {error && <div className="reminder-error">{error}</div>}
    <div className="reminder-view-tabs"><button className={view === "active" ? "active" : ""} onClick={() => setView("active")}>Active <span>{active.length}</span></button><button className={view === "history" ? "active" : ""} onClick={() => setView("history")}>History <span>{history.length}</span></button></div>
    {loading ? <div className="reminder-empty"><Loader2 className="spin"/> Loading reminders…</div> : view === "active" ? <div className="reminder-sections">
      <div><div className="reminder-section-title"><h2>Overdue</h2><span>{overdue.length}</span></div>{overdue.length ? overdue.map(reminderCard) : <div className="reminder-empty">Nothing overdue. You're up to date.</div>}</div>
      <div><div className="reminder-section-title"><h2>Upcoming</h2><span>{upcoming.length}</span></div>{upcoming.length ? upcoming.map(reminderCard) : <div className="reminder-empty">No upcoming reminders yet.</div>}</div>
    </div> : <div className="reminder-sections"><div className="reminder-section-title"><h2>Resolved reminders</h2><span>{history.length}</span></div>{history.length ? history.map(reminderCard) : <div className="reminder-empty">Your completed and dismissed reminders will appear here.</div>}</div>}
  </section>;
}
