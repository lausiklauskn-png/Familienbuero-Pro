/* AUTOMATISCH ERZEUGT – nicht von Hand ändern. Quelle: lausiklauskn-png/Meine-Familienakte lib/stapel-kern/lesbar.ts @ 880a9dd8b6f328d18f922ad489e216815db91221
   (sha256 096230aae88a7954404b2ce6887f4a5354a635f010d32805779971278ea7a85c), nur Typen entfernt mit node:module stripTypeScriptTypes. Werkzeug: tools/stapel-kern-uebernehmen.mjs */
/**
 * Lesbare Kopie (Klaus 09.12.2026 über die Hauptsitzung): zusätzlich zur verschlüsselten Ablage je Brief eine normale PDF in einem Ordner seiner
 * Wahl, damit er die Dateien auch ohne App wiederfindet. Ohne Importe (pdf-lib wird hineingegeben) – für alle Apps gleich.
 *
 *   lesbarName({ datum, absender, titel, scan, uhrzeit })  → "2026-11-12_DRK_Gutachten.pdf"  (nur sichere Zeichen, ≤ 100 Zeichen)
 *   eindeutigerName(name, belegt)                         → "… _2.pdf", "… _3.pdf"
 *   lesbareKopie(pdfBytes, angaben, seitenZeilen, pdfLib) → PDF mit Titel, Verfasser, Betreff, Stichwörtern, Erstelldatum und
 *                                                            unsichtbarer Textschicht aus der Erkennung (durchsuchbar)
 */

                                                                                                                                                                                                  
                                                                             

