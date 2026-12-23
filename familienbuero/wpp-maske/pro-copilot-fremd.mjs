// Maske · fremdsprachige Vorlagen (Baustein, Fassung 1, 22.12.2026). Quelle: Workflow-PDF-Pro native/pro-copilot-fremd.mjs, Pin pro-copilot-fremd-herkunft.json;
// andere Apps übernehmen die Datei byte-gleich. Reine Rechnung: kein Netz, kein DOM, keine Ablage, keine weiteren Dateien.
// Eine Maske, die nur deutsche Briefe kennt, ließe „Мария Ивановна Соколова“, „221 Baker Street“ oder „né le 3 avril 1980“ lesbar hinausgehen. Hier werden solche Stellen
// GEFUNDEN; verdecken muss sie der Aufrufer. Lieber eine Stelle zu viel als eine zu wenig: eine verdeckte Stelle kommt unverändert zurück.
//   fremdeFunde(text, von)          → [{ wert, art }]  Namen, Anschriften, Orte, Geburtsdaten, Nummern, Telefon – en, ru, uk, pl, tr, fr, es, it; Arabisch nur
//                                     nach Anrede oder Beschriftung; sonst Nummern, Telefon, Geburtsdatum. Schon Verdecktes (⟦…⟧) ist nie ein Fund. In deutschem Text greifen nur Regeln mit eindeutig fremdem Kennwort.
//   bekannteFunde(text, bekannte)   → [{ wert, art }]  schon bekannte Personen in anderer Form: Beugung, GROSS, lateinische Schreibweise, andere Vorwahl. bekannte = [{ wert, art }]
//   spracheOhneRegeln(text)         → '' oder eine Kennung ('ar', 'schrift', 'nl', …): Namen und Anschriften werden dort nicht erkannt – vor dem Senden fragen
//   namensFormen(text, name)       → die Formen eines Namens, die in diesem Text stehen
//   spracheMitRegeln(text)          → 'en', 'ru', … wenn die Sprache sicher eine mit Regeln ist, sonst ''
//   andereSchrift(text)             → Stellen in einer Schrift ohne Regeln, zum Verdecken als Ganzes
// art: NAME · ADRESSE · ORT · GEBURTSDATUM · NUMMER · TELEFON
// Grenze: Ein einzelner Name ohne jedes Kennzeichen (keine Anrede, Beschriftung, Grußformel, Initialen, kein Vatersname, nicht mitten im Satz) bleibt unerkannt.
export const FASSUNG = 1;

const VOR = '(?<![\\p{L}\\p{N}])', NACH = '(?![\\p{L}\\p{N}])';
const oder = (s) => s.trim().split(/\s*\|\s*/).map((w) => w.replace(/[.*+?^${}()[\]\\]/g, '\\$&').replace(/ /g, '[ ]')).join('|');   // Wortliste → Ausdruck, Punkt wörtlich
const re = (s, f = 'gu') => new RegExp(s, f);

// ── Wörter ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Lateinischer Namensteil: groß, auch ganz groß, mit Apostroph und Bindestrich; dazwischen kleine Zusätze („de la Cruz“)
const W1 = "\\p{Lu}[\\p{L}\\p{M}]{0,40}(?:['’]\\p{Lu}?[\\p{L}\\p{M}]{1,40})?(?:-\\p{Lu}[\\p{L}\\p{M}'’]{1,40}){0,4}", ZU = '(?:de|del|della|di|da|dos|du|des|la|le|los|van|von|der|bin|al)';
const NAME = `(?:\\p{Lu}\\.[ ]?){0,2}${W1}(?:[ ](?:\\p{Lu}\\.(?![ ]?\\p{Lu}\\.)|(?:${ZU}[ ]){0,2}${W1})){0,3}`;
// Kyrillisch (russisch, ukrainisch)
const KG = '[А-ЯЁІЇЄҐ]', KK = "[а-яёіїєґ'’]", KW = `${KG}(?:${KK}+|[А-ЯЁІЇЄҐ'’]+)(?:-${KG}(?:${KK}+|${KG}+))?`, KI = `${KG}\\.[ ]?(?:${KG}\\.)?`, KNAME = `(?:${KI}[ ]?)?${KW}(?:[ ]${KW}){0,2}(?:[ ]${KI}(?![ ]?${KG}))?`;
const JEDER = `(?:${KNAME}|${NAME})`;
const DATUM = '(?:\\d{1,2}[ ]?[./-][ ]?\\d{1,2}[ ]?[./-][ ]?(?:\\d{4}|\\d{2})|\\d{4}[./-]\\d{1,2}[./-]\\d{1,2}|\\d{1,2}(?:st|nd|rd|th|er|º|°|\\.)?[ ](?:de[ ]|of[ ])?\\p{L}{3,12}\\.?,?[ ](?:de[ ]|del[ ])?\\d{4}|\\p{L}{3,12}\\.?[ ]\\d{1,2}(?:st|nd|rd|th)?,?[ ]\\d{4}|[٠-٩]{1,4}[./-][٠-٩]{1,2}[./-][٠-٩]{2,4})';

// ── Kennwörter je Zweck, alle Sprachen zusammen ──────────────────────────────────────────────────────────────────────────────
const ANREDE = oder('Mr|Mr.|Mrs|Mrs.|Ms|Ms.|Miss|Mx|Mx.|Dr|Dr.|Prof|Prof.|Sir|Monsieur|Madame|Mademoiselle|Mme|Mme.|Mlle|Mlle.|M.|MM.|Maître|Me|Sr.|Sr|Sra.|Sra|Srta.|Srta|Señor|Señora|Señorita|Don|Doña|D.ª|Sig.|Sig|Sig.ra|Sig.na|Signor|Signora|Signorina|Dott.|Dott.ssa|Pan|Pani|Panie|Pana|Panu|Państwo|Sayın|Bay|Bayan');
const GRUSS = oder('Dear|Hi|Hello|Cher|Chère|Bonjour|Estimado|Estimada|Querido|Querida|Hola|Gentile|Gentilissimo|Gentilissima|Gent.|Gent.mo|Egregio|Egr.|Caro|Cara|Spett.|Szanowny|Szanowna|Drogi|Droga|Merhaba');
const RU_ANREDE = `(?:[Уу]важаем${KK}+|УВАЖАЕМ${KG}+|[Шш]ановн${KK}+|[Дд]орог${KK}+|[Гг]осподин${KK}{0,2}|[Гг]оспож${KK}{1,2}|[Гг]-(?:н|на|ну|жа|жи|же|жу)|[Гг]ражданин${KK}{0,2}|[Гг]ражданк${KK}{1,2}|гр\\.|[Пп]ан|[Пп]ан[іауе]|[Пп]анові|[Пп]ане)`;
const KEIN_NAME = new Set(`sir madam madame monsieur customer client cliente clients clienti member tenant resident colleague colleagues team all everyone friend friends sirs applicant patient owner neighbour neighbor guest user subscriber partner parents
  señores señor señora signori signore państwo klient kliencie klienci klienta müşterimiz müşteri müşterimize yetkili клиент клиенты покупатель коллеги друзья господа жильцы жители абонент клієнт клієнте колеги партнери партнёры партнеры
  january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday
  invoice receipt total amount due subtotal payment terms bank transfer shipping handling office supplies train ticket monthly subscription account number order date tax vat net gross balance service services fee price quantity description item page box street road
  please thank yours kind best regards the this that your our we you it if when and or no yes new from to for in on at by phone email fax tel address passport reference ref re subject
  facture total montant client numéro votre notre nous vous merci le la les un une date page objet factura importe total su nuestra nuestro gracias fecha fattura importo totale vostra nostra grazie data oggetto
  уважаемая уважаемый уважаемые уважаемой уважаемому шановна шановний шановні дорогая дорогой дорогие господин госпожа господину госпоже гражданин гражданка пан пані товар услуги оплатить
  просим напоминаем сообщаем уведомляем информируем пожалуйста вы мы ваш ваша ваши вам вас наш наша в с до для и на по за от об о к из не если это договор счёт счет сумма срок дата адрес телефон паспорт квартира оплата директор менеджер просимо повідомляємо нагадуємо будь ваш ваша ми ви рахунок договір сума дата адреса
  terms conditions agreement contract notice statement summary details information general rental lease application form report certificate schedule appendix section chapter part table contents overview introduction privacy important confirmation reminder final first second third annual monthly weekly daily main building floor room copy original draft welcome opening hours working annex amendment power attorney court case legal data protection cancellation termination rechnung angebot vertrag kunde
  faktura kwota razem suma nasz nasza dziękujemy data strona fatura tutar toplam tarih sayfa konu`.split(/\s+/));
