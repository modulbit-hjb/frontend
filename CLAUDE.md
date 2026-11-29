# CLAUDE.md

Hackathon **Hack Jak Brno 2026**, výzva FN Brno: **Denní plán pacienta**. Komunikuj česky.

Aplikace z karty pacienta (JSON) sestaví plán jeho dne, napíše ho řečí pacienta, přečte ho nahlas a před zobrazením ho dá ke schválení sestře. Uživatel je typicky starší pacient na lůžku chirurgie (někdy nedoslýchavý, po sedaci, s bolestí). Druhý uživatel je sestra nebo lékař.

## Repozitáře

Tohle (`frontend`) je **hlavní produkční repo**. Vedle něj ve workspace `HackJakBrno/` leží další repozitáře z GitHub org `modulbit-hjb`:

| Složka | Obsah |
| --- | --- |
| `frontend/` (toto repo) | hlavní produkční repo aplikace |
| `../.github/` | README na profilu organizace (`profile/README.md`) |
| `../.plan/` | podklady: zadání, prezentace, pacienti, poznámky, `postup.md` (průchod aplikací), `schema.sql` (jen čtení, neměnit) |
| `../design/` | logo, barvy (`colors/tokens.css`), písma, favicony. Barvy měnit jen tam, do frontendu kopírovat. |

## Frontend

React 18 + Vite, obyčejné CSS (`src/styles/app.css` + `tokens.css` z design repa). Žádný UI framework, žádný router.

**Drž to malé a přehledné.** Tablet pacienta (`/`, `src/App.jsx` + `src/pages/`) ukazuje skutečný plán z backendu (`src/tablet.jsx`, `src/plan.js`); `?demo=1` = ukázkový plán z `src/demo.js`. Sestra je na `/sestra` (`src/sestra/`). Pořadí na Domů: „Další vás čeká“ vždy úplně první (s odpočtem „Za …“ a „Potom“; pozdrav je jen pro čtečku) → Plán stravy → Co se změnilo → „Poslechněte si svůj plán“ → „Před operací“ (věty Přípravy k operaci) → „Na první pohled“ (dlaždice oblastí, klepnutí otevře kartu v Celém plánu) → rozbalovací Léky → „Potřebujete něco?“ (nespěchavé zavolání sestry, `src/ZavolatSestru.jsx`) → odkaz na Celý plán. Velké červené „Je mi špatně“ (`src/JeMiSpatne.jsx`) plave nad spodní navigací na všech obrazovkách. **Dětský režim** (pacient je dítě, `dite` z backendu, demo `?demo=1&dite=1`): maskot Polštík (`src/Polstik.jsx`), tykání (`src/i18n/cs-dite.js`), Domů = `src/pages/DomuDite.jsx` (jídlo s obrázkem → cesta dne → co ještě nevíme → hvězdičky za Rozumím), styly pod `html[data-dite]`. **Celý plán** dítěte (`src/pages/CelyPlanDite.jsx`) = rozšířená cesta dne (`src/CestaDne.jsx` `rozsirena`), dospělého (`src/pages/CelyPlan.jsx`) = vodorovná časová osa karet (`src/CasovaOsa.jsx`: co proběhlo → „Teď“ → co platí → co přijde → co nevíme; sama se nastaví na „Teď“, šipky). U každé věty Rozumím / Nerozumím (`src/Reakce.jsx`). U dospělého žádný pokrok „Rozumíte X z Y“. Nové věci přidávej, jen když o ně uživatel požádá.

- `npm install`, `npm run dev`, `npm run build`
- tablet zobrazuje `text` vět z backendu tak, jak je (schválený sestrou), barví podle `stav`, řadí podle `cas`/`od`. Nic nedomýšlet. Kontrakt: `../backend/API.md`, `../backend/FRONTEND.md`.
- texty v UI česky, lidsky, pacientovi vykat. Barvy jen přes proměnné z tokenů; barva nikdy nenese význam sama (vždy i slovo nebo ikona).

## Tým a kdo co vlastní

- **@jonashubeny**: frontend, JavaScript, UI, tlačítka, veškerá grafika
- **@smoliicek**: backend, server, AI, veškerá logika (sestavení plánu, simulovaný čas, filtrování dat)
- **@vlcak27**: vibecoding, testování

Logika plánu patří na backend, frontend ji jen zobrazuje. Když práce zasahuje do cizí části, upozorni na to.

## Podklady (`../.plan/Denni_plan_pacienta_podklady_pro_tymy/`)

