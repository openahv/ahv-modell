// Erkennt Passwörter, die Angreifer zuerst probieren. Eine Liste mit ein paar tausend Einträgen träfe nur genau diese. Fast alle davon folgen aber
// wenigen Mustern: ein bekanntes Wort mit Jahrzahl oder Ausrufezeichen, eine Reihe auf der Tastatur, lauter Ziffern. Danach sucht diese Datei.
//
// Sie ist der Boden, auch ohne Netz. Darüber liegt der Abgleich mit gestohlenen Passwörtern in regeln.js.

const WORDS = new Set(
  `password passwort passwd parola motdepasse kennwort geheim geheimnis secret login admin administrator root user benutzer test tester testing gast guest
  welcome willkommen letmein changeme default access master mustang system server computer internet windows microsoft google apple iphone android samsung
  facebook instagram twitter linkedin youtube netflix spotify amazon whatsapp pokemon minecraft fortnite roblox starwars matrix batman superman spiderman
  ironman naruto dragon dragonball monkey tiger lion panther eagle falcon phoenix shadow hunter killer ninja samurai warrior wizard merlin gandalf
  sunshine princess prinzessin prinz queen king angel engel butterfly flower blume rainbow cookie chocolate schokolade cheese banana orange pepper ginger
  coffee kaffee whiskey corvette ferrari porsche mercedes harley yamaha honda toyota football fussball soccer baseball basketball hockey tennis golf
  liverpool arsenal chelsea manchester barcelona realmadrid juventus inter milan bayern borussia dortmund schalke werder fcbasel fcz grasshopper youngboys
  servette sion lugano davos ambri zscliions federer wawrinka nadal ronaldo messi zidane beckham
  iloveyou loveyou lovely love iloveu ichliebedich liebe liebling schatz schatzi schaetzli hase haesli maus mausi spatz baer teddy teddybear kuss herz
  hallo hallohallo hello helloworld gruezi hoi sali servus moin tschuess danke bitte merci bonjour ciao
  sommer winter fruehling herbst summer spring autumn januar februar maerz april mai juni juli august september oktober november dezember january february
  march june july october december montag dienstag mittwoch donnerstag freitag samstag sonntag monday friday sunday
  schweiz suisse svizzera switzerland helvetia zuerich zurich basel bern luzern genf geneve lausanne winterthur stgallen zug thun chur aarau solothurn
  matterhorn edelweiss alpen deutschland berlin hamburg muenchen koeln frankfurt oesterreich wien austria paris london newyork america california
  michael michelle jennifer jessica ashley amanda daniel daniela thomas andreas andrea martin martina peter petra stefan stefanie stephan sandra sabrina
  claudia nicole patrick patricia robert roberto christian christine marco maria marie anna laura lara lisa julia sarah sara david simon simone kevin
  jordan charlie george william alexander alexandra sebastian matthias markus benjamin oliver philipp anthony joshua matthew andrew nicholas samantha
  donald freedom freiheit whatever trustno nothing nichts qwerty qwertz azerty asdf yxcvbn zxcvbn jesus christus gott blessed forever family familie
  mother mutter mama papa vater father brother bruder sister schwester baby babygirl friend friends freund freunde snoopy tigger bailey buster maggie
  rocky lucky happy smile sweet sexy hottie rockyou metallica slipknot nirvana eminem beatles guitar gitarre music musik
  rente rentner pension ahv sozialversicherung beispiel example muster mustermann passwortsicher sicher sicherheit security abc abcabc`
    .split(/\s+/)
    .filter(Boolean),
);
// Reihen, schräge Reihen und Zickzack auf der Tastatur, mit Z und Y an beiden Orten
const ROWS =
  `1234567890 qwertyuiop qwertzuiop azertyuiop asdfghjkl yxcvbnm zxcvbnm abcdefghijklmnopqrstuvwxyz 1qaz2wsx3edc4rfv5tgb 1qay2wsx3edc4rfv5tgb
  qazwsxedcrfvtgb qaywsxedcrfvtgb 1q2w3e4r5t6y7u8i9o0p 1q2w3e4r5t6z7u8i9o0p q1w2e3r4t5y6u7i8 q1w2e3r4t5z6u7i8 zaq12wsxcde3 yaq12wsxcde3`.split(/\s+/);
const reversed = (text) => [...text].reverse().join("");
const RUNS = [...ROWS, ...ROWS.map(reversed)];
const EXTRA = 5; // so viel darf neben einem bekannten Wort stehen, ohne dass es etwas nützt: «2027!» oder «123..»

const LOOKS_LIKE = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", "@": "a", $: "s", "!": "i", "€": "e" };
const PLAIN = { ä: "ae", ö: "oe", ü: "ue", ß: "ss" };
const lettersOf = (text) => text.replace(/[^a-z]/g, "");

// Besteht der Text aus Stücken von Tastaturreihen mit mindestens drei Zeichen?
function isRun(text) {
  let rest = text;
  while (rest) {
    const length = Math.max(...RUNS.map((run) => [...Array(rest.length + 1).keys()].findLast((n) => run.includes(rest.slice(0, n)))));
    if (length < Math.min(3, rest.length)) return false;
    rest = rest.slice(length);
  }
  return true;
}

/** @param {string} password */
export function isCommon(password) {
  const text = password
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[äöüß]/g, (sign) => PLAIN[sign]);
  if (/^(.{1,4})\1+$/u.test(text)) return true; // «aaaaaaaa», «12341234», «abcabcabc»
  if (/^[\d\s./:+-]+$/.test(text) && text.replace(/\D/g, "").length <= 13) return true; // Datum, Telefon, Reihe
  if (isRun(text.replace(/[^a-z0-9]/g, "")) && text.length <= 16) return true;
  for (const spelled of [text, text.replace(/[013457@$!€]/g, (sign) => LOOKS_LIKE[sign])]) {
    // Ziffern und Zeichen am Rand weg, damit aus «Sommer2027!» wieder «sommer» wird
    for (const core of [spelled.replace(/^[^a-z]+|[^a-z]+$/g, ""), lettersOf(text), lettersOf(spelled)])
      if (WORDS.has(core) && text.length - core.length <= EXTRA) return true;
  }
  return false;
}
