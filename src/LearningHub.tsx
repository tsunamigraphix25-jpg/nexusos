import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { BookOpen, Check, ChevronRight, Circle, Clock3, Loader2, Plus, Save } from "lucide-react";
import { supabase } from "./lib/supabase";

type Stage = "captured" | "understood" | "recalled" | "applied" | "reviewed";
type Entry = {
  id: string; title: string; subject: string | null; source: string | null; stage: Stage;
  understanding_notes: string | null; recall_notes: string | null; application_notes: string | null;
  review_notes: string | null; task_id: string | null; next_review_at: string | null; created_at: string;
};
type Task = { id: string; title: string; status: string };
const stages: { id: Stage; label: string; prompt: string; field: "understanding_notes" | "recall_notes" | "application_notes" | "review_notes" | null; hint: string }[] = [
  { id: "captured", label: "Capture", prompt: "What are you learning?", field: null, hint: "Give the topic a clear name and save where it came from." },
  { id: "understood", label: "Understand", prompt: "Explain it in your own words", field: "understanding_notes", hint: "What does it mean? How would you explain it to someone else?" },
  { id: "recalled", label: "Recall", prompt: "What can you remember without looking?", field: "recall_notes", hint: "Close your notes and write the main ideas you can retrieve from memory." },
  { id: "applied", label: "Apply", prompt: "Where can you use this?", field: "application_notes", hint: "Describe a real task, problem, project or example where this knowledge is useful." },
  { id: "reviewed", label: "Review", prompt: "What changed after review?", field: "review_notes", hint: "Record what you corrected, what remains unclear and what to revisit." },
];
const stageIndex = (stage: Stage) => stages.findIndex((item) => item.id === stage);

