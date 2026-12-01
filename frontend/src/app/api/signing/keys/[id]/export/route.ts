import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const res = await fetchFromBackend(
      `/api/signing/keys/${encodeURIComponent(id)}/export`
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to export signing key",
      },
      { status: 503 }
    );
  }
}
