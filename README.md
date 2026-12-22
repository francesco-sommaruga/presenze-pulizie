# Cherry 🍒 · Presenze

Registro giornaliero per due case in Home Assistant. Ogni nodo conserva una copia SQLite locale e può lavorare anche quando l’altro è spento. Il pannello è riservato agli amministratori. La versione 2 gestisce esclusivamente le presenze.

## Installazione da Marketplace

In Home Assistant con Marketplace aggiungi come repository personalizzato di tipo **Integrazione** il link `https://github.com/francesco-sommaruga/presenze-pulizie`. Se richiesto, collega GitHub. Installa la versione stabile. Sui sistemi precedenti compatibili con HACS puoi usare lo stesso repository personalizzato.

Alla prima installazione configura anche il blocco YAML indicato sotto. Se stai passando dall’installazione manuale, fai un backup e mantieni configurazione e database locali. Per gli aggiornamenti usa l’entità di aggiornamento creata da Marketplace e riavvia Core dopo l’installazione. Ogni nodo decide separatamente se automatizzare questo passaggio.

## Installazione manuale

1. Fai un backup. Scarica lo ZIP dalla [release](https://github.com/francesco-sommaruga/presenze-pulizie/releases/latest) e copia la cartella `custom_components/presenze_pulizie` in `/config/custom_components/presenze_pulizie` su ciascun nodo.
2. In `/config/configuration.yaml` configura gli indirizzi NetBird reali delle interfacce visibili da Core. Inverti i valori sul secondo nodo.

```yaml
presenze_pulizie:
  ip_locale: "100.64.0.10"
  ip_remoto: "100.64.0.11"
  pannello: true
```

3. Controlla la configurazione in **Strumenti per sviluppatori → YAML**, riavvia Core e ricarica l’interfaccia. Apri **Cherry · Presenze**. Il pannello funziona anche senza abbinamento.

## Usare soltanto Lovelace

Per nascondere la voce **Cherry · Presenze** imposta `pannello: false` nel blocco precedente sul singolo nodo, controlla la configurazione e riavvia Core. Il valore predefinito è `true`. Il database, la sincronizzazione e le schede funzionano in entrambe le modalità. Solo gli amministratori locali possono accedere al registro.

Nella dashboard personale seleziona **Modifica dashboard → Aggiungi scheda** e cerca **Cherry**, oppure scegli una scheda manuale e incolla il blocco seguente.

```yaml
type: custom:cherry-calendar
title: Turni
view: month
only_shifts: false
```

| Tipo | Funzione |
| --- | --- |
| `custom:cherry-calendar` | Griglia mensile, elenco, modifica, esportazione CSV e abbinamento |
| `custom:cherry-today` | Visualizza o modifica la giornata corrente |
| `custom:cherry-week` | Riepiloghi settimanali del mese, inclusi i giorni a cavallo dei mesi |
| `custom:cherry-summary` | Totali annuali e mensili per sede |
| `custom:cherry-sync` | Abbinamento NetBird e stato della sincronizzazione |

Usa `title` per il titolo di ogni scheda. Sul calendario scegli `view: list` per partire dall’elenco oppure `view: month` per la griglia. Con `only_shifts: true` i giorni senza turno sono attenuati nella griglia e nascosti nell’elenco. I totali restano completi. Il CSV contiene tutte le giornate senza conflitti. Le personalizzazioni delle schede sono locali alla dashboard.

Il file [famiglia-cherry.yaml](examples/famiglia-cherry.yaml) è un esempio per una **nuova dashboard vuota**. Se vuoi mantenere le viste esistenti, aggiungi le schede singolarmente. Le risorse vengono caricate dall’integrazione. Dopo l’aggiornamento ricarica completamente la pagina o riapri la app.

### Compatibilità con il calendario indipendente

È supportato anche `custom:cherry-calendario` come alias. Usa solo il componente di questa release. Se avevi registrato `/local/cherry.js`, rimuovi quella risorsa per evitare due definizioni dello stesso elemento. Non occorrono helper `input_text`. Le eventuali modifiche salvate in tali helper non vengono importate automaticamente. Conserva una copia dei dati prima del passaggio.

### Aggiornamento dalla versione 2.0

Sostituisci i file del componente, verifica la configurazione e riavvia Core. La configurazione e i dati esistenti restano compatibili. Il pannello è attivo fino a quando scegli di nasconderlo. Le nuove schede sono disponibili sul nodo aggiornato.

### Aggiornamento dalla versione 1

Aggiorna entrambi i nodi prima di sincronizzarli. Il protocollo 2 richiede la stessa versione su entrambi. Se la configurazione contiene `nodo`, sostituiscilo con i due indirizzi. Il database 1.x vuoto è compatibile. Se contiene vecchie registrazioni o revisioni, conserva il backup e pianifica una migrazione prima di aggiornare. L’integrazione rifiuta l’avvio con il vecchio formato per impedire la condivisione di campi economici. Le release GitHub si installano manualmente.

## Uso

- **Calendario** consente di toccare una giornata per modificare sede, stato, orari, ore previste, festività e note. Il pulsante **＋ Giornata** aggiunge una data mancante. È prevista una sola riga per giorno. Per correggere la data occorre eliminare e reinserire la giornata.
- **Settimane** include i giorni da lunedì a domenica disponibili nel registro, anche a cavallo di due mesi. I totali in alto restano mensili.
- **Riepilogo** mostra l’anno del mese selezionato e il dettaglio mensile per sede.
- Solo **Presente** e **Permesso** conteggiano l’intervallo effettivo fra ingresso e uscita nello stesso giorno. Per un permesso indica entrata e uscita del turno intero e scegli **Dalle** e **Alle** a ore intere. Il registro sottrae il permesso dai totali e dal CSV. Per compatibilità con il protocollo 2, l’ultima riga delle note conserva l’intervallo. Aggiorna entrambi i pannelli prima di usare questa funzione, perché i pannelli precedenti conteggiano l’intero turno. I vecchi permessi 14–16 su tre ore restano validi. **Prevista**, **Ferie** e **Assente** mantengono le ore pianificate. **Riposo** e **Festività** azzerano gli orari. Il calendario importato conserva le assegnazioni del foglio originale. Le nuove date si inseriscono manualmente.

### Convalida e documenti

Aprendo un turno previsto di oggi o del passato si propone **Presente**. Solo **Salva** lo conferma. Si può scegliere un altro stato oppure annullare. I turni futuri restano previsti. Le ferie sono lilla, le festività ambra.

Per visualizzare la sezione Documenti aggiungi `cartella_documenti: !secret cherry_folder_id` dentro `presenze_pulizie:` su ogni nodo interessato. Usa soltanto l’identificativo della cartella Drive. I permessi si gestiscono su Google Drive. Il pulsante apre Drive per scegliere Nuovo o + e caricare i file. L’anteprima richiede l’accesso a Google e può dipendere dalle impostazioni sui cookie. In alternativa usa Apri cartella. Questo non abilita la scrittura automatica in un file Excel.

Test dei permessi: `node --test test_hours.cjs`.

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