const FIRMA = re(`(?<!\\p{L})(?:(?:ltd|limited|llc|inc|plc|corp|corporation|company|co\\.|bank|banque|banco|banca|ag|kg|gmbh|sarl|sas|sa|sl|srl|spa|s\\.[ ]?a\\.|s\\.[ ]?l\\.|s\\.[ ]?r\\.[ ]?l\\.|s\\.[ ]?p\\.[ ]?a\\.|sp\\.[ ]z[ ]o\\.o\\.|a\\.ş\\.|urząd|mairie|comune|ооо|оао|зао|пао|ао|ип|тов|прат|банк)(?!\\p{L})|(?:council|insurance|department|office|agency|authority|university|hospital|clinic|school|service|energy|group|belediye|müdürlü|bankası|üniversite|ministère|préfecture|ministerio|ayuntamiento|ministero|компани|управлени|департамент|министерств|міністерств|администраци|адміністраці|инспекци|інспекці|служб|полици|поліці|университет|університет|больниц|лікарн|школ))`, 'iu');
// Beschriftung, nach der eine Person steht
const PERSON_WORT = oder('Bill to|Sold to|Ship to|Deliver to|Invoice to|Billed to|Name|Full name|First name|Last name|Middle name|Family name|Given name|Maiden name|Surname|Forename|Forenames|Customer|Customer name|Client|Client name|Tenant|Landlord|Patient|Applicant|Policyholder|Beneficiary|Payee|Payer|Account holder|Account name|Cardholder|Child|Spouse|Contact|Attn|Attention|c/o|Recipient|Sender|Employee|Insured|Owner|Signed|Signed by|Received from|Nom|Prénom|Nom et prénom|Nom de famille|Destinataire|Titulaire|Locataire|Bailleur|Bénéficiaire|Assuré|Assurée|Payeur|Facturé à|Adressé à|Nombre|Apellido|Apellidos|Nombre y apellidos|Titular|Destinatario|Inquilino|Arrendatario|Arrendador|Beneficiario|Paciente|Pagador|Asegurado|Cliente|Facturar a|Cognome|Nome e cognome|Nome|Intestatario|Intestato a|Inquilino|Locatario|Locatore|Paziente|Pagatore|Assicurato|Assicurata|Imię|Nazwisko|Imię i nazwisko|Nabywca|Klient|Odbiorca|Płatnik|Najemca|Wynajmujący|Pacjent|Wnioskodawca|Ubezpieczony|Zleceniodawca|Ad|Adı|Soyad|Soyadı|Adı Soyadı|Ad Soyad|Alıcı|Müşteri|Kiracı|Kiraya veren|Hasta|Ödeyen|Gönderen|Sigortalı|Başvuran|Alındı|Teslim alan|Kimden|Kime');
const RU_PERSON = '(?:Ф\\.?[ ]?[ИІ]\\.?[ ]?[ОБ]\\.?|ПІБ|П\\.І\\.Б\\.|Имя|Фамилия|Отчество|Фамилия,?[ ]имя(?:,?[ ]отчество)?|Плательщик|Получатель|Заказчик|Покупатель|Клиент|Заявитель|Владелец|Собственник|Пациент(?:ка)?|Страхователь|Застрахованн[а-я]+|Арендатор|Арендодатель|Наниматель|Наймодатель|Ребёнок|Ребенок|Супруга?|Отправитель|Кому|От[ ]кого|Подпись|Ім’я|Ім\'я|Прізвище|По[ ]батькові|Платник|Одержувач|Отримувач|Замовник|Покупець|Клієнт(?:ка)?|Заявник|Власник|Пацієнт(?:ка)?|Орендар|Орендодавець|Дитина|Відправник)';
const SCHLUSS = oder('Yours sincerely|Yours faithfully|Yours truly|Sincerely|Sincerely yours|Kind regards|Best regards|Warm regards|Regards|Best wishes|Cordialement|Bien cordialement|Salutations distinguées|Sincères salutations|Atentamente|Un cordial saludo|Un saludo|Saludos|Saludos cordiales|Cordiali saluti|Distinti saluti|Un cordiale saluto|Saluti|Z poważaniem|Z wyrazami szacunku|Pozdrawiam|Łączę wyrazy szacunku|Saygılarımla|Saygılarımızla|İyi günler|С уважением|С наилучшими пожеланиями|З повагою|Щиро Ваш');
// Zahlung an/von jemand: hier darf auch ein einzelner Nachname stehen
const GELD = '(?:(?:[Pp]aid|[Pp]ayment|[Rr]efund(?:ed|s)?|[Rr]eimburse(?:d|ment)?|[Ii]nvoice|[Rr]eceipt|[Rr]eceived|[Ss]igned|[Oo]rdered|[Cc]redit(?:ed)?|[Tt]ransfer(?:red)?|[Ii]ssued|[Ss]ent|[Aa]pproved|[Dd]eposit|[Aa]ppointment|[Cc]ontract)(?:[ ]\\p{Ll}+){0,2}[ ](?:by|for|from|to|with|of)|(?:[Rr]eçu|[Rr]embours\\p{Ll}+|[Pp]ay\\p{Ll}*|[Ff]acture|[Vv]irement)(?:[ ]\\p{Ll}+){0,2}[ ](?:de|à|par|pour)|(?:[Rr]ecibid\\p{Ll}|[Rr]eembols\\p{Ll}+|[Pp]agad\\p{Ll}|[Pp]ago|[Ff]actura|[Dd]evoluci[oó]n|[Dd]evolver)(?:[ ]\\p{Ll}+){0,2}[ ](?:de|a|por|para)|(?:[Rr]icevut\\p{Ll}|[Rr]imbors\\p{Ll}+|[Pp]agat\\p{Ll}|[Pp]agamento|[Ff]attura)(?:[ ]\\p{Ll}+){0,2}[ ](?:da|a|per|di)|(?:[Oo]trzyman\\p{Ll}|[Zz]wr\\p{L}+|[Zz]apłac\\p{Ll}+|[Pp]łatność|[Ww]płata|[Ff]aktura)(?:[ ]\\p{Ll}+){0,2}[ ](?:od|dla|przez|na[ ]rzecz))';
const RU_GELD = `(?:(?:[Вв]озврат|[Вв]ернуть|[Вв]озместить|[Оо]плат${KK}+|[Сс]ч[её]т|[Пп]лат[её]ж|[Пп]еревод|[Пп]олучен${KK}*|[Пп]ринято|[Дд]оговор|[Пп]овернення|[Пп]овернути|[Оо]плата|[Рр]ахунок|[Пп]латіж|[Пп]ереказ|[Оо]тримано)(?:[ ]${KK}+){0,2}[ ](?:для|от|на[ ]имя|с|со|від|на[ ]ім’я|з|із))`;

