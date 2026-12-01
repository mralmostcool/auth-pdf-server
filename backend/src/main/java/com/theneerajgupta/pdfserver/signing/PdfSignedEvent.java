package com.theneerajgupta.pdfserver.signing;

import java.time.Instant;
import java.util.UUID;

public record PdfSignedEvent(
    UUID documentId,
    UUID signingKeyId,
    String signerSubject,
    String signatureFingerprint,
    Instant signedAt
) {}
