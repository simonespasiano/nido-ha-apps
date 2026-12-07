# NIDO Pannelli

Crea le pagine dei pannelli NIDO a muro (Waveshare ESP32-S3-Touch-LCD-4B con il firmware
[nido-pannello](https://github.com/simonespasiano/nido-pannello)) senza ricompilare il firmware.

## Installazione

1. Installa l'app, avviala e attiva *Mostra nella barra laterale*.
2. Sul pannello serve il firmware con le **pagine configurabili**: espone in Home Assistant le azioni
   `esphome.<pannello>_dashboard` e `esphome.<pannello>_stato`. L'app trova da sola ogni pannello che le ha.
3. Nelle opzioni dell'integrazione ESPHome del pannello attiva
   **"Consenti al dispositivo di eseguire azioni di Home Assistant"**: senza, il pannello mostra le card ma i tocchi non arrivano.

## Come si usa

- **Pagine**: a sinistra crei, rinomini, ordini ed elimini le pagine. Sul pannello compaiono come schede in alto nella sezione *Pagine*.
- **Card**: *+ Aggiungi card* apre l'elenco delle entità di Home Assistant, diviso per stanza. Tipo, azione, icona e colore vengono proposti in base all'entità e si possono cambiare.
- **Anteprima**: è il pannello a grandezza reale (480×480) con gli stati veri. Tocca una card per modificarla.
- **Salva e invia** manda le pagine al pannello. Il pannello si aggiorna in pochi secondi.

## Tipi di card

| Tipo | Cosa mostra | Al tocco |
|---|---|---|
| Interruttore | Acceso / spento, luminosità | L'azione scelta (es. `light.toggle`) |
| Pulsante | Script, scene, pulsanti | L'azione scelta (es. `script.turn_on`) |
| Sensore | Valore con unità, aperto / chiuso, presenza… | Niente |
| Tapparella | Aperta, chiusa o percentuale | Tasti su, stop, giù |
| Clima | Temperatura attuale e impostata | Tasti − e + (passo 0,1°, 0,5° o 1°) |

## Come funziona

- L'app tiene la configurazione e la manda al pannello con l'azione `dashboard` (JSON).
- Per ogni entità usata calcola il testo da mostrare in italiano ("Accesa", "19,5°", "Aperta al 40%") e lo manda con l'azione `stato`. Quando un'entità cambia, il pannello si aggiorna da solo.
- Quando il pannello si riaccende o si ricollega, manda l'evento `esphome.nido_pannelli_richiesta` e l'app rimanda pagine e stati.
- I tocchi sul pannello vanno direttamente a Home Assistant: le card funzionano anche se l'app è ferma, ma senza app gli stati non si aggiornano.

## Icone

Le icone sono quelle Material Design incluse nel firmware del pannello (circa 100: luci, prese, clima, porte,
sicurezza, elettrodomestici, meteo…). L'editor mostra solo quelle disponibili.
