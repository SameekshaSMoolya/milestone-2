"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500";

export default function ProjectsWorkspace() {
  const supabase = createClient();
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState({ name: "", location: "", budget: "", progress: "0", start_date: "", deadline: "", status: "Planned" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase is not configured. Add the public URL and publishable key to .env.local."); return; }
    const { data, error: queryError } = await supabase.from("projects").select("*").order("created_at", { ascending: false });
    if (queryError) setError("Could not load projects. Confirm your Supabase configuration and apply the project schema.");
    else { setProjects(data || []); setError(""); }
  }, [supabase]);
  useEffect(() => { const timer = window.setTimeout(load, 0); return () => window.clearTimeout(timer); }, [load]);
  async function createProject(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!supabase) { setError("Supabase is not configured."); setBusy(false); return; }
    const payload = { ...form, name: form.name.trim(), location: form.location.trim(), budget: Number(form.budget), progress: Number(form.progress) };
    const { error: insertError } = await supabase.from("projects").insert(payload);
    if (insertError) setError(insertError.message);
    else { setMessage("Project created."); setForm({ name: "", location: "", budget: "", progress: "0", start_date: "", deadline: "", status: "Planned" }); await load(); }
    setBusy(false);
  }
  async function updateProject(project) {
    const progress = window.prompt("Project progress (0–100)", String(project.progress));
    if (progress === null) return;
    const value = Number(progress);
    if (!Number.isInteger(value) || value < 0 || value > 100) { setError("Progress must be an integer from 0 to 100."); return; }
    const status = window.prompt("Status: Planned, In Progress, On Hold, or Completed", project.status);
    if (status === null) return;
    if (!["Planned", "In Progress", "On Hold", "Completed"].includes(status)) { setError("Choose a valid project status."); return; }
    const { error: updateError } = await supabase.from("projects").update({ progress: value, status }).eq("id", project.id);
    if (updateError) setError(updateError.message); else { setMessage("Project updated."); await load(); }
  }
  async function removeProject(project) {
    if (!window.confirm(`Delete “${project.name}”? Linked expenses or resources may prevent deletion.`)) return;
    const { error: deleteError } = await supabase.from("projects").delete().eq("id", project.id);
    if (deleteError) setError(deleteError.message); else { setMessage("Project deleted."); await load(); }
  }
  return <div className="space-y-6"><header><h1 className="text-2xl font-bold text-slate-900">Projects</h1><p className="mt-1 text-sm text-slate-500">Create and track project budgets, dates, progress, and status.</p></header>
    {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || message}</p>}
    <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 font-semibold">Create project</h2><form onSubmit={createProject} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><input className={input} placeholder="Project name" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /><input className={input} placeholder="Location" maxLength={160} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} required /><input className={input} type="number" min="0" step="0.01" placeholder="Budget (₹)" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} required /><label className="text-xs text-slate-600">Start date<input className={`${input} mt-1`} type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required /></label><label className="text-xs text-slate-600">Deadline<input className={`${input} mt-1`} type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} required /></label><select className={input} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option>Planned</option><option>In Progress</option><option>On Hold</option><option>Completed</option></select><label className="text-xs text-slate-600">Progress: {form.progress}%<input className={`${input} mt-1`} type="range" min="0" max="100" value={form.progress} onChange={(e) => setForm({ ...form, progress: e.target.value })} /></label><button disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Create project"}</button></form></section>
    <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 font-semibold">Your projects</h2>{projects.length === 0 ? <p className="text-sm text-slate-500">No projects yet.</p> : <div className="grid gap-3 lg:grid-cols-2">{projects.map((p) => <article key={p.id} className="rounded-lg border border-slate-200 p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{p.name}</h3><p className="text-sm text-slate-500">{p.location} · {p.status}</p></div><div className="flex gap-3 text-sm"><button className="text-emerald-700" onClick={() => updateProject(p)}>Edit</button><button className="text-red-700" onClick={() => removeProject(p)}>Delete</button></div></div><div className="mt-4 grid grid-cols-2 gap-2 text-sm"><p>Budget <strong>₹{Number(p.budget).toLocaleString("en-IN")}</strong></p><p>Progress <strong>{p.progress}%</strong></p><p>Starts {p.start_date}</p><p>Deadline {p.deadline}</p></div><div className="mt-3 h-2 rounded bg-slate-100"><div className="h-full rounded bg-emerald-600" style={{ width: `${p.progress}%` }} /></div></article>)}</div>}</section>
  </div>;
}
