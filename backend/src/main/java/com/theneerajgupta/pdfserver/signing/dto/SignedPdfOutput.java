package com.theneerajgupta.pdfserver.signing.dto;

import java.time.Instant;
import java.util.UUID;

public record SignedPdfOutput(
    byte[] signedPdfBytes,
    UUID signingKeyId,
    String signerSubject,
    String signatureFingerprint,
    Instant signedAt
) {}
