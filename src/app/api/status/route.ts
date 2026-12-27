import { NextResponse } from "next/server";
import {
  DEFAULT_GEMINI_MODEL,
  getAiMode,
  type AiExecutionMode,
} from "@/lib/ai/provider";

export const dynamic = "force-dynamic";

export interface StatusResponse {
  status: "ok";
  aiMode: AiExecutionMode;
  model: string;
}

export async function GET(): Promise<NextResponse<StatusResponse>> {
  return NextResponse.json(
    {
      status: "ok",
      aiMode: getAiMode(),
      model: DEFAULT_GEMINI_MODEL,
    },
    { status: 200 },
  );
}
