# 易调

Pagina web che cambia tonalità agli accordi di uno spartito partendo dalla sua immagine. Ci sono anche una libreria degli accordi , un accordatore per chitarra e basso (4, 5 e 6 corde) e un metronomo. L'interfaccia è in italiano e cinese. Toccando un accordo si vede come suonarlo al pianoforte e alla chitarra. Melodia in numeri (jianpu) e testo restano invariati.

Tutto avviene nel browser: nessun server, nessuna API, l'immagine e il suono del microfono non lasciano il dispositivo. Gli accordi sono letti da Tesseract, un OCR che gira in locale.

## Uso

1. Apri un'immagine JPG o PNG.
2. Controlla gli accordi evidenziati, soprattutto quelli in rosso. Toccane uno per vederlo su pianoforte e chitarra, e da lì correggerlo; "Aggiungi accordo" serve per quelli mancati.
3. Scegli la nuova tonalità, poi scarica o condividi il PNG.

Funziona meglio con immagini dritte e nitide. Non traspone le note sul pentagramma e non legge accordi scritti a mano.

## Pubblicazione su GitHub Pages

1. Crea un repository vuoto su GitHub e carica il contenuto di questa cartella.
2. In **Settings > Pages** scegli **Deploy from a branch**, ramo `main`, cartella `/ (root)`.

## Sviluppo

Serve un server locale qualsiasi, per esempio `python -m http.server`. Test: `npm test` (Node 20 o successivo).

La cartella `local/` è ignorata da git: usala per gli spartiti di prova, che di solito sono protetti da copyright.

## Componenti inclusi

- [Tesseract.js](https://github.com/naptha/tesseract.js) e dati `eng`, licenza Apache 2.0
- [Carlito](https://fonts.google.com/specimen/Carlito), [Inter](https://fonts.google.com/specimen/Inter) e [Geist Mono](https://fonts.google.com/specimen/Geist+Mono), licenza SIL OFL 1.1
