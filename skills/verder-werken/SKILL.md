---
name: verder-werken
description: De vaste route voor een wijziging aan deze app - branch, bouwen, testen, pull request met preview-link. Ook bij een databasewijziging (migrations/) en servercode (worker/), en als de gebruiker zegt dat het goed is (dan gaat de pull request van concept naar klaar).
---

Deze route staat uitgeschreven in `docs/routes/verder-werken.md`. Lees dat bestand nu in
zijn geheel en loop de stappen in volgorde af.

Hier staat bewust geen kopie van de tekst. De route is voor elke agent dezelfde, en
`docs/routes/` is de enige plek waar hij staat, zodat er nooit twee versies zijn die
uit elkaar lopen. Deze skill is alleen de aansluiting voor Claude Code.

## Werk je niet in Claude Code?

Leest een ander programma deze skill (bijvoorbeeld Codex), dan gelden dezelfde stappen. Waar
hieronder gereedschap van Claude staat (het paneel, Claude in Chrome, een koppeling in
claude.ai), gebruik je wat je programma zelf heeft; `${CLAUDE_SKILL_DIR}` is de map van deze
skill. De bewaker van de plugin is een onderdeel van Claude Code en draait daar niet. Doe wat
hij anders bewaakt dan zelf: draai `pnpm check` voor elke push, open een pull request als
concept, push nooit naar `main` en niet met `--force`, en wijzig geen bestanden van de
template (die staan in `.claude/stack-manifest.json`). De Kwaliteitspoort op GitHub geldt voor
iedereen en blijft het vangnet.

## Start je boven de apps?

Bouwers starten vaak in de map waarin hun apps staan (de werkmap), niet in de map van één app.
De hook zegt dat dan bij de start in één regel ("je staat boven de apps van ..."). Dat is
gewoon een werkplek; stuur de gebruiker niet naar een andere map.

- **Welke app?** Vraag niet "waar werk je aan", maar leid de app af uit de vraag van de
  gebruiker (de naam, of wat de app doet: kijk zo nodig in `<app>/README.md` of
  `<app>/AGENTS.md`). Vraag alleen als het echt bij meer dan één app kan horen.
- **De route** staat dan in `<app>/docs/routes/verder-werken.md`. Lees die.
- **Alles draait in de map van de app**: `cd <app> && ...`, of `git -C <app>` en
  `pnpm --dir <app>`. Dat geldt voor branch, `pnpm check`, `pnpm data:test`, pushen,
  `gh pr create --draft` en de scripts van deze skill (`cd <app> && node "${CLAUDE_SKILL_DIR}/scripts/testmail.mjs"`).
  De bewaker van de plugin werkt ook vanuit de werkmap.
- **De preview** start per app: de configuratie heet zoals de map van de app. Staat die
  er nog niet in `.claude/launch.json` van de werkmap, draai dan eerst in de werkmap
  `node "${CLAUDE_SKILL_DIR}/../installatie/scripts/werkmap.mjs"` (zet ook de CLAUDE.md van de
  werkmap bij).
- **Meer apps in één sessie** kan: elke app zijn eigen branch en zijn eigen concept-PR.
  Zeg bij elke stap over welke app het gaat.


## Het ritme van een wijziging

Template-versie 24 en nieuwer; bij een oudere versie geldt wat in de route van de app staat:

- **Bij de start van een klus: lees stil het logboek mee.** Draai in de map van de app
  `node "${CLAUDE_SKILL_DIR}/scripts/logboek.mjs"`. Dat geeft de laatste regels van
  `docs/logboek.md` in de architectuur-repo van het bedrijf: wat er onlangs met de hand is
  ingesteld, welke besluiten vielen en wat andere onderdelen raakte. Gebruik het als
  achtergrond bij je werk; lees het niet voor en vat het niet samen voor de gebruiker, tenzij
  hij erom vraagt of er iets in staat dat zijn vraag direct raakt. Geen uitvoer betekent: er is
  (nog) geen logboek.

