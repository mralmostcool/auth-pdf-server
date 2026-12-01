"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CryptoAlgorithm,
  KeyCustomizationOptions,
  KeyFormat,
  SigningKeyExport,
  SigningKeyRecord,
  UnifiedSecurityToken,
  mapBackendKeyToToken,
} from "@/lib/security-token";
import { SpringPageResponse, normalizeSpringPage } from "@/lib/pdf-types";

interface SecurityKeyDockProps {
  activeToken: UnifiedSecurityToken | null;
  onTokenChange: (token: UnifiedSecurityToken | null) => void;
}

const FORMAT_OPTIONS: {
  id: KeyFormat;
  pill: string;
  title: string;
  desc: string;
}[] = [
  { id: "PKCS12", pill: ".p12 / .pfx", title: "PKCS#12 (.p12)", desc: "Encrypted PFX keystore" },
  { id: "PEM_BUNDLE", pill: ".pem cert", title: "X.509 PEM (.pem)", desc: "Certificate + PKCS#12" },
  { id: "HARDWARE_TOKEN", pill: ".token (HW)", title: "Hardware (.token)", desc: "ECDSA / PIV profile" },
];

export default function SecurityKeyDock({
  activeToken,
  onTokenChange,
}: SecurityKeyDockProps) {
  const [savedKeys, setSavedKeys] = useState<SigningKeyRecord[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dockError, setDockError] = useState<string | null>(null);

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [loadingExport, setLoadingExport] = useState(false);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState<KeyCustomizationOptions>({
    format: "PKCS12",
    commonName: "Neeraj Gupta",
    organization: "Auth-PDF Security",
    country: "IN",
    validityYears: 2,
    algorithm: "RSA-2048",
    pinProtected: true,
    pinCode: "123456",
    slotLabel: "USB-SLOT-0",
  });

  const refreshSavedKeys = useCallback(async () => {
    try {
      const res = await fetch("/api/signing/keys?page=0&size=20", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as SpringPageResponse<SigningKeyRecord>;
      const normalized = normalizeSpringPage(data);
      setSavedKeys(normalized.items);
      setSelectedSavedId((prev) => {
        if (prev && normalized.items.some((k) => k.id === prev)) return prev;
        return normalized.items[0]?.id ?? "";
      });
    } catch {
      // Backend might still be starting
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadInitialKeys = async () => {
      try {
        const res = await fetch("/api/signing/keys?page=0&size=20", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as SpringPageResponse<SigningKeyRecord>;
        if (cancelled) return;
        const normalized = normalizeSpringPage(data);
        setSavedKeys(normalized.items);
        if (normalized.items[0]) {
          setSelectedSavedId(normalized.items[0].id);
        }
      } catch {
        // Ignore initial offline state
      }
    };

    void loadInitialKeys();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchExportBundle = useCallback(
    async (keyId: string): Promise<SigningKeyExport> => {
      const res = await fetch(
        `/api/signing/keys/${encodeURIComponent(keyId)}/export`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `Export failed (${res.status})`);
      }
      return data as SigningKeyExport;
    },
    []
  );

  const mountKeyRecord = useCallback(
    async (record: SigningKeyRecord) => {
      try {
        const exported = await fetchExportBundle(record.id);
        onTokenChange(mapBackendKeyToToken(record, exported));
      } catch {
        onTokenChange(mapBackendKeyToToken(record, null));
      }
    },
    [fetchExportBundle, onTokenChange]
  );

  const createAndMountKey = async () => {
    setCreating(true);
    setDockError(null);
    try {
      const res = await fetch("/api/signing/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          commonName: form.commonName,
          organization: form.organization,
          country: form.country,
          format: form.format,
          algorithm: form.algorithm,
          validityYears: form.validityYears,
          pinProtected: form.pinProtected,
          pinCode: form.pinProtected ? form.pinCode : null,
          slotLabel: form.slotLabel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `Key creation failed (${res.status})`);
      }

      const created = data as SigningKeyRecord;
      await refreshSavedKeys();
      await mountKeyRecord(created);
      setShowConfigModal(false);
    } catch (err) {
      setDockError(
        err instanceof Error ? err.message : "Failed to create signing key"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleMountSaved = async () => {
    const found = savedKeys.find((k) => k.id === selectedSavedId);
    if (!found) return;
    setDockError(null);
    await mountKeyRecord(found);
  };

  const handleCustomMount = async (e: React.FormEvent) => {
    e.preventDefault();
    await createAndMountKey();
  };

  const handleEject = () => {
    onTokenChange(null);
    setShowInspector(false);
  };

  const handleRevokeActive = async () => {
    if (!activeToken) return;
    setDeleting(true);
    setDockError(null);
    try {
      const res = await fetch(
        `/api/signing/keys/${encodeURIComponent(activeToken.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || `Revoke failed (${res.status})`);
      }
      onTokenChange(null);
      setShowInspector(false);
      await refreshSavedKeys();
    } catch (err) {
      setDockError(
        err instanceof Error ? err.message : "Failed to delete signing key"
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenInspector = async () => {
    if (!activeToken) return;
    setShowInspector(true);
    if (!activeToken.keystoreBase64) {
      setLoadingExport(true);
      try {
        const exported = await fetchExportBundle(activeToken.id);
        const matchingRecord = savedKeys.find((k) => k.id === activeToken.id);
        if (matchingRecord) {
          onTokenChange(mapBackendKeyToToken(matchingRecord, exported));
        }
      } catch {
        // Keep partial payload
      } finally {
        setLoadingExport(false);
      }
    }
  };

  const downloadFile = async () => {
    if (!activeToken) return;
    let tokenToExport = activeToken;
    if (!tokenToExport.keystoreBase64) {
      try {
        const exported = await fetchExportBundle(tokenToExport.id);
        const matchingRecord = savedKeys.find((k) => k.id === tokenToExport.id);
        if (matchingRecord) {
          tokenToExport = mapBackendKeyToToken(matchingRecord, exported);
          onTokenChange(tokenToExport);
        }
      } catch (err) {
        setDockError(
          err instanceof Error ? err.message : "Failed to export signing key"
        );
        return;
      }
    }

    let blob: Blob;
    if (tokenToExport.format === "PKCS12" && tokenToExport.keystoreBase64) {
      const binary = atob(tokenToExport.keystoreBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      blob = new Blob([bytes], { type: tokenToExport.mimeType });
    } else {
      blob = new Blob([tokenToExport.rawPayload], {
        type: tokenToExport.mimeType,
      });
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = tokenToExport.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyPayload = async () => {
    if (!activeToken) return;
    await navigator.clipboard.writeText(activeToken.rawPayload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="card-body p-4 justify-between gap-2.5 h-full">
      {/* Dock Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {activeToken ? (
            <div className="inline-grid *:[grid-area:1/1]">
              <div className="status status-success animate-ping" />
              <div className="status status-success" />
            </div>
          ) : (
            <div className="status status-neutral" />
          )}

          <h2 className="text-sm font-semibold tracking-tight text-base-content">
            Security Key Dock
          </h2>

          <span
            className={`badge badge-sm badge-soft tabular-nums ${
              activeToken ? "badge-success" : "badge-neutral"
            }`}
          >
            {activeToken ? `${activeToken.parsed.slotLabel}: MOUNTED` : "SLOT 0: EMPTY"}
          </span>

          {dockError && (
            <span className="badge badge-xs badge-soft badge-error truncate max-w-xs">
              {dockError}
            </span>
          )}
        </div>

        {/* Format Selector Tabs when Idle */}
        {!activeToken && (
          <div role="tablist" className="tabs tabs-box tabs-xs bg-base-200">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    format: opt.id,
                    algorithm:
                      opt.id === "HARDWARE_TOKEN" ? "ECDSA-P256" : prev.algorithm,
                  }))
                }
                className={`tab font-medium ${form.format === opt.id ? "tab-active" : ""}`}
              >
                {opt.pill}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Dock Slot */}
      {!activeToken ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-box border border-dashed border-base-content/20 bg-base-200/70 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-box bg-base-300 border border-base-content/10 flex items-center justify-center shrink-0 text-base-content/70">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <path d="M12 2v12" />
                <path d="m8 6 4-4 4 4" />
                <rect x="6" y="14" width="12" height="8" rx="2" />
                <circle cx="12" cy="18" r="1" />
              </svg>
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-base-content">
                  No Security Token Mounted
                </span>
                <span className="badge badge-xs badge-ghost">
                  {form.commonName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-base-content/60 mt-0.5">
                <span>{form.format}</span>
                <span>·</span>
                <span>{form.algorithm}</span>
                <span>·</span>
                <span>{form.pinProtected ? "PIN Protected" : "No PIN"}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {savedKeys.length > 0 && (
              <div className="join">
                <select
                  aria-label="Saved signing keys"
                  value={selectedSavedId}
                  onChange={(e) => setSelectedSavedId(e.target.value)}
                  className="select select-xs sm:select-sm select-bordered join-item max-w-44"
                >
                  {savedKeys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.alias} · {k.algorithm}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleMountSaved()}
                  className="btn btn-xs sm:btn-sm btn-soft btn-success join-item"
                >
                  Mount
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="btn btn-xs sm:btn-sm btn-soft"
            >
              Customize
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={() => void createAndMountKey()}
              className="btn btn-xs sm:btn-sm btn-primary"
            >
              {creating ? (
                <>
                  <span className="loading loading-spinner loading-xs" />
                  Issuing...
                </>
              ) : (
                "Generate & Mount"
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-box border border-success/35 bg-base-200 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-box bg-success/15 border border-success/25 text-success flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
              >
                <circle cx="7.5" cy="15.5" r="5.5" />
                <path d="m21 2-9.6 9.6" />
                <path d="m15.5 7.5 3 3L22 7l-3-3" />
              </svg>
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-base-content truncate">
                  {activeToken.fileName}
                </span>
                <span className="badge badge-xs badge-soft badge-success">
                  {activeToken.parsed.algorithm}
                </span>
                {activeToken.parsed.requiresPin && (
                  <span className="badge badge-xs badge-soft badge-warning">
                    PIN Locked
                  </span>
                )}
              </div>
              <p className="text-xs text-base-content/65 truncate tabular-nums mt-0.5">
                {activeToken.parsed.subject} · {activeToken.serialNumber} · {activeToken.fingerprint}
              </p>
            </div>
          </div>

          <div className="join shrink-0">
            <button
              type="button"
              onClick={() => void handleOpenInspector()}
              className="btn btn-xs sm:btn-sm btn-soft btn-info join-item"
            >
              Inspect
            </button>
            <button
              type="button"
              onClick={() => void downloadFile()}
              className="btn btn-xs sm:btn-sm btn-soft join-item"
            >
              Export
            </button>
            <button
              type="button"
              onClick={handleEject}
              className="btn btn-xs sm:btn-sm btn-soft btn-warning join-item"
            >
              Eject
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleRevokeActive()}
              className="btn btn-xs sm:btn-sm btn-soft btn-error join-item"
              title="Delete key from PostgreSQL"
            >
              {deleting ? "..." : "Revoke"}
            </button>
          </div>
        </div>
      )}

      {/* Customize Token Modal */}
      {showConfigModal && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-xl bg-base-100 border border-base-content/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-base-content/10">
              <div>
                <h3 className="text-base font-semibold text-base-content">
                  Issue Backend Signing Key
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  Generates a real X.509 certificate &amp; PKCS#12 keystore persisted in PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowConfigModal(false)}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCustomMount} className="mt-4 flex flex-col gap-4">
              {dockError && (
                <div className="alert alert-error alert-soft text-xs py-2">
                  <span>{dockError}</span>
                </div>
              )}

              {/* Format Cards */}
              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Token Format</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {FORMAT_OPTIONS.map((item) => {
                    const selected = form.format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            format: item.id,
                            algorithm:
                              item.id === "HARDWARE_TOKEN" ? "ECDSA-P256" : prev.algorithm,
                          }))
                        }
                        className={`btn h-auto py-2.5 px-3 flex-col items-start text-left font-normal ${
                          selected ? "btn-primary btn-soft border-primary" : "btn-ghost bg-base-200"
                        }`}
                      >
                        <span className="text-xs font-semibold">{item.title}</span>
                        <span className="text-[11px] opacity-70">{item.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Subject Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Common Name (CN)</legend>
                  <input
                    type="text"
                    required
                    value={form.commonName}
                    onChange={(e) => setForm({ ...form, commonName: e.target.value })}
                    placeholder="e.g. Neeraj Gupta"
                    className="input input-sm input-bordered w-full select-text"
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Organization (O)</legend>
                  <input
                    type="text"
                    required
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    placeholder="e.g. Auth-PDF Security"
                    className="input input-sm input-bordered w-full select-text"
                  />
                </fieldset>
              </div>

              {/* Crypto & Validity */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <fieldset className="fieldset col-span-2 sm:col-span-1">
                  <legend className="fieldset-legend text-xs">Country</legend>
                  <input
                    type="text"
                    maxLength={2}
                    required
                    value={form.country}
                    onChange={(e) =>
                      setForm({ ...form, country: e.target.value.toUpperCase() })
                    }
                    className="input input-sm input-bordered w-full uppercase select-text"
                  />
                </fieldset>

                <fieldset className="fieldset col-span-2 sm:col-span-1">
                  <legend className="fieldset-legend text-xs">Algorithm</legend>
                  <select
                    value={form.algorithm}
                    onChange={(e) =>
                      setForm({ ...form, algorithm: e.target.value as CryptoAlgorithm })
                    }
                    className="select select-sm select-bordered w-full"
                  >
                    <option value="RSA-2048">RSA-2048</option>
                    <option value="RSA-4096">RSA-4096</option>
                    <option value="ECDSA-P256">ECDSA-P256</option>
                  </select>
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Validity (Yrs)</legend>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={form.validityYears}
                    onChange={(e) =>
                      setForm({ ...form, validityYears: Number(e.target.value) })
                    }
                    className="input input-sm input-bordered w-full tabular-nums select-text"
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Slot Label</legend>
                  <input
                    type="text"
                    value={form.slotLabel}
                    onChange={(e) => setForm({ ...form, slotLabel: e.target.value })}
                    className="input input-sm input-bordered w-full select-text"
                  />
                </fieldset>
              </div>

              {/* PIN Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-box bg-base-200 border border-base-content/10 px-3.5 py-2.5">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.pinProtected}
                    onChange={(e) => setForm({ ...form, pinProtected: e.target.checked })}
                    className="toggle toggle-primary toggle-sm"
                  />
                  <div>
                    <div className="text-xs font-semibold text-base-content">
                      Require PIN / Passphrase
                    </div>
                    <div className="text-[11px] text-base-content/60">
                      Encrypt PKCS#12 keystore and require PIN before signing
                    </div>
                  </div>
                </label>

                {form.pinProtected && (
                  <input
                    type="text"
                    maxLength={10}
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    placeholder="PIN"
                    className="input input-sm input-bordered w-28 text-center tabular-nums select-text"
                  />
                )}
              </div>

              <div className="modal-action mt-1">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="btn btn-sm btn-ghost"
                >
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn btn-sm btn-primary">
                  {creating ? "Generating..." : "Generate & Mount"}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop" onClick={() => setShowConfigModal(false)} />
        </dialog>
      )}

      {/* Token Inspector Modal */}
      {showInspector && activeToken && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-2xl bg-base-100 border border-base-content/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-base-content/10">
              <div>
                <h3 className="text-base font-semibold text-base-content">
                  Token Envelope Inspector
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  {activeToken.fileName} · {activeToken.mimeType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Close inspector"
              >
                ✕
              </button>
            </div>

            <div className="stats stats-vertical sm:stats-horizontal w-full bg-base-200 border border-base-content/10 mt-4">
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-[11px]">Algorithm</div>
                <div className="stat-value text-sm">{activeToken.parsed.algorithm}</div>
                <div className="stat-desc text-[11px]">{activeToken.format}</div>
              </div>
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-[11px]">Valid Until</div>
                <div className="stat-value text-sm tabular-nums">
                  {activeToken.parsed.validUntil}
                </div>
                <div className="stat-desc text-[11px]">Issued {activeToken.insertedAt}</div>
              </div>
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-[11px]">PIN Policy</div>
                <div className="stat-value text-sm tabular-nums">
                  {activeToken.parsed.requiresPin ? "PIN Protected" : "Unlocked"}
                </div>
                <div className="stat-desc text-[11px]">{activeToken.parsed.slotLabel}</div>
              </div>
            </div>

            <div className="mt-3 rounded-box bg-base-200 border border-base-content/10 px-3.5 py-2.5 text-xs flex flex-col gap-1">
              <div className="flex justify-between gap-2">
                <span className="text-base-content/60">Subject:</span>
                <span className="font-medium text-right">{activeToken.parsed.subject}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-base-content/60">Issuer:</span>
                <span className="font-medium text-right">{activeToken.parsed.issuer}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-base-content/60">Fingerprint:</span>
                <span className="font-medium tabular-nums text-right break-all">
                  {activeToken.fingerprint}
                </span>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-base-content/70">
                  {loadingExport
                    ? "Loading X.509 / PKCS#12 Bundle..."
                    : `Certificate & Keystore Bundle (${activeToken.rawPayload.length} chars)`}
                </span>
                <button
                  type="button"
                  onClick={() => void copyPayload()}
                  className="btn btn-xs btn-ghost"
                >
                  {copied ? "Copied" : "Copy Payload"}
                </button>
              </div>
              <div className="mockup-code bg-base-300 text-base-content max-h-48 overflow-auto text-xs">
                <pre className="px-4 whitespace-pre-wrap break-all select-text">
                  <code>{activeToken.rawPayload}</code>
                </pre>
              </div>
            </div>

            <div className="modal-action">
              <button
                type="button"
                onClick={() => void downloadFile()}
                className="btn btn-sm btn-soft"
              >
                Export File
              </button>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="btn btn-sm btn-primary"
              >
                Done
              </button>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setShowInspector(false)} />
        </dialog>
      )}
    </div>
  );
}