const VERBOTEN = /[/\\:*?"<>|\u0000-\u001f\u007f]/g;
export const NAME_LAENGE = 100;
const RECHTSFORM = /\b(gmbh|ag|kg|ohg|e\.?\s?v\.?|mbh|se|ug|co\.?|& co\.?|gbr|kgaa|haftungsbeschränkt)\b\.?/gi;

/** Nur sichere Zeichen: Umlaute ja, keine / \ : * ? " < > | und Steuerzeichen; Leerraum wird „-“, nichts am Ende mit Punkt oder Leerzeichen. */
export function sicherTeil(t        )         {
  return String(t || "").normalize("NFC").replace(VERBOTEN, " ").replace(/[,;]+/g, " ").replace(/[\s_]+/g, "-").replace(/-{2,}/g, "-").replace(/^[-.]+|[-.]+$/g, "");
}
/** Absender kurz: ohne Rechtsform und Anredezeile, höchstens drei Wörter / 30 Zeichen („Deutsches Rotes Kreuz e. V.“ → „Deutsches-Rotes-Kreuz“). */
export function absenderKurz(a        )         {
  const w = String(a || "").split(/[,\n]/)[0].replace(RECHTSFORM, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean).slice(0, 3).join(" ");
  return sicherTeil(w).slice(0, 30).replace(/-+$/, "");
}
const tag = (d      ) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Dateiname aus der Einordnung: JJJJ-MM-TT_Absender_Titel.pdf. Datum = Briefdatum, sonst Scan-Datum; „Uhrzeit anhängen“ hängt _HH-MM des Scans an. */
export function lesbarName(o               )         {
  const scan = o.scan ? new Date(o.scan) : null;
  const datum = /^\d{4}-\d{2}-\d{2}/.test(String(o.datum || "")) ? String(o.datum).slice(0, 10) : scan && !isNaN(+scan) ? tag(scan) : "";
  const absender = absenderKurz(o.absender || "");
  // „Brief von <Absender>“ und der Absender im Titel wären doppelt
  let titel = String(o.titel || o.art || "").replace(/\.pdf$/i, "");
  if (o.absender) titel = titel.replace(new RegExp(`\\s*(von|vom|der|des)?\\s*${o.absender.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), "");
  // Datum steht schon vorn: „Brief, 13.03.2026“ / „vom 13. März 2026“ im Titel weglassen
  titel = titel.replace(/[,;]?\s*(vom|am)?\s*\d{1,2}\.\s?(\d{1,2}\.|[A-Za-zäÄ]+)\s?\d{2,4}/g, "").replace(/[,;:\s]+$/, "");
  titel = titel.replace(/^Brief\s*(von|vom)?\s*$/i, "Brief");
  const uhr = o.uhrzeit && scan && !isNaN(+scan) ? `${String(scan.getHours()).padStart(2, "0")}-${String(scan.getMinutes()).padStart(2, "0")}` : "";
  const teile = [datum, absender, sicherTeil(titel), uhr].filter(Boolean);
  let name = teile.join("_") || "Dokument";
  if (name.length > NAME_LAENGE - 4) name = name.slice(0, NAME_LAENGE - 4).replace(/[-_.]+$/, "");
  return `${name}.pdf`;
}
/** Ein vom Nutzer geänderter Name wird ebenso gesäubert (Endung .pdf, ≤ 100 Zeichen). */
export function nameSaeubern(name        )         {
  let n = String(name || "").replace(/\.pdf$/i, "").normalize("NFC").replace(VERBOTEN, " ").replace(/\s+/g, " ").trim().replace(/^[.\s]+|[.\s]+$/g, "");
  if (!n) n = "Dokument";
  if (n.length > NAME_LAENGE - 4) n = n.slice(0, NAME_LAENGE - 4).trim();
  return `${n}.pdf`;
}
/** Gleicher Name schon da → „_2“, „_3“ … (Vergleich ohne Groß/Klein, wie auf Windows/Android-Speichern). */
export function eindeutigerName(name        , belegt                  )         {
  const b = new Set([...belegt].map((x) => x.toLowerCase()));
  if (!b.has(name.toLowerCase())) return name;
  const basis = name.replace(/\.pdf$/i, "");
  for (let i = 2; ; i++) { const kurz = basis.slice(0, NAME_LAENGE - 4 - String(i).length - 1); const n = `${kurz}_${i}.pdf`; if (!b.has(n.toLowerCase())) return n; }
}

// ---------- PDF ----------
                                                                                                                                                                   
                                                                       
                                                                                                                                                                                  
                                                                                                                                                                                                                                   
                                                                                                                                          

/** Helvetica (WinAnsi) kann nur diese Zeichen; alles andere wird „?“ (nur in der unsichtbaren Textschicht). */
const winAnsi = (t        ) => t.normalize("NFC").replace(/[^\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, "?");

/** Lesbare Kopie: Metadaten setzen und – für Seiten aus der Texterkennung – den erkannten Text unsichtbar über das Bild legen
 *  (an der Lage der Zeile), damit andere Programme die Datei durchsuchen können. `seitenZeilen[i] = null` = Seite hat schon eine Textebene. */
export async function lesbareKopie(pdfBytes            , o               , seitenZeilen                                   , pdfLib              )                      {
  const dok = await pdfLib.PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const titel = String(o.titel || "").trim(); const absender = String(o.absender || "").trim();
  if (titel) dok.setTitle(titel);
  if (absender) dok.setAuthor(absender);
  const betreff = [o.bereich, o.art].filter(Boolean).join(" · "); if (betreff) dok.setSubject(betreff);
  const stich = [...new Set((o.stichwoerter || []).map((s) => String(s).trim()).filter(Boolean))]; if (stich.length) dok.setKeywords(stich);
  const d = /^\d{4}-\d{2}-\d{2}/.test(String(o.datum || "")) ? new Date(`${String(o.datum).slice(0, 10)}T12:00:00`) : o.scan ? new Date(o.scan) : null;
  if (d && !isNaN(+d)) dok.setCreationDate(d);
  dok.setProducer("Familienakte"); dok.setCreator("Familienakte · lesbare Kopie");
  const seiten = dok.getPages(); let schrift                 = null;
  for (let i = 0; i < seiten.length; i++) {
    const zeilen = seitenZeilen[i]; if (!zeilen?.length) continue;
    schrift = schrift || await dok.embedFont(pdfLib.StandardFonts.Helvetica);
    const p = seiten[i]; const { width: W, height: H } = p.getSize();
    for (const z of zeilen) {
      const text = winAnsi(z.text).trim(); if (!text) continue;
      const h = (z.h ?? 2.2) / 100 * H; const x = (z.x ?? 6) / 100 * W; const w = (z.w ?? 88) / 100 * W;
      const breite1 = schrift.widthOfTextAtSize(text, 1) || 1;
      const groesse = Math.max(2, Math.min(h * 0.9, w / breite1));
      p.drawText(text, { x, y: H - (z.y / 100) * H - h * 0.8, size: groesse, font: schrift, opacity: 0 });
    }
  }
  return dok.save({ useObjectStreams: false });
}
