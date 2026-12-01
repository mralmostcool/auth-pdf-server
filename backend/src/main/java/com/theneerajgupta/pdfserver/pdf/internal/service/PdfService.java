package com.theneerajgupta.pdfserver.pdf.internal.service;

import com.theneerajgupta.pdfserver.pdf.dto.GeneratePdfRequest;
import com.theneerajgupta.pdfserver.pdf.dto.PdfDocumentResponse;
import com.theneerajgupta.pdfserver.pdf.dto.PdfStatusResponse;
import com.theneerajgupta.pdfserver.pdf.dto.SignPdfRequest;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.UUID;

public interface PdfService {
    PdfStatusResponse getStatus();
    PdfDocumentResponse createAndStorePdf(GeneratePdfRequest request);
    Resource getPdfResource(UUID id);
    Page<PdfDocumentResponse> getPdfDocuments(Pageable pageable);
    PdfDocumentResponse signPdf(UUID id, SignPdfRequest request);
    PdfVerificationResponse verifyPdf(UUID id);
    void deletePdf(UUID id);
}
