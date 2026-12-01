"use client";

import { useState } from "react";
import {
  UnifiedSecurityToken,
  KeyFormat,
  CryptoAlgorithm,
  KeyCustomizationOptions,
  generateSecurityToken,
} from "@/lib/security-token";

interface SecurityKeyDockProps {
  activeToken: UnifiedSecurityToken | null;
  onTokenChange: (token: UnifiedSecurityToken | null) => void;
}

const FORMAT_OPTIONS: { id: KeyFormat; pill: string; title: string; desc: string }[] = [
  { id: "PKCS12", pill: ".p12 / .pfx", title: "PKCS#12 (.p12)", desc: "Encrypted PFX keystore" },
  { id: "PEM_BUNDLE", pill: ".pem bundle", title: "PEM Bundle (.pem)", desc: "Certificate + private key" },
  { id: "HARDWARE_TOKEN", pill: ".token (HW)", title: "Hardware (.token)", desc: "FIDO2 / YubiKey profile" },
];

export default function SecurityKeyDock({
  activeToken,
  onTokenChange,
}: SecurityKeyDockProps) {
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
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

  const handleQuickMount = () => {
    onTokenChange(generateSecurityToken(form));
  };

  const handleCustomMount = (e: React.FormEvent) => {
    e.preventDefault();
    onTokenChange(generateSecurityToken(form));
    setShowConfigModal(false);
  };

  const handleEject = () => {
    onTokenChange(null);
    setShowInspector(false);
  };

  const downloadFile = () => {
    if (!activeToken) return;
    const blob = new Blob([activeToken.rawPayload], { type: activeToken.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeToken.fileName;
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
    <div className="card-body p-4 justify-between gap-3 h-full">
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
        </div>

        {/* Format Selector Tabs when Idle */}
        {!activeToken && (
          <div role="tablist" className="tabs tabs-box tabs-xs bg-base-200">
            {FORMAT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                onClick={() => setForm((prev) => ({ ...prev, format: opt.id }))}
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-box border border-dashed border-base-content/20 bg-base-200/70 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-box bg-base-300 border border-base-content/10 flex items-center justify-center shrink-0 text-base-content/70">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowConfigModal(true)}
              className="btn btn-sm btn-soft"
            >
              Customize Key
            </button>
            <button
              type="button"
              onClick={handleQuickMount}
              className="btn btn-sm btn-primary"
            >
              Generate &amp; Mount
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-box border border-success/35 bg-base-200 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-box bg-success/15 border border-success/25 text-success flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5"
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
              onClick={() => setShowInspector(true)}
              className="btn btn-sm btn-soft btn-info join-item"
            >
              Inspect
            </button>
            <button
              type="button"
              onClick={downloadFile}
              className="btn btn-sm btn-soft join-item"
            >
              Export
            </button>
            <button
              type="button"
              onClick={handleEject}
              className="btn btn-sm btn-soft btn-error join-item"
            >
              Eject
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
                  Customize Virtual Security Token
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  Configure certificate identity, cryptographic algorithm, and PIN policy.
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
                            algorithm: item.id === "HARDWARE_TOKEN" ? "ED25519" : prev.algorithm,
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
                    className="input input-sm input-bordered w-full"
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
                    className="input input-sm input-bordered w-full"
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
                    className="input input-sm input-bordered w-full uppercase"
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
                    <option value="ED25519">ED25519</option>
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
                    className="input input-sm input-bordered w-full tabular-nums"
                  />
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Slot Label</legend>
                  <input
                    type="text"
                    value={form.slotLabel}
                    onChange={(e) => setForm({ ...form, slotLabel: e.target.value })}
                    className="input input-sm input-bordered w-full"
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
                      Simulate smart card PIN prompt during document signing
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
                    className="input input-sm input-bordered w-28 text-center tabular-nums"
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
                <button type="submit" className="btn btn-sm btn-primary">
                  Generate &amp; Mount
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
                <div className="stat-desc text-[11px]">Mounted {activeToken.insertedAt}</div>
              </div>
              <div className="stat py-2.5 px-3.5">
                <div className="stat-title text-[11px]">PIN Status</div>
                <div className="stat-value text-sm tabular-nums">
                  {activeToken.parsed.requiresPin ? activeToken.parsed.pinCode : "Unlocked"}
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
                <span className="font-medium tabular-nums text-right">
                  {activeToken.fingerprint}
                </span>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-base-content/70">
                  Simulated Keystore Payload ({activeToken.rawPayload.length} bytes)
                </span>
                <button
                  type="button"
                  onClick={copyPayload}
                  className="btn btn-xs btn-ghost"
                >
                  {copied ? "Copied" : "Copy Payload"}
                </button>
              </div>
              <div className="mockup-code bg-base-300 text-base-content max-h-48 overflow-auto text-xs">
                <pre className="px-4 whitespace-pre-wrap break-all">
                  <code>{activeToken.rawPayload}</code>
                </pre>
              </div>
            </div>

            <div className="modal-action">
              <button
                type="button"
                onClick={downloadFile}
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
