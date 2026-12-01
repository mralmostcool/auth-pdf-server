import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.text();
    const res = await fetchFromBackend(`/api/pdf/${encodeURIComponent(id)}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body || "{}",
      timeoutMs: 15000,
    });

    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message: error instanceof Error ? error.message : "Failed to sign PDF",
      },
      { status: 503 }
    );
  }
}
