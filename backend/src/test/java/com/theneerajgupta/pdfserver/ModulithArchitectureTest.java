package com.theneerajgupta.pdfserver;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

class ModulithArchitectureTest {

    @Test
    void verifiesModularStructure() {
        ApplicationModules modules = ApplicationModules.of(PdfserverApplication.class);
        modules.verify();
    }
}
