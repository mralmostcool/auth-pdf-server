package com.theneerajgupta.pdfserver.signing;

import com.theneerajgupta.pdfserver.config.jwt.JwtService;
import com.theneerajgupta.pdfserver.signing.dto.SigningKeyResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SigningController.class)
@AutoConfigureMockMvc(addFilters = false)
class SigningControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SigningService signingService;

    @MockitoBean
    private JwtService jwtService;

    @MockitoBean
    private UserDetailsService userDetailsService;

    @Test
    void createKey_returnsCreated() throws Exception {
        UUID keyId = UUID.randomUUID();
        SigningKeyResponse response = new SigningKeyResponse(
                keyId,
                "Neeraj Gupta (PKCS12)",
                "PKCS12",
                "RSA-2048",
                "CN=Neeraj Gupta, O=Auth-PDF Security, C=IN",
                "CN=Neeraj Gupta, O=Auth-PDF Security, C=IN",
                "SN-1234",
                "SHA256:aa:bb",
                "USB-SLOT-0",
                true,
                Instant.now().plus(730, ChronoUnit.DAYS),
                Instant.now()
        );

        when(signingService.createKey(any())).thenReturn(response);

        mockMvc.perform(post("/api/signing/keys")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"commonName\":\"Neeraj Gupta\",\"algorithm\":\"RSA-2048\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(keyId.toString()))
                .andExpect(jsonPath("$.algorithm").value("RSA-2048"));
    }

    @Test
    void listKeys_returnsPaginatedKeys() throws Exception {
        when(signingService.listKeys(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(), PageRequest.of(0, 10), 0));

        mockMvc.perform(get("/api/signing/keys"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
