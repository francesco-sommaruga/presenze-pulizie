# Guida per gli agenti di presenze-pulizie

Queste istruzioni valgono per tutto il repository, inclusi documentazione, test e correzioni. Comunica in italiano, salvo diversa preferenza dello sviluppatore. Spiega le decisioni che richiedono il suo intervento e attendi la risposta prima di procedere con le attività coinvolte.

## Prima di modificare il progetto

1. Verifica directory, remote, branch e modifiche locali con `git status -sb` e `git remote -v`. Il repository atteso è `francesco-sommaruga/presenze-pulizie`. Se una review indica un altro progetto, fermati e chiedi quale repository usare.
2. Esegui `git fetch origin`. Controlla i branch remoti, le PR aperte, le issue pertinenti e la cronologia dei file interessati. Cerca nel codice e nei test le funzioni che già coprono il comportamento richiesto. Leggi `README.md` e, per l'interfaccia, `.impeccable.md`.
3. Riassumi allo sviluppatore obiettivo, parti coinvolte e verifiche previste. Chiarisci con lui le scelte funzionali ambigue prima di implementarle.

## Quando fermarsi

**Fermati appena emerge un rischio di duplicazione o conflitto**, anche durante una correzione, una sincronizzazione del branch o la preparazione del merge. Per esempio, un'altra PR potrebbe già implementare la stessa regola, una modifica locale potrebbe sovrapporsi al lavoro richiesto oppure due implementazioni potrebbero gestire diversamente le stesse presenze.

- Non iniziare o proseguire le modifiche coinvolte. Conserva il lavoro locale. Non scegliere da solo quale versione mantenere, non risolvere conflitti e non forzare il push.
- Indica i file, i branch o le PR coinvolti, spiega il rischio concreto e proponi le opzioni con le relative conseguenze. Chiedi allo sviluppatore come procedere e attendi una decisione esplicita.
- Dopo la risposta, ricontrolla lo stato del repository e segui la scelta concordata. Se la soluzione modifica il diff, ripeti test e review.

## Dal branch al merge

1. **Branch.** Per ogni nuovo lavoro crea un branch dedicato da `origin/main` aggiornato, ad esempio `git switch -c fix/nome-breve --no-track origin/main`. Per una PR esistente verifica repository, base e branch sorgente e continua sul suo branch. Non lavorare né pubblicare direttamente su `main`.
2. **Modifica e test.** Limita il diff allo scopo concordato. Per un bug riproduci il problema con un test che fallisce prima della correzione. Esegui le verifiche sotto riportate e controlla il diff. Se un test fallisce o non è eseguibile, informa lo sviluppatore e risolvi il problema prima del merge.
3. **Pull request.** Committa solo i file pertinenti, pubblica il branch e apri una PR verso `main`. Descrivi comportamento, rischi, test ed eventuali passi di aggiornamento. Condividi il link con lo sviluppatore.
4. **Review.** Rileggi tutto il diff della PR rispetto a `origin/main`, inclusi i test. Controlla regressioni, possibili duplicazioni, conflitti, commenti dei revisori ed esiti della CI disponibile. Presenta allo sviluppatore rilievi, priorità, risultati e commit esaminato. Distingui la tua review da eventuali approvazioni di altri revisori.
5. **Correzioni.** Per ogni fix usa lo stesso branch e la stessa PR. Ripeti test, commit, push, aggiornamento della PR e review dell'intero diff. Continua il ciclo fino alla risoluzione dei rilievi. Un nuovo commit richiede una nuova review e una nuova conferma del merge.
6. **Merge interattivo.** Comunica numero della PR, commit verificato ed esiti finali. Chiedi esplicitamente allo sviluppatore se autorizza il merge di quella versione e attendi la risposta. Il silenzio non è consenso. Prima del merge ricontrolla base, commit, assenza di conflitti e controlli richiesti. Se la base cambia, rivaluta il diff e ripeti le verifiche. Se cambia la versione proposta, chiedi di nuovo conferma. Esegui il merge tramite PR solo dopo l'autorizzazione, senza aggirare le protezioni. Verifica lo stato `MERGED` e comunica il commit su `main`.

## Mappa del progetto

Il componente Home Assistant si trova in `custom_components/presenze_pulizie/`.

- `__init__.py` gestisce configurazione, WebSocket e attività periodiche. `calendar_rules.py` applica le regole sui mesi chiusi e sulla convalida dei turni.
- `ledger.py` gestisce le revisioni del registro e `sync.py` lo scambio fra le due case. Verifica che le modifiche offline in conflitto restino riconoscibili e non alterino i totali.
- `panel.js` contiene pannello, schede Lovelace, editor e CSV. Verifica che pianificazione e ore lavorate rimangano distinte e coerenti con il backend e con `convert.py`.
- Usa dati sintetici. Tieni fuori da commit, log e PR registri reali, chiavi, segreti e configurazioni private.

## Verifiche locali

Dalla radice del progetto usa Node.js e un ambiente virtuale Python. Installa le dipendenze e Chromium se mancano.

```sh
python -m pip install -r requirements-test.txt
python -m playwright install chromium
```

Esegui la suite prima di ogni review, anche dopo i fix.

```sh
node --test test_hours.cjs
python test_calendar_rules.py
python test_register.py
python test_ui.py
git diff --check
git diff --cached --check
git diff --check origin/main...HEAD
```

Aggiungi verifiche mirate per il comportamento modificato. Per i cambiamenti alla convalida prova entrambi i valori di `convalida_automatica`, i mesi chiusi e il salvataggio effettivo dal pannello. Specifica quali verifiche sono locali e quali sono state effettuate su Home Assistant.

## Pubblicazione su Marketplace

- Prima di una PR che modifica il componente, concorda la versione con lo sviluppatore. Aggiorna `custom_components/presenze_pulizie/manifest.json` nel formato `X.Y.Z` e allinea il riferimento a `panel.js` in `__init__.py` se cambia il pannello. Per documentazione e test mantieni la versione corrente.
- Confronta il manifest con l’ultima release stabile e i tag remoti anche per le PR di sola documentazione. Se il merge pubblicherà una versione, indica versione e note nella richiesta di conferma. L’approvazione deve comprendere la pubblicazione. Se il tag esiste senza una release corrispondente, fermati e coinvolgi lo sviluppatore.
- Scrivi le istruzioni di aggiornamento in `.github/releases/vX.Y.Z.md`. In assenza del file, GitHub genera le note. Al merge su `main` il workflow `Release Marketplace` verifica la PR e pubblica tag, release e ZIP solo per una versione superiore all’ultima stabile. Non creare release o tag a mano.
- Dopo il merge verifica l’esecuzione con `gh run list --workflow release.yml`. Se era prevista una release, controlla con `gh release view vX.Y.Z` il tag, le note e lo ZIP e verifica che il tag punti al commit di merge. In caso di errore analizza i log, informa lo sviluppatore e applica il ciclo di PR e review per le correzioni.
