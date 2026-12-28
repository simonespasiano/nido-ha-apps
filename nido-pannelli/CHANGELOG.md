# Changelog

## 0.6.0

- **Scorciatoie di Casa**: tocca nell'anteprima uno dei quattro angoli o il pulsante al centro e scegli cosa richiama: una pagina (anche una delle tue), un comando come una luce, una scena o uno script, oppure niente. Nome, icona e colore si cambiano. Se il comando accende qualcosa, da acceso ha il bordo bianco
- **Meteo su Casa**: tempo, temperatura e umidità esterna. Arrivano dal servizio meteo di Home Assistant oppure dai tuoi sensori esterni
- **Lo sfondo di Casa segue il tempo**: sole, nuvole, pioggia, temporale, neve, nebbia, vento e notte stellata. Si può spegnere
- **Si scorre di lato** per girare tra le pagine, nell'anteprima come sul pannello
- Sul telefono ciò che stai modificando compare subito sotto l'anteprima
- Per scorciatoie, meteo e scorrimento serve il firmware nido-pannello aggiornato: se manca, l'app lo segnala
- **Il quadrante nell'anteprima**: si apre su Casa con l'anello delle 24 ore, come il pannello vero, e toccando i cerchi si gira tra tutte le pagine
- Anche Clima, Scenari, Tapparella, Pappa, Camera, Menu, Sistema e Riposo si vedono con gli stati veri. Queste si guardano ma non si modificano, e i comandi non partono
- Nuovo elenco **Pagine fisse del pannello** per aprirle direttamente
- Sul telefono l'anteprima è la prima cosa che si vede
- Batteria, Wi-Fi, luminosità e volume sono quelli del pannello, non più un esempio

## 0.5.0

- **Card Scenari**: più pulsanti nella stessa card, 2 in mezza riga e 4 a riga intera. Ogni pulsante ha nome, icona, colore e comando propri: scenari, scene, script, o Apri e Chiudi di una tapparella
- **Scenari di ogni tapparella**: un pulsante crea la pagina con una card per tapparella e due scenari ciascuna
- Lo scenario in atto ha il bordo bianco
- **Nuovi colori**: ogni pagina ha il suo, con il fondo intonato; pulsanti e luci accese sono pieni di colore. Le pagine già salvate ne ricevono uno da sole, e si può cambiare
- I pulsanti degli scenari propongono un nome breve ("Giorno" invece di "NIDO Tapparelle Scenario Giorno") con icona e colore adatti
- Nuovo colore arancio
- Serve il firmware nido-pannello aggiornato: con quello vecchio la card Scenari si vede, ma senza pulsanti

## 0.4.0

- **Anteprima uguale al nuovo pannello**: l'editor segue l'interfaccia *Quadrante* del firmware, con i nomi delle pagine in alto, il menu a cerchi e gli stessi colori e caratteri
- Il cerchio con la casa mostra il menu, con le tue pagine e *Sistema*
- **Pagine pronte** nuove: Luci, Prese, Scene e Casa. Clima, tapparelle, pappa e camera hanno già la loro pagina fissa sul pannello
- La barra in alto non c'è più: la scheda degli indicatori compare solo con i firmware che la usano, e le impostazioni salvate restano
- **Corretto**: l'app mandava barra e notifiche anche ai pannelli che non le hanno, e l'invio poteva risultare "non riuscito" anche se le pagine erano arrivate
- Serve il firmware nido-pannello con l'interfaccia Quadrante

## 0.3.0

- **Firmware del pannello**: nuova scheda che confronta la versione su GitHub con quella nella cartella di ESPHome e la scarica con un tocco, anche dal telefono. Poi basta *Installa* in ESPHome
- Nuove opzioni: token GitHub (sola lettura), repository e ramo del firmware
- L'app ora può scrivere nella configurazione di Home Assistant, solo nella cartella `esphome`

## 0.2.1

- **Nuovi colori**: via il crema e l'arancio, ora una palette fredda blu notte con accento azzurro, sia nell'app (chiara e scura) sia nell'anteprima del pannello; nuova icona azzurra
- Colori delle card: azzurro, giallo, verde, rosso, viola, rosa, turchese e grigio; le luci e il riscaldamento propongono il giallo
- Le pagine già salvate passano da sole ai nuovi colori (l'ambra diventa giallo, il blu diventa azzurro)
- Serve il firmware nido-pannello aggiornato con la stessa palette

## 0.2.0

- **Tutta l'interfaccia del pannello è configurabile**: fino a 5 pagine nella barra in basso, più *Sistema* che resta fissa (serve il firmware nido-pannello aggiornato)
- **Barra in alto**: Wi-Fi e batteria si possono nascondere e si aggiungono fino a 6 indicatori (notifiche, aggiornamenti, aperture, luci accese, persone a casa, batterie scariche, riscaldamento, Raspberry caldo, meteo, entità a scelta)
- **Notifiche sul pannello**: fumetto rosso con il numero; toccando la campanella si apre l'elenco e un tocco chiude la notifica anche in Home Assistant
- **Pagine NIDO pronte**: un pulsante ricrea Casa, Clima, Tapparelle, Pappa e Camera con le entità NIDO trovate
- L'anteprima mostra la barra in basso e gli indicatori con i numeri veri; si possono selezionare toccandoli

## 0.1.0

- Prima versione
- **Editor delle pagine** con anteprima a 480×480 identica al pannello e gli stati veri di Home Assistant
- **Card**: interruttore, pulsante, sensore, tapparella (su, stop, giù) e clima (temperatura − / +), con icona, colore e larghezza
- **Scelta delle entità** divisa per stanza, con tipo, azione, icona e colore proposti in base al dominio
- **Invio al pannello** al salvataggio, all'avvio dell'app e quando il pannello si ricollega a Home Assistant; gli stati si aggiornano da soli
- I pannelli si trovano da soli: ogni dispositivo ESPHome con le azioni `dashboard` e `stato`
