package com.theneerajgupta.pdfserver.signing.internal.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "signing_keys")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SigningKeyEntity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private String alias;

    @Column(nullable = false)
    private String format;

    @Column(nullable = false)
    private String algorithm;

    @Column(nullable = false)
    private String subject;

    @Column(nullable = false)
    private String issuer;

    @Column(name = "serial_number", nullable = false)
    private String serialNumber;

    @Column(nullable = false)
    private String fingerprint;

    @Column(name = "slot_label", nullable = false)
    private String slotLabel;

    @Column(name = "pin_protected", nullable = false)
    private boolean pinProtected;

    @Column(name = "pin_hash")
    private String pinHash;

    @Column(name = "keystore_p12", nullable = false)
    private byte[] keystoreP12;

    @Column(name = "certificate_pem", nullable = false, columnDefinition = "TEXT")
    private String certificatePem;

    @Column(name = "valid_until", nullable = false)
    private Instant validUntil;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
