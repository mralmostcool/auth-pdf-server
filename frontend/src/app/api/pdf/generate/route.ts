import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const res = await fetchFromBackend("/api/pdf/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
      timeoutMs: 15000,
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to generate PDF",
      },
      { status: 503 }
    );
  }
}
