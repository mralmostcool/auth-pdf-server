package com.theneerajgupta.pdfserver.pdf.internal.service;

import com.theneerajgupta.pdfserver.config.exception.ResourceNotFoundException;
import com.theneerajgupta.pdfserver.pdf.dto.GeneratePdfRequest;
import com.theneerajgupta.pdfserver.pdf.dto.PdfDocumentResponse;
import com.theneerajgupta.pdfserver.pdf.dto.PdfStatusResponse;
import com.theneerajgupta.pdfserver.pdf.dto.SignPdfRequest;
import com.theneerajgupta.pdfserver.pdf.internal.entity.PdfDocumentEntity;
import com.theneerajgupta.pdfserver.pdf.internal.repository.PdfDocumentRepository;
import com.theneerajgupta.pdfserver.signing.SigningService;
import com.theneerajgupta.pdfserver.signing.dto.PdfSigningCommand;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import com.theneerajgupta.pdfserver.signing.dto.SignedPdfOutput;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.UUID;

@Service
class PdfServiceImpl implements PdfService {

    private final OpenPdfGenerator pdfGenerator;
    private final MinioStorageService storageService;
    private final PdfDocumentRepository repository;
    private final SigningService signingService;

    public PdfServiceImpl(
            OpenPdfGenerator pdfGenerator,
            MinioStorageService storageService,
            PdfDocumentRepository repository,
            SigningService signingService) {
        this.pdfGenerator = pdfGenerator;
        this.storageService = storageService;
        this.repository = repository;
        this.signingService = signingService;
    }

    @Override
    public PdfStatusResponse getStatus() {
        return new PdfStatusResponse(
                "PDF modulith service active with MinIO datastore and cryptographic signing",
                "UP",
                Instant.now());
    }

    @Override
    @Transactional
    public PdfDocumentResponse createAndStorePdf(GeneratePdfRequest request) {
        UUID documentId = UUID.randomUUID();
        String title = request.title() != null && !request.title().isBlank()
                ? request.title()
                : "Untitled Document";

        byte[] pdfBytes = pdfGenerator.generateA4Document(title, request.text());
        String storageKey = "documents/" + documentId + ".pdf";
        String contentType = "application/pdf";

        storageService.uploadFile(storageKey, pdfBytes, contentType);

        PdfDocumentEntity entity = PdfDocumentEntity.builder()
                .id(documentId)
                .title(title)
                .storageKey(storageKey)
                .bucketName(storageService.getBucketName())
                .fileSize((long) pdfBytes.length)
                .contentType(contentType)
                .pageFormat("A4")
                .status("DRAFT")
                .createdAt(Instant.now())
                .build();

        repository.save(entity);
        return toResponse(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public Resource getPdfResource(UUID id) {
        PdfDocumentEntity entity = findDocumentOrThrow(id);
        InputStream stream = storageService.downloadFile(entity.getStorageKey());
        return new InputStreamResource(stream);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<PdfDocumentResponse> getPdfDocuments(Pageable pageable) {
        return repository.findAll(pageable).map(this::toResponse);
    }

    @Override
    @Transactional
    public PdfDocumentResponse signPdf(UUID id, SignPdfRequest request) {
        PdfDocumentEntity entity = findDocumentOrThrow(id);
        byte[] currentBytes = readStoredBytes(entity.getStorageKey());

        SignPdfRequest safeRequest = request != null
                ? request
                : new SignPdfRequest(null, null, null, null, null);

        SignedPdfOutput signed = signingService.signPdf(new PdfSigningCommand(
                entity.getId(),
                currentBytes,
                safeRequest.keyId(),
                safeRequest.pin(),
                safeRequest.reason(),
                safeRequest.location(),
                safeRequest.signerName()
        ));

        String previousStorageKey = entity.getStorageKey();
        String signedStorageKey = "documents/" + entity.getId() + "-signed.pdf";
        storageService.uploadFile(signedStorageKey, signed.signedPdfBytes(), entity.getContentType());

        if (!signedStorageKey.equals(previousStorageKey)) {
            storageService.deleteFile(previousStorageKey);
        }

        entity.setStorageKey(signedStorageKey);
        entity.setFileSize((long) signed.signedPdfBytes().length);
        entity.setStatus("SIGNED");
        entity.setSigningKeyId(signed.signingKeyId());
        entity.setSignerSubject(signed.signerSubject());
        entity.setSignatureFingerprint(signed.signatureFingerprint());
        entity.setSignedAt(signed.signedAt());

        repository.save(entity);
        return toResponse(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public PdfVerificationResponse verifyPdf(UUID id) {
        PdfDocumentEntity entity = findDocumentOrThrow(id);
        byte[] pdfBytes = readStoredBytes(entity.getStorageKey());
        return signingService.verifyPdf(id, pdfBytes);
    }

    @Override
    @Transactional
    public void deletePdf(UUID id) {
        PdfDocumentEntity entity = findDocumentOrThrow(id);
        storageService.deleteFile(entity.getStorageKey());
        repository.delete(entity);
    }

    private PdfDocumentEntity findDocumentOrThrow(UUID id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "PDF document not found with id: " + id));
    }

    private byte[] readStoredBytes(String storageKey) {
        try (InputStream stream = storageService.downloadFile(storageKey)) {
            return stream.readAllBytes();
        } catch (IOException e) {
            throw new RuntimeException("Failed to read PDF bytes from MinIO: " + e.getMessage(), e);
        }
    }

    private PdfDocumentResponse toResponse(PdfDocumentEntity entity) {
        return new PdfDocumentResponse(
                entity.getId(),
                entity.getTitle(),
                entity.getStorageKey(),
                entity.getBucketName(),
                entity.getFileSize(),
                entity.getContentType(),
                entity.getPageFormat(),
                entity.getStatus(),
                entity.getSigningKeyId(),
                entity.getSignerSubject(),
                entity.getSignatureFingerprint(),
                entity.getSignedAt(),
                storageService.getPresignedDownloadUrl(entity.getStorageKey(), 30),
                entity.getCreatedAt());
    }
}
