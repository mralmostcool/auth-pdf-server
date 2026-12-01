package com.theneerajgupta.pdfserver.signing;

import com.theneerajgupta.pdfserver.signing.dto.CreateSigningKeyRequest;
import com.theneerajgupta.pdfserver.signing.dto.PdfSigningCommand;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import com.theneerajgupta.pdfserver.signing.dto.SignedPdfOutput;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyExportResponse;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface SigningService {
    SigningKeyResponse createKey(CreateSigningKeyRequest request);
    Page<SigningKeyResponse> listKeys(Pageable pageable);
    SigningKeyResponse getKey(UUID keyId);
    SigningKeyExportResponse exportKey(UUID keyId);
    void deleteKey(UUID keyId);
    SignedPdfOutput signPdf(PdfSigningCommand command);
    PdfVerificationResponse verifyPdf(UUID documentId, byte[] pdfBytes);
}
