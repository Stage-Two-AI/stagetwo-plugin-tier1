#!/usr/bin/env node
/**
 * Het script achter /stagetwo-tier1:nieuwe-app: maakt een nieuwe app aan uit de openbare
 * lichte template van Stage Two (Stage-Two-AI/app-template-tier1), onder de organisatie
 * van de gebruiker, met zijn eigen login. Dit is het deel van het opzetrecept dat een
 * machine kan doen; het gesprek ervoor (wat moet de app doen, wie mag erbij) staat in
 * SKILL.md.
 *
 * Een light-app is één Cloudflare Worker met eigen servercode (worker/), een D1-database en
 * R2-bestanden, voor productie en voor de previews apart. Er valt over de database niets te
 * kiezen: elke app heeft ze allebei.
 *
 *   node nieuwe-app.mjs --json --droogloop --naam <naam> --eigenaar <org> \
 *        [--omschrijving "..."] [--organisatie "<bedrijfsnaam>"] [--testmail <adres>] [--map <map>]
 *       voorcontrole: staat alles klaar, bestaat de repo nog niet, waar landt hij, wie
 *       wordt reviewer (de bouwer zelf; start Stage Two hem, dan het bedrijfsaccount uit
 *       CODEOWNERS van de beheer-repo, nooit Stage Two). Maakt niets aan.
 *
 *   node nieuwe-app.mjs --json --doe-het ...dezelfde vlaggen...
 *       repo aanmaken uit de template, klonen, invullen, in wrangler.jsonc de Worker-naam
 *       en de namen van database en bestanden zetten (<naam> en <naam>-test), pakketten
 *       installeren, committen met de identiteit van de gebruiker, pushen, main beschermen.
 *       Daarbij wijst .claude/settings.json naar de plugin uit levering.json (de kopie in de
 *       org van de klant, zie lib/plugin-bron.mjs), en krijgt de app een LICENSE op naam van
 *       de organisatie (--organisatie, anders de naam van de org op GitHub); het gebruiksrecht
 *       van Stage Two blijft in LICENSE-STAGE-TWO staan.
 *       De id's van de databases blijven de nullen uit de template: die vult App inrichten
 *       met een pull request. Op de computer van de gebruiker komt bewust geen
 *       Cloudflare-toegang (GitHub blijft de enige poort).
 *
 *   node nieuwe-app.mjs --json --inrichten --naam <naam> --eigenaar <org> [--groepen a,b]
 *        [--publiek "/*"] [--dicht "/beheer,/beheer/*,/api/beheer/*"] [--beheer <repo>]
 *       kijkt eerst of de app in toegang.json van <org>/stagetwo-beheer-tier1 staat. Zo niet, dan
 *       opent het een pull request op stagetwo-beheer-tier1 die hem toevoegt met de gekozen groepen,
 *       en met de publieke paden als die zijn meegegeven (een openbare site: `--publiek "/*"` met
 *       onder `--dicht` wat achter de deur blijft); status `wacht-op-toegang`, wie in team
 *       toegangsbeheer zit merget hem, daarna opnieuw draaien. Staat hij erin, dan zet het de
 *       app-repo zo nodig bij de GitHub App van de beheer-repo, start het de workflow
 *       "App inrichten" in
 *       <org>/stagetwo-beheer-tier1, wacht tot hij klaar is en leest het resultaat uit het
 *       logboek. Zo komen de Worker, de deur, D1 en R2 erbij zonder dat er een
 *       Cloudflare-sleutel op deze computer staat.
 *
 * Elke uitkomst is één JSON-object op stdout met een `status`:
 *   klaar        (na --droogloop) alles staat klaar; zie `plan`
 *   gemaakt      (na --doe-het) de app staat op GitHub en op deze computer; zie `nogTeDoen`
 *   ingericht    (na --inrichten) Worker, deur, database en bestanden staan; zie `resultaat`
 *   wacht-op-toegang (na --inrichten) de app staat nog niet in toegang.json; zie `pr`
 *   geen-beheer  (na --inrichten) deze eigenaar heeft (nog) geen beheer-repo; in de projectfase koppelt Stage Two
 *   mislukt      een voorwaarde ontbreekt of een stap faalde; `reden` is één zin met één
 *                handeling. Was de repo al aangemaakt, dan staat hij in `repo`.
 *
 * Er komt geen token van Stage Two aan te pas: alles loopt via `gh` met de login van de
 * gebruiker. De map van de gebruiker wordt alleen aangevuld met één nieuwe submap.
 *
 * Hervatten: stopt `--doe-het` halverwege (netwerk, een pnpm-versiewissel op Windows),
 * dan maakt hetzelfde commando het af. Bestaat de repo al en is hij uit deze template
 * gemaakt, en is de map leeg of een kloon van die repo, dan gaat het script verder met
 * wat er nog ontbreekt: invullen, installeren, committen, pushen, main beschermen en de
 * omgevingen. Een assistent zet die dingen dus nooit met de hand.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LEVERING, STAGE_TWO } from "../../../lib/levering.mjs";
import { SETTINGS_PAD, kiesPluginBron, metPluginBron } from "../../../lib/plugin-bron.mjs";
import { geldigTestadres, zetTestadres } from "../../../lib/testmail.mjs";
import { ghAanwezig, ghIngelogd, git, inDeCloud, sh } from "../../../lib/repo.mjs";

/** De template uit levering.json (een abonnee), anders die van Stage Two; zie lib/levering.mjs. */
export const TEMPLATE = LEVERING.template;
export const STAGE_TWO_LOGIN = "StageTwoAI";
const HIER = dirname(fileURLToPath(import.meta.url));
const RULESET_PAD = join(HIER, "..", "ruleset.json");

// ---------------------------------------------------------------- argumenten

export function leesArgumenten(argv) {
  const uit = {
    json: false,
    droogloop: false,
    doeHet: false,
    inrichten: false,
    naam: null,
    eigenaar: null,
    omschrijving: null,
    organisatie: null,
    testmail: null,
    map: null,
    groepen: null,
    publiek: null,
    dicht: null,
    beheer: null,
  };
  const metWaarde = {
    "--naam": "naam",
    "--eigenaar": "eigenaar",
    "--omschrijving": "omschrijving",
    "--organisatie": "organisatie",
    "--map": "map",
    "--groepen": "groepen",
    "--testmail": "testmail",
    "--publiek": "publiek",
    "--dicht": "dicht",
    "--beheer": "beheer",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--json") uit.json = true;
    else if (a === "--droogloop") uit.droogloop = true;
    else if (a === "--doe-het") uit.doeHet = true;
    else if (a === "--inrichten") uit.inrichten = true;
    else if (a === "--database" || a.startsWith("--gedeeld-")) {
      // Uit de andere sporen. In light valt er niets te kiezen; liever een duidelijke zin
      // dan "onbekende optie".
      throw new Error(`${a} bestaat niet in tier 1: elke app heeft altijd een eigen D1-database en R2-bestanden`);
    } else if (a in metWaarde) {
      const waarde = argv[i + 1];
      if (waarde === undefined || waarde.startsWith("--")) throw new Error(`${a} vraagt een waarde`);
      uit[metWaarde[a]] = waarde;
      i += 1;
    } else throw new Error(`onbekende optie: ${a}`);
  }
  for (const veld of ["groepen", "publiek", "dicht"]) {
    if (uit[veld] !== null) uit[veld] = uit[veld].split(",").map((g) => g.trim()).filter(Boolean);
  }
  return uit;
}

/** Een repo-naam die overal werkt: kleine letters, cijfers en streepjes, 2 tot 60 tekens. */
export function geldigeNaam(naam) {
  return /^[a-z0-9][a-z0-9-]{0,58}[a-z0-9]$/.test(naam ?? "");
}

