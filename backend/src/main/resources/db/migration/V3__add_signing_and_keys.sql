-- V3: Add signing_keys table and signing metadata columns to pdf_documents
CREATE TABLE IF NOT EXISTS signing_keys (
    id UUID PRIMARY KEY,
    alias VARCHAR(255) NOT NULL,
    format VARCHAR(32) NOT NULL,
    algorithm VARCHAR(32) NOT NULL,
    subject VARCHAR(512) NOT NULL,
    issuer VARCHAR(512) NOT NULL,
    serial_number VARCHAR(64) NOT NULL,
    fingerprint VARCHAR(128) NOT NULL,
    slot_label VARCHAR(64) NOT NULL DEFAULT 'USB-SLOT-0',
    pin_protected BOOLEAN NOT NULL DEFAULT TRUE,
    pin_hash VARCHAR(128),
    keystore_p12 BYTEA NOT NULL,
    certificate_pem TEXT NOT NULL,
    valid_until TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_signing_keys_created_at ON signing_keys (created_at);

ALTER TABLE pdf_documents
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    ADD COLUMN IF NOT EXISTS signing_key_id UUID,
    ADD COLUMN IF NOT EXISTS signer_subject VARCHAR(512),
    ADD COLUMN IF NOT EXISTS signature_fingerprint VARCHAR(128),
    ADD COLUMN IF NOT EXISTS signed_at TIMESTAMP WITH TIME ZONE;
