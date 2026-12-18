"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const panel = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const field = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-500";
const attendanceStatusLabels = { present: "Present", half_day: "Half Day", absent: "Absent" };
const attendanceWageMultipliers = { present: 1, half_day: 0.5, absent: 0 };

function calculateAttendanceWage(status, dailyWage) {
  return dailyWage * (attendanceWageMultipliers[status] ?? 0);
}

export default function ResourceWorkspace({ mode }) {
  const isLabour = mode === "labour";
  const supabase = createClient();
  const [projects, setProjects] = useState([]);
  const [items, setItems] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [wageTotals, setWageTotals] = useState({});
  const [transactions, setTransactions] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [ownerId, setOwnerId] = useState(null);
  const [form, setForm] = useState({ project_id: "", full_name: "", phone: "", trade: "", daily_wage: "", name: "", unit: "", quantity: "", low_stock_threshold: "" });
  const [transaction, setTransaction] = useState({ material_id: "", transaction_type: "Purchase", quantity: "", unit_cost: "", notes: "" });

  const load = useCallback(async () => {
    setError("");
    if (!supabase) { setError("Supabase is not configured. Add the public URL and publishable key to .env.local."); return; }
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) { setError("Sign in to load owner-scoped records."); return; }
    setOwnerId(user.id);
    const projectQuery = supabase.from("projects").select("id,name").eq("owner_id", user.id).order("name");
    const resourceQuery = isLabour
      ? supabase.from("labourers").select("*").eq("owner_id", user.id).order("full_name")
      : supabase.from("materials").select("*").eq("owner_id", user.id).order("created_at", { ascending: false });
    const [{ data: projectRows, error: projectError }, { data: resourceRows, error: resourceError }] = await Promise.all([projectQuery, resourceQuery]);
    if (projectError || resourceError) {
      setError(isLabour ? "Could not load labour records. Check the table permissions and schema." : "Could not load materials. Confirm the Supabase connection and migration.");
      return;
    }
    setProjects(projectRows || []);
    setItems(resourceRows || []);
    if (isLabour) {
      const [{ data: attendanceRows, error: attendanceError }, { data: totalsRows, error: totalsError }] = await Promise.all([
        supabase.from("labour_attendance").select("*").eq("owner_id", user.id).eq("attendance_date", date).order("created_at", { ascending: false }),
        supabase.from("labour_wage_totals").select("labourer_id,total_wage").eq("owner_id", user.id),
      ]);
      if (attendanceError || totalsError) setError("Could not load attendance or cumulative wage totals.");
      else {
        setAttendance(attendanceRows || []);
        setWageTotals(Object.fromEntries((totalsRows || []).map((row) => [row.labourer_id, Number(row.total_wage)])));
      }
    } else {
      const { data, error: transactionError } = await supabase.from("material_transactions").select("*,materials!material_transactions_material_id_fkey(name,unit)").order("transaction_date", { ascending: false }).limit(100);
      if (transactionError) setError("Could not load material history.");
      else setTransactions(data || []);
    }
  }, [date, isLabour, supabase]);

  useEffect(() => { const timer = window.setTimeout(load, 0); return () => window.clearTimeout(timer); }, [load]);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function saveResource(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!supabase) { setError("Supabase is not configured."); setBusy(false); return; }
    if (isLabour && !ownerId) { setError("Sign in to register a labourer."); setBusy(false); return; }
    const payload = isLabour
      ? { owner_id: ownerId, full_name: form.full_name.trim(), phone: form.phone.trim(), trade: form.trade.trim(), daily_wage: Number(form.daily_wage) }
      : { project_id: form.project_id, name: form.name.trim(), unit: form.unit.trim(), low_stock_threshold: Number(form.low_stock_threshold || 0) };
    const { error: saveError } = await supabase.from(isLabour ? "labourers" : "materials").insert(payload);
    if (saveError) setError(saveError.message);
    else {
      setMessage(isLabour ? "Labourer registered." : "Material added to inventory.");
      setForm({ project_id: "", full_name: "", phone: "", trade: "", daily_wage: "", name: "", unit: "", quantity: "", low_stock_threshold: "" });
      await load();
    }
    setBusy(false);
  }

  async function removeResource(id) {
    if (!window.confirm(`Delete this ${isLabour ? "worker" : "material"}? Existing history may prevent deletion.`)) return;
    let query = supabase.from(isLabour ? "labourers" : "materials").delete().eq("id", id);
    if (ownerId) query = query.eq("owner_id", ownerId);
    const { error: deleteError } = await query;
    if (deleteError) setError(deleteError.message); else { setMessage("Record deleted."); await load(); }
  }

  async function editLabourer(labourer) {
    const fullName = window.prompt("Labourer name", labourer.full_name);
    if (fullName === null) return;
    const phone = window.prompt("Phone", labourer.phone || "");
    if (phone === null) return;
    const trade = window.prompt("Trade", labourer.trade || "");
    if (trade === null) return;
    if (!fullName.trim() || !ownerId) { setError("Labourer name is required."); return; }
    const { error: editError } = await supabase.from("labourers").update({ full_name: fullName.trim(), phone: phone.trim(), trade: trade.trim() }).eq("id", labourer.id).eq("owner_id", ownerId);
    if (editError) setError(editError.message); else { setMessage("Labourer updated."); await load(); }
  }

  async function saveAttendance(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!supabase) { setError("Supabase is not configured."); setBusy(false); return; }
    const values = new FormData(event.currentTarget);
    const labourer = items.find((row) => row.id === values.get("labourer_id"));
    const projectId = values.get("project_id");
    const status = values.get("status");
    if (!labourer || !projectId || !ownerId) { setError("Choose a labourer and project."); setBusy(false); return; }
    const dailyWage = Number(labourer.daily_wage);
    const wageAmount = calculateAttendanceWage(status, dailyWage);
    const existingResult = await supabase.from("labour_attendance").select("id").eq("owner_id", ownerId).eq("labourer_id", labourer.id).eq("attendance_date", date).limit(1).maybeSingle();
    if (existingResult.error) { setError(existingResult.error.message); setBusy(false); return; }
    const attendancePayload = { owner_id: ownerId, labourer_id: labourer.id, project_id: projectId, attendance_date: date, status, daily_wage: dailyWage, wage_amount: wageAmount };
    const attendanceWrite = existingResult.data
      ? await supabase.from("labour_attendance").update(attendancePayload).eq("id", existingResult.data.id).eq("owner_id", ownerId)
      : await supabase.from("labour_attendance").insert(attendancePayload);
    if (attendanceWrite.error) setError(attendanceWrite.error.message); else { setMessage(`Attendance saved. Wage: ₹${wageAmount.toFixed(2)}.`); await load(); }
    setBusy(false);
  }

  async function updateAttendance(row, status) {
    const labourer = items.find((item) => item.id === row.labourer_id);
    if (!labourer || !ownerId) { setError("Could not find the labourer for this attendance record."); return; }
    const dailyWage = Number(labourer.daily_wage);
    const wageAmount = calculateAttendanceWage(status, dailyWage);
    const { error: updateError } = await supabase.from("labour_attendance").update({ status, daily_wage: dailyWage, wage_amount: wageAmount }).eq("id", row.id).eq("owner_id", ownerId);
    if (updateError) setError(updateError.message); else { setMessage("Attendance updated."); await load(); }
  }

  async function deleteAttendance(row) {
    if (!window.confirm("Delete this attendance record?")) return;
    const { error: deleteError } = await supabase.from("labour_attendance").delete().eq("id", row.id).eq("owner_id", ownerId);
    if (deleteError) setError(deleteError.message); else { setMessage("Attendance deleted."); await load(); }
  }

  async function saveTransaction(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    if (!supabase) { setError("Supabase is not configured."); setBusy(false); return; }
    const material = items.find((row) => row.id === transaction.material_id);
    const { error: transactionError } = await supabase.from("material_transactions").insert({ project_id: material.project_id, material_id: material.id, transaction_type: transaction.transaction_type, quantity: Number(transaction.quantity), unit_cost: Number(transaction.unit_cost || 0), notes: transaction.notes.trim(), transaction_date: date });
    if (transactionError) setError(transactionError.message); else { setMessage("Inventory transaction recorded and stock updated."); setTransaction({ material_id: "", transaction_type: "Purchase", quantity: "", unit_cost: "", notes: "" }); await load(); }
    setBusy(false);
  }

  async function editMaterial(row) {
    const name = window.prompt("Material name", row.name);
    if (name === null) return;
    const unit = window.prompt("Unit (e.g. bags, kg, pieces)", row.unit);
    if (unit === null) return;
    const thresholdText = window.prompt("Low stock threshold", String(row.low_stock_threshold));
    if (thresholdText === null) return;
    const threshold = Number(thresholdText);
    if (!name.trim() || !unit.trim() || !Number.isFinite(threshold) || threshold < 0) { setError("Enter a name, unit, and non-negative threshold."); return; }
    const { error: editError } = await supabase.from("materials").update({ name: name.trim(), unit: unit.trim(), low_stock_threshold: threshold }).eq("id", row.id);
    if (editError) setError(editError.message); else { setMessage("Material updated."); await load(); }
  }

  return <div className="space-y-6">
    <header><h1 className="text-2xl font-bold text-slate-900">{isLabour ? "Labour Management" : "Material Management"}</h1><p className="mt-1 text-sm text-slate-500">{isLabour ? "Register labourers, record project attendance, and track earned wages." : "Manage project inventory, purchases, consumption, and low stock."}</p></header>
    {(error || message) && <p role={error ? "alert" : "status"} className={`rounded-lg border p-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || message}</p>}
    <section className={panel}><h2 className="mb-4 font-semibold">{isLabour ? "Register labourer" : "Add material"}</h2>
      {!isLabour && projects.length === 0 && <p className="mb-3 text-sm text-amber-700">Create a project before adding materials.</p>}
      <form onSubmit={saveResource} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {isLabour ? <><input className={field} name="full_name" placeholder="Labourer name" value={form.full_name} onChange={updateForm} required maxLength={120} /><input className={field} name="phone" placeholder="Phone" value={form.phone} onChange={updateForm} maxLength={30} /><input className={field} name="trade" placeholder="Trade" value={form.trade} onChange={updateForm} maxLength={80} /><input className={field} name="daily_wage" type="number" min="0" step="0.01" placeholder="Daily wage (₹)" value={form.daily_wage} onChange={updateForm} required />
        </> : <><input className={field} name="name" placeholder="Material name" value={form.name} onChange={updateForm} required maxLength={120} /><input className={field} name="unit" placeholder="Unit (bags, kg, pieces)" value={form.unit} onChange={updateForm} required maxLength={30} /><input className={field} name="low_stock_threshold" type="number" min="0" step="0.001" placeholder="Low stock threshold" value={form.low_stock_threshold} onChange={updateForm} />
        </>}
        {!isLabour && <select className={field} name="project_id" value={form.project_id} onChange={updateForm} required><option value="">Choose project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>}
        <button disabled={busy || (!isLabour && !projects.length)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : isLabour ? "Register labourer" : "Add material"}</button>
      </form>
    </section>
    {isLabour ? <>
      <section className={panel}><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">Daily attendance</h2><p className="text-sm text-slate-500">Present pays full wage; Half Day pays half; Absent pays zero.</p></div><label className="text-sm">Date<input className={`${field} mt-1`} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div>
        {items.length && projects.length ? <form onSubmit={saveAttendance} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><select className={field} name="labourer_id" required><option value="">Choose labourer</option>{items.map((labourer) => <option value={labourer.id} key={labourer.id}>{labourer.full_name} — ₹{Number(labourer.daily_wage).toFixed(2)}/day</option>)}</select><select className={field} name="project_id" required><option value="">Choose project</option>{projects.map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}</select><select className={field} name="status"><option value="present">Present</option><option value="half_day">Half Day</option><option value="absent">Absent</option></select><button disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Save attendance</button></form> : <p className="text-sm text-slate-500">Register a labourer and create a project to record attendance.</p>}
        <div className="mt-4 space-y-2">{attendance.map((row) => <AttendanceRow key={row.id} row={row} labourer={items.find((item) => item.id === row.labourer_id)} project={projects.find((item) => item.id === row.project_id)} onSave={updateAttendance} onDelete={deleteAttendance} />)}</div>
      </section>
      <section className={panel}><h2 className="mb-3 font-semibold">Labourers</h2>{items.length === 0 ? <p className="text-sm text-slate-500">No labourers registered yet.</p> : <div className="space-y-2">{items.map((labourer) => <WorkerRow key={labourer.id} worker={labourer} total={wageTotals[labourer.id] || 0} ownerId={ownerId} supabase={supabase} onEdit={() => editLabourer(labourer)} onRemove={removeResource} onRefresh={load} setError={setError} />)}</div>}</section>
    </> : <>
      <section className={panel}><h2 className="mb-4 font-semibold">Record purchase or consumption</h2>{items.length ? <form onSubmit={saveTransaction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><select className={field} value={transaction.material_id} onChange={(e) => setTransaction({ ...transaction, material_id: e.target.value })} required><option value="">Choose material</option>{items.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.quantity} {m.unit}</option>)}</select><select className={field} value={transaction.transaction_type} onChange={(e) => setTransaction({ ...transaction, transaction_type: e.target.value })}><option>Purchase</option><option>Consumption</option></select><input className={field} type="number" min="0.001" step="0.001" placeholder="Quantity" value={transaction.quantity} onChange={(e) => setTransaction({ ...transaction, quantity: e.target.value })} required /><input className={field} type="number" min="0" step="0.01" placeholder="Unit cost (₹, optional)" value={transaction.unit_cost} onChange={(e) => setTransaction({ ...transaction, unit_cost: e.target.value })} /><input className={field} placeholder="Notes (optional)" value={transaction.notes} onChange={(e) => setTransaction({ ...transaction, notes: e.target.value })} maxLength={300} /><button disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Record transaction</button></form> : <p className="text-sm text-slate-500">Add material to inventory first.</p>}</section>
      <section className={panel}><h2 className="mb-3 font-semibold">Inventory</h2>{items.length === 0 ? <p className="text-sm text-slate-500">No materials registered yet.</p> : <div className="space-y-2">{items.map((row) => <div key={row.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-lg p-3 ${Number(row.quantity) <= Number(row.low_stock_threshold) ? "bg-amber-50" : "bg-slate-50"}`}><div><p className="font-medium">{row.name} {Number(row.quantity) <= Number(row.low_stock_threshold) && <span className="text-xs font-semibold text-amber-800">Low stock</span>}</p><p className="text-sm text-slate-500">{projects.find((p) => p.id === row.project_id)?.name} · threshold {row.low_stock_threshold} {row.unit}</p></div><div className="flex items-center gap-3"><strong>{row.quantity} {row.unit}</strong><button className="text-sm text-emerald-700" onClick={() => editMaterial(row)}>Edit</button><button className="text-sm text-red-700" onClick={() => removeResource(row.id)}>Delete</button></div></div>)}</div>}</section>
      <section className={panel}><h2 className="mb-3 font-semibold">Recent inventory history</h2>{transactions.length === 0 ? <p className="text-sm text-slate-500">No transactions yet.</p> : <div className="space-y-2">{transactions.map((row) => <div className="flex justify-between rounded-lg bg-slate-50 p-3 text-sm" key={row.id}><span>{row.transaction_date} · {row.materials?.name} · {row.transaction_type}</span><strong>{row.quantity} {row.materials?.unit}</strong></div>)}</div>}</section>
    </>}
  </div>;
}

