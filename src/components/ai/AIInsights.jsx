"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function AIInsights() {
  const supabase = createClient();
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState(null);
  useEffect(() => {
    let active = true;
    if (!supabase) { const timer = window.setTimeout(() => setError("Supabase is not configured. Add the public URL and publishable key to .env.local."), 0); return () => { active = false; window.clearTimeout(timer); }; }
    supabase.from("projects").select("id,name").order("name").then(({ data, error: queryError }) => {
      if (!active) return;
      if (queryError) setError("Could not load your projects.");
      else { setProjects(data || []); if (data?.length) setProjectId(data[0].id); }
    });
    return () => { active = false; };
  }, [supabase]);
  async function analyze(event) {
    event.preventDefault(); setLoading(true); setError(""); setAnalysis(null);
    try {
      const response = await fetch("/api/ai-analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Analysis request failed.");
      setAnalysis(result.analysis);
    } catch (err) { setError(err.message || "Unable to analyze project."); }
    finally { setLoading(false); }
  }
  const severityClass = { Low: "bg-emerald-100 text-emerald-800", Medium: "bg-amber-100 text-amber-800", High: "bg-red-100 text-red-800" };
  return <div className="space-y-6"><header><h1 className="text-2xl font-bold text-slate-900">AI Project Insights</h1><p className="mt-1 text-sm text-slate-500">Gemini reviews current budget, schedule, labour, and material data for your selected project.</p></header>
    <form onSubmit={analyze} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row"><select aria-label="Project to analyze" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" value={projectId} onChange={(e) => setProjectId(e.target.value)} required><option value="">Choose project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button disabled={loading || !projectId} className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Analyzing…" : "Analyze project"}</button></form>
    {loading && <p role="status" className="text-sm text-slate-600">Gemini is reviewing live project data…</p>}
    {error && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
    {analysis && <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Gemini assessment</h2><span className={`rounded-full px-3 py-1 text-sm font-semibold ${severityClass[analysis.overallSeverity] || severityClass.Medium}`}>{analysis.overallSeverity || "Unclassified"} risk</span></div><p className="text-slate-700">{analysis.summary}</p><div><h3 className="mb-2 font-semibold">Risks identified</h3>{analysis.risks.length ? <ul className="space-y-2">{analysis.risks.map((risk, index) => <li className="rounded-lg bg-slate-50 p-3 text-sm" key={`${risk.category}-${index}`}><strong>{risk.severity} · {risk.category}:</strong> {risk.detail}</li>)}</ul> : <p className="text-sm text-slate-500">No specific risks were returned.</p>}</div><div><h3 className="mb-2 font-semibold">Recommended actions</h3><ul className="list-inside list-disc space-y-1 text-sm text-slate-700">{analysis.recommendations.map((item, index) => <li key={index}>{item}</li>)}</ul></div></section>}
    {!projects.length && !error && <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">Add a project before requesting analysis.</p>}
  </div>;
}
