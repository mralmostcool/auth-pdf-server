export interface PdfDocument {
  id: string;
  title: string;
  storageKey: string;
  bucketName: string;
  fileSize: number;
  contentType: string;
  pageFormat: string;
  downloadUrl?: string | null;
  createdAt: string;
}

export interface PdfPageResponse {
  content: PdfDocument[];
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

export function normalizePdfPage(data: PdfPageResponse): {
  items: PdfDocument[];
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

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
