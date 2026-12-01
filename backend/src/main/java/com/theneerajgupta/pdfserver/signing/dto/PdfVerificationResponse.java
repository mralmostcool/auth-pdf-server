package com.theneerajgupta.pdfserver.signing.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record PdfVerificationResponse(
    UUID documentId,
    boolean signed,
    boolean valid,
    int signatureCount,
    List<SignatureDetail> signatures
) {
    public record SignatureDetail(
        String fieldName,
        String signerName,
        String subject,
        String fingerprint,
        String reason,
        String location,
        Instant signDate,
        boolean coversWholeDocument,
        boolean integrityValid
    ) {}
}
