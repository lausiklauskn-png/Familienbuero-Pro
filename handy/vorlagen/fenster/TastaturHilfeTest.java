package de.familyprojekt.fenster;

import org.junit.Test;
import static org.junit.Assert.*;

public final class TastaturHilfeTest {
    @Test public void hilftNurBeiBeschreibbaremFeldMitFokus() {
        assertTrue(TastaturHilfe.darfHelfen(true, true, false, false)); assertFalse("kein beschreibbares Feld", TastaturHilfe.darfHelfen(false, true, false, false));
        assertFalse("App nicht vorn", TastaturHilfe.darfHelfen(true, false, false, false));
        assertFalse("DeX mit Tastatur", TastaturHilfe.darfHelfen(true, true, true, false)); assertTrue("Android soll sie trotzdem zeigen", TastaturHilfe.darfHelfen(true, true, true, true));
    }
    @Test public void zeigtNieEineSelbstGeschlosseneTastatur() {
        assertTrue(TastaturHilfe.zeigen(false, false)); assertFalse("ist offen", TastaturHilfe.zeigen(true, true)); assertFalse("seit dem Tipp geschlossen", TastaturHilfe.zeigen(false, true));
    }
    @Test public void nurEinKurzerTippZaehlt() {
        assertTrue(TastaturHilfe.istTipp(2, 2, 90, 21)); assertFalse("gezogen", TastaturHilfe.istTipp(0, 60, 90, 21));
        assertFalse("lange gehalten", TastaturHilfe.istTipp(0, 0, 700, 21));
    }
}
