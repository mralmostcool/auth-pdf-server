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
      role: "Database",
      port: "7003",
      status: "CHECKING",
    },
    {
      id: "redis",
      name: "Redis",
      role: "Cache",
      port: "7004",
      status: "CHECKING",
    },
    {
      id: "minio",
      name: "MinIO",
      role: "S3 Storage",
      port: "7005",
      status: "CHECKING",
    },
  ]);

  const checkHealth = async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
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
              return { ...s, status: data.minio === "UP" ? "UP" : "DOWN" };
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
    setServices((prev) => prev.map((s) => ({ ...s, status: "DOWN" })));
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 8000);
    return () => clearInterval(interval);
  }, []);

  const getStatusDot = (status: ServiceStatus) => {
    switch (status) {
      case "UP":
        return {
          color: "#34c759", // Apple iOS Green
          glow: "rgba(52, 199, 89, 0.4)",
          label: "Active",
        };
      case "DOWN":
        return {
          color: "#ff3b30", // Apple iOS Red
          glow: "rgba(255, 59, 48, 0.4)",
          label: "Offline",
        };
      case "CHECKING":
      default:
        return {
          color: "rgba(204, 197, 185, 0.6)",
          glow: "transparent",
          label: "Checking",
        };
    }
  };

  return (
    <main
      className="h-screen w-screen p-3 md:p-4 box-border overflow-hidden select-none"
      style={{ backgroundColor: "var(--carbon-black)" }}
    >
      {/* 1:3 ratio horizontal split */}
      <div className="h-full w-full grid grid-cols-1 md:grid-cols-4 gap-3.5">
        {/* Left Bento Sidebar: top-to-bottom on left edge (1 col) */}
        <aside
          className="h-full rounded-[28px] border backdrop-blur-xl p-3.5 flex flex-col gap-3.5 shadow-2xl relative overflow-hidden"
          style={{
            backgroundColor: "rgba(64, 61, 57, 0.35)",
            borderColor: "rgba(255, 252, 242, 0.08)",
            boxShadow:
              "inset 0 1px 1px 0 rgba(255, 255, 255, 0.1), 0 20px 40px -15px rgba(0, 0, 0, 0.5)",
          }}
        >
          {/* Subtle top specular sheen */}
          <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent pointer-events-none" />

          {/* Header area */}
          <div className="flex items-center justify-between px-1.5 pt-1">
            <div className="flex items-center gap-2">
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: "var(--spicy-paprika)" }}
              />
              <span
                className="text-xs font-semibold tracking-tight text-[13px]"
                style={{ color: "var(--floral-white)" }}
              >
                Control Center
              </span>
            </div>
            <span
              className="text-[10px] tracking-wider uppercase font-medium px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: "rgba(204, 197, 185, 0.12)",
                color: "var(--dust-grey)",
              }}
            >
              Docker
            </span>
          </div>

          {/* System Services Stack (Apple Widget style) */}
          <div
            className="rounded-[22px] border p-3 flex flex-col gap-2.5 backdrop-blur-md relative overflow-hidden"
            style={{
              backgroundColor: "rgba(37, 36, 34, 0.65)",
              borderColor: "rgba(255, 252, 242, 0.08)",
              boxShadow: "inset 0 1px 1px 0 rgba(255, 255, 255, 0.06)",
            }}
          >
            <span
              className="text-[10px] font-semibold tracking-wider uppercase px-0.5"
              style={{ color: "rgba(204, 197, 185, 0.7)" }}
            >
              Container Fleet
            </span>

            <div className="flex flex-col gap-1.5">
              {services.map((svc) => {
                const conf = getStatusDot(svc.status);
                return (
                  <div
                    key={svc.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl transition-all duration-300 group"
                    style={{
                      backgroundColor: "rgba(64, 61, 57, 0.25)",
                      border: "1px solid rgba(255, 252, 242, 0.04)",
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative flex items-center justify-center shrink-0">
                        <span
                          className="w-2 h-2 rounded-full transition-all duration-300"
                          style={{
                            backgroundColor: conf.color,
                            boxShadow: `0 0 8px ${conf.glow}`,
                          }}
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span
                          className="text-[13px] font-medium tracking-tight truncate leading-tight"
                          style={{ color: "var(--floral-white)" }}
                        >
                          {svc.name}
                        </span>
                        <span
                          className="text-[10px] tracking-tight leading-tight"
                          style={{ color: "rgba(204, 197, 185, 0.65)" }}
                        >
                          :{svc.port} · {svc.role}
                        </span>
                      </div>
                    </div>

                    <span
                      className="text-[10px] font-medium tracking-wide shrink-0 px-2 py-0.5 rounded-full"
                      style={{
                        color: conf.color,
                        backgroundColor: "rgba(0, 0, 0, 0.25)",
                      }}
                    >
                      {conf.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Section (3 cols): 3:1 vertical split */}
        <div className="h-full grid grid-rows-4 gap-3.5 md:col-span-3">
          {/* Main Top Box: 3 parts */}
          <section
            className="row-span-3 rounded-[32px] border backdrop-blur-xl relative overflow-hidden transition-all duration-300"
            style={{
              backgroundColor: "rgba(64, 61, 57, 0.25)",
              borderColor: "rgba(255, 252, 242, 0.07)",
              boxShadow:
                "inset 0 1px 1px 0 rgba(255, 255, 255, 0.08), 0 20px 40px -15px rgba(0, 0, 0, 0.5)",
            }}
          >
            {/* Subtle frosted glass ambient glow */}
            <div className="absolute top-0 left-0 right-0 h-28 bg-gradient-to-b from-white/[0.03] to-transparent pointer-events-none" />
          </section>

          {/* Bottom Box: 1 part */}
          <section
            className="row-span-1 rounded-[30px] border backdrop-blur-xl relative overflow-hidden transition-all duration-300"
            style={{
              backgroundColor: "rgba(64, 61, 57, 0.25)",
              borderColor: "rgba(255, 252, 242, 0.07)",
              boxShadow:
                "inset 0 1px 1px 0 rgba(255, 255, 255, 0.08), 0 10px 30px -10px rgba(0, 0, 0, 0.4)",
            }}
          >
            {/* Ambient top light */}
            <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-white/[0.03] to-transparent pointer-events-none" />
          </section>
        </div>
      </div>
    </main>
  );
}
