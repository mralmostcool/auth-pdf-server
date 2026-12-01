package com.theneerajgupta.pdfserver.signing.internal.service;

import com.theneerajgupta.pdfserver.pdf.internal.service.OpenPdfGenerator;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import com.theneerajgupta.pdfserver.signing.internal.service.X509KeyGenerator.GeneratedKeyMaterial;
import com.theneerajgupta.pdfserver.signing.internal.service.X509KeyGenerator.UnlockedKeyMaterial;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class OpenPdfSignerTest {

    private final X509KeyGenerator keyGenerator = new X509KeyGenerator();
    private final OpenPdfGenerator pdfGenerator = new OpenPdfGenerator();
    private final OpenPdfSigner pdfSigner = new OpenPdfSigner();

    @Test
    void signAndVerify_withRsa2048_succeeds() {
        char[] pin = "123456".toCharArray();
        GeneratedKeyMaterial material = keyGenerator.generate(
                "Neeraj Gupta", "Auth-PDF Security", "IN", "RSA-2048", 2, pin);
        UnlockedKeyMaterial unlocked = keyGenerator.unlockPkcs12(material.keystoreP12(), pin);

        byte[] draftPdf = pdfGenerator.generateA4Document("Test Contract", "Signed payload verification test.");
        byte[] signedPdf = pdfSigner.sign(
                draftPdf,
                unlocked.privateKey(),
                unlocked.certificateChain(),
                "Neeraj Gupta",
                "Approval",
                "New Delhi"
        );

        UUID docId = UUID.randomUUID();
        PdfVerificationResponse verification = pdfSigner.verify(docId, signedPdf);

        assertThat(verification.signed()).isTrue();
        assertThat(verification.valid()).isTrue();
        assertThat(verification.signatureCount()).isEqualTo(1);
        assertThat(verification.signatures().getFirst().integrityValid()).isTrue();
        assertThat(verification.signatures().getFirst().coversWholeDocument()).isTrue();
        assertThat(verification.signatures().getFirst().fingerprint()).isEqualTo(material.fingerprint());
    }

    @Test
    void signAndVerify_withEcdsaP256_succeeds() {
        char[] pin = "654321".toCharArray();
        GeneratedKeyMaterial material = keyGenerator.generate(
                "Alice Signer", "Auth-PDF Security", "IN", "ECDSA-P256", 1, pin);
        UnlockedKeyMaterial unlocked = keyGenerator.unlockPkcs12(material.keystoreP12(), pin);

        byte[] draftPdf = pdfGenerator.generateA4Document("ECDSA Doc", "Elliptic curve signing check.");
        byte[] signedPdf = pdfSigner.sign(
                draftPdf,
                unlocked.privateKey(),
                unlocked.certificateChain(),
                "Alice Signer",
                "Attestation",
                "Remote"
        );

        PdfVerificationResponse verification = pdfSigner.verify(UUID.randomUUID(), signedPdf);

        assertThat(verification.signed()).isTrue();
        assertThat(verification.valid()).isTrue();
        assertThat(verification.signatureCount()).isEqualTo(1);
    }

    @Test
    void verify_unsignedPdf_reportsUnsigned() {
        byte[] draftPdf = pdfGenerator.generateA4Document("Unsigned", "Plain document.");
        PdfVerificationResponse verification = pdfSigner.verify(UUID.randomUUID(), draftPdf);

        assertThat(verification.signed()).isFalse();
        assertThat(verification.valid()).isFalse();
        assertThat(verification.signatureCount()).isZero();
    }
}
