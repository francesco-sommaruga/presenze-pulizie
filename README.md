# Cherry 🍒 · Presenze

Registro giornaliero per due case in Home Assistant. Ogni nodo conserva una copia SQLite locale e può lavorare anche quando l’altro è spento. Il pannello è riservato agli amministratori. La versione 2 gestisce esclusivamente le presenze.

## Aggiornamento a 2.2.1

Fai un backup e aggiorna la cartella `custom_components/presenze_pulizie` su entrambe le case. Riavvia Home Assistant Core su ciascun nodo. Mantieni database, chiavi e impostazioni NetBird. Se hai personalizzato il componente, integra le modifiche a `__init__.py` e copia anche `calendar_rules.py`.

### Convalida dei turni

Aggiungi `convalida_automatica: true` nel blocco YAML `presenze_pulizie:` su **una sola casa**. Se una casa convalida già i turni con un modulo locale, lascia disattivata questa opzione su entrambe. Il nodo che convalida invia le conferme tramite la sincronizzazione esistente. L’altra casa deve solo riceverle.

Sul nodo con `convalida_automatica: false`, modificare una nota lascia il turno nello stato `Prevista`. È sempre possibile confermare manualmente un turno del mese aperto. Il blocco dei mesi chiusi vale su entrambi i nodi.

La convalida conta i turni previsti dei giorni passati del mese corrente come lavorati e conserva gli orari. Non tocca le eccezioni o le giornate in conflitto. L’ultimo giorno viene chiuso al cambio del mese se il nodo è in funzione. Se il nodo era spento, controlla il consuntivo prima di emettere il cedolino. Le correzioni del mese corrente aggiornano i totali. Le giornate dei mesi precedenti sono consultabili. Il blocco dipende dal mese del calendario di Home Assistant e non verifica l’emissione effettiva del cedolino. La sincronizzazione può ancora ricevere revisioni remote.

### Escludere turni dalla convalida

Per sospendere la convalida di una sola sede, inserisci nel blocco `presenze_pulizie:` su entrambi i nodi gli stessi intervalli, estremi inclusi. Usa il nome esatto della sede. Le giornate rimangono previste. La conferma esplicita e i giustificativi restano disponibili nel mese aperto. Non rimuovere un intervallo finché il mese interessato non è chiuso se vuoi evitare un recupero automatico.

```yaml
  esclusioni_convalida:
    - sede: "Sede A"
      dal: "2030-07-01"
      al: "2030-07-15"
```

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
- Solo **Presente** e **Permesso** conteggiano l’intervallo effettivo fra ingresso e uscita nello stesso giorno. Scegli **Permesso** e indica solo le ore intere di **Entrata** e **Uscita** effettive. Il turno di riferimento è 14–17. Con 14–16 risultano 2 ore lavorate e 1 ora di permesso dalle 16 alle 17. Con 15–16 risultano due intervalli di permesso, 14–15 e 16–17. Un turno completo diventa **Presente**. Il formato del registro e il protocollo 2 restano invariati. I vecchi permessi con un’interruzione centrale conservano il totale e l’intervallo finché non vengono sostituiti esplicitamente. **Prevista**, **Ferie** e **Assente** mantengono le ore pianificate. **Riposo** e **Festività** azzerano gli orari. Il calendario importato conserva le assegnazioni del foglio originale. Le nuove date si inseriscono manualmente.

### Convalida e documenti

Tocca un giorno direttamente nel calendario o nell’elenco. Per chiudere senza salvare tocca fuori dal riquadro o scegli Annulla. I turni ordinari non mostrano orari. Un permesso di un’ora appare come **P1 - 16-17** e uno di due ore come **P2 - 15-17**. Il modulo permette di correggere la giornata del mese in corso. Si può scegliere un altro stato oppure annullare. I turni futuri restano previsti. Permessi, ferie e festivi hanno etichette diverse e tre sfumature di rosso. Due versioni identiche salvo la nota automatica di permesso vengono conteggiate una volta sola. Al salvataggio si consolidano le revisioni. Le differenze sostanziali rimangono da risolvere.

Per visualizzare la sezione Documenti aggiungi `cartella_documenti: !secret cherry_folder_id` dentro `presenze_pulizie:` su ogni nodo interessato. Usa soltanto l’identificativo della cartella Drive. I permessi si gestiscono su Google Drive. Il pulsante apre Drive per scegliere Nuovo o + e caricare i file. Apri cartella usa la sessione Google di Drive e mantiene i file privati. Il calendario funziona anche con `pannello: false`. Per eventuali versioni discordanti tocca la data e scegli quale modificare prima di salvare. Questo non abilita la scrittura automatica in un file Excel.

Esegui `node --test test_hours.cjs` e `python test_calendar_rules.py` per verificare permessi e mesi chiusi.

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
