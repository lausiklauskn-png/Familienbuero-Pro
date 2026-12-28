/* „Text ändern“ in der Dokumentansicht (WPP-B4 für Klaus über HS-WPP, 22.12.2026; Klaus: Zeile antippen, wird zu bearbeitbarem Text in
 * möglichst gleicher Schrift, der alte Text verschwindet). Rechnung: gemeinsamer Baustein native/textkern/ (WFPTextAendern) – hier nur Bedienung und Ablage.
 *
 *   • Beim Lesen, ohne Werkzeug: Doppeltipp auf eine Zeile öffnet sie sofort (Schreibmarke an der Stelle des Tipps), ✓ / × / Tipp daneben beendet.
 *     Ist die Seite noch nicht gelesen, liest die App erst diese eine Seite (WPPOcr.seiteLesen). Zu kleine Schrift: die Ansicht zoomt an die Zeile heran.
 *   • Werkzeug an: jede Zeile ist zart umrandet. Tipp → schreiben an Ort und Stelle, ✓ / ×, Enter / Esc. Leer = Zeile löschen.
 *   • Geändert wird die Datei selbst (Bytes), abgelegt über WPPDokument.bytesAblegen (Dateifolge, nur das Dokument vom Anfang). Vor dem
 *     Ablegen wird geprüft: alter Text weg, neuer da, außerhalb der Stelle kein Bildpunkt anders – sonst wird nichts abgelegt.
 *   • Die Datei vor der ersten Textänderung bleibt als „‹id›~vorText“ liegen („Original zurück“); jeder Schritt hat „Rückgängig“.
 *   • Geht eine Zeile so nicht, fragt die App und baut NUR diese Seite als Bild neu auf (und sagt, was dabei verloren geht).
 */
