package de.familyprojekt.fenster;

import androidx.core.graphics.Insets;
import org.junit.Test;
import static org.junit.Assert.assertEquals;

/** Gehört zu FensterRaender, byte-gleich mitnehmen. Die Lage im echten Fenster prüft nur ein Emulator oder Gerät. */
public final class FensterRaenderTest {
    private static final Insets KEINE = Insets.NONE;

    @Test public void hochMitDreiTasten() { assertEquals(Insets.of(0, 63, 0, 126), FensterRaender.abstand(Insets.of(0, 63, 0, 126), KEINE, false)); }
    @Test public void querStehenDieTastenSeitlich() { assertEquals(Insets.of(0, 63, 126, 0), FensterRaender.abstand(Insets.of(0, 63, 126, 0), KEINE, false)); }
    @Test public void tastaturErsetztDieTastenStattSieDazuzuzaehlen() { assertEquals(Insets.of(0, 63, 0, 883), FensterRaender.abstand(Insets.of(0, 63, 0, 126), Insets.of(0, 0, 0, 883), true)); }
    @Test public void schwebendeTastaturLaesstDieTastenFrei() { assertEquals(Insets.of(0, 63, 0, 126), FensterRaender.abstand(Insets.of(0, 63, 0, 126), KEINE, true)); }
    @Test public void geschlosseneTastaturZaehltNicht() { assertEquals(Insets.of(0, 63, 0, 126), FensterRaender.abstand(Insets.of(0, 63, 0, 126), Insets.of(0, 0, 0, 883), false)); }
    @Test public void fensterleisteImFreienFenster() { assertEquals(Insets.of(0, 110, 0, 0), FensterRaender.abstand(Insets.of(0, 110, 0, 0), KEINE, false)); }
}
