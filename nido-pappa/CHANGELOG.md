# Changelog

## 0.1.2

- **Corretto: chiesta 1 porzione, il distributore ne erogava 10** (o quante ne aveva la prova di calibrazione).
  Dopo un comando NIDO riportava il pulsante alle sue porzioni 8 secondi dopo, mentre il motore poteva ancora girare:
  il C1 poteva non applicare il cambio, ma Zigbee2MQTT lo registrava lo stesso. Al comando successivo NIDO credeva
  il distributore già a 1 porzione, non la reimpostava, e il C1 erogava il valore vecchio.
  - prima di ogni erogazione NIDO imposta **sempre** le porzioni e aspetta la conferma di Zigbee2MQTT; senza conferma non eroga
  - il pulsante torna alle sue porzioni solo **a erogazione finita**, con conferma e fino a 3 tentativi
  - un comando alla volta: se il distributore sta ancora erogando, il secondo comando viene rifiutato con un messaggio
  - se il C1 eroga un numero di porzioni diverso da quello chiesto (anche dal pulsante), NIDO lo scrive nel diario,
    manda un avviso e corregge il pulsante
  - ogni ora NIDO riscrive le porzioni del pulsante, così una scrittura persa non resta a lungo
  - gli errori di scrittura segnalati da Zigbee2MQTT bloccano l'erogazione

## 0.1.1

- **Calibrazione corretta**: dopo "Eroga" la pagina si ridisegnava e riportava le porzioni a 5 e cancellava i grammi già scritti,
  così il calcolo poteva usare un numero di porzioni sbagliato. Ora i valori scritti restano e le porzioni sono quelle
  **confermate dal distributore** (se ne esce un numero diverso da quello chiesto, lo dice)
- Più pesate (fino a 5): NIDO usa la **media** e dice se le pesate sono coerenti; si può azzerare la calibrazione
- Pesata anche di crocchette uscite in altro modo (pulsante, app Aqara), indicando le porzioni
- Il pasto di prova prende i grammi pesati, non conta nel consumo medio né come pasto del programma

## 0.1.0

- Prima versione: Aqara C1 via Zigbee2MQTT (trovato da solo), pasto e spuntino a distanza, programma a bordo con editor e "distribuisci la razione",
  salta il prossimo pasto, sospensione a tempo, riconoscimento dei pasti (programma, pulsante, a distanza, con chi e perché),
  pasti non confermati, crocchette rimaste stimate con ricariche, calibrazione con la bilancia, blocco tasti e LED notturno,
  manutenzione (essiccante, ciotola, serbatoio), animali con razione, diario, statistiche, avvisi con ore di silenzio e riepilogo serale,
  entità in Home Assistant via MQTT, plancia NIDO Pappa, modalità demo
