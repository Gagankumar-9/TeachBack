import { NextResponse } from "next/server";
import { runGraphArchitect } from "@/lib/ai/agents/graph-architect";
import { GraphArchitectRequestSchema } from "@/lib/ai/agents/graph-architect-schemas";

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

  const parsedRequest = GraphArchitectRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error: "Invalid graph request.",
        fieldErrors: parsedRequest.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const result = await runGraphArchitect(parsedRequest.data);
    return NextResponse.json(result, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Failed to generate prerequisite knowledge graph." },
      { status: 500 },
    );
  }
}
