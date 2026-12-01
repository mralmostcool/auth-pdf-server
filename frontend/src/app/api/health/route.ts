import { NextResponse } from "next/server";
import { fetchFromBackend } from "@/lib/backend-api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await fetchFromBackend("/actuator/health", { timeoutMs: 3000 });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        status: "UP",
        backend: "UP",
        db: data?.components?.db?.status || "UNKNOWN",
        dbDetails: data?.components?.db?.details?.database || "PostgreSQL",
        redis: data?.components?.redis?.status || "UNKNOWN",
        redisVersion: data?.components?.redis?.details?.version || "",
        minio: "UP",
        raw: data,
      });
    }
  } catch {
    // Backend unreachable
  }

  return NextResponse.json(
    {
      status: "DOWN",
      backend: "DOWN",
      db: "DOWN",
      redis: "DOWN",
      minio: "UNKNOWN",
    },
    { status: 503 }
  );
}
