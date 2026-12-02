import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardList, Loader2, Plus } from "lucide-react";
import { supabase } from "./lib/supabase";

type Course = { id: string; course_code: string; title: string };
type Coursework = {
  id: string; course_id: string; title: string; coursework_type: string; description: string | null;
  due_date: string | null; priority: string; status: string; progress_percent: number; notes: string | null; submitted_at?: string | null;
};
const typeLabels: Record<string, string> = {
  assignment: "Assignment", practical_report: "Practical report", presentation: "Presentation",
  group_project: "Group project", research_paper: "Research paper", fieldwork: "Fieldwork", other: "Other"
};
const statusLabels: Record<string, string> = {
  not_started: "Not started", in_progress: "In progress", submitted: "Submitted", completed: "Completed", cancelled: "Cancelled"
};
const todayKey = () => {
  const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

export function AcademicCourseworkPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [items, setItems] = useState<Coursework[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState("open");
  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState("assignment");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("normal");
  const [notes, setNotes] = useState("");

  async function load() {
    if (!supabase) { setLoading(false); return; }
    setLoading(true); setError("");
    const [courseResult, workResult] = await Promise.all([
      supabase.from("academic_courses").select("id,course_code,title").order("course_code"),
      supabase.from("academic_coursework").select("*").order("due_date", { ascending: true, nullsFirst: false })
    ]);
    if (courseResult.error || workResult.error) setError(courseResult.error?.message ?? workResult.error?.message ?? "Could not load coursework.");
    setCourses((courseResult.data ?? []) as Course[]);
    setItems((workResult.data ?? []) as Coursework[]);
    if (courseResult.data?.length) setCourseId(old => courseResult.data!.some(c => c.id === old) ? old : courseResult.data![0].id);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function addCoursework(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !courseId || !title.trim()) return;
    setSaving(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Please sign in again."); setSaving(false); return; }
    const { data, error: insertError } = await supabase.from("academic_coursework").insert({
      user_id: auth.user.id, course_id: courseId, title: title.trim(), coursework_type: type,
      description: description.trim() || null, due_date: dueDate || null, priority, notes: notes.trim() || null
    }).select("*").single();
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    setItems(old => [...old, data as Coursework].sort((a,b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")));
    setTitle(""); setDescription(""); setDueDate(""); setPriority("normal"); setNotes(""); setShowForm(false);
  }

  async function updateItem(item: Coursework, updates: Partial<Coursework>) {
    if (!supabase) return;
    const { data, error: updateError } = await supabase.from("academic_coursework").update(updates).eq("id", item.id).select("*").single();
    if (updateError) { setError(updateError.message); return; }
    setItems(old => old.map(row => row.id === item.id ? data as Coursework : row));
  }

  const visible = useMemo(() => items.filter(item => {
    if (filter === "open") return !["completed","cancelled"].includes(item.status);
    if (filter === "completed") return item.status === "completed" || item.status === "submitted";
    return true;
  }), [items, filter]);
  const openCount = items.filter(item => !["completed","cancelled"].includes(item.status)).length;
  const overdueCount = items.filter(item => item.due_date && item.due_date < todayKey() && !["completed","submitted","cancelled"].includes(item.status)).length;

  return <div className="academic-coursework">
    <section className="academic-section">
      <div className="academic-section-heading">
        <div><span className="section-overline">COURSEWORK REGISTER</span><h2>Assignments & deliverables</h2><p>Keep every academic deliverable visible, with a clear deadline and next progress update.</p></div>
        <button className="button-primary" disabled={!courses.length} onClick={() => setShowForm(value => !value)}><Plus size={14}/>{showForm ? "Close form" : "Add coursework"}</button>
      </div>
      <div className="academic-coursework-metrics">
        <article><span>Open deliverables</span><strong>{openCount}</strong></article>
        <article className={overdueCount ? "is-overdue" : ""}><span>Overdue</span><strong>{overdueCount}</strong></article>
        <article><span>Submitted / completed</span><strong>{items.filter(item => ["submitted","completed"].includes(item.status)).length}</strong></article>
      </div>
      {error && <div className="reminder-error" role="alert">{error}</div>}
      {showForm && <form className="academic-form" onSubmit={addCoursework}>
        <div className="academic-form-title"><strong>New coursework item</strong></div>
        <div className="academic-form-grid">
          <label>Title<input required value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Risk assessment practical report"/></label>
          <label>Course<select required value={courseId} onChange={e => setCourseId(e.target.value)}>{courses.map(course => <option key={course.id} value={course.id}>{course.course_code} · {course.title}</option>)}</select></label>
          <label>Type<select value={type} onChange={e => setType(e.target.value)}>{Object.entries(typeLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Due date<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}/></label>
          <label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}>{["low","normal","high","urgent"].map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="academic-coursework-wide">Description<textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="What needs to be delivered?"/></label>
          <label className="academic-coursework-wide">Notes<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Requirements, instructions or group details"/></label>
        </div>
        <button className="button-primary" disabled={saving}>{saving ? "Saving…" : "Save coursework"}</button>
      </form>}
      {!courses.length && !loading && <div className="academic-empty"><ClipboardList size={20}/><strong>Add a course first.</strong><p>Coursework must be linked to one of your registered courses.</p></div>}
      <div className="academic-coursework-toolbar">
        <div className="academic-coursework-filters">{[["open","Open"],["all","All"],["completed","Submitted / completed"]].map(([value,label]) => <button key={value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{label}</button>)}</div>
        <span>{visible.length} item{visible.length === 1 ? "" : "s"}</span>
      </div>
      {loading ? <div className="academic-loading"><Loader2 className="spin"/> Loading coursework…</div> : visible.length ? <div className="academic-coursework-list">
        {visible.map(item => {
          const overdue = !!item.due_date && item.due_date < todayKey() && !["completed","submitted","cancelled"].includes(item.status);
          const course = courses.find(row => row.id === item.course_id);
          return <article className={`academic-coursework-card ${overdue ? "overdue" : ""}`} key={item.id}>
            <div className="academic-coursework-card-main">
              <div className="academic-coursework-card-top"><span className={`coursework-priority priority-${item.priority}`}>{item.priority}</span><span>{typeLabels[item.coursework_type] ?? item.coursework_type}</span><span>{course?.course_code ?? "Course"}</span></div>
              <h3>{item.title}</h3>
              {item.description && <p>{item.description}</p>}
              <div className="academic-coursework-meta">{item.due_date ? <span className={overdue ? "overdue-text" : ""}><CalendarDays size={13}/>{overdue ? "Overdue · " : "Due "}{new Date(item.due_date + "T00:00:00").toLocaleDateString()}</span> : <span>No due date</span>}{item.notes && <span title={item.notes}>{item.notes}</span>}</div>
              <label className="academic-coursework-progress">Progress <strong>{item.progress_percent}%</strong><input type="range" min="0" max="100" value={item.progress_percent} onChange={e => setItems(old => old.map(row => row.id === item.id ? {...row,progress_percent:Number(e.target.value)} : row))} onMouseUp={e => void updateItem(item,{progress_percent:Number((e.target as HTMLInputElement).value)})} onTouchEnd={e => void updateItem(item,{progress_percent:Number((e.target as HTMLInputElement).value)})}/></label>
            </div>
            <div className="academic-coursework-card-actions"><label>Status<select value={item.status} onChange={e => void updateItem(item,{status:e.target.value, ...(e.target.value === "submitted" ? {progress_percent:100,submitted_at:new Date().toISOString()} : {})})}>{Object.entries(statusLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><button className="button-secondary button-small" disabled={item.status === "completed"} onClick={() => void updateItem(item,{status:"completed",progress_percent:100})}><CheckCircle2 size={13}/> Complete</button></div>
          </article>;
        })}
      </div> : <div className="academic-empty"><AlertCircle size={20}/><strong>No coursework in this view.</strong><p>Add an assignment or deliverable to start tracking it here.</p></div>}
    </section>
  </div>;
}
