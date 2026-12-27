import { NextResponse } from "next/server";
import {
  InvalidGraphError,
  runNaiveApprentice,
} from "@/lib/ai/agents/naive-apprentice";
import { TeachRequestSchema } from "@/lib/ai/agents/naive-apprentice-schemas";
import { validateGraphIsDAG } from "@/lib/domain-utils";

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

  const parsedRequest = TeachRequestSchema.safeParse(rawBody);
  if (!parsedRequest.success) {
    return NextResponse.json(
      {
        error: "Invalid teach request.",
        fieldErrors: parsedRequest.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const dagValidation = validateGraphIsDAG(parsedRequest.data.graph);
  if (!dagValidation.valid) {
    return NextResponse.json(
      {
        error: "Invalid prerequisite knowledge graph.",
        graphErrors: dagValidation.errors,
      },
      { status: 400 },
    );
  }

  try {
    const result = await runNaiveApprentice(parsedRequest.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof InvalidGraphError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to process teaching turn." },
      { status: 500 },
    );
  }
}
