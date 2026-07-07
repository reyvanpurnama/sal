"use server";

import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizeModel, normalizeProvider } from "@/lib/grading/model-policy";

type RubricInput = {
  aspect: string;
  weight: number;
  description: string;
};

function mapAssignmentInsertError(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("llm_provider") ||
    lower.includes("llm_model") ||
    lower.includes("llm_model_locked_at")
  ) {
    return "Database schema is missing model-selection columns. Run docs/sql/assignment-model-selection-v1.sql on Supabase first.";
  }

  return `Failed to create assignment record: ${message}`;
}

export async function createAssignmentAction(formData: FormData, rubricsData: RubricInput[]) {
  const supabase = await createClient();

  const title = formData.get("title") as string;
  const courseCode = formData.get("courseCode") as string;
  const dueDateStr = formData.get("dueDate") as string;
  const description = formData.get("description") as string;
  const llmModelInput = formData.get("llmModel") as string;
  const llmProviderInput = formData.get("llmProvider") as string;
  const soalEsai = formData.get("soalEsai") as string;
  const contextGrounding = formData.get("contextGrounding") as string;
  const llmModel = normalizeModel(llmModelInput);
  const llmProvider = normalizeProvider(llmProviderInput);

  if (!title || rubricsData.length === 0 || !llmModel) {
    return { error: "Title, grading model, and at least one Rubric must be provided." };
  }

  const dueDate = dueDateStr ? new Date(dueDateStr).toISOString() : null;

  try {
    const now = new Date().toISOString();

    const { data: assignmentData, error: assignmentError } = await supabase
      .from("assignments")
      .insert([
        {
          title,
          course_code: courseCode || null,
          description: description || null,
          due_date: dueDate,
          llm_provider: llmProvider,
          llm_model: llmModel,
          llm_model_locked_at: null,
          soal_esai: soalEsai || null,
          context_grounding: contextGrounding || null,
          created_at: now,
          updated_at: now,
        },
      ])
      .select()
      .single();

    if (assignmentError) {
      console.error("Assignment Insert Error:", assignmentError);
      return { error: mapAssignmentInsertError(assignmentError.message || "unknown") };
    }

    const assignmentId = assignmentData.id;

    const rubricsToInsert = rubricsData.map((rubric) => ({
      assignment_id: assignmentId,
      aspect: rubric.aspect,
      weight: Number(rubric.weight),
      description: rubric.description,
      created_at: now,
      updated_at: now,
    }));

    const { error: rubricsError } = await supabase.from("rubrics").insert(rubricsToInsert);

    if (rubricsError) {
      console.error("Rubrics Insert Error:", rubricsError);
      return { error: "Failed to save AI Rubrics. Assignment created partially." };
    }

    revalidatePath("/dashboard/assignments");
  } catch (error) {
    console.error("Server Action Exception:", error);
    const message = error instanceof Error ? error.message : "unknown";
    return { error: `Server ran into an unexpected issue while saving: ${message}` };
  }

  redirect("/dashboard/assignments");
}
