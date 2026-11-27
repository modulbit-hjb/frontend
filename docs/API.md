# API kontrakt frontend ↔ backend

Frontend volá jen `/api/...` na své adrese (Vite proxy / nginx). Tvary dat odpovídají `../.plan/schema.sql`.
Referenční implementace všech endpointů včetně plánovače je mock v `src/mock/server.js` a `src/mock/planner.js`, testy v `test/`.

Chyby: HTTP status + `{ "error": { "code": "not_found" } }`. Časy jsou ISO 8601 s posunem (`2026-11-24T07:30:00+01:00`).

## Datové tvary

**Plan**

```json
{
  "id": "uuid", "stav": "koncept | schvaleny | nahrazeny", "sim_cas": "…", "karta_verze": 1,
  "predchozi_id": "uuid | null", "schvalil": "Jana", "schvaleno_at": "… | null",
  "vety": [Veta]
}
```

**Veta** (`plan_veta`)

```json
{
  "id": "uuid", "oblast": "jidlo_piti | dieta | mobilita | operace | priprava | konzilia | odbery | ct_uzv | leky | vysledky | zmena",
  "poradi": 1, "stav": "ano | ne | nevime | zeptat_se | null",
  "text": "Teď platí: Nic ústy.", "text_puvodni": "…", "jednodussi": ["…", "…"],
  "podrobnosti": "Text pro „Víc informací“ | null",
  "zdroje": ["O01", "S01"], "klic": "jidlo_piti"
}
```

Oproti `schema.sql` navíc:

- `podrobnosti text` (nullable): text po rozkliknutí karty. Sestra ho může upravit.
- `zdroje` smí být prázdné **jen** u `stav = 'zeptat_se'` (údaj v kartě chybí, proto „zeptejte se sestry“). Constraint `cardinality(zdroje) > 0` je potřeba upravit.
- Věta `klic = 'jidlo_piti'` je v každém plánu **právě jedna** (bezpečnostní údaj).
- `oblast = 'zmena'` jsou věty „co se změnilo“ (`stav = null`, `klic = 'zmena:<klíč položky>'`).

## Sestra (`/api/sestra/…`, bez přihlášení)

| Metoda | Cesta | Tělo | Odpověď |
| --- | --- | --- | --- |
| GET | `/pacienti?archiv=0\|1` | | `[PacientSouhrn]` |
| POST | `/pacienti` | celý JSON karty | `{ pacient_id, verze, novy }`: nový pacient podle `pacient.id`, jinak nová verze karty |
| GET | `/pacienti/:id` | | `Detail` |
| POST | `/pacienti/:id/cas` | `{ sim_cas }` | `Detail`, plán se přepočítá |
| POST | `/pacienti/:id/zaznamy` | `{ druh, udalost_id?, data, znamo_od, sdeleni }` | `Detail`, server přidělí id `S01…` |
| POST | `/pacienti/:id/koncept` | | `Detail`: ze schváleného plánu udělá koncept k úpravě |
| PATCH | `/vety/:vetaId` | `{ text?, podrobnosti? }` | `Detail`, jen v konceptu (jinak 409 `not_draft`) |
| POST | `/plany/:planId/schvalit` | `{ schvalil }` | `Detail` |
| POST | `/pacienti/:id/archiv` | `{ archivovat: bool }` | `{}`; archivace zruší session tabletu |
| POST | `/pacienti/:id/parovani` | | `{ kod, plati_do }`: 6 číslic, 10 min, jednorázový |
| DELETE | `/pacienti/:id/parovani` | | `{}`: zneplatní všechny session pacienta |
| GET | `/upozorneni` | | otevřená upozornění `[{ id, typ, vytvoreno_at, pacient: { id, jmeno, pokoj }, veta: { id, text } \| null }]` |
| POST | `/upozorneni/:id/vyridit` | `{ vyridil }` | `{}` |
| WS | `/ws` | | zprávy `{ typ: "upozorneni" \| "reakce" \| "plan" \| "pacient" \| "session", pacient_id? }`; frontend si po zprávě data znovu načte. Bez WS jede polling po 5 s. |

**PacientSouhrn**: `{ id, karta_id, jmeno, pokoj, sim_cas, archivovan_at, karta_verze, plan_stav: "ceka" | "schvaleno" | null, nerozumi, rozumi, upozorneni, sparovano }`
(`nerozumi` / `rozumi` = počet vět schváleného plánu, u kterých je poslední reakce daného typu.)

**Detail**

