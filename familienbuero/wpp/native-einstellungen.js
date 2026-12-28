/* Einstellungen im neuen Design (Bausitzung WPP-B5, 21.12.2026; Vorbild Familienakte Einstellungen, Private-Akte).
 *
 * EINE Liste von Abschnitten statt vieler großer Kästen untereinander: jede Zeile Symbol · Titel · kurzer Zustand rechts
 * (rot „…?“ = offener Pflicht-Schritt, grün ✓ = erledigt, grau = Wahl/Angabe; nie grün für Unerledigtes). Ein Tipp klappt den
 * Abschnitt auf, es ist immer nur einer offen, gemerkt in wpp_einst_offen_v1. Innen keine Kästen im Kasten, Erklärtexte
 * hinter ⓘ, Maße nach Familienakte „Feste Höhen und Maße“ (native-einstellungen.css). Handy ≤ 600 px: Vollbild-Blatt mit
 * Kopfzeile ‹ Zurück · Einstellungen · ×, Abbrechen/Speichern fest unten.
 *
 * Der Kern (upstream/) bleibt byte-gleich und baut seinen Dialog wie bisher; die Pro-Module hängen ihre Kästen wie bisher an
 * #stSicherung an. Dieses Modul VERSCHIEBT danach nur – jedes Element behält Kennung, Knöpfe und Zuhörer. Was es nicht kennt
 * (neue Kästen anderer Sitzungen), landet in „Weiteres“, nie verloren. Die gemeinsamen Bausteine (pro-bedienung.*,
 * pro-ueberall.*, pro-chefcode.js) bleiben unverändert; ihr ⓘ wird nur in die Abschnittszeile gesetzt. */
