export type KeyFormat = "PKCS12" | "PEM_BUNDLE" | "HARDWARE_TOKEN";
export type CryptoAlgorithm = "RSA-2048" | "RSA-4096" | "ECDSA-P256" | "ED25519";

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

export interface UnifiedSecurityToken {
  id: string;
  format: KeyFormat;
  fileName: string;
  mimeType: string;
  fingerprint: string;
  serialNumber: string;
  alias: string;
  rawPayload: string;
  insertedAt: string;
  parsed: {
    certificatePem: string;
    algorithm: CryptoAlgorithm;
    subject: string;
    issuer: string;
    validUntil: string;
    requiresPin: boolean;
    pinCode?: string;
    slotLabel: string;
  };
}

function getRandomHex(length: number): string {
  const chars = "0123456789ABCDEF";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function getFingerprint(): string {
  const chunks: string[] = [];
  for (let i = 0; i < 8; i++) {
    chunks.push(getRandomHex(2).toLowerCase());
  }
  return `SHA256:${chunks.join(":")}`;
}

export function generateSecurityToken(
  options: Partial<KeyCustomizationOptions> = {}
): UnifiedSecurityToken {
  const format = options.format || "PKCS12";
  const commonName = options.commonName?.trim() || "Neeraj Gupta";
  const org = options.organization?.trim() || "Auth-PDF Security";
  const country = options.country?.trim() || "IN";
  const validityYears = Number(options.validityYears) || 2;
  const algorithm =
    options.algorithm || (format === "HARDWARE_TOKEN" ? "ED25519" : "RSA-2048");
  const pinProtected = options.pinProtected ?? true;
  const pinCode = options.pinCode?.trim() || "123456";
  const slotLabel = options.slotLabel?.trim() || "USB-SLOT-0";

  const tokenUid = getRandomHex(8);
  const serial = `SN-${getRandomHex(4)}-${getRandomHex(4)}`;
  const fingerprint = getFingerprint();
  const now = new Date();
  const expiry = new Date(
    now.getFullYear() + validityYears,
    now.getMonth(),
    now.getDate()
  )
    .toISOString()
    .split("T")[0];

  const sanitizedFileName =
    commonName.toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "identity";

  const certLines = [
    "MIIDazCCAlOgAwIBAgIJANbWqO7b198cMA0GCSqGSIb3DQEBCwUAMGExCzAJBgNV",
    `BAYTAk${country.substring(0, 2).toUpperCase()}MR0wGwYDVQQKDBR${btoa(org).substring(0, 16)}`,
    "MSAwHgYDVQQDDBdBdXRoLVBERiBSb290IENBIDIwMjYwHhcNMjYxMTMwMTIwMDAw",
    "WhcNMjgxMTMwMTIwMDAwWjBBMQswCQYDVQQGEwJJTjERMA8GA1UECAwISGFyeWFu",
    `YTEPMA0GA1UECgwGQXV0aFAxGTAXBgNVBAMMEC${btoa(commonName).substring(0, 16)}`,
    "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA3fJ49Q8w21oK...",
  ];
  const certPem = `-----BEGIN CERTIFICATE-----\n${certLines.join("\n")}\n-----END CERTIFICATE-----`;

  if (format === "PKCS12") {
    const rawFakeP12Base64 = `MIIKggIBAzCCCX8GCSqGSIb3DQEHAaCCCXAEgglsMIIJaDCCBw8GCSqGSIb3DQEHBqCCBwAwggP8...[PKCS12_BIN_CN=${commonName}_${tokenUid}]`;
    return {
      id: tokenUid,
      format,
      fileName: `${sanitizedFileName}_${tokenUid.toLowerCase()}.p12`,
      mimeType: "application/x-pkcs12",
      fingerprint,
      serialNumber: serial,
      alias: `${commonName} (${format})`,
      rawPayload: rawFakeP12Base64,
      insertedAt: now.toLocaleTimeString(),
      parsed: {
        certificatePem: certPem,
        algorithm,
        subject: `CN=${commonName}, O=${org}, C=${country}`,
        issuer: "CN=Auth-PDF Internal Root Authority, O=AuthPDF Corp",
        validUntil: expiry,
        requiresPin: pinProtected,
        pinCode: pinProtected ? pinCode : undefined,
        slotLabel,
      },
    };
  }

  if (format === "PEM_BUNDLE") {
    const pemPayload = `${certPem}\n\n-----BEGIN ENCRYPTED PRIVATE KEY-----\nMIIFDjBABgkqhkiG9w0BBQ0wMzAbBgkqhkiG9w0BBQwwDgQI3d8c8zF1+dACAicA\nMBQGCCqGSIb3DQMHBAhYkZ15bK38aASCBMipbM0c9jK...[ALGO=${algorithm}]\n-----END ENCRYPTED PRIVATE KEY-----`;
    return {
      id: tokenUid,
      format,
      fileName: `${sanitizedFileName}_${tokenUid.toLowerCase()}.pem`,
      mimeType: "application/x-pem-file",
      fingerprint,
      serialNumber: serial,
      alias: `${commonName} (${format})`,
      rawPayload: pemPayload,
      insertedAt: now.toLocaleTimeString(),
      parsed: {
        certificatePem: certPem,
        algorithm,
        subject: `CN=${commonName}, O=${org}, C=${country}`,
        issuer: "CN=Auth-PDF Internal Root Authority, O=AuthPDF Corp",
        validUntil: expiry,
        requiresPin: pinProtected,
        pinCode: pinProtected ? pinCode : undefined,
        slotLabel,
      },
    };
  }

  const hwJson = JSON.stringify(
    {
      device: "Simulated YubiKey 5 FIPS",
      protocol: "CTAP2.1 / WebAuthn / PKCS#11",
      slot: slotLabel,
      serialNumber: serial,
      aaguid: `fa2b99ac-0199-4d83-b98a-${tokenUid.toLowerCase()}`,
      identity: {
        commonName,
        organization: org,
        country,
      },
      cryptography: {
        algorithm,
        attestationCertificate: certPem,
        keyHandle: getRandomHex(32),
      },
      securityPolicy: {
        pinProtected,
        pinRetriesLeft: 3,
        userPresenceRequired: true,
        userVerification: pinProtected ? "required" : "discouraged",
      },
      createdAt: now.toISOString(),
      expiresAt: `${expiry}T23:59:59Z`,
    },
    null,
    2
  );

  return {
    id: tokenUid,
    format,
    fileName: `${sanitizedFileName}_token_${tokenUid.toLowerCase()}.token`,
    mimeType: "application/json",
    fingerprint,
    serialNumber: serial,
    alias: `${commonName} (${format})`,
    rawPayload: hwJson,
    insertedAt: now.toLocaleTimeString(),
    parsed: {
      certificatePem: certPem,
      algorithm,
      subject: `CN=${commonName}, O=${org}, C=${country}`,
      issuer: "CN=YubiKey Hardware Attestation CA, O=Yubico",
      validUntil: expiry,
      requiresPin: pinProtected,
      pinCode: pinProtected ? pinCode : undefined,
      slotLabel,
    },
  };
}
