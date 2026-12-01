"use client";

import { useEffect, useState } from "react";
import PdfWorkspace from "@/components/PdfWorkspace";
import SecurityKeyDock from "@/components/SecurityKeyDock";
import { UnifiedSecurityToken } from "@/lib/security-token";

type ServiceStatus = "UP" | "DOWN" | "CHECKING";

interface ServiceItem {
  id: string;
  name: string;
  role: string;
  port: string;
  status: ServiceStatus;
  subtext?: string;
}

const DAISY_THEMES = ["night", "dim", "dark", "corporate", "light"] as const;

export default function Home() {
  const [activeToken, setActiveToken] = useState<UnifiedSecurityToken | null>(null);
  const [theme, setTheme] = useState<(typeof DAISY_THEMES)[number]>("night");
  const [services, setServices] = useState<ServiceItem[]>([
    { id: "backend", name: "Spring Boot", role: "Backend API", port: "7001", status: "CHECKING" },
    { id: "db", name: "PostgreSQL", role: "Database", port: "7003", status: "CHECKING" },
    { id: "redis", name: "Redis", role: "Cache", port: "7004", status: "CHECKING" },
    { id: "minio", name: "MinIO", role: "S3 Storage", port: "7005", status: "CHECKING" },
  ]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    let cancelled = false;

    const pollHealth = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        let data: Record<string, string> | null = null;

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

        if (cancelled) return;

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
          setServices((prev) => prev.map((s) => ({ ...s, status: "DOWN" })));
        }
      } catch {
        if (!cancelled) {
          setServices((prev) => prev.map((s) => ({ ...s, status: "DOWN" })));
        }
      }
    };

    void pollHealth();
    const interval = setInterval(() => {
      void pollHealth();
    }, 8000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const upCount = services.filter((s) => s.status === "UP").length;

  const getStatusBadge = (status: ServiceStatus) => {
    switch (status) {
      case "UP":
        return { dot: "status-success", badge: "badge-success", label: "Active" };
      case "DOWN":
        return { dot: "status-error", badge: "badge-error", label: "Offline" };
      case "CHECKING":
      default:
        return { dot: "status-warning animate-pulse", badge: "badge-warning", label: "Checking" };
    }
  };

  return (
    <main className="h-screen w-screen p-3 md:p-4 bg-base-300 text-base-content overflow-hidden">
      <div className="h-full w-full grid grid-cols-1 md:grid-cols-4 gap-3.5">
        {/* Left Sidebar: Control Center */}
        <aside className="card bg-base-100 border border-base-content/10 shadow-sm h-full overflow-hidden">
          <div className="card-body p-4 justify-between gap-4 h-full overflow-y-auto">
            <div className="flex flex-col gap-4">
              {/* Brand & Theme Switcher */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="status status-primary status-md" />
                  <span className="text-sm font-semibold tracking-tight">
                    Auth-PDF
                  </span>
                </div>

                <select
                  aria-label="Theme"
                  value={theme}
                  onChange={(e) =>
                    setTheme(e.target.value as (typeof DAISY_THEMES)[number])
                  }
                  className="select select-xs select-bordered capitalize w-24"
                >
                  {DAISY_THEMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* Container Fleet List */}
              <div>
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
                    Container Fleet
                  </span>
                  <span className="badge badge-xs badge-ghost tabular-nums">
                    Docker
                  </span>
                </div>

                <ul className="list bg-base-200 rounded-box border border-base-content/5">
                  {services.map((svc) => {
                    const conf = getStatusBadge(svc.status);
                    return (
                      <li key={svc.id} className="list-row items-center py-2.5 px-3">
                        <div className={`status ${conf.dot}`} />
                        <div className="list-col-grow min-w-0">
                          <div className="text-sm font-medium leading-tight truncate">
                            {svc.name}
                          </div>
                          <div className="text-xs text-base-content/60 tabular-nums truncate">
                            :{svc.port} · {svc.role}
                            {svc.subtext ? ` (${svc.subtext})` : ""}
                          </div>
                        </div>
                        <span className={`badge badge-xs badge-soft ${conf.badge}`}>
                          {conf.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>

            {/* Bottom Summary Stats */}
            <div className="stats stats-vertical bg-base-200 border border-base-content/5 w-full">
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-xs">Fleet Health</div>
                <div className="stat-value text-lg tabular-nums">
                  {upCount} / {services.length}
                </div>
                <div className="stat-desc text-xs">Polling every 8s</div>
              </div>
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-xs">Signing Token</div>
                <div className="stat-value text-lg">
                  {activeToken ? "Mounted" : "Empty"}
                </div>
                <div className="stat-desc text-xs truncate">
                  {activeToken ? activeToken.fileName : "Insert key in dock"}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Workspace (3 cols): 3:1 vertical split */}
        <div className="h-full grid grid-rows-4 gap-3.5 md:col-span-3 min-h-0">
          {/* Top Workspace: Document & Signing Area */}
          <section className="card row-span-3 bg-base-100 border border-base-content/10 shadow-sm overflow-hidden min-h-0">
            <PdfWorkspace activeToken={activeToken} />
          </section>

          {/* Bottom Dock: Hardware Security Key Slot */}
          <section className="card row-span-1 bg-base-100 border border-base-content/10 shadow-sm overflow-visible">
            <SecurityKeyDock
              activeToken={activeToken}
              onTokenChange={setActiveToken}
            />
          </section>
        </div>
      </div>
    </main>
  );
}
