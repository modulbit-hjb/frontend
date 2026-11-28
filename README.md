# planno · frontend

Denní plán pacienta (Hack Jak Brno 2026, výzva FN Brno). Aplikace pro tablet pacienta.

```bash
npm install
npm run dev      # http://localhost:5173
```

### Docker

```bash
cd ../backend && docker compose --profile tunnel up -d --build   # nejdřív backend, vytváří síť backend_default
cd ../frontend && docker compose up -d --build                    # http://127.0.0.1:8081
```

`Dockerfile` postaví Vite build v Node a servíruje ho přes nginx (bez roota, port 8080 v kontejneru, na hostu 8081), stejně jako PillGaze. Frontend se připojuje do sítě `backend_default`: nginx v `nginx.conf` posílá `/api/` na `backend:8080` a Cloudflare Tunnel míří na `frontend:8080`. Když se složka backendu jmenuje jinak, nastav `BACKEND_NETWORK=<složka>_default`.

### PWA (přidat na plochu, funguje bez internetu)

Stejně jako PillGaze přes `vite-plugin-pwa` (nastavení ve `vite.config.js`):

- service worker si při první návštěvě uloží celou appku (HTML, JS, CSS, písma, ikony), takže se otevře i bez signálu,
- manifest s ikonami z repa design → v prohlížeči tabletu „Přidat na plochu“, appka pak běží přes celou obrazovku,
- nová verze se stáhne sama a stránka se načte znovu,
- volání `/api/...` se nikdy neukládají – plán (hlavně lačnění) musí být vždy aktuální.

Při `npm run dev` je service worker vypnutý. Vyzkoušet: `npm run build && npm run preview`. Na serveru musí appka běžet přes **HTTPS** (výjimka je jen `localhost`) a `sw.js` se nesmí cachovat (řeší `nginx.conf`).

## Vzorové karty s aktuálními daty (`karty/`)

Karty pacientů 001–005 ze zadání, posunuté tak, aby pobyt začínal **dnes** (vzory v `../backend/sample-patients` začínají 23. 11. 2026 a čtou je testy backendu, proto se nemění). Posunuté jsou všechny časy, data v textech („do 29. 11.“) i dny v týdnu.

Nahrát přes sestru (Přidat pacienta → Vybrat soubor `karty/…json`), nebo všechny najednou do běžícího backendu:

```bash
for f in karty/pacient_*.json; do curl -fsS -X POST -H 'Content-Type: application/json' --data-binary "@$f" http://127.0.0.1:8080/api/karty; echo; done
```

## Sestra (`/sestra`)

Seznam pacientů z backendu a vpravo nahoře modré **Přidat pacienta** (`/sestra#/novy`):

1. sestra nahraje JSON kartu pacienta (vybrat soubor nebo přetáhnout, např. `../backend/sample-patients/*.json`), nebo dá „Vyplnit ručně“,
2. karta předvyplní formulář: pacient, hospitalizace, ordinace, události (s historií stavů), výsledky, pomůcky,
3. sestra zkontroluje / doplní a dá **Uložit pacienta** → `POST /api/karty`. Chyby z backendu (`chyby`) se ukážou nahoře.
4. u nového pacienta se hned ukáže **kód pro tablet**: 6 číslic, platí 30 minut, jen jednou, tlačítko **Vygenerovat nový kód** (starý tím přestane platit).

U každého pacienta v seznamu:

- **Kód pro tablet** (`#/kod/{id}`): nový párovací kód kdykoli,
- **Upravit** (`#/upravit/{id}`): načte poslední kartu (`GET /api/pacienti/{id}/karta`) do stejného formuláře, uloží se jako nová verze karty; ID karty nejde změnit,
- **Archivovat**: po potvrzení (`POST /api/pacienti/{id}/archivovat`) zmizí ze seznamu, tablet se odpojí, data zůstanou.

Sekce **Archiv** (`#/archiv`, nahoře v hlavičce): archivovaní pacienti a **Obnovit** – vrátí se se všemi verzemi karty, jak byly. Když kartu archivovaného pacienta nahrajete znovu přes Přidat pacienta, vznikne nový pacient s **verzí 1** a archivovaný zůstane v archivu (obnovit ho pak jde, až toho nového archivujete).

**Čas pacienta:** pacient vidí jen to, co se do jeho („simulovaného“) času stalo. Nový pacient začíná v čase `pacient.znamo_od` z karty, tedy na začátku pobytu, kdy toho v plánu moc není. Všechno kolem simulovaného času je na stránce simulace (níž), ne ve formuláři sestry: posun času i „kdy se to nemocnice dozvěděla“ (`znamo_od`). Ve formuláři se pole `znamo_od` neukazují (ve `schema.js` mají `simulace: true`), hodnota v kartě zůstane a nová položka dostane čas pacienta. U položky je jen upozornění, když ji pacient neuvidí nikdy (chybí krok průběhu, sdělení jen osobně, neuvolněný výsledek).

**Formulář:** položky se přidávají tlačítky podle typu (+ Lék, + Lačnění, + Vyšetření, + Operace…). Technická pole (ID, ordinoval…) jsou schovaná v „Pokročilé“. Vyšetření a události mají **Průběh** po krocích (objednáno → připravuje se → hotovo), nová událost dostane první krok sama.

