import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { AlertTriangle, BookOpen, CalendarDays, CheckCircle2, ChevronRight, GraduationCap, Loader2, Plus, Target } from "lucide-react";
import { supabase } from "./lib/supabase";
import { AcademicCourseworkPage } from "./AcademicCoursework";

type Course = { id: string; course_code: string; title: string; credit_units: number; semester: string | null; academic_year: string | null; status: string };
type Topic = { id: string; course_id: string; title: string; sort_order: number; coverage_percent: number; understanding_percent: number; status: "not_started" | "in_progress" | "covered" | "revised"; notes: string | null };
type Assessment = { id: string; course_id: string; title: string; assessment_type: string; assessment_date: string; total_marks: number; obtained_marks: number | null; weight_percent: number | null; status: "upcoming" | "completed" | "cancelled" };
type AssessmentTopic = { assessment_id: string; topic_id: string };

type RiskLevel = "extreme" | "high" | "medium" | "low";
type CourseRisk = { course: Course; level: RiskLevel; reason: string[]; assessment: Assessment | null; topicAverage: number };

const riskOrder: RiskLevel[] = ["extreme", "high", "medium", "low"];
const riskLabels: Record<RiskLevel, string> = { extreme: "Extremely high", high: "High", medium: "Medium", low: "Low" };
const statusLabels: Record<Topic["status"], string> = { not_started: "Not started", in_progress: "In progress", covered: "Covered", revised: "Revised" };

