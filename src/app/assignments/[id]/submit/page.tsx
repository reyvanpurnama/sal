import { createClient } from "@/utils/supabase/server";
import { notFound } from "next/navigation";
import { StudentSubmitClient } from "./submit-client";

export default async function StudentSubmitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  const assignmentId = resolvedParams.id;
  const supabase = await createClient();

  const { data: assignment, error } = await supabase
    .from("assignments")
    .select("id, title, course_code, description, due_date, soal_esai")
    .eq("id", assignmentId)
    .single();

  if (error || !assignment) {
    return notFound();
  }

  const { data: rubrics } = await supabase
    .from("rubrics")
    .select("aspect, weight, description")
    .eq("assignment_id", assignmentId);

  return (
    <StudentSubmitClient
      assignment={{
        id: assignment.id,
        title: assignment.title,
        course_code: assignment.course_code,
        description: assignment.description,
        due_date: assignment.due_date,
        soal_esai: assignment.soal_esai,
      }}
      rubrics={rubrics || []}
    />
  );
}