(function () {
  'use strict';
  if (window.WPPText) return;
  const VOR = '~vorText', $ = (id) => document.getElementById(id), TA = () => window.WFPTextAendern, S = () => window.__wfpdf && window.__wfpdf.S, DB = () => window.WFP.DB, D = () => window.WPPDokument;
  const alt = (k) => !!(window.__textAlt && window.__textAlt[k]); // nur Gegenprobe
  const TX = {
    hinweis: ['Zeile antippen und schreiben.', 'Tap a line and type.', 'Нажмите на строку и пишите.', 'انقر على سطر واكتب.'],
    fertig: ['Fertig', 'Done', 'Готово', 'تم'], original: ['Original zurück …', 'Restore original …', 'Вернуть оригинал …', 'استعادة الأصل …'], rueck: ['Rückgängig', 'Undo', 'Отменить', 'تراجع'],
    ok: ['Übernehmen', 'Apply', 'Применить', 'تطبيق'], weg: ['Verwerfen', 'Discard', 'Отбросить', 'تجاهل'], zeile: ['Zeile ändern: ', 'Edit line: ', 'Изменить строку: ', 'تعديل السطر: '], feld: ['Neuer Text', 'New text', 'Новый текст', 'النص الجديد'],
    geaendert: ['Text geändert', 'Text changed', 'Текст изменён', 'تم تغيير النص'], geloescht: ['Zeile gelöscht', 'Line deleted', 'Строка удалена', 'تم حذف السطر'], zurueck: ['Textänderung zurückgenommen.', 'Text change undone.', 'Изменение текста отменено.', 'تم التراجع عن تغيير النص.'],
    seitdem: ['Seitdem wurde etwas anderes geändert.', 'Something else has changed since.', 'С тех пор изменилось что-то ещё.', 'تغيّر شيء آخر منذ ذلك الحين.'],
    laeuft: ['Text wird geändert …', 'Changing text …', 'Изменяю текст …', 'جارٍ تغيير النص …'], keine: ['Auf dieser Seite ist kein lesbarer Text.', 'There is no readable text on this page.', 'На этой странице нет читаемого текста.', 'لا يوجد نص مقروء في هذه الصفحة.'],
    zuLang: ['Der Text ist zu lang für diese Stelle. Bitte kürzen.', 'The text is too long for this spot. Please shorten it.', 'Текст слишком длинный для этого места. Сократите его.', 'النص طويل جدًا لهذا الموضع. يرجى تقصيره.'], zeichen: ['Diese Zeichen gibt es in den Schriften der App nicht: ', 'The app’s fonts do not contain: ', 'В шрифтах приложения нет: ', 'خطوط التطبيق لا تحتوي على: '],
    verschluesselt: ['Diese PDF ist geschützt, ihr Text lässt sich nicht ändern.', 'This PDF is protected; its text cannot be changed.', 'Этот PDF защищён, текст изменить нельзя.', 'ملف PDF محمي ولا يمكن تغيير نصه.'], fehler: ['Der Text ließ sich nicht ändern. Es wurde nichts geändert.', 'The text could not be changed. Nothing was changed.', 'Не удалось изменить текст. Ничего не изменено.', 'تعذّر تغيير النص. لم يتغيّر شيء.'],
    liest: ['Seite wird gelesen …', 'Reading page …', 'Страница читается …', 'جارٍ قراءة الصفحة …'], moment: ['Einen Moment, die Texterkennung hält kurz an …', 'One moment, text recognition is pausing …', 'Секунду, распознавание приостанавливается …', 'لحظة، يتوقف التعرّف على النص مؤقتًا …'], hierNichts: ['An dieser Stelle wurde kein Text erkannt.', 'No text was recognised here.', 'Здесь текст не распознан.', 'لم يُتعرَّف على نص هنا.'], leseFehler: ['Die Seite ließ sich nicht lesen.', 'The page could not be read.', 'Не удалось прочитать страницу.', 'تعذّرت قراءة الصفحة.'],
    einmal: ['Text erkannt. Zeile doppelt antippen zum Ändern.', 'Text recognised. Double-tap a line to edit it.', 'Текст распознан. Дважды коснитесь строки, чтобы изменить её.', 'تم التعرّف على النص. انقر نقرًا مزدوجًا على سطر لتعديله.'],
    weiter: ['Die Seite wurde neu gezeichnet. Noch nicht übernommen:', 'The page was redrawn. Not applied yet:', 'Страница перерисована. Ещё не применено:', 'أُعيد رسم الصفحة. لم يُطبَّق بعد:'],
    engTitel: ['Text ist zu lang', 'Text is too long', 'Текст слишком длинный', 'النص طويل جدًا'], engText: ['Für diese Stelle passt er nur auf {0} % verkleinert (enger, dann kleiner). So setzen oder weiter kürzen?', 'It only fits here at {0} % (narrower, then smaller). Set it like this, or shorten it?', 'Он поместится только в масштабе {0} % (уже, затем мельче). Так и оставить или сократить?', 'لا يتسع هنا إلا بنسبة {0} % (أضيق ثم أصغر). هل نضعه هكذا أم تختصره؟'], engJa: ['Enger setzen', 'Set narrower', 'Сделать уже', 'تضييق'],
    nur: ['Bild bleibt', 'Keep image', 'Не менять картинку', 'إبقاء الصورة'], nurInfo: ['Nur den erkannten Text berichtigen (für Suche und Kopieren) – das Bild der Seite bleibt, wie es ist', 'Only correct the recognised text (for search and copying) – the page image stays as it is', 'Исправить только распознанный текст (для поиска и копирования) – изображение страницы не меняется', 'تصحيح النص المقروء فقط (للبحث والنسخ) – تبقى صورة الصفحة كما هي'],
    berichtigt: ['Erkannter Text berichtigt, das Bild ist unverändert', 'Recognised text corrected, image unchanged', 'Распознанный текст исправлен, изображение прежнее', 'تم تصحيح النص المقروء دون تغيير الصورة'],
    h_anhang: ['Ein Anhang der PDF enthält den alten Text noch.', 'An attachment of the PDF still contains the old text.', 'Во вложении PDF ещё есть старый текст.', 'لا يزال مرفق في PDF يحتوي على النص القديم.'], h_notiz: ['Eine Notiz oder ein Feld enthält den alten Text noch.', 'A note or field still contains the old text.', 'В заметке или поле ещё есть старый текст.', 'لا تزال ملاحظة أو خانة تحتوي على النص القديم.'],
    bildTitel: ['Seite als Bild ändern?', 'Change page as an image?', 'Изменить страницу как изображение?', 'تعديل الصفحة كصورة؟'],
    bildText: ['Der Text dieser Seite lässt sich nicht einzeln herausnehmen. Die App kann Seite {0} als Bild neu aufbauen und den Text dort ersetzen. Die Seite bleibt durchsuchbar, wird aber beim Vergrößern unschärfer, und die Datei wird größer. Die anderen Seiten bleiben, wie sie sind. Das Original bleibt aufgehoben.', 'The text on this page cannot be removed on its own. The app can rebuild page {0} as an image and replace the text there. The page stays searchable but gets less sharp when zoomed, and the file gets larger. Other pages stay as they are. The original is kept.', 'Текст этой страницы нельзя удалить отдельно. Приложение может пересобрать страницу {0} как изображение и заменить текст там. Поиск останется, но при увеличении страница будет менее чёткой, а файл – больше. Остальные страницы не изменятся. Оригинал сохраняется.', 'لا يمكن إزالة نص هذه الصفحة منفردًا. يمكن للتطبيق إعادة بناء الصفحة {0} كصورة واستبدال النص فيها. تبقى قابلة للبحث لكنها تصبح أقل حدة عند التكبير ويكبر الملف. تبقى الصفحات الأخرى كما هي ويُحفظ الأصل.'],
    bildJa: ['Seite als Bild ändern', 'Change as image', 'Как изображение', 'تعديل كصورة'], abbrechen: ['Abbrechen', 'Cancel', 'Отмена', 'إلغاء'],
    schrift: ['Schrift ändern', 'Change font', 'Изменить шрифт', 'تغيير الخط'], s_sans: ['Ohne Füßchen (wie Arial)', 'Sans serif (like Arial)', 'Без засечек (как Arial)', 'بلا زوائد (مثل Arial)'], s_serif: ['Mit Füßchen (wie Times)', 'Serif (like Times)', 'С засечками (как Times)', 'بزوائد (مثل Times)'], s_mono: ['Schreibmaschine (wie Courier)', 'Typewriter (like Courier)', 'Пишущая машинка (как Courier)', 'آلة كاتبة (مثل Courier)'], s_calibri: ['Weich (wie Calibri)', 'Rounded (like Calibri)', 'Мягкий (как Calibri)', 'ناعم (مثل Calibri)'], fett: ['Fett', 'Bold', 'Жирный', 'عريض'], kursiv: ['Kursiv', 'Italic', 'Курсив', 'مائل'], fettZ: ['F', 'B', 'Ж', 'B'], kursivZ: ['K', 'I', 'К', 'I'],
    sigTitel: ['Digital unterschrieben', 'Digitally signed', 'Подписано электронно', 'موقّع رقميًا'], sigText: ['Diese PDF trägt eine digitale Unterschrift. Wird der Text geändert, ist sie nicht mehr gültig.', 'This PDF carries a digital signature. Changing the text makes it invalid.', 'В этом PDF есть электронная подпись. После изменения текста она станет недействительной.', 'يحمل هذا الملف توقيعًا رقميًا، وسيصبح غير صالح عند تغيير النص.'], sigJa: ['Trotzdem ändern', 'Change anyway', 'Всё равно изменить', 'التغيير رغم ذلك'],
    origTitel: ['Original zurückholen?', 'Restore the original?', 'Вернуть оригинал?', 'استعادة الأصل؟'], origText: ['Alle Textänderungen in diesem Dokument werden zurückgenommen.', 'All text changes in this document will be undone.', 'Все изменения текста в этом документе будут отменены.', 'سيتم التراجع عن كل تغييرات النص في هذا المستند.'], origMehr: [' Auch Markierungen und Seitenänderungen von danach gehen dabei verloren.', ' Highlights and page changes made since then will be lost too.', ' Сделанные после этого выделения и изменения страниц тоже пропадут.', ' ستضيع أيضًا التمييزات وتغييرات الصفحات اللاحقة.'], origJa: ['Original zurückholen', 'Restore original', 'Вернуть оригинал', 'استعادة الأصل'], origDa: ['Das Original ist wieder da.', 'The original is back.', 'Оригинал восстановлен.', 'تمت استعادة الأصل.'], origFeld: ['Seiten haben sich seitdem geändert (Anzahl oder Reihenfolge). Das Original lässt sich hier nicht mehr zurückholen.', 'Pages have changed since (number or order). The original can no longer be restored here.', 'С тех пор изменились страницы (число или порядок). Оригинал здесь уже не вернуть.', 'تغيّرت الصفحات منذ ذلك الحين (العدد أو الترتيب). لا يمكن استعادة الأصل هنا.'],
  };
  const spr = () => { const i = { de: 0, en: 1, ru: 2, ar: 3 }[String(document.documentElement.lang || 'de').slice(0, 2)]; return i == null ? 1 : i; };
  const T = (k, ...w) => TX[k][spr()].replace(/\{(\d)\}/g, (m, n) => w[n]);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const meldung = (t, r) => D().meldung(t, r), offen = (id) => { const s = S(); return !!s && !!s.doc && s.doc.id === id && $('sc-ed').classList.contains('on'); };

  /* ---------- Umgebung des Bausteins (Leinwand, pdf.js, mitgelieferte Schriften) ---------- */
  const basis = (() => { const q = document.currentScript && document.currentScript.src; return q ? new URL('textkern/schriften/', q).href : new URL('native/textkern/schriften/', location.href).href; })(); let umg = null; const U = () => umg || (umg = window.WFPTextUmgebung.browser({ schriften: basis }));

  /* ---------- Zeilen einer Seite ---------- */
  let speicher = { bytes: null, seiten: new Map() };
  const recVon = async (id) => { try { return await DB().get('texte', id); } catch { return null; } };

  /** Was der Baustein über eine Seite wissen muss: Maße, Wörter aus dem Fach „texte“, ob sie aus der Texterkennung stammen. */
  async function lageDaten(i) { const s = S(), id = s.doc.id, rec = await recVon(id); return { id, rec, mass: s.doc.pages[i], woerter: (rec && rec.seiten && rec.seiten[i]) || [], gelesen: !!(rec && rec.ocr && (rec.ocr.erkannt || []).includes(i)) }; }
  async function zeilenVon(i) {
    const bytes = S().bytes; if (speicher.bytes !== bytes) speicher = { bytes, seiten: new Map() }; const d = await lageDaten(i), key = i + ':' + d.woerter.length + d.gelesen; if (speicher.seiten.has(key)) return speicher.seiten.get(key);
    const arbeit = TA().zeilen({ bytes, seite: i, mass: d.mass, woerter: d.woerter, gelesen: d.gelesen }); speicher.seiten.set(key, arbeit); arbeit.catch(() => speicher.seiten.delete(key)); return arbeit;
  }

  /* ---------- Schicht über den Seiten ---------- */
  let an = false, direkt = false, oeffnend = false, vorZoom = null, akt = null, laeuft = false, beob = null, leiste = null; const schritte = [];
  const lageIn = (z, seite) => z.lage || TA().lage(z, seite);
  async function schichtMalen(el) {
    const i = +el.dataset.i, s = S(); if (!an || !s.doc || !el.isConnected) return; const id = s.doc.id, bytes = s.bytes; let r; try { r = await zeilenVon(i); } catch (e) { console.warn('Text ändern', e); return; }
    if (!an || !el.isConnected || !offen(id) || s.bytes !== bytes) return; const da = el.querySelector(':scope > .wpp-ta-lage'); if (da && (da.dataset.offen || da.zeilen === r)) return; if (da) da.remove();
    const lage = document.createElement('div'); lage.className = 'wpp-ta-lage'; lage.zeilen = r; lage.dataset.keinUe = ''; const seite = s.doc.pages[i];
    r.zeilen.forEach((z, k) => { const g = lageIn(z, seite), b = document.createElement('button'); b.type = 'button'; b.className = 'wpp-ta-z'; b.dataset.k = k; b.dataset.art = z.art; b.setAttribute('aria-label', T('zeile') + z.text); b.style.cssText = `left:${g.x}%;top:${g.y}%;width:${g.b}%;height:${g.h}%;` + (Math.abs(g.winkel) > 0.05 ? `transform:rotate(${g.winkel}deg)` : ''); b.addEventListener('click', (e) => { e.stopPropagation(); const n = e.clientX || e.clientY ? naechste(lage, e.clientX, e.clientY) || b : b; oeffnen(el, i, r.zeilen[+n.dataset.k], n, e.clientX || e.clientY ? stelle(el, e.clientX, e.clientY) : null); }); lage.append(b); });
    el.append(lage); if (i === D().jetzt && leiste) leiste.querySelector('.wpp-ta-hin').textContent = r.zeilen.length ? T('hinweis') : T('keine'); if (r.zu && !schichtMalen.zu) { schichtMalen.zu = true; meldung(T('verschluesselt')); }
  }
  /* Kleine Zeilen am Handy: die Tippflächen (24 px) überlappen – es gilt die Zeile, deren Mitte dem Finger am nächsten liegt. */
  function naechste(lage, x, y, hoechstens) { let best = null, wert = hoechstens || 1e9; lage.querySelectorAll('.wpp-ta-z').forEach((b) => { const r = b.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = Math.hypot(dx, dy) + Math.abs(y - (r.top + r.bottom) / 2) * 0.01; if (d < wert) { wert = d; best = b; } }); return best; }
  const sicht = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) schichtMalen(e.target); }), { rootMargin: '300px' });
  function seitenBeobachten() { sicht.disconnect(); document.querySelectorAll('#seiten > .seite').forEach((el) => sicht.observe(el)); }

  function setzen(w, opt) {
    if (w && an && direkt && !akt) { setzen(false); } if (w === an) return; if (!w && akt) { const a = akt; if (geaendert(a)) { uebernehmen().then(() => setzen(false)); return; } schliessen(); }
    an = w; direkt = w && !!(opt && opt.direkt); schichtMalen.zu = false; document.body.classList.toggle('wpp-ta-an', an); document.body.classList.toggle('wpp-ta-direkt', direkt); if (!w) zoomZurueck();
    if (an) { if (D().marker && D().marker.aktiv) D().markierenAus(); leisteBauen(); seitenBeobachten(); beob = new MutationObserver((m) => { if (m.some((x) => x.target.id === 'seiten')) { seitenBeobachten(); wiederAuf(); } }); beob.observe($('seiten'), { childList: true }); U().gesicht({ familie: 'sans' }).catch(() => {}); }
    else { sicht.disconnect(); if (beob) beob.disconnect(); document.querySelectorAll('.wpp-ta-lage').forEach((x) => x.remove()); if (leiste) leiste.remove(); leiste = null; }
    platz(); if (D().werkzeugeZeigen) D().werkzeugeZeigen();
  }
  const platz = () => { const ed = $('sc-ed'); if (ed) ed.style.setProperty('--wpp-ta-u', leiste ? leiste.offsetHeight + 8 + 'px' : '0px'); document.body.style.setProperty('--wpp-ta-u2', leiste ? leiste.offsetHeight + 12 + 'px' : '0px'); };
  async function leisteBauen() {
    if (direkt) return;   // eine Zeile ohne Werkzeug: unten steht nichts
    if (!leiste) { leiste = document.createElement('div'); leiste.id = 'wppTextLeiste'; leiste.className = 'wpp-ta-leiste'; leiste.setAttribute('role', 'toolbar'); leiste.setAttribute('aria-label', T('feld')); leiste.dataset.keinUe = ''; leiste.dataset.fusszeile = ''; document.body.append(leiste); }
    const s = S(), id = s.doc && s.doc.id, l = schritte[schritte.length - 1], hat = id ? await DB().get('files', id + VOR).catch(() => null) : null; if (!leiste) return; leiste.dir = spr() === 3 ? 'rtl' : 'ltr';
    leiste.innerHTML = `<span class="wpp-ta-hin">${esc(T('hinweis'))}</span>` + (l && l.id === id && s.bytes === l.nach ? `<button type="button" class="wpp-pille28" data-ta="rueck">${esc(T('rueck'))}</button>` : '') + (hat ? `<button type="button" class="wpp-pille28" data-ta="original">${esc(T('original'))}</button>` : '') + `<button type="button" class="wpp-pille28 wpp-ta-fertig" data-ta="fertig">${esc(T('fertig'))}</button>`;
    leiste.onclick = (e) => { const b = e.target.closest('[data-ta]'); if (!b || laeuft) return; ({ rueck: rueckgaengig, original: originalZurueck, fertig: () => setzen(false) })[b.dataset.ta](); }; platz();
  }

  /* ---------- Schreiben an Ort und Stelle ---------- */
  const geaendert = (a) => !!a && (a.eingabe.value.replace(/\s+$/, '') !== a.z.text || (!!a.stil && !a.nurSchicht));
  function farbeCss(z) { const m = /([\d. -]+)\s+(rg|g|k|sc|scn)\s*$/.exec(String(z.farbe || '')), v = m ? m[1].trim().split(/\s+/).map(Number) : []; const c = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255); if (v.length === 1) return `rgb(${c(v[0])},${c(v[0])},${c(v[0])})`; if (v.length === 3) return `rgb(${v.map(c)})`; if (v.length === 4) return `rgb(${[0, 1, 2].map((k) => c((1 - v[k]) * (1 - v[3])))})`; return '#111'; }
  /* Grund der Zeile (häufigste Farbe; der Rand allein träfe in Tabellen die Linien), nur für die Dauer des Schreibens (die Datei wird nicht übermalt). */
  function grundFarbe(el, g) { try { const c = el.querySelector('canvas'), x = c.getContext('2d'), px = Math.max(0, Math.round(g.x / 100 * c.width) - 3), py = Math.max(0, Math.round(g.y / 100 * c.height) - 2), w = Math.min(c.width - px, Math.round(g.b / 100 * c.width) + 6), h = Math.min(c.height - py, Math.round(g.h / 100 * c.height) + 4), d = x.getImageData(px, py, w, h).data, z = new Map(); let best = null; for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 200) continue; const q = (d[k] >> 3) << 10 | (d[k + 1] >> 3) << 5 | d[k + 2] >> 3, e = z.get(q) || [0, 0, 0, 0]; e[0]++; e[1] += d[k]; e[2] += d[k + 1]; e[3] += d[k + 2]; z.set(q, e); if (!best || e[0] > best[0]) best = e; } return best ? `rgb(${[1, 2, 3].map((k) => Math.round(best[k] / best[0]))})` : '#fff'; } catch { return '#fff'; } }
  async function oeffnen(el, i, z, knopf, tipp) {
    if (laeuft || oeffnend || wechsel()) return; if (akt) { if (akt.z === z) return; if (geaendert(akt)) { const t = z.text, ok = await uebernehmen(); if (!ok) return; const neu = await bisSchicht(i, t); if (neu) neu.click(); return; } schliessen(); }
    if (!sigGefragt.has(S().doc.id) && TA().unterschrieben(S().bytes)) { const id = S().doc.id; if (!await frage(T('sigTitel'), T('sigText'), T('sigJa')) || !offen(id) || !knopf.isConnected || akt) return; sigGefragt.add(id); }   // vor dem ersten Schreiben, nicht erst danach
    oeffnend = true; let frei = null, grund = null; const id0 = S().doc.id;
    try {
      grund = grundFarbe(el, lageIn(z, S().doc.pages[i])); const uhr = setTimeout(() => meldung(T('moment')), 500); try { frei = await window.WPPOcr.halten(); } finally { clearTimeout(uhr); }
      if (!offen(id0) || !an) { frei(); return; }
      await heran(i, z);
      if (!el.isConnected || !knopf.isConnected || !el.querySelector('.wpp-ta-lage') || (el.querySelector('.wpp-ta-lage').zeilen !== await zeilenVon(i))) { const n = await wiederFinden(i, z); if (!n) { frei(); if (offen(id0)) meldung(T('seitdem')); return; } ({ el, z, knopf } = n); }
      if (!offen(id0) || !an) { frei(); return; }
    } catch (e) { if (frei) frei(); console.warn('Text ändern', e); meldung(T('fehler')); return; } finally { oeffnend = false; if (direkt && !frei) setTimeout(direktEnde); }
    const s = S(), g = lageIn(z, s.doc.pages[i]), px = el.clientHeight * g.h / 100, lage = el.querySelector('.wpp-ta-lage'), klein = px / 1.1 < 9;
    const box = document.createElement('div'); box.className = 'wpp-ta-box'; box.style.cssText = `left:${g.x}%;top:${g.y}%;min-width:${g.b}%;height:${g.h}%;font-size:${px / 1.1}px;color:${farbeCss(z)};background:${grund};--grund:${grund};` + (Math.abs(g.winkel) > 0.05 ? `transform:rotate(${g.winkel}deg)` : '');
    const pille = document.createElement('div'); pille.className = 'wpp-ta-pille'; pille.dataset.keinUe = ''; pille.dir = 'ltr'; const eingabe = document.createElement('input'); eingabe.type = 'text'; eingabe.value = z.text; eingabe.className = 'wpp-ta-feld'; eingabe.setAttribute('aria-label', T('feld')); eingabe.autocomplete = 'off'; eingabe.spellcheck = false; eingabe.setAttribute('enterkeyhint', 'done');
    const spiegel = document.createElement('span'); spiegel.className = 'wpp-ta-spiegel'; spiegel.textContent = z.text; box.append(spiegel); if (!klein) box.append(eingabe);
    pille.innerHTML = `<button type="button" class="wpp-ta-k ok" data-ta-ok aria-label="${esc(T('ok'))}" title="${esc(T('ok'))}">✓</button><button type="button" class="wpp-ta-k" data-ta-weg aria-label="${esc(T('weg'))}" title="${esc(T('weg'))}">×</button>` + (z.art === 'scan' ? `<button type="button" class="wpp-ta-nur" data-ta-nur aria-pressed="false" title="${esc(T('nurInfo'))}">${esc(T('nur'))}</button>` : ''); if (klein) { pille.prepend(eingabe); pille.classList.add('gross'); }
    lage.dataset.offen = '1'; lage.classList.add('schreibt'); knopf.classList.add('auf'); lage.append(box); document.body.append(pille); akt = { el, i, z, box, pille, eingabe, spiegel, knopf, lage, id: s.doc.id, bytes: s.bytes, frei };
    if (!alt('ohneAuswahl') && z.art !== 'bild') schriftWahl(akt); else gesichtSetzen(akt, z.schrift || { familie: 'sans' });
    eingabe.addEventListener('input', () => { spiegel.textContent = eingabe.value || ' '; markeZeigen(); pilleLage(); });
    eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); uebernehmen(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); schliessen(); direktEnde(); } });
    pille.querySelector('[data-ta-ok]').onclick = () => uebernehmen(); pille.querySelector('[data-ta-weg]').onclick = () => { schliessen(); direktEnde(); }; const nur = pille.querySelector('[data-ta-nur]'); if (nur) nur.onclick = () => { akt.nurSchicht = !akt.nurSchicht; nur.setAttribute('aria-pressed', String(!!akt.nurSchicht)); const w = pille.querySelector('[data-ta-schrift]'); if (w) { w.disabled = akt.nurSchicht; pille.querySelector('.wpp-ta-reihe').hidden = true; w.setAttribute('aria-expanded', 'false'); } eingabe.focus(); }; box.addEventListener('click', (e) => { e.stopPropagation(); eingabe.focus(); });
    const stand = tipp ? zeichenBei(spiegel, el, tipp) : eingabe.value.length;
    pilleLage(); eingabe.focus({ preventScroll: true }); eingabe.setSelectionRange(stand, stand); markeZeigen(); pilleLage();
  }
  /* ---------- Schrift von Hand (Klaus über HS-WPP, 1.0.33): stimmt die erkannte Schrift nicht, stellt man sie hier um ---------- */
  const FAMILIEN = ['sans', 'serif', 'mono', 'calibri'], gleichStil = (a, b) => a.familie === b.familie && !!a.fett === !!b.fett && !!a.kursiv === !!b.kursiv;
  function gesichtSetzen(a, st) { U().gesicht(st).then((n) => { a.box.style.fontFamily = `"${n}", sans-serif`; if (akt === a) pilleLage(); }).catch(() => {}); }
  function schriftWahl(a) {
    const knopf = document.createElement('button'), reihe = document.createElement('span'); knopf.type = 'button'; knopf.className = 'wpp-ta-k wpp-ta-schrift'; knopf.dataset.taSchrift = ''; knopf.textContent = 'Aa'; knopf.setAttribute('aria-expanded', 'false'); knopf.setAttribute('aria-label', T('schrift')); knopf.title = T('schrift'); reihe.className = 'wpp-ta-reihe'; reihe.hidden = true;
    reihe.innerHTML = FAMILIEN.map((f) => `<button type="button" class="wpp-ta-k wpp-ta-schrift" data-ta-familie="${f}" aria-label="${esc(T('s_' + f))}" title="${esc(T('s_' + f))}">Aa</button>`).join('') + ['fett', 'kursiv'].map((k) => `<button type="button" class="wpp-ta-k wpp-ta-schrift ${k}" data-ta-stil="${k}" aria-label="${esc(T(k))}" title="${esc(T(k))}">${T(k + 'Z')}</button>`).join('');
    a.pille.insertBefore(knopf, a.pille.querySelector('[data-ta-nur]')); a.pille.append(reihe);
    const zeigen = () => { const st = a.stil || a.erkannt; reihe.querySelectorAll('[data-ta-familie]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.taFamilie === st.familie))); reihe.querySelectorAll('[data-ta-stil]').forEach((b) => b.setAttribute('aria-pressed', String(!!st[b.dataset.taStil]))); knopf.setAttribute('aria-pressed', String(!!a.stil)); };
    a.stilSetzen = (st) => { a.stil = st && !gleichStil(st, a.erkannt) ? st : null; gesichtSetzen(a, a.stil || a.erkannt); zeigen(); };
    const auf = (w) => { reihe.hidden = !w; knopf.setAttribute('aria-expanded', String(w)); a.platz = null; if (akt === a) pilleLage(); };
    knopf.onclick = () => { auf(reihe.hidden); a.eingabe.focus({ preventScroll: true }); };
    reihe.onclick = (e) => { const b = e.target.closest('button'); if (!b || laeuft) return; const st = Object.assign({}, a.stil || a.erkannt); if (b.dataset.taFamilie) st.familie = b.dataset.taFamilie; else st[b.dataset.taStil] = !st[b.dataset.taStil]; a.stilSetzen(st); a.eingabe.focus({ preventScroll: true }); };
    FAMILIEN.forEach((f) => U().gesicht({ familie: f }).then((n) => { reihe.querySelector(`[data-ta-familie="${f}"]`).style.fontFamily = `"${n}"`; }).catch(() => {}));
    const st = a.z.schrift || { familie: 'sans' }; a.erkannt = { familie: st.familie || 'sans', fett: !!st.fett, kursiv: !!st.kursiv }; a.stilSetzen(null);
    // am Scan wird die Schrift erst jetzt aus den Schriftpunkten erkannt; wer schneller umstellt, behält seine Wahl
    if (a.z.art === 'scan') a.erkennt = auftragVon(a).then((o) => TA().schriftErkennen(o, U())).then((r) => { if (akt !== a) return; a.fertigErkannt = true; if (!r) return; a.erkannt = { familie: r.familie, fett: r.fett, kursiv: r.kursiv }; a.stilSetzen(a.stil); }).catch((e) => console.warn('Schrift erkennen', e));
  }
  async function auftragVon(a) { const d = await lageDaten(a.i); return { bytes: a.bytes, seite: a.i, zeile: a.z, mass: d.mass, woerter: d.woerter, gelesen: d.gelesen, zeilen: (await zeilenVon(a.i)).zeilen }; }
  /* ---------- Heranzoomen, Stelle halten ---------- */
  const flaeche = () => $('edFlaeche');
  /** Stelle in Prozent der Seite: übersteht Zoom und Rollen. */
  const stelle = (el, x, y) => { const r = el.getBoundingClientRect(); return [(x - r.left) / r.width * 100, (y - r.top) / r.height * 100]; };
  /* Der freie Platz für Zeile und ✓ ×: unter dem Dokumentkopf, neben bzw. über der Werkzeugleiste, über der Bildschirmtastatur. */
  function freiraum() {
    const f = flaeche().getBoundingClientRect(), vv = window.visualViewport, u = vv ? vv.offsetTop + vv.height : innerHeight, r = { l: Math.max(0, f.left), r: Math.min(innerWidth, f.right), o: Math.max(0, f.top), u: Math.min(u, innerHeight) }, w = $('wppWzLeiste');
    const q = w && !w.hidden && w.offsetWidth ? w.getBoundingClientRect() : null; if (q && !alt('ueberLeiste')) { if (q.width > q.height && q.top > innerHeight / 2) r.u = Math.min(r.u, q.top); else if (q.left > innerWidth / 2) r.r = Math.min(r.r, q.left); else r.l = Math.max(r.l, q.right); } return r;
  }
  /* Unter 13 px ist die Zeile nicht zu lesen: Ansicht so weit heranholen, dass die Schrift 16 px hoch ist, Zeile ins obere Drittel. Nach dem Ändern
     steht die Ansicht wieder wie vorher. */
  async function heran(i, z) {
    let el = document.querySelector(`#seiten > .seite[data-i="${i}"]`); const f = flaeche(), g = lageIn(z, S().doc.pages[i]), px = el.clientHeight * g.h / 100 / 1.1;
    if (px < 13 && !alt('ohneHeran')) { const jetzt = D().aktZoom(); if (!vorZoom) vorZoom = { id: S().doc.id, zoom: jetzt, oben: f.scrollTop, links: f.scrollLeft }; await D().zoomSetzen(Math.min(3, jetzt * 16 / px)); el = document.querySelector(`#seiten > .seite[data-i="${i}"]`); }
    const r = el.getBoundingClientRect(), p = freiraum(), y = r.top + r.height * g.y / 100, h = r.height * g.h / 100, x = r.left + r.width * g.x / 100; if (y < p.o + 8 || y + h > p.u - 48 || vorZoom) f.scrollTop += y - (p.o + (p.u - p.o) * 0.3); if (x < p.l + 4 || vorZoom) f.scrollLeft += x - (p.l + 12);
  }
  function zoomZurueck() { const v = vorZoom; vorZoom = null; if (!v || !offen(v.id)) return; Promise.resolve(D().zoomSetzen(v.zoom)).then(() => { if (!offen(v.id)) return; flaeche().scrollTop = v.oben; flaeche().scrollLeft = v.links; }); }
  /** Dieselbe Zeile nach Neuzeichnen oder neuem Stand der Datei (Textschicht): gleicher Text, nächste Höhe. */
  async function wiederFinden(i, z) {
    for (let n = 0; n < 40 && an; n++) {
      const el = document.querySelector(`#seiten > .seite[data-i="${i}"]`); if (el) { await schichtMalen(el); const l = el.querySelector(':scope > .wpp-ta-lage'), s = S().doc.pages[i];
        if (l && l.zeilen === await zeilenVon(i)) { const y = lageIn(z, s).y, k = l.zeilen.zeilen.map((q, k) => [q.text === z.text ? Math.abs(lageIn(q, s).y - y) : 99, k]).sort((a, b) => a[0] - b[0])[0]; return k && k[0] < 2 ? { el, z: l.zeilen.zeilen[k[1]], knopf: l.querySelector(`.wpp-ta-z[data-k="${k[1]}"]`) } : null; } }
      await new Promise((r) => setTimeout(r, 50)); }
    return null;
  }
  const strecke = (spiegel, n) => { const t = spiegel.firstChild; if (!t) return null; const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, Math.min(n, t.length)); const q = r.getBoundingClientRect(), b = spiegel.getBoundingClientRect(); return n ? q.right : b.left; };
  function zeichenBei(spiegel, el, tipp) { const x = el.getBoundingClientRect().left + el.clientWidth * tipp[0] / 100, n = spiegel.textContent.length; let best = n, d = 1e9; for (let k = 0; k <= n; k++) { const w = Math.abs(strecke(spiegel, k) - x); if (w < d) { d = w; best = k; } } return best; }
  /* Lange Zeilen: die Ansicht rollt mit der Schreibmarke mit. */
  function markeZeigen() { if (!akt || !akt.box.contains(akt.eingabe)) return; const x = strecke(akt.spiegel, akt.eingabe.selectionEnd || 0), p = freiraum(), f = flaeche(); if (x == null) return; if (x > p.r - 28) f.scrollLeft += x - (p.r - 72); else if (x < p.l + 12) f.scrollLeft += x - (p.l + 72); }
  document.addEventListener('selectionchange', () => { if (akt && document.activeElement === akt.eingabe) { markeZeigen(); pilleLage(); } });

  /* ---------- Doppeltipp beim Lesen ---------- */
  function direktEnde() { if (direkt && !akt && !laeuft && !oeffnend) setzen(false); }
  // Tipp daneben beendet: Geändertes wird übernommen (wie beim Tipp auf eine andere Zeile), „Rückgängig“ steht im Hinweis
  document.addEventListener('click', (e) => { if (!direkt || !akt || laeuft || !e.target.closest || !e.target.closest('#edFlaeche') || e.target.closest('.wpp-ta-box, .wpp-ta-pille, dialog')) return; uebernehmen(); }, true);
  // Steht an der Stelle etwas? Deutlich dunkler als das Papier ringsum (graues Papier, dünne Schrift)
  const dunkel = (el, x, y) => { try { const c = el.querySelector('canvas'), r = el.getBoundingClientRect(), f = c.width / r.width, w = Math.round(70 * f), h = Math.round(20 * f), d = c.getContext('2d').getImageData(Math.round((x - r.left) * f - w / 2), Math.round((y - r.top) * f - h / 2), w, h).data, l = []; for (let k = 0; k < d.length; k += 4) if (d[k + 3] >= 200) l.push(d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11); if (l.length < 20) return false; const hell = l.slice().sort((a, b) => a - b)[l.length >> 1], n = l.filter((v) => v < hell - 45).length; return n / l.length > 0.01; } catch { return false; } };
  /** Liegt die Stelle auf einem Wort (oder in der Lücke zwischen zweien derselben Zeile)? Nur aus dem Seitentext, ohne die Datei zu lesen: billig. */
  function aufZeile(woerter, el, [px, py]) {
    const W = el.clientWidth / 100, H = el.clientHeight / 100, x = px * W, y = py * H, q = woerter.filter((w) => { const h = w[4] * H, m = (w[2] + w[4] / 2) * H; return Math.abs(y - m) <= Math.max(h / 2, 9); }); if (!q.length) return false;
    const links = Math.max(-1e9, ...q.filter((w) => w[1] * W <= x).map((w) => (w[1] + w[3]) * W)), rechts = Math.min(1e9, ...q.filter((w) => w[1] * W > x).map((w) => w[1] * W)), h = Math.max(...q.map((w) => w[4] * H)); return x - links <= 8 || rechts - x <= 8 || rechts - links <= h * 1.5;
  }
  let lesend = false, pruefend = false, geht = 0;   // geht: eine Zeile ist gerade im Aufgehen
  /** Von native-dokument.js gerufen. true = der Doppeltipp gehört dem Text, false = dort zoomen. */
  async function doppelTipp(x, y) { if (pruefend) return true; pruefend = true; try { return await tippen(x, y); } finally { pruefend = false; } }   // Finger melden zweimal: pointerup und dblclick
  async function tippen(x, y) {
    const s = S(); if (lesend || oeffnend || laeuft || akt || (geht && !alt('zweiterTippZoomt'))) return true; if (an || !s || !s.doc || !window.WPPOcr) return false;
    const el = [...document.querySelectorAll('#seiten > .seite')].find((e) => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (!el) return false;
    const i = +el.dataset.i, id = s.doc.id, p = stelle(el, x, y), d = await lageDaten(i), neu = !d.gelesen && d.woerter.reduce((n, w) => n + String(w[0]).trim().length, 0) < 20;
    if (!offen(id)) return true;
    if (neu && !alt('nurGelesen')) { if (!dunkel(el, x, y)) return false; lesenUndOeffnen(i, id, p); return true; }
    if (!aufZeile(d.woerter, el, p)) return false; direktOeffnen(i, id, p); return true;
  }
  async function direktOeffnen(i, id, p) {
    geht++; try {
      const r = await zeilenVon(i); if (!offen(id)) return; if (r.zu) { meldung(T('verschluesselt')); return; }
      setzen(true, { direkt: true }); const el = document.querySelector(`#seiten > .seite[data-i="${i}"]`); await schichtMalen(el); const l = el.querySelector(':scope > .wpp-ta-lage'), q = el.getBoundingClientRect(), n = l && naechste(l, q.left + q.width * p[0] / 100, q.top + q.height * p[1] / 100, 14);
      if (!n) { setzen(false); meldung(T('hierNichts')); return; } await oeffnen(el, i, l.zeilen.zeilen[+n.dataset.k], n, p); direktEnde();
    } catch (e) { console.warn('Text ändern', e); setzen(false); meldung(T('fehler')); } finally { geht--; }
  }
  /* Seite noch nicht gelesen: nur diese Seite lesen, an der getippten Stelle steht solange „Seite wird gelesen …“, danach geht die Zeile auf. */
  async function lesenUndOeffnen(i, id, p) {
    lesend = true; const el = () => document.querySelector(`#seiten > .seite[data-i="${i}"]`), z = document.createElement('div'); z.className = 'wpp-ta-liest'; z.setAttribute('role', 'status'); z.dataset.keinUe = ''; z.dir = spr() === 3 ? 'rtl' : 'ltr'; z.innerHTML = `<i aria-hidden="true"></i><span>${esc(T('liest'))}</span>`;
    const setze = () => { const e = el(); if (e && z.parentNode !== e) { z.style.top = p[1] + '%'; e.append(z); const r = e.getBoundingClientRect(), f = freiraum(), x = Math.max(f.l + 4, Math.min(f.r - z.offsetWidth - 4, r.left + r.width * p[0] / 100 - z.offsetWidth / 2)); z.style.left = x - r.left + 'px'; } }; setze(); const uhr = setInterval(setze, 300);
    let n = null, fehler = false; try { n = await window.WPPOcr.seiteLesen(i); } catch (e) { fehler = true; console.warn('Seite lesen', e); } finally { clearInterval(uhr); z.remove(); lesend = false; }
    geht++; try { if (!offen(id)) return; const e = el(); if (fehler || n == null || !e) { meldung(T('leseFehler')); return; } einmalGezeigt();
    const d = await lageDaten(i); if (!aufZeile(d.woerter, e, p)) { meldung(T('hierNichts')); return; }
    const r = e.getBoundingClientRect(), y = r.top + r.height * p[1] / 100, f = freiraum(); if (y < f.o || y > f.u || an) { meldung(T('einmal')); return; } // inzwischen weitergeblättert
    direktOeffnen(i, id, p); } finally { geht--; }
  }
  /* Einmal je Gerät nach dem Lesen: so findet man es. */
  const EINMAL = 'wpp_text_hinweis_v1', zuvor = new Map(); const einmalGezeigt = () => { try { localStorage.setItem(EINMAL, '1'); } catch { /* egal */ } };
  document.addEventListener('wpp:textstand', (e) => {
    const { id, art } = e.detail, war = zuvor.get(id); zuvor.set(id, art); if (art !== 'gelesen' || war !== 'offen') return; try { if (localStorage.getItem(EINMAL)) return; } catch { return; }
    let n = 0; const uhr = setInterval(() => { if (++n > 40 || !offen(id)) { clearInterval(uhr); return; } if (an || lesend || window.WPPOcr.kernLiest() || !$('wppOcrZeile') || !$('wppOcrZeile').hidden) return; clearInterval(uhr); einmalGezeigt(); meldung(T('einmal')); }, 250);
  });

  /* ✓ × an die nächste freie Stelle: neben der Zeile, sonst dort, wo sie am wenigsten Schrift verdeckt (Klaus über HS-WPP: nie die nächste Zeile).
     Immer im freien Raum: neben der Werkzeugleiste, über der Bildschirmtastatur. Beim Schreiben bleibt sie stehen, solange sie nicht im Weg ist. */
  function pilleLage() {
    if (!akt) return; const r = akt.box.getBoundingClientRect(), p = akt.pille, f = freiraum(), gross = p.classList.contains('gross'); if (gross) p.style.maxWidth = f.r - f.l - 8 + 'px'; const w = p.offsetWidth, h = p.offsetHeight, l0 = f.l + 4, l1 = Math.max(l0, f.r - w - 4), o0 = f.o + 4, o1 = Math.max(o0, f.u - h - 4);
    const texte = [...document.querySelectorAll('.wpp-ta-z')].filter((b) => b !== akt.knopf).map((b) => b.getBoundingClientRect()).filter((q) => q.bottom > f.o && q.top < f.u && q.right > f.l && q.left < f.r), marke = strecke(akt.spiegel, akt.eingabe.selectionEnd || 0) || r.left;
    const schnitt = (x, y, q, m) => Math.max(0, Math.min(x + w, q.right + m) - Math.max(x, q.left - m)) * Math.max(0, Math.min(y + h, q.bottom + m) - Math.max(y, q.top - m)); let best = null, wert = Infinity;
    const xs = [r.right + 10, l0, l1, marke - w / 2, r.left].map((x) => Math.max(l0, Math.min(l1, x))), ys = [r.top + (r.height - h) / 2]; for (let k = 0; k <= 20; k++) ys.push(r.bottom + 6 + k * 8, r.top - h - 6 - k * 8);
    for (const y of ys) { if (y < o0 || y > o1) continue; for (const x of xs) { if (schnitt(x, y, r, 4)) continue; let k = alt('pilleEgal') ? 0 : texte.reduce((s, q) => s + schnitt(x, y, q, 0), 0) * 4; const dx = Math.max(0, marke - x - w, x - marke), dy = Math.max(0, r.top - y - h, y - r.bottom); k += dy * 3 + dx * 0.6 + (y < r.top ? 6 : 0); if (akt.platz && Math.abs(akt.platz[0] - x) < 2 && Math.abs(akt.platz[1] - (y - r.top)) < 2) k -= 60; if (k < wert) { wert = k; best = [x, y]; } } }
    if (!best) best = [Math.max(l0, Math.min(l1, r.left)), Math.max(o0, Math.min(o1, r.bottom + 6))]; akt.platz = [best[0], best[1] - r.top]; p.style.left = Math.round(best[0]) + 'px'; p.style.top = Math.round(best[1]) + 'px';
  }
  ['resize', 'scroll'].forEach((e) => window.addEventListener(e, () => pilleLage(), true)); if (window.visualViewport) window.visualViewport.addEventListener('resize', () => pilleLage());
  function schliessen() { if (!akt) return; const a = akt; akt = null; if (a.frei) a.frei(); a.box.remove(); a.pille.remove(); a.knopf.classList.remove('auf'); a.lage.classList.remove('schreibt'); delete a.lage.dataset.offen; }
  /* Zeichnet der Kern dasselbe Dokument neu (Texterkennung fertig, Datei nachgesehen), verschwindet die Seite samt Eingabe: dieselbe Zeile wieder öffnen,
     mit dem, was schon geschrieben ist. */
  async function wiederAuf() {
    const a = akt; if (!a || a.el.isConnected || laeuft || !offen(a.id)) return; const wert = a.eingabe.value, von = a.eingabe.selectionStart, bis = a.eingabe.selectionEnd, nur = a.nurSchicht, stil = a.stil; schliessen();
    const b = await bisSchicht(a.i, a.z.text); if (!b || akt || !an || !offen(a.id)) { if (wert !== a.z.text) meldung(T('weiter') + ' ' + wert); direktEnde(); return; }
    const el = b.closest('.seite'); await oeffnen(el, a.i, el.querySelector(':scope > .wpp-ta-lage').zeilen.zeilen[+b.dataset.k], b); if (!akt || akt.i !== a.i) return; akt.eingabe.value = wert; akt.eingabe.dispatchEvent(new Event('input')); akt.eingabe.setSelectionRange(von, bis); if (stil && akt.stilSetzen) akt.stilSetzen(stil); if (nur) { const k = akt.pille.querySelector('[data-ta-nur]'); if (k) k.click(); }
  }
  async function bisSchicht(i, text) { for (let n = 0; n < 60; n++) { await new Promise((r) => setTimeout(r, 50)); const b = [...document.querySelectorAll(`#seiten > .seite[data-i="${i}"] .wpp-ta-z`)].find((x) => x.getAttribute('aria-label') === T('zeile') + text); if (b) return b; } return null; }
  function frage(titel, text, ja) { return new Promise((fertig) => { const d = document.createElement('dialog'); d.className = 'wpp-ta-frage'; d.dataset.keinUe = ''; d.dir = spr() === 3 ? 'rtl' : 'ltr'; d.innerHTML = `<h2>${esc(titel)}</h2><p>${esc(text)}</p><div class="wpp-ta-frage-k"><button type="button" class="wpp-pille28" data-nein>${esc(T('abbrechen'))}</button><button type="button" class="wpp-pille28 wpp-ta-fertig" data-ja>${esc(ja)}</button></div>`; document.body.append(d); const zu = (w) => { d.close(); d.remove(); fertig(w); }; d.querySelector('[data-ja]').onclick = () => zu(true); d.querySelector('[data-nein]').onclick = () => zu(false); d.addEventListener('cancel', (e) => { e.preventDefault(); zu(false); }); d.showModal(); }); }

  /* ---------- Übernehmen ---------- */
  async function uebernehmen() {
    if (!akt || laeuft) return false; const a = akt, neu = a.eingabe.value.normalize('NFC').replace(/\s+$/, ''); if (!geaendert(a)) { schliessen(); setTimeout(direktEnde); return true; }
    laeuft = true; a.pille.classList.add('rechnet'); a.eingabe.readOnly = true;
    try {
      if (!offen(a.id) || S().bytes !== a.bytes) throw new Error('gewechselt');
      const e = await rechnen(a, neu); if (!e) return false;
      await ablegen(a, e, neu); setTimeout(direktEnde); return true;
    } catch (e) {
      console.warn('Text ändern', e); meldung(e.zuLang ? T('zuLang') : e.zeichen ? T('zeichen') + e.zeichen.join(' ') : /encrypt/i.test(e.message) ? T('verschluesselt') : T('fehler')); return false;
    } finally { laeuft = false; if (akt === a) { a.pille.classList.remove('rechnet'); a.eingabe.readOnly = false; } }
  }
  const sigGefragt = new Set();
  async function rechnen(a, neu) {
    const auftrag = Object.assign(await auftragVon(a), { neu, stil: a.nurSchicht ? null : a.stil });
    if (a.nurSchicht) return TA().berichtigen(auftrag, U());
    const versuch = async (mehr) => { try { return await TA().aendern(Object.assign({}, auftrag, mehr), U()); } catch (e) {
      if (!e.zuLang || !e.moeglich || !await frage(T('engTitel'), T('engText', Math.round(e.moeglich.eng * e.moeglich.klein * 100)), T('engJa'))) { if (e.zuLang && e.moeglich) return null; throw e; } return TA().aendern(Object.assign({}, auftrag, mehr, { eng: true }), U()); } };
    if (a.z.art !== 'bild') try { return await versuch({}); } catch (e) { if (e.zuLang || e.zeichen || /encrypt/i.test(e.message)) throw e; console.warn('Text ändern: Notweg', e); TA().diag.grund = e.unsicher || e.message; }
    if (!await frage(T('bildTitel'), T('bildText', a.i + 1), T('bildJa'))) return null;
    return versuch({ alsBild: true });
  }

  /* ---------- Ablegen, Rückgängig, Original ---------- */
  async function vorschau(bytes) { try { const s = S().doc.pages[0], g = await U().zeichnen(bytes, 0, 260 / s.w); return g.c.toDataURL('image/jpeg', 0.7); } catch { return null; } }
  async function ablegen(a, e, neu) {
    if (e.gleich) { schliessen(); return; }
    const s = S(), rec = await recVon(a.id), recNeu = rec && Array.isArray(rec.seiten) ? Object.assign({}, rec, { seiten: rec.seiten.slice() }) : null;
    if (recNeu && e.woerter) recNeu.seiten[a.i] = e.woerter;
    if (!offen(a.id) || s.bytes !== a.bytes) throw new Error('gewechselt');
    const vorher = await DB().get('files', a.id + VOR).catch(() => null); if (!vorher && !alt('ohneOriginal')) { window.WPPOcr.loeschenMit(DB()); await DB().put('files', { id: a.id + VOR, bytes: a.bytes, texte: rec && rec.seiten ? rec.seiten : null, seiten: s.doc.pages.length }); }
    const thumb = a.i === 0 ? await vorschau(e.bytes) : null, altThumb = s.doc.thumb; // die Eingabe bleibt stehen, bis abgelegt und neu gezeichnet ist – sonst blitzt der alte Text auf
    try { await D().bytesAblegen(e.bytes, 'Text', a.bytes, recNeu); } catch (x) { if (!vorher) await DB().del('files', a.id + VOR); throw x; } await window.WPPDocAendern(a.id, (x) => { x.wppText = { am: new Date().toISOString() }; if (thumb) x.thumb = thumb; });
    schritte.push({ id: a.id, vor: a.bytes, nach: e.bytes, rec, thumb: thumb ? altThumb : null, erst: !vorher }); while (schritte.length > 20) schritte.shift(); if (akt === a) schliessen(); speicher = { bytes: null, seiten: new Map() };
    window.WPPText.letzte = { art: e.art, info: e.info || null }; if (offen(a.id) && !a.still) { meldung((e.art === 'textschicht' ? T('berichtigt') : neu ? T('geaendert') : T('geloescht')) + (e.hinweise && e.hinweise.length ? ' ' + e.hinweise.map((h) => T('h_' + h)).join(' ') : ''), rueckgaengig); if (an) { seitenBeobachten(); leisteBauen(); } }
    return schritte[schritte.length - 1];
  }
  const gleich = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((v, k) => v === b[k]));   // neu geöffnet: andere Kopie, gleicher Inhalt
  async function rueckgaengig(schritt, still) {
    const l = schritt && schritt.nach ? schritt : schritte[schritte.length - 1], s = S(); if (!l || !offen(l.id)) return false; if (!gleich(s.bytes, l.nach)) { if (!still) meldung(T('seitdem')); return false; } if (laeuft) return false; laeuft = true; let ja = false;
    try { if (akt) schliessen(); await D().bytesAblegen(l.vor, 'Text', s.bytes, l.rec); const wo = schritte.indexOf(l); if (wo >= 0) schritte.splice(wo, 1); ja = true; await window.WPPDocAendern(l.id, (x) => { if (l.thumb) x.thumb = l.thumb; if (l.erst) delete x.wppText; }); if (l.erst) await DB().del('files', l.id + VOR); speicher = { bytes: null, seiten: new Map() }; if (!still) meldung(T('zurueck')); if (an) { seitenBeobachten(); leisteBauen(); } } catch (e) { console.warn(e); if (!still) meldung(T('seitdem')); } finally { laeuft = false; }
    return ja;
  }
  /* ---------- Für den Copilot ✦: dieselbe Rechnung wie von Hand, ohne Eingabefeld ---------- */
  /** Eindeutige Stelle `alt` in EINER Zeile der Seite i → { zeile, neu (ganze Zeile mit der Änderung), lage } oder { grund }. */
  async function stelleVon(i, alt, neu) {
    const r = await zeilenVon(i); if (r.zu) return { grund: 'Diese PDF ist geschützt, ihr Text lässt sich nicht ändern.' }; if (!r.zeilen.length) return { grund: 'Auf dieser Seite gibt es noch keinen gelesenen Text. Die Person kann die Texterkennung einschalten (Knopf OCR).' };
    const glatt = (t) => String(t).normalize('NFC').replace(/\s+/g, ' ').trim(), a = glatt(alt), w = /[\p{L}\p{N}]/u, treffer = []; if (!a) return { grund: 'Der jetzige Text fehlt.' };
    for (const z of r.zeilen) { const t = glatt(z.text); for (let k = t.indexOf(a); k >= 0; k = t.indexOf(a, k + 1)) if (!(w.test(a[0]) && k && w.test(t[k - 1])) && !(w.test(a[a.length - 1]) && w.test(t[k + a.length] || ''))) treffer.push({ zeile: z, neu: (t.slice(0, k) + glatt(neu) + t.slice(k + a.length)).replace(/ {2,}/g, ' ').trim() }); }
    if (!treffer.length) return { grund: 'Dieser Text steht so nicht in einer Zeile der Seite. Nimm ihn genau so, wie seite_lesen ihn zeigt, und nur aus einer Zeile.' }; if (treffer.length > 1) return { grund: `Dieser Text steht ${treffer.length}-mal auf der Seite. Nimm mehr Text aus derselben Zeile dazu, damit er eindeutig ist.` };
    if (treffer[0].neu === glatt(treffer[0].zeile.text)) return { grund: 'Der neue Text ist derselbe wie der alte.' }; return Object.assign(treffer[0], { lage: treffer[0].zeile.lage || lageIn(treffer[0].zeile, S().doc.pages[i]) });
  }
  async function rechnenFuer(i, t) { const a = { i, z: t.zeile, bytes: S().bytes, id: S().doc.id, still: true }; return { a, e: await TA().aendern(Object.assign(await auftragVon(a), { neu: t.neu }), U()) }; }
  const warumNicht = (e) => (e.zuLang ? 'Der neue Text ist zu lang für diese Stelle. Fass ihn kürzer.' : e.zeichen ? 'Für einige Zeichen des neuen Textes hat die App keine Schrift.' : /encrypt/i.test(e.message) ? 'Diese PDF ist geschützt, ihr Text lässt sich nicht ändern.' : 'Dieser Text lässt sich nicht einzeln herausnehmen. Die Person kann es mit dem Werkzeug „Text ändern“ selbst versuchen.');
  const SIG = 'Das Dokument ist digital unterschrieben. Eine Änderung machte die Unterschrift ungültig, darum ändert hier nur die Person selbst.';
  /** Probelauf ohne zu speichern: { ok, lage, zeile, neu } oder { ok: false, grund }. */
  async function probieren(i, alt, neu) { if (akt || laeuft) return { ok: false, grund: 'Gerade ist eine Zeile zum Schreiben offen. Erst fertig schreiben.' }; if (TA().unterschrieben(S().bytes)) return { ok: false, grund: SIG }; try { const t = await stelleVon(i, alt, neu); if (t.grund) return { ok: false, grund: t.grund }; await rechnenFuer(i, t); return { ok: true, lage: t.lage, zeile: t.zeile.text, neu: t.neu }; } catch (e) { return { ok: false, grund: warumNicht(e) }; } }
  /** Ändert und legt ab; gibt den Schritt für rueckgaengig(schritt, true). Wirft mit einem Satz für die Person. */
  async function ersetzen(i, alt, neu) {
    if (akt || laeuft || oeffnend) throw new Error('Gerade ist eine Zeile zum Schreiben offen. Erst fertig schreiben.'); laeuft = true; let frei = null;
    try { frei = await window.WPPOcr.halten(); if (TA().unterschrieben(S().bytes)) throw new Error(SIG); const id = S().doc.id, t = await stelleVon(i, alt, neu); if (t.grund) throw new Error(t.grund); let r; try { r = await rechnenFuer(i, t); } catch (e) { throw new Error(warumNicht(e)); } if (!offen(id)) throw new Error(T('seitdem')); return await ablegen(r.a, r.e, t.neu); } finally { laeuft = false; if (frei) frei(); }
  }
  async function originalZurueck() {
    const s = S(), id = s.doc.id, v = await DB().get('files', id + VOR).catch(() => null); if (!v || laeuft) return; if (v.seiten !== s.doc.pages.length) { meldung(T('origFeld')); return; } const l = schritte[schritte.length - 1], nurText = l && l.id === id && l.nach === s.bytes && schritte.filter((x) => x.id === id).every((x, k, r) => !k || r[k - 1].nach === x.vor) && schritte.find((x) => x.id === id).erst;
    if (!await frage(T('origTitel'), T('origText') + (nurText ? '' : T('origMehr')), T('origJa')) || !offen(id)) return; laeuft = true;
    try { if (akt) schliessen(); const rec = await recVon(id), bytes = new Uint8Array(v.bytes); let texte = v.texte; if (rec && !texte) { texte = []; for (let k = 0; k < v.seiten; k++) texte.push(await TA().woerterVon(bytes, k, U())); } // aus einer Sicherung: Seitentext neu lesen
      await D().bytesAblegen(bytes, 'Text', s.bytes, rec ? Object.assign({}, rec, { seiten: texte }) : null); const thumb = await vorschau(bytes); await window.WPPDocAendern(id, (x) => { delete x.wppText; if (thumb) x.thumb = thumb; }); await DB().del('files', id + VOR); for (let k = schritte.length - 1; k >= 0; k--) if (schritte[k].id === id) schritte.splice(k, 1); speicher = { bytes: null, seiten: new Map() }; meldung(T('origDa')); if (an) { seitenBeobachten(); leisteBauen(); } } catch (e) { console.warn(e); meldung(T('fehler')); } finally { laeuft = false; }
  }
  // Texterkennung fertig, während das Werkzeug an ist: die Zeilen kommen dazu
  document.addEventListener('wpp:textstand', (e) => { if (an && offen(e.detail.id)) seitenBeobachten(); });
  document.addEventListener('keydown', (e) => { if (!an) return; if (e.key === 'Escape' && !akt && !document.querySelector('dialog[open]')) setzen(false); if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) { e.preventDefault(); rueckgaengig(); } });
  // Dokument gewechselt oder verlassen: Werkzeug aus, eine offene Zeile wird nicht ins nächste Dokument getragen
  let zuletzt = null; function wechsel() { const ed = $('sc-ed'), s = S(), j = s && s.doc && ed && ed.classList.contains('on') ? s.doc.id : null; if (j === zuletzt) return false; zuletzt = j; if (!an) return false; if (akt) schliessen(); an && setzen(false); return true; }
  function wache() { if ($('sc-ed')) setInterval(wechsel, 200); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wache, { once: true }); else wache();
  // Das aufgehobene Original wurde in den Einstellungen entfernt (native-aufheben.js): „Original zurück“ geht aus der Leiste
  document.addEventListener('wpp:original-weg', () => { if (leiste) leisteBauen(); });
  window.WPPText = { doppelTipp, get schriftErkannt() { return !!akt && !!akt.fertigErkannt; }, get direkt() { return direkt; }, get lesend() { return lesend || oeffnend; }, get an() { wechsel(); return an; }, setzen, umschalten: () => { wechsel(); setzen(!an || direkt); }, zeilen: zeilenVon, probieren, ersetzen, rueckgaengig, originalZurueck, get schritte() { return schritte.length; }, get offen() { return !!akt; }, get laeuft() { return laeuft; }, get letzterScan() { return TA().diag.letzterScan; }, get letztePruefung() { return TA().diag.letztePruefung; }, get neigung() { return TA().diag.neigung; }, get grund() { return TA().diag.grund; }, VOR };
})();
