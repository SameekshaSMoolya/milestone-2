"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const categories = ["Materials", "Labour", "Equipment", "Transport", "Other"];
const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500";

export default function ExpensesWorkspace() {
  const supabase = createClient();
  const [projects, setProjects] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ project_id: "", category: "Materials", amount: "", description: "", expense_date: new Date().toISOString().slice(0, 10) });
  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase is not configured. Add the public URL and publishable key to .env.local."); return; }
    const [{ data: projectRows, error: projectError }, { data: expenseRows, error: expenseError }] = await Promise.all([
      supabase.from("projects").select("id,name").order("name"),
      supabase.from("expenses").select("*,projects(name)").order("expense_date", { ascending: false }),
    ]);
    if (projectError || expenseError) setError("Could not load expenses. Confirm your Supabase configuration and schema.");
    else { setProjects(projectRows || []); setExpenses(expenseRows || []); setError(""); }
  }, [supabase]);
  useEffect(() => { const timer = window.setTimeout(load, 0); return () => window.clearTimeout(timer); }, [load]);
  async function add(event) {
    event.preventDefault(); setError(""); setMessage("");
    if (!supabase) { setError("Supabase is not configured."); return; }
    const { error: insertError } = await supabase.from("expenses").insert({ ...form, amount: Number(form.amount), description: form.description.trim() });
    if (insertError) setError(insertError.message); else { setMessage("Expense recorded."); setForm({ ...form, amount: "", description: "" }); await load(); }
  }
  async function remove(id) {
    if (!window.confirm("Delete this expense record?")) return;
    const { error: deleteError } = await supabase.from("expenses").delete().eq("id", id);
    if (deleteError) setError(deleteError.message); else { setMessage("Expense deleted."); await load(); }
  }
  return <div className="space-y-6"><header><h1 className="text-2xl font-bold text-slate-900">Expenses</h1><p className="mt-1 text-sm text-slate-500">Record project spending and review category totals.</p></header>
    {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || message}</p>}
    <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 font-semibold">Record expense</h2>{projects.length === 0 && <p className="mb-3 text-sm text-amber-700">Create a project before recording expenses.</p>}<form onSubmit={add} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><select className={input} required value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">Choose project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select><input className={input} type="number" min="0.01" step="0.01" placeholder="Amount (₹)" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /><input className={input} placeholder="Description" maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /><label className="text-xs text-slate-600">Date<input className={`${input} mt-1`} type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></label><button disabled={!projects.length} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save expense</button></form></section>
    <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 font-semibold">Expense history</h2>{expenses.length === 0 ? <p className="text-sm text-slate-500">No expenses recorded yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="p-2">Date</th><th className="p-2">Project</th><th className="p-2">Category</th><th className="p-2">Description</th><th className="p-2 text-right">Amount</th><th /></tr></thead><tbody>{expenses.map((e) => <tr className="border-b last:border-0" key={e.id}><td className="p-2">{e.expense_date}</td><td className="p-2">{e.projects?.name}</td><td className="p-2">{e.category}</td><td className="p-2">{e.description || "—"}</td><td className="p-2 text-right">₹{Number(e.amount).toLocaleString("en-IN")}</td><td className="p-2"><button className="text-red-700" onClick={() => remove(e.id)}>Delete</button></td></tr>)}</tbody></table></div>}</section>
  </div>;
}
