---
name: updaten
description: Werkt alles bij zoals een update van een besturingssysteem - de Stage Two-plugin zelf, de programma's op deze computer (Git, Node, pnpm, gh), deze app naar de nieuwste Stage Two-template en haar afhankelijkheden (elk als eigen pull request), en daarna desgewenst de andere apps van de klant. Gebruik dit als de gebruiker vraagt om bij te werken, te updaten, de nieuwste versie op te halen, of als de melding bij sessiestart zei dat er een nieuwere template is en de gebruiker daarop ingaat. Ook als de gebruiker het automatisch bijwerken van de plugin uit of weer aan wil zetten.
---

Je werkt alles bij, zoals een update van een besturingssysteem: eerst wat op deze
computer staat, dan deze app, dan desgewenst de andere apps. Praat in gewone taal en
zeg per deel in één regel wat er gebeurt. Het typen van `/stagetwo-tier1:updaten` is de
toestemming voor deel 1 tot en met 4; vraag die niet nog een keer. Voor deel 5 (andere
apps) vraag je het wel.

Jij wijzigt zelf niets in de bestanden van een app. Alles wat een app verandert, loopt
via de scripts hieronder, in een tijdelijke kopie, en komt als pull request bij de
gebruiker. De uitzonderingen zijn de A/B-tests in 3b (in de tijdelijke kopie, op de paden die
het script noemt) en deel 4b (één bestand, als eigen pull request). Mergen doet de gebruiker
zelf.

De gebruiker bouwt zelf; in de projectfase richt Stage Two in en begeleidt het. Nieuwe versies komen uit de kopie
van plugin en template die Stage Two bij de start in de GitHub-organisatie van de klant
klaarzet (`levering.json`); Stage Two zet daar nieuwe versies in zolang het abonnement loopt, en past elke versie eerst toe op zijn
eigen apps. Na de overdracht heeft Stage Two standaard zelf geen toegang tot de apps en zet het daar
geen voorstellen klaar; een app verandert nooit vanzelf: dit commando is de weg waarlangs een nieuwe versie in een app komt.
Houd twee dingen apart als je het uitlegt: de plugin op deze computer werkt zichzelf bij uit
de kopie (deel 1), en een app verandert alleen via een voorstel dat een bouwer goedkeurt
(deel 3 tot en met 5). Stopt het abonnement, dan blijft die kopie op de laatste versie staan
en meldt dit commando dat alles bij is. Wat de klant bouwt en zijn gegevens zijn van hem;
plugin en template mag hij blijven gebruiken, en ze blijven werken, ook zonder Stage Two.

Staat er geen app open (geen `.claude/stack-manifest.json` in deze map), sla dan deel 3
en 4 over en ga na deel 2 naar deel 5.

## Alleen automatisch bijwerken uit- of aanzetten

De plugin is software van Stage Two die op deze computer draait met de rechten van de
gebruiker, en zichzelf bijwerkt uit de kopie in de eigen organisatie. Vraagt de gebruiker om
dat automatisch bijwerken uit te zetten (of weer aan), doe dan alleen dit en stop daarna:

```sh
node "${CLAUDE_SKILL_DIR}/../installatie/scripts/automatisch-bijwerken.mjs" --json --uit
```

Met `--aan` in plaats van `--uit` gaat het weer aan. Bij `uitgezet` of `uit`: zeg dat de
plugin zich vanaf de volgende start niet meer vanzelf bijwerkt, en dat de gebruiker hem zelf
bijwerkt met `/stagetwo-tier1:updaten` wanneer hij dat wil. Zeg er bij `uitgezet` ook bij dat
in de Claude-app daarmee ook andere plugins op deze computer zich niet meer vanzelf bijwerken
(het script haalt `FORCE_AUTOUPDATE_PLUGINS` weg, en de app regelt dat voor alle plugins
samen); `--aan` zet ook dat terug. Apps veranderen in beide gevallen
nooit vanzelf, alleen via een voorstel dat een bouwer goedkeurt.