// ── Regeln: [art, Ausdruck mit einer Gruppe, streng = auch in deutschem Text] ────────────────────────────────────────────────
const TRENN = '[ ]*(?:\\([^)\\n]{0,40}\\))?[ ]*(?:[:：][ ]*\\n?[ ]*|\\n[ ]*)';
const NAMEN = [
  re(`${VOR}(?:${ANREDE})[ ]+(?:(?:${ANREDE})[ ]+)?(${NAME})`), re(`${VOR}(?:${GRUSS})[ ]+(?:(?:${ANREDE})[ ]+)?(${NAME})`),
  re(`${VOR}${RU_ANREDE}[ ]+(?:${RU_ANREDE}[ ]+)?(${KNAME})`),
  re(`${VOR}(?:${PERSON_WORT})${TRENN}(${W1}(?:[ ]${W1}){0,2},[ ]${NAME}|${NAME})`, 'giu'), re(`${VOR}(?:${oder('Bill to|Sold to|Ship to|c/o|Attn|Attn.|Nabywca|Alıcı|Facturé à|Facturar a|Intestato a')})[ ]+(${NAME})`, 'giu'),
  re(`${VOR}${RU_PERSON}${TRENN}(${KNAME})`, 'giu'), re(`${VOR}${RU_PERSON}[ ]+(${KW}(?:[ ]${KW}){1,2}|${KW}[ ]${KI})`, 'gu'),
  re(`(?:${SCHLUSS})[ ]*[,.!]?[ ]*\\n\\s*(${JEDER})`, 'giu'),
  re(`${VOR}${GELD}[ ]+(?:(?:${ANREDE})[ ]+)?(${NAME})`), re(`${VOR}${RU_GELD}[ ]+(${KNAME})`),
  re(`${VOR}((?:\\p{Lu}\\.[ ]?){1,2}(?!Box)\\p{Lu}[\\p{Ll}'’]{2,}(?:-\\p{Lu}\\p{Ll}+)?)${NACH}`), re(`${VOR}(${KI}[ ]?${KW}|${KW}[ ]${KI}(?![ ]?${KG}))`),
  re(`${VOR}((?:${KW}[ ]){0,2}${KG}(?:${KK}*(?:ович|евич|йович|ьич|овн|евн|ичн|івн|ївн)${KK}{0,3}|${KG}*(?:ОВИЧ|ЕВИЧ|ЙОВИЧ|ЬИЧ|ОВН|ЕВН|ИЧН|ІВН|ЇВН)${KG}{0,3})(?:[ ]${KW})?)${NACH}`),
  re(`${VOR}(${W1}(?:[ ]${W1}){1,2})['’](?:n?[dt][ae]n|y?[ae]|n?[ıiuü]n|y?[ıiuü])${NACH}`), re(`${VOR}(${W1}(?:[ ]${W1})?)[ ](?:Bey|Hanım|Hanıma|Beye)${NACH}`),
];
const EN_TYP = 'Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr(?!\\.?[ ]+[\\p{Lu}⟦])|Court|Ct|Close|Way|Square|Sq|Boulevard|Blvd|Place|Pl|Terrace|Gardens|Crescent|Grove|Hill|Row|Mews|Highway|Hwy|Parkway|Pkwy|Trail|Circle';
const RU_TYP = '(?:ул(?:иц[аеуы])?|вул(?:иц[яію])?|пр(?:-т|осп(?:ект[а-яіу]?)?|ов(?:улок|улку)?)?|пер(?:еул[а-я]+)?|ш(?:оссе)?|шосе|наб(?:ережн[а-яії]+)?|бул(?:ьвар[а-яіу]?)?|б-р|пл(?:ощ[а-яі]+)?|проезд[а-я]?|проїзд[а-яу]?|мкр|микрорайон|тупик|аллея|алея)', RU_HAUS = '(?:,?[ ]*(?:д(?:ом)?|буд(?:инок)?|корп(?:ус)?|к|стр(?:оение)?|кв(?:артира)?|оф(?:ис)?|под(?:ъезд)?)\\.?[ ]*\\d+[а-яіА-ЯІ]?(?:/\\d+)?|,?[ ]*\\d{1,4}[а-яіА-ЯІ]?(?:[/-]\\d+)?(?!\\d|\\.\\d|[ ]?[\\p{L}%€$₽]))';
const ADRESSEN = [
  re(`${VOR}((?:(?:Flat|Apt\\.?|Apartment|Unit|Suite)[ ]*\\w{1,5},?[ ]+)?\\d{1,5}[A-Za-z]?,?[ ]+(?:[\\p{Lu}\\d][\\p{L}\\d'’.-]*[ ]+){1,4}(?:${EN_TYP})(?!\\p{L})\\.?(?:,?[ ]+(?:Flat|Apt\\.?|Apartment|Unit|Suite|#)[ ]*\\w{1,5})?)`, 'giu'),
  re(`${VOR}(P\\.?[ ]?O\\.?[ ]?Box[ ]*\\d+)`, 'giu'),
  re(`${VOR}(\\d{1,4}(?:[ ]?(?:bis|ter|quater|[A-Da-d]))?,?[ ]+(?:rue|avenue|av\\.|boulevard|bd\\.?|place|chemin|allée|allées|impasse|quai|route|cours|square|passage|résidence|faubourg)[ ][^,;\\n\\d]{2,50}(?:\\d{5}(?!\\d))?)`, 'giu'),
  re(`${VOR}((?:Calle|C/|Cl\\.|Avenida|Avda\\.?|Av\\.|Plaza|Pza\\.?|Paseo|P\\.º|Ronda|Camino|Carretera|Ctra\\.?|Travesía|Urbanización|Glorieta)[ ]*[^,;\\n\\d]{2,45},?[ ]*(?:n\\.?º?[ ]*)?\\d{1,4}[A-Za-z]?(?:,[ ]*\\d{1,2}\\.?[ºª°](?:[ ]*[A-Z\\d]{1,3}(?!\\p{L}))?)?)`, 'gu'),
  re(`${VOR}((?:Via|Viale|V\\.le|Piazza|P\\.za|Piazzale|Corso|C\\.so|Largo|Vicolo|Strada|Contrada|Borgo|Lungomare|VIA|VIALE|PIAZZA|CORSO)[ ][^,;\\n\\d]{2,45},?[ ]*(?:n\\.?[ ]*)?\\d{1,4}(?:[/ ]?[A-Za-z](?!\\p{L}))?)`, 'gu'),
  re(`${VOR}((?:ul\\.|ulica|ulicy|al\\.|aleja|aleje|alei|pl\\.|plac|placu|os\\.|osiedle)[ ]*[^,;\\n\\d]{2,45}\\d{1,4}[A-Za-z]?(?:[ ]?/[ ]?\\d{1,4})?(?:[ ]*(?:m\\.|lok\\.)[ ]*\\d{1,4})?)`, 'giu'),
  re(`${VOR}((?:[\\p{Lu}\\d][\\p{L}\\d.'’]*[ ]){1,3}(?:Mahallesi|Mah\\.|Mh\\.|Sokak|Sokağı|Sok\\.|Sk\\.|Caddesi|Cad\\.|Cd\\.|Bulvarı|Blv\\.)(?:,?[ ]*(?:[\\p{Lu}\\d][\\p{L}\\d.'’]*[ ]){1,3}(?:Sokak|Sokağı|Sok\\.|Sk\\.|Caddesi|Cad\\.|Cd\\.|Bulvarı|Blv\\.|Apt\\.?|Apartmanı))*(?:,?[ ]*(?:No|Kapı|Kat|Daire|D|K)[ ]?[:.]?[ ]*\\d+[A-Za-z]?(?:/\\d+)?)*)`, 'gu'),
  re(`${VOR}(${RU_TYP}\\.?[ ]+(?!\\d+[ ]?(?:EUR|руб))[^,;:\\n\\d]{2,40}${RU_HAUS}*)`, 'giu'), re(`${VOR}((?:\\d+-?[а-яії]{1,2}[ ])?${KW}(?:[ ]${KW})?[ ](?:улица|улице|вулиця|вулиці|проспект[еу]?|переулок|переулке|провулок|шоссе|шосе|набережная|набережній|бульвар[еі]?|площадь|площа|проезд)(?!\\p{L})${RU_HAUS}*)`, 'gu'),
  re(`${VOR}((?:дом|буд(?:инок)?|кв(?:артира)?)\\.?[ ]*\\d+[а-яі]?(?:,?[ ]*(?:кв|корп|стр)\\.?[ ]*\\d+)*)${NACH}`, 'giu'),
];
const GELDWORT = '(?![ ]?(?:EUR|USD|GBP|PLN|TRY|TL|CHF|RUB|UAH|€|\\$|£|zł|₽|₴|руб|грн|kWh|km|kg))', STADT = `${W1}(?:[ -](?:(?:${ZU}|sur|en|sous)[ -])?${W1}){0,2}`, KSTADT = `${KW}(?:[- ]${KW})?`;
const ORTE = [
  re(`${VOR}((?:${W1}[ ]){0,2}(?:${W1}),?[ ]+[A-Z]{1,2}\\d[A-Z\\d]?[ ]?\\d[A-Z]{2})${NACH}`), re(`${VOR}([A-Z]{1,2}\\d[A-Z\\d]?[ ]\\d[A-Z]{2})${NACH}`),
  re(`${VOR}((?:${W1}[ ]){0,2}${W1},[ ]*[A-Z]{2}[ ]+\\d{5}(?:-\\d{4})?)${NACH}`),
  re(`(?<![\\p{L}\\p{N}.,/-])(\\d{2}-\\d{3}[ ]+${STADT})${NACH}`), re(`(?<![\\p{L}\\p{N}.,/-]|\\d[ ])(\\d{5}[ ]+${GELDWORT}${STADT}(?:[ ]?\\([A-Z]{2}\\))?)${NACH}`),
  re(`(?<![\\p{L}\\p{N}.,/-]|\\d[ ])(\\d{5,6},?[ ]+(?:(?:г|м|с|смт|пос)\\.[ ]*)?${GELDWORT}${KSTADT})${NACH}`), re(`(?<!\\d[ ]?)${VOR}((?:г|гор|м|с|смт|пос|дер)\\.[ ]?${KSTADT})${NACH}`),
];
const GEB_VOR = `(?:${oder('date of birth|birth date|birthdate|DOB|D.O.B.|birthday|born on|born|date de naissance|né le|née le|né|née|fecha de nacimiento|fecha de nac.|nacido el|nacida el|nacido|nacida|f. nac.|data di nascita|nato il|nata il|nato|nata|data urodzenia|urodzony|urodzona|ur.|doğum tarihi|doğum|d. tarihi|дата рождения|родился|родилась|рождения|рожд.|дата народження|народився|народилася|народилась|нар.|تاريخ الميلاد|المولود في|المولودة في|מיום לידה|ημερομηνία γέννησης')})`;
const GEBURT = [re(`${VOR}${GEB_VOR}(?!\\p{L})[^\\d٠-٩\\n]{0,24}?\\n?[ ]*(${DATUM})`, 'giu'), re(`(${DATUM})[ ]*(?:г\\.?[ ]?р\\.?|года[ ]+рождения|г\\.[ ]*рождения|р\\.[ ]?н\\.|року[ ]+народження|doğumlu)`, 'giu')];
// Beschriftung, nach der eine persönliche Nummer steht (nicht: Rechnung, Счёт №, Faktura, Facture)
const NR = oder('No|No.|Nr|Nr.|N°|Nº|N.|N.º|Num|Num.|Number|ID|Code|Reference|Ref|Ref.|№|#|Numarası|Numara|Numer|Número|Numéro|Numero|номер');
const NUM_WORT = oder("reference|ref|ref.|case ref|référence|réf|réf.|referencia|riferimento|rif.|sygnatura|nr sprawy|dosya|passport|id card|identity card|identity|national id|id|social security|ssn|driver's license|driver’s license|drivers license|driving licence|driving license|licence|license|account|customer|client|member|membership|policy|contract|patient|insurance|tax id|tax|taxpayer|national insurance|nhs|medicare|medicaid|case|file|claim|tenancy|booking|card|sort code|employee|student|passeport|carte d'identité|carte d’identité|cni|sécurité sociale|nir|n° client|numéro client|numéro de client|contrat|compte|dossier|assuré|adhérent|police|allocataire|numéro fiscal|pasaporte|dni|nie|nif|cif|seguridad social|número de cliente|cliente|contrato|cuenta|póliza|expediente|tarjeta|passaporto|codice fiscale|carta d'identità|carta d’identità|tessera sanitaria|patente|numero cliente|contratto|conto|polizza|pratica|pesel|nip|regon|dowód osobisty|dowodu osobistego|dowodu|dowód|paszport|paszportu|numer klienta|klienta|umowa|umowy|konto|konta|polisa|polisy|legitymacja|t.c. kimlik|tc kimlik|t.c.|kimlik|pasaport|müşteri|vergi|vergi kimlik|sözleşme|hesap|poliçe|sicil|sgk|abone")
  + `|паспорт[а-яу]{0,2}|сер[иі][яию]|инн|іпн|рнокпп|снилс|огрн(?:ип)?|кпп|бик|мфо|р/с|к/с|р/р|расч[её]тн[а-я]+[ ]сч[её]т[а-я]{0,2}|лицев[а-я]+[ ]сч[её]т[а-я]{0,2}|розрахунков[а-яі]+[ ]рахун[а-яо]+|особов[а-яі]+[ ]рахун[а-яо]+|полис[а-я]{0,2}|поліс[а-яу]{0,2}|договор[а-я]{0,2}|договір|договор[уі]|удостоверени[а-я]|посвідчення|дел[оауе]|справ[аиу]|карт[аыеуи]|(?:номер|код)[ ](?:клиента|клієнта|карты|картки|полиса|поліса|договора|договору|дела|справи|телефона)|табельн[а-я]+|رقم(?:[ ][\\p{L}]+){0,2}`;
