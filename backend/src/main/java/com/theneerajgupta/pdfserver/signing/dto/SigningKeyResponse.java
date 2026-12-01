package com.theneerajgupta.pdfserver.signing.dto;

import java.time.Instant;
import java.util.UUID;

public record SigningKeyResponse(
    UUID id,
    String alias,
    String format,
    String algorithm,
    String subject,
    String issuer,
    String serialNumber,
    String fingerprint,
    String slotLabel,
    boolean pinProtected,
    Instant validUntil,
    Instant createdAt
) {}
