package com.theneerajgupta.pdfserver.signing.dto;

import java.util.UUID;

public record SigningKeyExportResponse(
    UUID id,
    String fileName,
    String mimeType,
    String format,
    String fingerprint,
    String certificatePem,
    String keystoreBase64
) {}
