# planno · frontend

Denní plán pacienta (Hack Jak Brno 2026, výzva FN Brno). Webová aplikace pro **sestru** (desktop) a **tablet pacienta** u lůžka.

Stack: React 18 + Vite, react-router-dom, obyčejné CSS (`src/styles/`), stejně jako PillGaze. Barvy, písmo a logo jsou z repa [`design`](https://github.com/modulbit-hjb/design).

## Spuštění

Potřebujete Node.js 18+.

```bash
npm install
VITE_MOCK_API=true npm run dev    # bez backendu, data v prohlížeči
```

- `http://localhost:5173/sestra`: sestra. V mock režimu klikněte na **Nahrát 5 modelových pacientů z podkladů**.
- `http://localhost:5173/pacient`: tablet. Spárujte ho kódem z detailu pacienta (záložka **Tablet**).

V mock režimu běží „server“ přímo v prohlížeči (`src/mock/`) a data jsou v `localStorage`. Sestra a tablet se vidí, když jsou ve dvou záložkách **stejného** prohlížeče (BroadcastChannel). Tablet na jiném zařízení potřebuje skutečný backend.

### S backendem

Do `.env.local` (není v gitu):

```
API_URL=http://localhost:8080
```

a `npm run dev` bez `VITE_MOCK_API`. Vite přepošle `/api/...` na backend (i websocket), takže cookie pacienta je first-party a neřeší se CORS. Kontrakt je v [docs/API.md](docs/API.md).

```bash
npm test         # pravidla plánovače a tok mock serveru
npm run build    # produkční build do dist/
```

## Obrazovky

**Sestra** (`/sestra`, bez přihlášení: vědomé zjednodušení, přihlášení je mimo zadání)

- seznam pacientů: stav plánu (čeká / schváleno), kdo nerozumí (oranžová), kdo volá (červená), tablet
- detail: náhled plánu přesně jako na tabletu, klik na větu → zdroj z karty + úprava textu, **Schválit**, porovnání se schváleným plánem
- nový údaj (živá změna), nová verze karty, párování tabletu (QR + 6místný kód), archivace
- simulace: výběr pacienta, posuvník času, krokování po událostech
- vyskakovací upozornění „Je mi špatně“ / „Zavolat sestru“

**Pacient** (`/pacient`)

- bez spárování jen „Naskenujte QR kód nebo zadejte kód od sestry“
- hlavní obrazovka: **Jídlo a pití vždy nahoře**, nejbližší zákrok, léky, ostatní oblasti s údaji, „Co se změnilo“
- celý plán: devět oblastí v pevném pořadí
- rozkliknutá karta: víc informací, Rozumím / Nerozumím (jednodušší vysvětlení, po 3. pokusu „Zavolat sestru“)
- hlas: každá karta i celý plán, „Přečíst“ a „Pomaleji“ (Web Speech API, česky)
- velké tlačítko **Je mi špatně**, nastavení velikosti textu a rychlosti hlasu
- čeká-li nový plán na schválení: „Váš plán se mění, zeptejte se sestry“ a u jídla „Zeptejte se sestry“

## Struktura

```text
src/
  App.jsx                 routy /sestra a /pacient
  api.js                  volání backendu (+ přepnutí na mock)
  live.js                 obnovování dat: polling (pacient 15 s), websocket (sestra), mock kanál
  plan.js                 oblasti a stavy plánu (sdílené)
  lib/                    čas (Europe/Prague), hlas, nastavení
  components/plan/        karty plánu – stejné u pacienta i v náhledu sestry
  pages/sestra/           seznam, detail, simulace, nový údaj, párování
  pages/pacient/          párování, hlavní obrazovka, celý plán, detail karty, nastavení
  mock/planner.js         PLÁNOVAČ: karta + čas → věty (referenční implementace pro backend)
  mock/server.js          mock backendu nad localStorage
  mock/ciselniky.js       dietní systém a texty k CT z podkladů FN
  mock/karty/             modeloví pacienti 001–005 (smyšlení)
docs/API.md               kontrakt pro backend
test/                     node --test
```
