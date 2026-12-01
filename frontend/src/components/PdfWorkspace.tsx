"use client";

import { useCallback, useEffect, useState } from "react";
import { UnifiedSecurityToken } from "@/lib/security-token";
import {
  PdfDocument,
  PdfVerificationResponse,
  SpringPageResponse,
  formatBytes,
  formatTimestamp,
  normalizeSpringPage,
} from "@/lib/pdf-types";

interface PdfWorkspaceProps {
  activeToken: UnifiedSecurityToken | null;
}

const SAMPLE_BODY = `CERTIFICATE OF AUTHENTICITY & AGREEMENT

This document was dynamically rendered on the Spring Boot OpenPDF engine and persisted in MinIO object storage with PostgreSQL metadata tracking.

Document Lifecycle:
1. Draft & Render: Backend generates A4 PDF bytes.
2. Storage & Index: Object uploaded to MinIO; metadata stored in PostgreSQL.
3. Key Issuance: Backend issues X.509 certificate & encrypted PKCS#12 keystore.
4. Cryptographic Seal: Backend embeds detached PKCS#7 signature and verifies integrity.`;

export default function PdfWorkspace({ activeToken }: PdfWorkspaceProps) {
  const [documents, setDocuments] = useState<PdfDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const [showSignModal, setShowSignModal] = useState(false);
  const [signPin, setSignPin] = useState("");
  const [signReason, setSignReason] = useState("Digitally sealed via Auth-PDF");
  const [signLocation, setSignLocation] = useState("Auth-PDF Workstation");
  const [fallbackSigner, setFallbackSigner] = useState("Neeraj Gupta");
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<PdfVerificationResponse | null>(
    null
  );
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const applyPageData = useCallback(
    (data: SpringPageResponse<PdfDocument>, preferredSelectId?: string) => {
      const normalized = normalizeSpringPage(data);
      setDocuments(normalized.items);
      setTotalElements(normalized.totalElements);
      setTotalPages(Math.max(1, normalized.totalPages));
      setPage(normalized.pageNumber);

      setSelectedId((prev) => {
        if (
          preferredSelectId &&
          normalized.items.some((doc) => doc.id === preferredSelectId)
        ) {
          return preferredSelectId;
        }
        if (prev && normalized.items.some((doc) => doc.id === prev)) {
          return prev;
        }
        return normalized.items[0]?.id ?? null;
      });
    },
    []
  );

  const loadDocuments = useCallback(
    async (targetPage = page, preferredSelectId?: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/pdf?page=${targetPage}&size=12`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || `Failed to load PDFs (${res.status})`);
        }
        applyPageData(data as SpringPageResponse<PdfDocument>, preferredSelectId);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to reach PDF backend"
        );
      } finally {
        setLoading(false);
      }
    },
    [applyPageData, page]
  );

  useEffect(() => {
    let cancelled = false;

    const initLoad = async () => {
      try {
        const res = await fetch("/api/pdf?page=0&size=12", {
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          throw new Error(data?.message || `Failed to load PDFs (${res.status})`);
        }
        applyPageData(data as SpringPageResponse<PdfDocument>);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to reach PDF backend"
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void initLoad();
    return () => {
      cancelled = true;
    };
  }, [applyPageData]);

  const selectedDoc = documents.find((d) => d.id === selectedId) ?? null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;

    setGenerating(true);
    setGenerateError(null);
    try {
      const res = await fetch("/api/pdf/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: titleInput.trim() || undefined,
          text: textInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `Generation failed (${res.status})`);
      }

      const created = data as PdfDocument;
      setShowGenerateModal(false);
      setTitleInput("");
      setTextInput("");
      await loadDocuments(0, created.id);
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : "Failed to generate PDF"
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      const res = await fetch(`/api/pdf/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.message || `Delete failed (${res.status})`);
      }
      await loadDocuments(page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete PDF");
    } finally {
      setDeletingId(null);
    }
  };

  const openSignDialog = () => {
    setSignError(null);
    setSignPin("");
    setShowSignModal(true);
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc) return;

    setSigning(true);
    setSignError(null);
    try {
      const res = await fetch(
        `/api/pdf/${encodeURIComponent(selectedDoc.id)}/sign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keyId: activeToken ? activeToken.id : null,
            pin: activeToken?.parsed.requiresPin ? signPin : null,
            reason: signReason.trim() || undefined,
            location: signLocation.trim() || undefined,
            signerName: !activeToken ? fallbackSigner.trim() || undefined : undefined,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `Signing failed (${res.status})`);
      }

      const updated = data as PdfDocument;
      setShowSignModal(false);
      setSignPin("");
      await loadDocuments(page, updated.id);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : "Failed to sign PDF");
    } finally {
      setSigning(false);
    }
  };

  const handleVerify = async () => {
    if (!selectedDoc) return;
    setVerifying(true);
    setVerifyError(null);
    setVerification(null);

    try {
      const res = await fetch(
        `/api/pdf/${encodeURIComponent(selectedDoc.id)}/verify`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || `Verification failed (${res.status})`);
      }
      setVerification(data as PdfVerificationResponse);
    } catch (err) {
      setVerifyError(
        err instanceof Error ? err.message : "Failed to verify PDF signatures"
      );
    } finally {
      setVerifying(false);
    }
  };

  const isSigned = selectedDoc?.status === "SIGNED";
  const previewVersion = selectedDoc
    ? encodeURIComponent(selectedDoc.signedAt ?? selectedDoc.createdAt)
    : "0";

  return (
    <div className="card-body p-4 md:p-5 flex flex-col gap-3 h-full min-h-0">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-content/10 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold tracking-tight">
              Document Signing Workspace
            </h1>
            <span className="badge badge-xs badge-soft badge-neutral tabular-nums">
              {totalElements} {totalElements === 1 ? "PDF" : "PDFs"}
            </span>
          </div>
          <p className="text-xs text-base-content/60 truncate">
            Generate A4 PDFs, seal PKCS#7 digital signatures, and verify stored documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`badge badge-sm badge-soft ${
              activeToken ? "badge-success" : "badge-warning"
            }`}
          >
            {activeToken
              ? `Key Ready · ${activeToken.parsed.algorithm}`
              : "No Key Mounted"}
          </span>

          <button
            type="button"
            onClick={() => void loadDocuments(page)}
            disabled={loading}
            className="btn btn-xs sm:btn-sm btn-soft"
            title="Refresh document list"
          >
            {loading ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              "Refresh"
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setGenerateError(null);
              setShowGenerateModal(true);
            }}
            className="btn btn-xs sm:btn-sm btn-primary"
          >
            + Generate PDF
          </button>
        </div>
      </div>

      {/* Main Split View: Document List + PDF Preview */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Pane: Generated PDFs List */}
        <div className="lg:col-span-4 flex flex-col min-h-0 rounded-box bg-base-200/70 border border-base-content/10 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-base-content/10 bg-base-200 shrink-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-base-content/60">
              Stored Documents
            </span>
            {totalPages > 1 && (
              <div className="join">
                <button
                  type="button"
                  disabled={page <= 0 || loading}
                  onClick={() => void loadDocuments(page - 1)}
                  className="btn btn-xs btn-ghost join-item"
                >
                  ‹
                </button>
                <span className="btn btn-xs btn-ghost join-item no-animation tabular-nums">
                  {page + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages - 1 || loading}
                  onClick={() => void loadDocuments(page + 1)}
                  className="btn btn-xs btn-ghost join-item"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1.5 min-h-0">
            {error && (
              <div className="alert alert-error alert-soft text-xs py-2 px-3">
                <span className="truncate">{error}</span>
                <button
                  type="button"
                  onClick={() => void loadDocuments(page)}
                  className="btn btn-xs btn-ghost"
                >
                  Retry
                </button>
              </div>
            )}

            {loading && documents.length === 0 ? (
              <div className="flex flex-col gap-2 p-1">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="skeleton h-14 w-full rounded-box opacity-60"
                  />
                ))}
              </div>
            ) : documents.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 gap-2 text-base-content/60">
                <p className="text-xs font-medium">No generated PDFs yet</p>
                <p className="text-[11px] opacity-75">
                  Create an A4 document to store it in MinIO and preview it here.
                </p>
                <button
                  type="button"
                  onClick={() => setShowGenerateModal(true)}
                  className="btn btn-xs btn-primary btn-soft mt-1"
                >
                  Create First PDF
                </button>
              </div>
            ) : (
              documents.map((doc) => {
                const isSelected = doc.id === selectedId;
                const docSigned = doc.status === "SIGNED";
                return (
                  <div
                    key={doc.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId(doc.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedId(doc.id);
                      }
                    }}
                    className={`group flex items-start justify-between gap-2 rounded-box px-3 py-2.5 cursor-pointer border transition-colors ${
                      isSelected
                        ? "bg-primary/12 border-primary/40 text-base-content"
                        : "bg-base-100/70 border-base-content/5 hover:bg-base-100 hover:border-base-content/15"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`mt-0.5 w-7 h-7 rounded-md flex items-center justify-center shrink-0 text-[10px] font-bold ${
                          isSelected
                            ? "bg-primary text-primary-content"
                            : "bg-base-300 text-base-content/70"
                        }`}
                      >
                        PDF
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold truncate">
                            {doc.title}
                          </span>
                          <span
                            className={`badge badge-xs badge-soft shrink-0 ${
                              docSigned ? "badge-success" : "badge-info"
                            }`}
                          >
                            {docSigned ? "Signed" : "Draft"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-base-content/60 tabular-nums mt-0.5">
                          <span>{doc.pageFormat}</span>
                          <span>·</span>
                          <span>{formatBytes(doc.fileSize)}</span>
                          <span>·</span>
                          <span>{formatTimestamp(doc.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => void handleDelete(doc.id, e)}
                      disabled={deletingId === doc.id}
                      className="btn btn-ghost btn-xs btn-square opacity-60 group-hover:opacity-100 hover:text-error shrink-0"
                      title="Delete PDF"
                      aria-label={`Delete ${doc.title}`}
                    >
                      {deletingId === doc.id ? (
                        <span className="loading loading-spinner loading-xs" />
                      ) : (
                        "✕"
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: PDF Preview Canvas */}
        <div className="lg:col-span-8 flex flex-col min-h-0 rounded-box bg-base-200/70 border border-base-content/10 overflow-hidden">
          {selectedDoc ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b border-base-content/10 bg-base-200 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold truncate max-w-44 sm:max-w-xs">
                    {selectedDoc.title}
                  </span>
                  <span className="badge badge-xs badge-ghost tabular-nums">
                    {selectedDoc.pageFormat} · {formatBytes(selectedDoc.fileSize)}
                  </span>
                  <span
                    className={`badge badge-xs badge-soft ${
                      isSigned ? "badge-success" : "badge-info"
                    }`}
                  >
                    {isSigned ? "Signed PDF" : "Unsigned Draft"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={openSignDialog}
                    className="btn btn-xs btn-success"
                  >
                    {isSigned ? "Add Signature" : "Sign PDF"}
                  </button>
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => void handleVerify()}
                    className="btn btn-xs btn-soft btn-info"
                  >
                    {verifying ? (
                      <span className="loading loading-spinner loading-xs" />
                    ) : (
                      "Verify"
                    )}
                  </button>
                  <a
                    href={`/api/pdf/${encodeURIComponent(selectedDoc.id)}/preview?v=${previewVersion}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-xs btn-soft"
                  >
                    Open Tab
                  </a>
                  <a
                    href={`/api/pdf/${encodeURIComponent(selectedDoc.id)}/preview?download=1&v=${previewVersion}`}
                    download={`${selectedDoc.title || selectedDoc.id}.pdf`}
                    className="btn btn-xs btn-primary btn-soft"
                  >
                    Download
                  </a>
                </div>
              </div>

              <div className="flex-1 min-h-0 bg-base-300 relative">
                <iframe
                  key={`${selectedDoc.id}-${selectedDoc.signedAt ?? "draft"}`}
                  src={`/api/pdf/${encodeURIComponent(selectedDoc.id)}/preview?v=${previewVersion}#toolbar=1&navpanes=0`}
                  title={`Preview of ${selectedDoc.title}`}
                  className="w-full h-full border-0"
                />
              </div>

              {/* Compact Lifecycle Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-t border-base-content/10 bg-base-200 text-[11px] text-base-content/65 shrink-0">
                <div className="flex flex-wrap items-center gap-2 truncate tabular-nums">
                  <span className="text-success font-medium">● Stored</span>
                  <span>→</span>
                  <span
                    className={
                      activeToken ? "text-success font-medium" : "text-warning"
                    }
                  >
                    {activeToken
                      ? `● Key Mounted (${activeToken.fileName})`
                      : "○ Mount Key in Dock"}
                  </span>
                  <span>→</span>
                  <span
                    className={isSigned ? "text-success font-medium" : "opacity-75"}
                  >
                    {isSigned
                      ? `● Sealed (${selectedDoc.signatureFingerprint?.slice(0, 18) ?? "PKCS#7"}…)`
                      : "○ Ready to Sign"}
                  </span>
                </div>
                <span className="tabular-nums opacity-60 hidden sm:inline">
                  ID: {selectedDoc.id.slice(0, 8)}…
                </span>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-2.5">
              <div className="w-11 h-11 rounded-box bg-base-300 border border-base-content/10 flex items-center justify-center text-base-content/60">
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
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <path d="M14 2v6h6" />
                  <path d="M9 13h6" />
                  <path d="M9 17h3" />
                </svg>
              </div>
              <h2 className="text-sm font-semibold">Select a PDF to Preview</h2>
              <p className="text-xs text-base-content/60 max-w-sm">
                Choose a generated document from the left list or generate a new A4 PDF to inspect, sign, and verify it.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Generate PDF Modal */}
      {showGenerateModal && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-lg bg-base-100 border border-base-content/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-base-content/10">
              <div>
                <h3 className="text-base font-semibold">Generate New A4 PDF</h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  Renders text via OpenPDF, uploads to MinIO, and indexes in PostgreSQL.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGenerateModal(false)}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Close generate modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGenerate} className="mt-4 flex flex-col gap-3">
              {generateError && (
                <div className="alert alert-error alert-soft text-xs py-2">
                  <span>{generateError}</span>
                </div>
              )}

              <fieldset className="fieldset">
                <legend className="fieldset-legend text-xs">Document Title</legend>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="e.g. Service Agreement 2026"
                  className="input input-sm input-bordered w-full select-text"
                />
              </fieldset>

              <fieldset className="fieldset">
                <div className="flex items-center justify-between">
                  <legend className="fieldset-legend text-xs">Body Content</legend>
                  <button
                    type="button"
                    onClick={() => {
                      if (!titleInput.trim()) {
                        setTitleInput("Auth-PDF Sample Agreement");
                      }
                      setTextInput(SAMPLE_BODY);
                    }}
                    className="btn btn-xs btn-ghost text-primary"
                  >
                    Fill Sample
                  </button>
                </div>
                <textarea
                  required
                  rows={6}
                  maxLength={20000}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Enter text content to render into the A4 document..."
                  className="textarea textarea-bordered w-full text-xs leading-relaxed select-text"
                />
              </fieldset>

              <div className="modal-action mt-1">
                <button
                  type="button"
                  onClick={() => setShowGenerateModal(false)}
                  className="btn btn-sm btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generating || !textInput.trim()}
                  className="btn btn-sm btn-primary"
                >
                  {generating ? (
                    <>
                      <span className="loading loading-spinner loading-xs" />
                      Generating...
                    </>
                  ) : (
                    "Generate & Preview"
                  )}
                </button>
              </div>
            </form>
          </div>
          <div
            className="modal-backdrop"
            onClick={() => setShowGenerateModal(false)}
          />
        </dialog>
      )}

      {/* Sign PDF Modal */}
      {showSignModal && selectedDoc && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-md bg-base-100 border border-base-content/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-base-content/10">
              <div>
                <h3 className="text-base font-semibold">Sign &amp; Seal PDF</h3>
                <p className="text-xs text-base-content/60 mt-0.5 truncate max-w-xs">
                  {selectedDoc.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSignModal(false)}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Close sign modal"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSignSubmit} className="mt-4 flex flex-col gap-3">
              {signError && (
                <div className="alert alert-error alert-soft text-xs py-2">
                  <span>{signError}</span>
                </div>
              )}

              <div className="rounded-box bg-base-200 border border-base-content/10 px-3 py-2.5 text-xs">
                {activeToken ? (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-success">
                        Using Mounted Key
                      </span>
                      <span className="badge badge-xs badge-soft badge-success">
                        {activeToken.parsed.algorithm}
                      </span>
                    </div>
                    <div className="text-base-content/75 truncate">
                      {activeToken.parsed.subject}
                    </div>
                    <div className="text-[11px] text-base-content/55 tabular-nums truncate">
                      {activeToken.fingerprint}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="text-warning font-medium">
                      No key mounted in dock — backend will auto-provision a key:
                    </div>
                    <input
                      type="text"
                      value={fallbackSigner}
                      onChange={(e) => setFallbackSigner(e.target.value)}
                      placeholder="Signer Common Name"
                      className="input input-xs input-bordered w-full select-text"
                    />
                  </div>
                )}
              </div>

              {activeToken?.parsed.requiresPin && (
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Keystore PIN</legend>
                  <input
                    type="password"
                    required
                    value={signPin}
                    onChange={(e) => setSignPin(e.target.value)}
                    placeholder="Enter token PIN (default: 123456)"
                    className="input input-sm input-bordered w-full tabular-nums select-text"
                  />
                </fieldset>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Reason</legend>
                  <input
                    type="text"
                    value={signReason}
                    onChange={(e) => setSignReason(e.target.value)}
                    className="input input-sm input-bordered w-full select-text"
                  />
                </fieldset>
                <fieldset className="fieldset">
                  <legend className="fieldset-legend text-xs">Location</legend>
                  <input
                    type="text"
                    value={signLocation}
                    onChange={(e) => setSignLocation(e.target.value)}
                    className="input input-sm input-bordered w-full select-text"
                  />
                </fieldset>
              </div>

              <div className="modal-action mt-1">
                <button
                  type="button"
                  onClick={() => setShowSignModal(false)}
                  className="btn btn-sm btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={signing}
                  className="btn btn-sm btn-success"
                >
                  {signing ? (
                    <>
                      <span className="loading loading-spinner loading-xs" />
                      Signing...
                    </>
                  ) : (
                    "Apply Signature"
                  )}
                </button>
              </div>
            </form>
          </div>
          <div
            className="modal-backdrop"
            onClick={() => setShowSignModal(false)}
          />
        </dialog>
      )}

      {/* Verify Signatures Modal */}
      {(verification || verifyError) && (
        <dialog className="modal modal-open">
          <div className="modal-box max-w-xl bg-base-100 border border-base-content/10">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-base-content/10">
              <div>
                <h3 className="text-base font-semibold">
                  PKCS#7 Signature Verification
                </h3>
                <p className="text-xs text-base-content/60 mt-0.5">
                  {selectedDoc?.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVerification(null);
                  setVerifyError(null);
                }}
                className="btn btn-ghost btn-xs btn-circle"
                aria-label="Close verification modal"
              >
                ✕
              </button>
            </div>

            {verifyError ? (
              <div className="alert alert-error alert-soft text-xs mt-4">
                <span>{verifyError}</span>
              </div>
            ) : verification ? (
              <div className="mt-4 flex flex-col gap-3">
                <div className="flex items-center justify-between rounded-box bg-base-200 border border-base-content/10 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`badge badge-sm badge-soft ${
                        verification.valid
                          ? "badge-success"
                          : verification.signed
                          ? "badge-error"
                          : "badge-warning"
                      }`}
                    >
                      {verification.valid
                        ? "Valid Signature"
                        : verification.signed
                        ? "Invalid / Modified"
                        : "Unsigned PDF"}
                    </span>
                    <span className="text-xs text-base-content/70 tabular-nums">
                      {verification.signatureCount}{" "}
                      {verification.signatureCount === 1
                        ? "signature"
                        : "signatures"}{" "}
                      found
                    </span>
                  </div>
                </div>

                {verification.signatures.map((sig) => (
                  <div
                    key={sig.fieldName}
                    className="rounded-box bg-base-200 border border-base-content/10 p-3 text-xs flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{sig.fieldName}</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`badge badge-xs badge-soft ${
                            sig.integrityValid ? "badge-success" : "badge-error"
                          }`}
                        >
                          {sig.integrityValid ? "Digest OK" : "Digest Failed"}
                        </span>
                        <span
                          className={`badge badge-xs badge-soft ${
                            sig.coversWholeDocument
                              ? "badge-success"
                              : "badge-warning"
                          }`}
                        >
                          {sig.coversWholeDocument
                            ? "Whole Doc"
                            : "Partial / Incremental"}
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-base-content/60">Subject:</span>
                      <span className="text-right font-medium">{sig.subject}</span>
                    </div>
                    {sig.fingerprint && (
                      <div className="flex justify-between gap-2">
                        <span className="text-base-content/60">Fingerprint:</span>
                        <span className="text-right tabular-nums break-all">
                          {sig.fingerprint}
                        </span>
                      </div>
                    )}
                    {sig.reason && (
                      <div className="flex justify-between gap-2">
                        <span className="text-base-content/60">Reason:</span>
                        <span className="text-right">{sig.reason}</span>
                      </div>
                    )}
                    {sig.signDate && (
                      <div className="flex justify-between gap-2">
                        <span className="text-base-content/60">Signed At:</span>
                        <span className="text-right tabular-nums">
                          {formatTimestamp(sig.signDate)}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : null}

            <div className="modal-action">
              <button
                type="button"
                onClick={() => {
                  setVerification(null);
                  setVerifyError(null);
                }}
                className="btn btn-sm btn-primary"
              >
                Close
              </button>
            </div>
          </div>
          <div
            className="modal-backdrop"
            onClick={() => {
              setVerification(null);
              setVerifyError(null);
            }}
          />
        </dialog>
      )}
    </div>
  );
}
