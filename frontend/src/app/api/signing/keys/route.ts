import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.toString();
    const path = search ? `/api/signing/keys?${search}` : "/api/signing/keys";
    const res = await fetchFromBackend(path);
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to list signing keys",
      },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const res = await fetchFromBackend("/api/signing/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      timeoutMs: 15000,
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to create signing key",
      },
      { status: 503 }
    );
  }
}
