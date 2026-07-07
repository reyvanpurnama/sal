"use client";

import { useEffect, useState, useTransition } from "react";
import { format } from "date-fns";
import {
  ArrowLeft,
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createAssignmentAction } from "./actions";

type RubricDraft = {
  id: string;
  aspect: string;
  weight: number;
  description: string;
};

function normalizeWeight(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  if (numeric < 0) return 0;
  if (numeric > 100) return 100;
  return Number(numeric.toFixed(2));
}

const steps = [
  { id: "basic", label: "Basic Info" },
  { id: "instructions", label: "Instructions" },
  { id: "rubric", label: "Rubric" },
  { id: "review", label: "Review" },
] as const;

const stepGuidance = [
  "Set the assignment identity and due date.",
  "Write clear instructions so students know exactly what to submit.",
  "Define rubric aspects and make sure total weight equals 100%.",
  "Review the draft one last time before publishing.",
] as const;

const FALLBACK_MODEL = "llama-3.3-70b-versatile";
const FALLBACK_PROVIDER = "groq";

export default function CreateAssignmentPage() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [date, setDate] = useState<Date>();
  const [title, setTitle] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [description, setDescription] = useState("");
  const [soalEsai, setSoalEsai] = useState("");
  const [contextGrounding, setContextGrounding] = useState("");
  const [llmProvider, setLlmProvider] = useState(FALLBACK_PROVIDER);
  const [llmModel, setLlmModel] = useState(FALLBACK_MODEL);
  const [modelOptions, setModelOptions] = useState<string[]>([FALLBACK_MODEL]);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const [modelLoadError, setModelLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [rubrics, setRubrics] = useState<RubricDraft[]>([
    {
      id: "1",
      aspect: "Understanding of Concept",
      weight: 40,
      description: "Student clearly explains the fundamental concepts.",
    },
    {
      id: "2",
      aspect: "Code Quality / Structure",
      weight: 30,
      description: "Code is clean, well-organized, and follows best practices.",
    },
  ]);
  const [isPending, startTransition] = useTransition();

  const currentStep = steps[stepIndex];
  const currentGuidance = stepGuidance[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;
  const totalWeight = Number(
    rubrics.reduce((sum, rubric) => sum + normalizeWeight(rubric.weight), 0).toFixed(2)
  );

  const handleModelChange = (value: string | null) => {
    if (!value) return;
    setLlmModel(value);
  };

  useEffect(() => {
    let active = true;

    const loadModels = async () => {
      setIsLoadingModels(true);
      setModelLoadError(null);
      try {
        const response = await fetch("/api/internal/llm/models?provider=groq", { method: "GET" });
        if (!response.ok) {
          throw new Error("Unable to load model catalog.");
        }

        const body = (await response.json()) as {
          provider?: string;
          recommendedModel?: string;
          models?: string[];
        };

        if (!active) return;

        const safeModels = Array.isArray(body.models)
          ? body.models.filter((model): model is string => typeof model === "string" && model.length > 0)
          : [];
        const nextOptions = safeModels.length > 0 ? safeModels : [FALLBACK_MODEL];
        const nextRecommended = body.recommendedModel?.trim() || nextOptions[0];
        setModelOptions(nextOptions);
        setLlmProvider((body.provider || FALLBACK_PROVIDER).toLowerCase());
        setLlmModel((current) => (nextOptions.includes(current) ? current : nextRecommended));
      } catch {
        if (!active) return;
        setModelOptions([FALLBACK_MODEL]);
        setLlmProvider(FALLBACK_PROVIDER);
        setLlmModel(FALLBACK_MODEL);
        setModelLoadError("Could not load live Groq models. Using default model.");
      } finally {
        if (active) {
          setIsLoadingModels(false);
        }
      }
    };

    void loadModels();
    return () => {
      active = false;
    };
  }, []);

  const addRubric = () => {
    setRubrics((current) => [
      ...current,
      { id: crypto.randomUUID(), aspect: "", weight: 10, description: "" },
    ]);
  };

  const removeRubric = (id: string) => {
    setRubrics((current) => current.filter((rubric) => rubric.id !== id));
  };

  const updateRubric = (
    id: string,
    field: keyof Omit<RubricDraft, "id">,
    value: string | number
  ) => {
    setRubrics((current) =>
      current.map((rubric) => {
        if (rubric.id !== id) return rubric;
        if (field === "weight") {
          return { ...rubric, weight: normalizeWeight(value) };
        }
        return { ...rubric, [field]: value };
      })
    );
  };

  const canAdvance = () => {
    if (stepIndex === 0) {
      return title.trim().length > 0 && llmModel.trim().length > 0;
    }

    if (stepIndex === 1) {
      return (
        description.trim().length > 0 &&
        soalEsai.trim().length > 0 &&
        contextGrounding.trim().length > 0
      );
    }

    if (stepIndex === 2) {
      return (
        rubrics.length > 0 &&
        rubrics.every(
          (rubric) =>
            rubric.aspect.trim().length > 0 &&
            rubric.description.trim().length > 0 &&
            normalizeWeight(rubric.weight) > 0
        ) &&
        totalWeight === 100
      );
    }

    return true;
  };

  const moveStep = (direction: "next" | "prev") => {
    setSubmitError(null);
    setStepIndex((current) => {
      if (direction === "prev") return Math.max(0, current - 1);
      return Math.min(steps.length - 1, current + 1);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = () => {
    setSubmitError(null);

    startTransition(async () => {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("courseCode", courseCode);
      formData.append("description", description);
      formData.append("llmProvider", llmProvider);
      formData.append("llmModel", llmModel);
      formData.append("soalEsai", soalEsai);
      formData.append("contextGrounding", contextGrounding);

      if (date) {
        formData.append("dueDate", date.toISOString());
      }

      const sanitizedRubrics = rubrics.map(({ aspect, weight, description: rubricDescription }) => ({
        aspect,
        weight: normalizeWeight(weight),
        description: rubricDescription,
      }));

      const response = await createAssignmentAction(formData, sanitizedRubrics);
      if (response?.error) {
        setSubmitError(response.error);
      }
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-10 font-sans">
      <Link
        href="/dashboard/assignments"
        className="inline-flex w-fit items-center gap-2 text-xs font-medium text-stone-500 transition-colors hover:text-stone-950"
      >
        <ArrowLeft className="size-4" />
        Back to Assignments
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT COLUMN: Form Wizard (2/3 width) */}
        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-[20px] border border-black/8 bg-white px-5 py-5 shadow-sm">
            <div className="flex flex-col items-center text-center">
              <p className="text-xs font-medium text-stone-500">
                Step {stepIndex + 1} of {steps.length}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">
                {currentStep.label}
              </h1>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-stone-500">
                {currentGuidance}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 sm:gap-3">
              {steps.map((step, index) => (
                <div key={step.id} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      index < stepIndex
                        ? "bg-stone-900"
                        : index === stepIndex
                          ? "bg-stone-900 shadow-[0_0_0_2px_rgba(28,25,23,0.16)]"
                          : "bg-stone-200"
                    }`}
                    aria-current={index === stepIndex ? "step" : undefined}
                  />
                  <p
                    className={`text-center text-[11px] ${
                      index === stepIndex ? "font-semibold text-stone-955" : "text-stone-500"
                    }`}
                  >
                    <span className="sm:hidden">{index + 1}</span>
                    <span className="hidden sm:inline">{step.label}</span>
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-[16px] border border-stone-200 bg-white px-4 py-5 sm:px-5">
              {stepIndex === 0 ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-stone-950">
                      Name the assignment
                    </h2>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="title">Assignment Title *</Label>
                    <Input
                      id="title"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="e.g. Midterm: Big-O Notation"
                      className="h-10 rounded-lg border-stone-200 bg-stone-50"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="course">Course Code</Label>
                      <Input
                        id="course"
                        value={courseCode}
                        onChange={(event) => setCourseCode(event.target.value)}
                        placeholder="IF101"
                        className="h-10 rounded-lg border-stone-200 bg-stone-50"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Due Date</Label>
                      <Popover>
                        <PopoverTrigger
                          render={
                            <Button
                              variant="outline"
                              className="h-10 w-full justify-start rounded-lg border-stone-200 bg-stone-50 text-left font-normal hover:bg-stone-100"
                            />
                          }
                        >
                          <CalendarIcon className="mr-2 size-4" />
                          {date ? format(date, "PPP") : <span>Pick a date</span>}
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar mode="single" selected={date} onSelect={setDate} initialFocus />
                        </PopoverContent>
                      </Popover>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Grading Model *</Label>
                    <Select value={llmModel} onValueChange={handleModelChange}>
                      <SelectTrigger className="h-10 w-full rounded-lg border-stone-200 bg-stone-50">
                        <SelectValue placeholder="Select Groq model" />
                      </SelectTrigger>
                      <SelectContent>
                        {modelOptions.map((modelId) => (
                          <SelectItem key={modelId} value={modelId}>
                            {modelId}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs leading-relaxed text-stone-500">
                      Model will be locked after the first submission for fairness.
                    </p>
                    {isLoadingModels ? (
                      <p className="text-xs text-stone-400">Loading Groq model catalog...</p>
                    ) : null}
                    {modelLoadError ? <p className="text-xs text-amber-700">{modelLoadError}</p> : null}
                  </div>
                </div>
              ) : null}

              {stepIndex === 1 ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-stone-950">
                      Write instructions, essay question, and academic context
                    </h2>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Instructions for Students *</Label>
                    <Textarea
                      id="description"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="Write general instructions for students..."
                      className="min-h-[100px] rounded-xl border-stone-200 bg-stone-50"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="soalEsai">Soal Esai *</Label>
                    <Textarea
                      id="soalEsai"
                      value={soalEsai}
                      onChange={(event) => setSoalEsai(event.target.value)}
                      placeholder="Tuliskan soal esai atau pertanyaan spesifik yang harus dijawab..."
                      className="min-h-[100px] rounded-xl border-stone-200 bg-stone-50"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contextGrounding">Konteks Akademik / Materi Referensi (Context Grounding) *</Label>
                    <Textarea
                      id="contextGrounding"
                      value={contextGrounding}
                      onChange={(event) => setContextGrounding(event.target.value)}
                      placeholder="Tuliskan materi referensi, bahan ajar, atau kunci jawaban untuk grounding..."
                      className="min-h-[150px] rounded-xl border-stone-200 bg-stone-50"
                    />
                  </div>
                </div>
              ) : null}

              {stepIndex === 2 ? (
                <div className="space-y-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-xl font-semibold tracking-tight text-stone-955">
                        Define how the work is graded
                      </h2>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        totalWeight === 100
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                      }
                    >
                      {totalWeight}% total
                    </Badge>
                  </div>

                  <div className="space-y-3">
                    {rubrics.map((rubric, index) => (
                      <div key={rubric.id} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <p className="text-sm font-medium text-stone-955">Aspect {index + 1}</p>
                          {rubrics.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => removeRubric(rubric.id)}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 transition-colors hover:text-rose-600"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          ) : null}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-[1fr_108px]">
                          <div className="space-y-2">
                            <Label>Grading Aspect</Label>
                            <Input
                              value={rubric.aspect}
                              onChange={(event) => updateRubric(rubric.id, "aspect", event.target.value)}
                              placeholder="e.g. Code Efficiency"
                              className="h-10 rounded-lg border-stone-200 bg-white"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Weight</Label>
                            <div className="relative">
                              <Input
                                type="number"
                                value={normalizeWeight(rubric.weight)}
                                min={0}
                                max={100}
                                step="0.01"
                                onChange={(event) =>
                                  updateRubric(
                                    rubric.id,
                                    "weight",
                                    event.target.value.replace(",", ".")
                                  )
                                }
                                className="h-10 rounded-lg border-stone-200 bg-white pr-7 text-right"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-stone-400">
                                %
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 space-y-2">
                          <Label>Definition</Label>
                          <Textarea
                            value={rubric.description}
                            onChange={(event) =>
                              updateRubric(rubric.id, "description", event.target.value)
                            }
                            placeholder="Tell the AI how to evaluate this aspect..."
                            className="min-h-24 rounded-xl border-stone-200 bg-white"
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={addRubric}
                    className="h-10 rounded-lg border-dashed border-stone-300 bg-white text-stone-600 hover:bg-stone-50 hover:text-stone-950"
                  >
                    <Plus className="size-4" />
                    Add Rubric Aspect
                  </Button>
                </div>
              ) : null}

              {stepIndex === 3 ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-stone-950">
                      Confirm before publishing
                    </h2>
                  </div>

                  <div className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="border-stone-200 bg-white text-stone-700">
                        {courseCode || "General Course"}
                      </Badge>
                      <Badge variant="outline" className="border-stone-200 bg-white text-stone-700">
                        {date ? format(date, "dd MMM yyyy") : "No deadline"}
                      </Badge>
                      <Badge variant="outline" className="border-stone-200 bg-white text-stone-700">
                        {llmModel}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-semibold text-stone-955 font-bold">
                      {title || "Untitled Assignment"}
                    </h3>
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Instructions:</h4>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-600">
                        {description || "No student instructions written yet."}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Soal Esai:</h4>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-600">
                        {soalEsai || "No soal esai written yet."}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-500">Context Grounding:</h4>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-stone-600">
                        {contextGrounding || "No context grounding written yet."}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {rubrics.map((rubric) => (
                      <div key={rubric.id} className="rounded-xl border border-stone-200 bg-white px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-stone-955 font-semibold">
                              {rubric.aspect || "Untitled Aspect"}
                            </p>
                            <p className="mt-1 text-sm text-stone-600">
                              {rubric.description || "No rubric definition provided."}
                            </p>
                          </div>
                          <span className="text-sm font-medium text-stone-500 font-semibold">{rubric.weight || 0}%</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {submitError ? <p className="text-sm text-rose-600">{submitError}</p> : null}
                </div>
              ) : null}

              <div className="mt-6 border-t border-stone-100 pt-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      stepIndex === 0 ? router.push("/dashboard/assignments") : moveStep("prev")
                    }
                    className="h-10 rounded-lg px-4 text-stone-600 hover:bg-stone-100 hover:text-stone-950"
                  >
                    <ChevronLeft className="size-4" />
                    {stepIndex === 0 ? "Cancel" : "Previous"}
                  </Button>

                  <Button
                    onClick={() => (isLastStep ? handleSubmit() : moveStep("next"))}
                    disabled={isPending || !canAdvance()}
                    className="h-10 rounded-lg bg-stone-950 px-4 text-white hover:bg-stone-800"
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Publishing...
                      </>
                    ) : isLastStep ? (
                      "Publish Assignment"
                    ) : (
                      <>
                        Continue
                        <ChevronRight className="size-4" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Live Preview Sidebar (1/3 width) */}
        <div className="lg:col-span-1 space-y-4 lg:sticky lg:top-4">
          <section className="rounded-[20px] border border-black/8 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900">Live Draft Preview</h2>
              <p className="text-[11px] text-stone-500">Visual snapshot of what you are building.</p>
            </div>

            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4 space-y-3">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold">Course & Title</p>
                <p className="text-xs font-semibold text-stone-800 mt-0.5">
                  {courseCode || "General Course"}
                </p>
                <h3 className="text-sm font-bold text-stone-955 truncate mt-0.5">
                  {title || "Untitled Assignment"}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center text-[10px]">
                <div className="bg-white border border-stone-200 rounded p-1.5">
                  <span className="text-stone-400 block font-medium">Due Date</span>
                  <span className="font-semibold text-stone-800">
                    {date ? format(date, "dd MMM yyyy") : "No deadline"}
                  </span>
                </div>
                <div className="bg-white border border-stone-200 rounded p-1.5">
                  <span className="text-stone-400 block font-medium">AI Model</span>
                  <span className="font-semibold text-stone-800 truncate block">
                    {llmModel}
                  </span>
                </div>
              </div>

              <div className="border-t border-stone-200 pt-2.5 space-y-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-stone-400 block font-semibold">Soal Esai</span>
                  <p className="text-xs text-stone-600 line-clamp-3 mt-0.5 whitespace-pre-wrap leading-relaxed font-sans">
                    {soalEsai || "No question text written yet."}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] uppercase tracking-wider text-stone-400 block font-semibold">Grounding Context</span>
                  <p className="text-xs text-stone-600 line-clamp-3 mt-0.5 whitespace-pre-wrap leading-relaxed font-sans">
                    {contextGrounding || "No context materials provided yet."}
                  </p>
                </div>
              </div>

              <div className="border-t border-stone-200 pt-2.5">
                <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-stone-455 mb-1.5">
                  <span>Rubric Weight</span>
                  <span className={totalWeight === 100 ? "text-emerald-700 font-bold" : "text-amber-700 font-bold"}>
                    {totalWeight}% / 100%
                  </span>
                </div>
                {rubrics.length === 0 ? (
                  <p className="text-xs text-stone-400 italic">No aspects added.</p>
                ) : (
                  <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                    {rubrics.map((r, idx) => (
                      <div key={r.id} className="bg-white border border-stone-150 rounded p-1.5 flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-medium text-stone-800 block truncate">
                            {idx + 1}. {r.aspect || "Aspect"}
                          </span>
                        </div>
                        <span className="text-stone-500 shrink-0 font-semibold">{r.weight || 0}%</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