export function controleerArgumenten(arg) {
  if ([arg.droogloop, arg.doeHet, arg.inrichten].filter(Boolean).length !== 1) {
    return "geef precies één van --droogloop, --doe-het en --inrichten mee";
  }
  if (!geldigeNaam(arg.naam)) {
    return "de naam mag alleen kleine letters, cijfers en streepjes bevatten (bijvoorbeeld voorraad-app)";
  }
  if (!arg.eigenaar) return "geef met --eigenaar het GitHub-account of de organisatie mee waar de app komt";
  // De beheer-workflow accepteert hooguit 41 tekens: de namen van de Access-apps, de
  // preview-Worker en de testdatabase krijgen er nog een voor- of achtervoegsel bij.
  if (arg.naam.length > 41) return "de naam mag hooguit 41 tekens lang zijn";
  if (arg.groepen && !arg.groepen.every((g) => /^[a-z0-9][a-z0-9-]{0,40}$/.test(g))) {
    return "--groepen: namen van groepen uit toegang.json, met komma's (kleine letters, cijfers, streepjes)";
  }
  const padFout = controleerPaden(arg.publiek ?? [], arg.dicht ?? []);
  if (padFout) return padFout;
  if (arg.beheer !== null && arg.beheer !== undefined && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(arg.beheer)) {
    return "--beheer: de naam van de beheer-repo binnen de organisatie, zonder eigenaar (bijvoorbeeld stagetwo-beheer-tier1)";
  }
  if (arg.testmail !== null && arg.testmail !== undefined && !geldigTestadres(arg.testmail)) {
    return "--testmail: een gewoon mailadres waar de testmails van de app heen gaan (bijvoorbeeld test@bedrijf.nl)";
  }
  if (arg.organisatie !== null && arg.organisatie !== undefined && !geldigeOrganisatie(arg.organisatie)) {
    return "--organisatie: de naam van het bedrijf, op één regel en hooguit 100 tekens (bijvoorbeeld \"Richplant B.V.\")";
  }
  return null;
}

/** Een bedrijfsnaam voor de LICENSE: één regel, 2 tot 100 tekens, geen markeringen. */
export function geldigeOrganisatie(naam) {
  const n = String(naam ?? "").trim();
  return n.length >= 2 && n.length <= 100 && !/[\r\n<>]/.test(n);
}

/** Een pad voor toegang.json: begint met /, hooguit één * aan het eind, en "/*" in plaats van "/". */
function geldigPad(pad) {
  return /^\/[A-Za-z0-9._~\-/]*\*?$/.test(pad) && !pad.slice(0, -1).includes("*") && pad !== "/";
}

/**
 * Dezelfde regels als de beheer-repo (beheer/lib/toegang.mjs), zodat de pull request op
 * toegang.json niet pas daar rood wordt: geldige paden, "/*" alleen, en `dicht` alleen naast
 * publiek "/*" (anders is alles al dicht).
 */
export function controleerPaden(publiek, dicht) {
  if ([...publiek, ...dicht].some((p) => !geldigPad(p))) {
    return '--publiek en --dicht: paden die met / beginnen, met hooguit een * aan het eind ("/*" voor de hele site), met komma\'s';
  }
  if (publiek.includes("/*") && publiek.length > 1) return '--publiek: "/*" is de hele site; noem er geen andere paden naast';
  if (dicht.length > 0 && !publiek.includes("/*")) {
    return '--dicht hoort alleen bij --publiek "/*": zonder dat is alles al dicht';
  }
  return null;
}

// ---------------------------------------------------------------- zuivere stappen

/** De org van Stage Two zelf: daar zijn de apps van Stage Two, en daar hoort StageTwoAI in CODEOWNERS. */
export const STAGE_TWO_ORG = STAGE_TWO.plugin.split("/")[0];
const isStageTwoLogin = (login) => String(login ?? "").toLowerCase() === STAGE_TWO_LOGIN.toLowerCase();

/**
 * De logins in CODEOWNERS-teksten, in volgorde, zonder teams (`@org/team`), zonder Stage Two
 * en zonder dubbele. Commentaarregels tellen niet mee.
 */
export function eigenarenUitCodeowners(teksten) {
  const uit = [];
  for (const tekst of teksten) {
    for (const regel of String(tekst ?? "").split("\n")) {
      if (regel.trim().startsWith("#")) continue;
      for (const [, login] of regel.matchAll(/(?:^|\s)@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))(?=\s|$)/g)) {
        if (!isStageTwoLogin(login) && !uit.some((l) => l.toLowerCase() === login.toLowerCase())) uit.push(login);
      }
    }
  }
  return uit;
}

/**
 * Wie wordt de reviewer in CODEOWNERS? De bouwer zelf: hij merget zijn eigen pull requests op
 * groene checks, en Stage Two wil geen melding bij elke PR van elke klant-app. Toegang en
 * sleutels bewaakt de eigenaar in stagetwo-beheer-tier1, niet hier.
 *
 * Stage Two (StageTwoAI) komt nooit in CODEOWNERS van een klant-app: na de overdracht houdt
 * Stage Two standaard geen toegang, en CODEOWNERS gaat altijd naar de klant. Start Stage Two de app in de projectfase, dan wordt het
 * bedrijfsaccount de reviewer: de eigenaar naast Stage Two in CODEOWNERS van de beheer-repo
 * (`beheerCodeowners`, de teksten van die bestanden). toegang.json noemt alleen e-mailadressen,
 * geen GitHub-logins, dus daar valt geen bouwer uit te halen. Alleen in de org van Stage Two
 * zelf (of het eigen account StageTwoAI) blijft StageTwoAI de reviewer.
 *
 * Uitkomst: { reviewer } of { fout } (één zin, wat er moet gebeuren).
 */
export function kiesReviewer({ login, eigenaar = null, beheerCodeowners = [] }) {
  if (!isStageTwoLogin(login)) return { reviewer: login };
  const eigen = eigenaar === null || String(eigenaar).toLowerCase() === STAGE_TWO_ORG.toLowerCase() || isStageTwoLogin(eigenaar);
  if (eigen) return { reviewer: login };
  const [bedrijfsaccount] = eigenarenUitCodeowners(beheerCodeowners);
  if (bedrijfsaccount) return { reviewer: bedrijfsaccount };
  return {
    fout:
      `Stage Two (${STAGE_TWO_LOGIN}) komt niet in CODEOWNERS van een app van ${eigenaar}, en in CODEOWNERS van de beheer-repo staat geen ander account; ` +
      `zet het bedrijfsaccount daar eerst in, of laat een bouwer van ${eigenaar} de app starten met zijn eigen account`,
  };
}

/** De CODEOWNERS-teksten van de beheer-repo's van `eigenaar` (root, .github/ en docs/); wat ontbreekt telt niet. */
function beheerCodeownersTeksten(eigenaar, gekozen = null) {
  const repos = gekozen ? [`${eigenaar}/${gekozen}`] : lichteBeheerRepos(eigenaar);
  const teksten = [];
  for (const repo of repos) {
    for (const pad of ["CODEOWNERS", ".github/CODEOWNERS", "docs/CODEOWNERS"]) {
      try {
        const bestand = ghJson([`repos/${repo}/contents/${pad}`]);
        teksten.push(Buffer.from(bestand.content, "base64").toString("utf8"));
      } catch {
        // dit pad bestaat niet in deze repo
      }
    }
  }
  return teksten;
}

