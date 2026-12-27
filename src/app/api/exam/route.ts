import { NextResponse } from "next/server";
import { runExamSolver } from "@/lib/ai/agents/exam-solver";
import { ExamRequestSchema } from "@/lib/ai/agents/exam-solver-schemas";

export const maxDuration = 30;

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  if (
    rawBody === null ||
    typeof rawBody !== "object" ||
    Array.isArray(rawBody)
  ) {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsedRequest = ExamRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error: "Invalid exam request.",
        fieldErrors: parsedRequest.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const result = await runExamSolver(parsedRequest.data);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to run constrained apprentice exam." },
      { status: 500 },
    );
  }
}
