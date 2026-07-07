"use client";

import { useState, useTransition } from "react";
import { formatDistanceToNow } from "date-fns";
import { ChevronRight, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

type RubricBreakdownItem = {
  aspect: string;
  weight: number;
  score: number;
  feedback: string;
  reasoning: string;
};

type SubmissionGradeCardProps = {
  submission: {
    id: string;
    student_name: string;
    student_identifier: string;
    answer_text: string | null;
    status: string;
    created_at: string;
  };
  grade: {
    ai_holistic_score: number | null;
    ai_holistic_feedback: string | null;
    ai_weighted_total: number | null;
    ai_rubric_breakdown: RubricBreakdownItem[] | null;
    ai_reasoning: string | null;
    final_score: number | null;
    final_feedback: string | null;
    is_overridden: boolean | null;
    override_note: string | null;
  } | null;
  soalEsai: string | null;
  contextGrounding: string | null;
};

const statusStyles: Record<string, string> = {
  pending: "border-stone-200 bg-stone-100 text-stone-700",
  queued: "border-amber-200 bg-amber-50 text-amber-700",
  processing: "border-sky-200 bg-sky-50 text-sky-700",
  graded: "border-emerald-200 bg-emerald-50 text-emerald-700",
  failed: "border-rose-200 bg-rose-50 text-rose-700",
};

function truncateAnswer(answer: string | null, maxLength = 90) {
  if (!answer) return "No answer provided.";
  if (answer.length <= maxLength) return answer;
  return `${answer.slice(0, maxLength).trimEnd()}...`;
}

export function SubmissionGradeCard({
  submission,
  grade,
  soalEsai,
  contextGrounding,
}: SubmissionGradeCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isAnswerExpanded, setIsAnswerExpanded] = useState(false);
  const [overrideScore, setOverrideScore] = useState(
    grade?.final_score?.toString() || grade?.ai_weighted_total?.toString() || ""
  );
  const [overrideFeedback, setOverrideFeedback] = useState(grade?.final_feedback || "");
  const [overrideNote, setOverrideNote] = useState(grade?.override_note || "");
  const [error, setError] = useState<string | null>(null);

  const rubricBreakdown = grade?.ai_rubric_breakdown || [];
  const relativeTime = formatDistanceToNow(new Date(submission.created_at), { addSuffix: true });
  const fullAnswer = submission.answer_text || "No answer provided.";
  const shouldAllowExpand = fullAnswer.length > 1200;

  const saveOverride = () => {
    setError(null);

    startTransition(async () => {
      try {
        const numericScore = Number(overrideScore);
        if (Number.isNaN(numericScore)) {
          setError("Final score must be a valid number.");
          return;
        }

        const response = await fetch(`/api/grades/${submission.id}/override`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            finalScore: numericScore,
            finalFeedback: overrideFeedback,
            overrideNote,
            overriddenBy: "lecturer",
          }),
        });

        const body = (await response.json()) as { error?: string };
        if (!response.ok) {
          setError(body.error || "Failed to save override.");
          return;
        }

        router.refresh();
      } catch {
        setError("Failed to save override.");
      }
    });
  };

  return (
    <Sheet>
      <div className="rounded-[16px] border border-black/8 bg-white shadow-sm transition-colors hover:bg-stone-50/70">
        <SheetTrigger
          render={
            <button type="button" className="w-full px-4 py-3 text-left sm:px-5" aria-label="Open submission review" />
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-medium text-stone-950 sm:text-base">{submission.student_name}</h3>
                <Badge
                  variant="outline"
                  className={`text-[11px] ${statusStyles[submission.status] || statusStyles.pending}`}
                >
                  {submission.status}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-stone-500">{submission.student_identifier}</p>
              <p className="mt-2 text-sm text-stone-600">{truncateAnswer(submission.answer_text)}</p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-[0.14em] text-stone-400">Final</p>
                <p className="mt-1 text-base font-semibold text-stone-950">
                  {grade?.final_score ?? grade?.ai_weighted_total ?? "-"}
                </p>
                <p className="text-xs text-stone-400">{relativeTime}</p>
              </div>
              <ChevronRight className="size-4 text-stone-400" />
            </div>
          </div>
        </SheetTrigger>
      </div>

      <SheetContent
        side="right"
        className="w-full flex flex-col h-full overflow-hidden data-[side=right]:md:w-[70rem] data-[side=right]:lg:w-[76rem] data-[side=right]:md:max-w-none p-0"
      >
        <SheetHeader className="px-6 py-4 border-b border-stone-200 shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <SheetTitle className="text-xl font-semibold text-stone-900">{submission.student_name}</SheetTitle>
              <SheetDescription className="text-sm text-stone-500">
                NIM: {submission.student_identifier} · Status:{" "}
                <Badge
                  variant="outline"
                  className={`ml-1 text-[11px] ${
                    statusStyles[submission.status] || statusStyles.pending
                  }`}
                >
                  {submission.status}
                </Badge>
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {/* 2-Column Split-Screen Grid */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-stone-200">
          {/* LEFT COLUMN: Student Work & Context Reference */}
          <div className="flex flex-col h-full overflow-y-auto p-6 space-y-4 bg-stone-50/30">
            <Tabs defaultValue="answer" className="w-full">
              <TabsList variant="line" className="w-full justify-start border-b border-stone-200 shrink-0">
                <TabsTrigger value="answer" className="text-sm">
                  Student Answer
                </TabsTrigger>
                <TabsTrigger value="reference" className="text-sm">
                  Grounding Reference
                </TabsTrigger>
              </TabsList>

              <TabsContent value="answer" className="mt-4 focus-visible:outline-none">
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm min-h-[300px]">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">
                    Student Answer
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-800 font-mono bg-stone-50/40 p-3 rounded-lg border border-stone-100">
                    {fullAnswer}
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="reference" className="mt-4 space-y-4 focus-visible:outline-none">
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">Soal Esai</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-700 bg-stone-50/40 p-3 rounded-lg border border-stone-100">
                    {soalEsai || "No specific essay question provided."}
                  </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">
                    Konteks Akademik (Context Grounding)
                  </p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-700 bg-stone-50/40 p-3 rounded-lg border border-stone-100">
                    {contextGrounding || "No context grounding provided."}
                  </p>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {/* RIGHT COLUMN: AI Grading, Rubric & Override Form */}
          <div className="flex flex-col h-full overflow-y-auto p-6 space-y-5">
            {grade ? (
              <div className="space-y-5">
                {/* Primary Info Header */}
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 shadow-sm">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">
                    Score Summary
                  </p>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg bg-white border border-stone-200 p-2">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">AI Holistic</p>
                      <p className="text-xl font-bold text-stone-900 mt-0.5">
                        {grade.ai_holistic_score ?? "-"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white border border-stone-200 p-2">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500">Weighted</p>
                      <p className="text-xl font-bold text-stone-900 mt-0.5">
                        {grade.ai_weighted_total ?? "-"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2">
                      <p className="text-[10px] uppercase tracking-wider text-emerald-600 font-medium">
                        Final Decision
                      </p>
                      <p className="text-xl font-bold text-emerald-800 mt-0.5">
                        {grade.final_score ?? grade.ai_weighted_total ?? "-"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* AI Feedback */}
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">AI Feedback</p>
                  <p className="text-sm leading-relaxed text-stone-700">
                    {grade.ai_holistic_feedback || "No AI feedback."}
                  </p>
                </div>

                {/* Rubric Tab/Accordion */}
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-1">
                    Rubric Evaluation Breakdown
                  </p>
                  {rubricBreakdown.length === 0 ? (
                    <p className="text-sm text-stone-500 italic">No rubric breakdown available.</p>
                  ) : (
                    <div className="space-y-3 divide-y divide-stone-100">
                      {rubricBreakdown.map((item, idx) => (
                        <div key={item.aspect} className={`pt-3 ${idx === 0 ? "pt-0" : ""}`}>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-stone-900">{item.aspect}</span>
                            <div className="text-right">
                              <span className="text-sm font-bold text-stone-950">{item.score}</span>
                              <span className="text-xs text-stone-400 ml-1">({item.weight}%)</span>
                            </div>
                          </div>
                          <p className="text-sm text-stone-600 mt-1">{item.feedback}</p>
                          <p className="text-xs text-stone-400 italic mt-1 bg-stone-50 p-2 rounded">
                            CoT Reason: {item.reasoning}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lecturer Decision (Override) Card */}
                <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 shadow-sm space-y-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500 font-bold">
                      Lecturer Override Decision
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Adjust the published score or add manual feedback.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`final-score-${submission.id}`}
                        className="text-xs font-semibold text-stone-700"
                      >
                        Final Score
                      </Label>
                      <Input
                        id={`final-score-${submission.id}`}
                        type="number"
                        min={0}
                        max={100}
                        value={overrideScore}
                        onChange={(event) => setOverrideScore(event.target.value)}
                        className="h-10 rounded-lg border-stone-200 bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`override-note-${submission.id}`}
                        className="text-xs font-semibold text-stone-700"
                      >
                        Override Note
                      </Label>
                      <Input
                        id={`override-note-${submission.id}`}
                        value={overrideNote}
                        onChange={(event) => setOverrideNote(event.target.value)}
                        placeholder="e.g. Logic is correct but minor syntax error"
                        className="h-10 rounded-lg border-stone-200 bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`final-feedback-${submission.id}`}
                        className="text-xs font-semibold text-stone-700"
                      >
                        Feedback
                      </Label>
                      <Textarea
                        id={`final-feedback-${submission.id}`}
                        value={overrideFeedback}
                        onChange={(event) => setOverrideFeedback(event.target.value)}
                        placeholder="Provide explanation to the student..."
                        className="min-h-20 rounded-lg border-stone-200 bg-white"
                      />
                    </div>

                    {error ? <p className="text-xs text-rose-600 font-medium">{error}</p> : null}

                    <Button
                      onClick={saveOverride}
                      disabled={isPending || !overrideScore}
                      className="h-10 w-full rounded-lg bg-stone-900 text-white hover:bg-stone-800 transition-all font-medium text-sm mt-1"
                    >
                      {isPending ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="size-4 animate-spin" />
                          Saving...
                        </span>
                      ) : (
                        "Save Final Decision"
                      )}
                    </Button>
                  </div>
                </div>

                {/* AI Reasoning (CoT) */}
                {grade.ai_reasoning ? (
                  <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-stone-400 mb-2">
                      AI Global Reasoning (Chain-of-Thought)
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-700 bg-stone-50 p-3 rounded-lg border border-stone-100 font-sans">
                      {grade.ai_reasoning}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-stone-500">
                Grade is not available yet.
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
