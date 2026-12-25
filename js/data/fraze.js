// The live app's eight lessons, copied verbatim from its `const LESSONS` (the old single page).
// Shown in Deník → Fráze as a phrasebook with the old quiz; results stay in "nem.scores"
// ({ lessonId: percent }), so progress made in the old app shows up unchanged.
//
// One lesson: id (the key in nem.scores), title, sub, scen (the old app's conversation scenario,
// kept for compatibility), tip, p = phrases as [German, Czech, pronunciation].
// Do not reword: the old app must find the same ids if it is ever restored from backup.

export const LESSONS = [
 {id:"pozdravy", title:"Pozdravy a představení", sub:"Hallo, Guten Tag, Ich heiße…", scen:"seznameni",
  tip:"„Sie“ s velkým S je vykání, „du“ tykání. S cizími dospělými vždy začněte se „Sie“.",
  p:[["Hallo!","Ahoj!","halo"],["Guten Morgen!","Dobré ráno!","gútn morgn"],["Guten Tag!","Dobrý den!","gútn ták"],["Guten Abend!","Dobrý večer!","gútn ábnt"],["Wie heißen Sie?","Jak se jmenujete?","ví hajsn zí"],["Ich heiße Jana.","Jmenuji se Jana.","ich hajse jana"],["Woher kommen Sie?","Odkud jste?","vohér komn zí"],["Ich komme aus Tschechien.","Jsem z Česka.","ich kome aus čechijen"],["Freut mich!","Těší mě!","frojt mich"],["Wie geht es Ihnen?","Jak se máte?","ví gét es ínen"],["Auf Wiedersehen!","Na shledanou!","auf vídrzén"],["Tschüss!","Ahoj! (při loučení)","čys"]]},
 {id:"dorozumeni", title:"Zdvořilost a dorozumění", sub:"Bitte, Danke, Ich verstehe nicht", scen:"volny",
  tip:"„sp“ a „st“ na začátku slova se čtou „šp“ a „št“ (sprechen = šprechn). „ei“ se čte „aj“, „eu“ se čte „oj“, „ie“ je dlouhé „í“.",
  p:[["Ja.","Ano.","já"],["Nein.","Ne.","najn"],["Bitte.","Prosím.","bite"],["Danke schön.","Děkuji pěkně.","danke šén"],["Entschuldigung.","Promiňte.","entšuldigung"],["Ich verstehe nicht.","Nerozumím.","ich fršté-e nycht"],["Können Sie das wiederholen?","Můžete to zopakovat?","kenen zí das vídrhóln"],["Sprechen Sie bitte langsam.","Mluvte prosím pomalu.","šprechn zí bite langzám"],["Ich spreche nur ein bisschen Deutsch.","Mluvím jen trochu německy.","ich špreche núr ajn bis-chen dojč"],["Wie sagt man das auf Deutsch?","Jak se to řekne německy?","ví zákt man das auf dojč"],["Kein Problem.","Žádný problém.","kajn problém"]]},
 {id:"cisla", title:"Čísla", sub:"eins, zwei, drei … hundert", scen:"obchod",
  tip:"Od 21 se říká nejdřív jednotka: 21 = einundzwanzig („jednadvacet“), 35 = fünfunddreißig.",
  p:[["eins","1","ajns"],["zwei","2","cvaj"],["drei","3","draj"],["vier","4","fír"],["fünf","5","fynf"],["sechs","6","zeks"],["sieben","7","zíbn"],["acht","8","acht"],["neun","9","nojn"],["zehn","10","cén"],["elf","11","elf"],["zwölf","12","cvelf"],["zwanzig","20","cvancich"],["dreißig","30","drajsich"],["hundert","100","hundrt"]]},
 {id:"rodina", title:"Já a moje rodina", sub:"Ich bin, ich habe, mein Mann", scen:"rodina",
  tip:"sein (být): ich bin, du bist, er/sie ist. haben (mít): ich habe, du hast, er/sie hat. „mein“ pro mužský a střední rod, „meine“ pro ženský.",
  p:[["Ich bin verheiratet.","Jsem vdaná.","ich bin frhajrátet"],["Das ist mein Mann.","To je můj manžel.","das ist majn man"],["Ich habe zwei Kinder.","Mám dvě děti.","ich hábe cvaj kindr"],["Das ist meine Tochter.","To je moje dcera.","das ist majne tochtr"],["Das ist mein Sohn.","To je můj syn.","das ist majn zón"],["Ich wohne in Prag.","Bydlím v Praze.","ich vóne in prák"],["Ich bin vierzig Jahre alt.","Je mi čtyřicet let.","ich bin fírcich járe alt"],["Was sind Sie von Beruf?","Jaké je vaše povolání?","vas zint zí fon berúf"],["Ich arbeite im Büro.","Pracuji v kanceláři.","ich arbajte im byró"],["Haben Sie Geschwister?","Máte sourozence?","hábn zí gešvistr"]]},
 {id:"kavarna", title:"V kavárně a restauraci", sub:"Ich möchte…, Die Rechnung, bitte", scen:"kavarna",
  tip:"„Ich möchte…“ (chtěla bych) je zdvořilá věta, se kterou si objednáte cokoli.",
  p:[["Einen Kaffee, bitte.","Jednu kávu, prosím.","ajnen kafe bite"],["Ich möchte ein Wasser.","Chtěla bych vodu.","ich mechte ajn vasr"],["Die Speisekarte, bitte.","Jídelní lístek, prosím.","dí špajzekarte bite"],["Was empfehlen Sie?","Co doporučujete?","vas empféln zí"],["Ich nehme die Suppe.","Dám si polévku.","ich néme dí zupe"],["Mit Milch, ohne Zucker.","S mlékem, bez cukru.","mit milch óne cukr"],["Das schmeckt sehr gut.","Moc mi to chutná.","das šmekt zér gút"],["Die Rechnung, bitte.","Účet, prosím.","dí rechnung bite"],["Kann ich mit Karte zahlen?","Mohu platit kartou?","kan ich mit karte cáln"],["Stimmt so.","To je dobré. (drobné si nechte)","štymt zó"]]},
 {id:"nakupy", title:"Nakupování", sub:"Was kostet das? Ich nehme es", scen:"obchod",
  tip:"„zu“ před přídavným jménem znamená „příliš“: zu teuer (příliš drahé), zu klein (příliš malé), zu groß (příliš velké).",
  p:[["Was kostet das?","Kolik to stojí?","vas kostet das"],["Ich suche eine Jacke.","Hledám bundu.","ich zúche ajne jake"],["Haben Sie das in Größe M?","Máte to ve velikosti M?","hábn zí das in grése em"],["Kann ich das anprobieren?","Mohu si to vyzkoušet?","kan ich das anprobírn"],["Das ist zu teuer.","To je příliš drahé.","das ist cú tojr"],["Das gefällt mir.","To se mi líbí.","das gefelt mír"],["Ich nehme es.","Vezmu si to.","ich néme es"],["Wo ist die Kasse?","Kde je pokladna?","vó ist dí kase"],["Eine Tüte, bitte.","Tašku, prosím.","ajne týte bite"],["Ich schaue nur.","Jen se dívám.","ich šaue núr"]]},
 {id:"cesta", title:"Cesta a orientace", sub:"Wo ist…? links, rechts, geradeaus", scen:"cesta",
  tip:"Každé podstatné jméno má člen: der (mužský), die (ženský), das (střední). Učte se slovo vždy i se členem: der Bahnhof, die Kasse, das Zentrum.",
  p:[["Wo ist der Bahnhof?","Kde je nádraží?","vó ist dér bánhóf"],["Wie komme ich zum Zentrum?","Jak se dostanu do centra?","ví kome ich cum centrum"],["Geradeaus.","Rovně.","geráde-aus"],["Links.","Vlevo.","links"],["Rechts.","Vpravo.","rechts"],["Ist es weit?","Je to daleko?","ist es vajt"],["Eine Fahrkarte nach Wien, bitte.","Jednu jízdenku do Vídně, prosím.","ajne fárkarte nách vín bite"],["Wann fährt der Zug?","Kdy jede vlak?","van fért dér cúk"],["Wo ist die Toilette?","Kde je toaleta?","vó ist dí toalete"],["Ich habe mich verlaufen.","Zabloudila jsem.","ich hábe mich frlaufn"]]},
 {id:"cas", title:"Čas a domluva", sub:"heute, morgen, um acht Uhr", scen:"schuzka",
  tip:"Sloveso stojí v německé větě vždy na druhém místě: „Morgen habe ich Zeit.“ Dny: Montag, Dienstag, Mittwoch, Donnerstag, Freitag, Samstag, Sonntag.",
  p:[["Wie spät ist es?","Kolik je hodin?","ví špét ist es"],["Es ist drei Uhr.","Jsou tři hodiny.","es ist draj úr"],["heute","dnes","hojte"],["morgen","zítra","morgn"],["gestern","včera","gestrn"],["Am Montag.","V pondělí.","am mónták"],["Um acht Uhr.","V osm hodin.","um acht úr"],["Haben Sie morgen Zeit?","Máte zítra čas?","hábn zí morgn cajt"],["Ich habe einen Termin.","Mám domluvenou schůzku.","ich hábe ajnen termín"],["Am Wochenende.","O víkendu.","am vochnende"],["Bis morgen!","Zítra na shledanou!","bis morgn"]]}
];

/**
 * The three tips that address the learner directly, in the „ty“ form the new app uses
 * (the old page said „vy“). Shown instead of `tip`; every other tip is shown as it is.
 * @type {Record<string, string>}
 */
export const TIPY = {
  pozdravy: '„Sie“ s velkým S je vykání, „du“ tykání. S cizími dospělými vždy začni se „Sie“.',
  kavarna: '„Ich möchte…“ (chtěla bych) je zdvořilá věta, se kterou si objednáš cokoli.',
  cesta: 'Každé podstatné jméno má člen: der (mužský), die (ženský), das (střední). Uč se slovo vždy i se členem: der Bahnhof, die Kasse, das Zentrum.',
};