const NWERT = '(?:\\p{Lu}{1,6}[ -]?)?(?=[\\p{Lu}\\d./-]*\\d)[\\p{Lu}\\d][\\p{Lu}\\d./-]*(?:[ ](?:№[ ]?)?(?=[\\p{Lu}\\d./-]*\\d\\d)[\\p{Lu}\\d][\\p{Lu}\\d./-]*(?![\\p{Ll}]))*(?:[ ]\\p{Lu}(?![\\p{L}\\p{N}.]))?';
const NUMMERN = [
  re(`${VOR}(?:${NUM_WORT})(?!\\p{L})(?:[ ]+(?:${NR}|number|is|es|est|è|to|serie|seria|серия|серія)(?!\\p{L}))*[ ]*[:.#]?[ ]*(?:№|N°|Nº|n°|nº)?[ ]*[:.]?[ ]*\\n?[ ]*(${NWERT})`, 'giu'),
  re(`${VOR}(\\d{3}-\\d{2}-\\d{4}|\\d{3}-\\d{3}-\\d{3}[ -]\\d{2}|[XYZ]?\\d{7,8}-?[A-Z]|[A-Z]{6}\\d{2}[A-Z]\\d{2}[A-Z]\\d{3}[A-Z])${NACH}`), re(`(?<![\\p{L}\\p{N}]|\\d[.,/-])(\\d{9,34}|[٠-٩]{7,34})(?![\\p{L}\\p{N}]|[.,]\\d)`),
  re(`${VOR}([A-Z]{2}\\d{2}(?:[ ]?[A-Z\\d]{4}){3,7}(?:[ ]?[A-Z\\d]{1,3})?)${NACH}`),
];
const TEL_WORT = `(?:${oder('tel|tel.|téléphone|telephone|telefon|telefono|teléfono|tél|tél.|phone|mobile|mob.|cell|call|fax|móvil|cellulare|cell.|kom.|gsm|телефон|тел|тел.|моб.|звоните|звонить|هاتف|الهاتف|جوال|טלפון|τηλ.')})`;
const TELEFON = [
  re(`${VOR}${TEL_WORT}(?!\\p{L})[ ]*(?:no\\.?|n°)?[ ]*[:.]?[ \\u200e\\u200f]*((?:\\+|\\()?[\\d٠-٩](?:[ ()./-]{0,3}[\\d٠-٩]){5,14})(?![\\d٠-٩])`, 'giu'),
  re('(?<![\\p{L}\\p{N}])((?:\\+|00)\\d{1,3}(?:[ ()./-]{0,3}\\d){6,12})(?!\\d)'), re('(?<![\\p{L}\\p{N}])(\\(\\d{2,5}\\)[ ]?\\d(?:[ -]?\\d){5,9})(?![\\p{L}\\p{N}])'), re('(?<![\\p{L}\\p{N}.,/-]|\\d[ ])(0\\d(?:[ .-]?\\d){7,10})(?![\\p{L}\\p{N}]|[.,/-]\\d)'),
  re('(?<![\\p{L}\\p{N}.,/-])(8[ -]?\\(?\\d{3}\\)?(?:[ -]?\\d){7})(?![\\p{L}\\p{N}]|[.,/-]\\d)'), re('(?<![\\p{L}\\p{N}.,/-])(\\d{3}[-.]\\d{3}[-.]\\d{4})(?![\\p{L}\\p{N}]|[.,/-]\\d)'),
];