- `00_Ctete_me.txt`: rozcestník
- `01_Zadani/Denni_plan_pacienta_zadani_vyzvy.docx`: celé zadání, **začni tady**
- `01_Zadani/Povinne_a_rozsireni_pro_tymy.docx`: co je povinné, co bonus, co mimo zadání
- `02_Pacienti/pacient_00X_*.json`: karty pacientů 001–005 (stejný obsah i jako .docx)
- `03_Rukopis/`: ručně psané listy (PDF + fotky) a `*_rukopis_prepis.json` pro kontrolu čtení; pacient 006 je jen v rukopise (bonus)
- `04_Podklady_chirurgie/`: `Dietni_system_FN.docx` (kódy diet → text pro pacienta), `CT_bricha_podklady.docx`
- `../.plan/poznamky/poznamky.pdf`: ručně psané poznámky týmu (obsahují i jiné výzvy, pro nás je relevantní sekce „Denní plán pacienta“)

Na .docx není pandoc, text vytáhneš z `word/document.xml` přes `zipfile`. PDF přes `pdftotext`.

## Datový model JSON (stručně)

Top-level: `pacient`, `hospitalizace`, `ordinace[]`, `udalosti[]`, `vysledky[]`, `pomucky[]`, `dny`, `jak_cist`.

- `ordinace[].typ`: `dieta`, `lacneni`, `mobilita`, `lek`, `infuze`, `sledovani`, `jine`; mají `platnost_od` / `platnost_do`
- `udalosti[].typ`: `operace`, `vysetreni`, `odber`, `konzilium`, `presun`, `sdeleni`, `vizita`, `prijem`, `propusteni`, … Mají `historie[]` se stavy (`zvazovano`, `zruseno`, …) a případně `cas_vysetreni`
- Každý údaj má `id` (`O01`, `U05`, `V01`, `P01`), na který musí jít odkázat z každé věty textu

## Tvrdá pravidla (hodnotí se, porušení je vážná chyba)

1. **Nic se nedomýšlí.** Žádný čas, dávka ani diagnóza, která není v datech. `null` = neznámé, říct „ještě nevíme“ / „zeptejte se sestry“.
2. **Simulovaný čas.** V čase T se smí použít jen údaj se `znamo_od <= T`. Ordinace platí jen v rozsahu `platnost_od`–`platnost_do`.
3. **Sdělování.** Pole `sdeleni`:
   - `lze_sdelit`: smí se ukázat
   - `po_uvolneni_lekarem`: až od `uvolneno_od`
   - `az_po_osobnim_sdeleni`: aplikace sama nikdy, jen obsah `sdeleno_pacientovi` z události typu `sdeleni`
4. **Lačnění je bezpečnostní údaj.** Stav jídla a pití musí být vždy vyplněný a jednoznačný. Při nejistotě nikdy „můžete jíst“, ale „zeptejte se sestry“.
5. **Nejistota.** Stav `zvazovano` = ještě se nerozhodlo; říct to a říct, co to znamená teď (typicky zůstat nalačno). Čas operace/vyšetření jen když je potvrzený.
6. **Změny.** Nový údaj → plán se přepočítá a pacient se dozví, **co se změnilo a proč**, bez předjímání diagnózy.
7. **Žádné klinické rozhodování.** Aplikace nic neindikuje, neruší ani nedoporučuje. Poslední slovo má zdravotník.

## Povinné funkce

Načtení pacienta · plán v devíti oblastech (dieta, mobilita, operace, příprava k operaci, konzilia, odběry, CT/UZ, léky, výsledky) · text s odkazy na `id` · český hlas (znovu, zpomalit) · simulovaný čas a změny · nejistota · citlivé údaje · Rozumím / Nerozumím (po 3. „nerozumím“ nabídnout sestru) · tlačítko „Je mi zle“ (upozornění pro personál) · schválení sestrou před zobrazením.

Rozšíření až když zbyde čas: čtení rukopisu z fotky (hlavně 006), dashboard pro zdravotníky, předoperační checklist, dotazník před CT, další jazyky.

Mimo zadání: napojení na NIS/laboratoř/PACS, přihlášení pacienta, informovaný souhlas.

## Během soutěže

- U pacientky **005** přijde nová verze karty (od 11:00 se mění průběh). Nahrání nové verze musí jít bez úprav kódu.
- Garant zadá živě změnu, která v datech není. Musí jít ručně přidat nový údaj (např. horečka, posunutá operace) a plán se přepočítá.

## UI zásady (frontend)

Krátké věty, velké písmo, vysoký kontrast, velká tlačítka. Mobil/tablet u lůžka. Lačnění vždy viditelně nahoře. U každé položky jde zobrazit zdroj (`id`).
