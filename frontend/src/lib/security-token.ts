export type KeyFormat = "PKCS12" | "PEM_BUNDLE" | "HARDWARE_TOKEN";
export type CryptoAlgorithm = "RSA-2048" | "RSA-4096" | "ECDSA-P256";

export interface KeyCustomizationOptions {
  format: KeyFormat;
  commonName: string;
  organization: string;
  country: string;
  validityYears: number;
  algorithm: CryptoAlgorithm;
  pinProtected: boolean;
  pinCode?: string;
  slotLabel?: string;
}

export interface SigningKeyRecord {
  id: string;
  alias: string;
  format: KeyFormat | string;
  algorithm: CryptoAlgorithm | string;
  subject: string;
  issuer: string;
  serialNumber: string;
  fingerprint: string;
  slotLabel: string;
  pinProtected: boolean;
  validUntil: string;
  createdAt: string;
}

export interface SigningKeyExport {
  id: string;
  fileName: string;
  mimeType: string;
  format: string;
  fingerprint: string;
  certificatePem: string;
  keystoreBase64: string;
}

export interface UnifiedSecurityToken {
  id: string;
  format: KeyFormat | string;
  fileName: string;
  mimeType: string;
  fingerprint: string;
  serialNumber: string;
  alias: string;
  rawPayload: string;
  keystoreBase64?: string;
  insertedAt: string;
  parsed: {
    certificatePem: string;
    algorithm: string;
    subject: string;
    issuer: string;
    validUntil: string;
    requiresPin: boolean;
    slotLabel: string;
  };
}

function buildFallbackFileName(key: SigningKeyRecord): {
  fileName: string;
  mimeType: string;
} {
  const slug =
    key.alias
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_")
      .replace(/_+/g, "_") || "signing_key";
  const shortId = key.id.slice(0, 8);

  if (key.format === "PEM_BUNDLE") {
    return {
      fileName: `${slug}_${shortId}.pem`,
      mimeType: "application/x-pem-file",
    };
  }
  if (key.format === "HARDWARE_TOKEN") {
    return {
      fileName: `${slug}_${shortId}.token`,
      mimeType: "application/json",
    };
  }
  return {
    fileName: `${slug}_${shortId}.p12`,
    mimeType: "application/x-pkcs12",
  };
}

export function formatRawPayload(
  key: SigningKeyRecord,
  exported?: SigningKeyExport | null
): string {
  if (!exported) {
    return `Loading cryptographic payload for ${key.id}...`;
  }
  if (key.format === "PEM_BUNDLE") {
    return exported.certificatePem;
  }
  if (key.format === "HARDWARE_TOKEN") {
    return JSON.stringify(
      {
        keyId: key.id,
        alias: key.alias,
        slot: key.slotLabel,
        serialNumber: key.serialNumber,
        algorithm: key.algorithm,
        fingerprint: key.fingerprint,
        subject: key.subject,
        issuer: key.issuer,
        pinProtected: key.pinProtected,
        validUntil: key.validUntil,
        certificatePem: exported.certificatePem,
      },
      null,
      2
    );
  }
  return `${exported.certificatePem}\n\n[PKCS12_BASE64]\n${exported.keystoreBase64}`;
}

export function mapBackendKeyToToken(
  key: SigningKeyRecord,
  exported?: SigningKeyExport | null
): UnifiedSecurityToken {
  const fallback = buildFallbackFileName(key);
  const validUntilDate = key.validUntil ? key.validUntil.split("T")[0] : "";

  return {
    id: key.id,
    format: key.format,
    fileName: exported?.fileName ?? fallback.fileName,
    mimeType: exported?.mimeType ?? fallback.mimeType,
    fingerprint: key.fingerprint,
    serialNumber: key.serialNumber,
    alias: key.alias,
    rawPayload: formatRawPayload(key, exported),
    keystoreBase64: exported?.keystoreBase64,
    insertedAt: new Date(key.createdAt).toLocaleTimeString(),
    parsed: {
      certificatePem: exported?.certificatePem ?? "",
      algorithm: key.algorithm,
      subject: key.subject,
      issuer: key.issuer,
      validUntil: validUntilDate,
      requiresPin: key.pinProtected,
      slotLabel: key.slotLabel,
    },
  };
}
