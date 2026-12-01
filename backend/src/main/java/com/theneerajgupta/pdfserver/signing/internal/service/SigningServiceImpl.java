package com.theneerajgupta.pdfserver.signing.internal.service;

import com.theneerajgupta.pdfserver.config.exception.BadRequestException;
import com.theneerajgupta.pdfserver.config.exception.ResourceNotFoundException;
import com.theneerajgupta.pdfserver.signing.PdfSignedEvent;
import com.theneerajgupta.pdfserver.signing.SigningService;
import com.theneerajgupta.pdfserver.signing.dto.CreateSigningKeyRequest;
import com.theneerajgupta.pdfserver.signing.dto.PdfSigningCommand;
import com.theneerajgupta.pdfserver.signing.dto.PdfVerificationResponse;
import com.theneerajgupta.pdfserver.signing.dto.SignedPdfOutput;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyExportResponse;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyResponse;
import com.theneerajgupta.pdfserver.signing.internal.entity.SigningKeyEntity;
import com.theneerajgupta.pdfserver.signing.internal.repository.SigningKeyRepository;
import com.theneerajgupta.pdfserver.signing.internal.service.X509KeyGenerator.GeneratedKeyMaterial;
import com.theneerajgupta.pdfserver.signing.internal.service.X509KeyGenerator.UnlockedKeyMaterial;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;

@Service
class SigningServiceImpl implements SigningService {

    private static final String UNLOCKED_STORE_SECRET = "auth-pdf-unlocked-slot";

    private final SigningKeyRepository keyRepository;
    private final X509KeyGenerator keyGenerator;
    private final OpenPdfSigner pdfSigner;
    private final ApplicationEventPublisher eventPublisher;

    SigningServiceImpl(
            SigningKeyRepository keyRepository,
            X509KeyGenerator keyGenerator,
            OpenPdfSigner pdfSigner,
            ApplicationEventPublisher eventPublisher) {
        this.keyRepository = keyRepository;
        this.keyGenerator = keyGenerator;
        this.pdfSigner = pdfSigner;
        this.eventPublisher = eventPublisher;
    }

