# Trasponi accordi: piano

**Obiettivo:** pagina statica che traspone gli accordi dentro l'immagine di uno spartito.
**Spec:** `docs/superpowers/specs/2026-12-17-trasponi-accordi-design.md`
**Esecuzione:** diretta, in sessione. Nessun commit senza richiesta dell'utente.

## Vincoli

- Solo file statici, percorsi relativi (GitHub Pages serve da una sottocartella).
- Nessuna chiamata a servizi esterni; Tesseract.js 5 e dati `eng` in `vendor/`.
- Lo spartito di prova non va nel repository pubblico: resta in `local/`, ignorata da git.

## Esito della prova OCR

PSM 11 trova 26 accordi su 26. Errori: `#` letto `H`, `C` letta `c`. Falsi positivi: caratteri cinesi letti come singole lettere, anche con confidenza 90.

## Moduli

| File | Interfaccia |
|---|---|
| `js/transpose.js` | `parseChord(text)`, `transposeChord(text, from, to)`, `shiftKey(key, n)`, `KEYS` |
| `js/detect.js` | `normalizeChord(text)`, `detect(words, imageHeight) -> {key, items}`; item = `{text, kind:'chord'\|'key', box, capTop, baseline, confidence}` |
| `js/ocr.js` | `recognize(canvas, onProgress) -> words` |
| `js/render.js` | `render(ctx, image, items, from, to)` |
| `js/app.js` | stato e interfaccia |

## Attività

- [x] 1. `transpose.js` con test (accordi del campione, ortografia, andata e ritorno).
- [x] 2. `detect.js` con test sui dati OCR reali: 26 accordi esatti, nessun falso positivo, tonalità G.
- [x] 3. `ocr.js` e `vendor/`.
- [x] 4. `render.js`: prima cancella tutti i riquadri, poi scrive tutti i nomi.
- [x] 5. Interfaccia: carica, correggi, aggiungi, elimina, trasponi, scarica.
- [x] 6. Prova nel browser su desktop e telefono; `README.md` con la pubblicazione.

## Casi da controllare

- Nessun accordo trovato: messaggio chiaro e aggiunta manuale possibile.
- Tonalità non letta: va scelta a mano prima di trasporre.
- Immagine piccola: ingrandita solo per l'OCR, coordinate riportate all'originale.
- Nome più largo dell'originale: non tocca l'accordo vicino.
- File che non è un'immagine: messaggio, nessun blocco.
