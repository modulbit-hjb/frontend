// Ukázkový pacient ze zadání: Petr Dvořák (FIKT-002), večer před plánovanou operací kýly
// (pondělí 23. 11., po vyšetření anesteziologem). Všechno je z jeho karty
// (.plan/…/02_Pacienti/pacient_002_petr_dvorak.json), `zdroj` = id údaje v kartě.
// Nic se nedomýšlí: co v kartě není, tu není.

export const pacient = {
  jmeno: 'Petr Dvořák',
  pokoj: '9',

  // Další vás čeká
  dalsi: {
    kdy: 'Úterý 24. 11.',
    cas: '7:30',
    co: 'Odvoz na operaci tříselné kýly',
    popis: 'Jste první na řadě na sále 3. Na operaci vás odveze personál.',
    zdroj: ['U06'],
  },

  // Smíte jíst a pít? (bezpečnostní údaj – vždy vidět i v zavřeném menu)
  jidlo: {
    ted: { smi: true, text: 'Teď můžete jíst i pít.' },
    pravidla: [
      { cas: 'Do půlnoci', text: 'Můžete jíst běžné jídlo. Poslední jídlo nejpozději do půlnoci.', smi: true, zdroj: ['O01'] },
      { cas: 'Od půlnoci', text: 'Už nic nejezte.', smi: false, zdroj: ['O05'] },
      { cas: 'Do 5:00', text: 'Pít smíte jen čiré tekutiny: vodu nebo čaj bez mléka.', smi: true, zdroj: ['O07'] },
      { cas: 'Od 5:00', text: 'Nepijte nic, ani vodu. Jen doušek vody k ranním tabletám.', smi: false, zdroj: ['O07'] },
    ],
    proc: 'Operace bude v celkové anestezii.',
  },

  // Plán stravy (dieta podle dietního systému FN Brno)
  strava: {
    dieta: 'Racionální (běžná) strava, dieta č. 3',
    text: 'Máte předepsanou běžnou nemocniční stravu bez zvláštního dietního omezení.',
    zdroj: ['O01'],
  },

  // Léky
  leky: [
    { nazev: 'Metoprolol 50 mg', kdy: 'Zítra ráno v 6:00, s douškem vody', naCo: 'krevní tlak a srdce', vzit: true, zdroj: ['O04'] },
    { nazev: 'Midazolam 7,5 mg', kdy: 'Zítra v 6:30, s douškem vody', naCo: 'zklidnění před operací', vzit: true, novy: true, zdroj: ['O08'] },
    { nazev: 'Zolpidem 10 mg', kdy: 'Dnes večer, jen když nemůžete spát, nejpozději ve 22:00', naCo: 'spánek', vzit: true, novy: true, zdroj: ['O09'] },
    {
      nazev: 'Ramipril 5 mg',
      kdy: 'Zítra ráno ho neberte',
      naCo: 'krevní tlak',
      vzit: false,
      proc: 'Sestra vám ráno změří tlak. Dostanete ho, jen pokud bude tlak vysoký.',
      zdroj: ['O06'],
    },
  ],
};