- **Een PR begint als concept** (`gh pr create --draft`), ook als er een migratie in zit. Dan
  draaien alleen de snelle checks en wordt de preview bijgewerkt. De hook van de plugin waarschuwt
  bij `gh pr create` zonder `--draft`. Push per afgerond stukje, niet per kleine wijziging, en
  draai vóór elke push `pnpm check`.
  **In de cloud** (een thread op claude.ai) werkt `gh pr` niet. Open de pull request daar met
  `gh api repos/<eigenaar>/<naam>/pulls -X POST -f title="..." -f head=<branch> -f base=main -F body=@<bestand> -F draft=true`,
  of met de GitHub-koppeling van de sessie (met `draft: true`). De hook waarschuwt ook daar bij
  een pull request die geen concept is.
- **Eerst schetsen?** (template 52 en nieuwer) Vraagt de gebruiker om het eerst alleen te zien
  ("eerst alleen het scherm", "alleen visueel", "laat eerst zien"), of gaat het om schermwerk
  waarvan de vorm nog niet vaststaat, volg dan "Eerst schetsen, dan bouwen" in de route; stel
  het in het tweede geval één keer voor. Je wijzigt dan alleen het scherm, de gebruiker kijkt
  mee in de preview op deze computer, en er komt nog geen pull request. Wat nog geen opslag
  heeft, staat zolang in de browser, met een opmerking `SCHETS:` in de code. In de schetsronde
  draai je `pnpm typecheck` en `pnpm lint`, niet `pnpm check`: er zijn nog geen tests. Zegt de
  gebruiker dat het goed is, dan bouw je elk schetsstuk echt en gaat het de gewone weg: een
  migratie eerst, de rest als één pull request. Er gaat nooit een `SCHETS:` live:
  `grep -rn "SCHETS:" src worker` vindt niets meer voordat de pull request op klaar gaat. Staat
  dat hoofdstuk nog niet in de route (een oudere template), dan geldt wat hier staat.
- **Kijk eerst zelf, lokaal, met echte gegevens** (template 34 en nieuwer). De preview in de
  Claude-app start de app op deze computer, zonder deur, als de vaste gebruiker
  `lokaal@voorbeeld.nl`. Bij de eerste start, en daarna eens per dag, laadt hij de testgegevens
  (`pnpm data:test`: een kopie van productie van vannacht, met de bestanden). Loop de wijziging
  daar na in een browser, voordat je de gebruiker vraagt te kijken. Draait Claude Code ergens
  anders (een terminal, een server, een ander scherm), volg dan `docs/routes/lokaal-kijken.md`
  en kijk met de browser die je daar hebt; is er geen browser, zeg dat in één zin en ga door
  naar de Cloudflare-preview. Ziet de lokale gebruiker
  niets, kijk dan eerst naar `scripts/lokaal-rol.sql` (hieronder).
- **De rol van de lokale gebruiker.** Heeft de app rollen en staat er in
  `scripts/lokaal-rol.sql` nog alleen commentaar, schrijf dat bestand dan één keer en laat het
  meegaan in de pull request van dit werk. Het geeft `lokaal@voorbeeld.nl` dezelfde rol als de
  bouwer: zoek in de migraties hoe de app rollen bijhoudt en welke rol de bouwer heeft, en vraag
  het alleen bij twijfel. `pnpm data:test` voert het uit na elke keer inladen; de gebruiker
  hoeft niemand een rol te geven.
- **De Cloudflare-preview is voor de gebruiker.** Geef hem één keer het vaste adres van de app
  (`actueel-...`, staat in de reactie van Preview uitrollen): daar logt hij met zijn eigen
  account in, en dat kan hij open laten staan. Wil je zelf in de Cloudflare-preview kijken en
  zie je het inlogscherm van Access, vraag de gebruiker dan één keer in te loggen in de browser
  waarmee jij kijkt (in de Claude-app het paneel of Claude in Chrome; in een ander programma de browser die
  het meelevert).
- **Een fout uit productie?** Kijk eerst in Sentry, via de koppeling Sentry in claude.ai. Staat
  die niet aan, zeg dan dat wie de Sentry-login van het bedrijf heeft (in de projectfase Stage
  Two, daarna de owner) hem in claude.ai aanzet onder Instellingen, Connectors, Sentry, en vraag
  de gebruiker intussen de foutmelding of een schermafbeelding. Heeft je programma geen
  koppeling met Sentry, vraag dan meteen om de foutmelding of een schermafbeelding.
