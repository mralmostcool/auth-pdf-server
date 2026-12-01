package com.theneerajgupta.pdfserver.signing;

import com.theneerajgupta.pdfserver.signing.dto.CreateSigningKeyRequest;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyExportResponse;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/signing")
@Tag(name = "Signing API", description = "Endpoints for managing X.509/PKCS#12 signing keys")
public class SigningController {

    private final SigningService signingService;

    public SigningController(SigningService signingService) {
        this.signingService = signingService;
    }

    @GetMapping("/keys")
    @Operation(summary = "List signing keys", description = "Returns paginated metadata for stored signing keys")
    public ResponseEntity<Page<SigningKeyResponse>> listKeys(
            @PageableDefault(sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(signingService.listKeys(pageable));
    }

    @PostMapping("/keys")
    @Operation(summary = "Create signing key", description = "Generates an X.509 certificate, private keypair, and PKCS#12 keystore")
    public ResponseEntity<SigningKeyResponse> createKey(@Valid @RequestBody CreateSigningKeyRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(signingService.createKey(request));
    }

    @GetMapping("/keys/{id}")
    @Operation(summary = "Get signing key", description = "Returns metadata for a single signing key")
    public ResponseEntity<SigningKeyResponse> getKey(@PathVariable UUID id) {
        return ResponseEntity.ok(signingService.getKey(id));
    }

    @GetMapping("/keys/{id}/export")
    @Operation(summary = "Export signing key bundle", description = "Exports certificate PEM and PKCS#12 keystore payload")
    public ResponseEntity<SigningKeyExportResponse> exportKey(@PathVariable UUID id) {
        return ResponseEntity.ok(signingService.exportKey(id));
    }

    @DeleteMapping("/keys/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete signing key", description = "Removes a signing key from PostgreSQL")
    public ResponseEntity<Void> deleteKey(@PathVariable UUID id) {
        signingService.deleteKey(id);
        return ResponseEntity.noContent().build();
    }
}
