// Tok mock serveru: nahrání karty → schválení → párování → živá změna → „co se změnilo“.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// localStorage v Node neexistuje – stačí jednoduchá náhrada.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const s = await import('../src/mock/server.js');
s.channel?.unref?.(); // ať BroadcastChannel nedrží Node proces naživu
const karta = JSON.parse(readFileSync(new URL('../src/mock/karty/pacient_002_petr_dvorak.json', import.meta.url)));

test('celý tok sestra → tablet', async () => {
  const { pacient_id: id, novy } = await s.nahratKartu(karta);
  assert.equal(novy, true);

  // Tablet bez párování nic nevidí.
  await assert.rejects(s.planPacientaProTablet(), /unauthorized/);

  let d = await s.nastavitCas(id, '2026-11-23T16:45:00+01:00');
  assert.ok(d.koncept);
  d = await s.schvalit(d.koncept.id, { schvalil: 'Test' });
  assert.equal(d.koncept, null);

  // Párování kódem, kód jde použít jen jednou.
  const { kod } = await s.vytvoritKod(id);
  await s.sparovat(kod);
  await assert.rejects(s.sparovat(kod), /invalid_code/);
  let tablet = await s.planPacientaProTablet();
  assert.equal(tablet.ceka_zmena, false);
  assert.equal(tablet.plan.vety.find((v) => v.klic === 'jidlo_piti').stav, 'ano');
  assert.ok(!('text_puvodni' in tablet.plan.vety[0]), 'tablet nedostane interní pole');

  // Posun času beze změny obsahu → schválí se samo, žádný koncept.
  d = await s.nastavitCas(id, '2026-11-23T16:50:00+01:00');
  assert.equal(d.koncept, null);

  // Živá změna: horečka → lačnění. Tablet vidí „plán se mění“ a pořád starý schválený plán.
  d = await s.pridatZaznam(id, {
    druh: 'ordinace',
    data: { typ: 'lacneni', nazev: 'Nejíst a nepít', duvod: 'Máte zvýšenou teplotu.', platnost_od: '2026-11-23T16:50:00+01:00', platnost_do: null },
    znamo_od: '2026-11-23T16:50:00+01:00',
    sdeleni: 'lze_sdelit',
  });
  assert.ok(d.koncept);
  assert.ok(d.koncept.vety.some((v) => v.oblast === 'zmena' && v.klic === 'zmena:jidlo_piti'));
  tablet = await s.planPacientaProTablet();
  assert.equal(tablet.ceka_zmena, true);
  assert.equal(tablet.plan.vety.find((v) => v.klic === 'jidlo_piti').stav, 'ano');

  // Úprava věty v konceptu a schválení → tablet dostane nový plán s upraveným textem.
  const veta = d.koncept.vety.find((v) => v.klic === 'jidlo_piti');
  d = await s.upravitVetu(veta.id, { text: 'Teď nic nejezte a nepijte.' });
  d = await s.schvalit(d.koncept.id, { schvalil: 'Test' });
  tablet = await s.planPacientaProTablet();
  assert.equal(tablet.ceka_zmena, false);
  const jidlo = tablet.plan.vety.find((v) => v.klic === 'jidlo_piti');
  assert.equal(jidlo.stav, 'ne');
  assert.equal(jidlo.text, 'Teď nic nejezte a nepijte.');
  assert.ok(jidlo.zdroje.includes('S01'));

  // Reakce a upozornění.
  assert.equal((await s.reagovat(jidlo.id, 'nerozumim')).pokus, 1);
  assert.equal((await s.reagovat(jidlo.id, 'nerozumim')).pokus, 2);
  await s.upozornit('je_mi_zle');
  const up = await s.seznamUpozorneni();
  assert.equal(up.length, 1);
  assert.equal(up[0].pacient.pokoj, '9');
  const [souhrn] = await s.seznamPacientu();
  assert.equal(souhrn.nerozumi, 1);

  // Zrušení párování → tablet zase nic nevidí.
  await s.zrusitParovani(id);
  await assert.rejects(s.planPacientaProTablet(), /unauthorized/);

  // Nová verze karty stejného pacienta = verze 2, ne nový pacient.
  const v2 = await s.nahratKartu(karta);
  assert.equal(v2.novy, false);
  assert.equal(v2.verze, 2);
});
