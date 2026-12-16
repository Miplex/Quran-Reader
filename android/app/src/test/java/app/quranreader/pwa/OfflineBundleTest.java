package app.quranreader.pwa;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.charset.StandardCharsets;
import org.junit.Test;

public class OfflineBundleTest {
    private static final Path APP = Paths.get("src/main/assets");

    @Test
    public void nativeBridgeUsesOnlyPackagedAssets() throws Exception {
        String config = new String(Files.readAllBytes(APP.resolve("capacitor.config.json")), StandardCharsets.UTF_8);
        assertTrue(config.contains("app.quranreader.pwa"));
        assertTrue(config.matches("(?s).*\\\"androidScheme\\\"\\s*:\\s*\\\"https\\\".*"));
        assertFalse(config.matches("(?s).*\\\"url\\\"\\s*:.*"));
        assertTrue(Files.isRegularFile(APP.resolve("public/index.html")));
    }

    @Test
    public void corpusAndFontAreAvailableOnColdOfflineLaunch() throws Exception {
        Path web = APP.resolve("public");
        assertTrue(Files.size(web.resolve("data/quran.json")) > 1_000_000L);
        assertTrue(Files.size(web.resolve("assets/amiri-quran.ttf")) > 100_000L);
        assertTrue(Files.isRegularFile(web.resolve("data/TANZIL-NOTICE.txt")));
        assertTrue(Files.isRegularFile(web.resolve("assets/AMIRI-OFL.txt")));
        try (var entries = Files.walk(web)) {
            assertEquals(0L, entries.filter(p -> p.toString().endsWith(".svg")).count());
        }
    }
}