**Náhled a odeslání pacientovi** (`#/nahled/{id}`, `src/sestra/Nahled.jsx`): uložení (nový pacient, úprava karty, nový údaj) plán neschválí. Když se plán změnil, sestra skončí na náhledu: co pacient uvidí jako „Co se změnilo“ (věty `oblast: zmena`), porovnání se současným plánem podle `klic` (nové / změněno / zmizí) a celý nový plán, kde jde opravit text věty (`PATCH /api/vety/{id}`). Pacient změny uvidí až po **Poslat pacientovi** (`POST /api/plany/{id}/schvalit`), do té doby tablet ukazuje „Váš plán se mění, zeptejte se sestry“. U nového pacienta pak následuje kód pro tablet. V seznamu je u pacienta s čekajícími změnami **Náhled a odeslání** (a štítek „Čeká na schválení“ je odkaz).

Pole formuláře jsou v `src/sestra/schema.js` podle formátu karty v backendu (`internal/karta/model.go`). Co ve formuláři není (např. hodnoty laboratoře), odejde beze změny. Stejné ID karty jako u stávajícího pacienta přidá novou verzi karty.

Potřebuje běžící backend (`../backend/FRONTEND.md`); `npm run dev` přeposílá `/api` na `127.0.0.1:8080`. Texty sestry jsou zatím jen česky, bez `t()`.

## Ovládání simulace (`/simulace.html`)

Pro porotu a tým. Čisté HTML + CSS + malý skript v jednom souboru `public/simulace.html` (bez Reactu). Výběr pacienta, krokování po událostech (◀ ▶), posuvník a přesný čas. Čas se ukládá na serveru u pacienta (`PUT /api/pacienti/{id}/sim-cas`) a nový plán k tomuto času se rovnou schválí (jako „posun času“), takže tablet pacienta ho hned dožene. Když čekají neodeslané změny od sestry, neschválí se nic. Pod tím je **Kdy se to nemocnice dozví**: všechny údaje z karty (ordinace, kroky událostí, výsledky a jejich uvolnění, pomůcky) seřazené podle `znamo_od` se štítkem „vidí“ / „za 45 min“ / „neuvidí“ vůči aktuálnímu času; klepnutí na řádek nastaví čas. Vybraný pacient je v URL (`?p=…`). Potřebuje běžící backend.

## Stránky pacienta (dole navigace)

**Párování:** při prvním otevření (a když sestra tablet odebere) tablet ukáže jen „Zadejte kód od sestry“. Kód pošle na `POST /api/pacient/parovani`, backend nastaví cookie a tablet si to pamatuje. Kód jde poslat i v adrese `/?kod=123456`. Jméno a pokoj v hlavičce jsou z backendu. **`/?demo=1`** párování přeskočí (vývoj UI bez backendu).

- **Domů** (`#/`): logo, jméno a pokoj → případně „Váš plán se mění…“ → **Co se změnilo** (po schválení nového plánu, zmizí po „Rozumím“) → **Další vás čeká** (čas a popis) → rozbalovací **Plán stravy** (jídlo a pití teď + pokyny podle času + dieta), **Léky** (podle času, odškrtávání `PUT …/vzato`). Velké **Je mi špatně** (`POST /api/pacient/upozorneni`, jde odvolat) plave nad spodní navigací na všech obrazovkách.
- **Celý plán** (`#/plan`): všechny věty po oblastech. U každé věty čas: výrazně kdy událost bude (`cas`) / odkdy pokyn začne (`od`), jinak slabě šedě `kdy` od backendu (kdy se to stalo / odkdy platí). U každé **Rozumím / Nerozumím** (`POST /api/pacient/vety/{id}/reakce`): Nerozumím ukáže jednodušší vysvětlení, po 3. pokusu (nebo když varianty dojdou) „Zavolat sestru“. Sestře se u pacienta rozsvítí oranžová ikona „Nerozumí N“ a pod jménem věty, kterým nerozumí; Rozumím ji zhasne.
- **Nastavení** (`#/nastaveni`): velikost písma (Normální / Velké / Extra velké) a jazyk, jako v PillGaze.

Všechno je ze skutečného plánu `GET /api/pacient/plan` (texty vět schválené sestrou, tablet nic nedomýšlí), obnovuje se přes SSE `/api/pacient/udalosti` a pro jistotu každých 30 s. Rozdělení na obrazovky je v `src/plan.js`, stav tabletu v `src/tablet.jsx`. Pití zvlášť od jídla backend schválně nevrací (v kartě je jen ve volném textu), proto je obojí v Plánu stravy. `?demo=1` ukáže ukázkový plán z `src/demo.js` (Petr Dvořák, 23. 11. ve 21:00).

## Jazyky

Všechny texty UI jsou v `src/i18n/cs.js` a používají se přes `t('klic')`. Angličtina (`en.js`) a ukrajinština (`uk.js`) jsou zatím prázdné, v Nastavení mají „připravujeme“. Přeložit = doplnit stejné klíče do `en.js` / `uk.js` a v `src/i18n/index.js` nastavit `hotovo: true`. Data pacienta se nepřekládají.

## Soubory

```text
src/App.jsx           hlavička, stránka podle #hash, navigace
src/pages/            Domu, CelyPlan, Nastaveni
src/components.jsx    menu, značka smí/nesmí/nevíme, řádky, lék s odškrtnutím
src/tablet.jsx        stav tabletu: spárování, plán, SSE
src/plan.js           plán z backendu → obrazovky (další, jídlo, léky, změny)
src/api.js            volání backendu z tabletu
src/demo.js           ukázkový plán pro ?demo=1
src/i18n/             texty UI (cs hotová, en a uk připravené)
src/pismo.js          velikost písma
src/ripple.js         vlna po klepnutí
src/styles/tokens.css barvy a písmo z repa design (neměnit tady)
src/styles/app.css    styly
```

Zatím chybí: hlas.