export function LearningHubPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [assessmentTopics, setAssessmentTopics] = useState<AssessmentTopic[]>([]);
  const [selectedCourse, setSelectedCourse] = useState("");
  const [tab, setTab] = useState<"overview" | "courses" | "assessments" | "coursework">("overview");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showTopicForm, setShowTopicForm] = useState(false);
  const [showAssessmentForm, setShowAssessmentForm] = useState(false);
  const [courseCode, setCourseCode] = useState("");
  const [courseTitle, setCourseTitle] = useState("");
  const [credits, setCredits] = useState("1");
  const [semester, setSemester] = useState("");
  const [topicTitle, setTopicTitle] = useState("");
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [assessmentType, setAssessmentType] = useState("test");
  const [assessmentDate, setAssessmentDate] = useState("");
  const [totalMarks, setTotalMarks] = useState("100");
  const [weight, setWeight] = useState("");
  const [linkedTopics, setLinkedTopics] = useState<string[]>([]);
  const [scoreInputs, setScoreInputs] = useState<Record<string, string>>({});

  async function load() {
    if (!supabase) return;
    setLoading(true); setError("");
    const [c, t, a, at] = await Promise.all([
      supabase.from("academic_courses").select("*").order("course_code"),
      supabase.from("academic_topics").select("*").order("sort_order"),
      supabase.from("academic_assessments").select("*").order("assessment_date"),
      supabase.from("academic_assessment_topics").select("assessment_id,topic_id"),
    ]);
    const firstError = c.error || t.error || a.error || at.error;
    if (firstError) setError(firstError.message);
    setCourses((c.data ?? []) as Course[]);
    setTopics((t.data ?? []) as Topic[]);
    setAssessments((a.data ?? []) as Assessment[]);
    setAssessmentTopics((at.data ?? []) as AssessmentTopic[]);
    if (c.data?.length) setSelectedCourse((old) => c.data!.some((row) => row.id === old) ? old : c.data![0].id);
    else setSelectedCourse("");
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  const selected = courses.find((course) => course.id === selectedCourse) ?? null;
  const selectedTopics = topics.filter((topic) => topic.course_id === selectedCourse);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayKey = today.toDateString();
  const upcoming = assessments.filter((item) => item.status === "upcoming" && new Date(item.assessment_date + "T00:00:00") >= today).sort((a,b) => a.assessment_date.localeCompare(b.assessment_date));
  const overallCoverage = topics.length ? Math.round(topics.reduce((sum, item) => sum + item.coverage_percent, 0) / topics.length) : 0;
  const courseCoverage = (courseId: string) => {
    const rows = topics.filter((item) => item.course_id === courseId);
    return rows.length ? Math.round(rows.reduce((sum, item) => sum + item.coverage_percent, 0) / rows.length) : 0;
  };

  const risks = useMemo<CourseRisk[]>(() => courses.map((course) => {
    const courseAssessments = assessments.filter((item) => item.course_id === course.id);
    const nextAssessment = courseAssessments.filter((item) => item.status === "upcoming" && (new Date(item.assessment_date + "T00:00:00").getTime() - today.getTime()) / 86400000 <= 14 && new Date(item.assessment_date + "T00:00:00") >= today).sort((a,b) => a.assessment_date.localeCompare(b.assessment_date))[0] ?? null;
    const completed = courseAssessments.filter((item) => item.status === "completed" && item.obtained_marks !== null);
    const total = completed.reduce((sum, item) => sum + Number(item.total_marks), 0);
    const obtained = completed.reduce((sum, item) => sum + Number(item.obtained_marks ?? 0), 0);
    const scorePercent = total > 0 ? obtained / total * 100 : null;
    const courseTopics = topics.filter((item) => item.course_id === course.id);
    const linkedIds = nextAssessment ? assessmentTopics.filter((link) => link.assessment_id === nextAssessment.id).map((link) => link.topic_id) : [];
    const assessedTopics = linkedIds.length ? courseTopics.filter((item) => linkedIds.includes(item.id)) : courseTopics;
    const coverageAverage = assessedTopics.length
      ? assessedTopics.reduce((sum, item) => sum + Number(item.coverage_percent || 0), 0) / assessedTopics.length
      : null;
    const understandingAverage = assessedTopics.length
      ? assessedTopics.reduce((sum, item) => sum + Number(item.understanding_percent || 0), 0) / assessedTopics.length
      : null;
    const topicAverage = coverageAverage !== null && understandingAverage !== null
      ? (coverageAverage + understandingAverage) / 2
      : 0;
    // Use the average across the topics covered by this assessment, not a single weak topic.
    const lowCoverage = coverageAverage !== null && coverageAverage < 50;
    const lowUnderstanding = understandingAverage !== null && understandingAverage < 50;
    const lowPreviousPerformance = scorePercent !== null && scorePercent < 50;
    const reasons: string[] = [];
    if (nextAssessment) reasons.push(`${nextAssessment.title} is within 14 days`);
    if (scorePercent !== null) reasons.push(`Previous assessment average is ${Math.round(scorePercent)}%`);
    if (coverageAverage !== null) reasons.push(`Assessed-topic coverage averages ${Math.round(coverageAverage)}%`);
    if (understandingAverage !== null) reasons.push(`Assessed-topic understanding averages ${Math.round(understandingAverage)}%`);
    let level: RiskLevel = "low";
    if (nextAssessment && lowPreviousPerformance && lowCoverage && lowUnderstanding) level = "extreme";
    else if (nextAssessment && (lowPreviousPerformance || lowCoverage || lowUnderstanding)) level = "high";
    else if (nextAssessment || (scorePercent !== null && scorePercent < 60) || lowCoverage || lowUnderstanding) level = "medium";
    return { course, level, reason: reasons, assessment: nextAssessment, topicAverage };
  }), [courses, assessments, topics, assessmentTopics, todayKey]);

  async function addCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !courseCode.trim() || !courseTitle.trim()) return;
    setSaving(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Please sign in again."); setSaving(false); return; }
    const { data, error: insertError } = await supabase.from("academic_courses").insert({ user_id: auth.user.id, course_code: courseCode.trim().toUpperCase(), title: courseTitle.trim(), credit_units: Number(credits), semester: semester.trim() || null }).select("*").single();
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    setCourses((old) => [...old, data as Course].sort((a,b) => a.course_code.localeCompare(b.course_code)));
    setSelectedCourse(data.id); setCourseCode(""); setCourseTitle(""); setCredits("1"); setSemester(""); setShowCourseForm(false); setTab("courses");
  }

  async function addTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !selectedCourse || !topicTitle.trim()) return;
    setSaving(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Please sign in again."); setSaving(false); return; }
    const { data, error: insertError } = await supabase.from("academic_topics").insert({ user_id: auth.user.id, course_id: selectedCourse, title: topicTitle.trim(), sort_order: selectedTopics.length }).select("*").single();
    setSaving(false);
    if (insertError) { setError(insertError.message); return; }
    setTopics((old) => [...old, data as Topic]); setTopicTitle(""); setShowTopicForm(false);
  }

  async function updateTopic(topic: Topic, updates: Partial<Topic>) {
    if (!supabase) return;
    const { data, error: updateError } = await supabase.from("academic_topics").update(updates).eq("id", topic.id).select("*").single();
    if (updateError) { setError(updateError.message); return; }
    setTopics((old) => old.map((item) => item.id === topic.id ? data as Topic : item));
  }

  async function addAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !selectedCourse || !assessmentTitle.trim() || !assessmentDate) return;
    setSaving(true); setError("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Please sign in again."); setSaving(false); return; }
    const { data, error: insertError } = await supabase.from("academic_assessments").insert({ user_id: auth.user.id, course_id: selectedCourse, title: assessmentTitle.trim(), assessment_type: assessmentType, assessment_date: assessmentDate, total_marks: Number(totalMarks), weight_percent: weight ? Number(weight) : null }).select("*").single();
    if (insertError) { setError(insertError.message); setSaving(false); return; }
    if (linkedTopics.length) {
      const links = linkedTopics.map((topic_id) => ({ user_id: auth.user!.id, assessment_id: data.id, topic_id }));
      const { error: linkError } = await supabase.from("academic_assessment_topics").insert(links);
      if (linkError) setError(linkError.message);
      else setAssessmentTopics((old) => [...old, ...links.map(({ assessment_id, topic_id }) => ({ assessment_id, topic_id }))]);
    }
    setAssessments((old) => [...old, data as Assessment].sort((a,b) => a.assessment_date.localeCompare(b.assessment_date)));
    setAssessmentTitle(""); setAssessmentDate(""); setTotalMarks("100"); setWeight(""); setLinkedTopics([]); setShowAssessmentForm(false); setSaving(false);
  }

  async function saveScore(item: Assessment) {
    if (!supabase) return;
    const raw = scoreInputs[item.id];
    const score = Number(raw);
    if (raw === undefined || raw.trim() === "" || !Number.isFinite(score) || score < 0 || score > Number(item.total_marks)) { setError("Enter a valid score within the assessment's total marks."); return; }
    const { data, error: updateError } = await supabase.from("academic_assessments").update({ obtained_marks: score, status: "completed" }).eq("id", item.id).select("*").single();
    if (updateError) { setError(updateError.message); return; }
    setAssessments((old) => old.map((row) => row.id === item.id ? data as Assessment : row));
  }

  const courseAssessmentRows = assessments.filter((item) => item.course_id === selectedCourse);
  const riskCounts = { extreme: risks.filter((r) => r.level === "extreme").length, high: risks.filter((r) => r.level === "high").length, medium: risks.filter((r) => r.level === "medium").length, low: risks.filter((r) => r.level === "low").length };

  return <div className="academic-page">
    <header className="academic-heading">
      <div><div className="eyebrow"><span className="eyebrow-line" /> UNIVERSITY / ACADEMIC COMMAND</div><h1>Academic Command Centre<span>.</span></h1><p>Track your courses, syllabus, assessments and academic risks in one place.</p></div>
      <button className="button-primary" onClick={() => setShowCourseForm(true)}><Plus size={15} /> Add course</button>
    </header>
    <nav className="academic-tabs" aria-label="Academic sections">
      {(["overview", "courses", "assessments", "coursework"] as const).map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item === "overview" ? "Overview" : item === "courses" ? "Courses & syllabus" : item === "assessments" ? "Assessments" : "Coursework"}</button>)}
    </nav>
    {error && <div className="reminder-error" role="alert">{error}</div>}
    {showCourseForm && <form className="academic-form" onSubmit={addCourse}>
      <div className="academic-form-title"><strong>Add a course</strong><button type="button" className="button-secondary button-small" onClick={() => setShowCourseForm(false)}>Cancel</button></div>
      <div className="academic-form-grid"><label>Course code<input required value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="e.g. OSH 2101" /></label><label>Course title<input required value={courseTitle} onChange={(e) => setCourseTitle(e.target.value)} placeholder="Course name" /></label><label>Credit units<input type="number" min="0.5" step="0.5" required value={credits} onChange={(e) => setCredits(e.target.value)} /></label><label>Semester<input value={semester} onChange={(e) => setSemester(e.target.value)} placeholder="e.g. Semester 1, 2027" /></label></div>
      <button className="button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save course"}</button>
    </form>}
    {loading ? <div className="academic-loading"><Loader2 className="spin" /> Loading academic records…</div> : <>
      {tab === "overview" && <>
        <div className="academic-metrics">
          <article><span>Registered courses</span><strong>{courses.length}</strong><small>Active academic courses</small></article>
          <article><span>Syllabus coverage</span><strong>{overallCoverage}%</strong><small>Across {topics.length} tracked topics</small></article>
          <article><span>Upcoming assessments</span><strong>{upcoming.length}</strong><small>Recorded future assessments</small></article>
          <article><span>Academic attention</span><strong>{riskCounts.extreme + riskCounts.high}</strong><small>High and extremely high risk</small></article>
        </div>
        <section className="academic-section">
          <div className="academic-section-heading"><div><span className="section-overline">EARLY WARNING SYSTEM</span><h2>Academic risk matrix</h2><p>Risk is calculated from assessment timing, previous marks and the syllabus linked to the next assessment.</p></div><span className="academic-section-icon"><AlertTriangle size={19} /></span></div>
          <div className="risk-matrix">
            {riskOrder.map((level) => <div className={`risk-row risk-${level}`} key={level}><div className="risk-level"><i />{riskLabels[level]}</div><strong>{riskCounts[level]}</strong><span>{level === "extreme" ? "All four warning conditions are met" : level === "high" ? "Assessment approaching with at least one weak indicator" : level === "medium" ? "An emerging concern needs monitoring" : "No current warning indicators"}</span></div>)}
          </div>
          <div className="academic-risk-list">
            {risks.filter((item) => item.level !== "low").sort((a,b) => riskOrder.indexOf(a.level) - riskOrder.indexOf(b.level)).map((item) => <article className="academic-risk-card" key={item.course.id}><div><span className={`risk-pill risk-pill-${item.level}`}>{riskLabels[item.level]}</span><h3>{item.course.course_code} · {item.course.title}</h3>{item.reason.length ? <ul>{item.reason.map((reason) => <li key={reason}>{reason}</li>)}</ul> : <p>Monitor this course and keep the syllabus tracker current.</p>}</div>{item.assessment && <div className="risk-due"><small>NEXT ASSESSMENT</small><strong>{item.assessment.title}</strong><span>{new Date(item.assessment.assessment_date + "T00:00:00").toLocaleDateString()}</span></div>}</article>)}
            {!risks.some((item) => item.level !== "low") && <div className="academic-empty"><CheckCircle2 size={21} /><strong>No elevated academic risks detected.</strong><p>Add courses, syllabus topics and assessments to activate the early-warning matrix.</p></div>}
          </div>
          <p className="academic-disclaimer">Risk indicators depend on the records entered. An assessment without linked topics uses all topics in its course. The intervention engine will be connected to protected daily-plan priorities in the next implementation step.</p>
        </section>
        <section className="academic-section">
          <div className="academic-section-heading"><div><span className="section-overline">WHAT'S COMING</span><h2>Upcoming assessments</h2></div><button className="text-action" onClick={() => setTab("assessments")}>Manage assessments <ChevronRight size={15} /></button></div>
          {upcoming.length ? <div className="academic-assessment-list">{upcoming.slice(0,5).map((item) => <div className="academic-assessment-row" key={item.id}><CalendarDays size={17} /><div><strong>{item.title}</strong><span>{courses.find((c) => c.id === item.course_id)?.course_code ?? "Course"} · {item.assessment_type}</span></div><time>{new Date(item.assessment_date + "T00:00:00").toLocaleDateString()}</time></div>)}</div> : <div className="academic-empty"><CalendarDays size={20} /><strong>No upcoming assessments recorded.</strong><p>Add an assessment to start tracking your academic deadlines.</p></div>}
        </section>
      </>}
      {tab === "courses" && <section className="academic-section">
        <div className="academic-section-heading"><div><span className="section-overline">COURSE REGISTER</span><h2>Courses & syllabus</h2><p>Select a course to manage its topics and track coverage and understanding.</p></div></div>
        {!courses.length ? <div className="academic-empty"><GraduationCap size={22} /><strong>Your course register is empty.</strong><p>Add your first course to start building your academic tracker.</p><button className="button-primary" onClick={() => setShowCourseForm(true)}><Plus size={14} /> Add course</button></div> : <div className="academic-course-layout">
          <aside className="academic-course-list">{courses.map((course) => <button key={course.id} className={selectedCourse === course.id ? "selected" : ""} onClick={() => setSelectedCourse(course.id)}><strong>{course.course_code}</strong><span>{course.title}</span><small>{courseCoverage(course.id)}% covered</small></button>)}</aside>
          {selected && <div className="academic-course-detail"><div className="academic-course-title"><div><span className="section-overline">{selected.course_code} / {selected.credit_units} CREDIT UNITS</span><h3>{selected.title}</h3><p>{selected.semester || "Semester not set"}{selected.academic_year ? ` · ${selected.academic_year}` : ""}</p></div><strong>{courseCoverage(selected.id)}%</strong></div><div className="academic-progress"><i style={{ width: `${courseCoverage(selected.id)}%` }} /></div>
            <div className="academic-topics-heading"><strong>Syllabus topics ({selectedTopics.length})</strong><button className="button-secondary button-small" onClick={() => setShowTopicForm(true)}><Plus size={13} /> Add topic</button></div>
            {showTopicForm && <form className="academic-inline-form" onSubmit={addTopic}><input autoFocus required value={topicTitle} onChange={(e) => setTopicTitle(e.target.value)} placeholder="Topic or syllabus section" /><button className="button-primary" disabled={saving}>Add</button><button type="button" className="button-secondary" onClick={() => setShowTopicForm(false)}>Cancel</button></form>}
            {selectedTopics.length ? <div className="academic-topic-list">{selectedTopics.map((topic) => <article key={topic.id}><div className="academic-topic-top"><strong>{topic.title}</strong><select aria-label={`Status for ${topic.title}`} value={topic.status} onChange={(e) => void updateTopic(topic, { status: e.target.value as Topic["status"] })}>{Object.entries(statusLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></div><div className="academic-topic-controls"><label>Coverage <strong>{topic.coverage_percent}%</strong><input type="range" min="0" max="100" value={topic.coverage_percent} onChange={(e) => setTopics((old) => old.map((row) => row.id === topic.id ? { ...row, coverage_percent: Number(e.target.value) } : row))} onMouseUp={(e) => void updateTopic(topic, { coverage_percent: Number((e.target as HTMLInputElement).value) })} onTouchEnd={(e) => void updateTopic(topic, { coverage_percent: Number((e.target as HTMLInputElement).value) })} /></label><label>Understanding <strong>{topic.understanding_percent}%</strong><input type="range" min="0" max="100" value={topic.understanding_percent} onChange={(e) => setTopics((old) => old.map((row) => row.id === topic.id ? { ...row, understanding_percent: Number(e.target.value) } : row))} onMouseUp={(e) => void updateTopic(topic, { understanding_percent: Number((e.target as HTMLInputElement).value) })} onTouchEnd={(e) => void updateTopic(topic, { understanding_percent: Number((e.target as HTMLInputElement).value) })} /></label></div></article>)}</div> : <div className="academic-empty"><BookOpen size={20} /><strong>No syllabus topics yet.</strong><p>Add topics from your course outline to measure actual coverage.</p></div>}
          </div>}
        </div>}
      </section>}
      {tab === "coursework" && <AcademicCourseworkPage />}
      {tab === "assessments" && <section className="academic-section">
        <div className="academic-section-heading"><div><span className="section-overline">ASSESSMENT REGISTER</span><h2>Assessments & results</h2><p>Record assessment dates, marks, weighting and the syllabus topics they cover.</p></div><button className="button-primary" disabled={!courses.length} onClick={() => setShowAssessmentForm(true)}><Plus size={14} /> Add assessment</button></div>
        {!courses.length ? <div className="academic-empty"><GraduationCap size={20} /><strong>Add a course first.</strong><p>Assessments must belong to a course.</p></div> : <>
          <div className="academic-filter-course"><label>Course<select value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)}>{courses.map((course) => <option key={course.id} value={course.id}>{course.course_code} · {course.title}</option>)}</select></label></div>
          {showAssessmentForm && <form className="academic-form" onSubmit={addAssessment}><div className="academic-form-title"><strong>New assessment</strong><button type="button" className="button-secondary button-small" onClick={() => setShowAssessmentForm(false)}>Cancel</button></div><div className="academic-form-grid"><label>Assessment title<input required value={assessmentTitle} onChange={(e) => setAssessmentTitle(e.target.value)} placeholder="e.g. Mid-semester test" /></label><label>Type<select value={assessmentType} onChange={(e) => setAssessmentType(e.target.value)}>{["test","quiz","practical","assignment","presentation","exam","other"].map((v) => <option key={v} value={v}>{v}</option>)}</select></label><label>Date<input type="date" required value={assessmentDate} onChange={(e) => setAssessmentDate(e.target.value)} /></label><label>Total marks<input type="number" min="1" step="0.5" required value={totalMarks} onChange={(e) => setTotalMarks(e.target.value)} /></label><label>Weight (%) <span className="academic-optional">optional</span><input type="number" min="0" max="100" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} /></label></div><div className="academic-topic-picker"><strong>Topics covered by this assessment</strong><p>Select the syllabus topics this assessment will test. This makes risk detection more precise.</p>{selectedTopics.length ? selectedTopics.map((topic) => <label key={topic.id}><input type="checkbox" checked={linkedTopics.includes(topic.id)} onChange={(e) => setLinkedTopics((old) => e.target.checked ? [...old, topic.id] : old.filter((id) => id !== topic.id))} />{topic.title}</label>) : <small>Add syllabus topics to this course first.</small>}</div><button className="button-primary" disabled={saving}>{saving ? "Saving…" : "Save assessment"}</button></form>}
          {courseAssessmentRows.length ? <div className="academic-assessment-list">{courseAssessmentRows.map((item) => <article className="academic-assessment-card" key={item.id}><div className="academic-assessment-main"><span className={item.status === "completed" ? "assessment-state done" : "assessment-state"}>{item.status}</span><strong>{item.title}</strong><span>{item.assessment_type} · {new Date(item.assessment_date + "T00:00:00").toLocaleDateString()} · {item.total_marks} marks{item.weight_percent !== null ? ` · ${item.weight_percent}% weight` : ""}</span></div>{item.status === "completed" ? <div className="academic-score"><strong>{item.obtained_marks}/{item.total_marks}</strong><span>{Math.round(Number(item.obtained_marks) / Number(item.total_marks) * 100)}%</span></div> : <div className="academic-score-entry"><input aria-label={`Score for ${item.title}`} type="number" min="0" max={item.total_marks} step="0.5" placeholder="Score" value={scoreInputs[item.id] ?? ""} onChange={(e) => setScoreInputs((old) => ({ ...old, [item.id]: e.target.value }))} /><button className="button-secondary button-small" onClick={() => void saveScore(item)}>Save result</button></div>}</article>)}</div> : <div className="academic-empty"><Target size={20} /><strong>No assessments for this course yet.</strong><p>Add upcoming tests, quizzes, practicals or exams.</p></div>}
        </>}
      </section>}
    </>}
    <footer className="academic-footnote">ACADEMIC COMMAND CENTRE / Coursework management is active. GPA tracking and academic notes are next.</footer>
  </div>;
}
