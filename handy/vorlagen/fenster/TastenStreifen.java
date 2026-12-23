package de.familyprojekt.fenster;

import android.app.Activity;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * Android 15 mit dunklem System (22.12.2026): dort färbt Android die drei Tasten nur nach dem Systemthema und überhört, was die App
 * verlangt (gemessen im Emulator: immer #C5C6D0). Auf dem hellen Streifen einer hellen App sind sie kaum zu sehen (1,6:1). Nur in
 * diesem Fall wird der Streifen hinter den drei Tasten dunkel (10:1). Android 12, 16 und 17 folgen der App (gemessen), dort ändert sich nichts;
 * 12L, 13 und 14 sind ungemessen und bleiben, wie sie sind. Ebenso bei Wischgesten und in freien Fenstern (kein Tastenstreifen).
 *
 * Gemeinsam für alle Pro-Apps mit heller Oberfläche, byte-gleich übernehmbar. Aufruf in der Activity nach FensterRaender.anInhalt(this)
 * und am Ende von onConfigurationChanged(…): TastenStreifen.anwenden(this);
 */
public final class TastenStreifen {
    private TastenStreifen() {}

    static final int DUNKEL = 0xFF1B1C20;

    static boolean noetig(int android, boolean systemDunkel) { return android == 35 && systemDunkel; }

    public static void anwenden(Activity activity) {
        final Window fenster = activity.getWindow(); final View inhalt = activity.findViewById(android.R.id.content); if (inhalt == null) return;
        boolean dunkel = (activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (!noetig(Build.VERSION.SDK_INT, dunkel)) { if (inhalt.getBackground() instanceof Streifen) inhalt.setBackground(null); return; }
        inhalt.setBackground(new Streifen(inhalt));
        // Helle Symbole auch verlangen: Geräte, die auf die App hören, zeigten sonst dunkle Tasten auf dunklem Grund. Nach Capacitors eigener Angabe.
        inhalt.post(() -> WindowCompat.getInsetsController(fenster, inhalt).setAppearanceLightNavigationBars(false));
    }

    /** Malt nur dort, wo die Tasten liegen: unten, oder quer an der Seite. Der Rest bleibt durchsichtig. */
    private static final class Streifen extends Drawable {
        private final View inhalt; private final Paint farbe = new Paint();
        Streifen(View inhalt) { this.inhalt = inhalt; farbe.setColor(DUNKEL); }
        @Override public void draw(Canvas c) {
            WindowInsetsCompat w = ViewCompat.getRootWindowInsets(inhalt); if (w == null) return;
            Insets t = w.getInsets(WindowInsetsCompat.Type.tappableElement()); int b = inhalt.getWidth(), h = inhalt.getHeight();   // bei Wischgesten 0
            if (t.bottom > 0) c.drawRect(0, h - t.bottom, b, h, farbe);
            if (t.left > 0) c.drawRect(0, 0, t.left, h, farbe);
            if (t.right > 0) c.drawRect(b - t.right, 0, b, h, farbe);
        }
        @Override public void setAlpha(int a) {}
        @Override public void setColorFilter(ColorFilter f) {}
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}
