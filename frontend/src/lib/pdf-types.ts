export interface PdfDocument {
  id: string;
  title: string;
  storageKey: string;
  bucketName: string;
  fileSize: number;
  contentType: string;
  pageFormat: string;
  status?: "DRAFT" | "SIGNED" | string;
  signingKeyId?: string | null;
  signerSubject?: string | null;
  signatureFingerprint?: string | null;
  signedAt?: string | null;
  downloadUrl?: string | null;
  createdAt: string;
}

export interface SignatureDetail {
  fieldName: string;
  signerName: string | null;
  subject: string;
  fingerprint: string | null;
  reason: string | null;
  location: string | null;
  signDate: string | null;
  coversWholeDocument: boolean;
  integrityValid: boolean;
}

export interface PdfVerificationResponse {
  documentId: string;
  signed: boolean;
  valid: boolean;
  signatureCount: number;
  signatures: SignatureDetail[];
}

export interface SpringPageResponse<T> {
  content: T[];
  totalElements?: number;
  totalPages?: number;
  number?: number;
  size?: number;
  page?: {
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
  };
}

export function normalizeSpringPage<T>(data: SpringPageResponse<T>): {
  items: T[];
  totalElements: number;
  totalPages: number;
  pageNumber: number;
} {
  const items = Array.isArray(data.content) ? data.content : [];
  const totalElements =
    data.page?.totalElements ?? data.totalElements ?? items.length;
  const totalPages = data.page?.totalPages ?? data.totalPages ?? 1;
  const pageNumber = data.page?.number ?? data.number ?? 0;

  return { items, totalElements, totalPages, pageNumber };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function formatTimestamp(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
