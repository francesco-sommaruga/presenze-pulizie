# Presenze pulizie

Registro locale per due installazioni Home Assistant. Ogni amministratore può inserire, modificare ed eliminare le presenze dal menu laterale. Il riepilogo mensile mostra ore, compensi e importi da saldare. I turni devono iniziare e finire nella stessa giornata.

## Installazione manuale

1. Scarica lo ZIP dalla [release](https://github.com/francesco-sommaruga/presenze-pulizie/releases/latest) e fai un backup della configurazione. Copia la cartella `custom_components/presenze_pulizie` in `/config/custom_components/presenze_pulizie` su ciascun nodo.
2. Aggiungi questo blocco a `/config/configuration.yaml`. Sostituisci gli indirizzi di esempio con quelli delle interfacce NetBird. Sul secondo nodo inverti i valori.

```yaml
presenze_pulizie:
  ip_locale: "100.64.0.10"
  ip_remoto: "100.64.0.11"
```

3. Verifica la configurazione in **Strumenti per sviluppatori → YAML**, riavvia Core e ricarica l’interfaccia. Apri **Presenze pulizie** con un account amministratore. Il registro funziona anche senza abbinamento.

### Aggiornamento dalla 1.0

Sostituisci il parametro `nodo` con `ip_locale` e `ip_remoto` nello stesso blocco YAML quando aggiorni i file. Conserva il database originale di ogni nodo. Il formato del registro e il protocollo di sincronizzazione restano invariati. GitHub non installa automaticamente gli aggiornamenti.

## Abbinamento e verifica

- Core deve vedere l’indirizzo locale configurato. Consenti TCP 18764 solo tra i due nodi nella rete privata. Non aprire porte su Internet. Mantieni sincronizzati gli orologi.
- In **Sincronizzazione NetBird** scambiate le chiavi pubbliche tramite un canale affidabile. Verificate le chiavi e premete **Abbina** su entrambi i nodi. Il servizio si attiva dopo l’abbinamento e accetta connessioni dall’IP del nodo configurato. Usa X25519, HKDF e Fernet per proteggere i messaggi.
- Controllate l’ora dell’ultimo scambio. Inserite una presenza di prova, modificatela dall’altro nodo e cancellatela. La verifica con i nodi reali è necessaria anche se i test locali passano.

## Lavoro offline e riservatezza

Ogni nodo salva le modifiche localmente e tenta lo scambio dopo ogni modifica e ogni 30 secondi. Se un nodo è spento l’altro resta utilizzabile. Dopo una modifica simultanea della stessa riga, scegli quale versione mantenere. La riga in conflitto resta esclusa dai totali fino alla scelta. Due inserimenti separati generano due righe.

Entrambi i nodi possono leggere e modificare l’intero registro. Anche le revisioni precedenti e le eliminazioni sono sincronizzate. **Scollega** interrompe gli scambi e lascia le copie esistenti. Limitate i dati personali nelle note e concordate la conservazione dei dati. Lo scambio è limitato a 16 MiB per richiesta o risposta e può includere l’intera cronologia.

Il file `/config/presenze_pulizie.sqlite3` contiene dati in chiaro e la chiave privata del nodo. Proteggi file e backup. Non caricarli su GitHub e non copiarli sul secondo nodo. La sincronizzazione non sostituisce i backup. Per disinstallare, scollega il nodo, rimuovi il blocco YAML, riavvia Core e rimuovi la cartella dell’integrazione.

## Test locali

Con Python 3.12 in un ambiente virtuale e Node.js installato, esegui

```sh
python -m pip install -r requirements-test.txt
python -m playwright install chromium
python test_register.py
node --check custom_components/presenze_pulizie/panel.js
python test_ui.py
```

I test simulano due nodi in locale e un’interfaccia mobile con risposte WebSocket simulate.
