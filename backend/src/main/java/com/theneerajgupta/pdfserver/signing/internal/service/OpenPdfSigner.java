package com.theneerajgupta.pdfserver.signing.internal.service;

import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.AcroFields;
import com.lowagie.text.pdf.PdfDate;
import com.lowagie.text.pdf.PdfDictionary;
import com.lowagie.text.pdf.PdfName;
import com.lowagie.text.pdf.PdfPKCS7;
import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.PdfSignature;
import com.lowagie.text.pdf.PdfSignatureAppearance;
import com.lowagie.text.pdf.PdfStamper;
import com.lowagie.text.pdf.PdfString;
import com.theneerajgupta.pdfserver.config.exception.BadRequestException;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse.SignatureDetail;
import org.bouncycastle.cert.jcajce.JcaCertStore;
import org.bouncycastle.cms.CMSProcessableByteArray;
import org.bouncycastle.cms.CMSSignedData;
import org.bouncycastle.cms.CMSSignedDataGenerator;
import org.bouncycastle.cms.jcajce.JcaSignerInfoGeneratorBuilder;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.bouncycastle.operator.jcajce.JcaDigestCalculatorProviderBuilder;
import org.springframework.stereotype.Component;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Component
public class OpenPdfSigner {

    private static final int ESTIMATED_SIG_SIZE = 8192;
    private static final DateTimeFormatter STAMP_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss 'UTC'").withZone(ZoneOffset.UTC);

    public byte[] sign(
            byte[] pdfBytes,
            PrivateKey privateKey,
            Certificate[] chain,
            String signerDisplayName,
            String reason,
            String location) {

        try (PdfReader reader = new PdfReader(pdfBytes);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {

            boolean append = !reader.getAcroFields().getSignedFieldNames().isEmpty();
            PdfStamper stamper = PdfStamper.createSignature(reader, out, '\0', null, append);
            PdfSignatureAppearance appearance = stamper.getSignatureAppearance();

            String effectiveReason = (reason != null && !reason.isBlank())
                    ? reason
                    : "Digitally sealed via Auth-PDF";
            String effectiveLocation = (location != null && !location.isBlank())
                    ? location
                    : "Auth-PDF Server";

            Calendar signDate = Calendar.getInstance();
            appearance.setSignDate(signDate);
            appearance.setReason(effectiveReason);
            appearance.setLocation(effectiveLocation);

            String fieldName = "AuthPdfSig_" + UUID.randomUUID().toString().substring(0, 8);
            int targetPage = Math.max(1, reader.getNumberOfPages());
            appearance.setVisibleSignature(new Rectangle(340, 36, 559, 102), targetPage, fieldName);
            appearance.setLayer2Text(
                    "Digitally Signed by " + signerDisplayName + "\n" +
                    "Date: " + STAMP_TIME.format(Instant.now()) + "\n" +
                    "Reason: " + effectiveReason
            );

            PdfSignature cryptoDictionary = new PdfSignature(
                    PdfName.ADOBE_PPKLITE,
                    PdfName.ADBE_PKCS7_DETACHED
            );
            cryptoDictionary.setReason(effectiveReason);
            cryptoDictionary.setLocation(effectiveLocation);
            cryptoDictionary.setName(signerDisplayName);
            cryptoDictionary.setDate(new PdfDate(signDate));
            appearance.setCryptoDictionary(cryptoDictionary);

            appearance.preClose(Map.of(PdfName.CONTENTS, ESTIMATED_SIG_SIZE * 2 + 2));

            byte[] rangeBytes;
            try (InputStream rangeStream = appearance.getRangeStream()) {
                rangeBytes = rangeStream.readAllBytes();
            }

            byte[] cmsSignature = buildDetachedCmsSignature(rangeBytes, privateKey, chain);
            if (cmsSignature.length > ESTIMATED_SIG_SIZE) {
                throw new BadRequestException("Signature payload exceeds reserved PDF /Contents allocation");
            }

            byte[] paddedSignature = new byte[ESTIMATED_SIG_SIZE];
            System.arraycopy(cmsSignature, 0, paddedSignature, 0, cmsSignature.length);

            PdfDictionary update = new PdfDictionary();
            update.put(PdfName.CONTENTS, new PdfString(paddedSignature).setHexWriting(true));
            appearance.close(update);

            return out.toByteArray();
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new BadRequestException("Failed to sign PDF document: " + e.getMessage());
        }
    }

    public PdfVerificationResponse verify(UUID documentId, byte[] pdfBytes) {
        try (PdfReader reader = new PdfReader(pdfBytes)) {
            AcroFields fields = reader.getAcroFields();
            List<String> signatureNames = fields.getSignedFieldNames();
            List<SignatureDetail> details = new ArrayList<>();

            for (String fieldName : signatureNames) {
                PdfPKCS7 pkcs7 = fields.verifySignature(fieldName);
                boolean integrityValid = pkcs7.verify();
                boolean coversWholeDoc = fields.signatureCoversWholeDocument(fieldName);
                X509Certificate cert = pkcs7.getSigningCertificate();

                String subject = cert != null ? cert.getSubjectX500Principal().getName() : "Unknown";
                String fingerprint = cert != null ? X509KeyGenerator.computeFingerprint(cert.getEncoded()) : null;
                Calendar signCal = pkcs7.getSignDate();
                Instant signDate = signCal != null ? signCal.toInstant() : null;

                details.add(new SignatureDetail(
                        fieldName,
                        pkcs7.getSignName(),
                        subject,
                        fingerprint,
                        pkcs7.getReason(),
                        pkcs7.getLocation(),
                        signDate,
                        coversWholeDoc,
                        integrityValid
                ));
            }

            boolean signed = !details.isEmpty();
            boolean allValid = signed && details.stream()
                    .allMatch(d -> d.integrityValid() && d.coversWholeDocument());

            return new PdfVerificationResponse(
                    documentId,
                    signed,
                    allValid,
                    details.size(),
                    details
            );
        } catch (Exception e) {
            throw new BadRequestException("Failed to verify PDF signatures: " + e.getMessage());
        }
    }

    private byte[] buildDetachedCmsSignature(
            byte[] contentBytes,
            PrivateKey privateKey,
            Certificate[] chain) throws Exception {

        String sigAlg = cmsSignatureAlgorithmFor(privateKey.getAlgorithm());
        CMSSignedDataGenerator generator = new CMSSignedDataGenerator();

        ContentSigner contentSigner = new JcaContentSignerBuilder(sigAlg)
                .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                .build(privateKey);

        X509Certificate signingCert = (X509Certificate) chain[0];
        generator.addSignerInfoGenerator(
                new JcaSignerInfoGeneratorBuilder(
                        new JcaDigestCalculatorProviderBuilder()
                                .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                                .build()
                ).build(contentSigner, signingCert)
        );
        generator.addCertificates(new JcaCertStore(Arrays.asList(chain)));

        CMSSignedData signedData = generator.generate(
                new CMSProcessableByteArray(contentBytes),
                false
        );
        return signedData.getEncoded();
    }

    private String cmsSignatureAlgorithmFor(String keyAlgorithm) {
        return switch (keyAlgorithm.toUpperCase()) {
            case "RSA" -> "SHA256withRSA";
            case "EC", "ECDSA" -> "SHA256withECDSA";
            default -> throw new BadRequestException(
                    "Algorithm " + keyAlgorithm + " is not supported for PDF PKCS#7 signatures; use RSA-2048, RSA-4096, or ECDSA-P256");
        };
    }
}