// ── Arabisch: keine Großbuchstaben, darum Namen nur nach Anrede, Beschriftung, Grußformel oder mit „بن“/„عبد ال…“; Füllwörter beenden den Namen (Regeln aus WPP-B4) ──
const AW = '[ء-يٱ-ۓ]{2,}', AV = '(?<![\\p{L}\\p{N}])', AP = '(?:[وفبلك]{1,2})?';
const AR_ANREDE = '(?:ال|لل)?(?:سيدة|سيد|آنسة|أستاذة|أستاذ|دكتورة|دكتور|مهندسة|مهندس|شيخ)|عزيزتي|عزيزي|حضرة';
const AR_KEIN = /^(?:ال)?(?:محترم|محترمة|كريم|كريمة|فاضل|فاضلة|مدير|مديرة|رئيس|مسؤول|موظف|عميل|عميلة|زبون|مستأجر|مالك|قاضي|سادة|سيدات|سيد|سيدة|آنسة|أستاذ|أستاذة|دكتور|دكتورة|مهندس|مهندسة|شيخ)$|^(?:نرجو|يرجى|نود|نحيطكم|نفيدكم|نبلغكم|إلى|الى|من|في|على|عن|مع|أن|إن|هذا|هذه|بعد|قبل|تحية|وبعد|أما|لقد|قد|تم|كما|حول|بشأن|بخصوص|بتاريخ|رقم|العنوان|الهاتف|تاريخ|المحترمين|و)$/u;
const AR = [
  ['NAME', new RegExp(`${AV}${AP}(?:${AR_ANREDE})[ ]*[/:]?[ ]+(?:(?:${AR_ANREDE})[ ]*[/:]?[ ]+)?(${AW}(?:[ ]+${AW}){0,3})`, 'gu')],
  ['NAME', new RegExp(`${AV}(?:ال)?(?:اسم(?:[ ]+(?:ال)?(?:كامل|أول|عائلة|عائلي|مستأجر|مريض|عميل|أب|أم|زوج|زوجة|مستلم))?|لقب|مستأجر|مؤجر|مريض|مريضة|مستلم|مستفيد|عميل|متقدم|موقع)[ ]*[:\\n][ \\n]*(${AW}(?:[ ]+${AW}){0,3})`, 'gu')],
  ['NAME', new RegExp(`${AV}(${AW}[ ]+(?:بن|بنت|ابن|ابنة|أبو|آل)[ ]+${AW}(?:[ ]+${AW})?)`, 'gu')],
  ['NAME', new RegExp(`${AV}((?:${AW}[ ]+)?عبد[ ]?ال[ء-ي]{3,}(?:[ ]+${AW})?)`, 'gu')],
  ['NAME', new RegExp(`(?:التحية|التحيات|الاحترام|التقدير|التوقيع|بإخلاص)[ ،,:.]*\\n\\s*(${AW}(?:[ ]+${AW}){1,3})`, 'gu')],
  ['ADRESSE', new RegExp(`${AV}${AP}((?:شارع|طريق|حي|ميدان|زقاق|بناية|عمارة|شقة)[ ]+[^،,;:.\\n]{2,40}(?:[،,][ ]*(?:رقم|عمارة|شقة|بناية|منزل|مبنى|الطابق)?[ ]*\\d+)*)`, 'gu')],
  ['ADRESSE', new RegExp(`${AV}(?:ال)?عنوان(?:[ ]+السكن)?[ ]*[:\\n][ \\n]*([^\\n]{4,80})`, 'gu')],
  ['GEBURTSDATUM', new RegExp(`(?:تاريخ[ ]+(?:ال)?(?:ميلاد|ولادة)|مواليد|ولدت?[ ]+(?:في|بتاريخ))[^\\d\\n]{0,12}\\n?[ ]*(${DATUM})`, 'gu')],
  ['NUMMER', new RegExp(`(?:رقم|حساب|جواز|هوية|بطاقة|عقد|ملف|وثيقة|بوليصة|تأمين)[^\\d\\n]{0,30}(\\d(?:[\\d /-]*\\d)?)`, 'gu')],
];
const arabisch = (t) => /[ء-ي]/.test(t);
/** Ein arabischer Fund ohne Füllwörter am Ende oder mittendrin („أحمد منصور نرجو“ → „أحمد منصور“). */
const arName = (w) => { const l = []; for (const x of w.split(/\s+/)) { if (AR_KEIN.test(x)) break; l.push(x); } return l.join(' '); };