/** De "Vervang dit"-aanwijzingen weg, de projectnaam en omschrijving erin. */
export function vulIn(map, { naam, omschrijving, reviewer }) {
  for (const bestand of ["README.md", "AGENTS.md"]) {
    const pad = join(map, bestand);
    if (!existsSync(pad)) throw new Error(`${bestand} ontbreekt na het klonen; de template is niet goed overgenomen`);
    let tekst = readFileSync(pad, "utf8");
    tekst = tekst.replace(/<!--\s*Vervang[\s\S]*?-->\n*/g, "");
    tekst = tekst.replaceAll("<projectnaam>", naam);
    if (omschrijving) {
      tekst = tekst.replace("<!-- Wat deze app doet, in één zin, vanuit de gebruiker geschreven. -->", omschrijving);
    }
    writeFileSync(pad, tekst);
  }
  const codeowners = join(map, ".github", "CODEOWNERS");
  if (existsSync(codeowners)) {
    writeFileSync(codeowners, readFileSync(codeowners, "utf8").replaceAll(`@${STAGE_TWO_LOGIN}`, `@${reviewer}`));
  }
  // De naam in het tabblad en op het beginscherm (de app is installeerbaar sinds templateversie 27).
  for (const bestand of ["index.html", "public/manifest.webmanifest"]) {
    const pad = join(map, bestand);
    if (existsSync(pad)) writeFileSync(pad, readFileSync(pad, "utf8").replaceAll("Stack Template", naam));
  }
  for (const bestand of ["README.md", "AGENTS.md"]) {
    if (readFileSync(join(map, bestand), "utf8").includes("<projectnaam>")) {
      throw new Error(`de projectnaam is niet overal ingevuld in ${bestand}`);
    }
  }
}

/**
 * Haalt de paden uit `nietMeenemen` van het manifest weg: wat alleen in de template zelf
 * hoort (zoals de workflow die de template tagt).
 * Patronen: `map/**` (de hele map) of een pad met `*` in het laatste deel.
 */
export function verwijderNietMeenemen(map) {
  const manifestPad = join(map, ".claude", "stack-manifest.json");
  if (!existsSync(manifestPad)) return [];
  const patronen = JSON.parse(readFileSync(manifestPad, "utf8")).nietMeenemen ?? [];
  const weg = [];
  for (const patroon of patronen) {
    if (typeof patroon !== "string" || patroon.includes("..") || patroon.startsWith("/")) continue;
    if (patroon.endsWith("/**")) {
      const dir = patroon.slice(0, -3);
      if (existsSync(join(map, dir))) {
        rmSync(join(map, dir), { recursive: true, force: true });
        weg.push(patroon);
      }
      continue;
    }
    const map2 = dirname(patroon) === "." ? "" : dirname(patroon);
    const naam = patroon.slice(map2 ? map2.length + 1 : 0);
    if (!naam.includes("*")) {
      if (existsSync(join(map, patroon))) {
        rmSync(join(map, patroon), { recursive: true, force: true });
        weg.push(patroon);
      }
      continue;
    }
    const delen = naam.split("*").map((d) => d.replace(/[.+?^$()|[\]{}\\]/g, "\\$&"));
    const regex = new RegExp(`^${delen.join("[^/]*")}$`);
    if (!existsSync(join(map, map2))) continue;
    for (const bestand of readdirSync(join(map, map2))) {
      if (regex.test(bestand)) {
        rmSync(join(map, map2, bestand), { recursive: true, force: true });
        weg.push(map2 ? `${map2}/${bestand}` : bestand);
      }
    }
  }
  return weg;
}

/**
 * Zet in wrangler.jsonc de namen van deze app: de Worker-naam (bovenaan) wordt de appnaam,
 * en `database_name` en `bucket_name` worden `<naam>` voor productie en `<naam>-test` in
 * `env.preview`. De template draagt de namen van zijn eigen proef-Worker; zonder deze stap
 * zou de nieuwe app over die Worker en zijn opslag heen uitrollen. Het adres wordt zo
 * <appnaam>.<subdomein>.workers.dev.
 *
 * De `database_id`'s blijven de nullen uit de template: App inrichten maakt de databases
 * aan en zet de echte id's erin met een pull request. Tot dan slaat de uitrol over.
 *
 * Tekstueel, niet via JSON: het commentaar in wrangler.jsonc moet blijven staan.
 */
