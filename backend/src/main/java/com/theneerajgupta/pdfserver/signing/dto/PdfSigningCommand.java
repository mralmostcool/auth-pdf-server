package com.theneerajgupta.pdfserver.signing.dto;

import java.util.UUID;

public record PdfSigningCommand(
    UUID documentId,
    byte[] pdfBytes,
    UUID keyId,
    String pin,
    String reason,
    String location,
    String fallbackSignerName
) {}