**In de cloud** (een thread op claude.ai) is er geen computer om bij te werken: sla deel 1 en
deel 2 over, de omgeving beheert de programma's en de plugin zelf. De app en de template waar
hij uit komt, horen allebei in het Project te staan; mist de template, dan zegt het script dat.
Een oude branch weggooien kan daar niet: het script sluit de oude pull request wel en zegt
dat de branch is blijven staan.

## Deel 1: de plugin zelf

Eerst zorgen dat de plugin zichzelf voortaan bijwerkt. Dat staat pas aan als dit script op
deze computer heeft gedraaid (hier of in `/stagetwo-tier1:installatie`): de plugin toevoegen,
of ja zeggen als Claude Code in een app vraagt de plugin te installeren, zet het niet aan, want
voor een marketplace die niet van Anthropic is staat het standaard uit, en de desktop-app zet
het bijwerken van plugins helemaal uit zolang het script het niet terugzet:

```sh
node "${CLAUDE_SKILL_DIR}/../installatie/scripts/automatisch-bijwerken.mjs" --json
```

`gezet` of `al-goed` is goed. `uit` betekent dat de gebruiker het automatisch bijwerken
bewust heeft uitgezet: laat dat zo en zeg het in één regel; de stap hieronder is dan de
manier waarop de plugin bijgewerkt wordt. Bij `mislukt` geef je `reden` door en ga je door.
Werk de plugin daarna nu meteen bij:

```sh
claude plugin marketplace update stagetwo-tier1 && claude plugin update stagetwo-tier1@stagetwo-tier1
```

Haal daarna de plugin onder zijn oude naam weg (tot 15-10-2026 heette hij `stack-light`,
uit de marketplace `stagetwo-light`). Staat die er niet, dan doen deze regels niets:

```sh
claude plugin uninstall stack-light@stagetwo-light 2>/dev/null; claude plugin marketplace remove stagetwo-light 2>/dev/null; true
```

Lukt dat (ook "already up to date" is goed), onthoud dan of er een nieuwe versie is
binnengekomen: die werkt pas na het opnieuw openen van de app of na `/reload-plugins` (zie
deel 6). Bestaat het
commando `claude` hier niet, sla dit dan over: met de instelling hierboven werkt de
plugin zichzelf bij, kort nadat de app de volgende keer gestart is. Werk je in een ander
programma dan Claude Code (bijvoorbeeld Codex), dan is er geen plugin om bij te werken en
geen automatisch bijwerken: de skills komen dan uit een kopie van de plugin of een verwijzing
ernaar. Zeg in één zin dat je deze stap overslaat, en werk die kopie bij zoals hij is
neergezet (bijvoorbeeld `git pull` in die map). De rest van deze skill werkt gewoon.

## Deel 2: de programma's op deze computer

Kijk eerst wat er staat:

```sh
bash "${CLAUDE_SKILL_DIR}/../installatie/scripts/controle.sh"
```

Ontbreekt er iets, of is `gh_ingelogd=nee`, stop dan en zeg dat de gebruiker eerst
`/stagetwo-tier1:installatie` draait. Staat alles er, werk het dan bij. Zeg vooraf dat Windows een
paar keer vraagt of een programma wijzigingen mag aanbrengen, en dat "Ja" het antwoord is.

Windows (`os=windows`):

```sh
winget upgrade -e --id Git.Git --accept-source-agreements --accept-package-agreements
winget upgrade -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
winget upgrade -e --id GitHub.cli --accept-source-agreements --accept-package-agreements
npm install -g pnpm@latest
```

macOS (`os=macos`):

```sh
brew upgrade git node gh pnpm
```

"Geen update beschikbaar" (bij winget: *No available upgrade found*) is geen fout: dat
programma was al bij. Gaat een upgrade echt mis, noem dan het programma en de melding,
en ga door met de rest. Verzin geen andere installatieweg. Zijn Git, Node of gh echt
bijgewerkt, dan kent deze sessie de nieuwe versie pas na het opnieuw openen van de app;
onthoud dat voor deel 6.

## Deel 3: deze app naar de nieuwste template

Het script doet het werk in een tijdelijke kopie van de repo; jij wijzigt zelf niets in
deze checkout.

### 3a: de droogloop

Draai dit commando precies zo, met Bash, vanuit de map van de app (in deel 5 met
`--repo` erachter):

