import { NextResponse } from "next/server";
import { runMisconceptionDiagnostician } from "@/lib/ai/agents/misconception-diagnostician";
import { DiagnoseRequestSchema } from "@/lib/ai/agents/misconception-diagnostician-schemas";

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

  const parsedRequest = DiagnoseRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error: "Invalid diagnose request.",
        fieldErrors: parsedRequest.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const result = await runMisconceptionDiagnostician(parsedRequest.data);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to run misconception diagnosis." },
      { status: 500 },
    );
  }
}
