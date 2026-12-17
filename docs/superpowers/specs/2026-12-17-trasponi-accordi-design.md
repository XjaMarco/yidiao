# Trasponi accordi: design

Stato: approvato il 17/12/2026. Aggiunta in corso d'opera: ottimizzazione per iPad Pro 12,9" in verticale.

## Scopo

Pagina web su GitHub Pages: si carica l'immagine di uno spartito, si sceglie la nuova tonalità e si scarica la stessa immagine con gli accordi trasposti.

## Vincoli

Richiesti:
- Ospitata su GitHub Pages, quindi solo file statici.
- Nessuna API Claude.

Proposti:
- Nessun altro servizio esterno: l'immagine resta nel browser.
- OCR e relativi dati inclusi nel repository, senza CDN.

## Cosa fa

1. **Carica** un JPG o PNG (selezione file, trascinamento o incolla).
2. **Riconosce** gli accordi e la tonalità (`1= G`). Se la tonalità non viene letta, la si sceglie a mano.
3. **Mostra** lo spartito con un riquadro su ogni accordo. Cliccando si corregge o si elimina; si può disegnare un riquadro per aggiungere un accordo mancato. Le letture incerte sono evidenziate.
4. **Traspone** scegliendo la tonalità di arrivo o con i pulsanti -1 / +1 semitono.
5. **Scarica** un PNG alla risoluzione originale.

## Regole di trasposizione

- Cambiano la fondamentale e il basso dopo `/`; il tipo (`m7`, `maj7`, `sus4`...) resta uguale.
- Si traspone per intervallo (lettera più semitoni), così l'ortografia resta giusta anche per gli accordi fuori tonalità. Da G a F: `A/C#` diventa `G/B`, `C` diventa `Bb`.
- Doppi diesis e doppi bemolle vengono semplificati.
- Numeri jianpu e testo non vengono toccati.
- Si aggiorna la tonalità in `1= G`. La lettera nel titolo, come `(G调)`, si aggiorna se rilevata, altrimenti aggiungendo un riquadro a mano.

## Come sostituisce gli accordi

Copre il riquadro con il colore di sfondo circostante e riscrive l'accordo nella stessa posizione, con altezza simile e un carattere senza grazie. Se il nuovo nome è più largo e toccherebbe l'accordo vicino, lo restringe.

## Approcci considerati

| Approccio | Pro | Contro |
|---|---|---|
| **Tesseract nel browser (scelto)** | Pronto, gratuito, regge caratteri diversi | Alcuni MB al primo avvio; contiene una piccola rete neurale locale |
| Confronto di forme scritto da zero | Leggero, solo regole | Fragile con altri caratteri e foto |
| Inserimento manuale degli accordi | Nessun errore di lettura | Lento; resta come correzione |

Scelta derivata dalla risposta dell'utente: il vincolo riguarda le API Claude, non l'OCR locale.

## Fuori dalla prima versione

- Trasposizione delle note sul pentagramma.
- PDF e più pagine insieme.
- Raddrizzamento automatico di foto molto storte.
- Accordi scritti a mano.

## Scelte tecniche

- HTML, CSS e JavaScript senza framework né compilazione.
- Interfaccia in italiano, usabile anche da telefono.
- Moduli separati: trasposizione, riconoscimento, disegno, interfaccia.

## Verifica

- Test automatici sulla trasposizione, inclusi accordi con basso e fuori tonalità.
- Prova completa nel browser sullo spartito "尽情的敬拜" da G ad altre tonalità, contando accordi letti, mancati e sbagliati.