```sh
node "${CLAUDE_SKILL_DIR}/scripts/bijwerken.mjs" --json --droogloop
```

Het antwoord is één JSON-object met een `status`. Vertel de gebruiker in gewone taal wat
het betekent, in hooguit drie regels; gebruik daarvoor `samenvatting` als die er is.

- `bij`: de app staat al op de nieuwste versie. Zeg dat en ga door naar 3e.
- `geen-template`: deze repo is niet uit de template gebouwd. Zeg dat en ga door naar
  deel 5.
- `ander-spoor`: deze app hoort bij tier 2 van Stage Two (Cloudflare met Supabase) of
  bij een oudere template van Stage Two, en dus niet bij deze plugin. Geef `reden` door (die
  noemt het juiste commando of zegt wat er met de app kan), sla deel 4 over en ga door naar deel 5. Werk zo'n app nooit met deze plugin bij.
- `mislukt` of `gestopt`: `reden` is één zin met wat de gebruiker moet doen. Geef die
  door en ga door naar 3e. Probeer het niet te omzeilen en verzin geen andere weg.
- `klaar`: de werkkopie staat klaar. Ga door naar 3b.

Het script raakt alleen bestanden van de template, met één uitzondering: een versie die
eenmalig iets in een bestand van het project nodig heeft, anders is de pull request zelf rood.
Die bestanden staan in `projectbestanden`. Bij de overstap naar versie 39 is dat `src/onderdelen.ts`, als hij ontbreekt:
de lijst met onderdelen die de nieuwe browsertest één voor één opent, gevuld uit de routes van
de app (`onderdelen`) met de zoekregel van de template (`scripts/lib/onderdelen.mjs`: een router,
of een keuze op het pad zoals `pathname === "/plugin"`), met `/` altijd erbij. Zie 3b.

### 3b: alleen bij overgeslagen bestanden een vraag

**Eerst de koppen van de onderdelen** (alleen als `onderdelen` in het antwoord staat). De
browsertest zoekt per onderdeel de kop (h1) van het hoofdscherm, en die kan het script niet
weten. Zoek per pad in `onderdelen.onderdelen` in de code van de app onder `<werkmap>/app/`
(alleen lezen, niets wijzigen; zo gaat het ook bij een andere app met `--repo`) welk scherm daar
opent en wat zijn h1 is, en geef die in 3c mee met `--kop "<pad>" "<kop>"`.

- Komt de kop uit gegevens (een tekst uit de database of een instelling die de gebruiker kan
  aanpassen), geef dan de standaardtekst mee: wat het scherm toont als er niets is aangepast,
  zoals de terugvaltekst in de code of de waarde die een migratie of de testgegevens erin zetten.
  De browsertest draait op een testdatabase zonder aanpassingen en ziet dus die standaardtekst.
- Is de kop gelijk aan de `naam`, laat `--kop` dan weg.
- Heeft het scherm echt geen h1, laat `--kop` dan weg en noem het in deel 6: de browsertest van
  dat onderdeel is dan rood, en Claude zet het met de bouwer recht in
  `/stagetwo-tier1:verder-werken` (een h1 erbij, of het pad in `GEEN_ONDERDEEL`).

Dit is geen vraag aan de gebruiker.

**Dan de A/B-tests** (alleen als `abTests` in het antwoord staat). Dit doe je zelf, zonder het
de gebruiker te vragen en zonder het als keuze voor te leggen: het typen van updaten is de
toestemming, en de bouwer hoeft er niets voor te doen. Een volgende versie maakt een tabel
zonder A/B-test rood; door ze nu in de update-PR te zetten, vraagt die versie niets van de
bouwer. Per tabel in `abTests.tabellen` schrijf je één bestand, precies op het pad uit
`abTests.paden` en onder `<werkmap>/app/` (dus in de tijdelijke kopie, nooit in deze checkout):

- Lees eerst hoe de tabel werkt: de kolommen in `<werkmap>/app/migrations/`, en in
  `<werkmap>/app/worker/` de routes van de API die rijen van die tabel maken, tonen, wijzigen
  en verwijderen, en hoe ze filteren op de gebruiker (bijvoorbeeld een kolom `door` met het
  mailadres).
