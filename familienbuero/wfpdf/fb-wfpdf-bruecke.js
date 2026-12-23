/* Familienbüro Pro: Klebstoff im eingebetteten Klon von Workflow PDF.
   Der Klon unter familienbuero/workflow-pdf/ ist byte-gleich mit dem Repo Workflow-PDF; nur index.html
   trägt eine kontrollierte Abweichung (bin/wfpdf-nachziehen.mjs), die diese Datei als ERSTES Skript lädt.
   Vorbild: public/apps/fa-wfpdf-bruecke.js der Familienakte. Klassisches Skript, kein Modul.
   1. Eigene Bibliothek und eigene Einstellungen: unter demselben Ursprung liegen auch die Web-Apps
      Workflow PDF und Familienakte. Datenbanken „WorkflohPDF1“ → „FamilienbueroWFPDF1“ und (seit
      Workflow PDF 1.2.0, „Stapel prüfen“) „WorkflohPDFStapel1“ → „FamilienbueroWFPDFStapel1“,
      Schlüssel „wfpdf_*“ → „fb_wfpdf_*“ und „wfp_*“ → „fb_wfp_*“ (Lesekern: Texterkennung, Seiten putzen),
      „wpp_*“ → „fb_wpp_*“ (Bausteine aus Workflow PDF Pro: Leiste, OCR, Zusammenführen),
      „pro_*“ → „fb_pro_*“ (aufgeklappte ⓘ, Schriftgröße; sonst gemeinsam mit den Pro-Apps am selben Ursprung).
   2. Kein eigener Service Worker, und „⟳“ sieht nur eigene Vorräte („fb-wfpdf-…“): sonst löschte es
      den Vorrat und den Worker des Familienbüros und der Nachbar-Apps am selben Ursprung.
   3. Ein Weg zurück zur Startseite des Familienbüros im Kopf. */
