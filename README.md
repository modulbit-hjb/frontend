# planno · frontend

Denní plán pacienta (Hack Jak Brno 2026, výzva FN Brno). Aplikace pro tablet pacienta.

```bash
npm install
npm run dev      # http://localhost:5173
```

### Docker

```bash
docker compose up --build    # http://localhost:8080
```

`Dockerfile` postaví Vite build v Node a servíruje ho přes nginx (bez roota, port 8080), stejně jako PillGaze. Nastavení nginx je v `nginx.conf`, blok `/api/` pro budoucí backend je tam zakomentovaný.

### PWA (přidat na plochu, funguje bez internetu)

Stejně jako PillGaze přes `vite-plugin-pwa` (nastavení ve `vite.config.js`):

- service worker si při první návštěvě uloží celou appku (HTML, JS, CSS, písma, ikony), takže se otevře i bez signálu,
- manifest s ikonami z repa design → v prohlížeči tabletu „Přidat na plochu“, appka pak běží přes celou obrazovku,
- nová verze se stáhne sama a stránka se načte znovu,
- volání `/api/...` se nikdy neukládají – plán (hlavně lačnění) musí být vždy aktuální.

Při `npm run dev` je service worker vypnutý. Vyzkoušet: `npm run build && npm run preview`. Na serveru musí appka běžet přes **HTTPS** (výjimka je jen `localhost`) a `sw.js` se nesmí cachovat (řeší `nginx.conf`).

## Sestra (`/sestra`)

Seznam pacientů z backendu (pokoj, jméno, stav plánu, upozornění). Pacient s nevyřízeným „Nerozumím“ má řádek podbarvený oranžově a ve štítku ikonku „?“.

- **Archivovat** na konci řádku (s potvrzením, protože odpojí i tablet) → `POST /api/pacienti/{id}/archivovat`.
- Přepínač **Aktivní / Archiv** vpravo nahoře; archiv je `/sestra#/archiv` (`GET /api/pacienti?archiv=1`), tam je **Obnovit** → `POST /api/pacienti/{id}/obnovit`. Obnovený pacient má tablet odpárovaný.

Vpravo nahoře modré **Přidat pacienta** (`/sestra#/novy`):

1. sestra nahraje JSON kartu pacienta (vybrat soubor nebo přetáhnout, např. `../backend/sample-patients/*.json`), nebo dá „Vyplnit ručně“,
2. karta předvyplní formulář: pacient, hospitalizace, ordinace, události (s historií stavů), výsledky, pomůcky,
3. sestra zkontroluje / doplní a dá **Uložit pacienta** → `POST /api/karty`. Chyby z backendu (`chyby`) se ukážou nahoře.

Pole formuláře jsou v `src/sestra/schema.js` podle formátu karty v backendu (`internal/karta/model.go`). Co ve formuláři není (např. hodnoty laboratoře), odejde beze změny. Stejné ID karty jako u stávajícího pacienta přidá novou verzi karty.

Potřebuje běžící backend (`../backend/FRONTEND.md`); `npm run dev` přeposílá `/api` na `127.0.0.1:8080`. Texty sestry jsou zatím jen česky, bez `t()`.

## Stránky pacienta (dole navigace)

- **Domů** (`#/`): logo, jméno a pokoj → **Další vás čeká** (čas a popis) → rozbalovací **Plán stravy** (dieta + kdy smí jíst), **Léky** (podle času, odškrtávání), **Pití** → velké **Je mi špatně** (jde odvolat).
- **Celý plán** (`#/plan`): všechno podle času, po dnech, se značkou smí / nesmí.
- **Nastavení** (`#/nastaveni`): velikost písma (Normální / Velké / Extra velké) a jazyk, jako v PillGaze.

Ukázkový pacient je Petr Dvořák ze zadání (karta 002), pondělí 23. 11. ve 21:00, večer před operací. Data jsou v `src/pacient.js` a u každé položky je `zdroj` = id údaje v kartě.

## Jazyky

Všechny texty UI jsou v `src/i18n/cs.js` a používají se přes `t('klic')`. Angličtina (`en.js`) a ukrajinština (`uk.js`) jsou zatím prázdné, v Nastavení mají „připravujeme“. Přeložit = doplnit stejné klíče do `en.js` / `uk.js` a v `src/i18n/index.js` nastavit `hotovo: true`. Data pacienta se nepřekládají.

## Soubory

```text
src/App.jsx           hlavička, stránka podle #hash, navigace
src/pages/            Domu, CelyPlan, Nastaveni
src/components.jsx    menu, značka smí/nesmí, řádky, lék s odškrtnutím
src/pacient.js        data pacienta (z karty, nic domyšlené)
src/i18n/             texty UI (cs hotová, en a uk připravené)
src/pismo.js          velikost písma
src/ripple.js         vlna po klepnutí
src/styles/tokens.css barvy a písmo z repa design (neměnit tady)
src/styles/app.css    styly
```

Zatím chybí: napojení na backend („Je mi špatně“ a odškrtnuté léky se nikam neposílají), hlas, schválení sestrou.
