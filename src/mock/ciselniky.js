// Číselníky z podkladů FN Brno (04_Podklady_chirurgie). Na serveru jsou to tabulky
// `dieta` a `ct_faze` (schema.sql). Texty jsou doslova z podkladů.

/** Dietní systém FN Brno: kód → název a text pro pacienta. */
export const DIETY = {
  '0S': { nazev: 'čajová', text: 'Momentálně máte povoleny pouze určené tekutiny, například čaj. Jiné nápoje nebo jídlo konzumujte až po souhlasu zdravotnického personálu.' },
  '1S/B': { nazev: 'bujón', text: 'Vaše strava je zatím omezena na bujón podle ordinace lékaře. Jedná se o součást postupného zavádění stravy.' },
  0: { nazev: 'tekutá', text: 'Dostáváte tekutou stravu, zpravidla ve třech miskách. Zatím nejezte běžná pevná jídla.' },
  '0CH': { nazev: 'tekutá chirurgická', text: 'Dostáváte tekutou stravu upravenou pro chirurgické pacienty. Její složení se liší od běžné tekuté diety.' },
  1: { nazev: 'mletá', text: 'Můžete jíst jídla upravená do měkké, mleté konzistence, která se snadněji konzumují.' },
  2: { nazev: 'šetřící', text: 'Dostáváte jídla připravená šetrným způsobem tak, aby co nejméně zatěžovala trávicí systém.' },
  3: { nazev: 'racionální (běžná)', text: 'Máte předepsanou běžnou nemocniční stravu bez zvláštního dietního omezení.' },
  '3N': { nazev: 'nenadýmavá', text: 'Dostáváte stravu s omezením potravin, které mohou způsobovat zvýšenou tvorbu plynů ve střevech.' },
  4: { nazev: 's omezením tuků', text: 'Vaše strava obsahuje omezené množství tuků. Jídla jsou připravována s ohledem na toto omezení.' },
  5: { nazev: 'bezezbytková', text: 'Dostáváte stravu s omezením vlákniny a nestravitelných zbytků, aby se snížilo množství střevního obsahu.' },
  9: { nazev: 'diabetická', text: 'Dostáváte stravu určenou pacientům s cukrovkou, s kontrolovaným množstvím a rozložením sacharidů.' },
  11: { nazev: 'redukční', text: 'Vaše strava má upravenou energetickou hodnotu s cílem omezit příjem energie.' },
  14: { nazev: 'výběrová', text: 'Máte předepsanou výběrovou stravu. Konkrétní výběr jídel a případná omezení Vám sdělí zdravotnický personál.' },
};

/**
 * Texty k CT břicha podle stavu vyšetření (CT_bricha_podklady.docx, kap. 2).
 * Kontrast jen když je v kartě `kontrast: "ano"` (nesmí se tvrdit, dokud není potvrzený).
 */
export const CT_FAZE = {
  indikovano: 'Lékař Vám doporučil CT vyšetření břicha. Pomůže podrobněji zjistit příčinu Vašich obtíží a rozhodnout o další léčbě.',
  objednano: 'Vaše CT vyšetření bylo požadováno. Přesný čas vyšetření závisí na naléhavosti Vašeho stavu a na aktuálních možnostech radiologického pracoviště. Personál Vás bude informovat, jakmile bude znám další postup.',
  pripravuje_se: 'Před CT Vám položíme několik otázek důležitých pro bezpečnost vyšetření. Odpovězte prosím co nejpřesněji.',
  transport: 'Na vyšetření Vás dopraví zdravotnický personál. Vyčkejte prosím na jeho pokyny.',
  probiha: 'Budete ležet na vyšetřovacím stole, který se pohybuje skrz přístroj. Vyšetření nebolí. Personál Vás bude sledovat a může Vás požádat, abyste na chvíli zadržel(a) dech.',
  dokonceno: 'CT vyšetření skončilo. Lékař se seznámí s výsledkem a vysvětlí Vám další postup. Pokud se necítíte dobře, ihned to sdělte personálu.',
};
CT_FAZE.snimky_dostupne = CT_FAZE.dokonceno;
CT_FAZE.vysledek_dostupny = CT_FAZE.dokonceno;

export const CT_KONTRAST =
  'Při vyšetření Vám může být do žíly podána kontrastní látka, díky které jsou některé struktury lépe viditelné. Při podání můžete krátce pocítit teplo nebo zvláštní chuť v ústech.';
