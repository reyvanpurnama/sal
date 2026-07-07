import { createClient } from "@/utils/supabase/server";
import { format } from "date-fns";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, NotebookPen } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SubmissionCreateForm } from "@/components/grading/submission-create-form";
import { SubmissionReviewList } from "@/components/grading/submission-review-list";
import { AssignmentRealtimeListener } from "@/components/grading/assignment-realtime-listener";

type AssignmentRow = {
  id: string;
  title: string;
  course_code: string | null;
  description: string | null;
  due_date: string | null;
  llm_provider: string | null;
  llm_model: string | null;
  llm_model_locked_at: string | null;
  soal_esai: string | null;
  context_grounding: string | null;
};

type RubricRow = {
  id: string;
  aspect: string;
  weight: number;
  description: string;
};

type SubmissionRow = {
  id: string;
  assignment_id: string;
  student_name: string;
  student_identifier: string;
  answer_text: string | null;
  status: string;
  created_at: string;
};

type GradeRow = {
  submission_id: string;
  ai_holistic_score: number | null;
  ai_holistic_feedback: string | null;
  ai_rubric_breakdown: unknown;
  ai_weighted_total: number | null;
  ai_reasoning: string | null;
  final_score: number | null;
  final_feedback: string | null;
  is_overridden: boolean | null;
  override_note: string | null;
};

type RubricBreakdownItem = {
  aspect: string;
  weight: number;
  score: number;
  feedback: string;
  reasoning: string;
};

function parseRubricBreakdown(raw: unknown): RubricBreakdownItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const source = item as Record<string, unknown>;
      const aspect = typeof source.aspect === "string" ? source.aspect : "Unknown Aspect";
      const weight = typeof source.weight === "number" ? source.weight : 0;
      const score = typeof source.score === "number" ? source.score : 0;
      const feedback = typeof source.feedback === "string" ? source.feedback : "";
      const reasoning = typeof source.reasoning === "string" ? source.reasoning : "";

      return { aspect, weight, score, feedback, reasoning };
    })
    .filter((item): item is RubricBreakdownItem => Boolean(item));
}

function statusBadgeClass(status: string) {
  return status === "Active"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-stone-200 bg-stone-100 text-stone-600";
}

