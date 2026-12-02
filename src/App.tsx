import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity,
  Archive,
  Clock3,
  Loader2,
  RotateCcw,
  Tag,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  Brain,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  Compass,
  FolderKanban,
  HeartPulse,
  Home,
  Inbox,
  Lightbulb,
  Menu,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Timer,
  Wallet,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { TasksPage, ProjectsPage } from "./ProjectsTasks";
import { FocusRoomPage } from "./FocusRoom";
import { DailyPlanningPage } from "./DailyPlanning";
import { ReminderCentrePage } from "./ReminderCentre";
import { LearningHubPage } from "./LearningHub";
import { AcademicRiskDashboard } from "./AcademicRiskDashboard";
import { AcademicInterventionProcessor } from "./AcademicInterventionProcessor";

type PageId =
  | "home"
  | "inbox"
  | "tasks"
  | "projects"
  | "plan"
  | "reminders"
  | "learning"
  | "calendar"
  | "focus"
  | "memory"
  | "university"
  | "studio"
  | "innovation"
  | "finance"
  | "wellness"
  | "insights"
  | "settings";

const navigation = [
  {
    label: "YOUR SPACE",
    items: [
      { id: "home" as const, label: "Overview", icon: Home },
      { id: "inbox" as const, label: "Inbox", icon: Inbox },
      { id: "tasks" as const, label: "Tasks", icon: Check },
      { id: "plan" as const, label: "Daily plan", icon: CalendarDays },
      { id: "reminders" as const, label: "Reminders", icon: Bell },
      { id: "learning" as const, label: "Academic command", icon: BookOpen },
      { id: "projects" as const, label: "Projects", icon: FolderKanban },
      { id: "calendar" as const, label: "Calendar", icon: CalendarDays },
      { id: "focus" as const, label: "Focus room", icon: Timer },
      { id: "memory" as const, label: "Memory", icon: Brain },
    ],
  },
  {
    label: "WORK & GROWTH",
    items: [
      { id: "university" as const, label: "University", icon: BookOpen },
      { id: "studio" as const, label: "Creative studio", icon: BriefcaseBusiness },
      { id: "innovation" as const, label: "Innovation", icon: Lightbulb },
    ],
  },
  {
    label: "LIFE",
    items: [
      { id: "finance" as const, label: "Finance", icon: Wallet },
      { id: "wellness" as const, label: "Life & wellness", icon: HeartPulse },
      { id: "insights" as const, label: "Insights", icon: Activity },
    ],
  },
];

const pageNames: Record<PageId, string> = {
  home: "Overview",
  inbox: "Inbox",
  tasks: "Tasks",
  projects: "Projects",
  plan: "Daily plan",
  reminders: "Reminders",
  learning: "Academic Command Centre",
  calendar: "Calendar",
  focus: "Focus room",
  memory: "Memory",
  university: "University",
  studio: "Creative studio",
  innovation: "Innovation",
  finance: "Finance",
  wellness: "Life & wellness",
  insights: "Insights",
  settings: "Settings",
};

