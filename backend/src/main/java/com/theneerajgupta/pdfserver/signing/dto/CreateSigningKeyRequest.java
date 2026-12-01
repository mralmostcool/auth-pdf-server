package com.theneerajgupta.pdfserver.signing.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSigningKeyRequest(
    @NotBlank(message = "Common Name is required")
    @Size(max = 120)
    String commonName,

    @Size(max = 120)
    String organization,

    @Size(min = 2, max = 2)
    String country,

    String format,
    String algorithm,

    @Min(1)
    @Max(10)
    Integer validityYears,

    Boolean pinProtected,
    String pinCode,
    String slotLabel
) {}