export function zetCloudflareNamen(map, naam) {
  const pad = join(map, "wrangler.jsonc");
  if (!existsSync(pad)) throw new Error("wrangler.jsonc ontbreekt na het klonen; de template is niet goed overgenomen");
  let tekst = readFileSync(pad, "utf8");
  // De eerste "name" op het bovenste niveau (twee spaties inspringing, zoals in de template).
  const naamPatroon = /^( {2}"name"\s*:\s*")[^"]*(")/m;
  if (!naamPatroon.test(tekst)) throw new Error('wrangler.jsonc heeft geen "name" op het bovenste niveau');
  tekst = tekst.replace(naamPatroon, `$1${naam}$2`);

  // Alles na `"preview": {` binnen `"env"` is de testomgeving; alles ervoor is productie.
  const preview = /"env"\s*:\s*\{[\s\S]*?"preview"\s*:\s*\{/.exec(tekst);
  if (!preview) throw new Error("wrangler.jsonc heeft geen env.preview; de previews hebben een eigen database en eigen bestanden nodig");
  const grens = preview.index + preview[0].length;
  const geteld = { productie: { database_name: 0, bucket_name: 0 }, test: { database_name: 0, bucket_name: 0 } };
  tekst = tekst.replace(/("(database_name|bucket_name)"\s*:\s*")[^"]*(")/g, (_, voor, sleutel, na, plek) => {
    const omgeving = plek >= grens ? "test" : "productie";
    geteld[omgeving][sleutel] += 1;
    return `${voor}${omgeving === "test" ? `${naam}-test` : naam}${na}`;
  });
  for (const [omgeving, sleutels] of Object.entries(geteld)) {
    for (const [sleutel, aantal] of Object.entries(sleutels)) {
      if (aantal !== 1) {
        throw new Error(`wrangler.jsonc heeft ${aantal} keer "${sleutel}" voor ${omgeving}, verwacht precies één; zet wrangler.jsonc met Claude recht (precies één per omgeving) en draai dit opnieuw`);
      }
    }
  }
  writeFileSync(pad, tekst);
}

/**
 * Zet in .claude/settings.json de bron van de plugin op de leveringsrepo uit levering.json
 * (zie lib/plugin-bron.mjs). De template draagt de bronrepo van Stage Two; een abonnee haalt
 * de plugin uit zijn eigen kopie. Geeft de bron die er nu staat, of null zonder settings.
 */
export function zetPluginBron(map, levering = LEVERING.plugin) {
  const pad = join(map, SETTINGS_PAD);
  if (!existsSync(pad)) return null;
  const tekst = readFileSync(pad, "utf8");
  const bron = kiesPluginBron(tekst, levering);
  const nieuw = metPluginBron(tekst, bron);
  if (nieuw !== tekst) writeFileSync(pad, nieuw);
  return bron;
}

/** De LICENSE van een nieuwe app: de eigen code is van de organisatie; Stage Two staat in LICENSE-STAGE-TWO. */
export function licentieTekst(organisatie, jaar = new Date().getFullYear()) {
  const naam = String(organisatie).trim();
  const punt = naam.endsWith(".") ? "" : ".";
  return `Licentie van deze app

Copyright (c) ${jaar} ${naam}

De code die specifiek voor deze app is gemaakt, zoals schermen, functies, servercode,
databaseopzet en teksten, is van ${naam}${punt} Alle rechten voorbehouden.

Een deel van de bestanden komt uit de template en de plugin van Stage Two; welke dat zijn,
staat in .claude/stack-manifest.json onder "vanDeTemplate". Voor die onderdelen geldt het
gebruiksrecht van Stage Two in LICENSE-STAGE-TWO. Onderdelen van derden, zoals
open-sourcebibliotheken, vallen onder hun eigen licenties.

Dit bestand is van ${naam}: het mag worden aangepast of vervangen, bijvoorbeeld door een
open-sourcelicentie voor de eigen code. Een update van Stage Two raakt het niet aan.
`;
}

/**
 * Zet een LICENSE op naam van de organisatie. Alleen als de template het gebruiksrecht van
 * Stage Two apart levert (LICENSE-STAGE-TWO, vanaf template versie 26) en de LICENSE nog die
 * van de template is (met <organisatie>) of ontbreekt; een eigen LICENSE blijft staan, en bij
 * een oudere template blijft alles zoals het was. Geeft { gezet, reden }.
 */
export function zetLicentie(map, organisatie) {
  if (!existsSync(join(map, "LICENSE-STAGE-TWO"))) {
    return { gezet: false, reden: "deze versie van de template heeft nog geen LICENSE-STAGE-TWO" };
  }
  const pad = join(map, "LICENSE");
  if (existsSync(pad) && !readFileSync(pad, "utf8").includes("<organisatie>")) {
    return { gezet: false, reden: "de app heeft al een eigen LICENSE" };
  }
  writeFileSync(pad, licentieTekst(organisatie));
  return { gezet: true, organisatie: String(organisatie).trim() };
}

/** Foutbewaking staat per app aan, op de app-repo zelf; de beheer-repo geeft geen gedeelde DSN door. */
export const SENTRY_REGEL =
  "Foutbewaking (Sentry): niets met de hand. App inrichten geeft deze app een eigen Sentry-project en zet de DSN op de app-repo (VITE_SENTRY_DSN op production en preview), zodra Sentry één keer is gekoppeld (in de projectfase door Stage Two, daarna door de owner); de overdracht controleert het per app.";

/** Wat er na het script nog te doen is. */
export function nogTeDoen({ ruleset }) {
  const lijst = [];
  if (!ruleset.gelukt) {
    lijst.push(
      "main is nog niet beschermd (meestal: een privérepo op een gratis GitHub-plan). De owner zet de organisatie op het plan Team (Settings, Billing and plans); draai daarna dit commando opnieuw.",
    );
  }
  lijst.push(
    "Hosting, deur, database en bestanden (Cloudflare: de Worker, Access, D1 en R2): de beheer-repo van de organisatie richt die in (tijdens het project doet Stage Two dat). Daar komt bewust geen toegang voor op deze computer. Tot die tijd kun je gewoon bouwen; de tests draaien tegen een lokale database.",
  );
  lijst.push(SENTRY_REGEL);
  return lijst;
}

// ---------------------------------------------------------------- gh-stappen

function ghJson(args) {
  return JSON.parse(sh("gh", ["api", ...args]));
}

// Alle aanroepen gaan via de REST-API (`gh api`): `gh repo` en `gh pr` gebruiken GraphQL, en
// dat is in een cloudsessie (claude.ai) dicht.

export function repoBestaat(repo) {
  try {
    sh("gh", ["api", `repos/${repo}`, "-q", ".name"]);
    return true;
  } catch {
    return false;
  }
}

/** Maakt de besloten repo aan als kopie van de template (alleen de standaardbranch). */
export function maakRepoUitTemplate(repo, { template = TEMPLATE, omschrijving = null } = {}) {
  const [eigenaar, naam] = repo.split("/");
  sh("gh", [
    "api", `repos/${template}/generate`, "-X", "POST",
    "-f", `owner=${eigenaar}`,
    "-f", `name=${naam}`,
    "-F", "private=true",
    ...(omschrijving ? ["-f", `description=${omschrijving}`] : []),
    "-q", ".full_name",
  ]);
}

/**
 * Het adres om een repo te klonen, zoals `gh repo clone` het kiest: ssh als de gebruiker gh zo
 * heeft ingesteld, anders https.
 */
export function kloonAdres(repo) {
  let protocol = "https";
  try {
    protocol = sh("gh", ["config", "get", "git_protocol", "-h", "github.com"]) || "https";
  } catch {
    // geen instelling: https
  }
  return protocol === "ssh" ? `git@github.com:${repo}.git` : `https://github.com/${repo}.git`;
}

function login() {
  return sh("gh", ["api", "user", "-q", ".login"]);
}

function isOrganisatie(eigenaar) {
  try {
    return ghJson([`users/${eigenaar}`]).type === "Organization";
  } catch {
    return false;
  }
}

function magInOrganisatie(eigenaar, gebruiker) {
  try {
    sh("gh", ["api", `orgs/${eigenaar}/memberships/${gebruiker}`]);
    return true;
  } catch {
    return false;
  }
}


/**
 * De naam voor de LICENSE: wat de gebruiker meegaf (--organisatie), anders de naam van de
 * organisatie of het account op GitHub, anders de inlognaam.
 */
export function organisatieNaam(eigenaar, gegeven = null, naamOpGitHub = ghNaam) {
  if (gegeven && geldigeOrganisatie(gegeven)) return String(gegeven).trim();
  const opGitHub = naamOpGitHub(eigenaar);
  return opGitHub && geldigeOrganisatie(opGitHub) ? opGitHub.trim() : eigenaar;
}

function ghNaam(eigenaar) {
  for (const pad of [`orgs/${eigenaar}`, `users/${eigenaar}`]) {
    try {
      const naam = sh("gh", ["api", pad, "-q", ".name // empty"]);
      if (naam) return naam;
    } catch {
      // geen organisatie, of geen naam ingevuld: volgende
    }
  }
  return null;
}

function plan(eigenaar) {
  try {
    const p = sh("gh", ["api", `orgs/${eigenaar}`, "-q", ".plan.name // empty"]);
    return p || "onbekend";
  } catch {
    try {
      return sh("gh", ["api", `users/${eigenaar}`, "-q", ".plan.name // empty"]) || "onbekend";
    } catch {
      return "onbekend";
    }
  }
}

function pnpm(map, ...args) {
  // Op Windows is pnpm een .cmd-omhulsel; dat start alleen via de shell.
  return sh("pnpm", args, { cwd: map, timeout: 600000, shell: process.platform === "win32" });
}

function wachtTotGevuld(repo, { pogingen = 30, wachtMs = 2000 } = {}) {
  for (let i = 0; i < pogingen; i += 1) {
    try {
      sh("gh", ["api", `repos/${repo}/contents/package.json`]);
      return true;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wachtMs);
    }
  }
  return false;
}

function zetRuleset(repo) {
  try {
    const bestaand = ghJson([`repos/${repo}/rulesets`]);
    const naam = JSON.parse(readFileSync(RULESET_PAD, "utf8")).name;
    if (Array.isArray(bestaand) && bestaand.some((r) => r.name === naam)) return { gelukt: true, al: true };
  } catch {
    // Opvragen mislukt: dan proberen we hem gewoon te zetten.
  }
  try {
    sh("gh", ["api", `repos/${repo}/rulesets`, "-X", "POST", "--input", RULESET_PAD]);
    return { gelukt: true };
  } catch (fout) {
    return { gelukt: false, reden: foutTekst(fout) };
  }
}

/**
 * De volledige foutmelding van een mislukte stap, niet alleen de eerste regel: op Windows
 * brak de eerste regel bij Bob af na "C:", en daarmee was de oorzaak niet te vinden.
 * Lege regels eruit, hooguit de laatste `maxRegels`.
 */
export function foutTekst(fout, maxRegels = 40) {
  const ruw = [fout?.stderr, fout?.stdout, fout?.message]
    .map((d) => (d === undefined || d === null ? "" : String(d)))
    .find((d) => d.trim()) ?? String(fout);
  const regels = ruw.split(/\r?\n/).map((r) => r.trimEnd()).filter((r) => r.trim());
  const staart = regels.slice(-maxRegels);
  return (regels.length > maxRegels ? ["…", ...staart] : staart).join("\n");
}

/**
 * Pakketten installeren. De template pint een pnpm-versie (`packageManager`); staat er
 * een andere globaal, dan haalt pnpm de gepinde eerst op en schakelt over. Dat liep op
 * Windows één keer vast. Daarom eerst `pnpm --version` in de map (dat doet de wissel
 * los van de install) en bij een fout de install nog één keer.
 */
export function installeer(map, { run = (...args) => pnpm(map, ...args) } = {}) {
  try {
    run("--version");
  } catch {
    // De wissel zelf mag mislukken; de install hieronder probeert het opnieuw.
  }
  try {
    run("install", "--silent");
    return { pogingen: 1 };
  } catch {
    run("install", "--silent");
    return { pogingen: 2 };
  }
}

/**
 * Beslist of `--doe-het` nieuw begint, verdergaat of weigert.
 *   repo         bestaat de repo al op GitHub
 *   uitTemplate  is hij gemaakt uit TEMPLATE of die van Stage Two (anders is het iets van iemand anders)
 *   map          bestaat de map al
 *   mapIsKloon   is die map een kloon van precies deze repo
 */
export function hervatBesluit({ repo, uitTemplate, map, mapIsKloon }) {
  if (!repo && !map) return { besluit: "nieuw" };
  if (!repo && map) return { besluit: "weiger", reden: "de map bestaat al, maar de repo niet; kies een andere naam of map" };
  if (!uitTemplate) return { besluit: "weiger", reden: "de repo bestaat al en komt niet uit de Stage Two-template; kies een andere naam" };
  if (map && !mapIsKloon) return { besluit: "weiger", reden: "de repo bestaat al, maar de map is geen kloon van die repo; kies een andere map" };
  return { besluit: "hervat" };
}

/**
 * Zet de omgevingen van de app goed: `production` en `preview` bestaan en laten alleen
 * `main` toe. GitHub maakt een omgeving vanzelf aan zodra een workflow ernaar verwijst,
 * zonder beperking; daarna weigert App inrichten terecht ("niet beperkt tot main").
 * `api(methode, pad, velden)` geeft de JSON terug (of null); in tests nep.
 */
export function regelOmgevingen(repo, { api = ghApi } = {}) {
  const gedaan = [];
  for (const omgeving of ["production", "preview"]) {
    api("PUT", `repos/${repo}/environments/${omgeving}`, {
      "deployment_branch_policy[protected_branches]": false,
      "deployment_branch_policy[custom_branch_policies]": true,
    });
    const lijst = api("GET", `repos/${repo}/environments/${omgeving}/deployment-branch-policies?per_page=100`) ?? {};
    const regels = lijst.branch_policies ?? [];
    for (const regel of regels) {
      if (!(regel.name === "main" && (regel.type ?? "branch") === "branch")) {
        api("DELETE", `repos/${repo}/environments/${omgeving}/deployment-branch-policies/${regel.id}`);
      }
    }
    if (!regels.some((r) => r.name === "main" && (r.type ?? "branch") === "branch")) {
      api("POST", `repos/${repo}/environments/${omgeving}/deployment-branch-policies`, { name: "main", type: "branch" });
    }
    gedaan.push(`${omgeving}: alleen main`);
  }
  return gedaan;
}

/** `gh api` met velden: booleans als -F (getypt), de rest als -f. */
function ghApi(methode, pad, velden = {}) {
  const args = ["api", "-X", methode, pad];
  for (const [sleutel, waarde] of Object.entries(velden)) {
    args.push(typeof waarde === "string" ? "-f" : "-F", `${sleutel}=${waarde}`);
  }
  const uit = sh("gh", args);
  return uit ? JSON.parse(uit) : null;
}

function uitTemplate(repo) {
  try {
    const bron = ghJson([`repos/${repo}`]).template_repository?.full_name?.toLowerCase();
    return bron === TEMPLATE.toLowerCase() || bron === STAGE_TWO.template.toLowerCase();
  } catch {
    return false;
  }
}

function isKloonVan(map, repo) {
  try {
    const url = git(map, "remote", "get-url", "origin").toLowerCase();
    return url.replace(/\.git$/, "").endsWith(`/${repo.toLowerCase()}`) || url.endsWith(`:${repo.toLowerCase()}.git`);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- inrichten

// De beheer-repo van een tier 1-eigenaar heet `stagetwo-beheer-tier1` (tot 15-10-2026
// `stagetwo-beheer-light` of `stagetwo-beheer`, daarvoor `stack-beheer`).
// Een organisatie kan er meer hebben, één per Cloudflare-account (Stage Two zelf: de eigen
// apps en de privé-apps in één organisatie). Het script zoekt daarom niet op naam maar op
// inhoud: elke repo met "beheer" in de naam en de inrichting van het lichte spoor telt. Zijn
// het er meer, dan kiest de gebruiker met --beheer.
/** Aan dit bestand herken je een beheer-repo van het lichte spoor (uit beheer-template, klant-tier1/). */
export const LIGHT_KENMERK = "beheer/inrichten-light.mjs";

function heeftBestand(repo, pad) {
  try {
    sh("gh", ["api", `repos/${repo}/contents/${pad}`, "-q", ".path"]);
    return true;
  } catch {
    return false;
  }
}

function repoNamen(eigenaar) {
  try {
    return sh("gh", ["api", "--paginate", `orgs/${eigenaar}/repos`, "-q", ".[].name"]).split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Alle light-beheer-repo's van `eigenaar` (als eigenaar/naam). Alleen een repo met de
 * inrichting van het lichte spoor telt: een beheer-repo van het Cloudflare+Supabase-spoor zou
 * een Supabase-project gaan maken.
 */
export function lichteBeheerRepos(eigenaar, namen = repoNamen, isLight = (r) => heeftBestand(r, LIGHT_KENMERK)) {
  return namen(eigenaar)
    .filter((n) => /beheer/.test(n))
    .sort()
    .map((n) => `${eigenaar}/${n}`)
    .filter((r) => isLight(r));
}

/**
 * Welke beheer-repo: { repo } (of repo null als er geen is), { kies: [...] } als er meer zijn
 * en niets gekozen is, of { fout } als de gekozen naam er niet tussen zit.
 */
export function kiesBeheerRepo(eigenaar, kandidaten, gekozen = null) {
  if (gekozen) {
    const repo = `${eigenaar}/${gekozen}`;
    if (kandidaten.includes(repo)) return { repo };
    return {
      fout: `${repo} is geen beheer-repo voor tier 1; kies uit: ${kandidaten.join(", ") || "(geen)"}`,
    };
  }
  if (kandidaten.length > 1) return { kies: kandidaten };
  return { repo: kandidaten[0] ?? null };
}
export const BEHEER_WORKFLOW = "app-inrichten.yml";

/** De regel `INRICHTING {...}` uit het logboek van de workflow, of null. */
export function leesInrichting(logtekst) {
  const regels = String(logtekst ?? "").split("\n");
  for (let i = regels.length - 1; i >= 0; i -= 1) {
    const m = /INRICHTING (\{.*\})\s*$/.exec(regels[i]);
    if (!m) continue;
    try {
      return JSON.parse(m[1]);
    } catch {
      return null;
    }
  }
  return null;
}

/** Wat er na een geslaagde inrichting nog open staat. */
export function nogTeDoenNaInrichting({ resultaat }) {
  const lijst = [
    "De eerste uitrol: App inrichten heeft een pull request op de app geopend die de echte database-id's in wrangler.jsonc zet. Merge die zodra de checks groen zijn; dan past Actions de migraties toe en zet de app neer. Tot dan toont het adres \"Deze app wordt ingericht.\", al achter de deur.",
  ];
  if (resultaat?.waarschuwingen?.length) {
    for (const w of resultaat.waarschuwingen) lijst.push(`Waarschuwing van de inrichting (blokkeert niets): ${w}`);
  }
  lijst.push(SENTRY_REGEL);
  return lijst;
}

/**
 * Staat de app in toegang.json van de beheer-repo? `toegang` is de inhoud van dat bestand.
 * Geeft `{ staatErin, groepen }`: de groepen die er al zijn, om uit te kiezen.
 */
export function controleerToegang(toegang, app) {
  const groepen = Object.keys(toegang?.groepen ?? {});
  // Twee vormen: een lijst groepen, of een object met groepen en publieke paden.
  const waarde = toegang?.apps?.[app];
  const gekozen = Array.isArray(waarde) ? waarde : waarde?.groepen;
  return { staatErin: Array.isArray(gekozen) && gekozen.length > 0, groepen };
}

/**
 * toegang.json met de app erbij; de rest blijft precies staan. Zonder publieke paden de korte
 * vorm (een lijst groepen), met publieke paden de lange: `{ groepen, publiek, dicht }`.
 */
export function voegAppToe(toegang, app, groepen, { publiek = [], dicht = [] } = {}) {
  const waarde = publiek.length
    ? { groepen: [...groepen], publiek: [...publiek], ...(dicht.length ? { dicht: [...dicht] } : {}) }
    : [...groepen];
  return { ...toegang, apps: { ...(toegang.apps ?? {}), [app]: waarde } };
}

/** Een zin over de publieke paden voor de pull request, of leeg. */
export function padenZin({ publiek = [], dicht = [] } = {}) {
  if (!publiek.length) return "";
  const lijst = (l) => l.map((p) => `\`${p}\``).join(", ");
  if (publiek.includes("/*")) {
    return dicht.length
      ? ` De hele app is publiek, behalve ${lijst(dicht)}: dat blijft achter de deur.`
      : " De hele app is publiek: iedereen kan erbij, zonder inlog.";
  }
  return ` Publiek, zonder inlog: ${lijst(publiek)}.`;
}

/**
 * Ziet de GitHub App van de beheer-repo de app-repo? Bij een klant staat die App op "All
 * repositories", maar een organisatie met ook andere repo's (zoals Stage-Two-AI) kiest
 * "Only select repositories". Dan moet elke nieuwe app-repo erbij, anders stopt App
 * inrichten bij het token. Geeft { status: "goed" | "toegevoegd" | "onbekend" | "mislukt" }.
 * "onbekend": de gebruiker mag de installaties niet zien (geen owner), of mag ze zien maar
 * niet lezen welke repo's erbij staan. Dat laatste is de gewone inlog van `gh` (een OAuth-token):
 * GitHub staat die lijst en het toevoegen alleen toe met een token van een GitHub App, een
 * persoonlijk token of een wachtwoord. Dan gaat het door, met in `apps` de Apps die het niet kon
 * controleren, zodat de melding na een mislukte inrichting kan zeggen welke App het is.
 */
export function zorgVoorAppInstallatie(eigenaar, beheer, repo, gh = ghJsonOfNiets) {
  let installaties;
  try {
    installaties = gh(["api", `orgs/${eigenaar}/installations?per_page=100`, "-q", ".installations"]);
  } catch {
    return { status: "onbekend" };
  }
  const beheerNaam = beheer.split("/")[1];
  const appNaam = repo.split("/")[1];
  const onleesbaar = [];
  for (const inst of installaties ?? []) {
    if (inst.repository_selection !== "selected") continue;
    let repos;
    try {
      repos = gh(["api", `user/installations/${inst.id}/repositories?per_page=100`, "-q", ".repositories"]);
    } catch {
      onleesbaar.push(inst.app_slug);
      continue;
    }
    if (!repos.some((r) => r.name === beheerNaam)) continue;
    if (repos.some((r) => r.name === appNaam)) return { status: "goed", app: inst.app_slug };
    try {
      const id = gh(["api", `repos/${repo}`, "-q", "{id: .id}"]).id;
      gh(["api", "-X", "PUT", `user/installations/${inst.id}/repositories/${id}`, "--silent"]);
      return { status: "toegevoegd", app: inst.app_slug };
    } catch (f) {
      return {
        status: "mislukt",
        app: inst.app_slug,
        reden: `de GitHub App ${inst.app_slug} van ${beheer} ziet ${repo} nog niet, en toevoegen lukte niet (${foutTekst(f)}); een owner van ${eigenaar} zet hem erbij: Settings, GitHub Apps, ${inst.app_slug}, Configure, Repository access`,
      };
    }
  }
  if (onleesbaar.length) return { status: "onbekend", apps: onleesbaar };
  return { status: "goed" };
}

/** `gh` met JSON-uitvoer; lege uitvoer (een PUT zonder antwoord) is null. */
function ghJsonOfNiets(args) {
  const uit = sh("gh", args);
  return uit ? JSON.parse(uit) : null;
}

/** Herkent in het logboek van App inrichten dat de GitHub App de app-repo niet ziet. */
export function appZietRepoNiet(logtekst) {
  return /get-a-repository-installation/.test(String(logtekst ?? ""));
}

function slaap(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function leesToegang(beheer) {
  const bestand = ghJson([`repos/${beheer}/contents/toegang.json`]);
  return { toegang: JSON.parse(Buffer.from(bestand.content, "base64").toString("utf8")), sha: bestand.sha };
}

/**
 * Opent een pull request op de beheer-repo die de app aan toegang.json toevoegt. Omdat hij
 * alleen toegang.json wijzigt, is de controle Toegang of review groen en merget een lid van
 * team toegangsbeheer (of de owner) hem zelf; zo beslist een mens wie bij een app mag.
 */
export function vraagToegangAan(beheer, arg, toegang, sha) {
  const branch = `toegang/${arg.naam}`;
  const bestaand = sh("gh", ["api", `repos/${beheer}/pulls?state=open&head=${beheer.split("/")[0]}:${branch}`, "-q", ".[0].html_url // empty"]);
  if (bestaand) return bestaand;
  const mainSha = sh("gh", ["api", `repos/${beheer}/git/ref/heads/main`, "-q", ".object.sha"]);
  try {
    sh("gh", ["api", `repos/${beheer}/git/refs`, "-X", "POST", "-f", `ref=refs/heads/${branch}`, "-f", `sha=${mainSha}`]);
  } catch {
    // De branch bestaat al van een eerdere poging; dan schrijven we daarop verder.
  }
  const paden = { publiek: arg.publiek ?? [], dicht: arg.dicht ?? [] };
  const nieuw = `${JSON.stringify(voegAppToe(toegang, arg.naam, arg.groepen, paden), null, 2)}\n`;
  let huidigSha = sha;
  try {
    huidigSha = sh("gh", ["api", `repos/${beheer}/contents/toegang.json?ref=${branch}`, "-q", ".sha"]);
  } catch {
    huidigSha = sha;
  }
  sh("gh", [
    "api", `repos/${beheer}/contents/toegang.json`, "-X", "PUT",
    "-f", `message=toegang: ${arg.naam} voor ${arg.groepen.join(", ")}`,
    "-f", `content=${Buffer.from(nieuw).toString("base64")}`,
    "-f", `branch=${branch}`,
    "-f", `sha=${huidigSha}`,
  ]);
  return sh("gh", [
    "api", `repos/${beheer}/pulls`, "-X", "POST", "-q", ".html_url",
    "-f", "base=main",
    "-f", `head=${branch}`,
    "-f", `title=Toegang: ${arg.naam}`,
    "-f", `body=De nieuwe app **${arg.naam}** komt in toegang.json, voor de groep(en) ${arg.groepen.map((g) => `\`${g}\``).join(", ")}.${padenZin(paden)}\n\nAangevraagd met /stagetwo-tier1:nieuwe-app. Deze pull request wijzigt alleen toegang.json; na de merge kan de app worden ingericht.`,
  ]);
}

/**
 * Een cloudsessie (claude.ai) mag geen repo aanmaken, ziet alleen de repo's van het Project en
 * krijgt van GitHub niets te horen over de organisatie (leden, plan, de lijst van repo's). Het
 * aanmaken en het inrichten lopen daar dus vast, met een melding die de verkeerde kant op wijst
 * ("is geen organisatie"). Daarom stoppen ze er vooraf, met wat de gebruiker wel kan doen.
 */
export const NIET_IN_DE_CLOUD = {
  aanmaken:
    "een nieuwe app aanmaken kan nog niet vanuit de cloud: een cloudsessie mag geen repo aanmaken en ziet alleen de repo's van het Project. Doe deze ene stap op een computer, met /stagetwo-tier1:nieuwe-app in Claude Code. Zet de nieuwe repo daarna in je Project; dan bouw je in de cloud verder met /stagetwo-tier1:verder-werken",
  inrichten:
    "een app laten inrichten kan nog niet vanuit de cloud: een cloudsessie ziet de organisatie en haar beheer-repo niet. Doe deze stap op een computer, met hetzelfde commando",
};

/**
 * Start de workflow in de beheer-repo en wacht op het resultaat. `gh` doet al het werk
 * met de login van de gebruiker: die heeft Write op stagetwo-beheer-tier1 (mag starten) en leest
 * het logboek. Er komt geen sleutel van Cloudflare aan te pas: die staan alleen in de
 * omgeving beheer van de beheer-repo.
 */
export function richtIn(arg, { cwd = process.cwd(), wachtMs = 5000, maxWachtMinuten = 30, env = process.env } = {}) {
  const fout = controleerArgumenten(arg);
  if (fout) return { status: "mislukt", reden: fout };
  if (inDeCloud(env)) return { status: "mislukt", reden: NIET_IN_DE_CLOUD.inrichten, cloud: true };
  if (!ghAanwezig()) return { status: "mislukt", reden: "de GitHub-opdrachtregel (gh) ontbreekt; draai eerst /stagetwo-tier1:installatie" };
  if (!ghIngelogd()) return { status: "mislukt", reden: "log eerst in bij GitHub met `gh auth login` (zie /stagetwo-tier1:installatie)" };

  const keuze = isOrganisatie(arg.eigenaar)
    ? kiesBeheerRepo(arg.eigenaar, lichteBeheerRepos(arg.eigenaar), arg.beheer)
    : { repo: null };
  if (keuze.fout) return { status: "mislukt", reden: keuze.fout };
  if (keuze.kies) {
    return {
      status: "kies-beheer",
      beheerRepos: keuze.kies,
      reden: `${arg.eigenaar} heeft meer beheer-repo's, één per Cloudflare-account; kies er een en geef de naam mee met --beheer`,
    };
  }
  const beheer = keuze.repo;
  if (!beheer) {
    return {
      status: "geen-beheer",
      reden: `${arg.eigenaar} heeft geen beheer-repo voor tier 1; die komt aan het begin van het project (Stage Two zet hem klaar) en richt daarna hosting, database en bestanden in`,
    };
  }
  const repo = `${arg.eigenaar}/${arg.naam}`;
  if (!repoBestaat(repo)) return { status: "mislukt", reden: `de repo ${repo} bestaat niet; maak de app eerst aan (--doe-het)` };

  let toegang;
  let sha;
  try {
    ({ toegang, sha } = leesToegang(beheer));
  } catch (f) {
    return { status: "mislukt", reden: `toegang.json van ${beheer} is niet te lezen: ${foutTekst(f)}` };
  }
  const { staatErin, groepen } = controleerToegang(toegang, arg.naam);
  if (!staatErin) {
    if (!arg.groepen?.length) {
      return {
        status: "kies-groepen",
        groepen,
        reden: groepen.length
          ? `${arg.naam} staat nog niet in toegang.json; kies wie erbij mag uit de groepen ${groepen.join(", ")} en geef die mee met --groepen`
          : `er staan nog geen groepen in toegang.json van ${beheer}; vraag de owner van de organisatie (tijdens het project Stage Two) die aan te maken`,
      };
    }
    const onbekend = arg.groepen.filter((g) => !groepen.includes(g));
    if (onbekend.length) return { status: "mislukt", reden: `onbekende groep(en) ${onbekend.join(", ")}; kies uit ${groepen.join(", ")}` };
    try {
      const pr = vraagToegangAan(beheer, arg, toegang, sha);
      return {
        status: "wacht-op-toegang",
        repo,
        pr,
        reden: `de app moet eerst in toegang.json; deze pull request wijzigt alleen toegang.json, dus wie in team toegangsbeheer van de organisatie zit (of de owner) merget hem zelf; daarna draai je --inrichten opnieuw`,
      };
    } catch (f) {
      return { status: "mislukt", reden: `de pull request op ${beheer} openen mislukte: ${foutTekst(f)} (heb je Write op ${beheer}?)` };
    }
  }

  const installatie = zorgVoorAppInstallatie(arg.eigenaar, beheer, repo);
  if (installatie.status === "mislukt") return { status: "mislukt", repo, reden: installatie.reden };

  const start = new Date();
  try {
    sh("gh", ["workflow", "run", BEHEER_WORKFLOW, "--repo", beheer, "-f", `app=${arg.naam}`, "-f", "droogloop=false"], { cwd });
  } catch (f) {
    return { status: "mislukt", reden: `de workflow starten mislukte: ${foutTekst(f)} (heb je Write op ${beheer}?)` };
  }

  // GitHub registreert de run een paar seconden na het starten; zoek de eerste die van ná de start is.
  let run = null;
  for (let i = 0; i < 12 && !run; i += 1) {
    slaap(wachtMs);
    try {
      const lijst = JSON.parse(
        sh("gh", ["run", "list", "--repo", beheer, "--workflow", BEHEER_WORKFLOW, "--limit", "5", "--json", "databaseId,createdAt,url"], { cwd }),
      );
      run = lijst.find((r) => new Date(r.createdAt) >= new Date(start.getTime() - 60000)) ?? null;
    } catch {
      run = null;
    }
  }
  if (!run) return { status: "mislukt", reden: `de workflow is gestart maar de run is niet gevonden; kijk op https://github.com/${beheer}/actions` };

  try {
    sh("gh", ["run", "watch", String(run.databaseId), "--repo", beheer, "--interval", "10"], { cwd, timeout: maxWachtMinuten * 60000 });
  } catch (f) {
    if (f.killed || /ETIMEDOUT/.test(String(f.code))) {
      return { status: "mislukt", reden: `de workflow draait na ${maxWachtMinuten} minuten nog; kijk op ${run.url}`, url: run.url };
    }
  }
  let log = "";
  try {
    log = sh("gh", ["run", "view", String(run.databaseId), "--repo", beheer, "--log"], { cwd, ruw: true, maxBuffer: 64 * 1024 * 1024 });
  } catch {
    log = "";
  }
  const resultaat = leesInrichting(log);
  if (!resultaat && appZietRepoNiet(log)) {
    return {
      status: "mislukt",
      reden: `de GitHub App van ${beheer} ziet ${repo} niet; een owner van ${arg.eigenaar} zet de repo erbij (Settings, GitHub Apps, ${installatie.apps?.length ? installatie.apps.join(" of ") : "de App van de beheer-repo"}, Configure, Repository access, Select repositories), daarna draai je --inrichten opnieuw`,
      url: run.url,
    };
  }
  if (!resultaat) return { status: "mislukt", reden: `geen resultaat gevonden in het logboek van de workflow; kijk op ${run.url}`, url: run.url };
  if (resultaat.status !== "gelukt") {
    return { status: "mislukt", reden: resultaat.reden ?? "de inrichting is mislukt", url: run.url };
  }
  return {
    status: "ingericht",
    repo,
    adres: resultaat.hostname ? `https://${resultaat.hostname}` : null,
    url: run.url,
    resultaat,
    nogTeDoen: nogTeDoenNaInrichting({ resultaat }),
  };
}

// ---------------------------------------------------------------- de run

export function voorcontrole(arg, { cwd = process.cwd(), env = process.env } = {}) {
  const fout = controleerArgumenten(arg);
  if (fout) return { status: "mislukt", reden: fout };
  if (inDeCloud(env)) return { status: "mislukt", reden: NIET_IN_DE_CLOUD.aanmaken, cloud: true };
  for (const cli of ["git", "pnpm"]) {
    try {
      sh(cli, ["--version"], { shell: cli === "pnpm" && process.platform === "win32" });
    } catch {
      return { status: "mislukt", reden: `${cli} staat niet op deze computer; draai eerst /stagetwo-tier1:installatie` };
    }
  }
  if (!ghAanwezig()) return { status: "mislukt", reden: "de GitHub-opdrachtregel (gh) ontbreekt; draai eerst /stagetwo-tier1:installatie" };
  if (!ghIngelogd()) return { status: "mislukt", reden: "log eerst in bij GitHub met `gh auth login` (zie /stagetwo-tier1:installatie)" };

  const gebruiker = login();
  const org = isOrganisatie(arg.eigenaar);
  if (!org && arg.eigenaar !== gebruiker) {
    return {
      status: "mislukt",
      reden: `${arg.eigenaar} is geen organisatie en niet je eigen account (${gebruiker}); kies een van beide`,
    };
  }
  if (org && !magInOrganisatie(arg.eigenaar, gebruiker)) {
    return { status: "mislukt", reden: `je account ${gebruiker} is geen lid van de organisatie ${arg.eigenaar}` };
  }
  const repo = `${arg.eigenaar}/${arg.naam}`;
  const doel = resolve(arg.map ?? cwd, arg.naam);
  const repoEr = repoBestaat(repo);
  const mapEr = existsSync(doel);
  const besluit = hervatBesluit({
    repo: repoEr,
    uitTemplate: repoEr && uitTemplate(repo),
    map: mapEr,
    mapIsKloon: mapEr && isKloonVan(doel, repo),
  });
  if (besluit.besluit === "weiger") return { status: "mislukt", reden: `${besluit.reden} (${repo}, ${doel})` };
  const keuzeReviewer = kiesReviewer({
    login: gebruiker,
    eigenaar: arg.eigenaar,
    beheerCodeowners: isStageTwoLogin(gebruiker) && org ? beheerCodeownersTeksten(arg.eigenaar, arg.beheer) : [],
  });
  if (keuzeReviewer.fout) return { status: "mislukt", reden: keuzeReviewer.fout };

  return {
    status: "klaar",
    plan: {
      repo,
      url: `https://github.com/${repo}`,
      map: doel,
      reviewer: keuzeReviewer.reviewer,
      gebruiker,
      organisatie: org,
      githubPlan: plan(arg.eigenaar),
      template: TEMPLATE,
      pluginBron: kiesPluginBron(null),
      bedrijfsnaam: organisatieNaam(arg.eigenaar, arg.organisatie),
      hervatten: besluit.besluit === "hervat",
    },
  };
}

export function doeHet(arg, { cwd = process.cwd() } = {}) {
  const controle = voorcontrole(arg, { cwd });
  if (controle.status !== "klaar") return controle;
  const { repo, map, reviewer, gebruiker, hervatten, bedrijfsnaam } = controle.plan;
  const uitkomst = { status: "mislukt", repo, url: controle.plan.url, hervat: hervatten };
  const opnieuw = " Draai hetzelfde commando nog een keer; het gaat verder waar het stopte. Zet niets met de hand.";

  if (!hervatten || !repoBestaat(repo)) {
    try {
      maakRepoUitTemplate(repo, { omschrijving: arg.omschrijving });
    } catch (fout) {
      return { status: "mislukt", reden: `de repo aanmaken mislukte: ${foutTekst(fout)}` };
    }
  }
  if (!wachtTotGevuld(repo)) {
    return { ...uitkomst, reden: `GitHub heeft de template na een minuut nog niet gekopieerd; kijk op ${controle.plan.url}.${opnieuw}` };
  }

  // Zo vroeg mogelijk: de eerste commit van de template start al workflows die de
  // omgevingen zonder beperking aanmaken.
  let omgevingen;
  try {
    omgevingen = regelOmgevingen(repo);
  } catch (fout) {
    return { ...uitkomst, reden: `de omgevingen production en preview beperken tot main mislukte: ${foutTekst(fout)}.${opnieuw}` };
  }

  let stap = "klonen";
  let pluginBron = null;
  let licentie = null;
  try {
    if (!existsSync(map)) {
      mkdirSync(dirname(map), { recursive: true });
      sh("git", ["clone", "--quiet", kloonAdres(repo), map], { timeout: 300000 });
    }
    stap = "invullen";
    verwijderNietMeenemen(map);
    vulIn(map, { naam: arg.naam, omschrijving: arg.omschrijving, reviewer });
    zetCloudflareNamen(map, arg.naam);
    if (arg.testmail) zetTestadres(map, arg.testmail);
    pluginBron = zetPluginBron(map);
    licentie = zetLicentie(map, bedrijfsnaam);
    stap = "pakketten installeren (pnpm install)";
    installeer(map);
    // Na het invullen kan een regel in wrangler.jsonc korter of langer zijn dan in de
    // template, en dan keurt de check Code de opmaak af. Lukt dit niet, dan meldt die check het.
    try {
      pnpm(map, "exec", "biome", "format", "--write", "wrangler.jsonc");
    } catch {}

    stap = "committen en pushen";
    const naam = git(map, "config", "--get", "user.name") || gebruiker;
    let email;
    try {
      email = git(map, "config", "--get", "user.email");
    } catch {
      email = "";
    }
    email ||= `${gebruiker}@users.noreply.github.com`;
    git(map, "add", "-A");
    if (git(map, "status", "--porcelain")) {
      git(map, "-c", `user.name=${naam}`, "-c", `user.email=${email}`, "commit", "-q", "-m", "chore: projectnaam, reviewer, licentie, bron van de plugin en de namen van Worker, database en bestanden invullen");
    }
    git(map, "fetch", "-q", "origin");
    const tak = git(map, "rev-parse", "--abbrev-ref", "HEAD");
    const voor = Number(git(map, "rev-list", "--count", `origin/${tak}..HEAD`) || "0");
    if (voor > 0) git(map, "push", "-q", "origin", "HEAD");
  } catch (fout) {
    return { ...uitkomst, map, reden: `het klaarzetten van de app mislukte bij ${stap}: ${foutTekst(fout)}.${opnieuw}` };
  }

  const ruleset = zetRuleset(repo);
  // Branches van gemergde PR's laat GitHub zelf weghalen; anders stapelen ze zich op.
  // Niet erg als het mislukt: dan blijven ze staan tot iemand ze opruimt.
  try {
    sh("gh", ["api", `repos/${repo}`, "-X", "PATCH", "-F", "delete_branch_on_merge=true"]);
  } catch {
    // bewust genegeerd
  }
  try {
    omgevingen = regelOmgevingen(repo);
  } catch (fout) {
    return { ...uitkomst, map, reden: `de omgevingen production en preview beperken tot main mislukte: ${foutTekst(fout)}.${opnieuw}` };
  }
  return {
    status: "gemaakt",
    repo,
    url: controle.plan.url,
    map,
    reviewer,
    hervat: hervatten,
    ruleset,
    omgevingen,
    pluginBron,
    licentie,
    nogTeDoen: nogTeDoen({ ruleset }),
  };
}

// ---------------------------------------------------------------- start

function schrijf(uit, json) {
  if (json) process.stdout.write(`${JSON.stringify(uit)}\n`);
  else process.stdout.write(`${JSON.stringify(uit, null, 2)}\n`);
  process.exitCode = uit.status === "mislukt" ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let arg;
  try {
    arg = leesArgumenten(process.argv.slice(2));
  } catch (fout) {
    schrijf({ status: "mislukt", reden: fout.message }, true);
    process.exit(1);
  }
  try {
    schrijf(arg.inrichten ? richtIn(arg) : arg.doeHet ? doeHet(arg) : voorcontrole(arg), arg.json);
  } catch (fout) {
    schrijf({ status: "mislukt", reden: foutTekst(fout) }, arg.json);
  }
}
