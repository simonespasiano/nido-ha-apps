# NIDO Pappa

Tutto il distributore **Aqara Smart Pet Feeder C1** (ZNCWWSQ01LM / PETC1-M01) in un solo posto, in locale e senza cloud Aqara.
NIDO parla direttamente con il distributore tramite **Zigbee2MQTT**, quindi usa tutto quello che il C1 sa fare
e aggiunge quello che gli manca: quante crocchette restano, se un pasto non è uscito, quanti grammi mangia davvero l'animale.

## Prima di iniziare

1. Servono **Mosquitto** e **Zigbee2MQTT** (gli stessi di tapparelle e valvole). NIDO usa le credenziali MQTT che Home Assistant gli passa.
2. Abbina il C1 in Zigbee2MQTT: *Permetti l'accesso*, poi tieni premuto il tasto di reset per **5 secondi** finché il LED lampeggia veloce
   e il distributore suona (a volte servono due bip). Il C1 è anche un **ripetitore Zigbee**.
3. Dai al distributore un nome chiaro in Zigbee2MQTT, ad esempio *Pappa cucina*. NIDO lo trova da solo (anche più di uno).
4. Alimentazione 5 V 1 A (alimentatore non incluso). Con **3 batterie D (LR20)** nel fondo il C1 continua a erogare durante un blackout.

Configurazione dell'app: `base_topic` se Zigbee2MQTT non usa `zigbee2mqtt`; `distributori` per sceglierne solo alcuni.

**Al primo avvio**: indica quante crocchette ci sono (*Crocchette → Ho riempito*), aggiungi l'animale con la razione giornaliera
e, se puoi, fai la **calibrazione con la bilancia** (*Distributore*).

## Oggi

Grammi erogati oggi rispetto alla razione, linea del giorno con i pasti fatti (verde), non confermati (rosso), saltati e previsti,
**Dai da mangiare** con il numero di porzioni, **Spuntino**, **Salta il prossimo**, **Sospendi il programma** e lo stato delle crocchette.
In alto i problemi da guardare: distributore non raggiungibile, errore di erogazione, pasto non confermato (con il pulsante per recuperarlo),
crocchette in esaurimento, manutenzione da fare, firmware da aggiornare.

## Programma

Il programma è **salvato nel distributore**: funziona anche con Home Assistant, Wi-Fi o Raspberry spenti.
Fino a 10 pasti, da 1 a 10 porzioni, con i giorni che il C1 accetta: tutti i giorni, lun–ven, weekend, un giorno solo,
lun-mer-ven-dom, mar-gio-sab. La settimana mostra i grammi di ogni giorno confrontati con la razione.
**Distribuisci la razione** crea il programma dividendo i grammi del giorno in N pasti fra il primo e l'ultimo orario.

- **Salta il prossimo**: sospende il programma fino a subito dopo il prossimo pasto, poi lo riattiva.
- **Sospendi**: fino a una data e ora (NIDO lo riattiva da solo) o finché non lo riattivi tu. Il distributore passa in modalità manuale:
  se Home Assistant è spento all'ora di fine, il programma riparte quando NIDO si riavvia.

## Come riconosce i pasti

Il C1 conta le porzioni del giorno e dice da dove arriva ogni erogazione. NIDO registra ogni pasto con:

| Origine | Significato |
|---|---|
| programma | dal programma a bordo, con l'orario previsto |
| pulsante | il tasto sul distributore (persona o animale) |
| a distanza | da NIDO o da Home Assistant, con chi e perché |

Un pasto del programma senza erogazione entro *N* minuti (10 di base) è **non confermato**: NIDO lo scrive nel diario, avvisa
e dice il perché (distributore non raggiungibile, errore di erogazione o nessuna erogazione).
Il distributore non sa se l'animale ha mangiato: i grammi sono quelli **erogati**.

## Crocchette

Il C1 non ha un sensore di livello. NIDO stima le crocchette rimaste togliendo i grammi erogati da quelle che indichi
(*riempito fino all'orlo*, *ho aggiunto X g*, *ora ce ne sono X g*), calcola il consumo medio e il giorno in cui finiscono,
e avvisa sotto una soglia (percentuale o giorni). Imposta la **capienza** del serbatoio (4 litri) pesando le tue crocchette.
Solo crocchette secche da 2 a 12 mm.

**Manutenzione**: promemoria per essiccante (30 giorni), ciotola (7) e serbatoio (30), con *Fatto oggi*.

## Distributore

- **Calibrazione con la bilancia**: svuota la ciotola e fai tara, eroga almeno 5 porzioni di prova, pesale.
  Le porzioni sono quelle che il distributore conferma di aver erogato. Puoi fare fino a 5 pesate: NIDO usa la media
  e dice se sono coerenti. Le prove non contano come pasto; se rimetti le crocchette nel serbatoio la stima resta giusta.
  Aggiorna anche il peso intero (1–20 g) sul C1.
- **Pulsante**: quante porzioni dà il tasto sul distributore (e il pasto da Home Assistant); **spuntino**.
- **Massimo al giorno**: oltre, i pasti a distanza vengono rifiutati (il programma e il tasto no).
- **Blocca i tasti**, **LED spento di notte** (21–9), peso della porzione, dati del dispositivo, segnale, firmware.
- Il **messaggio vocale** riprodotto a ogni pasto si registra dal tasto del microfono sul distributore.

## Avvisi

Al telefono (app Home Assistant) o come notifica in Home Assistant: pasto non confermato, problema di erogazione, distributore
non raggiungibile (questi tre anche nelle ore di silenzio), crocchette in esaurimento, manutenzione, pulsante premuto
(dice anche se in casa non c'è nessuno) e un **riepilogo serale** facoltativo.

## In Home Assistant

Per ogni distributore il dispositivo **NIDO Pappa · nome** con:

| Entità | Cosa fa |
|---|---|
| Dai da mangiare, Spuntino | erogano le porzioni impostate |
| Salta il prossimo pasto | come nell'app |
| Serbatoio riempito, Essiccante cambiato | per segnarlo da una plancia o da un pulsante |
| Programma pasti (interruttore) | sospende o riattiva il programma |
| Crocchette oggi, Pasti oggi, Ultimo pasto, Prossimo pasto | sensori, con origine e grammi negli attributi |
| Crocchette rimaste, Livello serbatoio, Crocchette per (giorni) | stima del serbatoio |
| Problema, Crocchette in esaurimento, Manutenzione da fare | sensori binari per automazioni e notifiche |

Per un numero preciso di porzioni da un'automazione:

```yaml
action: mqtt.publish
data:
  topic: nido_pappa/cmd/0x54ef44100012abcd/porzioni   # indirizzo IEEE del distributore (scheda Distributore)
  payload: "2"
```

Con Alexa o Google, esponi il pulsante *Dai da mangiare* tramite Home Assistant.

## Provarla sul computer

```bash
cd nido-pappa/app && npm install && npm run demo   # distributore simulato con un mese di storico, http://localhost:8099
```

Nel Diario della demo ci sono i pulsanti per simulare tasto premuto, inceppamento e distributore offline.