function App() {
  const [activePage, setActivePage] = useState<PageId>("home");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailConfirmed] = useState(() => new URLSearchParams(window.location.search).get("confirmed") === "true");

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  function navigate(page: PageId) {
    setActivePage(page);
    setMobileNavOpen(false);
  }

  if (authLoading) {
    return <div className="auth-loading"><img className="brand-symbol" src="/nexusos-mark.svg" alt="NexusOS" /><span>Preparing your space…</span></div>;
  }

  if (!isSupabaseConfigured || !supabase) {
    return <AuthScreen configured={false} />;
  }

  if (!session) {
    return <AuthScreen configured onAuthenticated={setSession} />;
  }

  return (
    <div className="app-frame">
      <AcademicInterventionProcessor />
      {mobileNavOpen && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <div className="brand-lockup">
          <img className="brand-symbol" src="/nexusos-mark.svg" alt="NexusOS" />
          <div className="brand-wordmark">Nexus<span>OS</span></div>
          <button className="icon-button sidebar-close" onClick={() => setMobileNavOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <button className="workspace-picker">
          <div className="workspace-avatar">S</div>
          <div className="workspace-copy">
            <strong>Personal workspace</strong>
            <span>Samuel's space</span>
          </div>
          <ChevronDown size={15} />
        </button>

        <div className="nav-scroll">
          {navigation.map((section) => (
            <div className="nav-section" key={section.label}>
              <div className="nav-section-label">{section.label}</div>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    className={`nav-link ${activePage === item.id ? "nav-link-active" : ""}`}
                    key={item.id}
                    onClick={() => navigate(item.id)}
                  >
                    <Icon size={17} strokeWidth={1.8} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <button className={`nav-link ${activePage === "settings" ? "nav-link-active" : ""}`} onClick={() => navigate("settings")}>
            <Settings2 size={17} strokeWidth={1.8} />
            <span>Settings</span>
          </button>
          <div className="profile-card">
            <div className="profile-avatar">SS</div>
            <div className="profile-copy">
              <strong>{session.user.email ?? "NexusOS account"}</strong>
              <span>{session.user.email_confirmed_at ? "Email confirmed" : "Personal account"}</span>
            </div>
            <button className="profile-more" aria-label="Sign out" title="Sign out" onClick={() => supabase?.auth.signOut()}>
              <ChevronDown size={15} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-leading">
            <button className="icon-button mobile-menu-button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
              <Menu size={19} />
            </button>
            <div className="breadcrumb">
              <span>Workspace</span>
              <ChevronRight size={14} />
              <strong>{pageNames[activePage]}</strong>
            </div>
          </div>
          <div className="topbar-trailing">
            <button className="capture-topbar" onClick={() => setCaptureOpen(true)}><Plus size={15} /> <span>Quick capture</span></button>
            <button className="search-trigger" aria-label="Search">
              <Search size={15} />
              <span>Search anything</span>
              <kbd><Command size={10} /> K</kbd>
            </button>
            <span className={`system-status ${isSupabaseConfigured ? "status-ready" : ""}`}>
              <i />
              {isSupabaseConfigured ? "Database configured" : "Setup in progress"}
            </span>
            <button className="icon-button notification-button" aria-label="Open reminders" onClick={() => navigate("reminders")}>
              <Bell size={18} />
              <i />
            </button>
          </div>
        </header>

        {emailConfirmed && <div className="auth-confirmed-banner"><Check size={16} /> Your email is confirmed. Welcome to NexusOS.</div>}
        <div className="page-content">
          {activePage === "home" ? (
            <HomePage today={today} onCapture={() => setCaptureOpen(true)} onNavigate={navigate} />
          ) : activePage === "inbox" ? (
            <InboxPage onCapture={() => setCaptureOpen(true)} />
          ) : activePage === "tasks" ? (
            <TasksPage />
          ) : activePage === "projects" ? (
            <ProjectsPage />
          ) : activePage === "plan" ? (
            <DailyPlanningPage />
          ) : activePage === "reminders" ? (
            <ReminderCentrePage />
          ) : activePage === "learning" ? (
            <LearningHubPage />
          ) : activePage === "focus" ? (
            <FocusRoomPage />
          ) : (
            <ModulePlaceholder page={activePage} onBack={() => navigate("home")} />
          )}
        </div>
      </main>

      {captureOpen && <CaptureDialog onClose={() => setCaptureOpen(false)} onSaved={() => { if (activePage !== "inbox") setActivePage("inbox"); }} />}
    </div>
  );
}

function AuthScreen({ configured, onAuthenticated }: { configured: boolean; onAuthenticated?: (session: Session | null) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${window.location.origin}/?confirmed=true` } });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (result.data.session) {
      onAuthenticated?.(result.data.session);
    } else {
      setMessage("Account created. Check your inbox for the confirmation link. After confirming, you will return to NexusOS.");
      setMode("signin");
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand"><img className="brand-symbol" src="/nexusos-mark.svg" alt="NexusOS" /><span className="auth-wordmark">Nexus<span>OS</span></span></div>
        <div className="eyebrow"><span className="eyebrow-line" /> YOUR PERSONAL SPACE</div>
        <h1>{configured ? (mode === "signin" ? "Welcome back." : "Create your space.") : "Almost ready."}</h1>
        <p className="auth-intro">{configured ? "Sign in to pick up where your mind left off." : "Add your Supabase project credentials to connect NexusOS."}</p>
        {!configured ? (
          <div className="auth-notice">Supabase is not configured yet. Check that your <code>.env.local</code> file contains the project URL and publishable key, then restart the development server.</div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label htmlFor="auth-email">Email address</label>
            <input id="auth-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
            {error && <div className="auth-error" role="alert">{error}</div>}
            {message && <div className="auth-message" role="status">{message}</div>}
            <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"} <ArrowUpRight size={15} /></button>
            <button className="auth-switch" type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); setMessage(""); }}>
              {mode === "signin" ? "New to NexusOS? Create an account" : "Already have an account? Sign in"}
            </button>
          </form>
        )}
        <div className="auth-foot">NEXUSOS / PRIVATE BY DESIGN</div>
      </div>
    </main>
  );
}

function HomePage({
  today,
  onCapture,
  onNavigate,
}: {
  today: string;
  onCapture: () => void;
  onNavigate: (page: PageId) => void;
}) {
  return (
    <div className="home-view">
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR DAY, WITH ROOM TO THINK</div>
          <h1>Make room for<br /><span>what matters.</span></h1>
          <p className="welcome-subtitle">A little more clarity. A little less noise.</p>
        </div>
        <div className="date-stamp">
          <span className="date-label">TODAY</span>
          <strong>{today.split(",")[0]}</strong>
          <span>{today.substring(today.indexOf(",") + 2)}</span>
        </div>
      </div>

      <AcademicRiskDashboard onOpen={() => onNavigate("learning")} />

      <div className="hero-strip">
        <div className="hero-strip-copy">
          <div className="hero-kicker"><Sparkles size={13} /> YOUR PERSONAL COMMAND CENTRE</div>
          <h2>Start where you are.</h2>
          <p>Capture the thought. Find the next step. Build momentum from there.</p>
        </div>
        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="orbit-core"><img src="/nexusos-mark.svg" alt="" /></div>
          <div className="orbit-spark orbit-spark-one" />
          <div className="orbit-spark orbit-spark-two" />
        </div>
        <div className="hero-index">Nº 001 <span>—</span> YOUR SPACE</div>
      </div>

      <div className="section-heading">
        <div>
          <span className="section-overline">THE ESSENTIALS</span>
          <h2>Your workspace</h2>
        </div>
        <button className="text-action" onClick={() => onNavigate("insights")}>View insights <ArrowUpRight size={15} /></button>
      </div>

      <div className="workspace-grid">
        <button className="workspace-card card-lime" onClick={() => onNavigate("inbox")}>
          <div className="workspace-card-top"><span className="card-icon"><Inbox size={18} /></span><ArrowUpRight size={17} /></div>
          <div className="workspace-card-bottom"><span>01 / CAPTURE</span><strong>Inbox</strong><small>Get it out of your head.</small></div>
        </button>
        <button className="workspace-card card-violet" onClick={() => onNavigate("tasks")}>
          <div className="workspace-card-top"><span className="card-icon"><Check size={18} /></span><ArrowUpRight size={17} /></div>
          <div className="workspace-card-bottom"><span>02 / EXECUTE</span><strong>Tasks</strong><small>Turn intention into action.</small></div>
        </button>
        <button className="workspace-card card-paper" onClick={() => onNavigate("projects")}>
          <div className="workspace-card-top"><span className="card-icon"><FolderKanban size={18} /></span><ArrowUpRight size={17} /></div>
          <div className="workspace-card-bottom"><span>03 / BUILD</span><strong>Projects</strong><small>Keep the bigger picture close.</small></div>
        </button>
      </div>

      <div className="lower-grid">
        <section className="surface-panel focus-panel">
          <div className="panel-heading">
            <div><span className="section-overline">A PLACE TO BEGIN</span><h3>Today's focus</h3></div>
            <span className="panel-number">01</span>
          </div>
          <div className="focus-empty">
            <div className="focus-mark"><Compass size={21} /></div>
            <div><strong>Your next step starts here.</strong><p>Your daily plan is where priorities become a realistic plan.</p></div>
          </div>
          <button className="panel-link" onClick={() => onNavigate("focus")}>Open focus room <ArrowUpRight size={15} /></button>
        </section>

        <section className="surface-panel capture-panel">
          <div className="panel-heading">
            <div><span className="section-overline">CLEAR YOUR HEAD</span><h3>Quick capture</h3></div>
            <span className="capture-plus"><Plus size={17} /></span>
          </div>
          <p className="capture-description">An idea, a reminder, something to look into. Give it a place to land.</p>
          <button className="capture-launch" onClick={onCapture}><span><Plus size={16} /> Capture a thought</span><ArrowUpRight size={16} /></button>
          <div className="capture-footnote"><span className="live-dot" /> YOUR INBOX IS READY</div>
        </section>
      </div>

      <footer className="home-footer">
        <span>NEXUSOS / PERSONAL OPERATING SYSTEM</span>
        <span>MAKE SPACE FOR YOUR NEXT MOVE <ArrowDownLeft size={12} /></span>
      </footer>
    </div>
  );
}

type InboxRecord = { id: string; title: string; content: string | null; item_type: string; status: "inbox" | "processed" | "archived"; created_at: string };

function InboxPage({ onCapture }: { onCapture: () => void }) {
  const [items, setItems] = useState<InboxRecord[]>([]);
  const [view, setView] = useState<InboxRecord["status"]>("inbox");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  async function loadItems() {
    if (!supabase) return;
    setLoading(true); setError("");
    const { data, error: loadError } = await supabase.from("inbox_items").select("id,title,content,item_type,status,created_at").order("created_at", { ascending: false });
    if (loadError) setError(loadError.message); else setItems((data ?? []) as InboxRecord[]);
    setLoading(false);
  }
  useEffect(() => { void loadItems(); }, []);
  async function changeStatus(id: string, status: InboxRecord["status"]) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from("inbox_items").update({ status }).eq("id", id);
    if (updateError) { setError(updateError.message); return; }
    await loadItems();
  }
  const visibleItems = items.filter((item) => item.status === view);
  const counts = { inbox: items.filter((item) => item.status === "inbox").length, processed: items.filter((item) => item.status === "processed").length, archived: items.filter((item) => item.status === "archived").length };
  return (
    <div className="inbox-view">
      <div className="inbox-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> CAPTURE / ORGANISE / RESOLVE</div><h1>Your Inbox<span>.</span></h1><p>Everything you have captured, in one place. Decide what needs attention when you are ready.</p></div><button className="primary-button inbox-add" onClick={onCapture}><Plus size={15} /> Capture something</button></div>
      <div className="inbox-summary"><div><strong>{counts.inbox}</strong><span>To organise</span></div><div><strong>{counts.processed}</strong><span>Processed</span></div><div><strong>{counts.archived}</strong><span>Archived</span></div></div>
      <div className="inbox-toolbar"><div className="inbox-tabs">{(["inbox", "processed", "archived"] as const).map((status) => <button key={status} className={view === status ? "inbox-tab active" : "inbox-tab"} onClick={() => setView(status)}>{status === "inbox" ? "Unprocessed" : status[0].toUpperCase() + status.slice(1)} <span>{counts[status]}</span></button>)}</div><button className="inbox-refresh" onClick={() => void loadItems()} aria-label="Refresh inbox"><RotateCcw size={14} /></button></div>
      {error && <div className="auth-error inbox-error" role="alert">{error.includes("inbox_items") || error.includes("relation") ? "The Inbox database table is not ready yet. Run the NexusOS migration in Supabase SQL Editor, then refresh." : error}</div>}
      {loading ? <div className="inbox-empty"><Loader2 className="spin" size={22} /><strong>Loading your Inbox…</strong></div> : visibleItems.length === 0 ? <div className="inbox-empty"><div className="inbox-empty-icon"><Inbox size={23} /></div><strong>{view === "inbox" ? "A clear space to think." : "Nothing here yet."}</strong><p>{view === "inbox" ? "Capture a task, idea, note or commitment. You do not have to organise it immediately." : "Items you move here will appear in this view."}</p>{view === "inbox" && <button className="secondary-button" onClick={onCapture}><Plus size={15} /> Capture your first item</button>}</div> : <div className="inbox-list">{visibleItems.map((item) => <article className="inbox-item" key={item.id}><div className="inbox-item-mark"><Tag size={16} /></div><div className="inbox-item-body"><strong>{item.title}</strong>{item.content && item.content !== item.title && <p>{item.content}</p>}<div className="inbox-item-meta"><span>{item.item_type.replace("_", " ")}</span><span>·</span><span>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.created_at))}</span></div></div><div className="inbox-item-actions">{view === "inbox" ? <button onClick={() => void changeStatus(item.id, "processed")}>Mark processed <Check size={14} /></button> : view === "processed" ? <button onClick={() => void changeStatus(item.id, "inbox")}><RotateCcw size={14} /> Reopen</button> : <button onClick={() => void changeStatus(item.id, "inbox")}><RotateCcw size={14} /> Restore</button>}{view !== "archived" && <button className="archive-action" onClick={() => void changeStatus(item.id, "archived")} aria-label="Archive item" title="Archive item"><Archive size={15} /></button>}</div></article>)}</div>}
      <div className="inbox-footnote"><Clock3 size={13} /> Your items stay here until you process or archive them.</div>
    </div>
  );
}

function ModulePlaceholder({ page, onBack }: { page: PageId; onBack: () => void }) {
  const Icon = page === "settings" ? Settings2 : page === "calendar" ? CalendarDays : page === "memory" ? Brain : page === "innovation" ? Lightbulb : page === "finance" ? Wallet : page === "wellness" ? HeartPulse : page === "university" ? BookOpen : page === "studio" ? BriefcaseBusiness : page === "focus" ? Timer : page === "inbox" ? Inbox : page === "projects" ? FolderKanban : page === "insights" ? Activity : Check;
  return (
    <div className="module-view">
      <div className="eyebrow"><span className="eyebrow-line" /> NEXUSOS / WORKSPACE</div>
      <div className="module-icon"><Icon size={23} /></div>
      <h1>{pageNames[page]}</h1>
      <p>This space has been mapped into the NexusOS architecture. We'll build it in its planned development phase.</p>
      <button className="secondary-button" onClick={onBack}><ChevronLeft size={16} /> Back to overview</button>
      <div className="module-index">MODULE / {page.toUpperCase()} / IN DEVELOPMENT</div>
    </div>
  );
}

function CaptureDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function saveItem() {
    if (!supabase || !value.trim()) return;
    setBusy(true); setError("");
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) { setError(userError?.message ?? "Please sign in again."); setBusy(false); return; }
    const content = value.trim();
    const title = content.split(String.fromCharCode(10))[0].trim().slice(0, 120) || "Untitled item";
    const { error: insertError } = await supabase.from("inbox_items").insert({ user_id: userData.user.id, title, content, item_type: "other", status: "inbox", source: "quick_capture" });
    setBusy(false);
    if (insertError) { setError(insertError.message); return; }
    onSaved(); onClose();
  }
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="capture-dialog" role="dialog" aria-modal="true" aria-labelledby="capture-title">
        <div className="dialog-top"><span>QUICK CAPTURE / 001</span><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <h2 id="capture-title">What's on your mind?</h2>
        <p>Capture it now. You can organise it when you are ready.</p>
        <textarea autoFocus value={value} onChange={(event) => setValue(event.target.value)} placeholder="A task, idea, commitment, question..." />
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div className="dialog-bottom"><span>{value.length} characters</span><button className="primary-button" onClick={saveItem} disabled={!value.trim() || busy}>{busy ? "Saving…" : "Save to Inbox"} {busy ? <Loader2 size={15} /> : <Check size={15} />}</button></div>
      </div>
    </div>
  );
}

export default App;