export function LearningHubPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [activeStage, setActiveStage] = useState<Stage>("captured");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [taskId, setTaskId] = useState("");

  const selected = entries.find((entry) => entry.id === selectedId) ?? entries[0] ?? null;
  const currentStage = stages[stageIndex(activeStage)];
  const currentNote = selected && currentStage.field ? selected[currentStage.field] ?? "" : "";
  const counts = useMemo(() => ({
    total: entries.length,
    active: entries.filter((entry) => entry.stage !== "reviewed").length,
    applied: entries.filter((entry) => stageIndex(entry.stage) >= stageIndex("applied")).length,
  }), [entries]);

  async function load() {
    if (!supabase) return;
    setLoading(true); setError("");
    const [{ data, error: entryError }, { data: taskData, error: taskError }] = await Promise.all([
      supabase.from("learning_entries").select("*").order("updated_at", { ascending: false }),
      supabase.from("tasks").select("id,title,status").in("status", ["todo","in_progress"]).order("title"),
    ]);
    if (entryError) setError(entryError.message);
    else {
      const rows = (data ?? []) as Entry[];
      setEntries(rows);
      setSelectedId((old) => rows.some((row) => row.id === old) ? old : rows[0]?.id ?? "");
    }
    if (taskError) setError((old) => old || taskError.message);
    else setTasks((taskData ?? []) as Task[]);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function createEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !title.trim()) return;
    setSaving(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Your session has expired. Please sign in again."); setSaving(false); return; }
    const { data, error: insertError } = await supabase.from("learning_entries").insert({
      user_id: auth.user.id, title: title.trim(), subject: subject.trim() || null,
      source: source.trim() || null, task_id: taskId || null,
    }).select("*").single();
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    setEntries((old) => [data as Entry, ...old]); setSelectedId(data.id);
    setTitle(""); setSubject(""); setSource(""); setTaskId(""); setShowForm(false);
  }

  async function saveProgress(nextStage?: Stage) {
    if (!supabase || !selected) return;
    setSaving(true); setError("");
    const updates: Record<string, string | null> = {};
    if (currentStage.field) updates[currentStage.field] = note.trim() || null;
    if (nextStage && stageIndex(nextStage) > stageIndex(selected.stage)) updates.stage = nextStage;
    const { data, error: updateError } = await supabase.from("learning_entries").update(updates).eq("id", selected.id).select("*").single();
    setSaving(false);
    if (updateError) { setError(updateError.message); return; }
    setEntries((old) => old.map((entry) => entry.id === selected.id ? data as Entry : entry));
  }

  function selectEntry(entry: Entry) {
    setSelectedId(entry.id);
    setActiveStage(entry.stage);
    const stage = stages[stageIndex(entry.stage)];
    setNote(stage.field ? entry[stage.field] ?? "" : "");
    setError("");
  }
  useEffect(() => {
    if (!selected) { setNote(""); return; }
    setActiveStage(selected.stage);
    const stage = stages[stageIndex(selected.stage)];
    setNote(stage.field ? selected[stage.field] ?? "" : "");
  }, [selectedId, selected?.stage]);

  return (
    <div className="learning-page">
      <div className="page-heading-row">
        <div><div className="eyebrow"><span className="eyebrow-line" /> LEARN / RETAIN / PUT INTO PRACTICE</div><h1>Learning Hub<span>.</span></h1><p>Move beyond collecting information. Turn what you learn into something you can use.</p></div>
        <button className="button-primary" onClick={() => setShowForm((value) => !value)}><Plus size={15} /> New learning entry</button>
      </div>
      <div className="learning-stats"><div><span>Learning entries</span><strong>{counts.total}</strong></div><div><span>In progress</span><strong>{counts.active}</strong></div><div><span>Reached application</span><strong>{counts.applied}</strong></div></div>
      {error && <div className="reminder-error" role="alert">{error.includes("learning_entries") || error.includes("schema cache") ? "The Learning Hub database table is not ready yet. Run the Phase 7 migration in Supabase SQL Editor, then refresh." : error}</div>}
      {showForm && <form className="learning-create-form" onSubmit={createEntry}>
        <div className="learning-form-heading"><div><strong>Start a learning entry</strong><p>Begin with a topic, class, skill or question.</p></div><button type="button" className="button-secondary button-small" onClick={() => setShowForm(false)}>Cancel</button></div>
        <label>What are you learning?<input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Hazard identification and risk assessment" /></label>
        <div className="learning-form-grid"><label>Subject or area<input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="e.g. OSHE, design, business" /></label><label>Source or resource<input value={source} onChange={(event) => setSource(event.target.value)} placeholder="Lecture, book, course, video…" /></label></div>
        <label>Connect to a task <span className="learning-optional">(optional)</span><select value={taskId} onChange={(event) => setTaskId(event.target.value)}><option value="">No task linked</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        <div className="learning-form-footer"><button className="button-primary" type="submit" disabled={saving || !title.trim()}>{saving ? "Creating…" : "Create entry"} <ChevronRight size={15} /></button></div>
      </form>}
      {loading ? <div className="learning-empty"><Loader2 className="spin" size={22} /><strong>Loading your learning space…</strong></div> : entries.length === 0 ? <div className="learning-empty"><BookOpen size={25} /><strong>Your learning starts with one entry.</strong><p>Capture a topic you are studying, a skill you are building or something you want to understand better.</p><button className="button-primary" onClick={() => setShowForm(true)}><Plus size={15} /> Add your first entry</button></div> : (
        <div className="learning-workspace">
          <aside className="learning-list-panel"><div className="learning-list-heading"><span>YOUR LEARNING</span><strong>{entries.length}</strong></div>{entries.map((entry) => <button key={entry.id} className={selected?.id === entry.id ? "learning-list-item active" : "learning-list-item"} onClick={() => selectEntry(entry)}><span className="learning-list-icon"><BookOpen size={15} /></span><span className="learning-list-copy"><strong>{entry.title}</strong><small>{entry.subject || "General"} · {stages[stageIndex(entry.stage)].label}</small></span><ChevronRight size={14} /></button>)}</aside>
          {selected && <section className="learning-detail">
            <div className="learning-detail-top"><div><div className="section-overline">{selected.subject || "PERSONAL LEARNING"} / {selected.source || "NO SOURCE ADDED"}</div><h2>{selected.title}</h2><p>{selected.task_id ? `Linked to: ${tasks.find((task) => task.id === selected.task_id)?.title ?? "A task"}` : "A learning entry in your personal knowledge journey"}</p></div><span className="learning-stage-badge">{currentStage.label}</span></div>
            <div className="learning-stage-track">{stages.map((stage, index) => <button key={stage.id} className={`${index <= stageIndex(selected.stage) ? "learning-stage-step complete" : "learning-stage-step"} ${activeStage === stage.id ? "current" : ""}`} disabled={index > stageIndex(selected.stage)} onClick={() => { setActiveStage(stage.id); setNote(stage.field ? selected[stage.field] ?? "" : ""); }}><span>{index < stageIndex(selected.stage) ? <Check size={13} /> : index === stageIndex(selected.stage) ? <Circle size={12} /> : index + 1}</span><small>{stage.label}</small></button>)}</div>
            <div className="learning-editor"><div className="learning-editor-heading"><div><span className="section-overline">STAGE {stageIndex(activeStage) + 1} / 05</span><h3>{currentStage.prompt}</h3><p>{currentStage.hint}</p></div></div>
              {activeStage === "captured" ? <div className="learning-capture-summary"><BookOpen size={18} /><div><strong>Entry captured.</strong><p>Next, explain the idea in your own words. You do not need perfect notes. Start with what makes sense so far.</p></div></div> : <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Write freely. Your notes are private to your account." rows={7} />}
              <div className="learning-editor-actions">{currentStage.field && <button className="button-secondary" onClick={() => void saveProgress()} disabled={saving}><Save size={14} /> Save notes</button>}{activeStage !== "reviewed" && <button className="button-primary" onClick={() => void saveProgress(stages[stageIndex(activeStage)+1].id)} disabled={saving}>{saving ? "Saving…" : `Save and move to ${stages[stageIndex(activeStage)+1].label}`} <ChevronRight size={15} /></button>}</div>
            </div>
            <div className="learning-next-tip"><Clock3 size={14} /> Progress is saved as you move through the stages. You can revisit earlier stages to review your notes.</div>
          </section>}
        </div>
      )}
    </div>
  );
}
