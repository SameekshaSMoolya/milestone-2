import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to analyze a project." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const projectId = body?.projectId;
  if (typeof projectId !== "string" || !/^[0-9a-f-]{36}$/i.test(projectId)) {
    return NextResponse.json({ error: "Choose a valid project." }, { status: 400 });
  }

  const [projectResult, expenseResult, attendanceResult, materialResult] = await Promise.all([
    supabase.from("projects").select("id,name,location,budget,progress,start_date,deadline,status").eq("id", projectId).eq("owner_id", user.id).maybeSingle(),
    supabase.from("expenses").select("category,amount,expense_date").eq("project_id", projectId),
    supabase.from("labour_attendance").select("labourer_id,project_id,attendance_date,status,daily_wage,wage_amount").eq("owner_id", user.id).eq("project_id", projectId).order("attendance_date", { ascending: false }).limit(500),
    supabase.from("materials").select("name,unit,quantity,low_stock_threshold").eq("owner_id", user.id).eq("project_id", projectId),
  ]);
  const { data: project } = projectResult;
  if ([projectResult, expenseResult, attendanceResult, materialResult].some((result) => result.error)) {
    return NextResponse.json({ error: "Could not load complete project data. Apply the project and resource migrations." }, { status: 500 });
  }
  const expenses = expenseResult.data;
  const attendance = attendanceResult.data;
  const materials = materialResult.data;
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const labourerIds = [...new Set(attendance.map((row) => row.labourer_id))];
  let labourers = [];
  if (labourerIds.length) {
    const [labourerResult, wageResult] = await Promise.all([
      supabase.from("labourers").select("id,full_name,trade,daily_wage").eq("owner_id", user.id).in("id", labourerIds),
      supabase.from("labour_wage_totals").select("labourer_id,total_wage").eq("owner_id", user.id).in("labourer_id", labourerIds),
    ]);
    if (labourerResult.error || wageResult.error) {
      return NextResponse.json({ error: "Could not load labourer and cumulative wage data." }, { status: 500 });
    }
    const totalsByLabourer = new Map((wageResult.data || []).map((row) => [row.labourer_id, Number(row.total_wage)]));
    labourers = (labourerResult.data || []).map((row) => ({ ...row, total_wage: totalsByLabourer.get(row.id) || 0 }));
  }
  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json({ error: "AI analysis is unavailable: GEMINI_API_KEY is not configured." }, { status: 503 });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const result = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Analyze this construction project data for practical schedule, budget, labour, and material risks. The recentAttendance rows belong to this project. Each labourer's total_wage is the owner-scoped cumulative total across projects. Return concise JSON only with keys overallSeverity (Low, Medium, High), summary, risks (array of {severity,category,detail}), recommendations (array of strings). Do not infer facts that are not in the supplied data.\n${JSON.stringify({ project, expenses, labourers, recentAttendance: attendance, materials })}`,
    });
    const text = result.text?.trim();
    if (!text) throw new Error("The AI provider returned an empty response.");
    const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const analysis = JSON.parse(clean);
    if (!Array.isArray(analysis.risks) || !Array.isArray(analysis.recommendations)) {
      throw new Error("The AI provider returned an unexpected response.");
    }
    return NextResponse.json({ analysis, provider: "Gemini" });
  } catch (error) {
    console.error("AI project analysis failed.");
    return NextResponse.json({ error: "AI analysis failed. Check the Gemini API configuration and try again." }, { status: 502 });
  }
}
