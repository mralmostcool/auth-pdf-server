import { NextRequest, NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const download = request.nextUrl.searchParams.get("download") === "1";

    const res = await fetchFromBackend(
      `/api/pdf/${encodeURIComponent(id)}/download`,
      { timeoutMs: 15000 }
    );

    if (!res.ok) {
      const errorText = await res.text();
      return new NextResponse(errorText, {
        status: res.status,
        headers: {
          "Content-Type": res.headers.get("content-type") || "application/json",
        },
      });
    }

    const buffer = await res.arrayBuffer();
    const disposition = download ? "attachment" : "inline";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${id}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : "Failed to load PDF preview",
      },
      { status: 503 }
    );
  }
}
