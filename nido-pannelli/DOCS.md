# NIDO Pannelli

Crea le pagine dei pannelli NIDO a muro (Waveshare ESP32-S3-Touch-LCD-4B con il firmware
[nido-pannello](https://github.com/simonespasiano/nido-pannello)) senza ricompilare il firmware.

## Installazione

1. Installa l'app, avviala e attiva *Mostra nella barra laterale*.
2. Sul pannello serve il firmware con le **pagine configurabili**: espone in Home Assistant le azioni
   `esphome.<pannello>_dashboard` e `_stato`. L'app trova da sola ogni pannello che le ha.
3. Nelle opzioni dell'integrazione ESPHome del pannello attiva
   **"Consenti al dispositivo di eseguire azioni di Home Assistant"**: senza, il pannello mostra le card ma i tocchi non arrivano.

## Firmware del pannello dal telefono

ESPHome compila i file che stanno nella cartella `esphome` di Home Assistant, non quelli su GitHub.
La scheda **Firmware del pannello** li copia lì da GitHub con un tocco, anche dall'app di Home Assistant sul telefono.

**Una volta sola: il token GitHub**

1. Su GitHub apri [Fine-grained tokens → Generate new token](https://github.com/settings/personal-access-tokens/new).
2. *Repository access*: **Only select repositories** → `nido-pannello`.
3. *Permissions* → *Repository permissions* → **Contents: Read-only**. Nient'altro.
4. Copia il token e incollalo in questa app → *Configurazione* → **Token GitHub**, poi riavvia l'app.

**Ogni aggiornamento**

1. Apri NIDO Pannelli: la scheda dice se su GitHub c'è una versione nuova.
2. **Scarica l'ultima versione**: copia `nido-pannello.yaml`, `nido_utils.h`, `icone.json`, `components/` e `sounds/`
   nella cartella di ESPHome. `secrets.yaml` e gli altri dispositivi non vengono toccati; i file tolti dal repository
   vengono tolti anche lì. La versione precedente resta in `/data/copia-precedente` dell'app.
3. **Apri ESPHome** → tre puntini su NIDO Pannello → **Installa** → **Wirelessly**.

ESPHome non permette ad altre app di avviare la compilazione, per questo l'ultimo passo resta in ESPHome.

## Come si usa

- **Pagine**: a sinistra crei, rinomini, ordini ed elimini le pagine (al massimo 5). Sul pannello sono i cerchi del menu, che si apre toccando il centro della pagina Casa; l'ultimo cerchio è sempre *Sistema*.
- **Scorciatoie di Casa**: apri Casa e tocca nell'anteprima un angolo o il pulsante al centro. *Apre una pagina* porta a una pagina fissa o a una delle tue; *Manda un comando* accende una luce, avvia una scena, uno script o uno scenario; *Niente* lascia il posto vuoto. Il pulsante al centro può anche restare su *Prossimo scenario* delle tapparelle. *Rimetti com'era* torna alla scelta di fabbrica.
- **Meteo di Casa**: tocca la riga del meteo. *Automatico* usa il primo servizio meteo di Home Assistant; temperatura e umidità possono venire da un tuo sensore esterno. *Lo sfondo segue il tempo* disegna sole, nuvole, pioggia, neve o nebbia dietro al quadrante.
- **Scorrere di lato** cambia pagina, sul pannello e nell'anteprima: Casa, Clima, Scenari, Pappa, Camera, le tue pagine, Sistema e di nuovo Casa.
- **Pagine fisse del pannello**: Casa, Clima, Scenari, Tapparella, Pappa, Camera, Sistema e Riposo fanno parte del firmware. Le apri dall'elenco sotto le tue pagine, per vederle; a parte Casa non si modificano. Se le avevi ricreate tra le tue, puoi eliminarle.
- **Pagine NIDO pronte**: *Usa le pagine NIDO pronte* crea Luci, Prese, Scene e Casa con le entità trovate. Poi le modifichi come vuoi.
- **Scenari di ogni tapparella**: crea una pagina con una card per tapparella e due scenari ciascuna. Se il nome di uno scenario contiene quello della tapparella o della stanza ("Cucina notte") lo mette lì, altrimenti propone i primi due. Uno scenario muove tutte le tapparelle che hai scelto in NIDO Tapparelle: per comandarne una sola serve uno scenario con solo quella.
- **Colore della pagina**: colora la scheda in alto, il cerchio del menu e il fondo.
- **Card**: *+ Aggiungi card* apre l'elenco delle entità di Home Assistant, diviso per stanza. Tipo, azione, icona e colore vengono proposti in base all'entità e si possono cambiare.
- **Anteprima**: è il pannello a grandezza reale (480×480) con gli stati veri. Parte da Casa con il quadrante: scorri di lato per girare tra le pagine. Nelle tue pagine tocca una card o il nome di una pagina per modificarli.
- Nell'anello di Casa il riscaldamento già acceso oggi e i pasti precedenti all'ultimo si vedono solo sul pannello, che li tiene a mente da sé.
- **Salva e invia** manda le pagine al pannello. Il pannello si aggiorna in pochi secondi.

## Tipi di card

| Tipo | Cosa mostra | Al tocco |
|---|---|---|
| Interruttore | Acceso / spento, luminosità | L'azione scelta (es. `light.toggle`) |
| Pulsante | Script, scene, pulsanti | L'azione scelta (es. `script.turn_on`) |
| Sensore | Valore con unità, aperto / chiuso, presenza… | Niente |
| Tapparella | Aperta, chiusa o percentuale | Tasti su, stop, giù |
| Clima | Temperatura attuale e impostata | Tasti − e + (passo 0,1°, 0,5° o 1°) |
| Scenari | Fino a 2 pulsanti in mezza riga, 4 a riga intera; bordo bianco su quello in atto | Lo scenario, la scena o il comando del pulsante |

## Indicatori della barra in alto

Solo per i firmware con le azioni `_barra` e `_notifiche`: l'interfaccia Quadrante non ha una barra, e lì questa scheda non compare.

| Indicatore | Quando compare |
|---|---|
| Notifiche | Campanella con un fumetto rosso e il numero delle notifiche di Home Assistant. Sul pannello, toccandola si apre l'elenco; un tocco su una notifica la chiude anche in Home Assistant |
| Aggiornamenti | Quando ci sono aggiornamenti di app, integrazioni o sistema, con il numero |
| Aperture | Porte e finestre aperte, con il numero |
| Luci accese | Il numero di luci accese |
| Persone a casa | Il numero di persone a casa |
| Batterie scariche | Sensori con batteria sotto la soglia scelta (20% di partenza) |
| Riscaldamento | Il numero di caloriferi accesi (o di altre entità che scegli tu) |
| Raspberry caldo | La temperatura del Raspberry, solo sopra la soglia (70° di partenza) |
| Meteo / Entità | Un'entità qualsiasi: sempre, solo quando è attiva o solo sopra una soglia, con o senza valore |

Gli indicatori a conteggio spariscono quando il numero è zero. Il pannello si aggiorna da solo quando cambiano e solo se il pannello le ha.

## Come funziona

- L'app tiene la configurazione e la manda al pannello con l'azione `dashboard` (JSON).
- Per ogni entità usata calcola il testo da mostrare in italiano ("Accesa", "19,5°", "Aperta al 40%") e lo manda con l'azione `stato`. Quando un'entità cambia, il pannello si aggiorna da solo.
- La barra in alto e le notifiche arrivano con le azioni `barra` e `notifiche`, solo quando cambiano e solo se il pannello le ha.
- Quando il pannello si riaccende o si ricollega, manda l'evento `esphome.nido_pannelli_richiesta` e l'app rimanda tutto.
- I tocchi sul pannello vanno direttamente a Home Assistant: le card funzionano anche se l'app è ferma, ma senza app gli stati non si aggiornano.

## Icone

Le icone sono quelle Material Design incluse nel firmware del pannello (circa 100: luci, prese, clima, porte,
sicurezza, elettrodomestici, meteo…). L'editor mostra solo quelle disponibili.