```json
{
  "pacient": PacientSouhrn,
  "karta_verze": [{ "id", "verze", "nahrano_at", "varianta" }],
  "koncept": Plan | null,
  "schvaleny": Plan | null,
  "reakce": { "<vetaId>": { "typ": "rozumim | nerozumim", "pokus": 2 } },
  "doplnene": [doplneny_zaznam],
  "udaje": { "O01": { "druh": "ordinace", ...položka z karty }, "S01": { ... } },
  "casove_body": ["ISO…"],
  "dny": { "2026-11-23": "Den 1 — …" } | null,
  "parovani": { "kod", "plati_do" } | null
}
```

`udaje` = všechny položky karty a doplněné záznamy podle id (sestra po kliknutí na větu vidí zdroj). `casove_body` = seřazené okamžiky ze všech `znamo_od`, `platnost_od/do`, `historie[].cas`, `uvolneno_od` (krokování simulace).

**Nový údaj** (`doplneny_zaznam.data` má stejný tvar jako položka v kartě):

- `druh: "ordinace"`: `{ typ: lacneni|dieta|lek|mobilita|jine, nazev, detail, duvod, platnost_od, platnost_do, kod?, davkovani?, ucel?, stav?, duvod_stavu? }`
- `druh: "udalost"`: `{ typ, nazev, historie: [{ stav, zapis, duvod, cas_vysetreni }] }`, `cas` záznamu = `znamo_od`
- `druh: "historie"` + `udalost_id`: `{ stav, zapis, duvod, cas_vysetreni }`, přidá se na konec historie události
- `sdeleni`: `lze_sdelit`, nebo `az_po_osobnim_sdeleni` (= „nesdělovat“, pacient neuvidí)

## Pacient (`/api/pacient/…`, session cookie)

| Metoda | Cesta | Tělo | Odpověď |
| --- | --- | --- | --- |
| POST | `/parovat` | `{ kod }` | `{ ok: true }` + `Set-Cookie` (httpOnly, SameSite=Strict, token; v DB jen sha256). Špatný / prošlý / použitý kód → 400 `invalid_code` |
| GET | `/plan` | | `{ pacient: { jmeno, pokoj }, sim_cas, plan: Plan \| null, ceka_zmena: bool, reakce: { vetaId: { typ, pokus } } }`. Bez platné session → **401**. `plan` je vždy poslední **schválený**, bez `text_puvodni`. |
| POST | `/reakce` | `{ veta_id, typ: "rozumim" \| "nerozumim" }` | `{ pokus }` (kolikáté „nerozumím“ u věty) |
| POST | `/upozorneni` | `{ typ: "je_mi_zle" \| "zavolat_sestru", veta_id? }` | `{ ok: true }` |

Tablet se ptá na `/plan` každých 15 s (a hned po návratu do appky).

## Logika na serveru (viz `src/mock/planner.js`)

1. **Přepočet** (po nahrání karty, posunu času, novém údaji): poslední verze karty + doplněné záznamy → filtr podle času a `sdeleni` → věty ze šablon.
2. Porovnání s posledním schváleným plánem podle `klic` a `text_puvodni` → věty `zmena`.
3. Obsah stejný jako u schváleného → **žádný koncept** (automaticky schváleno, jen se posune `sim_cas`). Jinak nový koncept (starý koncept se smaže).
4. **Schválení**: koncept → schválený, předchozí schválený → nahrazený.

Pravidla, která musí hlídat server, ne UI:

- v čase T jen údaje se `znamo_od ≤ T`, u událostí jen záznamy historie s `cas ≤ T`; ordinace jen v `platnost_od ≤ T < platnost_do` (+ ty, které začnou do 24 h, jako „Od 0:00: …“),
- `sdeleni`: `lze_sdelit` ano, `po_uvolneni_lekarem` až od `uvolneno_od`, `az_po_osobnim_sdeleni` nikdy, `nesdeleno_pacientovi` nikdy; u `sdeleni` událostí jen `sdeleno_pacientovi`,
- čas zákroku jen z `cas_vysetreni`, null = „čas ještě nevíme“,
- lačnění: aktivní ordinace `lacneni` → `ne`; operace/vyšetření `zvazovano` → `nevime`; dieta → `ano`; jinak `zeptat_se`. Nikdy „můžete jíst“ bez ordinace diety,
- výsledky: jen `zaver_lekare` nebo uvolněný `text`, nikdy syrové hodnoty,
- v textech jen absolutní časy.
