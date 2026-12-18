"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Building2, IndianRupee, Info, Package, Users, Wallet } from "lucide-react";
import StatCard from "@/components/dashboard/StatCard";
import BudgetChart from "@/components/dashboard/BudgetChart";
import ExpenseChart from "@/components/dashboard/ExpenseChart";
import ProjectProgress from "@/components/dashboard/ProjectProgress";
import RecentExpenses from "@/components/dashboard/RecentExpenses";
import { formatCurrency } from "@/lib/formatters";
import { createClient } from "@/lib/supabase/client";

export default function DashboardPage() {
  const [selectedProject, setSelectedProject] = useState("all");
  const [allProjects, setAllProjects] = useState([]);
  const [allExpenses, setAllExpenses] = useState([]);
  const [labourers, setLabourers] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      if (!supabase) {
        window.setTimeout(() => {
          if (!active) return;
          setError("Supabase is not configured. Add the public URL and publishable key to .env.local.");
          setLoading(false);
        }, 0);
        return;
      }
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setError("Sign in to load owner-scoped dashboard data.");
        setLoading(false);
        return;
      }
      const results = await Promise.all([
        supabase.from("projects").select("*").eq("owner_id", user.id),
        supabase.from("expenses").select("*"),
        supabase.from("labourers").select("id").eq("owner_id", user.id),
        supabase.from("materials").select("id,quantity,low_stock_threshold").eq("owner_id", user.id),
      ]);
      if (!active) return;
      const [projectResult, expenseResult, labourerResult, materialResult] = results;
      if ([projectResult, expenseResult, labourerResult, materialResult].some((result) => result.error)) {
        setError("Some dashboard data could not be loaded. Check your Supabase setup and apply the project/resource migrations.");
      }
      setAllProjects(projectResult.data || []);
      setAllExpenses(expenseResult.data || []);
      setLabourers(labourerResult.data || []);
      setMaterials(materialResult.data || []);
      setLoading(false);
    }
    loadDashboard();
    return () => { active = false; };
  }, [supabase]);

  const projects = selectedProject === "all" ? allProjects : allProjects.filter((project) => project.id === selectedProject);
  const ids = new Set(projects.map((project) => project.id));
  const expenses = allExpenses.filter((expense) => ids.has(expense.project_id));
  const totalProjects = projects.length;
  const activeProjects = projects.filter((project) => project.status === "In Progress").length;
  const totalBudget = projects.reduce((sum, project) => sum + Number(project.budget), 0);
  const totalExpenses = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const remainingBudget = totalBudget - totalExpenses;
  const budgetUsed = totalBudget > 0 ? totalExpenses / totalBudget * 100 : 0;
  const stats = [
    { title: "Total Projects", value: totalProjects, icon: Building2, description: "Projects in selected view", color: "emerald" },
    { title: "Active Projects", value: activeProjects, icon: Activity, description: "Currently in progress", color: "blue" },
    { title: "Total Budget", value: formatCurrency(totalBudget), icon: Wallet, description: "Combined project budgets", color: "emerald" },
    { title: "Total Expenses", value: formatCurrency(totalExpenses), icon: IndianRupee, description: "Recorded project spending", color: "amber" },
    { title: "Total Workers", value: labourers.length, icon: Users, description: "Registered workers", color: "purple" },
    { title: "Low Stock Materials", value: materials.filter((item) => Number(item.quantity) <= Number(item.low_stock_threshold)).length, icon: Package, description: "At or below threshold", color: "red" },
  ];

  return <div className="space-y-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Project Overview</h1><p className="mt-1 text-sm text-slate-500">Monitor your construction operations in one place.</p></div><div className="flex flex-col gap-1"><label htmlFor="project-filter" className="text-xs font-medium text-slate-500">Filter by project</label><select id="project-filter" value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500 sm:w-60"><option value="all">All Projects</option>{allProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></div></div>
    {loading && <p role="status" className="text-sm text-slate-500">Loading live project data…</p>}
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><Info size={19} className="mt-0.5 shrink-0" /><p>Dashboard figures reflect records visible to your signed-in account.</p></div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">{stats.map((stat) => <StatCard key={stat.title} {...stat} />)}</div>
    <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-medium text-emerald-700">Remaining Budget</p><h2 className={`mt-1 text-2xl font-bold ${remainingBudget < 0 ? "text-red-700" : "text-emerald-800"}`}>{formatCurrency(remainingBudget)}</h2></div><div className="text-right"><p className="text-sm text-slate-600">Budget Utilization</p><p className="mt-1 text-xl font-bold text-slate-800">{budgetUsed.toFixed(1)}%</p></div></div><div className="mt-4 h-3 overflow-hidden rounded-full bg-emerald-100"><div className={`h-full rounded-full transition-all ${budgetUsed > 100 ? "bg-red-500" : "bg-emerald-600"}`} style={{ width: `${Math.min(100, Math.max(0, budgetUsed))}%` }} /></div>{remainingBudget < 0 && <p className="mt-3 text-sm font-medium text-red-700">Warning: Recorded expenses exceed the budget.</p>}</section>
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-5"><div className="min-w-0 xl:col-span-3"><BudgetChart projects={projects} expenses={expenses} /></div><div className="min-w-0 xl:col-span-2"><ExpenseChart expenses={expenses} /></div></div>
    <ProjectProgress projects={projects} />
    <RecentExpenses expenses={expenses} projects={projects} />
  </div>;
}
