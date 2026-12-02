import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, BookOpen, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type Course = { id: string; course_code: string; title: string };
type Topic = { id: string; course_id: string; coverage_percent: number; understanding_percent: number };
type Assessment = { id: string; course_id: string; title: string; assessment_date: string; total_marks: number; obtained_marks: number | null; status: string };
type AssessmentTopic = { assessment_id: string; topic_id: string };
type Level = "extreme" | "high" | "medium" | "low";
type Row = { course: Course; level: Level; assessment: Assessment | null; reasons: string[]; days: number | null };

const labels: Record<Level, string> = { extreme: "Extremely high", high: "High", medium: "Medium", low: "Low" };

export function AcademicRiskDashboard({ onOpen }: { onOpen: () => void }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [links, setLinks] = useState<AssessmentTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [interventions, setInterventions] = useState<Record<string, string>>({});
  const [startingId, setStartingId] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!supabase) { setLoading(false); return; }
      const [c, t, a, l, interventionRows] = await Promise.all([
        supabase.from("academic_courses").select("id,course_code,title").order("course_code"),
        supabase.from("academic_topics").select("id,course_id,coverage_percent,understanding_percent"),
        supabase.from("academic_assessments").select("id,course_id,title,assessment_date,total_marks,obtained_marks,status").order("assessment_date"),
        supabase.from("academic_assessment_topics").select("assessment_id,topic_id"),
        supabase.from("academic_interventions").select("assessment_id,status"),
      ]);
      if (!alive) return;
      const issue = c.error || t.error || a.error || l.error || interventionRows.error;
      if (issue) setError(issue.message);
      setCourses((c.data ?? []) as Course[]);
      setTopics((t.data ?? []) as Topic[]);
      setAssessments((a.data ?? []) as Assessment[]);
      setLinks((l.data ?? []) as AssessmentTopic[]);
      setInterventions(Object.fromEntries((interventionRows.data ?? []).map((row) => [row.assessment_id, row.status])));
      setLoading(false);
    }
    void load();
    return () => { alive = false; };
  }, []);

  const rows = useMemo<Row[]>(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return courses.map((course) => {
      const courseAssessments = assessments.filter((a) => a.course_id === course.id);
      const upcoming = courseAssessments
        .filter((a) => a.status === "upcoming")
        .map((a) => ({ assessment: a, days: Math.ceil((new Date(a.assessment_date + "T00:00:00").getTime() - today.getTime()) / 86400000) }))
        .filter((x) => x.days >= 0)
        .sort((a, b) => a.days - b.days)[0] ?? null;
      const completed = courseAssessments.filter((a) => a.status === "completed" && a.obtained_marks !== null);
      const total = completed.reduce((sum, a) => sum + Number(a.total_marks), 0);
      const score = total > 0 ? completed.reduce((sum, a) => sum + Number(a.obtained_marks ?? 0), 0) / total * 100 : null;
      const courseTopics = topics.filter((t) => t.course_id === course.id);
      const linkedIds = upcoming ? links.filter((l) => l.assessment_id === upcoming.assessment.id).map((l) => l.topic_id) : [];
      const assessed = linkedIds.length ? courseTopics.filter((t) => linkedIds.includes(t.id)) : courseTopics;
      const coverage = assessed.length ? assessed.reduce((sum, t) => sum + Number(t.coverage_percent || 0), 0) / assessed.length : null;
      const understanding = assessed.length ? assessed.reduce((sum, t) => sum + Number(t.understanding_percent || 0), 0) / assessed.length : null;
      const lowScore = score !== null && score < 50;
      const lowCoverage = coverage !== null && coverage < 50;
      const lowUnderstanding = understanding !== null && understanding < 50;
      let level: Level = "low";
      if (upcoming && upcoming.days <= 14 && lowScore && lowCoverage && lowUnderstanding) level = "extreme";
      else if (upcoming && upcoming.days <= 14 && (lowScore || lowCoverage || lowUnderstanding)) level = "high";
      else if (upcoming || (score !== null && score < 60) || lowCoverage || lowUnderstanding) level = "medium";
      const reasons: string[] = [];
      if (upcoming) reasons.push(`${upcoming.assessment.title} in ${upcoming.days} day${upcoming.days === 1 ? "" : "s"}`);
      if (score !== null) reasons.push(`Previous results: ${Math.round(score)}%`);
      if (coverage !== null) reasons.push(`Coverage: ${Math.round(coverage)}%`);
      if (understanding !== null) reasons.push(`Understanding: ${Math.round(understanding)}%`);
      return { course, level, assessment: upcoming?.assessment ?? null, reasons, days: upcoming?.days ?? null };
    }).sort((a, b) => ["extreme", "high", "medium", "low"].indexOf(a.level) - ["extreme", "high", "medium", "low"].indexOf(b.level) || (a.days ?? 999) - (b.days ?? 999));
  }, [courses, topics, assessments, links]);

  const counts = (["extreme", "high", "medium", "low"] as Level[]).map((level) => ({ level, count: rows.filter((r) => r.level === level).length }));

  async function reconcileIntervention(assessmentId: string) {
    if (!supabase) return;
    const interventionId = Object.entries(interventions).find(([id, status]) => id === assessmentId && status === "active")?.[0];
    if (!interventionId) return;
    const { data: record } = await supabase.from("academic_interventions").select("id").eq("assessment_id", interventionId).eq("status", "active").maybeSingle();
    if (!record) return;
    const { data, error: rpcError } = await supabase.rpc("reconcile_academic_intervention", { p_intervention_id: record.id });
    if (rpcError) setActionMessage("Could not reconcile intervention: " + rpcError.message);
    else if (data) {
      setInterventions((old) => ({ ...old, [assessmentId]: "reconciled" }));
      setActionMessage("Intervention reconciled. Its protected task and daily-plan priority have been released, and its reminders have stopped.");
    }
  }

  async function startIntervention(row: Row) {
    if (!supabase || !row.assessment || row.level !== "extreme") return;
    setStartingId(row.assessment.id); setActionMessage("");
    const now = new Date();
    const planDate = now.getFullYear() + "-" + String(now.getMonth()+1).padStart(2,"0") + "-" + String(now.getDate()).padStart(2,"0");
    const result = await supabase.rpc("start_academic_intervention", { p_assessment_id: row.assessment.id, p_plan_date: planDate });
    if (result.error) setActionMessage("Could not activate intervention: " + result.error.message);
    else if (!result.data) setActionMessage("The risk conditions have changed. Refresh Academic Command to recalculate.");
    else {
      setInterventions((old) => ({ ...old, [row.assessment!.id]: old[row.assessment!.id] || "active" }));
      setActionMessage(row.course.course_code + " reconciliation priority is protected in today's plan. Your first reminder is scheduled in two hours.");
    }
    setStartingId("");
  }

  const priorityRows = rows.filter((r) => r.level === "extreme" || r.level === "high");

  return <section className="academic-dashboard-widget">
    <div className="academic-dashboard-heading">
      <div><span className="section-overline">ACADEMIC WATCH</span><h2>Course risk overview</h2><p>Assessment pressure, recent results and syllabus readiness.</p></div>
      <button className="text-action" onClick={onOpen}>Open academic command <ArrowUpRight size={15}/></button>
    </div>
    {loading ? <div className="academic-dashboard-loading"><Loader2 className="spin" size={18}/> Checking course risk…</div> : error ? <p className="academic-dashboard-error">Academic risk could not be loaded: {error}</p> : courses.length === 0 ? <div className="academic-dashboard-empty"><BookOpen size={19}/><div><strong>Your academic tracker is ready.</strong><span>Add courses, syllabus topics and assessments to activate course risk monitoring.</span></div><button className="button-secondary button-small" onClick={onOpen}>Set up courses</button></div> : <>
      <div className="academic-risk-counts">{counts.map(({ level, count }) => <div className={`academic-risk-count risk-${level}`} key={level}><span>{labels[level]}</span><strong>{count}</strong></div>)}</div>
      {priorityRows.length ? <><div className="academic-dashboard-risk-list">{priorityRows.map((row) => <article className={`academic-dashboard-risk risk-${row.level}`} key={row.course.id}><div className="academic-dashboard-risk-icon"><AlertTriangle size={17}/></div><div className="academic-dashboard-risk-main"><div><strong>{row.course.course_code} · {row.course.title}</strong><span className={`academic-risk-pill risk-${row.level}`}>{labels[row.level]}</span></div><p>{row.reasons.length ? row.reasons.join(" · ") : "Course requires review."}</p>{row.level === "extreme" && row.assessment && <div className="academic-intervention-action">{interventions[row.assessment.id] === "active" ? <><span><ShieldCheck size={14}/> Protected priority active</span><button className="button-secondary button-small" onClick={() => void reconcileIntervention(row.assessment!.id)}>Mark reconciled</button></> : interventions[row.assessment.id] === "reconciled" ? <span><ShieldCheck size={14}/> Intervention reconciled</span> : <button className="button-primary button-small" onClick={() => void startIntervention(row)} disabled={startingId === row.assessment!.id}>{startingId === row.assessment!.id ? "Activating…" : "Start reconciliation"}</button>}</div>}</div><button aria-label={`Review ${row.course.course_code}`} onClick={onOpen}><ArrowUpRight size={16}/></button></article>)}</div>{actionMessage && <p className="academic-intervention-message" role="status">{actionMessage}</p>}</> : <div className="academic-dashboard-empty"><BookOpen size={19}/><div><strong>No high-priority academic risks detected.</strong><span>Keep assessment dates, results and topic coverage up to date for reliable monitoring.</span></div></div>}
    </>}
  </section>;
}
