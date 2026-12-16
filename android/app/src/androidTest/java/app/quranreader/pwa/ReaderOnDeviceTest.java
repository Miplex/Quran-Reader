package app.quranreader.pwa;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class ReaderOnDeviceTest {
    @Test
    public void packageAndOfflineAssetsAreAccessibleOnAndroid() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("app.quranreader.pwa.preview11", app.getPackageName());
        try (InputStream text = app.getAssets().open("public/data/quran.json");
             InputStream font = app.getAssets().open("public/assets/amiri-quran.ttf")) {
            assertTrue(text.read() >= 0);
            assertTrue(font.read() >= 0);
        }
    }
}
