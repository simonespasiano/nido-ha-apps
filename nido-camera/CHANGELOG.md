# Changelog

## 0.3.1

- Diretta, registrazioni e foto prese dal video in 16:9 (1280×720): go2rtc poteva scegliere il formato 4:3 della camera, con le bande nere ai lati

## 0.3.0

- **Diretta più affidabile**: se il collegamento dà errore, non parte o l'immagine si blocca, l'app riprova da sola. Prima il lettore restava fermo
- Se il video continua a non arrivare si vedono le foto della camera, aggiornate ogni pochi secondi, finché il video torna. Sostituiscono il ripiego MJPEG
- La diretta parte senza audio, così la conversione dell'audio non può ritardarla o impedirla: si accende con il pulsante **Audio**
- Quando torni all'app dopo averla messa in secondo piano la diretta riparte da sola
- Un riavvio di Home Assistant non fa più perdere la camera e non ferma la diretta
- go2rtc 1.10.0 e nuovo lettore video, più fluido. La nuova versione chiede alla camera un video più leggero (1920 invece di 4096 kbit/s), anche per le registrazioni
- Porta UDP propria per il video HomeKit (18985)
- Il Registro dell'app annota ogni tentativo di diretta: dopo quanti secondi è partita, o perché non è riuscita
- Sicurezza: dall'app non si raggiunge più l'API completa di go2rtc, solo il video della diretta

## 0.2.0

- **Plancia NIDO Camera**: all'avvio l'app crea la plancia *NIDO Camera* con l'app a tutto schermo. Si può scegliere come **pagina iniziale** di Home Assistant e riordinare come le altre plance; l'accesso resta protetto come nel pannello laterale. Si disattiva con la nuova opzione `plancia`
- L'app ora può scrivere nella cartella di configurazione di Home Assistant (solo `www/nido/`, per la scheda delle plance)

## 0.1.1

- L'app usa la rete dell'host: la camera HomeKit manda il video in UDP all'indirizzo di go2rtc e la si trova via mDNS, cose che dalla rete interna dei container non funzionano. Era la causa più probabile della diretta che non parte
- go2rtc su porte proprie (API 18984), per non scontrarsi con il go2rtc interno di Home Assistant; pannello sulla porta 18099
- Se il video MSE non arriva entro 20 secondi la diretta riprova in MJPEG e dice perché
- Si vede da dove arriva la foto: go2rtc oppure la foto HomeKit di Home Assistant (quando go2rtc non dà il video)

## 0.1.0

- Video della camera HomeKit (Aqara G3) tramite go2rtc, riusando l'abbinamento HomeKit fatto in Home Assistant
- Diretta nel pannello, foto, registrazione di 30 secondi a mano
- Registrazione delle clip al movimento: prosegue finché il movimento continua, fino alla durata massima
- Notifiche sul telefono con la foto dell'evento, con intervallo minimo fra due avvisi
- Privacy: registra e notifica sempre, solo a casa vuota o mai; fasce silenziose; pausa di 1, 4 o 12 ore; diretta solo a casa vuota; il movimento mentre l'aspirapolvere pulisce non conta
- Eventi con anteprime e video, conservazione per giorni e spazio massimo
- Entità in Home Assistant via MQTT: interruttore registrazione, modalità registra e notifica, ultima foto, ultimo movimento, pulsanti foto e registra
- Flusso RTSP locale sulla porta 8554 per Generic Camera
