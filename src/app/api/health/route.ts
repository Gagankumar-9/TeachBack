import { NextResponse } from "next/server";
import type { HealthCheckResponse } from "@/types";

export async function GET(): Promise<NextResponse<HealthCheckResponse>> {
  return NextResponse.json(
    {
      status: "ok",
      app: "TeachBack",
      version: "0.1.0",
    },
    { status: 200 },
  );
}
