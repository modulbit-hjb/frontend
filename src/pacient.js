// Ukázkový pacient ze zadání: Petr Dvořák (FIKT-002), večer před plánovanou operací kýly
// (pondělí 23. 11. ve 21:00, po vyšetření anesteziologem). Všechno je z jeho karty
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
    jist: {
      ted: true,
      pravidla: [
        { cas: 'Do půlnoci', text: 'Běžné jídlo. Poslední jídlo nejpozději do půlnoci.', smi: true, zdroj: ['O01'] },
        { cas: 'Od půlnoci', text: 'Už nic nejezte.', smi: false, zdroj: ['O05'] },
      ],
    },
    pit: {
      ted: true,
      pravidla: [
        { cas: 'Do 5:00', text: 'Jen čiré tekutiny: voda nebo čaj bez mléka.', smi: true, zdroj: ['O05', 'O07'] },
        { cas: 'Od 5:00', text: 'Nic, ani vodu. Jen doušek vody k ranním tabletám.', smi: false, zdroj: ['O07'] },
      ],
    },
    proc: 'Operace bude v celkové anestezii.',
  },

  // Plán stravy (dieta podle dietního systému FN Brno)
  strava: {
    dieta: 'Racionální (běžná) strava, dieta č. 3',
    text: 'Máte předepsanou běžnou nemocniční stravu bez zvláštního dietního omezení.',
    zdroj: ['O01'],
  },

  // Léky seřazené podle času. První skupina (ted: true) platí teď.
  leky: [
    {
      ted: true,
      cas: 'Teď',
      kdy: 'do 22:00',
      polozky: [
        { nazev: 'Zolpidem 10 mg', jak: 'Jen když nemůžete spát.', naCo: 'spánek', vzit: true, novy: true, zdroj: ['O09'] },
      ],
    },
    {
      cas: '6:00',
      kdy: 'zítra ráno',
      polozky: [
        { nazev: 'Metoprolol 50 mg', jak: 'S douškem vody.', naCo: 'krevní tlak a srdce', vzit: true, zdroj: ['O04'] },
        {
          nazev: 'Ramipril 5 mg',
          jak: 'Tento lék ráno neberte.',
          naCo: 'krevní tlak',
          vzit: false,
          proc: 'Sestra vám ráno změří tlak. Dostanete ho, jen pokud bude tlak vysoký.',
          zdroj: ['O06'],
        },
      ],
    },
    {
      cas: '6:30',
      kdy: 'zítra ráno',
      polozky: [
        { nazev: 'Midazolam 7,5 mg', jak: 'S douškem vody.', naCo: 'zklidnění před operací', vzit: true, novy: true, zdroj: ['O08'] },
      ],
    },
  ],
};
