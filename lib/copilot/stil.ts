// Familienbüro Pro: Co-Pilot · der Stil des Fensters. Der obere Teil ist copilot.css der Privaten Akte @ 385d391, Zeichen für
// Zeichen (Klaus 01.12.2026: derselbe kleine Co-Pilot); darunter steht, was im Familienbüro dazukommt. Als Text im Programm,
// damit der Stil erst mit dem Fenster geladen wird und die Startlast des Editors gleich bleibt.
export const COPILOT_STIL = String.raw`.cp-stern{position:fixed;z-index:10040;right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(78px + env(safe-area-inset-bottom,0px));width:52px;height:52px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:24px;line-height:1;touch-action:none;
  background:radial-gradient(circle at 32% 28%,#2f8f9a,#0b3154 72%);box-shadow:0 8px 22px rgba(11,49,84,.4),inset 0 1px 0 rgba(255,255,255,.35);border:0;cursor:pointer}
@media(min-width:1000px){.cp-stern{bottom:calc(18px + env(safe-area-inset-bottom,0px));right:calc(18px + env(safe-area-inset-right,0px))}}
.cp-stern[hidden]{display:none}
.cp{--navy:#0b3154;--ink:#14273a;--muted:#5d6c7c;--line:rgba(11,49,84,.14);--cpa:#0b6f7a;
  position:fixed;z-index:10050;display:flex;flex-direction:column;background:#f8fafd;color:var(--ink);border:1px solid rgba(11,49,84,.22);border-radius:18px;box-shadow:0 18px 48px rgba(11,49,84,.34),0 2px 8px rgba(11,49,84,.2);overflow:hidden;font-size:15px;line-height:1.4;
  left:calc(8px + env(safe-area-inset-left,0px));right:calc(8px + env(safe-area-inset-right,0px));bottom:calc(8px + env(safe-area-inset-bottom,0px));height:66svh;max-height:calc(100svh - 16px - env(safe-area-inset-top,0px))}
.cp[hidden],.cp [hidden]{display:none!important}
.cp.klein{height:auto}
.cp.voll{inset:0;height:auto;max-height:none;border-radius:0;border:0;transform:none!important;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
@media(min-width:900px){
  .cp{left:auto;right:18px;bottom:18px;width:440px;height:610px;max-height:calc(100svh - 36px);min-width:320px;min-height:150px;max-width:calc(100vw - 36px)}
  .cp.normal{resize:both}
  .cp.klein{height:auto;resize:none}
  .cp.voll{inset:0;width:auto!important;height:auto!important;max-width:none;resize:none}
}
.cp button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;text-align:left}
.cp svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
.cp :focus-visible{outline:2px solid var(--cpa);outline-offset:2px}
.cp-kopf{display:flex;align-items:center;gap:6px;padding:8px 10px;background:linear-gradient(90deg,#a8dde0,#c8ebec 55%,#e0f3f0);border-bottom:1px solid var(--line);cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;flex:none}
.cp-kopf b{font-size:14px;color:var(--navy);white-space:nowrap;font-weight:600}
.cp-ort{font-size:11.5px;border-radius:99px;padding:2px 8px;background:rgba(255,255,255,.8);color:var(--navy);border:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.cp-kopf .cp-r{margin-left:auto;display:flex;gap:5px;flex:none}
.cp .cp-kb{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(255,255,255,.85);border:1px solid var(--line);color:var(--navy);flex:none}
.cp .cp-kb[aria-pressed=true]{background:var(--navy);color:#fff}
.cp-reihe{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 10px 0;flex:none}
.cp-zwei{display:flex;border:1px solid var(--line);border-radius:99px;overflow:hidden;background:#fff;font-size:12.5px}
.cp .cp-zwei button{padding:6px 10px}
.cp .cp-zwei button[aria-pressed=true]{background:var(--navy);color:#fff;font-weight:600}
.cp .cp-zwei.maske button[aria-pressed=true]{background:#0b6f7a}
.cp .cp-zwei.maske button[data-m=offen][aria-pressed=true]{background:#956117}
.cp .cp-pille{font-size:12.5px;border:1px solid var(--line);border-radius:99px;padding:6px 10px;background:#fff;color:var(--navy)}
.cp .cp-pille[aria-pressed=true]{background:#e2f1f1;border-color:var(--cpa);font-weight:600}
.cp-modell{font:inherit;font-size:12.5px;border:1px solid var(--line);border-radius:99px;padding:5px 8px;background:#fff;color:var(--navy);max-width:170px}
.cp-gespraech{flex:1;min-height:0;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}
.cp-frage{align-self:flex-end;max-width:86%;background:var(--navy);color:#fff;border-radius:14px 14px 4px 14px;padding:7px 11px;font-size:14px;overflow-wrap:anywhere;white-space:pre-wrap}
.cp-spur{font-size:12px;color:var(--muted)}
.cp-spur.rot{color:#a43030}
.cp-antw{align-self:flex-start;max-width:94%;background:#eef4f9;border-radius:14px 14px 14px 4px;padding:8px 11px;font-size:14px;overflow-wrap:anywhere;white-space:pre-wrap}
.cp-antw.fehler{background:#fbecec;color:#7a1f1f}
.cp-leer{margin:auto;text-align:center;color:var(--muted);font-size:13.5px;padding:10px}
.cp-karte{background:#fff;border:1px solid var(--line);border-left:4px solid var(--cpa);border-radius:12px;padding:9px 11px;display:grid;gap:6px}
.cp-karte.oeffnen{border-left-color:#185abd}.cp-karte.mail{border-left-color:#6a45a8}.cp-karte.geld{border-left-color:#956117}.cp-karte.rot{border-left-color:#a43030}
.cp-karte h4{margin:0;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--cpa);font-weight:700}
.cp-karte.oeffnen h4{color:#185abd}.cp-karte.mail h4{color:#6a45a8}.cp-karte.geld h4{color:#956117}.cp-karte.rot h4{color:#a43030}
.cp-karte dl{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;margin:0;font-size:13.5px}
.cp-karte dt{color:var(--muted)}.cp-karte dd{margin:0;min-width:0;overflow-wrap:anywhere;white-space:pre-wrap}
.cp-kn{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.cp .cp-k{display:inline-flex;align-items:center;gap:6px;min-height:36px;border-radius:99px;padding:6px 14px;font-size:13.5px;font-weight:600;background:linear-gradient(180deg,#0b6f7a,#09595f);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 3px 10px rgba(11,111,122,.3)}
.cp .cp-k.hell{background:#fff;color:var(--navy);border:1px solid var(--line);box-shadow:none;font-weight:500}
.cp .cp-k.rot{background:linear-gradient(180deg,#b8324a,#952439);box-shadow:none}
.cp .cp-k[disabled]{opacity:.5;cursor:default}
.cp-erl{font-size:13px;color:#087f7a;font-weight:600}
.cp-alle{align-self:flex-end}
/* „Claude rechnet“ groß (Klaus am Tablet 01.12.: der kleine Text war nicht zu sehen) */
.cp-rechnet{align-self:flex-start;display:flex;align-items:center;gap:14px;padding:10px 4px;color:var(--navy);font-size:15px;font-weight:600}
.cp-dreh{width:38px;height:38px;position:relative;animation:cp-dreh 1.1s linear infinite;flex:none}
.cp-dreh i{position:absolute;width:10px;height:10px;border-radius:50%;background:#0b6f7a;left:14px;top:0;transform-origin:5px 19px}
.cp-dreh i:nth-child(2){transform:rotate(120deg);opacity:.65}.cp-dreh i:nth-child(3){transform:rotate(240deg);opacity:.35}
.cp-dreh.kl{width:20px;height:20px}.cp-dreh.kl i{width:6px;height:6px;left:7px;transform-origin:3px 10px}
@keyframes cp-dreh{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.cp-dreh{animation:none}}
.cp-wege{display:flex;gap:6px;padding:0 10px 6px;overflow-x:auto;flex:none;scrollbar-width:none}
.cp .cp-wege button{flex:none;font-size:12.5px;border:1px solid var(--line);border-radius:99px;padding:6px 11px;background:#fff;color:var(--navy);white-space:nowrap}
.cp .cp-stand{margin:8px 10px 0;display:flex;align-items:center;gap:8px;background:#eef4f9;border:1px solid var(--line);border-radius:12px;padding:7px 10px;font-size:13.5px;min-width:0;flex:none}
.cp-stand span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cp-eing{display:flex;gap:7px;align-items:flex-end;padding:8px 10px;flex:none}
.cp-eing textarea{flex:1;min-height:42px;max-height:30svh;border:1px solid rgba(11,49,84,.28);border-radius:14px;background:#fffdf0;padding:10px 12px;color:var(--ink);font:inherit;font-size:15px;resize:none;min-width:0;field-sizing:content}
.cp .cp-eing .cp-m,.cp .cp-eing .cp-s{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;flex:none}
.cp .cp-eing .cp-m{background:#fff;border:1px solid var(--line);color:var(--navy)}
.cp .cp-eing .cp-m.an{background:#b8324a;color:#fff;border-color:#b8324a}
.cp .cp-eing .cp-s{background:linear-gradient(180deg,#0b6f7a,#09595f);color:#fff}
.cp .cp-eing .cp-s.halt{background:linear-gradient(180deg,#b8324a,#952439)}
.cp-fuss{display:flex;gap:12px;flex-wrap:wrap;padding:0 12px 8px;font-size:11.5px;color:var(--muted);font-variant-numeric:tabular-nums;flex:none}
.cp-tafel{flex:1;min-height:0;overflow:auto;padding:10px;display:grid;gap:10px;align-content:start;overscroll-behavior:contain}
.cp-tafel h5{margin:0;font-size:13px;color:var(--navy)}
.cp-tafel p{margin:0;font-size:13.5px}
.cp-wz{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center;font-size:13.5px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.cp-wz span{min-width:0;overflow-wrap:anywhere}
.cp code.cp-ph,.cp-gesehen mark{font:inherit;background:#fff0a3;color:#4a3a00;border-radius:5px;padding:0 5px;font-weight:600}
.cp-wz label{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);white-space:nowrap}
.cp-wz input{width:18px;height:18px;accent-color:#0b6f7a}
.cp-gesehen{background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;max-height:46svh;overflow:auto}
.cp-ez{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 11px;font-size:13.5px}
.cp-ez small{color:var(--muted);display:block;font-size:12px}
.cp-ez a{color:#0b6f7a;font-size:12.5px}
.cp-ez input[type=number],.cp-ez input[type=password],.cp-ez input[type=text]{font:inherit;border:1px solid var(--line);border-radius:10px;padding:6px 8px;background:#fff;min-width:0}
.cp-ez input[type=number]{width:84px;text-align:right}
.cp-ez input[type=checkbox]{width:20px;height:20px;accent-color:#0b6f7a}
.cp-form{display:grid;gap:8px}
.cp-form input[type=password]{font:inherit;border:1px solid rgba(11,49,84,.28);border-radius:12px;padding:10px;background:#fffdf0;width:100%}
.cp-form label.cp-haken{display:flex;gap:8px;align-items:flex-start;font-size:13.5px}
.cp-form label.cp-haken input{width:20px;height:20px;accent-color:#0b6f7a;flex:none;margin-top:1px}
.cp-meld{font-size:13px;color:#7a1f1f}
.cp-meld.gut{color:#087f7a}
.cp-kopie textarea{width:100%;min-height:84px;border:1px solid var(--line);border-radius:12px;padding:9px;font:inherit;font-size:14px;background:#fffdf0;color:var(--ink);resize:vertical}
.cp-rueckfrage{background:#fdf3e0;border:1px solid #e7c98a;border-radius:12px;padding:9px 11px;display:grid;gap:7px;font-size:13.5px}
.cp-info{width:22px;height:22px;border-radius:50%;border:1px solid var(--line)!important;display:inline-grid;place-items:center;font-size:12px;color:var(--muted);background:#fff!important;flex:none}
.cp-gesehen mark{cursor:pointer;background:#ffd84d}
.cp-frei{background:#bfe8cc;color:#0b4a2a;border-radius:5px;padding:0 4px;font-weight:600}
.cp-offen{display:flex;align-items:center;gap:8px;margin:0 10px 6px;padding:5px 10px;font-size:12.5px;background:#eef4f9;border:1px solid var(--line);border-radius:10px;flex:none;min-width:0}
.cp-offen span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Werkzeugliste zum Abhaken (F12) */
.cp-wz{background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 11px;font-size:13.5px}
.cp-wz summary{cursor:pointer;font-weight:700;color:var(--navy)}
.cp-wz summary small{font-weight:400;color:var(--muted);margin-left:6px}
.cp-wzz{display:flex;align-items:center;gap:9px;min-height:34px;border-top:1px solid var(--line);margin-top:4px;padding-top:4px}
.cp-wzz input{width:18px;height:18px;flex:none}

/* ── Familienbüro Pro: was hier dazukommt (Bilder F6, Profil-Formular, Handy-Aufteilung, Hinweisleiste) ── */
.cp-stern{bottom:calc(44px + env(safe-area-inset-bottom,0px))}
@media(min-width:1000px){.cp-stern{bottom:calc(44px + env(safe-area-inset-bottom,0px))}}
@media(max-width:700px){.cp .nur-breit{display:none!important}}
@media(min-width:701px){.cp .nur-schmal{display:none!important}}
.cp-bilder{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:0 10px 6px;flex:none}
.cp-bild{position:relative;width:46px;height:46px;border-radius:9px;overflow:hidden;border:1px solid var(--line);background:#fff;flex:none}
.cp-bild img{width:100%;height:100%;object-fit:cover;display:block}
.cp .cp-bild button{position:absolute;right:0;top:0;width:20px;height:20px;border-radius:0 0 0 8px;background:rgba(11,49,84,.82);color:#fff;font-size:12px;line-height:20px;text-align:center}
.cp-bildhinweis{font-size:12px;background:#fff0a3;color:#4a3a00;border-radius:8px;padding:3px 8px}
.cp .cp-eing .cp-b{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;flex:none;background:#fff;border:1px solid var(--line);color:var(--navy)}
.cp.zieh{outline:3px dashed var(--cpa);outline-offset:-6px}
.cp-form select,.cp-form input[type=text],.cp-form textarea{font:inherit;font-size:14px;border:1px solid rgba(11,49,84,.28);border-radius:12px;padding:9px 10px;background:#fffdf0;color:var(--ink);width:100%}
.cp-form textarea{min-height:74px;resize:vertical}
.cp-form label.cp-feldname{font-size:12.5px;color:var(--muted);display:grid;gap:3px}
.cp-pz{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center;font-size:13.5px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.cp-pz span{min-width:0;overflow-wrap:anywhere}.cp-pz small{display:block;color:var(--muted);font-size:12px}
.cp-pz label{display:flex;align-items:center;gap:5px;font-size:12px;color:var(--muted);white-space:nowrap}
.cp-pz input{width:18px;height:18px;accent-color:#0b6f7a}
.cp-warn{margin:8px 10px 0;background:#fbecec;color:#7a1f1f;border:1px solid #e9bcbc;border-radius:12px;padding:8px 11px;font-size:13.5px;flex:none}
.cp-hinweis{margin:0 10px 6px;background:#fdf3e0;border:1px solid #e7c98a;border-radius:10px;padding:5px 10px;font-size:12.5px;flex:none}
.cp-gesehen mark[title]{cursor:help}
/* Handy quer: ganze Höhe, ohne Vorschlagszeile, sonst läge die Eingabe unter dem Rand; mit Tastatur bleiben nur Kopf und Eingabe */
@media(max-height:480px){.cp{height:calc(100svh - 16px)}.cp-kopf{padding:3px 10px}.cp-reihe{padding-top:5px}.cp-wege{display:none}.cp-eing{padding:5px 10px}}
@media(max-height:270px){.cp-reihe,.cp-offen,.cp-fuss{display:none}}
`;
