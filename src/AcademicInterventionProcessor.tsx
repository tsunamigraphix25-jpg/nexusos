import { useEffect } from "react";
import { supabase } from "./lib/supabase";

// Process due academic reminders while the authenticated app is open.
// Browser-closed delivery requires a separate background push service.
export function AcademicInterventionProcessor() {
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let running = false;
    const process = async () => {
      if (running || document.visibilityState === "hidden") return;
      running = true;
      try {
        await client.rpc("process_academic_intervention_reminders");
      } finally {
        running = false;
      }
    };
    void process();
    const timer = window.setInterval(() => void process(), 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void process(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);
  return null;
}