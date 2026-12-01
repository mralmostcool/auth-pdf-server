import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.toString();
    const path = search ? `/api/pdf?${search}` : "/api/pdf";
    const res = await fetchFromBackend(path);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to fetch PDFs from backend",
      },
      { status: 503 }
    );
  }
}
