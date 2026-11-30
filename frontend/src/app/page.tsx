"use client";

import { useEffect, useState } from "react";

type ServiceStatus = "UP" | "DOWN" | "CHECKING";

interface ServiceItem {
  id: string;
  name: string;
  role: string;
  port: string;
  status: ServiceStatus;
  subtext?: string;
}

export default function Home() {
  const [services, setServices] = useState<ServiceItem[]>([
    {
      id: "backend",
      name: "Spring Boot",
      role: "Backend API",
      port: "7001",
      status: "CHECKING",
    },
    {
      id: "db",
      name: "PostgreSQL",
      role: "Primary DB",
      port: "7003",
      status: "CHECKING",
    },
    {
      id: "redis",
      name: "Redis",
      role: "Cache / Session",
      port: "7004",
      status: "CHECKING",
    },
    {
      id: "minio",
      name: "MinIO",
      role: "Object Storage",
      port: "7005",
      status: "CHECKING",
    },
  ]);

  const checkHealth = async () => {
    try {
      // First try internal Next.js proxy route
      let res = await fetch("/api/health", { cache: "no-store" });

      // Fallback directly to backend actuator if proxy is unreachable in dev
      let data: any = null;
      if (res.ok) {
        data = await res.json();
      } else {
        const directRes = await fetch("http://localhost:7001/actuator/health", {
          cache: "no-store",
        });
        if (directRes.ok) {
          const directData = await directRes.json();
          data = {
            backend: directData?.status === "UP" ? "UP" : "DOWN",
            db: directData?.components?.db?.status || "UNKNOWN",
            redis: directData?.components?.redis?.status || "UNKNOWN",
            minio: "UP",
          };
        }
      }

      if (data) {
        setServices((prev) =>
          prev.map((s) => {
            if (s.id === "backend") {
              return { ...s, status: data.backend === "UP" ? "UP" : "DOWN" };
            }
            if (s.id === "db") {
              return {
                ...s,
                status: data.db === "UP" ? "UP" : "DOWN",
                subtext: data.dbDetails,
              };
            }
            if (s.id === "redis") {
              return {
                ...s,
                status: data.redis === "UP" ? "UP" : "DOWN",
                subtext: data.redisVersion ? `v${data.redisVersion}` : undefined,
              };
            }
            if (s.id === "minio") {
              return {
                ...s,
                status: data.minio === "UP" ? "UP" : "DOWN",
              };
            }
            return s;
          })
        );
      } else {
        markAllDown();
      }
    } catch {
      markAllDown();
    }
  };

  const markAllDown = () => {
    setServices((prev) =>
      prev.map((s) => ({
        ...s,
        status: "DOWN",
      }))
    );
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 8000);
    return () => clearInterval(interval);
  }, []);

  const getStatusStyle = (status: ServiceStatus) => {
    switch (status) {
      case "UP":
        return {
          color: "#22c55e",
          bgBadge: "rgba(34, 197, 94, 0.15)",
          border: "rgba(34, 197, 94, 0.3)",
          dotClass: "bg-green-500",
          label: "Online",
        };
      case "DOWN":
        return {
          color: "#ef4444",
          bgBadge: "rgba(239, 68, 68, 0.15)",
          border: "rgba(239, 68, 68, 0.3)",
          dotClass: "bg-red-500",
          label: "Offline",
        };
      case "CHECKING":
      default:
        return {
          color: "var(--dust-grey)",
          bgBadge: "rgba(204, 197, 185, 0.15)",
          border: "rgba(204, 197, 185, 0.25)",
          dotClass: "bg-zinc-400 animate-pulse",
          label: "Checking",
        };
    }
  };

  return (
    <main
      className="h-screen w-screen p-3 md:p-4 box-border overflow-hidden"
      style={{ backgroundColor: "var(--carbon-black)" }}
    >
      {/* 1:3 ratio horizontal split */}
      <div className="h-full w-full grid grid-cols-1 md:grid-cols-4 gap-3 md:gap-4">
        {/* Left Bento Sidebar: top-to-bottom on left edge (1 col) */}
        <aside
          className="h-full rounded-2xl md:rounded-3xl border transition-all duration-200 shadow-sm md:col-span-1 p-2 md:p-2.5 flex flex-col gap-2 overflow-y-auto"
          style={{
            backgroundColor: "var(--charcoal-brown)",
            borderColor: "rgba(204, 197, 185, 0.2)",
          }}
        >
          {/* Bento Group: Container Statuses */}
          <div
            className="w-full rounded-xl md:rounded-2xl p-3 border flex flex-col gap-2"
            style={{
              backgroundColor: "rgba(37, 36, 34, 0.65)",
              borderColor: "rgba(204, 197, 185, 0.2)",
            }}
          >
            <div className="flex items-center justify-between pb-1 border-b border-white/5">
              <span
                className="text-[11px] uppercase tracking-wider font-semibold"
                style={{ color: "var(--dust-grey)" }}
              >
                Services
              </span>
              <span
                className="text-[10px] font-mono"
                style={{ color: "var(--dust-grey)" }}
              >
                Stack: Active
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {services.map((svc) => {
                const conf = getStatusStyle(svc.status);
                return (
                  <div
                    key={svc.id}
                    className="flex items-center justify-between p-2 rounded-lg border transition-all duration-200"
                    style={{
                      backgroundColor: "rgba(64, 61, 57, 0.45)",
                      borderColor: conf.border,
                    }}
                  >
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--floral-white)" }}
                        >
                          {svc.name}
                        </span>
                        {svc.subtext && (
                          <span
                            className="text-[9px] font-mono px-1 rounded"
                            style={{
                              backgroundColor: "rgba(204, 197, 185, 0.15)",
                              color: "var(--dust-grey)",
                            }}
                          >
                            {svc.subtext}
                          </span>
                        )}
                      </div>
                      <span
                        className="text-[10px] truncate"
                        style={{ color: "var(--dust-grey)" }}
                      >
                        {svc.role} · :{svc.port}
                      </span>
                    </div>

                    <span
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium border shrink-0"
                      style={{
                        backgroundColor: conf.bgBadge,
                        borderColor: conf.border,
                        color: conf.color,
                      }}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${conf.dotClass}`} />
                      {conf.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Section (3 cols): 3:1 vertical split */}
        <div className="h-full grid grid-rows-4 gap-3 md:gap-4 md:col-span-3">
          {/* Main Top Box: 3 parts */}
          <section
            className="row-span-3 rounded-2xl md:rounded-3xl border transition-all duration-200 shadow-sm"
            style={{
              backgroundColor: "var(--charcoal-brown)",
              borderColor: "rgba(204, 197, 185, 0.2)",
            }}
          />

          {/* Bottom Box: 1 part */}
          <section
            className="row-span-1 rounded-2xl md:rounded-3xl border transition-all duration-200 shadow-sm"
            style={{
              backgroundColor: "var(--charcoal-brown)",
              borderColor: "rgba(204, 197, 185, 0.2)",
            }}
          />
        </div>
      </div>
    </main>
  );
}
