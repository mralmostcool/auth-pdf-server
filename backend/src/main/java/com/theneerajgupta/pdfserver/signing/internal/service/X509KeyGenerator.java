package com.theneerajgupta.pdfserver.signing.internal.service;

import com.theneerajgupta.pdfserver.config.exception.BadRequestException;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.operator.ContentSigner;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.Security;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.Locale;

@Component
public class X509KeyGenerator {

    static final String KEYSTORE_ALIAS = "signing-key";

    static {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    public record GeneratedKeyMaterial(
        String algorithm,
        String subject,
        String issuer,
        String serialNumber,
        String fingerprint,
        String certificatePem,
        byte[] keystoreP12,
        Instant validUntil
    ) {}

    public record UnlockedKeyMaterial(
        PrivateKey privateKey,
        Certificate[] certificateChain,
        X509Certificate certificate,
        String fingerprint
    ) {}

    public GeneratedKeyMaterial generate(
            String commonName,
            String organization,
            String country,
            String requestedAlgorithm,
            int validityYears,
            char[] keystorePassword) {

        String algorithm = normalizeAlgorithm(requestedAlgorithm);
        try {
            KeyPair keyPair = generateKeyPair(algorithm);
            String sigAlg = signatureAlgorithmFor(algorithm);

            String subjectDn = String.format("CN=%s, O=%s, C=%s",
                    sanitizeDnValue(commonName),
                    sanitizeDnValue(organization),
                    sanitizeDnValue(country).toUpperCase(Locale.ROOT));
            String issuerDn = subjectDn;

            Instant now = Instant.now();
            Instant validUntil = now.plus(validityYears * 365L, ChronoUnit.DAYS);
            BigInteger serial = new BigInteger(64, new SecureRandom()).abs().add(BigInteger.ONE);

            X509CertificateHolder holder = new JcaX509v3CertificateBuilder(
                    new X500Name(issuerDn),
                    serial,
                    Date.from(now.minusSeconds(60)),
                    Date.from(validUntil),
                    new X500Name(subjectDn),
                    keyPair.getPublic()
            ).build(new JcaContentSignerBuilder(sigAlg)
                    .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                    .build(keyPair.getPrivate()));

            X509Certificate cert = new JcaX509CertificateConverter()
                    .setProvider(BouncyCastleProvider.PROVIDER_NAME)
                    .getCertificate(holder);

            byte[] p12Bytes = buildPkcs12(keyPair.getPrivate(), cert, keystorePassword);
            String fingerprint = computeFingerprint(cert.getEncoded());
            String pem = toPem(cert.getEncoded());
            String serialHex = "SN-" + serial.toString(16).toUpperCase(Locale.ROOT);

            return new GeneratedKeyMaterial(
                    algorithm,
                    subjectDn,
                    issuerDn,
                    serialHex,
                    fingerprint,
                    pem,
                    p12Bytes,
                    validUntil
            );
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate X.509 signing key: " + e.getMessage(), e);
        }
    }

    public UnlockedKeyMaterial unlockPkcs12(byte[] pkcs12Bytes, char[] keystorePassword) {
        try {
            KeyStore ks = KeyStore.getInstance("PKCS12");
            try (ByteArrayInputStream bais = new ByteArrayInputStream(pkcs12Bytes)) {
                ks.load(bais, keystorePassword);
            }
            String alias = ks.aliases().hasMoreElements() ? ks.aliases().nextElement() : KEYSTORE_ALIAS;
            PrivateKey privateKey = (PrivateKey) ks.getKey(alias, keystorePassword);
            Certificate[] chain = ks.getCertificateChain(alias);
            if (privateKey == null || chain == null || chain.length == 0) {
                throw new BadRequestException("Keystore does not contain a valid signing keypair");
            }
            X509Certificate cert = (X509Certificate) chain[0];
            String fingerprint = computeFingerprint(cert.getEncoded());
            return new UnlockedKeyMaterial(privateKey, chain, cert, fingerprint);
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new BadRequestException("Unable to unlock signing keystore: invalid PIN or corrupted keystore");
        }
    }

    public static String computeFingerprint(byte[] encodedCertificate) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(encodedCertificate);
            StringBuilder sb = new StringBuilder("SHA256:");
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format("%02x", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public static String sha256Hex(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private KeyPair generateKeyPair(String algorithm) throws Exception {
        return switch (algorithm) {
            case "RSA-2048" -> {
                KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
                kpg.initialize(2048);
                yield kpg.generateKeyPair();
            }
            case "RSA-4096" -> {
                KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
                kpg.initialize(4096);
                yield kpg.generateKeyPair();
            }
            case "ECDSA-P256" -> {
                KeyPairGenerator kpg = KeyPairGenerator.getInstance("EC");
                kpg.initialize(new ECGenParameterSpec("secp256r1"));
                yield kpg.generateKeyPair();
            }
            case "ED25519" -> KeyPairGenerator.getInstance("Ed25519").generateKeyPair();
            default -> throw new BadRequestException("Unsupported signing algorithm: " + algorithm);
        };
    }

    private String signatureAlgorithmFor(String algorithm) {
        return switch (algorithm) {
            case "RSA-2048", "RSA-4096" -> "SHA256withRSA";
            case "ECDSA-P256" -> "SHA256withECDSA";
            case "ED25519" -> "Ed25519";
            default -> throw new BadRequestException("Unsupported signing algorithm: " + algorithm);
        };
    }

    private String normalizeAlgorithm(String requested) {
        if (requested == null || requested.isBlank()) {
            return "RSA-2048";
        }
        return requested.trim().toUpperCase(Locale.ROOT);
    }

    private byte[] buildPkcs12(PrivateKey privateKey, X509Certificate cert, char[] password) throws Exception {
        KeyStore ks = KeyStore.getInstance("PKCS12");
        ks.load(null, null);
        ks.setKeyEntry(KEYSTORE_ALIAS, privateKey, password, new Certificate[]{cert});
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            ks.store(baos, password);
            return baos.toByteArray();
        }
    }

    private String toPem(byte[] encoded) {
        String b64 = Base64.getMimeEncoder(64, new byte[]{'\n'}).encodeToString(encoded);
        return "-----BEGIN CERTIFICATE-----\n" + b64 + "\n-----END CERTIFICATE-----";
    }

    private String sanitizeDnValue(String value) {
        return value.replaceAll("[,=+<>#;\"\\\\]", " ").trim();
    }
}
