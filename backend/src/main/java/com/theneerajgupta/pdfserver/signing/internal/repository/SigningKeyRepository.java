package com.theneerajgupta.pdfserver.signing.internal.repository;

import com.theneerajgupta.pdfserver.signing.internal.entity.SigningKeyEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface SigningKeyRepository extends JpaRepository<SigningKeyEntity, UUID> {
}