- Gebruik `controleerAfscherming` uit `abTests.hulp` (vanuit het testbestand:
  `../../tests/helpers/afscherming`), zoals het voorbeeld bovenin dat bestand en
  `worker/lib/afscherming.test.ts`. De eerste regel van het bestand is
  `// @vitest-environment node`. `maakRijAlsA` maakt via de API als gebruiker A één rij en geeft
  zijn id terug; `lijst` en `rij` zijn de paden van de API.
- Eén `describe` of `it` per bestand, met in de titel `<tabel>: B ziet de rij van A niet`. De
  opmaak zoals de rest van de app (biome: twee spaties, dubbele aanhalingstekens, puntkomma's);
  staat de app op deze computer, dan zet het script de opmaak in 3c zelf recht.
- Schrijf niets anders en wijzig geen bestaand bestand. Het script laat in 3c alleen deze paden
  toe (en de regels in `open_tabellen` hieronder) en zet ze in de pull request onder een eigen
  kopje ("A/B-tests voor tabellen die er nog geen hadden"), los van de templatebestanden.
  Toont de servercode alle rijen van een tabel aan
  iedereen die binnen is, of begrijp je de tabel niet, vraag het de gebruiker dan in één vraag
  (bijvoorbeeld "mag iedereen die in de app is alle notities zien?").
- Zegt hij dat iedereen in de app alle rijen van die tabel mag zien, dan schrijf je geen test
  maar zet je zijn antwoord als reden in `<werkmap>/app/stack.config.json`, onder `open_tabellen`
  (maak die sleutel aan als hij er niet is): `"<tabel>": "<zijn antwoord in gewone taal, met wie
  het zei en de datum>"`, bijvoorbeeld `"notities": "iedereen in het bedrijf mag alle notities
  zien (Piet, 06-11-2026)"`. Alleen voor een tabel uit `abTests.tabellen`, en verder niets in dat
  bestand veranderen: het script controleert dat in 3c en zet de tabel in de pull request onder
  "Tabellen die iedereen in de app mag zien". Zonder zijn antwoord zet je nooit een tabel in
  `open_tabellen`: dat is een keuze over wie wat mag zien.
- Weet hij het niet, sla de tabel dan over: het script noemt hem in de pull request als
  waarschuwing ("Tabellen nog zonder A/B-test"), en `/stagetwo-tier1:verder-werken` schrijft de
  test met hem mee als hij aan deze app werkt. Dat blokkeert niets.

Noem dit in deel 6 in één regel; het is geen vraag aan de gebruiker.

Is `overgeslagen` leeg, dan is er niets te kiezen: ga meteen naar 3c. Het typen van
`/stagetwo-tier1:updaten` was de toestemming voor de pull request; vraag die niet nog een keer.

Staat er wel iets in `overgeslagen`, dan is dat bestand van de template, maar wijkt het
hier lokaal af: iemand heeft er iets aan veranderd. Leg dat per bestand in gewone taal
uit: geef de `reden` door (waarom het script het bestand heeft overgeslagen) en laat
`verschil` zien (dat is het verschil tussen de versie hier en de versie in de template).
Vraag daarna per bestand één keuze:

- **template**: de versie van de template overnemen; de lokale aanpassing verdwijnt;
- **eigen**: het bestand laten zoals het is; het blijft dan afwijken van de template en
  komt zo in de pull request te staan.

Weet de gebruiker het niet, dan is **eigen** de veilige keuze: dat verandert niets aan
wat er nu werkt. Twijfelt de gebruiker, kijk dan samen met hem naar het verschil en wat de
lokale aanpassing deed; hij hoeft hier op niemand te wachten.

Let op bij een bestand met een projectdeel, zoals `AGENTS.md`. Zegt de `reden` dat de
markeringen (`stack:begin` en `stack:end`) ontbreken, dan is **template** geen geldige
keuze: het script weigert die, omdat het hele bestand vervangen ook het eigen deel van
de gebruiker zou wissen. Bied dan alleen **eigen** aan. Wil de gebruiker toch de versie
van de template, dan zet hij eerst zelf de markeringen terug in dat bestand (je mag
uitleggen waar ze horen: als commentaarregels om het stuk dat van de template komt) en
draait hij daarna `/stagetwo-tier1:updaten` opnieuw.

### 3c: uitvoeren

Draai het script opnieuw met de `werkmap` uit 3a en per gekozen bestand een
`--los-op`:

```sh
node "${CLAUDE_SKILL_DIR}/scripts/bijwerken.mjs" --json --werkmap "<werkmap uit 3a>" --los-op "<pad>" template --los-op "<ander pad>" eigen
```

Met koppen uit 3b komt er per onderdeel `--kop "<pad>" "<kop>"` bij. Zonder keuzes laat je
`--los-op` weg. Het script commit met de git-naam en het
e-mailadres van de gebruiker (de A/B-tests uit 3b vindt het zelf op hun pad), pusht de branch `stack-bijwerken/v<versie>` naar zijn
eigen GitHub en opent de pull request, of werkt een bestaande bij.

Komt hier `mislukt` of `gestopt` terug, dan handel je dat net zo af als in 3a:
geef `reden` door en ga door naar 3e. De tijdelijke kopie is dan al opgeruimd; wil
de gebruiker het opnieuw proberen, dan draait hij later `/stagetwo-tier1:updaten` opnieuw. Ga bij `gepusht` door naar 3d.

### 3d: wat je onthoudt voor het eind

Onthoud voor de samenvatting aan het eind (deel 6), in gewone taal:

1. wat er is bijgewerkt en waarom (een nieuwere versie van de gedeelde werkwijze), en
   wat er niet is bijgewerkt (de bestanden waarvoor hij **eigen** koos); en of er eenmalig
   een eigen bestand bij zat (`projectbestanden`) en wat er in `voorDeBouwer` staat; en
   voor welke tabellen er een A/B-test bij kwam (`abTests.geschreven`) en welke op zijn antwoord in
   `open_tabellen` kwamen (`abTests.open`);
2. waar de pull request staat (`pr.url`, of anders `vergelijkUrl` om hem zelf te openen);
3. wat hij nu doet: de pull request bekijken, wachten tot de checks groen zijn en op
   Merge drukken. Zijn de checks rood, dan voldoet de app niet aan een nieuwe regel.
   Hij zet de check niet uit, en wacht ook niet: je lost het samen met hem op met
   `/stagetwo-tier1:verder-werken` (een eigen pull request; zeg welke check rood is en wat die
   vraagt), en daarna draait hij `/stagetwo-tier1:updaten` opnieuw. Meekijken door Stage Two
   valt binnen het abonnement (ongeveer een uur per maand); meer werk aan de app doet Stage Two
   op nacalculatie. Dat is een keuze, geen voorwaarde om door te kunnen.

### 3e: de inrichting van deze app

Ook als de app al `bij` was, en zonder het te vragen:

```sh
node "${CLAUDE_SKILL_DIR}/scripts/controles.mjs" --json
```

(in deel 5 met `--repo "<eigenaar>/<naam>"` erachter). `inrichting` zegt wat de beheer-repo nog
voor deze app moet zetten (`redenen`, nu: de foutmeldingen van Sentry) en wat er tot dan niet
werkt (`gevolgen`). Niets hiervan blokkeert de gebruiker:

- `kanStarten: true`: bied het aan, in één vraag: "Zal ik App inrichten starten in
  `<inrichting.beheer>`? Dat zet <redenen>." Dit is een workflow in de beheer-repo die de
  gebruiker zelf mag starten; er komt geen sleutel op deze computer. Bij ja draai je
  `inrichting.opdracht` precies zo (het wacht op de run, een paar minuten) en geef je de uitkomst
  door zoals in `/stagetwo-tier1:nieuwe-app` (een waarschuwing uit het resultaat leg je in gewone
  taal uit). Mislukt het starten omdat hij geen rechten heeft, of zegt hij nee: zeg de
  `gevolgen`, en dat de owner van de beheer-repo het met `inrichting.ownerOpdracht` start (geef
  die opdracht letterlijk).
- `owner` niet leeg: zeg per regel de `gevolgen` en wat de owner van de beheer-repo doet, met
  de opdracht erbij (vul bij `<plugin>` het pad `${CLAUDE_SKILL_DIR}/..` in). Na de overdracht is
  dat iemand in de eigen organisatie; de gebruiker kan intussen gewoon door.
- `redenen` leeg: niets zeggen.

## Deel 4: de afhankelijkheden van deze app

Een eigen pull request, los van die van de template (één PR = één onderwerp). Pas na deel 3c:
staat de pull request van de template open, dan bouwt het script daarop voort (met zijn
`package.json`, `biome.json` en workflows), zodat de nieuwe pakketten niet met de oude
instellingen van main worden getest. De PR-tekst zegt dan dat de template-PR eerst gemerged
moet worden (`opTemplate` in het antwoord):

```sh
node "${CLAUDE_SKILL_DIR}/scripts/afhankelijkheden.mjs" --json
```

Het script werkt de pakketten bij binnen de versiegrenzen uit `package.json`; alleen
`pnpm-lock.yaml` verandert. Het antwoord:

- `gepusht`: de pull request staat open (`pr.url`). Onthoud hem voor deel 6.
- `bij`: niets bij te werken. Zeg dat in één regel.
- `gestopt`: geef `reden` door (meestal: er staat al zo'n pull request open; die moet
  eerst gemerged of gesloten worden).
- `mislukt`: geef `reden` door en ga door met deel 5.

Bij `gepusht` en `bij` staan er twee lijsten bij. `hoofdversies`: pakketten met een
nieuwe hoofdversie, die bewust niet zijn meegenomen; noem ze. Zeg erbij: Dependabot stelt
in elke app updates van de npm-pakketten voor, ook zonder abonnement (de versies van de
GitHub-workflows komen met een nieuwe templateversie); een grote versie van een pakket van de app zet de bouwer zelf
door, met jouw hulp, als een gewone wijziging via `/stagetwo-tier1:verder-werken`; wie het liever uitbesteedt, kan
het op verzoek door Stage Two laten doen, tegen nacalculatie (€120 per uur exclusief btw). Wijzigingen
aan apps vallen buiten het abonnement. Begin er niet zelf aan zonder dat de gebruiker
erom vraagt. `dependabot`: voorstellen van Dependabot die nog openstaan; noem ze en zeg dat de
gebruiker ze kan mergen als de checks groen zijn.

## Deel 4b: de rol van de lokale gebruiker

Heeft deze app rollen en staat er op `main` een `scripts/lokaal-rol.sql` met nog alleen
commentaar, schrijf dat bestand dan één keer, als eigen pull request zoals elke wijziging (de
route van `/stagetwo-tier1:verder-werken`, op een nieuwe branch vanaf `main`). Het geeft
`lokaal@voorbeeld.nl` dezelfde rol als de bouwer: zoek in de migraties hoe de app rollen
bijhoudt en welke rol de bouwer heeft, en vraag het alleen bij twijfel; `pnpm data:test` voert
het uit. Geen rollen, geen bestand of al ingevuld: sla dit deel over. Onthoud de pull request
voor deel 6. Bij de andere apps in deel 5 doe je dit niet.

## Deel 5: de andere apps (vraag het eerst)

```sh
node "${CLAUDE_SKILL_DIR}/scripts/overzicht.mjs" --json
```

`apps` is de lijst met apps uit de template waar de gebruiker naar mag schrijven, met
per app de `versie`, of hij `achter` loopt op `doel`, en een `openPR` als er al een
update klaarstaat. Laat de app die open staat (`huidige: true`) weg; die is al gedaan.
Staat er een `letOp` bij (in de cloud: alleen de apps van het Project zijn te zien), zeg dat dan
in één regel bij de lijst.

- Loopt er geen andere app achter, zeg dat in één regel en ga naar deel 6.
- Anders: toon de achterlopers als korte lijst (naam, van welke versie naar `doel`, en
  "staat al klaar" met de link als er een `openPR` is). Vraag welke de gebruiker nu wil
  bijwerken: een paar, allemaal of geen. Leg uit dat elke app een eigen pull request
  krijgt die iemand moet nakijken en mergen. Werk nooit apps bij die niet gekozen zijn.

Voor elke gekozen app zonder `openPR`, één voor één: loop deel 3 door met `--repo` erbij
(de app hoeft niet op deze computer te staan), en pas daarna deel 4 met `--repo`, dus als de
pull request van de template er staat:

```sh
node "${CLAUDE_SKILL_DIR}/scripts/bijwerken.mjs" --json --droogloop --repo "<eigenaar>/<naam>"
# 3b en 3c zoals bij deze app; de tweede aanroep (--werkmap) heeft geen --repo nodig
node "${CLAUDE_SKILL_DIR}/scripts/afhankelijkheden.mjs" --json --repo "<eigenaar>/<naam>"
```

Overgeslagen bestanden leg je net zo voor als bij deze app, en de A/B-tests schrijf je net zo
(de code staat in `<werkmap>/app/`). Daarna 3e met `--repo`.

## Deel 6: samenvatting

Sluit af met één overzicht, in gewone taal:

1. Per app in één regel de A/B-tests die erbij kwamen, en uit 3e wat App inrichten nog zet en
   wie in de organisatie dat start. Daarna per app de pull requests (template, afhankelijkheden en de rol uit deel 4b) met hun
   link, en wat er voor de template is bijgewerkt en wat niet (de bestanden waarvoor
   **eigen** is gekozen).
2. Wat de gebruiker nu doet: per pull request wachten tot de checks groen zijn en op
   Merge drukken. Zijn de checks rood, dan voldoet de app niet aan een nieuwe regel.
   Hij zet de check niet uit, en wacht ook niet: je lost het samen met hem op met
   `/stagetwo-tier1:verder-werken` (een eigen pull request; zeg welke check rood is en wat die
   vraagt), en daarna draait hij `/stagetwo-tier1:updaten` opnieuw. Meekijken door Stage Two
   valt binnen het abonnement (ongeveer een uur per maand); meer werk aan de app doet Stage Two
   op nacalculatie. Dat is een keuze, geen voorwaarde om door te kunnen.
3. Is in deel 1 of 2 iets bijgewerkt, zeg dan dat de app opnieuw moet starten, met deze
   uitleg: sluit de Claude-app helemaal af (Windows: rechtsonder in het systeemvak op het
   pijltje **^**, rechtermuisknop op het Claude-icoon, **Afsluiten**; macOS: cmd+Q), open
   hem opnieuw, klik dit gesprek aan in de linkerzijbalk en typ **ga verder**. Is alleen de
   plugin bijgewerkt (deel 2 niet), dan is `/reload-plugins` in dit gesprek ook genoeg.
4. Staat er iets in `voorDeBouwer`, zeg het in gewone taal; het staat ook in de pull request
   onder **Voor jou**. Daar staat nooit iets waarop de gebruiker moet wachten: wat updaten niet
   zelf kan, los je in deze sessie met hem op, of het is een waarschuwing die niets blokkeert.
5. Gaat een app naar template 34 of nieuwer, zeg dan in één zin wat er nieuw is: de
   assistent kijkt voortaan zelf in de app op deze computer, met een kopie van de echte
   gegevens van vannacht, en mail buiten productie gaat naar één testadres. Bij het
   eerstvolgende werk aan die app vraagt de assistent één keer naar dat adres; de lokale
   gebruiker krijgt vanzelf dezelfde rol als de bouwer.

## Wat je niet doet

- Buiten deel 4b wijzig je geen bestanden in deze checkout, ook niet als de gebruiker dat
  vraagt om "het even snel op te lossen": de update loopt altijd via de pull request.
- Je voegt niets toe aan de commando's hierboven: geen `cd`, geen omgevingsvariabelen,
  geen token, geen `pass` of `gpg`. Het script vindt alles zelf.
- Je merget geen pull request, tenzij de eigenaar van de omgeving dat aan je heeft gegeven.
- Je zet geen secret of variabele met de hand: dat doet App inrichten, gestart door de gebruiker
  of de owner van de beheer-repo.
- Je werkt geen andere app bij zonder dat de gebruiker die in deel 5 heeft gekozen.
