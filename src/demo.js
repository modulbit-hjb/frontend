// Ukázkový plán pro /?demo=1 (vývoj UI bez backendu). Stejný tvar jako GET /api/pacient/plan,
// texty podle backend/internal/plan/testdata/snapshoty/002.txt: Petr Dvořák, 23. 11. ve 21:00.
// `kdy` podle karty backend/sample-patients/pacient_002 (platnost_od, uvolnění výsledku).

const v = (id, oblast, stav, text, extra = {}) => ({
  id, oblast, stav, text, zdroje: [], jednodussi: [], cas: null, od: null, do: null, kdy: null, nazev: null, duvod: null, lek: null, vzato: null, ...extra,
});

export const demoJa = { jmeno: 'Petr Dvořák', pokoj: '9', sim_cas: '2026-11-23T21:00:00+01:00' };

export const demoPlan = {
  meni_se: false,
  schvaleno_at: '2026-11-23T21:00:00+01:00',
  sim_cas: demoJa.sim_cas,
  dalsi: 'op',
  vety: [
    // Jako z backendu: předpona + text věty plánu se stejnými zdroji (tablet z toho pozná štítek „Nové“ u l1).
    v('z1', 'zmena', null, 'Nově: Nový lék Zolpidem 10 mg (ústy): při potřebě na spaní, nejpozději ve 22:00. Je na: spánek před operací.', { zdroje: ['O09'], nazev: 'Zolpidem 10 mg' }),
    v('j0', 'jidlo_piti', 'ano', 'Smíte jíst podle své diety: Racionální (běžná).', { kdy: '2026-11-23T13:00:00+01:00' }),
    v('j1', 'jidlo_piti', 'ne', 'Od půlnoci (v úterý 24. 11. od 0:00): Nejíst od půlnoci. Od 24:00 bez tuhé stravy. Tekutiny smí do 24. 11. do 5:00.', {
      od: '2026-11-24T00:00:00+01:00', nazev: 'Nejíst od půlnoci', duvod: 'Operace v celkové anestezii.',
    }),
    v('j2', 'jidlo_piti', 'ne', 'V úterý 24. 11. od 5:00: Nepít od 5:00. Do 5:00 smí pít čiré tekutiny — vodu nebo čaj bez mléka. Potom už nic, ani vodu, kromě doušku vody k ranním tabletám.', {
      od: '2026-11-24T05:00:00+01:00', nazev: 'Nepít od 5:00', duvod: 'Operace v celkové anestezii.',
    }),
    v('d1', 'dieta', 'ano', 'Máte dietu č. 3: Racionální (běžná). Běžná strava. Poslední jídlo nejpozději do půlnoci. Platí do půlnoci (do 0:00).', { nazev: 'Racionální', do: '2026-11-24T00:00:00+01:00', kdy: '2026-11-23T13:00:00+01:00' }),
    v('m1', 'mobilita', 'ano', 'Můžete se volně pohybovat. Bez omezení. Platí v úterý 24. 11. do 7:30.', { kdy: '2026-11-23T13:00:00+01:00' }),
    v('op', 'operace', 'ano', 'Plánovaná operace tříselné kýly: připravuje se. Odvoz na sál: v úterý 24. 11. v 7:30.', {
      cas: '2026-11-24T07:30:00+01:00', nazev: 'Plánovaná operace tříselné kýly',
    }),
    v('k1', 'konzilia', 'nevime', 'Konzilium internisty: ještě nevíme, jestli bude.', { nazev: 'Konzilium internisty' }),
    v('u1', 'ct_uzv', 'ano', 'Ultrazvuk břicha: objednáno. Přesný čas zatím nevíme.', { nazev: 'Ultrazvuk břicha' }),
    v('p1', 'priprava', 'ano', 'V úterý 24. 11. od 6:30 nový lék Midazolam 7,5 mg (premedikace) (ústy): jednorázově zítra v 6:30 s douškem vody. Je na: zklidnění před operací.', {
      od: '2026-11-24T06:30:00+01:00', nazev: 'Midazolam 7,5 mg (premedikace)',
      lek: { cesta: 'ústy', davkovani: 'jednorázově zítra v 6:30 s douškem vody', ucel: 'zklidnění před operací', duvod_stavu: null, novy: true }, vzato: false,
    }),
    v('l1', 'leky', 'ano', 'Nový lék Zolpidem 10 mg (ústy): při potřebě na spaní, nejpozději ve 22:00. Je na: spánek před operací.', {
      zdroje: ['O09'], do: '2026-11-23T22:00:00+01:00', kdy: '2026-11-23T21:00:00+01:00', nazev: 'Zolpidem 10 mg',
      lek: { cesta: 'ústy', davkovani: 'při potřebě na spaní, nejpozději ve 22:00', ucel: 'spánek před operací', duvod_stavu: null, novy: true }, vzato: false,
    }),
    v('l2', 'leky', 'ano', 'Lék Metoprolol 50 mg (ústy): 1 tableta ráno. Užívat i v den operace — ráno v 6:00 s douškem vody. Je na: krevní tlak a srdeční rytmus.', {
      nazev: 'Metoprolol 50 mg', kdy: '2026-11-23T13:00:00+01:00',
      lek: { cesta: 'ústy', davkovani: '1 tableta ráno', ucel: 'krevní tlak a srdeční rytmus', duvod_stavu: 'Užívat i v den operace — ráno v 6:00 s douškem vody.', novy: false }, vzato: false,
    }),
    v('l3', 'leky', 'ne', 'Od půlnoci (v úterý 24. 11. od 0:00) bude lék Ramipril 5 mg (ústy) pozastavený. Ráno v den operace se podle anesteziologa podává, jen pokud je systolický tlak krve vyšší než 150 mmHg. Tlak změří sestra.', {
      od: '2026-11-24T00:00:00+01:00', nazev: 'Ramipril 5 mg',
      lek: { cesta: 'ústy', davkovani: null, ucel: 'krevní tlak', duvod_stavu: 'Ráno v den operace se podle anesteziologa podává, jen pokud je systolický tlak krve vyšší než 150 mmHg. Tlak změří sestra.', novy: false },
    }),
    v('v1', 'vysledky', 'ano', 'Předoperační odběry: Bez překážek k operaci.', { nazev: 'Předoperační odběry', kdy: '2026-11-23T15:40:00+01:00' }),
  ],
};