    @Override
    @Transactional
    public SigningKeyResponse createKey(CreateSigningKeyRequest request) {
        String commonName = request.commonName().trim();
        String org = hasText(request.organization()) ? request.organization().trim() : "Auth-PDF Security";
        String country = hasText(request.country()) ? request.country().trim().toUpperCase(Locale.ROOT) : "IN";
        String format = hasText(request.format()) ? request.format().trim().toUpperCase(Locale.ROOT) : "PKCS12";
        String algorithm = hasText(request.algorithm()) ? request.algorithm().trim().toUpperCase(Locale.ROOT) : "RSA-2048";
        int validityYears = request.validityYears() != null ? request.validityYears() : 2;
        boolean pinProtected = request.pinProtected() == null || request.pinProtected();
        String slotLabel = hasText(request.slotLabel()) ? request.slotLabel().trim() : "USB-SLOT-0";

        String effectivePin = pinProtected
                ? (hasText(request.pinCode()) ? request.pinCode().trim() : "123456")
                : UNLOCKED_STORE_SECRET;

        GeneratedKeyMaterial generated = keyGenerator.generate(
                commonName,
                org,
                country,
                algorithm,
                validityYears,
                effectivePin.toCharArray()
        );

        UUID keyId = UUID.randomUUID();
        SigningKeyEntity entity = SigningKeyEntity.builder()
                .id(keyId)
                .alias(commonName + " (" + format + ")")
                .format(format)
                .algorithm(generated.algorithm())
                .subject(generated.subject())
                .issuer(generated.issuer())
                .serialNumber(generated.serialNumber())
                .fingerprint(generated.fingerprint())
                .slotLabel(slotLabel)
                .pinProtected(pinProtected)
                .pinHash(pinProtected ? X509KeyGenerator.sha256Hex(effectivePin) : null)
                .keystoreP12(generated.keystoreP12())
                .certificatePem(generated.certificatePem())
                .validUntil(generated.validUntil())
                .createdAt(Instant.now())
                .build();

        keyRepository.save(entity);
        return toResponse(entity);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<SigningKeyResponse> listKeys(Pageable pageable) {
        return keyRepository.findAll(pageable).map(this::toResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public SigningKeyResponse getKey(UUID keyId) {
        return toResponse(findKeyOrThrow(keyId));
    }

    @Override
    @Transactional(readOnly = true)
    public SigningKeyExportResponse exportKey(UUID keyId) {
        SigningKeyEntity entity = findKeyOrThrow(keyId);
        String ext = switch (entity.getFormat()) {
            case "PEM_BUNDLE" -> ".pem";
            case "HARDWARE_TOKEN" -> ".token";
            default -> ".p12";
        };
        String mime = switch (entity.getFormat()) {
            case "PEM_BUNDLE" -> "application/x-pem-file";
            case "HARDWARE_TOKEN" -> "application/json";
            default -> "application/x-pkcs12";
        };
        String slug = entity.getAlias().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9_-]", "_");
        return new SigningKeyExportResponse(
                entity.getId(),
                slug + "_" + entity.getId().toString().substring(0, 8) + ext,
                mime,
                entity.getFormat(),
                entity.getFingerprint(),
                entity.getCertificatePem(),
                Base64.getEncoder().encodeToString(entity.getKeystoreP12())
        );
    }

    @Override
    @Transactional
    public void deleteKey(UUID keyId) {
        SigningKeyEntity entity = findKeyOrThrow(keyId);
        keyRepository.delete(entity);
    }

    @Override
    @Transactional
    public SignedPdfOutput signPdf(PdfSigningCommand command) {
        SigningKeyEntity keyEntity = resolveSigningKey(command);
        char[] password = resolveAndVerifyKeyPassword(keyEntity, command.pin());
        UnlockedKeyMaterial unlocked = keyGenerator.unlockPkcs12(keyEntity.getKeystoreP12(), password);

        String displayName = extractCommonName(keyEntity.getSubject());
        byte[] signedBytes = pdfSigner.sign(
                command.pdfBytes(),
                unlocked.privateKey(),
                unlocked.certificateChain(),
                displayName,
                command.reason(),
                command.location()
        );

        Instant signedAt = Instant.now();
        eventPublisher.publishEvent(new PdfSignedEvent(
                command.documentId(),
                keyEntity.getId(),
                keyEntity.getSubject(),
                keyEntity.getFingerprint(),
                signedAt
        ));

        return new SignedPdfOutput(
                signedBytes,
                keyEntity.getId(),
                keyEntity.getSubject(),
                keyEntity.getFingerprint(),
                signedAt
        );
    }

    @Override
    public PdfVerificationResponse verifyPdf(UUID documentId, byte[] pdfBytes) {
        return pdfSigner.verify(documentId, pdfBytes);
    }

    private SigningKeyEntity resolveSigningKey(PdfSigningCommand command) {
        if (command.keyId() != null) {
            return findKeyOrThrow(command.keyId());
        }
        String fallbackName = hasText(command.fallbackSignerName())
                ? command.fallbackSignerName().trim()
                : "Auth-PDF System Signer";
        CreateSigningKeyRequest autoRequest = new CreateSigningKeyRequest(
                fallbackName,
                "Auth-PDF Security",
                "IN",
                "PKCS12",
                "RSA-2048",
                2,
                false,
                null,
                "AUTO-SLOT"
        );
        SigningKeyResponse created = createKey(autoRequest);
        return findKeyOrThrow(created.id());
    }

    private char[] resolveAndVerifyKeyPassword(SigningKeyEntity entity, String providedPin) {
        if (!entity.isPinProtected()) {
            return UNLOCKED_STORE_SECRET.toCharArray();
        }
        if (!hasText(providedPin)) {
            throw new BadRequestException("PIN is required to unlock this signing key");
        }
        String providedHash = X509KeyGenerator.sha256Hex(providedPin.trim());
        if (!providedHash.equals(entity.getPinHash())) {
            throw new BadRequestException("Invalid PIN for signing key");
        }
        return providedPin.trim().toCharArray();
    }

    private SigningKeyEntity findKeyOrThrow(UUID keyId) {
        return keyRepository.findById(keyId)
                .orElseThrow(() -> new ResourceNotFoundException("Signing key not found with id: " + keyId));
    }

    private SigningKeyResponse toResponse(SigningKeyEntity entity) {
        return new SigningKeyResponse(
                entity.getId(),
                entity.getAlias(),
                entity.getFormat(),
                entity.getAlgorithm(),
                entity.getSubject(),
                entity.getIssuer(),
                entity.getSerialNumber(),
                entity.getFingerprint(),
                entity.getSlotLabel(),
                entity.isPinProtected(),
                entity.getValidUntil(),
                entity.getCreatedAt()
        );
    }

    private String extractCommonName(String subjectDn) {
        for (String part : subjectDn.split(",")) {
            String trimmed = part.trim();
            if (trimmed.startsWith("CN=")) {
                return trimmed.substring(3);
            }
        }
        return subjectDn;
    }

    private boolean hasText(String s) {
        return s != null && !s.isBlank();
    }
}
