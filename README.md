# planno · frontend

Denní plán pacienta (Hack Jak Brno 2026, výzva FN Brno). Zatím jedna obrazovka pro tablet pacienta.

```bash
npm install
npm run dev      # http://localhost:5173
```

## Co je na obrazovce

1. malé logo planno, jméno a pokoj
2. **Další vás čeká**: čas a popis nejbližší události
3. rozbalovací menu **Plán stravy**, **Léky** (vezměte si / neberte) a **Smím jíst a pít?**
4. velké červené tlačítko **Je mi špatně** (jde odvolat, kdyby se pacient uklikl)
5. dole navigace: **Domů**, **Celý plán**, vpravo **Nastavení** (Celý plán a Nastavení jsou zatím prázdné stránky, přepínají se přes `#/plan`, `#/nastaveni`)

Ukázkový pacient je Petr Dvořák ze zadání (karta 002), večer před operací. Data jsou v `src/pacient.js` a u každé položky je `zdroj` = id údaje v kartě.

## Soubory

```text
src/pacient.js        data pacienta (z karty, nic domyšlené)
src/App.jsx           obrazovka
src/styles/tokens.css barvy a písmo z repa design (neměnit tady)
src/styles/app.css    styly
```

Zatím chybí: napojení na backend (tlačítko „Je mi špatně“ nic neodesílá), hlas, schválení sestrou.
