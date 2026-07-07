"use client";

import { useState, useEffect, useTransition } from "react";
import { format } from "date-fns";
import { createClient } from "@/utils/supabase/client";
import { 
  Loader2, 
  CheckCircle2, 
  AlertTriangle, 
  FileText, 
  User, 
  ChevronRight, 
  ArrowLeft,
  BookOpen,
  Calendar,
  Sparkles,
  Award
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type RubricRow = {
  aspect: string;
  weight: number;
  description: string;
};

type AssignmentData = {
  id: string;
  title: string;
  course_code: string | null;
  description: string | null;
  due_date: string | null;
  soal_esai: string | null;
};

type RubricBreakdownItem = {
  aspect: string;
  weight: number;
  score: number;
  feedback: string;
  reasoning?: string;
};

type GradeData = {
  ai_holistic_score: number | null;
  ai_holistic_feedback: string | null;
  ai_rubric_breakdown: unknown;
  final_score: number | null;
  final_feedback: string | null;
};

type StudentSubmitClientProps = {
  assignment: AssignmentData;
  rubrics: RubricRow[];
};

export function StudentSubmitClient({ assignment, rubrics }: StudentSubmitClientProps) {
  const [studentName, setStudentName] = useState("");
  const [studentIdentifier, setStudentIdentifier] = useState("");
  const [answerText, setAnswerText] = useState("");
  
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<"form" | "grading" | "result" | "failed">("form");
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [grade, setGrade] = useState<GradeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState("Mengirimkan jawaban...");

  // Status text rotator during grading
  useEffect(() => {
    if (status !== "grading") return;
    const steps = [
      "Mengunggah jawaban ke sistem...",
      "Menghubungkan ke Groq API Cloud...",
      "Llama 3.3 sedang membaca konteks soal & grounding...",
      "Mengevaluasi kesesuaian jawaban dengan rubrik...",
      "Merumuskan umpan balik formatif...",
    ];
    let currentStep = 0;
    const interval = setInterval(() => {
      currentStep = (currentStep + 1) % steps.length;
      setLoadingStep(steps[currentStep]);
    }, 3000);
    return () => clearInterval(interval);
  }, [status]);

  // Polling database for grading status
  useEffect(() => {
    if (!submissionId || status !== "grading") return;

    const supabase = createClient();
    let isMounted = true;
    let pollCount = 0;

    const poll = async () => {
      if (pollCount > 60) { // Limit to 2 minutes
        if (isMounted) {
          setError("Waktu evaluasi habis (timeout). Jawaban Anda tetap tersimpan, silakan hubungi dosen.");
          setStatus("failed");
        }
        return;
      }
      pollCount++;

      try {
        const { data: sub } = await supabase
          .from("submissions")
          .select("status")
          .eq("id", submissionId)
          .single();

        if (sub?.status === "graded") {
          const { data: gr } = await supabase
            .from("grades")
            .select("ai_holistic_score, ai_holistic_feedback, ai_rubric_breakdown, final_score, final_feedback")
            .eq("submission_id", submissionId)
            .single();

          if (isMounted) {
            setGrade(gr);
            setStatus("result");
          }
        } else if (sub?.status === "failed") {
          if (isMounted) {
            setError("Proses grading AI gagal. Dosen Anda akan menilai jawaban secara manual.");
            setStatus("failed");
          }
        } else {
          // Poll again in 2 seconds
          setTimeout(poll, 2000);
        }
      } catch (err) {
        console.error("Polling error:", err);
        setTimeout(poll, 2000);
      }
    };

    poll();

    return () => {
      isMounted = false;
    };
  }, [submissionId, status]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName || !studentIdentifier || !answerText) return;

    setError(null);
    setStatus("grading");

    startTransition(async () => {
      try {
        const response = await fetch("/api/submissions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            assignmentId: assignment.id,
            studentName,
            studentIdentifier,
            answerText,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          setError(data.error || "Gagal mengirimkan jawaban.");
          setStatus("failed");
          return;
        }

        setSubmissionId(data.submission.id);
        // Check if already graded immediately
        if (data.submission.status === "graded") {
          const supabase = createClient();
          const { data: gr } = await supabase
            .from("grades")
            .select("ai_holistic_score, ai_holistic_feedback, ai_rubric_breakdown, final_score, final_feedback")
            .eq("submission_id", data.submission.id)
            .single();
          setGrade(gr);
          setStatus("result");
        }
      } catch (err) {
        setError("Gagal menghubungi server. Periksa koneksi internet Anda.");
        setStatus("failed");
      }
    });
  };

  const parsedBreakdown = (): RubricBreakdownItem[] => {
    if (!grade || !Array.isArray(grade.ai_rubric_breakdown)) return [];
    return grade.ai_rubric_breakdown as RubricBreakdownItem[];
  };

  const wordCount = answerText.trim() === "" ? 0 : answerText.trim().split(/\s+/).length;

  return (
    <div className="min-h-screen bg-stone-50 font-sans pb-16">
      {/* NAVBAR */}
      <header className="h-16 border-b border-stone-200 bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl h-full px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="bg-stone-900 text-white size-8 rounded-lg flex items-center justify-center font-bold text-sm">S</span>
            <div>
              <span className="font-semibold text-stone-900 text-sm tracking-tight">Smart Assistant Lecturer</span>
              <p className="text-[10px] text-stone-400 -mt-0.5">Universitas Muhammadiyah Bandung</p>
            </div>
          </div>
          <Badge className="bg-stone-100 hover:bg-stone-100 text-stone-700 border-stone-200 px-2.5 py-1 text-[11px] font-semibold gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald-500"></span>
            Student Portal
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 mt-6">
        {status === "form" ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* LEFT SIDE: Task Details & Rubric */}
            <div className="lg:col-span-1 space-y-4">
              <div className="bg-white border border-stone-200 rounded-[20px] p-5 shadow-sm space-y-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Assignment Detail</span>
                  {assignment.course_code && (
                    <Badge variant="outline" className="border-stone-200 bg-stone-50 text-stone-700">
                      {assignment.course_code}
                    </Badge>
                  )}
                  <h1 className="text-lg font-bold text-stone-900 tracking-tight leading-snug mt-1">
                    {assignment.title}
                  </h1>
                </div>

                <div className="flex items-center gap-2 text-xs text-stone-500 border-t border-stone-100 pt-3">
                  <Calendar className="size-4 text-stone-400" />
                  <span>Due Date: <strong>{assignment.due_date ? format(new Date(assignment.due_date), "dd MMM yyyy") : "Tidak ada tenggat"}</strong></span>
                </div>

                {assignment.description && (
                  <div className="border-t border-stone-100 pt-3">
                    <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block mb-1">Instruksi Pengerjaan</span>
                    <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-wrap">{assignment.description}</p>
                  </div>
                )}
              </div>

              {/* Rubric Accordion / List */}
              <div className="bg-white border border-stone-200 rounded-[20px] p-5 shadow-sm space-y-3">
                <div>
                  <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider block">Kriteria Penilaian</span>
                  <p className="text-[11px] text-stone-500">Bobot penilaian resmi dari Dosen pengampu.</p>
                </div>

                {rubrics.length === 0 ? (
                  <p className="text-xs text-stone-400 italic">Tidak ada aspek rubrik.</p>
                ) : (
                  <div className="space-y-2">
                    {rubrics.map((rubric, idx) => (
                      <div key={idx} className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs space-y-1">
                        <div className="flex justify-between items-center font-semibold text-stone-800">
                          <span>{rubric.aspect}</span>
                          <span className="text-stone-500">{rubric.weight}%</span>
                        </div>
                        <p className="text-stone-500 leading-relaxed text-[11px]">{rubric.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT SIDE: Submit Form */}
            <div className="lg:col-span-2">
              <form onSubmit={handleSubmit} className="bg-white border border-stone-200 rounded-[20px] p-6 shadow-sm space-y-5">
                <div className="border-b border-stone-100 pb-3">
                  <h2 className="text-lg font-bold text-stone-900 tracking-tight">Kirimkan Jawaban Anda</h2>
                  <p className="text-xs text-stone-500">Jawaban akan dievaluasi secara otomatis oleh Llama 3.3 sesuai rubrik.</p>
                </div>

                <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-stone-700">
                    <BookOpen className="size-4 text-stone-500" />
                    <span className="text-xs font-bold uppercase tracking-wider">Pertanyaan Soal Esai:</span>
                  </div>
                  <p className="text-sm font-semibold text-stone-900 leading-relaxed whitespace-pre-wrap pl-5">
                    {assignment.soal_esai || "Belum ada soal esai yang didefinisikan."}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="studentName">Nama Lengkap *</Label>
                    <div className="relative">
                      <Input
                        id="studentName"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        placeholder="e.g. Ahmad Jalaludin"
                        required
                        className="h-10 rounded-lg pl-9 bg-stone-50 border-stone-200"
                      />
                      <User className="size-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="studentIdentifier">NIM (Nomor Induk Mahasiswa) *</Label>
                    <div className="relative">
                      <Input
                        id="studentIdentifier"
                        value={studentIdentifier}
                        onChange={(e) => setStudentIdentifier(e.target.value)}
                        placeholder="e.g. 220102043"
                        required
                        className="h-10 rounded-lg pl-9 bg-stone-50 border-stone-200"
                      />
                      <FileText className="size-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="answerText">Jawaban Esai Anda *</Label>
                    <span className="text-[11px] text-stone-400 font-medium">
                      {wordCount} kata / {answerText.length} karakter
                    </span>
                  </div>
                  <Textarea
                    id="answerText"
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Tuliskan atau tempel jawaban esai / pseudocode Anda di sini..."
                    required
                    className="min-h-56 rounded-xl bg-stone-50 border-stone-200 font-mono text-sm leading-relaxed p-4"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 text-rose-600 text-xs border border-rose-100">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isPending || !studentName || !studentIdentifier || !answerText}
                  className="h-11 w-full rounded-xl bg-stone-900 hover:bg-stone-850 text-white font-semibold flex items-center justify-center gap-2 shadow"
                >
                  <Sparkles className="size-4" />
                  Kirim & Nilai Sekarang
                </Button>
              </form>
            </div>
          </div>
        ) : null}

        {status === "grading" ? (
          <div className="max-w-xl mx-auto bg-white border border-stone-200 rounded-[24px] p-8 shadow-md text-center space-y-6 mt-10">
            <div className="flex justify-center">
              <div className="relative">
                <div className="size-16 rounded-full border-4 border-stone-100 border-t-stone-900 animate-spin"></div>
                <Sparkles className="size-6 text-stone-900 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
              </div>
            </div>
            
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-stone-900 tracking-tight">AI Sedang Mengevaluasi Jawaban Anda</h2>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                Lapisan middleware sedang memproses jawaban Anda menggunakan model penalaran <strong>Llama 3.3 (Groq API)</strong>.
              </p>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl py-3 px-4 max-w-xs mx-auto">
              <span className="text-xs text-stone-600 font-semibold inline-flex items-center gap-2">
                <Loader2 className="size-3 animate-spin text-stone-400" />
                {loadingStep}
              </span>
            </div>
          </div>
        ) : null}

        {status === "failed" ? (
          <div className="max-w-xl mx-auto bg-white border border-stone-200 rounded-[24px] p-8 shadow-md text-center space-y-5 mt-10">
            <div className="flex justify-center">
              <div className="size-12 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
                <AlertTriangle className="size-6" />
              </div>
            </div>
            
            <div className="space-y-2">
              <h2 className="text-lg font-bold text-stone-900 tracking-tight">Proses Evaluasi Mengalami Kendala</h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                {error || "Terjadi kesalahan yang tidak diketahui."}
              </p>
            </div>

            <div className="flex gap-3 justify-center pt-2">
              <Button
                variant="outline"
                onClick={() => setStatus("form")}
                className="h-10 rounded-lg border-stone-200 text-stone-700 hover:bg-stone-50"
              >
                Coba Lagi
              </Button>
            </div>
          </div>
        ) : null}

        {status === "result" && grade ? (
          <div className="max-w-3xl mx-auto space-y-6 mt-6">
            {/* SUCCESS BANNER */}
            <div className="bg-white border border-stone-200 rounded-[24px] p-6 shadow-sm flex flex-col md:flex-row items-center gap-5 justify-between">
              <div className="flex items-center gap-4 text-center md:text-left">
                <div className="size-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="size-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-stone-900 tracking-tight">Jawaban Berhasil Dinilai!</h2>
                  <p className="text-xs text-stone-500">Umpan balik formatif dan skor Anda siap ditinjau di bawah ini.</p>
                </div>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setAnswerText("");
                  setStatus("form");
                }}
                className="h-9 text-xs rounded-lg border-stone-200 text-stone-700 hover:bg-stone-50"
              >
                Kirim Jawaban Baru
              </Button>
            </div>

            {/* SCORE CARD */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              <div className="bg-gradient-to-b from-stone-900 to-stone-950 text-white rounded-[24px] p-6 shadow flex flex-col justify-between items-center text-center">
                <div className="space-y-1">
                  <Award className="size-6 text-stone-300 mx-auto" />
                  <span className="text-[10px] uppercase tracking-wider text-stone-400 font-bold">Skor Akhir AI</span>
                </div>
                
                <div className="my-6">
                  <h3 className="text-7xl font-bold tracking-tighter text-white">
                    {grade.final_score ?? grade.ai_holistic_score ?? 0}
                  </h3>
                  <span className="text-xs text-stone-400">skala 100</span>
                </div>

                <div className="text-[11px] text-stone-400 bg-white/10 px-3 py-1.5 rounded-full">
                  Berdasarkan kalkulasi aspek rubrik
                </div>
              </div>

              <div className="md:col-span-2 bg-white border border-stone-200 rounded-[24px] p-6 shadow-sm flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-stone-850">
                    <Sparkles className="size-4 text-stone-500" />
                    <span className="text-xs font-bold uppercase tracking-wider">Umpan Balik Holistik AI:</span>
                  </div>
                  <p className="text-sm text-stone-650 leading-relaxed whitespace-pre-wrap font-sans">
                    {grade.final_feedback ?? grade.ai_holistic_feedback ?? "Tidak ada feedback."}
                  </p>
                </div>
                
                <div className="text-[10px] text-stone-400 border-t border-stone-100 pt-3 mt-4">
                  Hasil di atas merupakan penilaian objektif sementara dari asisten AI. Dosen pengampu dapat meninjau dan menyesuaikan nilai ini.
                </div>
              </div>
            </div>

            {/* RUBRIC BREAKDOWN */}
            <div className="bg-white border border-stone-200 rounded-[24px] p-6 shadow-sm space-y-4">
              <div>
                <h3 className="text-base font-bold text-stone-900 tracking-tight">Rincian Nilai Per Kriteria</h3>
                <p className="text-xs text-stone-500">Detail penilaian di tiap kriteria rubrik yang ditetapkan dosen.</p>
              </div>

              <div className="space-y-3">
                {parsedBreakdown().map((item, idx) => (
                  <div key={idx} className="border border-stone-150 rounded-xl p-4 space-y-2">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <h4 className="text-sm font-semibold text-stone-900">{item.aspect}</h4>
                        <span className="text-[11px] text-stone-500">Bobot Aspek: {item.weight}%</span>
                      </div>
                      <div className="bg-stone-50 border border-stone-200 rounded-lg px-3 py-1 text-center">
                        <span className="text-xs text-stone-400 block font-medium">Skor</span>
                        <strong className="text-sm text-stone-900">{item.score} / 100</strong>
                      </div>
                    </div>

                    {item.feedback && (
                      <p className="text-xs text-stone-600 leading-relaxed bg-stone-50/50 p-2.5 rounded-lg border border-stone-100">
                        {item.feedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
