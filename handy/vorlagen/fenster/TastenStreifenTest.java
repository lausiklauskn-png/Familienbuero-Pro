package de.familyprojekt.fenster;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

/** Gehört zu TastenStreifen, byte-gleich mitnehmen. Die Farben auf dem Schirm prüft nur ein Emulator oder Gerät. */
public final class TastenStreifenTest {
    @Test public void nurAndroid15MitDunklemSystem() {
        assertTrue(TastenStreifen.noetig(35, true)); assertFalse(TastenStreifen.noetig(35, false));
        for (int a : new int[]{31, 32, 33, 34, 36, 37}) assertFalse("Android " + a, TastenStreifen.noetig(a, true));
    }
}
