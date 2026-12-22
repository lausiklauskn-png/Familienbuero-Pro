package de.familyprojekt.fenster;

import android.app.Activity;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Hält den Inhalt der App frei von Statusleiste, Handy-Tasten, Wischleiste, Aussparung, Fensterleiste und Tastatur (22.12.2026).
 *
 * Der Abstand sitzt am Inhalt (android.R.id.content), nie am ganzen Fenster: In freien Fenstern unter Android 12 steckt die
 * Fensterleiste selbst im Fenster. Ein Abstand am Fenster schöbe sie mit nach unten, sie läge dann über dem Kopf der App.
 * Die Ränder gehen genullt weiter: env(safe-area-inset-*) ist in der Seite 0, sie rückt nicht ein zweites Mal ein.
 *
 * Gemeinsam für alle Pro-Apps, byte-gleich übernehmbar. Dazu gehört in capacitor.config.json
 *   "SystemBars": { "insetsHandling": "disable" }
 * (Capacitor setzt dann keinen eigenen Abstand; Farbe und Stil der Leisten bleiben davon unberührt) und in der Activity
 * nach super.onCreate(…): FensterRaender.anInhalt(this);
 */
public final class FensterRaender {
    private FensterRaender() {}

    static final int LEISTEN = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();

    /** Offene Tastatur: ihr Maß enthält die Handy-Tasten schon, darum das größere, nie die Summe. Eine schwebende oder geteilte Tastatur
     *  (Samsung-Tablet, DeX) kann „sichtbar“ mit 0 melden; dann zählen unten weiter die Tasten. */
    static Insets abstand(Insets leisten, Insets tastatur, boolean tastaturOffen) {
        return Insets.of(leisten.left, leisten.top, leisten.right, tastaturOffen ? Math.max(tastatur.bottom, leisten.bottom) : leisten.bottom);
    }

    public static void anInhalt(Activity activity) {
        final View fenster = activity.getWindow().getDecorView(), inhalt = activity.findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(fenster, (v, raender) -> {
            Insets a = abstand(raender.getInsets(LEISTEN), raender.getInsets(WindowInsetsCompat.Type.ime()), raender.isVisible(WindowInsetsCompat.Type.ime()));
            inhalt.setPadding(a.left, a.top, a.right, a.bottom);
            return new WindowInsetsCompat.Builder(raender).setInsets(LEISTEN, Insets.NONE).build();
        });
        ViewCompat.requestApplyInsets(fenster);
    }
}
