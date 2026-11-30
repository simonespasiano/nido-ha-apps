# Changelog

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