- **Het testadres.** Draai één keer per app
  `node "${CLAUDE_SKILL_DIR}/scripts/testmail.mjs"`. Geeft dat `leeg`, vraag dan naar welk
  adres de testmails van deze app mogen (stel het adres van de gebruiker voor), zet het met
  `--zet "<adres>"` en laat het meegaan in de pull request van dit werk. Zonder testadres
  verstuurt de app buiten productie geen mail.
- **Zegt de gebruiker dat het goed is**, vul dan eerst zelf het kopje **Voor de architectuur**
  in de PR-tekst in (`gh pr edit <nummer> --body-file <bestand>`), zonder de gebruiker iets te
  vragen: haal het uit dit gesprek en de wijziging. Drie regels: wat er met de hand is ingesteld
  (wat en waar, bijvoorbeeld een geheim dat de owner zette of een instelling in een dashboard),
  of hier een besluit viel (welk, in één zin), en of dit een ander onderdeel of een andere app
  raakt (welk). Niets van toepassing: `nee`. Na de merge komt dit in het logboek. Zet de PR
  daarna op klaar (`gh pr ready`), wacht zelf op alle checks (`gh pr checks --watch`) en
  repareer wat rood is, net zo lang tot alles groen is. Vraag de gebruiker nooit wat hij met een rode check moet; leg alleen iets voor als een
  check om een besluit vraagt (zoals `guard:migrations`), met jouw advies.
  **In de cloud** gaan deze drie stappen zo: de PR-tekst bijwerken met
  `gh api repos/<eigenaar>/<naam>/pulls/<nummer> -X PATCH -F body=@<bestand>`; op klaar zetten
  met de GitHub-koppeling van de sessie (de pull request bijwerken met `draft: false`; lukt dat
  niet, vraag de gebruiker dan om op GitHub op **Ready for review** te klikken); en de checks
  volgen met `gh run list --branch <branch> --limit 10 --json name,status,conclusion,url`, net
  zo lang tot ze allemaal klaar zijn.

Wat verder bij deze route hoort, en wat de route zelf ook noemt:

- **Een nieuw onderdeel** (een eigen pad met een tegel op de startpagina) krijgt een regel in
  `src/onderdelen.ts` (`pad`, `naam` en zo nodig `kop`, de kop van het hoofdscherm). De
  browsertest `e2e/onderdelen.spec.ts` opent het dan vanzelf, en een unittest wordt rood als
  er een hoofdpad bij komt zonder regel in die lijst.
- **Raakt de wijziging de database** (een tabel, kolom of index), lees dan ook
  `docs/routes/databasewijziging.md` in zijn geheel en volg die stappen. Een migratie is
  een nieuw bestand in `migrations/`; de hook van de plugin herinnert je aan de route
  zodra je daar schrijft.
  - Elke nieuwe tabel krijgt een A/B-test met de gedeelde hulp uit
    `tests/helpers/afscherming.ts`: gebruiker A maakt een rij via de API, gebruiker B krijgt
    hem niet te zien, niet gewijzigd en niet verwijderd. Is de tabel bewust gedeeld (iedereen
    binnen ziet alles, zoals `items` in de template), dan staat hij met een reden in
    `open_tabellen` in `stack.config.json` en hoeft de test niet. De Kwaliteitspoort zoekt per
    tabel naar een van de twee.
  - Meldt `guard:tabellen-tests` een bestaande tabel zonder A/B-test (de update-PR noemde hem "nog zonder
    test"), schrijf die test dan mee in de pull request van dit werk, zonder dat de gebruiker
    erom vraagt, op dezelfde manier als voor een nieuwe tabel (in `worker/`). Begrijp je niet wie
    een rij mag maken of zien, vraag het de gebruiker in één vraag. Noem het in de PR-tekst.
- **Servercode** staat in `worker/` en gaat met de rest van de app mee bij de uitrol na de
  merge. Er is geen aparte stap om hem live te zetten. Zelf `wrangler deploy` of iets met
  `--remote` draaien kan en mag niet: op deze computer is geen Cloudflare-toegang.
- **Meekijken tijdens het bouwen** gaat in de Claude-app via de preview: die start de app
  op deze computer volgens `.claude/launch.json`, met een lokale database en nooit tegen
  productie; start daar geen dev-server in Bash. Buiten de Claude-app (een terminal, een server,
  een ander scherm) volg je `docs/routes/lokaal-kijken.md`. Opleveren blijft altijd de pull request met
  de Cloudflare-preview (de workflow Preview uitrollen zet de link in de PR).
