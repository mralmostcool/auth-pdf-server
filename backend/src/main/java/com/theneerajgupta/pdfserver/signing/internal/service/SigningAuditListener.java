package com.theneerajgupta.pdfserver.signing.internal.service;

import com.theneerajgupta.pdfserver.signing.PdfSignedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

@Component
class SigningAuditListener {

    private static final Logger log = LoggerFactory.getLogger(SigningAuditListener.class);

    @ApplicationModuleListener
    void onPdfSigned(PdfSignedEvent event) {
        log.info("PDF document {} signed by {} using key {} (fingerprint={}) at {}",
                event.documentId(),
                event.signerSubject(),
                event.signingKeyId(),
                event.signatureFingerprint(),
                event.signedAt());
    }
}
