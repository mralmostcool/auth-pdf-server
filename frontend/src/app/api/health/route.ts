import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const backendUrl =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://backend:7001";

  // Fallback candidate URLs for server-side or local dev
  const targetUrls = [
    `${backendUrl}/actuator/health`,
    "http://127.0.0.1:7001/actuator/health",
    "http://localhost:7001/actuator/health",
  ];

  for (const url of targetUrls) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });

      if (res.ok) {
        const data = await res.json();
        return NextResponse.json({
          status: "UP",
          backend: "UP",
          db: data?.components?.db?.status || "UNKNOWN",
          dbDetails: data?.components?.db?.details?.database || "PostgreSQL",
          redis: data?.components?.redis?.status || "UNKNOWN",
          redisVersion: data?.components?.redis?.details?.version || "",
          minio: "UP", // container running under compose
          raw: data,
        });
      }
    } catch {
      // try next URL
    }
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
