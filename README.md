# Cherry 🍒 · Presenze

Registro giornaliero per due case in Home Assistant. Ogni nodo conserva una copia SQLite locale e può lavorare anche quando l’altro è spento. Il pannello è riservato agli amministratori. La versione 2 gestisce esclusivamente le presenze.

## Installazione

1. Fai un backup. Scarica lo ZIP dalla [release](https://github.com/francesco-sommaruga/presenze-pulizie/releases/latest) e copia la cartella `custom_components/presenze_pulizie` in `/config/custom_components/presenze_pulizie` su ciascun nodo.
2. In `/config/configuration.yaml` configura gli indirizzi NetBird reali delle interfacce visibili da Core. Inverti i valori sul secondo nodo.

```yaml
presenze_pulizie:
  ip_locale: "100.64.0.10"
  ip_remoto: "100.64.0.11"
```

3. Controlla la configurazione in **Strumenti per sviluppatori → YAML**, riavvia Core e ricarica l’interfaccia. Apri **Cherry · Presenze**. Il pannello funziona anche senza abbinamento.

### Aggiornamento dalla versione 1

Aggiorna entrambi i nodi prima di sincronizzarli. Il protocollo 2 richiede la stessa versione su entrambi. Se la configurazione contiene `nodo`, sostituiscilo con i due indirizzi. Il database 1.x vuoto è compatibile. Se contiene vecchie registrazioni o revisioni, conserva il backup e pianifica una migrazione prima di aggiornare. L’integrazione rifiuta l’avvio con il vecchio formato per impedire la condivisione di campi economici. Le release GitHub si installano manualmente.

## Uso

- **Calendario** consente di toccare una giornata per modificare sede, stato, orari, ore previste, festività e note. Il pulsante **＋ Giornata** aggiunge una data mancante. È prevista una sola riga per giorno. Per correggere la data occorre eliminare e reinserire la giornata.
- **Settimane** include i giorni da lunedì a domenica disponibili nel registro, anche a cavallo di due mesi. I totali in alto restano mensili.
- **Riepilogo** mostra l’anno del mese selezionato e il dettaglio mensile per sede.
- Solo **Presente** e **Permesso** conteggiano l’intervallo effettivo fra ingresso e uscita nello stesso giorno. Per un permesso inserisci le ore effettivamente svolte. **Prevista**, **Ferie** e **Assente** mantengono le ore pianificate. **Riposo** e **Festività** azzerano gli orari. Il calendario importato conserva le assegnazioni del foglio originale. Le nuove date si inseriscono manualmente.

## Sincronizzazione privata

Consenti TCP 18764 solo tra i due nodi nella rete privata. Mantieni sincronizzati gli orologi. In **Sincronizzazione NetBird** scambiate le chiavi pubbliche tramite un canale affidabile, verificatene la corrispondenza e premete **Abbina** su entrambi i nodi. Il servizio si attiva dopo l’abbinamento e accetta connessioni dall’IP configurato. Usa X25519, HKDF e Fernet per proteggere i messaggi.

Il secondo nodo può partire vuoto. Controllate l’orario dell’ultimo scambio e verificate le stesse giornate su entrambi. Le modifiche vengono scambiate dopo ogni salvataggio e ogni 30 secondi. Se modificate la stessa giornata offline, scegliete quale versione conservare dopo la riconnessione. Le giornate in conflitto sono escluse dai totali.

Entrambi i nodi ricevono l’intero registro, comprese le revisioni precedenti e le eliminazioni. **Scollega** interrompe gli scambi e lascia le copie esistenti. La dimensione massima per scambio è 16 MiB. Il file `/config/presenze_pulizie.sqlite3` contiene dati in chiaro e chiave privata. Proteggi file e backup. Non caricarli su GitHub e non copiarli sul secondo nodo. La sincronizzazione non sostituisce i backup.

## Importazione amministrativa e test

Il convertitore locale `python convert.py registro.csv` legge il CSV UTF-8 separato da punto e virgola, verifica le ore e scrive l’elenco JSON sullo standard output. Le colonne richieste sono Data (gg/mm/aaaa), Sede, Stato, Entrata, Uscita, Ore previste, Ore lavorate, Festività e Note. Il comando WebSocket amministrativo `presenze_pulizie/registro` accetta l’elenco nel campo `seed` e salta le date già registrate, anche quelle cancellate. Importa una sola volta sul primo nodo. Non aggiungere gli archivi al repository.

Con Python 3.12 in un ambiente virtuale e Node.js installato, esegui

```sh
python -m pip install -r requirements-test.txt
python -m playwright install chromium
python test_register.py
node --check custom_components/presenze_pulizie/panel.js
python test_ui.py
```

I test simulano due nodi in locale e un’interfaccia mobile con risposte WebSocket simulate.