(() => {
  'use strict';
  if (window.WPPEinstellungen) return;
  const MERK = 'wpp_einst_offen_v1', TAGE_SICHERUNG = 14;
  const $ = id => document.getElementById(id);
  const idx = () => Math.max(0, ['de', 'en', 'ru', 'ar'].indexOf(String(document.documentElement.lang || 'de').slice(0, 2).toLowerCase()));
  const T = {
    titel: ['Einstellungen', 'Settings', 'Настройки', 'الإعدادات'],
    zurueck: ['Zurück', 'Back', 'Назад', 'رجوع'],
    zu: ['Schließen', 'Close', 'Закрыть', 'إغلاق'],
    ablage: ['Tresor & Ablage', 'Vault & storage', 'Сейф и хранилище', 'الخزنة والتخزين'],
    angaben: ['Meine Angaben', 'My details', 'Мои данные', 'بياناتي'],
    sicherung: ['Sicherung', 'Backup', 'Резервная копия', 'النسخ الاحتياطي'],
    quellen: ['Suchen auch in', 'Also search in', 'Искать также в', 'البحث أيضًا في'],
    spracherk: ['Spracherkennung', 'Speech recognition', 'Распознавание речи', 'التعرف على الكلام'],
    texterk: ['Texterkennung', 'Text recognition', 'Распознавание текста', 'التعرف على النص'],
    netz: ['Chefcode & Netz', 'Chief code & network', 'Код руководителя и сеть', 'رمز المدير والشبكة'],
    ki: ['KI-Felderkennung', 'AI field detection', 'ИИ-распознавание полей', 'كشف الحقول بالذكاء الاصطناعي'],
    sprache: ['Sprache & Hinweise', 'Language & hints', 'Язык и подсказки', 'اللغة والتلميحات'],
    erkennung: ['Erkennung', 'Detection', 'Распознавание', 'الكشف'],
    updates: ['Updates', 'Updates', 'Обновления', 'التحديثات'],
    demo: ['Demo', 'Demo', 'Демо', 'العرض التجريبي'],
    copilot: ['Copilot ✦', 'Copilot ✦', 'Copilot ✦', 'Copilot ✦'],
    direkt: ['Direkt mit Claude', 'Directly with Claude', 'Напрямую с Claude', 'مباشرة مع Claude'], kopieren: ['Kopieren', 'Copy', 'Копировать', 'نسخ'],
    weiteres: ['Weiteres', 'More', 'Прочее', 'المزيد'],
    // Zustände
    // Web-Version (window.WPPWeb): dort gibt es weder Tresor noch Ablageordner, die Dokumente liegen im Speicher des Browsers
    ablageWeb: ['Speicher', 'Storage', 'Память', 'التخزين'], webOrt: ['in diesem Browser', 'in this browser', 'в этом браузере', 'في هذا المتصفح'],
    spWeb: ['Deine Dokumente liegen im Speicher dieses Browsers auf dem Gerät, nicht im Netz. Ein anderer Browser oder ein anderes Gerät sieht sie nicht. Wer die Browserdaten löscht, löscht sie mit.', 'Your documents are in this browser’s storage on the device, not online. Another browser or another device does not see them. Clearing the browser data deletes them too.', 'Ваши документы лежат в памяти этого браузера на устройстве, а не в сети. Другой браузер или другое устройство их не видит. Если очистить данные браузера, они тоже будут удалены.', 'مستنداتك في تخزين هذا المتصفح على الجهاز، وليست على الشبكة. لا يراها متصفح آخر أو جهاز آخر. ومن يحذف بيانات المتصفح يحذفها معها.'],
    spWebAlle: ['Alle Apps dieser Internetadresse belegen zusammen {n}.', 'All apps at this web address take up {n} together.', 'Все приложения этого интернет-адреса вместе занимают {n}.', 'تشغل كل التطبيقات على عنوان الويب هذا معًا {n}.'],
    ablageOffen: ['Ablage?', 'Storage?', 'Хранилище?', 'التخزين؟'],
    ablageGut: ['Ablage ✓', 'Storage ✓', 'Хранилище ✓', 'التخزين ✓'],
    tresorGut: ['Tresor ✓', 'Vault ✓', 'Сейф ✓', 'الخزنة ✓'],
    tresorOffen: ['Tresor?', 'Vault?', 'Сейф?', 'الخزنة؟'],
    tresorFern: ['Tresor fehlt?', 'Vault missing?', 'Сейфа нет?', 'الخزنة مفقودة؟'],
    tresorZu: ['Tresor gesperrt', 'Vault locked', 'Сейф заперт', 'الخزنة مقفلة'],
    sicherungOffen: ['Sicherung?', 'Backup?', 'Копия?', 'نسخة؟'],
    sicherungGut: ['Gesichert ✓', 'Backed up ✓', 'Сохранено ✓', 'محفوظ ✓'],
    sicherungLeer: ['nichts zu sichern', 'nothing to back up', 'нечего сохранять', 'لا شيء للحفظ'],
    zuletzt: ['Letzte Sicherung: {d}', 'Last backup: {d}', 'Последняя копия: {d}', 'آخر نسخة: {d}'],
    nochNie: ['Noch keine Sicherung.', 'No backup yet.', 'Копии ещё нет.', 'لا توجد نسخة بعد.'],
    personen: ['{n} Personen ✓', '{n} people ✓', '{n} чел. ✓', '{n} أشخاص ✓'], person1: ['1 Person ✓', '1 person ✓', '1 чел. ✓', 'شخص واحد ✓'],
    keine: ['keine', 'none', 'нет', 'لا شيء'],
    nurBib: ['nur Bibliothek', 'library only', 'только библиотека', 'المكتبة فقط'],
    tresorKurz: ['Tresor', 'vault', 'сейф', 'الخزنة'], netzKurz: ['Netz', 'network', 'сеть', 'الشبكة'],
    angabenFrage: ['Eingaben in „Meine Angaben“ speichern?', 'Save your entries in “My details”?', 'Сохранить записи в «Мои данные»?', 'حفظ ما أدخلته في «بياناتي»؟'],
    angabenGut: ['Meine Angaben gespeichert (verschlüsselt).', 'My details saved (encrypted).', 'Мои данные сохранены (зашифровано).', 'تم حفظ بياناتي (مشفّرة).'],
    speichernWort: ['Speichern', 'Save', 'Сохранить', 'حفظ'], verwerfen: ['Verwerfen', 'Discard', 'Не сохранять', 'تجاهل'],
    oeffentlich: ['öffentlich', 'public', 'открытая', 'عامة'], eigenesNetz: ['eigenes Netz', 'own network', 'своя сеть', 'شبكة خاصة'],
    antwortet: ['antwortet', 'answers', 'отвечает', 'يجيب'],
    demoAus: ['in der Demo aus', 'off in the demo', 'выкл. в демо', 'متوقف في العرض'],
    aus: ['aus', 'off', 'выкл.', 'متوقف'], an: ['an', 'on', 'вкл.', 'مفعّل'],
    linienAn: ['Linien an', 'Lines on', 'Линии вкл.', 'الخطوط مفعّلة'], linienAus: ['Linien aus', 'Lines off', 'Линии выкл.', 'الخطوط متوقفة'],
    updateOffen: ['Update {v}?', 'Update {v}?', 'Обновление {v}?', 'تحديث {v}؟'],
    aktuell: ['aktuell', 'up to date', 'актуально', 'محدّث'],
    aendern: ['Ändern', 'Change', 'Изменить', 'تغيير'],
    woArbeiten: ['Wo arbeitest du?', 'Where do you work?', 'Где вы работаете?', 'أين تعمل؟'],
    aendernName: ['Tresor & Ablage ändern', 'Change vault & storage', 'Изменить сейф и хранилище', 'تغيير الخزنة والتخزين'],
    dateiWaehlen: ['Datei wählen …', 'Choose file …', 'Выбрать файл …', 'اختيار ملف …'],
    keineDatei: ['keine Datei gewählt', 'no file chosen', 'файл не выбран', 'لم يُختر ملف'],
    kiInfo: ['Erklärung zur KI-Felderkennung', 'About AI field detection', 'Об ИИ-распознавании полей', 'عن كشف الحقول'],
  };
  /* Abschnitt „Speicher“ (Klaus 22.12.2026: „Belegt: 13.9 MB … darf löschen“ klang wie ein Limit). Nur, was stimmt – nachgelesen in den
     Quellen der Android-WebView (Chromium): persist() lehnt sie immer ab. Android selbst leert nur Zwischenspeicher, nie die App-Daten; die
     WebView darf den Speicher aber räumen, wenn auf dem Gerät weniger als 2 GB (bzw. 10 %) frei sind. */
  Object.assign(T, {
    spDok: ['Deine Dokumente belegen {n}.', 'Your documents take up {n}.', 'Ваши документы занимают {n}.', 'تشغل مستنداتك {n}.'],
    spFrei: ['Deine Dokumente belegen {n}, frei auf dem Gerät: {f}.', 'Your documents take up {n}, free on the device: {f}.', 'Ваши документы занимают {n}, свободно на устройстве: {f}.', 'تشغل مستنداتك {n}، والمتاح على الجهاز: {f}.'],
    spVorrat: ['Dazu Modelle und App-Vorrat: {m}.', 'Plus models and app files: {m}.', 'Плюс модели и файлы приложения: {m}.', 'إضافة إلى النماذج وملفات التطبيق: {m}.'],
    spApp: ['Sie liegen im Speicher dieser App und bleiben dort. Weg sind sie, wenn du die App deinstallierst oder ihre Daten löschst. Sind auf dem Gerät weniger als etwa 2 GB frei, können sie auch so verloren gehen.', 'They are in this app’s storage and stay there. They are gone if you uninstall the app or clear its data. If less than about 2 GB is free on the device, they can also be lost.', 'Они лежат в памяти этого приложения и остаются там. Они пропадут, если удалить приложение или его данные. Если на устройстве свободно менее примерно 2 ГБ, они тоже могут пропасть.', 'هي في تخزين هذا التطبيق وتبقى فيه. تضيع إذا أزلت التطبيق أو مسحت بياناته. وإذا بقي على الجهاز أقل من نحو 2 غيغابايت فقد تضيع أيضًا.'],
    spOrdner: ['Sicher liegen sie in einem eigenen Ordner: „Wo arbeitest du?“', 'They are safe in a folder of their own: “Where do you work?”', 'Надёжно они лежат в отдельной папке: «Где вы работаете?»', 'تكون آمنة في مجلد خاص بها: «أين تعمل؟»'],
    spWenig: ['⚠ Auf dem Gerät ist wenig Platz frei.', '⚠ There is little free space on the device.', '⚠ На устройстве мало свободного места.', '⚠ المساحة المتاحة على الجهاز قليلة.'],
    spVoll: ['Der Gerätespeicher ist fast voll (noch {f} frei). Dann kann der Speicher dieser App geräumt werden, auch deine Dokumente.', 'The device storage is almost full ({f} left). This app’s storage may then be cleared, including your documents.', 'Память устройства почти заполнена (свободно {f}). Тогда память этого приложения может быть очищена вместе с вашими документами.', 'تخزين الجهاز ممتلئ تقريبًا (بقي {f}). عندها قد يُمسح تخزين هذا التطبيق، بما فيه مستنداتك.'],
    spSichern: ['Jetzt sichern', 'Back up now', 'Сохранить копию', 'احفظ نسخة الآن'], spWaehlen: ['Ablage wählen', 'Choose storage', 'Выбрать хранилище', 'اختيار مكان التخزين'],
    spJa: ['Der Browser hat zugesagt, sie nicht von selbst zu löschen.', 'The browser has promised not to delete them on its own.', 'Браузер обещал не удалять их сам.', 'وعد المتصفح بألا يحذفها من تلقاء نفسه.'],
    spNein: ['Der Browser darf sie löschen, wenn auf dem Gerät kaum noch Platz ist. Sichere sie darum ab und zu unter „Sicherung“.', 'The browser may delete them when the device is almost full. So back them up now and then under “Backup”.', 'Браузер может удалить их, если на устройстве почти нет места. Поэтому время от времени сохраняйте их в разделе «Резервная копия».', 'قد يحذفها المتصفح إذا أوشكت مساحة الجهاز على النفاد، لذلك احفظ نسخة منها من حين لآخر في «النسخ الاحتياطي».'],
  });
  const t = (k, w = {}) => String(T[k]?.[idx()] ?? T[k]?.[0] ?? k).replace(/\{(\w+)\}/g, (_, n) => w[n] ?? '');
  const SVG = 'http://www.w3.org/2000/svg';
  function strich(d) {
    const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); s.append(p); return s;
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; e.dataset.keinUe = ''; return e; };

  /* ---------- Abschnitte (Reihenfolge = Reihenfolge der Liste) ---------- */
  // Reihenfolge nach Häufigkeit (HS-WPP 21.12.2026)
  const ABSCHNITTE = [
    { k: 'ablage', d: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3' },
    { k: 'angaben', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },   // Meine Angaben (native-angaben.js, B4) direkt nach Tresor & Ablage (HS-WPP)
    { k: 'sicherung', d: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 14h8v6H8z' },
    { k: 'texterk', d: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5' },
    { k: 'spracherk', d: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3' },
    { k: 'quellen', d: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3' },
    { k: 'copilot', d: 'M4 5h16v11H9l-5 4zM12 7.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z' },
    { k: 'ki', d: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' },
    { k: 'sprache', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18' },
    { k: 'netz', d: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5 5l5 5M19 5l-5 5M5 19l5-5M19 19l-5-5' },
    { k: 'erkennung', d: 'M4 6h7v5H4zM13 6h7v5h-7zM4 13h16v5H4z' },
    { k: 'demo', d: 'M4 5h16v14H4zM10 9l5 3-5 3z' },
    { k: 'updates', d: 'M12 3v12M7 10l5 5 5-5M5 21h14' },
    { k: 'weiteres', d: 'M5 12h.01M12 12h.01M19 12h.01' },
  ];
  const KERN_ZONEN = ['ki', 'sprache', 'erkennung', 'ablage'];   // Reihenfolge der h3 im Dialog des Kerns (app.js einstellungen())

  /* Ziel eines Elements nach Kennung/Merkmal; null = unbekannt. Gilt bei jedem Durchgang. */
  function zielNachMerkmal(e) {
    if (!(e instanceof Element)) return null;
    const hat = s => e.matches(s) || !!e.querySelector(s);
    if (e.matches('#wppSuchQuellen')) return 'quellen';
    if (e.matches('#wppSprache')) return 'spracherk';
    if (e.matches('#wppTexterkennung')) return 'texterk';
    if (e.matches('#wppChefcode, #wppNetz, [data-netz-antworten]')) return 'netz';
    if (e.matches('#stUpdatesKasten, #windowsUpdates, #stWindowsUpdates')) return 'updates';
    if (e.matches('#wppAngaben')) return 'angaben';   // Meine Angaben (native-angaben.js)
    if (e.matches('#wppCopilotEinst')) return 'copilot';   // Copilot ✦ (pro-copilot.js)
    if (e.matches('#wppDemo')) return 'demo';   // Demo-Modus (native-demo.js, #119)
    if (e.previousElementSibling?.id === 'stWindowsUpdates') return 'updates';   // Windows: Haken „automatisch prüfen“ (windows/bridge/updates.js)
    if (e.matches('#stSicherung')) return 'sicherung';
    if (e.matches('#stNativeVault, #stSpeicher, #wppAufgehoben')) return 'ablage';
    if (e.matches('#stNativeProVerbund, .native-verbund-eintrag, [data-pro-info-inhalt="verbund-karte"], [data-pro-link]')) return 'weiteres';   // Pro-App-Verbund: kleine Zeile unter „Weiteres“
    if (e.matches('#stGooglePrivacy, #stIncomingHistory, [data-einst-install]')) return 'weiteres';
    if (hat('a[href*="impressum"]')) return 'weiteres';
    if (hat('#stSprache')) return 'sprache';
    if (hat('#stLin')) return 'erkennung';
    if (hat('#stAnb, #stKey, #stMod, #stUebMod, #stTest')) return 'ki';
    return null;
  }
  const istStruktur = e => e.matches('.wpp-es-kopf, .wpp-es-liste, .wpp-es-fuss, .wpp-es-alt');
  const istFuss = e => e.matches('[data-einst-version], [data-update-fahne]') || (e.matches('.zeile') && !!e.querySelector('[data-ok]'));

  let gebaut = null, wunsch = '';   // wunsch: Abschnitt, den der nächste Aufbau öffnen soll (DEMO-Chip im Kopf)   // { dlg, sek: {k: {s, zeile, tipp, titel, zustand, info, rumpf}}, ... }
  const offenGemerkt = () => { try { return localStorage.getItem(MERK) || ''; } catch { return ''; } };
  const offenMerken = k => { try { if (k) localStorage.setItem(MERK, k); else localStorage.removeItem(MERK); } catch { /* nur Komfort */ } };

  function aufbauen(dlg) {
    dlg.classList.add('wpp-einst'); dlg.closest('.dlg-grund')?.classList.add('wpp-einst-grund');
    document.documentElement.classList.add('wpp-einst-offen');
    const kopf = el('div', 'wpp-es-kopf'), liste = el('div', 'wpp-es-liste'), fuss = el('div', 'wpp-es-fuss'), alt = el('div', 'wpp-es-alt');
    alt.hidden = true;
    const zurueck = el('button', 'wpp-es-rund wpp-es-zurueck'); zurueck.type = 'button'; zurueck.append(strich('M15 6l-6 6 6 6'));
    const zu = el('button', 'wpp-es-rund wpp-es-zu'); zu.type = 'button'; zu.append(strich('M6 6l12 12M18 6L6 18'));
    zurueck.addEventListener('click', () => { if (gebaut?.offen) oeffnen(null); else schliessenEinst(); });
    zu.addEventListener('click', schliessenEinst);
    kopf.append(zurueck); const titelPlatz = el('div', 'wpp-es-titelplatz'); kopf.append(titelPlatz, zu);
    const sek = {};
    for (const a of ABSCHNITTE) {
      const s = el('section', 'wpp-es'); s.dataset.wppEs = a.k;
      const zeile = el('div', 'wpp-es-zeile');
      const tipp = el('button', 'wpp-es-tipp'); tipp.type = 'button'; tipp.id = 'wppEs-' + a.k;
      const rumpf = el('div', 'wpp-es-rumpf'); rumpf.id = 'wppEsRumpf-' + a.k; rumpf.hidden = true; rumpf.setAttribute('role', 'region');
      tipp.setAttribute('aria-controls', rumpf.id); tipp.setAttribute('aria-expanded', 'false'); rumpf.setAttribute('aria-labelledby', tipp.id);
      const sym = el('span', 'wpp-es-sym'); sym.append(strich(a.d));
      const titel = el('span', 'wpp-es-titel'), zustand = el('span', 'wpp-es-zustand'), pfeil = el('span', 'wpp-es-pfeil');
      pfeil.append(strich('M9 6l6 6-6 6'));
      tipp.append(sym, titel, zustand, pfeil);
      const info = el('span', 'wpp-es-info');
      zeile.append(tipp, info); s.append(zeile, rumpf); liste.append(s);
      tipp.addEventListener('click', () => oeffnen(gebaut?.offen === a.k ? null : a.k));
      // ⓘ in der Zeile: klappt den Abschnitt mit auf, sonst stünde die Erklärung im zugeklappten Rumpf
      info.addEventListener('click', ev => { if (ev.target.closest('.pro-info') && gebaut?.offen !== a.k) oeffnen(a.k, { infoBleibt: true }); });
      sek[a.k] = { s, zeile, tipp, titel, zustand, info, rumpf };
    }
    // Die Behälter selbst bleiben übersetzbar: was der Kern darin später schreibt („Belegt: …“, „Verbindung testen“), erreicht so seine Sprachschicht
    for (const b of [kopf, liste, fuss, alt, ...Object.values(sek).flatMap(x => [x.s, x.rumpf])]) delete b.dataset.keinUe;
    dlg.prepend(kopf, liste); dlg.append(fuss, alt);
    tresorZeit = 0; tresorStand = null; angabenZahl = null; angabenGefragt = false;   // jeder neue Dialog fragt frisch
    gebaut = { dlg, sek, kopf, liste, fuss, alt, titelPlatz, zurueck, zu, offen: '', wartet: '', zonen: false, lang: '' };
    beschriften();
    const g = wunsch || offenGemerkt(); wunsch = ''; if (sek[g]) { gebaut.wartet = g; oeffnen(g, { still: true }); }
    for (const a of ['change', 'input']) dlg.addEventListener(a, ev => { if (ev.target.closest('#stAnb, #stKey, #stMod, #stUebMod, #stLin') && gebaut) gebaut.kernGeaendert = true; });
    dlg.addEventListener('change', zustaendeBald); dlg.addEventListener('click', () => setTimeout(zustaendeBald, 50)); dlg.addEventListener('input', zustaendeBald);
  }

  function beschriften() {
    const g = gebaut; if (!g) return; const l = idx() + '';
    if (g.lang === l) return; g.lang = l;
    for (const a of ABSCHNITTE) g.sek[a.k].titel.textContent = t(a.k === 'ablage' && window.WPPWeb ? 'ablageWeb' : a.k);
    g.zurueck.title = t('zurueck'); g.zurueck.setAttribute('aria-label', t('zurueck'));
    g.zu.title = t('zu'); g.zu.setAttribute('aria-label', t('zu'));
    g.dlg.setAttribute('aria-label', t('titel'));
    zustaende();
  }

  function oeffnen(k, { still = false } = {}) {
    const g = gebaut; if (!g) return;
    if (!still) { g.wartet = k && g.sek[k] && g.sek[k].s.hidden ? k : ''; g.laut = !!g.wartet; }   // Kasten kommt erst gleich dazu (Spracherkennung, Texterkennung): dann öffnen
    g.offen = k && g.sek[k] && !g.sek[k].s.hidden ? k : '';
    for (const a of ABSCHNITTE) {
      const x = g.sek[a.k], auf = a.k === g.offen;
      x.rumpf.hidden = !auf; x.tipp.setAttribute('aria-expanded', String(auf)); x.s.toggleAttribute('data-offen', auf);
    }
    g.dlg.toggleAttribute('data-wpp-es-offen', !!g.offen);
    if (!still) offenMerken(g.offen);
    // Ungespeichertes in „Meine Angaben“ geht beim Wechsel des Abschnitts nicht verloren; klappt es nicht, geht der Abschnitt mit dem Grund wieder auf
    if (!still && g.offen !== 'angaben' && window.WPPAngaben?.ungesichert?.()) window.WPPAngaben.sichern().then(gut => { if (!gut && gebaut === g) oeffnen('angaben'); });
    if (g.offen && !still) requestAnimationFrame(() => g.sek[g.offen]?.s.scrollIntoView({ block: 'nearest' }));
  }

  /* Offenes Personen-Formular beim Schließen: erst speichern, dann weiter. Geht das nicht, bleiben die Einstellungen offen und zeigen den Grund. */
  let durch = false, sichertGerade = false;
  function angabenZuerst(weiter) {
    const A = window.WPPAngaben; if (!A?.ungesichert?.()) return false;
    if (sichertGerade) return true; sichertGerade = true;
    A.sichern().then(gut => { if (gut) window.__wfpdf?.dlg?.toast?.(t('angabenGut')); else if (gebaut) oeffnen('angaben'); return gut; }).then(gut => { sichertGerade = false; if (gut) weiter(); });
    return true;
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest?.('.dlg.wpp-einst .wpp-es-fuss :is([data-ok], [data-x])'), A = window.WPPAngaben;
    if (!b || durch || !A?.ungesichert?.()) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const weiter = () => { durch = true; try { b.click(); } finally { durch = false; } };
    if (b.matches('[data-ok]')) { angabenZuerst(weiter); return; }   // „Speichern“ speichert auch die Person
    // „Abbrechen“: kurz fragen, an Ort und Stelle im Fuß (wie „Demo zurücksetzen“)
    const zeile = b.closest('.zeile'), f = el('div', 'wpp-es-frage'); if (!zeile || gebaut.fuss.querySelector('.wpp-es-frage')) return;
    const ja = el('button', 'knopf rot', t('speichernWort')), nein = el('button', 'knopf', t('verwerfen')), weg = () => { f.remove(); zeile.hidden = false; };
    f.setAttribute('role', 'alertdialog'); f.setAttribute('aria-label', t('angabenFrage')); f.append(el('span', '', t('angabenFrage')), nein, ja);
    ja.type = nein.type = 'button'; ja.dataset.wppFrage = 'ja'; nein.dataset.wppFrage = 'nein';
    ja.addEventListener('click', () => { weg(); if (!angabenZuerst(weiter)) weiter(); }); nein.addEventListener('click', () => { weg(); A.verwerfen(); weiter(); });
    zeile.hidden = true; gebaut.fuss.append(f); ja.focus();
  }, true);
  function schliessenEinst() {
    const x = gebaut?.dlg.querySelector('[data-x]');
    if (angabenZuerst(() => schliessenEinst())) return;
    if (x) { durch = true; try { x.click(); } finally { durch = false; } } else gebaut?.dlg.closest('.dlg-grund')?.remove();
  }

  /* Ein Element in seinen Abschnitt (Rumpf) legen; der erste Pro-Kasten gibt sein ⓘ an die Zeile ab. */
  function einlegen(k, e) {
    const x = gebaut.sek[k]; if (!x) return;
    if (e.parentElement !== x.rumpf) x.rumpf.append(e);
    if (e.matches('.pro-kasten')) {
      const erster = x.rumpf.querySelector(':scope > .pro-kasten') === e && !x.info.querySelector('.pro-info');
      const i = e.querySelector(':scope > .pro-kasten-kopf > .pro-info');
      if (erster && i) { x.info.append(i); e.dataset.wppEsErster = ''; }
      else if (erster) e.dataset.wppEsErster = '';
    }
  }

  /* Der Durchgang: alles, was noch nicht in seinem Abschnitt liegt, dorthin. Läuft nach jeder Änderung im Dialog. */
  function sortieren() {
    const g = gebaut, dlg = g.dlg;
    // Erster Durchgang: die h3 des Kerns teilen ihn in Zonen (KI · Sprache · Erkennung · Speicher).
    if (!g.zonen) {
      g.zonen = true;
      let zone = null, nr = 0;
      const plan = [];
      for (const e of [...dlg.children]) {
        if (istStruktur(e)) continue;
        if (e.tagName === 'H2') { plan.push([e, 'h2']); continue; }
        if (e.tagName === 'H3' && !e.closest('.pro-kasten')) { zone = KERN_ZONEN[nr++] || 'weiteres'; plan.push([e, 'alt']); continue; }
        if (istFuss(e)) { plan.push([e, 'fuss']); continue; }
        plan.push([e, zielNachMerkmal(e) || zone || 'weiteres']);
      }
      for (const [e, z] of plan) ablegen(e, z);
      kiInfo();
    }
    // Lose Teile im Dialog, in Abschnitten neben dem Rumpf, und Fremde in einem Rumpf (z. B. per .after() an #stSicherung gehängt).
    const lose = [...dlg.children].filter(e => !istStruktur(e)).map(e => [e, zielNachMerkmal(e)]);
    for (const a of ABSCHNITTE) {
      const x = g.sek[a.k];
      for (const e of [...x.s.children]) if (e !== x.zeile && e !== x.rumpf) lose.push([e, zielNachMerkmal(e)]);
      const plan = [...x.rumpf.children].map(e => [e, zielNachMerkmal(e)]);   // erst bestimmen, dann verschieben (Nachbarn zählen)
      for (const [e, z] of plan) {
        if (z && z !== a.k) ablegen(e, z);
        // #stSicherung war der Anker der alten Knopfzeile: was andere Module dort anhängen und niemandem gehört, kommt nach „Weiteres“
        else if (!z && a.k === 'sicherung' && !e.matches('[data-wpp-es-zuletzt]')) ablegen(e, 'weiteres');
      }
    }
    for (const [e, z] of lose) ablegen(e, e.tagName === 'H2' ? 'h2' : istFuss(e) ? 'fuss' : e.tagName === 'H3' ? 'alt' : z || 'weiteres');
    // Kästen in einem Rumpf: der erste gibt sein ⓘ ab (auch wenn er erst später dazukam)
    for (const a of ABSCHNITTE) for (const k of g.sek[a.k].rumpf.querySelectorAll(':scope > .pro-kasten:not([data-wpp-es-erster])')) einlegen(a.k, k);
    // Leere Abschnitte (z. B. Updates ohne Brücke) verschwinden
    for (const a of ABSCHNITTE) { const x = g.sek[a.k], leer = !x.rumpf.children.length; if (x.s.hidden !== leer) x.s.hidden = leer; }
    // Ein gewünschter Abschnitt (gemerkt oder DEMO-Chip), dessen Inhalt noch nicht da ist, geht auf, sobald er kommt
    if (g.offen && g.sek[g.offen].s.hidden) { g.wartet = g.offen; oeffnen(null, { still: true }); }
    if (g.wartet && !g.offen && !g.sek[g.wartet].s.hidden) { const w = g.wartet, laut = g.laut; g.wartet = ''; g.laut = false; oeffnen(w, { still: !laut }); }
    tresorKnopf(); beschriften(); zustaendeBald();
  }

  function ablegen(e, z) {
    const g = gebaut;
    if (z === 'h2') { if (e.parentElement !== g.titelPlatz) { e.classList.add('wpp-es-h2'); g.titelPlatz.append(e); } return; }
    if (z === 'fuss') { if (e.parentElement !== g.fuss) g.fuss.append(e); return; }
    if (z === 'alt') { if (e.parentElement !== g.alt) g.alt.append(e); return; }
    // Die Zeile des Kerns mit „Bibliothek sichern …“ trägt die Knöpfe mehrerer Module: einzeln verteilen, die leere Zeile ruht.
    if (e.matches('.zeile') && e.querySelector('#stSicherung')) {
      for (const c of [...e.children]) ablegen(c, zielNachMerkmal(c) || 'weiteres');
      g.alt.append(e); return;
    }
    einlegen(z, e);
  }

  /* KI-Felderkennung: die zwei Hinweise des Kerns (offline ohne KI · Schlüssel unverschlüsselt) hinter ⓘ. */
  function kiInfo() {
    const x = gebaut.sek.ki, P = window.ProBedienung;
    if (!P?.info || x.info.querySelector('.pro-info')) return;
    const hinweise = [...x.rumpf.querySelectorAll(':scope > p.hinweis')]; if (!hinweise.length) return;
    const box = document.createElement('div'); hinweise.forEach(p => box.append(p));
    const i = P.info('wpp-es-ki', box); i.inhalt.dataset.wppEsKiInfo = '';
    x.info.append(i.knopf); x.rumpf.prepend(i.inhalt);
  }

  /* „Tresor & Ablage“ (HS-WPP nach Klaus' Fotos): eingerichtet = EINE Zeile „Tresor ✓ · Family_Projekt_de › Workflow PDF Pro“ (ganzer Pfad
     im title, Satz „Speicher“ hinter ⓘ) + kleiner Knopf „Ändern“; nicht eingerichtet = nur der eine Hauptknopf „Wo arbeitest du?“.
     Der Knopf ist #stNativeVault (native-vault.js) – derselbe Dialog wie bisher, nur anders beschriftet. */
  function tresorKnopf() {
    const g = gebaut, x = g?.sek.ablage, b = $('stNativeVault'); if (!x || !b) return;
    let z = x.rumpf.querySelector(':scope > .wpp-es-ablage');
    if (!z) { z = el('div', 'wpp-es-ablage'); z.append(el('span', 'wpp-es-ablage-text')); x.rumpf.prepend(z); }
    if (b.parentElement !== z) z.append(b);
    const sp = $('stSpeicher'), P = window.ProBedienung;
    if (sp && P?.info && !sp.closest('[data-wpp-es-ablage-info]')) {
      const box = document.createElement('div'), satz = window.WFPNativeVault?.klartext?.(); box.append(sp);
      if (satz) { const p = el('p', 'hinweis', satz); p.dataset.keinUe = ''; p.dataset.wppEsKlartext = ''; box.append(p); }   // was trotz Tresor lesbar im App-Speicher liegt
      const i = P.info('wpp-es-ablage', box); i.inhalt.dataset.wppEsAblageInfo = ''; x.info.prepend(i.knopf); x.rumpf.append(i.inhalt);
    }
    if (!b.dataset.wppEsName) b.dataset.wppEsName = b.textContent;
    const offen = x.zustand.dataset.wppZustand === 'offen', gewaehlt = !!window.WFPNativeVault?.aktiv?.();
    const voll = (sp?.textContent || '').replace(/^[^:]*:\s*/, '').trim(), kurz = gewaehlt ? voll.split('/').filter(Boolean).slice(-2).join(' › ') : '';
    const span = z.querySelector('.wpp-es-ablage-text'), text = offen ? '' : x.zustand.textContent + (kurz ? ' · ' + kurz : '');
    if (span.textContent !== text) span.textContent = text;
    if (span.title !== (gewaehlt ? voll : '')) span.title = gewaehlt ? voll : '';   // nur der ganze Pfad, nicht der Satz über den Speicher
    const za = x.zustand.dataset.wppZustand || ''; if (span.dataset.wppZustand !== za) span.dataset.wppZustand = za;
    const wort = t(offen ? 'woArbeiten' : 'aendern'), name = offen ? wort : t('aendernName');
    if (b.textContent !== wort) b.textContent = wort;
    if (b.getAttribute('aria-label') !== name) b.setAttribute('aria-label', name);
    if (b.hasAttribute('data-wpp-es-haupt') !== offen) b.toggleAttribute('data-wpp-es-haupt', offen);   // der eine Hauptknopf, solange offen
  }

  /* ---------- Zustände rechts in der Zeile ---------- */
  function setzen(k, text, art) {
    const x = gebaut?.sek[k]; if (!x) return;
    if (x.zustand.textContent !== text) x.zustand.textContent = text;
    if (x.zustand.dataset.wppZustand !== art) x.zustand.dataset.wppZustand = art;
    if (x.s.dataset.wppZustand !== art) x.s.dataset.wppZustand = art;
  }
  let bald = 0;
  function zustaendeBald() { clearTimeout(bald); bald = setTimeout(zustaende, 120); }
  let tresorStand = null, tresorZeit = 0, tresorNach = 0;
  async function tresorFragen() {
    const api = window.Capacitor?.Plugins?.WorkflowVault, aktiv = window.WFPNativeVault?.aktiv?.();
    if (!aktiv) { tresorStand = { art: 'ablage' }; return; }
    if (!api || typeof api.tresorZustand !== 'function') { tresorStand = { art: 'ohneTresor' }; return; }
    try {
      const z = await api.tresorZustand({ location: aktiv.location });
      tresorStand = { art: z.eingezogen && z.offen && z.pruefung === 'PASST' ? 'verbunden' : z.gewaehlt && z.erreichbar === false ? 'fern'
        : z.gewaehlt && z.vorhanden && z.pruefung === 'PASST' && !z.offen ? 'gesperrt' : 'neu' };
    } catch { tresorStand = { art: 'neu' }; }
  }
  /* Meine Angaben: Zahl der Personen (entschlüsselt nur auf dem Gerät, native-angaben.js). Gefragt beim Öffnen und nach jeder Änderung
     („wpp:angaben“), nicht bei jedem Zeichnen. Grün nur, wenn wirklich Personen eingetragen sind; sonst grau „keine“ (keine Pflicht). */
  let angabenZahl = null, angabenGefragt = false;
  function angabenFragen() {
    const A = window.WPPAngaben, g = gebaut; if (!A?.lesen || !g) return;
    angabenGefragt = true;
    A.lesen().then(d => { angabenZahl = d?.personen?.length || 0; }, () => { angabenZahl = -1; }).then(() => { if (gebaut === g) zustaende(false); });
  }
  window.addEventListener('wpp:angaben', () => { if (gebaut) angabenFragen(); });
  function zustaende(fragen = true) {   // fragen=false: nach der Antwort des Tresors nur zeichnen, nicht wieder fragen (sonst ein Kreis)
    const g = gebaut; if (!g || !g.dlg.isConnected) return;
    // Tresor & Ablage (Pflicht: „Wo arbeitest du?“)
    // Höchstens alle 0,5 s fragen; eine Änderung dazwischen wird kurz danach nachgefragt (z. B. nach dem Einzug im Tresor-Dialog)
    if (fragen && Date.now() - tresorZeit > 500) { tresorZeit = Date.now(); tresorFragen().then(() => { if (gebaut === g) zustaende(false); }); }
    else if (fragen && !tresorNach) tresorNach = setTimeout(() => { tresorNach = 0; if (gebaut === g) zustaende(); }, 600);
    const ts = tresorStand?.art;
    if (!ts) setzen('ablage', '…', 'neutral');
    else if (ts === 'ablage' && window.WPPWeb) setzen('ablage', t('webOrt'), 'neutral');
    else if (ts === 'ablage') setzen('ablage', t('ablageOffen'), 'offen');
    else if (ts === 'ohneTresor') setzen('ablage', t('ablageGut'), 'gut');
    else if (ts === 'verbunden') setzen('ablage', t('tresorGut'), 'gut');
    else if (ts === 'gesperrt') setzen('ablage', t('tresorZu'), 'neutral');
    else if (ts === 'fern') setzen('ablage', t('tresorFern'), 'offen');
    else setzen('ablage', t('tresorOffen'), 'offen');
    // In der Demo steigen Ablage, Tresor und Sicherung absichtlich aus (native-demo.js): kein roter Pflicht-Schritt
    const demo = document.documentElement.classList.contains('wpp-demo');
    if (demo) setzen('ablage', t('demoAus'), 'neutral');
    tresorKnopf();
    if (fragen && !angabenGefragt) angabenFragen();
    if (angabenZahl > 1) setzen('angaben', t('personen', { n: angabenZahl }), 'gut');
    else if (angabenZahl === 1) setzen('angaben', t('person1'), 'gut');
    else if (angabenZahl === 0) setzen('angaben', t('keine'), 'neutral');
    else setzen('angaben', angabenZahl === -1 ? '' : '…', 'neutral');
    // Sicherung (wie die Erinnerung des Kerns: offen ab 14 Tagen ohne Sicherung, solange eigene Dokumente da sind)
    let zuletzt = null; try { const v = localStorage.getItem('wfpdf_sicherung_zuletzt'); if (v) { const d = new Date(v); if (!isNaN(d)) zuletzt = d; } } catch { /* ohne Speicher */ }
    const S = window.__wfpdf?.S, docs = [...(S?.docs || []), ...(S?.kaputt || [])].filter(d => !d.beispiel && d.ordnerName !== 'Beispiele');   // auch beschädigte wollen gesichert sein
    if (demo) setzen('sicherung', t('demoAus'), 'neutral');
    else if (zuletzt && Date.now() - zuletzt.getTime() < TAGE_SICHERUNG * 864e5) setzen('sicherung', t('sicherungGut'), 'gut');
    else if (!docs.length && !zuletzt) setzen('sicherung', t('sicherungLeer'), 'neutral');
    else setzen('sicherung', t('sicherungOffen'), 'offen');
    let z = g.sek.sicherung.rumpf.querySelector('[data-wpp-es-zuletzt]');
    if (!z && g.sek.sicherung.rumpf.children.length) { z = el('p', 'wpp-es-leise'); z.dataset.wppEsZuletzt = ''; g.sek.sicherung.rumpf.prepend(z); }
    if (z) { const s = zuletzt ? t('zuletzt', { d: zuletzt.toLocaleDateString(['de-DE', 'en-GB', 'ru-RU', 'ar'][idx()]) }) : t('nochNie'); if (z.textContent !== s) z.textContent = s; }
    // Suchen auch in
    const q = [...g.dlg.querySelectorAll('#wppSuchQuellen [data-wpp-quelle]')].filter(c => c.checked).map(c => t(c.dataset.wppQuelle === 'netz' ? 'netzKurz' : 'tresorKurz'));
    setzen('quellen', q.length ? '+ ' + q.join(' · ') : t('nurBib'), 'neutral');
    // Spracherkennung, Texterkennung
    const sr = g.dlg.querySelector('#wppSprache [data-sr="weg"][aria-checked="true"]'), sp = window.WPPSprache?.E?.().sprech;
    setzen('spracherk', (sr ? sr.textContent.trim() : '') + (sp && sp !== 'auto' && sp !== 'dok' ? ' · ' + sp.toUpperCase() : ''), 'neutral');   // „Sprache beim Sprechen“, wenn fest
    const ocr = g.dlg.querySelector('#wppTexterkennung [data-ocr-wahl]:checked');
    setzen('texterk', ocr ? (ocr.closest('label')?.textContent || ocr.value).split('(')[0].trim() : '', 'neutral');
    // Chefcode & Netz
    const lage = g.dlg.querySelector('#wppChefcode [data-pro-cc-lage]')?.dataset.proCcLage;
    const antw = g.dlg.querySelector('#wppNetz [data-netz-an]')?.checked;
    // „fehlt“ = das Netz-Modul lädt noch: neutral, nicht „eigenes Netz“
    setzen('netz', (lage === 'fehlt' ? '…' : lage && lage !== 'oeffentlich' ? t('eigenesNetz') : t('oeffentlich')) + (antw ? ' · ' + t('antwortet') : ''), 'neutral');
    // KI
    const key = $('stKey')?.value?.trim(), anb = $('stAnb');
    setzen('ki', key && anb ? (anb.selectedOptions[0]?.textContent || '').split('(')[0].trim() : t('aus'), 'neutral');
    // Sprache, Erkennung
    setzen('sprache', ['DE', 'EN', 'RU', 'AR'][idx()], 'neutral');
    const lin = $('stLin'); if (lin) setzen('erkennung', t(lin.checked ? 'linienAn' : 'linienAus'), 'neutral');
    // Updates
    let still = null; try { still = JSON.parse(localStorage.getItem('wpp_update_still_v1') || 'null'); } catch { /* ohne */ }
    const stand = $('stUpdatesStand')?.textContent || '';
    const neu = $('stUpdatesLaden') || still?.status === 'available';
    const version = (stand.match(/\d+\.\d+\.\d+/g) || [])[0] || still?.version || '';
    if (neu) setzen('updates', t('updateOffen', { v: still?.version || version }).replace('  ', ' '), 'offen');
    else if ($('stUpdatesKasten') && (still?.status === 'current' || /aktuell|up to date|актуальн|أحدث|الأحدث/i.test(stand))) setzen('updates', t('aktuell'), 'neutral');   // grau: nur „Update X?“ ist eine Farbe wert (HS-WPP)
    else setzen('updates', document.querySelector('meta[name="wfp-version"]')?.content || '', 'neutral');
    setzen('demo', t(demo ? 'an' : 'aus'), 'neutral');
    // Copilot ✦ (nur Zustand, keine Werte; Meine Angaben oben bei „Tresor & Ablage“)
    const cz = window.WPPCopilot?.zustand; let sch = false; try { sch = Object.keys(JSON.parse(localStorage.getItem('wpp_ki_schluessel_v1') || '{}')).length > 0; } catch { /* ohne */ }
    setzen('copilot', cz ? (cz.weg === 'kopie' ? t('kopieren') : t('direkt') + (sch ? ' ✓' : '')) : '', cz && cz.weg !== 'kopie' && sch ? 'gut' : 'neutral');   // ✓ ist grün (Regel der Liste)   // Web-Fassung hält den Schlüssel nur für die Sitzung: kein „?“
    setzen('weiteres', '', 'neutral');
  }

  /* ---------- Unterblätter: was aus den Einstellungen aufgeht (HS-WPP 21.12.2026) ----------
     Pro-Dialoge (<dialog class="native-vault-dialog">: Tresor & Ablage, Pro-Apps, Wo liegt was?, Google-Übersetzung, Eingangsverlauf …)
     und die Dialoge des Kerns „Bibliothek sichern“ (mit „Wohin sicherst du?“) und „Sprache der App“ bekommen dieselben Regeln:
     Kopfzeile ‹ · Titel · × (am Handy Vollbild-Blatt), Knöpfe 28/32 px, Chips, keine Kästen im Kasten, lange Erklärsätze hinter ⓘ.
     Nur Stil und Verschieben; Kennungen, Knöpfe und Abläufe bleiben. × wirkt wie Esc bzw. wie ein Tipp neben den Dialog. */
  const ERKLAERT = 70;   // Sätze ab dieser Länge sind Erklärung (ⓘ); kürzere sind Zustand oder Hinweis und bleiben sichtbar
  const offenesBlatt = d => d.isConnected && (d.tagName !== 'DIALOG' || d.open);
  let sicherungGetippt = 0;
  document.addEventListener('click', ev => { if (ev.target.closest?.('.dlg.wpp-einst #stSicherung')) sicherungGetippt = Date.now(); }, true);
  /* × in einem Unterblatt: die Fenster darunter von oben nach unten schließen, dann die Einstellungen. Weigert sich eines, ist Schluss. */
  function allesZu() {
    const blaetter = [...document.querySelectorAll('.wpp-ub[data-wpp-ub-liste]')].filter(offenesBlatt).sort((a, b) => (b.tagName === 'DIALOG') - (a.tagName === 'DIALOG')
      || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1));
    if (blaetter.length) { blaetter[0].querySelector(':scope > .wpp-ub-kopf .wpp-ub-zu')?.click(); return; }   // dessen × ruft für den Rest wieder hierher
    if (gebaut?.dlg.isConnected) schliessenEinst();
  }
  function unterblatt(d, name) {
    if (d.dataset.wppUb) return; d.dataset.wppUb = name; d.classList.add('wpp-ub');
    const kern = d.matches('.dlg'), grund = kern ? d.closest('.dlg-grund') : null; grund?.classList.add('wpp-ub-grund');
    const h2 = d.querySelector('h2');   // Pro-Dialoge: oft in .pro-kasten-kopf mit ⓘ daneben – das ⓘ kommt mit in die Kopfzeile
    const h2Info = h2?.parentElement?.matches('.pro-kasten-kopf') ? h2.parentElement.querySelector(':scope > .pro-info') : null;
    const kopf = el('div', 'wpp-ub-kopf'), zurueck = el('button', 'wpp-es-rund wpp-ub-zurueck'), zu = el('button', 'wpp-es-rund wpp-ub-zu'), platz = el('div', 'wpp-ub-titel');
    zurueck.type = zu.type = 'button'; zurueck.append(strich('M15 6l-6 6 6 6')); zu.append(strich('M6 6l12 12M18 6L6 18'));
    zurueck.title = t('zurueck'); zurueck.setAttribute('aria-label', t('zurueck')); zu.title = t('zu'); zu.setAttribute('aria-label', t('zu'));
    const schliessen = () => {
      // Hat das Fenster einen eigenen Schließen-/Abbrechen-Knopf, tut × genau dasselbe (Tresor & Ablage: data-vault="close" ist verborgen;
      // Übernahme bestätigen: data-vault="cancel" – während der Übernahme bricht er ab, ist er gesperrt, tut auch × nichts; Pro-Apps: data-pro-action)
      const eigen = d.querySelector('[data-vault="close"], [data-vault="cancel"], [data-pro-action="close"], [data-pro-action="cancel"]'); if (eigen) { eigen.click(); return; }
      if (kern) { grund?.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }   // wie ein Tipp neben den Dialog (zu() des Kerns)
      const ev = new Event('cancel', { cancelable: true }); d.dispatchEvent(ev); if (!ev.defaultPrevented && d.open) d.close();   // wie Esc
    };
    // Überall gleich (Abnahme HS-WPP): ‹ geht zurück (in die Liste bzw. ins Fenster darunter), × schließt die Einstellungen ganz.
    // Nur wenn das Blatt aus den Einstellungen kam; sonst (z. B. Kachel „Sichern“) schließen beide nur das Blatt.
    const vonSicherung = name === 'sicherung' && Date.now() - sicherungGetippt < 2000;   // der Kern schließt die Einstellungen selbst, bevor er „Bibliothek sichern“ öffnet
    if (vonSicherung) sicherungGetippt = 0;
    if (vonSicherung || gebaut?.dlg.isConnected) d.dataset.wppUbListe = '';
    zurueck.addEventListener('click', () => {
      schliessen();
      if (vonSicherung && !d.isConnected) window.__wfpdf?.dlg?.einstellungen?.();
    });
    zu.addEventListener('click', () => {
      const liste = 'wppUbListe' in d.dataset;
      schliessen();
      if (liste && !offenesBlatt(d)) allesZu();   // bleibt das Blatt offen (laufende Übernahme, gesperrte Ablage), bleibt auch der Rest
    });
    const altKopf = h2?.parentElement?.matches('.pro-kasten-kopf') ? h2.parentElement : null;
    dateiKnopf(d);
    kopf.append(zurueck, platz, zu); d.prepend(kopf); if (h2) platz.append(h2); if (h2Info) kopf.insertBefore(h2Info, zu);
    if (altKopf && !altKopf.children.length) altKopf.hidden = true;
    // Lange Erklärsätze direkt im Dialog hinter ⓘ (Zustände, Meldungen mit Kennung oder role=status bleiben)
    const P = window.ProBedienung, saetze = [...d.children].filter(e => e.tagName === 'P' && !e.id && !e.getAttribute('role') && !Object.keys(e.dataset).some(k => k !== 'keinUe')
      && !/^\s*⚠/.test(e.textContent) && e.textContent.trim().length >= ERKLAERT);
    if (P?.info && saetze.length) {
      const box = document.createElement('div'); saetze.forEach(x => box.append(x));
      const i = P.info('wpp-ub-' + name, box); i.inhalt.dataset.wppUbInfo = ''; kopf.insertBefore(i.knopf, zu); kopf.after(i.inhalt);
    }
  }
  /* Dateiwahl wie die App, nicht wie der Browser („Choose File / No file chosen“): 28-px-Knopf „Datei wählen …“ + Name daneben.
     Das Feld des Kerns bleibt (verborgen) und wird angetippt; Kennung, accept und Auswertung bleiben unverändert. */
  function dateiKnopf(d) {
    for (const i of d.querySelectorAll('input[type=file]:not([data-wpp-datei])')) {
      i.dataset.wppDatei = ''; i.classList.add('wpp-ub-datei-feld'); i.tabIndex = -1;
      const z = el('span', 'wpp-ub-datei'), b = el('button', 'knopf wpp-ub-datei-knopf', t('dateiWaehlen')), n = el('span', 'wpp-ub-datei-name', t('keineDatei'));
      b.type = 'button'; b.addEventListener('click', () => i.click());
      const name = () => { const f = i.files?.[0]; n.textContent = f ? f.name : t('keineDatei'); n.title = f ? f.name : ''; };
      i.addEventListener('change', name); z.append(b, n); i.after(z);
    }
  }
  function unterblaetter() {
    for (const d of document.querySelectorAll('dialog.native-vault-dialog[open]:not([data-wpp-ub])')) unterblatt(d, d.id || 'pro');
    const sich = $('siErstellen')?.closest('#modals .dlg'); if (sich && !sich.dataset.wppUb) unterblatt(sich, 'sicherung');
    const spr = document.querySelector('#modals .dlg .sprach-liste')?.closest('.dlg'); if (spr && !spr.dataset.wppUb) unterblatt(spr, 'sprache');
  }

  /* ---------- Wachen: der Einstellungs-Dialog des Kerns ist der .dlg mit #stAnb ---------- */
  let laeuft = false;
  /* Sprache in den Einstellungen gewechselt: die Kästen der Pro-Module schreiben ihre Wörter beim Bauen. Sobald das Sprachfenster zu ist, die
     Einstellungen am selben Abschnitt neu öffnen; nicht, wenn beim Kern noch Ungespeichertes steht (KI-Schlüssel, Modelle, „Linien“). */
  let sprachWechsel = false;
  document.addEventListener('wfp-sprache', () => { sprachWechsel = !!gebaut; });
  function neuOeffnen() {
    const g = gebaut, x = g.dlg.querySelector('[data-x]'); if (!x || !window.__wfpdf?.dlg?.einstellungen) return;
    wunsch = g.offen; gebaut = null; durch = true; try { x.click(); } finally { durch = false; }
    window.__wfpdf.dlg.einstellungen();
    const dlg = $('stAnb')?.closest('#modals .dlg'); if (dlg) aufbauen(dlg);
  }
  /* Einstellungen gibt es nur EINMAL (Klaus' Tablet, HS-WPP 22.12.2026: aus dem Copilot ging das rohe Fenster des Kerns über dem neuen auf).
     Der Kern öffnet bei jedem Aufruf ein eigenes Fenster, egal wer ruft (Zahnrad, Copilot, KI ohne Schlüssel, Übersetzen). Steht schon eines,
     geht das zweite hier wieder weg, bevor es gezeichnet wird (Beobachter läuft vor dem Bild), und der gewünschte Abschnitt geht im ersten auf.
     Bis zum Aufbau ist ein Kern-Fenster ohnehin unsichtbar (CSS, html.wpp-es-da). */
  document.documentElement.classList.add('wpp-es-da');
  function nurEins() {
    let zweites = false;
    for (const s of document.querySelectorAll('#modals .dlg #stAnb')) {
      const d = s.closest('.dlg'); if (d === gebaut.dlg) continue; zweites = true;
      durch = true; try { d.querySelector('[data-x]')?.click(); } finally { durch = false; } if (d.isConnected) d.closest('.dlg-grund')?.remove();
    }
    if (zweites && wunsch) { const k = wunsch; wunsch = ''; oeffnen(k); }
  }
  const groesse = b => { const g = b / 1e9, z = b < 1e9 ? b / 1e6 : g; return z.toLocaleString(['de-DE', 'en-GB', 'ru-RU', 'ar'][idx()], { maximumFractionDigits: z < 100 ? 1 : 0 }) + ' ' + (b < 1e9 ? ['MB', 'MB', 'МБ', 'ميغابايت'] : ['GB', 'GB', 'ГБ', 'غيغابايت'])[idx()]; };
  /* Ruhiger Hinweis über der Bibliothek, höchstens einmal je Woche (HS-WPP 22.12.2026): Dokumente nur im App-Speicher und weniger als 3 GB frei.
     Quelle und wie sicher die Aussage ist: docs/SICHERUNG-UND-HINTERGRUND.md („App-Speicher auf Android“). */
  const VOLL = 'wpp_speicher_hinweis_v1', WOCHE = 7 * 864e5;
  /* Abschnitt öffnen und seinen Knopf tippen; die Pro-Kästen kommen erst nach dem Öffnen dazu */
  function oeffnenUndTippen(k, id) { window.WPPEinstellungen.zeigen(k); let n = 0; const u = setInterval(() => { const b = $(id); if (b || ++n > 40) clearInterval(u); if (b) b.click(); }, 50); }
  async function speicherHinweis() {
    const P = window.Capacitor?.Plugins, ort = $('sicherungErinnerung'); if (!window.Capacitor?.isNativePlatform?.() || window.WFPDemo?.aktiv || !ort || $('wppSpeicherHinweis') || !ort.parentElement.getClientRects().length) return;   // nur, wenn die Bibliothek zu sehen ist – sonst wäre die Woche verbraucht
    try {
      if (Date.now() - (Number(localStorage.getItem(VOLL)) || 0) < WOCHE || !(window.__wfpdf?.S?.docs?.length || window.__wfpdf?.S?.kaputt?.length)) return;
      if (!P?.WorkflowFiles?.speicher || !P.WorkflowVault || window.WFPNativeVault?.aktiv?.() || (await P.WorkflowVault.state({})).configured !== false) return;
      const frei = Number((await P.WorkflowFiles.speicher({})).frei); if (!(frei >= 0 && frei < 3e9) || $('wppSpeicherHinweis')) return;
      const b = el('div', 'sicherung-erinnerung wpp-speicher-hinweis'); b.id = 'wppSpeicherHinweis'; b.setAttribute('role', 'status');
      const knopf = (text, tun, art = '') => { const k = el('button', 'knopf klein' + art, text); k.type = 'button'; k.addEventListener('click', () => { b.remove(); tun(); }); return k; };
      const zu = knopf('×', () => {}); zu.setAttribute('aria-label', t('zu')); zu.title = t('zu');
      b.append(el('span', '', t('spVoll', { f: groesse(frei) })), knopf(t('spSichern'), () => { oeffnenUndTippen('sicherung', 'stSicherung'); }, ' rot'), knopf(t('spWaehlen'), () => { oeffnenUndTippen('ablage', 'stNativeVault'); }), zu);
      ort.before(b); localStorage.setItem(VOLL, String(Date.now()));
    } catch { /* ohne Angabe kein Hinweis */ }
  }
  setTimeout(speicherHinweis, 5000); setInterval(speicherHinweis, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(speicherHinweis, 1500); });
  const SATZ = new WeakMap();
  async function speicherSatz() {
    const sp = $('stSpeicher'); if (!sp || window.WFPNativeVault?.aktiv?.()) return;
    if (sp.dataset.wppSatz === String(idx())) { const s = SATZ.get(sp); if (s && sp.textContent !== s) sp.textContent = s; return; }   // der Kern schreibt seinen Satz erst später hinein
    SATZ.delete(sp);
    sp.dataset.wppSatz = String(idx()); sp.dataset.keinUe = ''; sp.textContent = '…';
    const nativ = !!window.Capacitor?.isNativePlatform?.(), teile = []; let e = {}, frei = -1;
    try { e = await navigator.storage.estimate(); } catch { /* keine Angabe */ }
    try { frei = Number((await window.Capacitor.Plugins.WorkflowFiles.speicher({})).frei); } catch { /* nur Android nennt es (navigator.storage.quota ist ein fester Wert, kein freier Platz) */ }
    const vorrat = Number(e.usageDetails?.caches) || 0, dok = Math.max(0, (Number(e.usage) || 0) - vorrat - (Number(e.usageDetails?.serviceWorkerRegistrations) || 0));
    if (frei >= 0 && frei < 3e9) teile.push(t('spWenig'));
    if (window.WPPWeb) teile.push(t('spWeb'), t('spWebAlle', { n: groesse(Number(e.usage) || 0) }));   // der Browser nennt nur die Summe der ganzen Adresse
    else teile.push(t(frei >= 0 ? 'spFrei' : 'spDok', { n: groesse(dok), f: groesse(frei) })); if (!window.WPPWeb && vorrat > 2e7) teile.push(t('spVorrat', { m: groesse(vorrat) }));
    if (nativ) { teile.push(t('spApp')); if (window.Capacitor?.Plugins?.WorkflowVault && !window.WFPDemo?.aktiv) teile.push(t('spOrdner')); }
    else { let ja = false; try { ja = await navigator.storage.persisted(); } catch { /* nein */ } teile.push(t(ja ? 'spJa' : 'spNein')); }
    if (!window.WFPNativeVault?.aktiv?.()) { SATZ.set(sp, teile.join(' ')); sp.textContent = teile.join(' '); }
  }
  function pruefen() {
    if (laeuft) return; laeuft = true;
    try {
      if (gebaut && !gebaut.dlg.isConnected) { gebaut = null; document.documentElement.classList.remove('wpp-einst-offen'); }
      if (gebaut) nurEins();
      const dlg = !gebaut && $('stAnb')?.closest('#modals .dlg');
      if (dlg) aufbauen(dlg);
      if (sprachWechsel && !document.querySelector('#modals .sprach-liste')) { sprachWechsel = false; if (gebaut && !gebaut.kernGeaendert) neuOeffnen(); }
      if (gebaut) { sortieren(); void speicherSatz(); if (gebaut.offen === 'ablage') window.WPPAufheben?.zeile(gebaut.sek.ablage.rumpf); }
      unterblaetter();
    } finally { laeuft = false; }
  }
  new MutationObserver(pruefen).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') setTimeout(pruefen, 0); });
  // Der DEMO-Chip im Kopf öffnet die Einstellungen beim Kasten „Demo“ (native-demo.js scrollt dorthin): den Abschnitt aufklappen
  document.addEventListener('click', ev => { if (ev.target.closest?.('#wppDemoMarke')) { wunsch = 'demo'; if (gebaut) { gebaut.wartet = 'demo'; oeffnen('demo', { still: true }); } } }, true);
  window.WPPEinstellungen = Object.freeze({
    offen: () => gebaut?.offen || '',
    oeffnen: k => { pruefen(); if (gebaut) oeffnen(k); return !!gebaut; },
    /* Der eine Weg für alle Aufrufer: Einstellungen beim Abschnitt k zeigen, auch wenn sie schon offen sind */
    zeigen: k => { pruefen(); if (!gebaut) window.__wfpdf?.dlg?.einstellungen?.(); pruefen(); if (gebaut && k) oeffnen(k); return !!gebaut; },
    abschnitte: () => ABSCHNITTE.map(a => a.k),
    zustand: k => { const x = gebaut?.sek[k]; return x ? { text: x.zustand.textContent, art: x.zustand.dataset.wppZustand || '' } : null; },
  });
})();
