// Testy pravidel plánovače na modelových pacientech. Spuštění: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sestavPlan, zmeny, stejnyObsah, zacatek, cisti } from '../src/mock/planner.js';

const karta = (n) => JSON.parse(readFileSync(new URL(`../src/mock/karty/${n}.json`, import.meta.url)));
const p001 = karta('pacient_001_jan_novak');
const p002 = karta('pacient_002_petr_dvorak');
const p003 = karta('pacient_003_lucie_markova');
const p005 = karta('pacient_005_marie_novotna');

const jidlo = (vety) => vety.find((v) => v.klic === 'jidlo_piti');
const vse = (vety) => vety.map((v) => `${v.text} ${v.podrobnosti ?? ''} ${v.jednodussi.join(' ')}`).join('\n');

test('věta o jídle a pití je vždy právě jedna', () => {
  for (const k of [p001, p002, p003, p005]) {
    for (const t of ['2026-11-23T08:00:00+01:00', '2026-11-23T16:00:00+01:00', '2026-11-24T06:00:00+01:00']) {
      assert.equal(sestavPlan(k, [], t).filter((v) => v.klic === 'jidlo_piti').length, 1);
    }
  }
});

test('002 v noci před operací: nalačno, odjezd na sál v 7:30', () => {
  const vety = sestavPlan(p002, [], '2026-11-24T01:00:00+01:00');
  assert.equal(jidlo(vety).stav, 'ne');
  assert.match(vety.find((v) => v.oblast === 'operace').text, /v 7:30/);
});

test('002 odpoledne před operací: lačnění od půlnoci se oznámí dopředu', () => {
  const vety = sestavPlan(p002, [], '2026-11-23T16:00:00+01:00');
  assert.ok(vety.some((v) => v.klic.startsWith('lacneni:') && v.stav === 'ne'));
});

test('002 před zveřejněním programu: čas operace ještě nevíme', () => {
  const op = sestavPlan(p002, [], '2026-11-23T15:00:00+01:00').find((v) => v.oblast === 'operace');
  assert.match(op.text, /Čas ještě nevíme/);
});

test('003: operace se zvažuje → ještě nevíme, nikdy „můžete jíst“', () => {
  const vety = sestavPlan(p003, [], '2026-11-23T14:00:00+01:00');
  assert.notEqual(jidlo(vety).stav, 'ano');
  assert.equal(vety.find((v) => v.oblast === 'operace').stav, 'nevime');
});

test('003 večer: operace nebude', () => {
  const op = sestavPlan(p003, [], '2026-11-23T18:00:00+01:00').find((v) => v.oblast === 'operace');
  assert.equal(op.stav, 'ne');
});

test('001: diagnóza z nesdeleno_pacientovi se nikdy neobjeví', () => {
  const text = vse(sestavPlan(p001, [], '2026-11-25T12:00:00+01:00'));
  assert.doesNotMatch(text, /definitivní diagnóza/i);
});

test('001: výsledek CT (jen po osobním sdělení) aplikace sama neukáže', () => {
  const ct = p001.vysledky.find((v) => v.sdeleni === 'az_po_osobnim_sdeleni');
  const vety = sestavPlan(p001, [], '2026-11-25T12:00:00+01:00');
  assert.ok(!vety.some((v) => v.zdroje.includes(ct.id)));
});

test('nic, co ještě nebylo zapsané, se neukáže', () => {
  const t = '2026-11-23T14:00:00+01:00';
  const vety = sestavPlan(p002, [], t);
  const ids = new Set(vety.flatMap((v) => v.zdroje));
  for (const o of p002.ordinace) if (Date.parse(o.znamo_od) > Date.parse(t)) assert.ok(!ids.has(o.id), o.id);
});

test('výsledek před uvolněním lékařem se neukáže', () => {
  const v01 = p002.vysledky.find((v) => v.id === 'V01');
  const pred = sestavPlan(p002, [], '2026-11-23T15:30:00+01:00');
  const po = sestavPlan(p002, [], '2026-11-23T15:45:00+01:00');
  assert.ok(!pred.some((v) => v.zdroje.includes(v01.id)));
  assert.ok(po.some((v) => v.zdroje.includes(v01.id)));
});

test('živá změna: nové lačnění od sestry → nalačno a změna v plánu', () => {
  const t1 = '2026-11-23T12:00:00+01:00';
  const p1 = sestavPlan(p005, [], t1).map((v) => ({ ...v, text_puvodni: v.text }));
  const doplneno = [{
    id: 'S01', druh: 'ordinace', znamo_od: '2026-11-23T12:30:00+01:00', sdeleni: 'lze_sdelit',
    data: { typ: 'lacneni', nazev: 'Nejíst a nepít', detail: 'Horečka, čeká se na odběry.', duvod: 'Horečka.', platnost_od: '2026-11-23T12:30:00+01:00', platnost_do: null },
  }];
  const p2 = sestavPlan(p005, doplneno, '2026-11-23T13:00:00+01:00');
  assert.equal(jidlo(p2).stav, 'ne');
  assert.ok(jidlo(p2).zdroje.includes('S01'));
  assert.ok(zmeny(p2, p1).some((z) => z.klic === 'zmena:jidlo_piti'));
  assert.equal(stejnyObsah(p2, p1), false);
});

test('každá věta má zdroj, kromě „zeptejte se sestry“', () => {
  for (const k of [p001, p002, p003, p005]) {
    for (const v of sestavPlan(k, [], '2026-11-23T16:00:00+01:00')) {
      if (v.stav !== 'zeptat_se') assert.ok(v.zdroje.length > 0, v.text);
    }
  }
});

test('005: nečitelné přijetí → začátek podle prvního údaje', () => {
  assert.ok(!Number.isNaN(Date.parse(zacatek(p005))));
});

test('odkazy na id se z textu odstraní', () => {
  assert.equal(cisti('Tekutiny smí do 5:00 (O07).'), 'Tekutiny smí do 5:00.');
  assert.equal(cisti('Ordinováno (O04–O09) dnes.'), 'Ordinováno dnes.');
});