(function () {
  'use strict';
  var W = window;
  var DB_NEU = 'FamilienbueroWFPDF1';
  // Alt → neu. Jede Datenbank, die Workflow PDF anlegt, gehört hierher – sonst teilt der Klon sie mit der
  // Web-App Workflow PDF am selben Ursprung (test/unit/workflow-pdf.test.ts sucht neue Namen im Klon).
  // „WPPStricheNotstand1“ kommt aus den Bausteinen (native-dokument.js, WPP 1.0.32): noch nicht gespeicherte Markierungen.
  var DBS = {
    WorkflohPDF1: DB_NEU,
    WorkflohPDFStapel1: 'FamilienbueroWFPDFStapel1',
    WPPStricheNotstand1: 'FamilienbueroWPPStriche1',
  };
  var KEY_ALT = 'wfpdf_';
  var KEY_ALT2 = 'wfp_';
  var KEY_ALT3 = 'wpp_';
  var KEY_ALT4 = 'pro_';
  var KEY_NEU = 'fb_';
  var VORRAT = 'fb-wfpdf-';

  // 1a. Einstellungen: wfpdf_x → fb_wfpdf_x
  try {
    var SP = W.Storage && W.Storage.prototype;
    var um = function (k) {
      k = String(k);
      var fremd = [KEY_ALT, KEY_ALT2, KEY_ALT3, KEY_ALT4].some(function (p) {
        return k.indexOf(p) === 0;
      });
      return fremd ? KEY_NEU + k : k;
    };
    ['getItem', 'removeItem'].forEach(function (n) {
      var o = SP[n];
      SP[n] = function (k) {
        return o.call(this, um(k));
      };
    });
    var set = SP.setItem;
    SP.setItem = function (k, v) {
      return set.call(this, um(k), v);
    };
  } catch {
    /* ohne diese Fähigkeit läuft der Klon wie vorher */
  }

  // 1b. Datenbank
  try {
    var IF = W.IDBFactory && W.IDBFactory.prototype;
    var dbUm = function (n) {
      return Object.prototype.hasOwnProperty.call(DBS, n) ? DBS[n] : n;
    };
    var dbAlt = {};
    Object.keys(DBS).forEach(function (a) {
      dbAlt[DBS[a]] = a;
    });
    var open = IF.open;
    IF.open = function (n, v) {
      return arguments.length > 1 ? open.call(this, dbUm(n), v) : open.call(this, dbUm(n));
    };
    var del = IF.deleteDatabase;
    IF.deleteDatabase = function (n) {
      return del.call(this, dbUm(n));
    };
    if (IF.databases) {
      var dbs = IF.databases;
      IF.databases = function () {
        return dbs.call(this).then(function (l) {
          return l
            .filter(function (d) {
              return !Object.prototype.hasOwnProperty.call(DBS, d.name);
            })
            .map(function (d) {
              return Object.prototype.hasOwnProperty.call(dbAlt, d.name)
                ? { name: dbAlt[d.name], version: d.version }
                : d;
            });
        });
      };
    }
  } catch {
    /* ohne diese Fähigkeit läuft der Klon wie vorher */
  }

  // 2a. Vorräte: nur eigene sichtbar, „workfloh-pdf-geteilt“ → „fb-wfpdf-geteilt“
  try {
    var CS = W.CacheStorage && W.CacheStorage.prototype;
    var vUm = function (n) {
      n = String(n);
      return n === 'workfloh-pdf-geteilt' ? VORRAT + 'geteilt' : n;
    };
    var keys = CS.keys;
    CS.keys = function () {
      return keys.call(this).then(function (l) {
        return l.filter(function (n) {
          return n.indexOf(VORRAT) === 0;
        });
      });
    };
    ['open', 'delete', 'has'].forEach(function (n) {
      var o = CS[n];
      CS[n] = function (x) {
        return o.call(this, vUm(x));
      };
    });
  } catch {
    /* ohne diese Fähigkeit läuft der Klon wie vorher */
  }

  // 2b. Kein Service Worker im Klon
  try {
    var SWC = W.ServiceWorkerContainer && W.ServiceWorkerContainer.prototype;
    if (SWC) {
      SWC.register = function () {
        return Promise.reject(new Error('Im Klon des Familienbüros kein eigener Service Worker.'));
      };
      SWC.getRegistrations = function () {
        return Promise.resolve([]);
      };
      SWC.getRegistration = function () {
        return Promise.resolve(undefined);
      };
    }
  } catch {
    /* ohne diese Fähigkeit läuft der Klon wie vorher */
  }

  // 2c. Spracheingabe: EINE Wahl für alle Programme (Klaus 09.12.2026). Die Mikrofone des Klons (assets/sprechen.js)
  //     nehmen window.SpeechRecognition. In der Android-App gibt es die in der WebView nicht; hier steht darum eine Weiche,
  //     die beim Start jeder Aufnahme die Wahl des Familienbüros liest (Einstellungen › Spracherkennung, Schlüssel
  //     „fb-spracherkennung“, wie lib/sprache/erkennung.ts): „Android“ → Plugin AndroidDiktat (ohne Fenster, hört bis
  //     Stopp), sonst das Sprachfenster des Systems (Plugin ProSpeech) wie „Google“ im Editor. „Auf dem Gerät“ (Whisper)
  //     gibt es im Klon nicht; dort hört das Sprachfenster. Im Browser bleibt die Erkennung des Browsers.
  try {
    var CAP = W.Capacitor;
    var PL = CAP && CAP.isNativePlatform && CAP.isNativePlatform() && CAP.Plugins;
    var DIKTAT = PL && PL.AndroidDiktat && typeof PL.AndroidDiktat.start === 'function' ? PL.AndroidDiktat : null;
    var FENSTER = PL && PL.ProSpeech && typeof PL.ProSpeech.listen === 'function' ? PL.ProSpeech : null;
    var lesenJson = function (k, vorgabe) {
      try {
        var v = JSON.parse(W.localStorage.getItem(k) || 'null');
        return v === null ? vorgabe : v;
      } catch {
        return vorgabe;
      }
    };
    var spracheOk = function (l) {
      return /^[a-z]{2}-[A-Z]{2}$/.test(String(l)) ? String(l) : 'de-DE';
    };
    // Wie wahl() in lib/sprache/erkennung.ts: ohne gespeicherte Wahl ist „Android“ ab Werk, wo es das Plugin gibt.
    var weg = function () {
      var w = lesenJson('fb-spracherkennung', {}) || {};
      var g = w.weg === 'geraet' || w.weg === 'android' || w.weg === 'google' ? w.weg : DIKTAT ? 'android' : 'google';
      return g === 'android' && DIKTAT ? 'android' : 'fenster';
    };
    var treffer = function (liste) {
      return liste.map(function (x) {
        var r = [{ transcript: x.t, confidence: 0 }];
        r.isFinal = x.fertig;
        return r;
      });
    };
    var diktatDran = 0;
    var FbErkennung = function () {
      this.lang = 'de-DE';
      this.continuous = true;
      this.interimResults = true;
      this.maxAlternatives = 1;
      this._lauf = null;
    };
    FbErkennung.prototype.start = function () {
      var self = this;
      if (self._lauf) throw new Error('InvalidStateError');
      var zu = false;
      var lauf = { stopp: null };
      self._lauf = lauf;
      var ende = function (fehler) {
        if (zu) return;
        zu = true;
        self._lauf = null;
        if (fehler && self.onerror) self.onerror({ error: fehler });
        if (self.onend) self.onend();
      };
      var imFenster = function (wechsel) {
        W.__fbSprachweg = 'fenster';
        var sp = spracheOk(self.lang);
        Promise.resolve(
          FENSTER.listen({
            language: sp,
            prompt: (wechsel ? 'Google: ' : '') + (sp.indexOf('de') === 0 ? 'Jetzt sprechen' : 'Speak now'),
          }),
        )
          .then(function (r) {
            if (zu) return;
            var t = String((r && r.text) || '').trim();
            if (t && self.onresult) self.onresult({ resultIndex: 0, results: treffer([{ t: t, fertig: true }]) });
            ende(t ? '' : 'no-speech');
          })
          .catch(function (f) {
            var c = String((f && (f.code || f.message)) || '');
            ende(/UNAVAILABLE/.test(c) ? 'audio-capture' : /BUSY/.test(c) ? 'aborted' : 'not-allowed');
          });
        lauf.stopp = function () {
          ende('');
        };
      };
      if (weg() === 'android') {
        W.__fbSprachweg = 'android';
        var fertig = [];
        var abos = [];
        var senden = function (offen) {
          var l = fertig.map(function (t) {
            return { t: t, fertig: true };
          });
          if (offen) l.push({ t: offen, fertig: false });
          if (self.onresult) self.onresult({ resultIndex: 0, results: treffer(l) });
        };
        var weg2 = function () {
          abos.forEach(function (a) {
            Promise.resolve(a).then(function (x) {
              if (x && x.remove) x.remove();
            });
          });
        };
        abos.push(
          DIKTAT.addListener('teil', function (d) {
            var t = String((d && d.text) || '').trim();
            if (!t || zu) return;
            if (d.fertig) {
              fertig.push(t);
              senden('');
            } else senden(t);
          }),
          DIKTAT.addListener('ende', function (d) {
            weg2();
            var f = d && d.fehler;
            var stumm = f === 'nicht-da' || f === 'keine-antwort';
            // Der Dienst schweigt: das Sprachfenster des Systems übernimmt (wie diktieren in lib/sprache/diktat.ts), aber nie, wenn die
            // Person „Android“ selbst gewählt hat. Dass jetzt Google zuhört, steht im Fenster.
            var selbst = (lesenJson('fb-spracherkennung', {}) || {}).weg === 'android';
            if (stumm && !zu && !fertig.length && FENSTER && !selbst) imFenster(true);
            else ende(stumm ? 'audio-capture' : f || '');
          }),
        );
        var mik = String(lesenJson('fb-mikrofon', '') || '');
        var o = { language: spracheOk(self.lang) };
        if (mik.indexOf('android:') === 0 && Number(mik.slice(8)) > 0) o.mikrofon = Number(mik.slice(8));
        if (self.onstart) self.onstart();
        // Ein Stopp, bevor das Plugin läuft (Erlaubnis-Frage, Mikrofon einstellen), ginge dort verloren: hier sofort zu Ende,
        // und was dann noch anfängt, wird gleich beendet (wie androidHoeren in lib/sprache/android-diktat.ts).
        var meins = (diktatDran += 1);
        var laeuft = false;
        Promise.resolve(DIKTAT.start(o)).then(
          function () {
            laeuft = true;
            if (zu && meins === diktatDran) Promise.resolve(DIKTAT.stop()).catch(function () {});
          },
          function (f) {
            weg2();
            var c = String((f && f.code) || '');
            ende(
              c === 'DIKTAT_NOT_ALLOWED'
                ? 'not-allowed'
                : c === 'DIKTAT_BAD_INPUT'
                  ? 'language-not-supported'
                  : 'audio-capture',
            );
          },
        );
        lauf.stopp = function () {
          if (!laeuft) {
            weg2();
            ende('');
          }
          Promise.resolve(DIKTAT.stop()).catch(function () {
            weg2();
            ende('');
          });
        };
        return;
      }
      imFenster();
    };
    FbErkennung.prototype.stop = function () {
      if (this._lauf && this._lauf.stopp) this._lauf.stopp();
    };
    FbErkennung.prototype.abort = function () {
      this.stop();
    };
    if (DIKTAT || FENSTER) {
      // Fehlt ProSpeech, geht ohne „Android“-Wahl nur das Diktat: dann immer darüber.
      if (!FENSTER)
        weg = function () {
          return 'android';
        };
      W.SpeechRecognition = FbErkennung;
      W.webkitSpeechRecognition = FbErkennung;
    }
  } catch {
    /* ohne Hülle bleibt die Erkennung des Browsers */
  }

  // 2d. „Mit KI übersetzen“ nur mit Maske (Datenschutz-Fund der Privaten Akte, 23.12.2026; bis 0.1.18 ging der Text im Klartext hinaus).
  //     Der Kern ab 1.2.14 fragt WFP.kiMaske; gerechnet wird in lib/copilot/ki-maske.ts. Sie steht hier im ersten Skript der Seite, also
  //     bevor irgendetwas senden kann: lädt die Maske nicht, ist gesperrt. kiMaskePflicht: ohne Maske sperrt auch der Kern (ab 1.2.15).
  var maskenOrt = new URL('fb-ki-maske.js', document.currentScript.src).href;
  var SPERRE = 'Die Maske für Namen und Nummern ließ sich nicht laden. Es geht nichts hinaus.';
  W.WFP = W.WFP || {};
  W.WFP.kiMaskePflicht = true;
  // „Mit KI erkennen“ schickte ganze Seiten als Bild. Ein Bild lässt sich nicht verdecken; Felder findet die App auch auf dem Gerät.
  W.WFP.wegeAus = ['kiErkennen'];
  W.WFP.kiMaske = {
    verdecken: function (texte, info) {
      // Bleibt das Laden hängen, wird nach 30 Sekunden gesperrt statt endlos gewartet.
      return Promise.race([
        import(maskenOrt),
        new Promise(function (_, nein) {
          setTimeout(nein, 30000);
        }),
      ])
        .then(function (m) {
          return m.verdecken(texte, info);
        })
        .catch(function () {
          return {
            texte: [],
            sperre: SPERRE,
            zurueck: function () {
              return Promise.reject(new Error(SPERRE));
            },
          };
        });
    },
  };

  // 3. Marke und Weg zurück. In der Android-Hülle heißt die Startseite index.html.
  document.documentElement.setAttribute('data-fb-eingebettet', '1');

  // 4. Farbwahl wie im Editor (lib/onlyoffice/farbpalette.ts): derselbe Schlüssel, damit eine
  //    eigene Wahl in allen Programmen gilt. Ohne Wahl („auto“) ist Workflow PDF rot.
  var FARBEN = [
    ['auto', 'Wie die Kachel', 'conic-gradient(#f6c6cd 0 25%, #a9cff2 0 50%, #aee2cc 0 75%, #f7e3a0 0)'],
    ['rot', 'Wasserrot', 'linear-gradient(135deg, #f6c6cd, #fdeee8)'],
    ['blau', 'Wasserblau', 'linear-gradient(135deg, #a9cff2, #dcedf5)'],
    ['gruen', 'Wassergrün', 'linear-gradient(135deg, #aee2cc, #e4f3d6)'],
    ['gelb', 'Helles Gelb', 'linear-gradient(135deg, #f7e3a0, #fdf5dc)'],
    ['koralle', 'Koralle', 'linear-gradient(135deg, #f9c9ad, #fdebd9)'],
    ['kraeftig', 'Kräftig', 'linear-gradient(135deg, #e0231b, #a3140f)'],
  ];
  var gewaehlt = function () {
    try {
      var w = W.localStorage.getItem('fb-farbe-wfpdf');
      for (var i = 0; i < FARBEN.length; i++) if (FARBEN[i][0] === w) return w;
    } catch {
      /* ohne Speicher: Vorgabe */
    }
    return 'auto';
  };
  var anwenden = function (wahl) {
    document.documentElement.setAttribute('data-fb-wahl', wahl);
    document.documentElement.setAttribute('data-fb-farbe', wahl === 'auto' ? 'rot' : wahl);
  };
  anwenden(gewaehlt());
  W.FB_BRUECKE = { db: DB_NEU, schluessel: KEY_NEU };
  document.addEventListener('DOMContentLoaded', function () {
    var kopf = document.querySelector('.kopf');
    if (!kopf || document.getElementById('fb-zurueck')) return;
    var inAndroid = !!(W.Capacitor && W.Capacitor.isNativePlatform && W.Capacitor.isNativePlatform());
    var a = document.createElement('a');
    a.id = 'fb-zurueck';
    a.href = inAndroid ? '../index.html' : '../';
    a.textContent = '‹';
    a.title = 'Familienbüro Pro';
    a.setAttribute('aria-label', 'Familienbüro Pro');
    kopf.insertBefore(a, kopf.firstChild);

    var knopf = document.createElement('button');
    knopf.id = 'fb-farbe-knopf';
    knopf.type = 'button';
    knopf.title = 'Farben';
    knopf.setAttribute('aria-label', 'Farben');
    var wahl = document.createElement('div');
    wahl.id = 'fb-farbe-wahl';
    wahl.hidden = true;
    var markieren = function () {
      var aktiv = document.documentElement.getAttribute('data-fb-wahl');
      wahl.querySelectorAll('button').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-farbe') === aktiv));
      });
    };
    FARBEN.forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-farbe', f[0]);
      b.title = f[1];
      b.setAttribute('aria-label', f[1]);
      b.style.background = f[2];
      b.addEventListener('click', function () {
        anwenden(f[0]);
        try {
          W.localStorage.setItem('fb-farbe-wfpdf', f[0]);
        } catch {
          /* ohne Speicher gilt die Wahl bis zum Schließen */
        }
        wahl.hidden = true;
      });
      wahl.appendChild(b);
    });
    knopf.addEventListener('click', function (ereignis) {
      ereignis.stopPropagation();
      if (!wahl.hidden) {
        wahl.hidden = true;
        return;
      }
      markieren();
      wahl.hidden = false;
      var r = knopf.getBoundingClientRect();
      wahl.style.top = Math.round(r.bottom + 8) + 'px';
      wahl.style.left =
        Math.round(Math.max(8, Math.min(r.right - wahl.offsetWidth, W.innerWidth - wahl.offsetWidth - 8))) + 'px';
    });
    document.addEventListener('click', function (ereignis) {
      if (!wahl.hidden && !wahl.contains(ereignis.target)) wahl.hidden = true;
    });
    // Rechts im Kopf, direkt vor dem Zahnrad -- an derselben Seite wie im Editor (Klaus 17.11.2026).
    var zahnrad = document.getElementById('btnEinst');
    if (zahnrad && zahnrad.parentElement) zahnrad.parentElement.insertBefore(knopf, zahnrad);
    else kopf.appendChild(knopf);
    document.body.appendChild(wahl);
  });
})();