export default async function AssignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  const assignmentId = resolvedParams.id;
  const supabase = await createClient();

  const { data: assignment, error: assignmentError } = await supabase
    .from("assignments")
    .select("id, title, course_code, description, due_date, llm_provider, llm_model, llm_model_locked_at, soal_esai, context_grounding")
    .eq("id", assignmentId)
    .single<AssignmentRow>();

  if (assignmentError || !assignment) {
    return notFound();
  }

  const { data: rubrics } = await supabase
    .from("rubrics")
    .select("id, aspect, weight, description")
    .eq("assignment_id", assignmentId)
    .order("created_at", { ascending: true })
    .returns<RubricRow[]>();

  const { data: submissions } = await supabase
    .from("submissions")
    .select("id, assignment_id, student_name, student_identifier, answer_text, status, created_at")
    .eq("assignment_id", assignmentId)
    .order("created_at", { ascending: false })
    .returns<SubmissionRow[]>();

  const submissionIds = (submissions ?? []).map((submission) => submission.id);

  const gradesResult = submissionIds.length
    ? await supabase
        .from("grades")
        .select(
          "submission_id, ai_holistic_score, ai_holistic_feedback, ai_rubric_breakdown, ai_weighted_total, final_score, final_feedback, is_overridden, override_note, ai_reasoning"
        )
        .in("submission_id", submissionIds)
        .returns<GradeRow[]>()
    : { data: [] as GradeRow[] };

  const safeRubrics = rubrics || [];
  const safeSubmissions = submissions || [];
  const totalWeight = safeRubrics.reduce((sum, rubric) => sum + rubric.weight, 0);
  const dueDateFormatted = assignment.due_date
    ? format(new Date(assignment.due_date), "dd MMM yyyy")
    : "No deadline set";
  const status =
    assignment.due_date && new Date(assignment.due_date) < new Date() ? "Closed" : "Active";

  const queuedCount = safeSubmissions.filter((s) => s.status === "queued").length;
  const processingCount = safeSubmissions.filter((s) => s.status === "processing").length;
  const failedCount = safeSubmissions.filter((s) => s.status === "failed").length;
  const gradedCount = safeSubmissions.filter((s) => s.status === "graded").length;
  const actionNeeded = safeSubmissions.length - gradedCount;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-10 font-sans">
      <AssignmentRealtimeListener assignmentId={assignmentId} />

      {/* Top Header Section */}
      <section className="rounded-[22px] border border-black/8 bg-white px-5 py-5 shadow-sm sm:px-6">
        <Link
          href="/dashboard/assignments"
          className="inline-flex w-fit items-center gap-2 text-sm font-medium text-stone-500 transition-colors hover:text-stone-955"
        >
          <ArrowLeft className="size-4" />
          Back to Assignments
        </Link>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={`text-[11px] ${statusBadgeClass(status)}`}>
                {status}
              </Badge>
              <Badge variant="outline" className="border-stone-200 bg-stone-50 text-stone-700">
                {assignment.llm_model || "llama-3.3-70b-versatile"}
              </Badge>
              {assignment.llm_model_locked_at ? (
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                  Model Locked
                </Badge>
              ) : null}
              <span className="text-sm text-stone-500">{assignment.course_code || "General Course"}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-950 sm:text-3xl">{assignment.title}</h1>
          </div>
        </div>
      </section>

      {/* Persistent Split-Pane Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        
        {/* LEFT COLUMN: Persistent Assignment Context (lg:col-span-4) */}
        <section className="lg:col-span-4 rounded-[22px] border border-black/8 bg-white p-5 shadow-sm space-y-4">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Assignment Context</h2>
            <p className="text-[11px] text-stone-500">Academic references and criteria.</p>
          </div>

          <Tabs defaultValue="soal" className="w-full">
            <TabsList variant="line" className="w-full justify-start border-b border-stone-200">
              <TabsTrigger value="soal" className="text-xs">Soal Esai</TabsTrigger>
              <TabsTrigger value="grounding" className="text-xs">Grounding</TabsTrigger>
              <TabsTrigger value="instructions" className="text-xs">Instruksi</TabsTrigger>
              <TabsTrigger value="rubric" className="text-xs">Rubrik</TabsTrigger>
            </TabsList>

            <TabsContent value="soal" className="mt-3 focus-visible:outline-none">
              <div className="rounded-lg border border-stone-200 bg-stone-50/50 p-3">
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-stone-750">
                  {assignment.soal_esai || "No soal esai provided."}
                </p>
              </div>
            </TabsContent>

            <TabsContent value="grounding" className="mt-3 focus-visible:outline-none">
              <div className="rounded-lg border border-stone-200 bg-stone-50/50 p-3">
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-stone-750">
                  {assignment.context_grounding || "No context grounding provided."}
                </p>
              </div>
            </TabsContent>

            <TabsContent value="instructions" className="mt-3 focus-visible:outline-none">
              <div className="rounded-lg border border-stone-200 bg-stone-50/50 p-3">
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-stone-700">
                  {assignment.description || "No instructions provided."}
                </p>
              </div>
            </TabsContent>

            <TabsContent value="rubric" className="mt-3 space-y-2 focus-visible:outline-none">
              <div className="rounded-lg border border-stone-200 bg-stone-50/50 px-3 py-1.5 text-[11px] text-stone-500">
                {safeRubrics.length} aspects · {totalWeight}% weight
              </div>
              {safeRubrics.map((rubric) => (
                <div key={rubric.id} className="rounded-lg border border-stone-200 bg-white p-3 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-stone-900">{rubric.aspect}</p>
                    <span className="text-[10px] text-stone-500 font-medium">{rubric.weight}%</span>
                  </div>
                  <p className="mt-1 text-[11px] text-stone-600 leading-relaxed">{rubric.description}</p>
                </div>
              ))}
            </TabsContent>
          </Tabs>

          <div className="border-t border-stone-100 pt-4">
            <p className="text-xs font-semibold text-stone-700 mb-2">Submit Student Answer</p>
            <SubmissionCreateForm assignmentId={assignmentId} />
          </div>
        </section>

        {/* RIGHT COLUMN: Pipeline Stats & Submissions (lg:col-span-8) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Stats Bar */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-[22px] border border-black/8 bg-white p-4 shadow-sm">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-center">
              <p className="text-[10px] uppercase tracking-[0.12em] text-amber-700 font-medium">Need Action</p>
              <p className="text-lg font-bold text-amber-900 mt-0.5">{actionNeeded}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-center">
              <p className="text-[10px] uppercase tracking-[0.12em] text-stone-400 font-medium">In Queue</p>
              <p className="text-sm font-semibold text-stone-850 mt-1">
                {queuedCount} queued · {processingCount} processing
              </p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-center">
              <p className="text-[10px] uppercase tracking-[0.12em] text-rose-700 font-medium">Failed</p>
              <p className="text-lg font-bold text-rose-900 mt-0.5">{failedCount}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-center">
              <p className="text-[10px] uppercase tracking-[0.12em] text-stone-400 font-medium">Due Date</p>
              <p className="text-xs font-semibold text-stone-850 mt-1.5">{dueDateFormatted}</p>
            </div>
          </section>

          {/* Submissions List */}
          {safeSubmissions.length === 0 ? (
            <section id="submission-inbox" className="rounded-[20px] border border-dashed border-stone-300 bg-white px-6 py-12 text-center shadow-sm">
              <p className="text-sm font-medium text-stone-700">No submissions yet</p>
              <p className="mt-2 text-sm text-stone-500">Add a manual submission to start grading.</p>
            </section>
          ) : (
            <SubmissionReviewList
              submissions={safeSubmissions}
              soalEsai={assignment.soal_esai}
              contextGrounding={assignment.context_grounding}
              grades={(gradesResult.data || []).map((grade) => ({
                submission_id: grade.submission_id,
                ai_holistic_score: grade.ai_holistic_score,
                ai_holistic_feedback: grade.ai_holistic_feedback,
                ai_weighted_total: grade.ai_weighted_total,
                ai_rubric_breakdown: parseRubricBreakdown(grade.ai_rubric_breakdown),
                ai_reasoning: grade.ai_reasoning,
                final_score: grade.final_score,
                final_feedback: grade.final_feedback,
                is_overridden: grade.is_overridden,
                override_note: grade.override_note,
              }))}
            />
          )}
        </div>
      </div>
    </div>
  );
}
