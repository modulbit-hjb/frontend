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

  // Celý plán: všechno podle času, rozdělené na dny. typ = lek | jidlo | piti | operace,
  // ano = smí / má udělat (true), nesmí (false), null = jen informace.
  celyPlan: [
    {
      den: 'Dnes, pondělí 23. 11.',
      body: [{ cas: 'Teď', kdy: 'do 22:00', typ: 'lek', text: 'Zolpidem 10 mg na spaní, jen když nemůžete spát.', ano: true, zdroj: ['O09'] }],
    },
    {
      den: 'Zítra, úterý 24. 11.',
      body: [
        { cas: '0:00', typ: 'jidlo', text: 'Od půlnoci už nic nejezte.', ano: false, zdroj: ['O05'] },
        { cas: '5:00', typ: 'piti', text: 'Od 5:00 nepijte nic, ani vodu. Jen doušek vody k ranním tabletám.', ano: false, zdroj: ['O07'] },
        { cas: '6:00', typ: 'lek', text: 'Metoprolol 50 mg s douškem vody.', ano: true, zdroj: ['O04'] },
        { cas: '6:00', typ: 'lek', text: 'Ramipril 5 mg neberte. Sestra vám změří tlak.', ano: false, zdroj: ['O06'] },
        { cas: '6:30', typ: 'lek', text: 'Midazolam 7,5 mg s douškem vody, na zklidnění před operací.', ano: true, zdroj: ['O08'] },
        { cas: '7:30', typ: 'operace', text: 'Odvoz na operaci tříselné kýly. Jste první na řadě na sále 3.', ano: null, zdroj: ['U06'] },
      ],
    },
  ],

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