function WorkerRow({ worker, total, ownerId, supabase, onEdit, onRemove, onRefresh, setError }) {
  const [wage, setWage] = useState(String(worker.daily_wage));
  async function saveWage() {
    const value = Number(wage);
    if (!Number.isFinite(value) || value < 0) { setError("Daily wage must be zero or greater."); return; }
    const { error } = await supabase.from("labourers").update({ daily_wage: value }).eq("id", worker.id).eq("owner_id", ownerId);
    if (error) setError(error.message); else await onRefresh();
  }
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"><div><p className="font-medium">{worker.full_name}</p><p className="text-sm text-slate-500">{worker.trade || "Labourer"} · {worker.phone || "No phone"}</p><p className="text-xs text-slate-500">Cumulative wages: ₹{Number(total).toFixed(2)}</p></div><div className="flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor={`wage-${worker.id}`}>Daily wage</label><input id={`wage-${worker.id}`} className="w-28 rounded border px-2 py-1 text-sm" aria-label="Daily wage" type="number" min="0" step="0.01" value={wage} onChange={(e) => setWage(e.target.value)} /><button className="text-sm text-emerald-700" onClick={saveWage}>Save wage</button><button className="text-sm text-emerald-700" onClick={onEdit}>Edit details</button><button className="text-sm text-red-700" onClick={() => onRemove(worker.id)}>Delete</button></div></div>;
}

function AttendanceRow({ row, labourer, project, onSave, onDelete }) {
  const [status, setStatus] = useState(row.status);
  return <form onSubmit={(event) => { event.preventDefault(); onSave(row, status); }} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm">
    <div><p className="font-medium">{labourer?.full_name || "Labourer"} · {project?.name || "Project"}</p><p className="text-slate-500">{attendanceStatusLabels[row.status] || row.status} · Daily rate ₹{Number(row.daily_wage).toFixed(2)} · Wage ₹{Number(row.wage_amount).toFixed(2)}</p></div>
    <div className="flex items-center gap-2"><select className="rounded border border-slate-300 bg-white px-2 py-1" value={status} onChange={(event) => setStatus(event.target.value)}><option value="present">Present</option><option value="half_day">Half Day</option><option value="absent">Absent</option></select><button className="text-emerald-700">Save</button><button type="button" className="text-red-700" onClick={() => onDelete(row)}>Delete</button></div>
  </form>;
}
