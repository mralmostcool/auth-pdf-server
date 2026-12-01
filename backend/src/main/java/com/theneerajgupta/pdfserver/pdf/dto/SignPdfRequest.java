package com.theneerajgupta.pdfserver.pdf.dto;

import java.util.UUID;

public record SignPdfRequest(
    UUID keyId,
    String pin,
    String reason,
    String location,
    String signerName
) {}