// ── Sprache schätzen ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const WOERTER = {
  de: 'der die das und ist sind nicht mit für von zu den dem ein eine auf im wird werden sie ihre ihr bitte wir bis zum zur oder bei nach als auch an des einer eines einem einen ihrem ihren vom aus dass dieser diese',
  en: 'the and of to is are not with for from your you we please by on in at this that or be will our as it has have dear phone birth passport customer received questions street refund',
  pl: 'i w na z się nie do jest że oraz od po dla przez pani pan prosimy które który nr ul dnia za są lub jako szanowna szanowny o pod numer prosimy zwrot otrzymano dziękujemy faktura',
  tr: 've bir bu için ile olarak da sayın olan tarihi gibi daha kadar sonra veya lütfen numarası göre ise size sizin alıcı doğum müşteri pasaport adına iade tutarı sorular alındı',
  fr: 'le la les et des du est une pour dans que qui vous votre nous avec sur au par pas ne ce cette sont veuillez de à aux ou je merci n',
  es: 'el la los las y de que en un una es por con para su del se no al como más usted le estimado estimada',
  it: 'il la di e che un una per con non del della sono dei le si al nel alla gentile più questo',
  nl: 'de het een en van is niet met voor op te dat aan zijn uw wij bij naar of als om deze geachte',
  pt: 'o a os as e de que em um uma é por com para seu do da não ao mais você se no na prezado prezada',
  ro: 'și în la de cu pe nu este un o pentru din care sunt să mai ca vă dumneavoastră prin al stimate',
  cs: 'a v na se je že z do pro s o jako za by od po pan paní vážený nebo jsou není ve vážená',
  sk: 'a v na sa je že z do pre s o ako za by od po pán pani vážený alebo sú nie vo vážená',
  hr: 'i u na se je da za od s su nije po ili kao iz do koji što gospodin gospođa sa poštovani poštovana',
  hu: 'a az és hogy nem egy van meg is ez mint vagy kérjük tisztelt az ön részére szerint',
  sq: 'dhe në të e i për një me që nga është nuk ju se ka si ose këtë zotëri', sv: 'och att det som en på är av för med den till inte om ett ni vi har kan ska', da: 'og at det som en på er af for med den til ikke om et vi har kan skal de',
  vi: 'và của là có không được cho người trong với các này một ông bà để từ', id: 'yang dan di ini untuk dengan tidak dari pada anda kami adalah atau ke itu akan',
};
const LISTE = Object.fromEntries(Object.entries(WOERTER).map(([k, v]) => [k, new Set(v.split(' '))]));
const MIT_REGELN = new Set(['de', 'en', 'ru', 'uk', 'pl', 'tr', 'fr', 'es', 'it']);
const zaehlen = (t) => { const w = t.toLocaleLowerCase('de').match(/\p{L}+/gu) || []; return { w, n: Object.fromEntries(Object.keys(LISTE).map((k) => [k, w.filter((x) => LISTE[k].has(x)).length])) }; };
const ANDERE_SCHRIFT = /(?![\p{Script=Latin}\p{Script=Cyrillic}])\p{L}/gu;
/** Sieht der Text deutsch aus? Dann greifen nur Regeln, deren Kennwort es im Deutschen nicht gibt. */
export function istDeutsch(text) { const { n } = zaehlen(String(text)); const andere = Math.max(...Object.entries(n).filter(([k]) => k !== 'de').map(([, z]) => z)); return n.de >= 2 && n.de > andere * 1.2; }
/** '' = Sprache mit Regeln oder zu kurz zum Sagen; sonst eine Kennung. Schätzung: Ein einzelner kurzer Satz kann durchfallen. */
export function spracheOhneRegeln(text) {
  const t = String(text), alle = (t.match(/\p{L}/gu) || []).length, fremd = (t.match(ANDERE_SCHRIFT) || []).length;
  if (fremd >= 4 && fremd > alle * 0.1) return /\p{Script=Arabic}/u.test(t) ? 'ar' : 'schrift';
  if (alle < 12) return '';
  if ((t.match(/\p{Script=Cyrillic}/gu) || []).length > alle * 0.3) { const x = (t.match(/[ўЎђћџљњјѓќЂЋЏЉЊЈЃЌқңғүұһәөҚҢҒҮҰҺӘӨ]/g) || []).length; return x >= 2 && x > (t.match(/[ыэёіїєґЫЭЁІЇЄҐ]/g) || []).length ? 'kyrillisch' : ''; }
  const { w, n } = zaehlen(t), mit = Math.max(...Object.entries(n).filter(([k]) => MIT_REGELN.has(k)).map(([, z]) => z)), [k, z] = Object.entries(n).filter(([x]) => !MIT_REGELN.has(x)).sort((a, b) => b[1] - a[1])[0];
  if (istDeutsch(t)) return '';   // „pro“, „na“, „a“ gibt es auch in deutschen Absätzen
  if (z > mit * 1.3 && new Set(w.filter((x) => LISTE[k].has(x))).size >= 3) return k;   // drei verschiedene Wörter: „pro“ allein sagt nichts
  const eigen = w.filter((x) => /[șțăâřěůčďťňľĺŕőűãõøåæđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/u.test(x)).length; return eigen >= 3 && eigen > mit && eigen > w.length * 0.12 ? 'latein' : '';
}
/** Sicher eine der Sprachen mit Regeln? → 'de', 'en', 'ru', …; '' = nicht sicher zu sagen. Verlangt mindestens zwei verschiedene häufige Wörter und deutlichen Vorsprung vor
 *  Sprachen ohne Regeln; kyrillisch genügen Buchstaben, die es nur im Russischen oder Ukrainischen gibt. Schon Verdecktes zählt nicht. */
export function spracheMitRegeln(text) {
  const t = String(text).replace(/⟦[^⟦⟧\n]*⟧/g, ' '); if (spracheOhneRegeln(t)) return '';
  const alle = (t.match(/\p{L}/gu) || []).length, kyr = (t.match(/\p{Script=Cyrillic}/gu) || []).length;
  if (kyr > alle * 0.3) return /[іїєґІЇЄҐ]/.test(t) ? 'uk' : /[ыэёЫЭЁ]/.test(t) || /(?<!\p{L})(?:для|что|или|уважаем(?:ая|ый|ые|ой|ому|ую)|оплат\p{L}+|пожалуйста|просим|плательщик|рождения|клиента|получено|получатель|улица|квартира)(?!\p{L})/iu.test(t) ? 'ru' : '';
  const { w, n } = zaehlen(t), l = Object.entries(n).sort((a, b) => b[1] - a[1]), [k, z] = l.find(([x]) => MIT_REGELN.has(x)), ohne = l.find(([x]) => !MIT_REGELN.has(x))[1];
  return new Set(w.filter((x) => LISTE[k].has(x))).size >= 2 && z > ohne ? k : '';
}
/** Stellen in einer Schrift ohne Regeln (ein arabischer Name in einem deutschen Brief), längste zuerst. */
export const andereSchrift = (text) => [...new Set((String(text).match(/(?:(?![\p{Script=Latin}\p{Script=Cyrillic}])\p{L}\p{M}*)+(?:[ \u060c'’-]+(?:(?![\p{Script=Latin}\p{Script=Cyrillic}])\p{L}\p{M}*)+)*/gu) || []).filter((x) => (x.match(/\p{L}/gu) || []).length >= 2))].sort((a, b) => b.length - a.length);

// ── Finden ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const kyrillisch = (t) => /[А-Яа-яЁёІіЇїЄєҐґ]/.test(t), ziffern = (t) => (t.match(/[\d٠-٩]/g) || []).length, R = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TYPWORT = re(`^(?:${EN_TYP}|${RU_TYP}|ulica|ul|al|pl|rue|avenue|boulevard|place|calle|plaza|via|viale|piazza|corso|sokak|caddesi|mahallesi|дом|буд|кв|flat|apt|no|daire|улица|вулиця|проспект|переулок|провулок|der|die|das|del|des|dei|della|de|la|le|los|las|di|du|от|для)$`, 'iu');
/** Formen eines kyrillischen Worts, die im Text wirklich stehen („Соколовой“, „СОКОЛОВУ“); ё = е */
function formen(text, wort) {
  const stamm = wort.replace(/[аеёиоуыэюяйьії]{1,2}$/iu, ''); if (stamm.length < 3) return [];
  const m = [...stamm].map((c) => (/[её]/i.test(c) ? '[её]' : R(c))).join('');
  return [...new Set([...text.matchAll(re(`${VOR}${m}[а-яёіїєґ]{0,4}${NACH}`, 'giu'))].map((x) => x[0]).filter((x) => /^\p{Lu}/u.test(x)))];
}
/** Ein Name in den Formen, in denen er in diesem Text steht: kyrillisch gebeugt, arabisch mit vorangestelltem „و“, „ل“ … */
export function namensFormen(text, name) {
  const aus = [], t = String(text);
  for (const x of String(name).split(/[ ,.]+/)) {
    if (x.length < (arabisch(x) ? 3 : 4) || KEIN_NAME.has(x.toLocaleLowerCase('de')) || /^(?:van|von|der|del|della)$/i.test(x)) continue;
    if (kyrillisch(x)) aus.push(...formen(t, x)); else if (!arabisch(x)) aus.push(x);
    else if (!AR_KEIN.test(x) && !/^(?:عبد|ابن|بنت|أبو)$/u.test(x)) aus.push(...[...t.matchAll(re(`${AV}[وفبلك]{0,2}${R(x)}(?![\\p{L}\\p{N}])`))].map((m) => m[0]));
  }
  return [...new Set(aus)];
}
/** Der Teil des Textes, der nicht deutsch ist. genau = false: alles, was nicht klar deutsch ist (die Vorlage ist fremdsprachig). genau = true ('auto'): nur Zeilen mit einem
 *  fremden Kennzeichen und je sechs Zeilen Umgebung („Dear …“ samt Anschrift und Gruß) – kurze deutsche Texte und Fragen bleiben unberührt. */
const FREMDE_ZEILE = re(`(?:${VOR}(?:${GRUSS}|Yours|Regards|Sincerely|${oder("bill to|ship to|sold to|phone|date of birth|passport no|customer number|account number|nabywca|klienta|urodzenia|dowodu|umowa|alıcı|doğum|müşteri|sözleşme|lütfen|téléphone|naissance|passeport|numéro|teléfono|nacimiento|pasaporte|número|telefono|nascita|passaporto|codice fiscale")})(?!\\p{L})|^[ ]*(?:${SCHLUSS})[ ]*[,.!]?[ ]*$)`, 'iu');
const passt = (r, x) => { r.lastIndex = 0; const da = r.test(x); r.lastIndex = 0; return da; };
/** Fremde Anrede, Beschriftung, Grußformel oder Anschrift in dieser Zeile? */
const kennzeichen = (x) => FREMDE_ZEILE.test(x) || ADRESSEN.some((r) => passt(r, x)) || passt(IMMER[0][1], x);
function fremderTeil(t, genau) {
  if (!genau && !istDeutsch(t)) return t;
  const z = t.split('\n'), art = z.map((x) => { if (kyrillisch(x) || arabisch(x)) return 'schrift'; const { n } = zaehlen(x), f = Math.max(...Object.entries(n).filter(([k]) => k !== 'de').map(([k, y]) => (MIT_REGELN.has(k) ? y : y - 2))); return n.de >= 2 && n.de >= f ? 'de' : f >= 2 && f > n.de || (n.de < 2 && kennzeichen(x)) ? 'fremd' : ''; });
  if (genau && !art.includes('fremd') && !art.includes('de') && !istDeutsch(t)) { const { w, n } = zaehlen(t), da = new Set(w); if (Object.entries(n).some(([k, y]) => k !== 'de' && y > Math.max(1, n.de * 1.5) && [...da].filter((x) => LISTE[k].has(x) && !LISTE.de.has(x)).length >= 2)) return t; }   // ein Wort, das nur oft vorkommt (Feldliste), macht keine Sprache
  const nah = (i, w) => art.slice(Math.max(0, i - 6), i + 7).some((a) => w.includes(a));
  // Zeile mit fremder Schrift in deutschem Umfeld: ihre lateinischen Wörter klein, dann hält sie keine Regel für einen Namen
  return z.map((x, i) => (art[i] === 'schrift' ? (nah(i, ['fremd']) && !istDeutsch(x) ? x : x.replace(/(?<![\p{L}\p{N}-])\p{Script=Latin}+(?![\p{N}-])/gu, (w) => (w.length > 2 ? w.toLocaleLowerCase('de') : w))) : art[i] !== 'de' && nah(i, ['fremd']) ? x : art[i] === '' && nah(i, ['schrift']) && !/\p{L}{3}/u.test(x) ? x : null)).filter((x) => x !== null).join('\n');
}
/* Gilt überall, auch mitten in einem deutschen Satz: eindeutig fremde Anrede, Bitte um einen Brief, britische Postleitzahl */
const IMMER = [['NAME', re(`${VOR}(?:Mr\\.?|Mrs\\.?|Ms\\.?|Mx\\.?|Monsieur|Madame|Mme|Señor|Señora|Signor|Signora|Sayın|Dear)[ ]+(?:(?:${ANREDE})[ ]+)?(${NAME})`)], ['NAME', re(`${VOR}(?:[Ww]rite|[Ll]etter|[Rr]eply|[Mm]essage|[Ss]end)[^.\\n]{0,24}[ ](?:to|for|from)[ ]+(${W1}(?:[ ]${W1}){1,2})`)], ['ORT', ORTE[0]], ['ORT', ORTE[1]]];
/** Alltagswörter und Überschriften aus einem gefundenen Namen nehmen; '' = kein Name. */
function nameSauber(roh) {
  let w = roh.replace(/\s+/g, ' ').trim().split(' '); const nie = (x) => !/^\p{Lu}\.$/u.test(x) && KEIN_NAME.has(x.toLocaleLowerCase('de').replace(/[^\p{L}]/gu, ''));
  while (w.length && nie(w[0])) w.shift(); const i = w.findIndex(nie); if (i > 0) w = w.slice(0, i);
  const n = w.join(' ').replace(/[,;:]+$/, '').replace(/(\p{L}{3,})['’]s$/u, '$1'); return (n.match(/\p{L}/gu) || []).length < 2 || FIRMA.test(n) ? '' : n;
}
/** von: 'auto' = gemischter oder unbekannter Text (Gespräch, deutsche Vorlage): nur Stellen mit fremdem Kennzeichen; sonst gilt der Text als fremdsprachig, außer er ist klar deutsch. */
export function fremdeFunde(text, von = '') {
  const ganz = String(text).replace(/⟦[^⟦⟧\n]*⟧/g, '⟦·⟧'), aus = new Map();   // schon Verdecktes ist kein Fund mehr
  const t = fremderTeil(ganz, von === 'auto'), deutsch = !t;
  const dazu = (w, art) => { for (const z of String(w).split('\n')) { const x = z.replace(/[ \t]+/g, ' ').trim().replace(/[,;:،]+$/, '').replace(/(?<=[\p{L}\p{N}]{3})\.$/u, ''); if (!/[⟦⟧]/.test(x) && (x.match(/[\p{L}\p{N}]/gu) || []).length >= 2 && !aus.has(x)) aus.set(x, art); } };
  const name = (w) => { const n = nameSauber(arabisch(w) ? arName(w) : w); if (n) dazu(n, 'NAME'); }, ort = (w) => { const n = nameSauber(w); if (n && n.length >= 3) dazu(n, 'ORT'); };
  // In deutschem Text: was an einem fremden Kennwort hängt. Telefon und Nummern nur im fremden Teil – im deutschen gelten die Regeln der Maske selbst
  const wo = deutsch ? ganz : t, datum = re(`^${DATUM}$`, 'u');
  for (const r of GEBURT) for (const m of ganz.matchAll(r)) dazu(m[1], 'GEBURTSDATUM');
  for (const [art, r] of IMMER) for (const m of ganz.matchAll(r)) (art === 'NAME' ? name(m[1]) : dazu(m[1], art));
  for (const r of ADRESSEN) for (const m of wo.matchAll(r)) if (!deutsch || !istDeutsch(m[1])) dazu(m[1], 'ADRESSE');
  if (deutsch) return fertig(aus, ganz);
  for (const r of TELEFON) for (const m of t.matchAll(r)) if (ziffern(m[1]) >= 6 && !datum.test(m[1].trim())) dazu(m[1], 'TELEFON');
  for (const r of NUMMERN) for (const m of t.matchAll(r)) if (ziffern(m[1]) >= 4 && !datum.test(m[1].trim())) { dazu(m[1], 'NUMMER'); for (const x of m[1].split(/[ №]+/)) if (ziffern(x) >= 4) dazu(x, 'NUMMER'); }
  if (arabisch(t)) for (const [art, r] of AR) for (const m of t.matchAll(r)) { if (art === 'NUMMER' && ziffern(m[1]) < 4) continue; if (art === 'NAME') name(m[1]); else dazu(m[1], art); }
  namenUndOrte(t, aus, dazu, name, ort);
  return fertig(aus, ganz);
}
function namenUndOrte(t, aus, dazu, name, ort) {
  for (const r of ORTE) for (const m of t.matchAll(r)) dazu(m[1], 'ORT');
  for (const r of NAMEN) for (const m of t.matchAll(r)) name(m[1]);
  // Anschriftblock: Zeile nur aus zwei bis vier großen Wörtern, und in den zwei Zeilen darunter eine Anschrift oder ein Ort
  const z = t.split('\n').map((x) => x.trim()), adr = (x) => Boolean(x) && [...ADRESSEN, ...ORTE].some((r) => { r.lastIndex = 0; const da = r.test(x); r.lastIndex = 0; return da; }), gross = re(`^${JEDER}$`, 'u');
  for (let i = 0; i < z.length; i++) if (/ /.test(z[i]) && gross.test(z[i]) && !/\d/.test(z[i]) && (adr(z[i + 1]) || adr(z[i + 2])) && !adr(z[i])) name(z[i]);
  // Zeile nur aus zwei oder drei großen Wörtern, keines davon ein übliches Überschriftenwort: ein Name
  for (const x of z) if (/ /.test(x) && gross.test(x) && x.split(' ').length <= 3 && !x.split(/[ -]/).some((y) => KEIN_NAME.has(y.toLocaleLowerCase('de')))) name(x);
  // Satzanfang: „Olivia Sampleton will call“
  for (const m of t.matchAll(re(`(?<=^|[.!?:][ ]|\\n)(${KW}(?:[ ]${KW}){1,2}|${W1}(?:[ ](?:${ZU}[ ])?${W1}){1,2})(?=[ ]\\p{Ll}{2,})`))) name(m[1]);
  // Aufzählung im Satz: „тел. …, Ольга Петрова.“
  for (const m of t.matchAll(re(`(?<=[,;][ ])(${KW}(?:[ ]${KW}){1,2}|${W1}(?:[ ](?:${ZU}[ ])?${W1}){1,2})(?=[ ]*(?:[.,;\\n)]|$))`))) name(m[1]);
  // Ort hinter einer gefundenen Anschrift („5 High Street, Leeds“), hinter „wohnhaft in“ und vor einer Postleitzahl
  for (const [w, art] of [...aus]) if (art === 'ADRESSE') for (const m of t.matchAll(re(`${R(w)}\\.?[ ]*(?:[,/]|\\n)?[ ]*(?:in[ ]|à[ ]|a[ ]|en[ ]|г\\.[ ]?|м\\.[ ]?)?(${KSTADT}|${STADT})(?=[ ]*(?:$|[\\n,.;/]))`))) ort(m[1]);
  for (const m of t.matchAll(re(`(?<!\\p{L})(?:${oder('live in|lives in|living in|resident in|residing in|born in|moved to|habite à|habitant à|domicilié à|domiciliée à|demeurant à|né à|née à|residente en|domiciliado en|domiciliada en|vivo en|vive en|natural de|residente a|abito a|abita a|nato a|nata a|zam.|zamieszkały w|zamieszkała w|zamieszkali w|mieszka w|mieszkam w|ur. w|живу в|живёт в|живет в|проживает в|проживающий в|проживающая в|проживаю в|мешкаю в|мешкає в|проживає в')})[ ]+(${KSTADT}|${STADT})`, 'gu'))) ort(m[1]);
  for (const m of t.matchAll(re(`${VOR}(${W1})[ ]\\d{5}(?!\\d|[.,]\\d)${GELDWORT}`))) if (nameSauber(m[1])) dazu(m[0], 'ORT');
  // Mitten im Satz schreibt keine dieser Sprachen Hauptwörter groß: zwei große Wörter hintereinander sind dort ein Name
  for (const m of t.matchAll(re(`(?<=\\p{Ll}{2,}[,]?[ ]|[(„“"«][ ]?)(${KW}(?:[ ]${KW}){1,2}|${W1}(?:[ ](?:${ZU}[ ])?${W1}){1,2})${NACH}(?![ ](?:\\p{Lu}\\p{L}*[ ])?(?:GmbH|AG|KG|Ltd|Inc|LLC|PLC|S\\.A|SA|SARL|Sp\\.|S\\.r)(?!\\p{L}))`))) name(m[1]);
}
function fertig(aus, t) {
  // Teile der Namen auch allein („Соколова“, „Whitcombe“); im Kyrillischen in jeder Beugung
  for (const [w, art] of [...aus]) if (art === 'NAME') for (const f of namensFormen(t, w)) if (!aus.has(f)) aus.set(f, 'NAME');
  return [...aus].map(([wert, art]) => ({ wert, art })).sort((a, b) => b.wert.length - a.wert.length);
}

// ── Bekannte Personen in anderer Form ────────────────────────────────────────────────────────────────────────────────────────
const LATEIN = { а: 'a', б: 'b', в: 'v', г: '[gh]', ґ: 'g', д: 'd', е: '(?:ye|e)', ё: '(?:yo|e)', є: '(?:ye|ie|e)', ж: '(?:zh|j)', з: 'z', и: '[iy]', і: 'i', ї: '(?:yi|i)', й: '[iyj]?', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: '(?:kh|h|ch)', ц: '(?:ts|c)', ч: '(?:ch|tsch)', ш: '(?:sh|sch)', щ: '(?:shch|sch)', ъ: '', ы: 'y', ь: "['’]?", э: 'e', ю: '(?:yu|iu|ju)', я: '(?:ya|ia|ja|a)' };
/** Kyrillisches Wort → Muster der lateinischen Schreibweisen („Образцова“ → Obraztsova). */
const latein = (w) => [...w.toLocaleLowerCase('ru')].map((c) => LATEIN[c] ?? R(c)).join('');
const nurZiffern = (t) => t.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/\D/g, '');
export function bekannteFunde(text, bekannte) {
  const t = String(text), aus = new Map(), dazu = (w, art) => { if (!aus.has(w)) aus.set(w, art); };
  for (const { wert: roh, art } of bekannte || []) {
    const wert = String(roh || '').trim(), nr = nurZiffern(wert); if (!wert) continue;
    if (nr.length >= 7 && !/\p{L}{3,}/u.test(wert)) {   // Telefon und Nummern: gleiche letzte Ziffern, jede Gliederung, jede Vorwahl
      const kern = nr.slice(-Math.min(9, nr.length)); for (const m of t.matchAll(/[+(]?\d(?:[ ()./-]{0,3}\d){5,20}/g)) if (nurZiffern(m[0]).endsWith(kern)) dazu(m[0], art || 'NUMMER'); continue;
    }
    const strasse = /ADRESSE|STRASSE/.test(art || '');
    for (const x of wert.split(/[\s,.]+/)) {
      if (!/\p{L}{3}/u.test(x) || (x.length < 4 && strasse) || TYPWORT.test(x) || KEIN_NAME.has(x.toLocaleLowerCase('de'))) continue;
      if (strasse) {   // das Straßenwort nur neben einer Hausnummer oder einem Straßentyp, dann mit allem, was dazugehört
        const kern = kyrillisch(x) ? `${[...x.replace(/[аеёиоуыэюяйь]{1,2}$/iu, '')].map((c) => (/[её]/i.test(c) ? '[её]' : R(c))).join('')}[а-яёіїє]{0,4}` : R(x);
        for (const m of t.matchAll(re(`${VOR}((?:\\d{1,5}[A-Za-z]?,?[ ])?(?:${RU_TYP}\\.?[ ])?${kern}${NACH}(?:[ ]\\p{L}+\\.?(?=[ ,.\\n]|$))?${RU_HAUS}*)`, 'giu'))) if (/\d/.test(m[1]) || re(`(?<!\\p{L})(?:${RU_TYP}|${EN_TYP})(?!\\p{L})`, 'iu').test(m[1])) dazu(m[1].trim(), 'ADRESSE');
        continue;
      }
      if (kyrillisch(x)) { formen(t, x).forEach((f) => dazu(f, art || 'NAME')); for (const m of t.matchAll(re(`${VOR}${latein(x)}${NACH}`, 'giu'))) if (/^\p{Lu}/u.test(m[0])) dazu(m[0], art || 'NAME'); }
      else for (const m of t.matchAll(re(`${VOR}${R(x)}(?=['’]?s?(?!\\p{L}))`, 'giu'))) if (/^\p{Lu}/u.test(m[0])) dazu(m[0], art || 'NAME');
    }
  }
  return [...aus].map(([wert, art]) => ({ wert, art })).sort((a, b) => b.wert.length - a.wert.length);
}