// Dětský režim v demu (/?demo=1&dite=1): stejný plán, jak by ho sestra schválila pro dítě (8 let,
// bojí se krve a jehel). Texty jsou ukázka toho, co připraví AI (backend internal/parafraze):
// stejné časy, nic navíc. Pole z karty (nazev, lek) jen když je text obsahuje, jako na backendu.
const DETSKE = {
  z1: 'Nově: od 21:00 můžeš dostat lék na spaní. Nejpozději ve 22:00.',
  j0: 'Teď můžeš jíst normální jídlo.',
  j1: 'Od půlnoci (v úterý 24. 11. od 0:00) už nic nejez. Pít smíš do 24. 11. do 5:00.',
  j2: 'V úterý 24. 11. od 5:00 už nic nepij, ani vodu. Jen malý doušek vody k ranním tabletám. Do 5:00 smíš pít vodu nebo čaj bez mléka.',
  d1: 'Do půlnoci (do 0:00) jíš normální jídlo. Poslední jídlo sníš nejpozději do půlnoci.',
  m1: 'Můžeš chodit, kam chceš. Platí to v úterý 24. 11. do 7:30.',
  op: 'V úterý 24. 11. v 7:30 tě odvezou na operaci. Doktoři teď všechno chystají.',
  k1: 'Ještě nevíme, jestli za tebou přijde další doktor.',
  u1: 'Doktor se ti podívá na bříško ultrazvukem. Přesný čas zatím nevíme.',
  p1: 'V úterý 24. 11. v 6:30 dostaneš lék, abys byl před operací klidný. Zapiješ ho douškem vody.',
  l1: 'Když nebudeš moct usnout, můžeš dostat lék na spaní. Nejpozději ve 22:00.',
  l2: 'Ráno dostaneš 1 tabletu na srdce a tlak. I v den operace, ráno v 6:00 s douškem vody.',
  l3: 'Od půlnoci (v úterý 24. 11. od 0:00) lék na tlak zatím nebudeš brát. Ráno rozhodne doktor podle tlaku, který ti změří sestra.',
  v1: 'Výsledky z vyšetření před operací: operaci nic nebrání.',
};

export const demoDite = { je: true, vek: 8, rucne: null, profil: ['strach_krev'] };

/** Demo plán s dětskými texty. */
export const demoPlanDite = () => ({
  ...structuredClone(demoPlan),
  dite: demoDite,
  vety: demoPlan.vety.map((x) => (DETSKE[x.id] ? { ...x, text: DETSKE[x.id], nazev: null, duvod: null, lek: x.lek && { ...x.lek, cesta: null, davkovani: null, ucel: null, duvod_stavu: null, novy: false } } : x)),
});
