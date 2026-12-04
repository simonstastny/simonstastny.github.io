/* Horní Dolní: a quiz on czech grepublic's data. Each question offers two to
   four patterns (regular expressions) for Czech municipalities or streets;
   pick the one you think matches more. The map then shows every option's
   matches and you score by how many your pick found.
   Data: ../czech-grepublic/data/index.json and cz.pmtiles (not copied). */
(() => {
  "use strict";

  const CZ_BOUNDS = [[12.09, 48.55], [18.86, 51.06]];
  const DATA = "../czech-grepublic/data/";
  const ROUNDS = 10;      // questions per game, picked at random (each set has more)
  const MAX_POINTS = 100; // for the option with the most matches; a game is worth ROUNDS × this
  const COUNT_MS = 900;    // how long the counts take to roll up after an answer

  // ---- questions ------------------------------------------------------------
  //
  // Two sets, picked with the Obce | Ulice toggle: "m" counts municipalities
  // (obce), "s" streets (a street is one name inside one municipality, as in
  // czech grepublic).
  //   options  2–4 patterns, JavaScript regexes tested like czech grepublic's
  //            defaults: case and diacritics ignored ("^Horni " = "^Horní ").
  //   cs, en   [intro, question]: the intro says why the options belong
  //            together, the question asks it (shown in bold).
  const QUESTION_SETS = {
    m: [
      {
        options: ["^Horní ", "^Dolní "],
        cs: ["Leží-li dvě vsi stejného jména na jednom potoce, bývá jedna Horní (proti proudu) a druhá Dolní.", "Začíná víc obcí na Horní, nebo na Dolní?"],
        en: ["When two villages of the same name lie on one stream, one is often Horní (upstream, “Upper”) and the other Dolní (“Lower”).", "Do more municipalities start with Horní or with Dolní?"],
      },
      {
        options: ["Lhota", "Lhotka"],
        cs: ["Lhota byla nová osada v lese, jejíž osadníci dostali lhůtu, kdy nemuseli platit dávky. Menší osada byla Lhotka.", "Které z těch jmen je v názvech obcí častější?"],
        en: ["A lhota was a new settlement in the forest whose settlers got a period (lhůta) free of dues. A smaller one was a Lhotka.", "Which of the two names appears more often in names of municipalities?"],
      },
      {
        options: ["Star[áéý] ", "Nov[áéý] ", "Mlad[áéý] "],
        cs: ["Když vedle staré obce vyrostla nová, dostala přívlastek Nová – nebo Mladá, jako Mladá Boleslav.", "Který přívlastek je v názvech obcí nejčastější?"],
        en: ["When a new village grew next to an old one, it was called Nová (“New”) – or Mladá (“Young”), like Mladá Boleslav.", "Which of these adjectives is the most common in names of municipalities?"],
      },
      {
        options: ["Hrádek", "Hradec", "Hradiště"],
        cs: ["Všechna tři slova pocházejí od hradu: hrádek je malý hrad, hradec opevněné sídlo, hradiště místo, kde kdysi stálo.", "Které z nich najdeme v názvech obcí nejčastěji?"],
        en: ["All three words come from hrad (castle): a hrádek is a small castle, a hradec a fortified seat, a hradiště the place where one once stood.", "Which of them appears most often in names of municipalities?"],
      },
      {
        options: ["^Bíl[áéý]", "^Čern[áéý]", "^Červen[áéý]"],
        cs: ["Barvu dostávaly obce podle vody, půdy nebo kamene: Bílá Voda, Černá v Pošumaví, Červená Řečice.", "Kterou barvou začíná nejvíc názvů obcí?"],
        en: ["Villages got a colour from their water, soil or stone: Bílá Voda (white), Černá v Pošumaví (black), Červená Řečice (red).", "Which colour starts the most names of municipalities?"],
      },
      {
        options: ["Kostelec", "Hradec", "Městec"],
        cs: ["Přípona -ec dělala ze slova místo: Kostelec u kostela, Hradec u hradu, Městec u trhového městečka.", "Které z těch jmen je v názvech obcí nejčastější?"],
        en: ["The suffix -ec turned a word into a place: Kostelec by a church (kostel), Hradec by a castle (hrad), Městec by a market town (město).", "Which of these names is the most common in names of municipalities?"],
      },
      {
        options: ["Brod", "Most"],
        cs: ["Přes řeku se chodilo brodem, a kde na to měli, po mostě. Obojí zůstalo v názvech: Český Brod, Most.", "Které z těch slov se v názvech obcí vyskytuje častěji?"],
        en: ["A river was crossed at a ford (brod), or where people could afford one, on a bridge (most). Both stayed in names: Český Brod, Most.", "Which of the two words appears more often in names of municipalities?"],
      },
      {
        options: ["Kamen", "Skal"],
        cs: ["Kamenité místo dalo jméno Kamenici, skalnaté Skalici.", "Které slovo je v názvech obcí častější: kámen, nebo skála?"],
        en: ["A stony place gave its name to a Kamenice (kámen, stone), a rocky one to a Skalice (skála, rock).", "Which word is more common in names of municipalities: stone or rock?"],
      },
      {
        options: ["^Dub", "^Buk", "^Lip"],
        cs: ["Osady v lesích dostávaly jména podle stromů: Dubá podle dubů, Bukovany podle buků, Lipník podle lip.", "Kterým stromem začíná nejvíc názvů obcí?"],
        en: ["Settlements in the forest were named after trees: Dubá after oaks (dub), Bukovany after beeches (buk), Lipník after lindens (lípa).", "Which tree starts the most names of municipalities?"],
      },
      {
        options: ["Chlum", "Hora"],
        cs: ["Slovo chlum označuje zalesněný kopec nebo horu.", "Které z těchto slov se v názvech českých obcí vyskytuje častěji?"],
        en: ["Chlum is an old word for a wooded hill or mountain (hora).", "Which of the two words appears more often in names of Czech municipalities?"],
      },
      {
        options: ["Žďár", "Újezd$", "Pasek"],
        cs: ["Tři slova pro půdu získanou z lesa: žďár byl les vypálený, paseka vykácená a újezd území vymezené objetím na koni.", "Které z nich najdeme v názvech obcí nejčastěji?"],
        en: ["Three words for land won from the forest: a žďár was burnt down, a paseka cut down, and an újezd marked out by riding around it.", "Which of them appears most often in names of municipalities?"],
      },
      {
        options: ["štejn$", "berk$", "hrad$"],
        cs: ["Hrady pojmenované německy končí na -štejn (Stein, kámen) nebo -berk (Berg, hora), česky pojmenované na -hrad.", "Kterou z těch koncovek končí nejvíc názvů obcí?"],
        en: ["Castles named in German end in -štejn (Stein, stone) or -berk (Berg, mountain), those named in Czech in -hrad.", "Which of these endings ends the most names of municipalities?"],
      },
      {
        options: ["^Mal[áéý] ", "^Velk[áéý] "],
        cs: ["Malá a Velká rozlišují dvě obce stejného jména, třeba Malou a Velkou Bystřici.", "Začíná víc obcí na Malá, Malé, Malý, nebo na Velká, Velké, Velký?"],
        en: ["Malá (“Little”) and Velká (“Great”) tell apart two villages of the same name, like Malá and Velká Bystřice.", "Do more municipalities start with Malá/Malé/Malý or with Velká/Velké/Velký?"],
      },
      {
        options: ["Česk", "Moravsk", "Slezsk"],
        cs: ["Přívlastek Český, Moravský nebo Slezský často odlišoval stejnojmenná místa v různých zemích: Česká a Moravská Třebová, Slezské Pavlovice.", "Který z nich je v názvech obcí nejčastější?"],
        en: ["Český (Bohemian), Moravský (Moravian) or Slezský (Silesian) often told apart places of the same name in different lands: Česká and Moravská Třebová, Slezské Pavlovice.", "Which of them is the most common in names of municipalities?"],
      },
      {
        options: ["^Tepl", "^Studen"],
        cs: ["Teplice dostaly jméno podle teplých pramenů, Studénka podle studené vody.", "Začíná víc názvů obcí na tepl-, nebo na studen-?"],
        en: ["Teplice was named after its warm springs (teplý, warm), Studénka after cold water (studený, cold).", "Do more names of municipalities start with tepl- or with studen-?"],
      },
      {
        options: ["ice$", "ov$", "ín$"],
        cs: ["Nejtypičtější české koncovky: -ice znamenalo lidi nějakého člověka (Benešovice), -ov a -ín něčí majetek (Benešov, Jičín).", "Kterou z nich končí nejvíc názvů obcí?"],
        en: ["The most typical Czech endings: -ice meant someone's people (Benešovice), -ov and -ín someone's property (Benešov, Jičín).", "Which of them ends the most names of municipalities?"],
      },
      {
        options: ["Zlat", "Stříbr", "Želez", "Mědě"],
        cs: ["Kde se těžil kov, často to zůstalo v názvu: Zlaté Hory, Stříbro, Železná Ruda, Měděnec.", "Který kov je v názvech obcí nejčastější?"],
        en: ["Where metal was mined, it often stayed in the name: Zlaté Hory (gold), Stříbro (silver), Železná Ruda (iron), Měděnec (copper).", "Which metal is the most common in names of municipalities?"],
      },
      {
        options: ["Slatin", "Blat"],
        cs: ["Slatina i bláto označovaly mokřinu. Odtud Slatiňany a Blatná.", "Které z těch slov je v názvech obcí častější?"],
        en: ["Slatina and bláto both meant a marsh or mud. Hence Slatiňany and Blatná.", "Which of the two words is more common in names of municipalities?"],
      },
      {
        options: ["Sedl", "Dvůr|Dvor"],
        cs: ["Sedlo (sídlo) znamenalo usedlost či osadu, odtud Sedlec a Novosedly. Dvůr byl panský statek, odtud Nové Dvory.", "Které slovo je v názvech obcí častější?"],
        en: ["A sedlo (seat) was a homestead or settlement, hence Sedlec and Novosedly. A dvůr was a lord's farmstead, hence Nové Dvory.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["Kostel", "Klášter"],
        cs: ["Ves u kostela se jmenovala třeba Kostelec, ves u kláštera Klášterec.", "Které slovo je v názvech obcí častější?"],
        en: ["A village by a church (kostel) could be called Kostelec, one by a monastery (klášter) Klášterec.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["Opat", "Mnich", "Kněž"],
        cs: ["Opatov patřil opatovi kláštera, Mnichovo Hradiště mnichům a Kněževes knězi.", "Kdo dal jméno nejvíc obcím: opat, mnich, nebo kněz?"],
        en: ["Opatov belonged to the abbot (opat) of a monastery, Mnichovo Hradiště to monks (mnich) and Kněževes to a priest (kněz).", "Which named the most municipalities: abbots, monks or priests?"],
      },
      {
        options: ["(^| )Hu[tť]", "Hamr", "Mlýn"],
        cs: ["Huť byla sklárna nebo železárna, hamr kovárna poháněná vodou, mlýn mlel obilí. (^| ) hledá Huť jen na začátku slova, ne v Bohuticích.", "Které z nich najdeme v názvech obcí nejčastěji?"],
        en: ["A huť was a glassworks or ironworks, a hamr a water-powered forge, a mlýn a mill. (^| ) finds Huť only at the start of a word, not in Bohutice.", "Which of them appears most often in names of municipalities?"],
      },
      {
        options: ["(^| )Lom", "Důl"],
        cs: ["V lomu se láme kámen, v dole se kope pod zemí.", "Které slovo je v názvech obcí častější?"],
        en: ["Stone is broken in a quarry (lom), a mine (důl) is dug underground.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["Bystř", "(^| )Tich"],
        cs: ["Potok je buď bystrý (Bystřice), nebo tichý (Tichá Orlice).", "Které slovo je v názvech obcí častější?"],
        en: ["A stream is either fast (bystrý, as in Bystřice) or quiet (tichý, as in Tichá Orlice).", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["any$", "ec$"],
        cs: ["Koncovka -any označovala obyvatele místa (Dolany, lidé z dolu), -ec malé místo (Hradec, Kostelec).", "Kterou z nich končí víc názvů obcí?"],
        en: ["The ending -any named the people of a place (Dolany, people of the valley), -ec a small place (Hradec, Kostelec).", "Which of them ends more names of municipalities?"],
      },
      {
        options: ["Krav", "Beran", "Koz[ol]", "Kohout"],
        cs: ["Domácí zvířata v názvech obcí: Kravaře, Beranov, Kozlov, Kohoutov.", "Které zvíře dalo jméno nejvíc obcím?"],
        en: ["Farm animals in place names: Kravaře (cow), Beranov (ram), Kozlov (goat), Kohoutov (rooster).", "Which animal named the most municipalities?"],
      },
      {
        options: ["^jíl", "^pís[ek]", "(^| )hlín"],
        cs: ["Obce se jmenovaly i podle půdy, na které stály: Jílové podle jílu, Písek podle písku, Hlinsko podle hlíny.", "Která půda dala jméno nejvíc obcím?"],
        en: ["Villages were also named after their soil: Jílové after clay (jíl), Písek after sand (písek), Hlinsko after loam (hlína).", "Which soil named the most municipalities?"],
      },
      {
        options: ["(^| )ústí", "meziříčí"],
        cs: ["Ústí leží tam, kde se jedna řeka vlévá do druhé, meziříčí mezi dvěma řekami: Ústí nad Labem, Valašské Meziříčí.", "Které slovo je v názvech obcí častější?"],
        en: ["An ústí lies where one river flows into another, a meziříčí between two rivers: Ústí nad Labem, Valašské Meziříčí.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["nad Labem", "nad Jizerou", "nad Ohří", "nad Nisou"],
        cs: ["Řeky severních Čech: Labe, Jizera, Ohře a Nisa. Obce na nich se často jmenují „nad …“.", "Podle které řeky se jmenuje nejvíc obcí?"],
        en: ["Rivers of northern Bohemia: Labe (Elbe), Jizera, Ohře and Nisa (Neisse). Towns on them are often called “nad …” (on the …).", "Which river has the most municipalities named after it?"],
      },
      {
        options: ["nad Moravou", "nad Dyjí", "nad Svitavou", "nad Bečvou"],
        cs: ["Moravské řeky: Morava, Dyje, Svitava a Bečva. Obce na nich se často jmenují „nad …“.", "Podle které řeky se jmenuje nejvíc obcí?"],
        en: ["Rivers of Moravia: Morava, Dyje (Thaya), Svitava and Bečva. Towns on them are often called “nad …” (on the …).", "Which river has the most municipalities named after it?"],
      },
      {
        options: ["nad Vltavou", "nad Sázavou", "nad Orlicí", "nad Doubravou"],
        cs: ["Řeky jižních, středních a východních Čech: Vltava, Sázava, Orlice a Doubrava. Obce na nich se často jmenují „nad …“.", "Podle které řeky se jmenuje nejvíc obcí?"],
        en: ["Rivers of southern, central and eastern Bohemia: Vltava (Moldau), Sázava, Orlice and Doubrava. Towns on them are often called “nad …” (on the …).", "Which river has the most municipalities named after it?"],
      },
      {
        options: [" nad ", " pod ", " u "],
        cs: ["Druhá část jména říká, kde obec leží: nad řekou, pod horou, nebo u jiného města (Ústí nad Labem, Bělá pod Pradědem, Babice u Rosic).", "Které spojení je v názvech obcí nejčastější?"],
        en: ["The second part of a name says where a town lies: on a river (nad), under a mountain (pod) or near another town (u): Ústí nad Labem, Bělá pod Pradědem, Babice u Rosic.", "Which of them is the most common in names of municipalities?"],
      },
      {
        options: ["Vran|Havran", "Sokol", "Holub"],
        cs: ["Ptáci v názvech obcí: Vranov podle vran, Havraň podle havranů, Sokolnice podle sokolů, Holubice podle holubů.", "Který pták dal jméno nejvíc obcím?"],
        en: ["Birds in place names: Vranov after crows (vrána), Havraň after rooks (havran), Sokolnice after falcons (sokol), Holubice after pigeons (holub).", "Which bird named the most municipalities?"],
      },
      {
        options: ["(^| )Vl[čk]", "Zaj[eí]č", "Jelen"],
        cs: ["Lesní zvěř v názvech obcí: Vlkov podle vlků, Zaječí podle zajíců, Horní Jelení podle jelenů.", "Které zvíře dalo jméno nejvíc obcím?"],
        en: ["Wild animals in place names: Vlkov after wolves (vlk), Zaječí after hares (zajíc), Horní Jelení after deer (jelen).", "Which animal named the most municipalities?"],
      },
      {
        options: ["^Olš", "Vrb", "Bř[eí]z"],
        cs: ["Tři listnaté stromy z luhů a okrajů lesa: olše (Olšany), vrba (Vrbice) a bříza (Březina).", "Který z nich dal jméno nejvíc obcím?"],
        en: ["Three broadleaf trees of meadows and woodland edges: alder (olše, Olšany), willow (vrba, Vrbice) and birch (bříza, Březina).", "Which of them named the most municipalities?"],
      },
      {
        options: ["Smr[kč]", "(^| )Jedl", "Javor|Javoř", "Jasen"],
        cs: ["Další stromy v názvech obcí: smrk (Smrčná), jedle (Jedlová), javor (Javorník) a jasan (Jasenná).", "Který z nich je v názvech obcí nejčastější?"],
        en: ["More trees in place names: spruce (smrk, Smrčná), fir (jedle, Jedlová), maple (javor, Javorník) and ash (jasan, Jasenná).", "Which of them is the most common in names of municipalities?"],
      },
      {
        options: ["(^| )Týn", "Hradec"],
        cs: ["Týn byl ohrazený dvůr, hradec opevněné sídlo: Týn nad Vltavou, Hradec Králové.", "Které slovo je v názvech obcí častější?"],
        en: ["A týn was a fenced enclosure, a hradec a fortified seat: Týn nad Vltavou, Hradec Králové.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["^Such", "^Mokr"],
        cs: ["Suchdol je suché údolí, Mokré mokré místo.", "Začíná víc názvů obcí na Such-, nebo na Mokr-?"],
        en: ["Suchdol is a dry valley (suchý, dry), Mokré a wet place (mokrý, wet).", "Do more names of municipalities start with Such- or with Mokr-?"],
      },
      {
        options: ["Lázně|Lázeň", "Teplic"],
        cs: ["Lázně i teplice znamenají místo s léčivými, často teplými prameny: Mariánské Lázně, Teplice.", "Které slovo je v názvech obcí častější?"],
        en: ["Both lázně (baths) and teplice (warm springs) mean a place with healing, often warm springs: Mariánské Lázně, Teplice.", "Which word is more common in names of municipalities?"],
      },
      {
        options: ["Ořech", "(^| )Lísk|Lešt[iě]"],
        cs: ["Ořešák a líska (léska) dávaly ořechy i jména obcím: Ořechov, Leština.", "Který z nich dal jméno víc obcím?"],
        en: ["The walnut (ořech) and the hazel (líska, léska) gave nuts, and names: Ořechov, Leština.", "Which of them named more municipalities?"],
      },
      {
        options: ["Kunč", "Jindř", "Václav"],
        cs: ["Obce pojmenované po zakladateli nebo pánovi: Kunčice po Kunzovi (Konrádovi), Jindřichov po Jindřichovi, Václavice po Václavovi.", "Které jméno je v názvech obcí nejčastější?"],
        en: ["Villages named after their founder or lord: Kunčice after Kunz (Konrad), Jindřichov after Jindřich (Henry), Václavice after Václav (Wenceslas).", "Which name is the most common in names of municipalities?"],
      },
      {
        options: ["^Hlubo", "^Vysok"],
        cs: ["Hloubka proti výšce: Hluboká nad Vltavou, Vysoká Pec.", "Začíná víc názvů obcí na Hlubo-, nebo na Vysok-?"],
        en: ["Deep against high: Hluboká nad Vltavou (hluboký, deep), Vysoká Pec (vysoký, high).", "Do more names of municipalities start with Hlubo- or with Vysok-?"],
      },
    ],
    s: [
      {
        options: ["^U Rybníka$", "^U Potoka$"],
        cs: ["Ulice často dostávají jméno podle vody, kolem které vedou.", "Které ulice je víc: U Rybníka, nebo U Potoka?"],
        en: ["Streets are often named after the water they run along: a pond (rybník) or a brook (potok).", "Which street is more common: U Rybníka or U Potoka?"],
      },
      {
        options: ["^Hřbitovní$", "^Kostelní$"],
        cs: ["Kostel a hřbitov měla skoro každá větší ves a vedla k nim ulice.", "Která z těch ulic je častější?"],
        en: ["Almost every bigger village had a church (kostel) and a cemetery (hřbitov), and a street leading to each.", "Which of the two streets is more common?"],
      },
      {
        options: ["^Polní$", "^Luční$", "^Lesní$"],
        cs: ["Za posledními domy začínají pole, louky a lesy – a ulice dostávají jméno podle toho, kam vedou.", "Které z těch ulic je nejvíc?"],
        en: ["Past the last houses begin fields (pole), meadows (louka) and woods (les) – and streets are named after where they lead.", "Which of these streets is the most common?"],
      },
      {
        options: ["^Krátká$", "^Dlouhá$"],
        cs: ["Některé ulice dostaly jméno prostě podle své délky.", "Které ulice je víc: Krátké, nebo Dlouhé?"],
        en: ["Some streets were simply named after their length: Krátká (short) or Dlouhá (long).", "Which street is more common?"],
      },
      {
        options: ["^Úzká$", "^Široká$"],
        cs: ["Jiné ulice dostaly jméno podle své šířky.", "Které ulice je víc: Úzké, nebo Široké?"],
        en: ["Other streets were named after their width: Úzká (narrow) or Široká (wide).", "Which street is more common?"],
      },
      {
        options: ["^Jarní$", "^Letní$", "^Podzimní$", "^Zimní$"],
        cs: ["Nové čtvrti rodinných domů rády pojmenovávají ulice podle ročních období.", "Které roční období má nejvíc ulic?"],
        en: ["New neighbourhoods of family houses like to name their streets after the seasons: spring, summer, autumn, winter.", "Which season has the most streets?"],
      },
      {
        options: ["Masaryk", "Palack", "Komensk"],
        cs: ["První prezident, „otec národa“ a „učitel národů“. Počítají se i ulice T. G. Masaryka nebo Masarykovo náměstí.", "Kdo z nich má nejvíc ulic a náměstí?"],
        en: ["The first president, the “father of the nation” (Palacký) and the “teacher of nations” (Comenius). Streets like “T. G. Masaryka” and squares count too.", "Which of them has the most streets and squares?"],
      },
      {
        options: ["^Tyršova$", "^Fügnerova$"],
        cs: ["Miroslav Tyrš a Jindřich Fügner spolu v roce 1862 založili Sokol.", "Který z nich má víc ulic?"],
        en: ["Miroslav Tyrš and Jindřich Fügner founded the Sokol movement together in 1862.", "Which of them has more streets?"],
      },
      {
        options: ["^Smetanova$", "^Dvořákova$", "^Janáčkova$"],
        cs: ["Bedřich Smetana, Antonín Dvořák a Leoš Janáček, tři nejslavnější čeští skladatelé.", "Který z nich má nejvíc ulic?"],
        en: ["Bedřich Smetana, Antonín Dvořák and Leoš Janáček, the three most famous Czech composers.", "Which of them has the most streets?"],
      },
      {
        options: ["^Husova$", "^Žižkova$"],
        cs: ["Kazatel Jan Hus a vojevůdce Jan Žižka, dvě hlavní postavy husitské doby.", "Který z nich má víc ulic?"],
        en: ["The preacher Jan Hus and the general Jan Žižka, the two main figures of the Hussite era.", "Which of them has more streets?"],
      },
      {
        options: ["^Severní$", "^Jižní$", "^Východní$", "^Západní$"],
        cs: ["Čtyři světové strany, čtyři ulice: Severní, Jižní, Východní a Západní.", "Která světová strana má nejvíc ulic?"],
        en: ["Four points of the compass, four streets: Severní (north), Jižní (south), Východní (east) and Západní (west).", "Which direction has the most streets?"],
      },
      {
        options: ["^Nádražní$", "^Školní$", "^Zahradní$"],
        cs: ["Mnoho ulic je pojmenováno podle toho, co na nich stojí nebo kam vedou: k nádraží, ke škole, kolem zahrad.", "Která z těch ulic je nejčastější?"],
        en: ["Many streets are named after what stands on them or where they lead: to the station (nádraží), to the school (škola), past gardens (zahrada).", "Which of these streets is the most common?"],
      },
      {
        options: ["^Zámecká$", "^Hradní$"],
        cs: ["Hrad stával na kopci kvůli obraně, zámek v obci kvůli pohodlí. K obojímu vedla ulice.", "Která z těch ulic je častější?"],
        en: ["A castle (hrad) stood on a hill for defence, a château (zámek) in the village for comfort. A street led to each.", "Which of the two streets is more common?"],
      },
      {
        options: ["května", "října", "listopadu"],
        cs: ["Ulice s datem připomínají 1. máj a konec války v květnu 1945, vznik republiky 28. října 1918 a 17. listopad 1939 a 1989.", "Který měsíc má nejvíc ulic s datem?"],
        en: ["Streets with a date recall May Day and the end of the war in May 1945, the founding of Czechoslovakia on 28 October 1918, and 17 November 1939 and 1989.", "Which month has the most streets with a date?"],
      },
      {
        options: ["^Jabloňová$", "^Třešňová$", "^Višňová$", "^Švestková$"],
        cs: ["Ovocné sady za humny daly jméno mnoha ulicím.", "Které ovoce má nejvíc ulic?"],
        en: ["Orchards at the edge of the village named many streets: apple (jabloň), cherry (třešeň), sour cherry (višeň), plum (švestka).", "Which fruit has the most streets?"],
      },
      {
        options: ["^Lipová$", "^Javorová$", "^Březová$", "^Dubová$"],
        cs: ["Čtyři stromy, které rostou skoro v každé obci.", "Který z nich má nejvíc ulic?"],
        en: ["Four trees that grow in almost every village: linden (lípa), maple (javor), birch (bříza), oak (dub).", "Which of them has the most streets?"],
      },
      {
        options: ["^Okružní$", "^Příčná$", "^Spojovací$"],
        cs: ["Ulice pojmenované podle tvaru: okružní vede dokola, příčná napříč a spojovací spojuje dvě jiné.", "Která z nich je nejčastější?"],
        en: ["Streets named after their shape: Okružní goes around, Příčná across, and Spojovací joins two others.", "Which of them is the most common?"],
      },
      {
        options: ["^Na Výsluní$", "^Na Stráni$", "^Na Kopci$"],
        cs: ["Výsluní je svah obrácený ke slunci, stráň prudký svah.", "Která z těch ulic je nejčastější?"],
        en: ["Výsluní is a slope facing the sun, stráň a steep slope, kopec a hill.", "Which of these streets is the most common?"],
      },
      {
        options: ["^Na Návsi$", "^Za Humny$"],
        cs: ["Náves je střed vesnice, humna stodoly a zahrady za statky, tedy kraj vsi.", "Které ulice je víc?"],
        en: ["The náves is the village green in the middle, the humna the barns and gardens behind the farms, at the edge of the village.", "Which street is more common: Na Návsi or Za Humny?"],
      },
      {
        options: ["^Jiráskova$", "^Nerudova$", "^Máchova$", "^Erbenova$"],
        cs: ["Čtyři klasici české literatury: Alois Jirásek, Jan Neruda, Karel Hynek Mácha a Karel Jaromír Erben.", "Kdo z nich má nejvíc ulic?"],
        en: ["Four classics of Czech literature: Alois Jirásek, Jan Neruda, Karel Hynek Mácha and Karel Jaromír Erben.", "Which of them has the most streets?"],
      },
      {
        options: ["^Sokolská$", "^Sokolovská$"],
        cs: ["Sokolská připomíná tělocvičný spolek Sokol, Sokolovská bitvu u Sokolova roku 1943, první boj československé jednotky v SSSR.", "Která ulice je častější?"],
        en: ["Sokolská recalls the Sokol gymnastics movement, Sokolovská the 1943 battle of Sokolovo, the first fight of the Czechoslovak unit in the USSR.", "Which street is more common?"],
      },
      {
        options: ["^Družstevní$", "^Revoluční$", "^Mírová$"],
        cs: ["Typická jména ulic z doby socialismu, kdy se stavěly družstevní byty.", "Které z nich je dnes nejvíc?"],
        en: ["Typical street names from the socialist era, when housing co-ops (družstvo) were built: Co-operative, Revolution, Peace.", "Which of them is the most common today?"],
      },
      {
        options: ["^Pražská$", "^Brněnská$", "^Plzeňská$", "^Ostravská$"],
        cs: ["Silnice do velkého města často dá jméno ulici, kterou se z obce vyjíždí.", "Které město má nejvíc ulic?"],
        en: ["The road to a big city often names the street that leads out of town that way.", "Which city has the most streets named after it?"],
      },
      {
        options: ["^Mlýnská$", "^Pivovarská$", "^Cukrovarská$"],
        cs: ["Ulice podle podniků, které na nich stály: mlýn, pivovar, cukrovar.", "Která z nich je nejčastější?"],
        en: ["Streets named after the works that stood on them: a mill (mlýn), a brewery (pivovar), a sugar factory (cukrovar).", "Which of them is the most common?"],
      },
      {
        options: ["^Ke Hřišti$", "^K Lesu$", "^Ke Koupališti$"],
        cs: ["Kam se chodí ven: na hřiště, do lesa, na koupaliště. Ulice dostávají jméno podle toho, kam vedou.", "Která z těch ulic je nejčastější?"],
        en: ["Where people go out: to the playground (hřiště), the woods (les), the swimming pool (koupaliště). Streets are named after where they lead.", "Which of these streets is the most common?"],
      },
      {
        options: ["^Mánesova$", "^Alšova$|Mikoláše Alše", "^Muchova$|Alfonse Muchy"],
        cs: ["Tři čeští malíři: Josef Mánes, Mikoláš Aleš a Alfons Mucha. Počítají se i ulice Mikoláše Alše a Alfonse Muchy.", "Který z nich má nejvíc ulic?"],
        en: ["Three Czech painters: Josef Mánes, Mikoláš Aleš and Alfons Mucha. Streets named “Mikoláše Alše” and “Alfonse Muchy” count too.", "Which of them has the most streets?"],
      },
      {
        options: ["^Hornická$", "^Sklářská$", "^Hutnická$|^Hutní$"],
        cs: ["Řemesla, která živila celé kraje: horníci v dolech, skláři ve sklárnách, hutníci v železárnách.", "Které z nich má nejvíc ulic?"],
        en: ["Trades that kept whole regions going: miners (horník), glassmakers (sklář) and steelworkers (hutník).", "Which of them has the most streets?"],
      },
      {
        options: ["^Rybářská$", "^Myslivecká$", "^Včelařská$"],
        cs: ["Spolky rybářů, myslivců a včelařů mívá skoro každá obec.", "Který z nich má nejvíc ulic?"],
        en: ["Almost every village has a club of anglers (rybář), hunters (myslivec) or beekeepers (včelař).", "Which of them has the most streets?"],
      },
      {
        options: ["Legionářů", "Partyzánů", "Osvoboditelů"],
        cs: ["Legionáři bojovali za vznik Československa v první světové válce, partyzáni proti okupantům ve druhé a osvoboditelé ji ukončili.", "Kdo má nejvíc ulic a náměstí?"],
        en: ["The legionnaires fought for Czechoslovakia in the First World War, the partisans against the occupiers in the Second, and the liberators (osvoboditelé) ended it.", "Which of them has the most streets and squares?"],
      },
      {
        options: ["Cvičist[ei]", "Bojist[ei]"],
        cs: ["Přísloví říká: těžko na cvičišti, lehko na bojišti.", "Které z těch slov najdeme v názvech ulic častěji?"],
        en: ["A Czech proverb says: hard on the training ground (cvičiště), easy on the battlefield (bojiště).", "Which of the two words appears more often in street names?"],
      },
      {
        options: ["Mánes", "Hynais", "Alšova", "^Ladova"],
        cs: ["Čtyři čeští malíři: Josef Mánes, Vojtěch Hynais, Mikoláš Aleš a Josef Lada.", "Který z nich má nejvíc ulic?"],
        en: ["Four Czech painters: Josef Mánes, Vojtěch Hynais, Mikoláš Aleš and Josef Lada.", "Which of them has the most streets?"],
      },
      {
        options: ["Masaryk", "Beneš(?!ovsk)", "Štefánik"],
        cs: ["Tři zakladatelé Československa: Tomáš Garrigue Masaryk, Edvard Beneš a Milan Rastislav Štefánik. (?!ovsk) vynechá ulice Benešovská, pojmenované po městě Benešov.", "Kdo z nich má nejvíc ulic a náměstí?"],
        en: ["The three founders of Czechoslovakia: Tomáš Garrigue Masaryk, Edvard Beneš and Milan Rastislav Štefánik. (?!ovsk) leaves out Benešovská streets, named after the town of Benešov.", "Which of them has the most streets and squares?"],
      },
      {
        options: ["Purkyň", "Křižík|Křížík", "Diviš(?!ovsk|ovick|k)", "Heyrovsk"],
        cs: ["Čeští vědci a vynálezci: fyziolog Jan Evangelista Purkyně, elektrotechnik František Křižík, Prokop Diviš, který sestrojil hromosvod, a Jaroslav Heyrovský, nositel Nobelovy ceny za polarografii.", "Kdo z nich má nejvíc ulic?"],
        en: ["Czech scientists and inventors: the physiologist Jan Evangelista Purkyně, the electrical engineer František Křižík, Prokop Diviš, who built a lightning rod, and Jaroslav Heyrovský, Nobel laureate for polarography.", "Which of them has the most streets?"],
      },
      {
        options: ["Němcov", "Vrchlick", "Wolker", "(^| )Hálk"],
        cs: ["Čeští spisovatelé: Božena Němcová, Jaroslav Vrchlický, Jiří Wolker a Vítězslav Hálek.", "Kdo z nich má nejvíc ulic?"],
        en: ["Czech writers: Božena Němcová, Jaroslav Vrchlický, Jiří Wolker and Vítězslav Hálek.", "Which of them has the most streets?"],
      },
      {
        options: ["Gagarin", "Roosevelt", "Puškin", "Tolstého|Tolstoj"],
        cs: ["Cizinci v názvech ulic: kosmonaut Jurij Gagarin, americký prezident Franklin D. Roosevelt a ruští spisovatelé Alexandr Puškin a Lev Tolstoj.", "Kdo z nich má nejvíc ulic?"],
        en: ["Foreigners in street names: the cosmonaut Yuri Gagarin, the US president Franklin D. Roosevelt, and the Russian writers Alexander Pushkin and Leo Tolstoy.", "Which of them has the most streets?"],
      },
      {
        options: ["Jungmann", "Riegr", "Dobrovsk"],
        cs: ["Muži národního obrození: jazykovědec Josef Dobrovský, Josef Jungmann, autor velkého česko-německého slovníku, a politik František Ladislav Rieger.", "Kdo z nich má nejvíc ulic?"],
        en: ["Men of the Czech National Revival: the linguist Josef Dobrovský, Josef Jungmann, author of the great Czech–German dictionary, and the politician František Ladislav Rieger.", "Which of them has the most streets?"],
      },
    ],
  };
  // Each question with its set ("in") and its options, built once (matches are cached per question).
  const QUESTIONS = Object.fromEntries(Object.entries(QUESTION_SETS).map(([set, list]) =>
    [set, list.map((e) => ({ ...e, in: set }))]));
  const SET_KEY = "horni-dolni-set";

  // ---- language (Czech first, English second) -----------------------------

  const PLURAL = (lang, n, forms) => forms[new Intl.PluralRules(lang).select(n)] ?? forms.other;
  const cs = (n, one, few, other) => PLURAL("cs", n, { one, few, other });
  const I18N = {
    cs: {
      title: "Horní Dolní – kterých obcí je víc?",
      langGroup: "Jazyk",
      loading: "Načítám data…",
      loadFailed: (m) => `Nepodařilo se načíst data (${m}).`,
      round: (i, n) => `Otázka ${i} / ${n}`,
      points: "bodů",
      setGroup: "Sada otázek",
      setM: "Obce",
      setS: "Ulice",
      ask: { m: "Kterých obcí je víc?", s: "Kterých ulic je víc?" },
      optionAria: (p, k) => `Možnost ${k}: ${p}`,
      count: { m: (n) => cs(n, "obec", "obce", "obcí"), s: (n) => cs(n, "ulice", "ulice", "ulic") },
      best: "Trefa! Nejvíc ze všech.",
      tie: "Trefa! Dělí se o první místo.",
      notBest: (p, n) => `Nejvíc jich má ${p} (${n}).`,
      gained: (n) => `+${n} ${cs(n, "bod", "body", "bodů")}`,
      next: "Další otázka",
      finish: "Výsledky",
      explore: "prozkoumat v czech grepublic ↗",
      doneHead: "Hotovo! Celkem",
      outOf: (max, best, n) => `z ${max} možných · trefy ${best} z ${n}`,
      again: "Hrát znovu",
      yourPick: "váš tip",
      howTitle: "Jak hrát",
      howText: `Každá otázka nabízí dva až čtyři vzory názvů. Tipněte si, který najde v Česku víc obcí (nebo ulic). Pak mapa ukáže, co který vzor našel. Nejlepší vzor dostane <b>${MAX_POINTS}</b> bodů, ostatní tolik, kolik jich mají v poměru k němu. Hra má ${ROUNDS} otázek, tedy nejvýš <b>${ROUNDS * MAX_POINTS}</b> bodů.`,
      howRegex: `Vzory jsou regulární výrazy: <code>^</code> začátek názvu, <code>$</code> konec, <code>[áé]</code> jedno z písmen, <code class="sp">␣</code> mezera. Velká/malá písmena a diakritika se nerozlišují.`,
      attribution: '© přispěvatelé <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>',
      mapLocale: {
        "NavigationControl.ZoomIn": "Přiblížit",
        "NavigationControl.ZoomOut": "Oddálit",
        "AttributionControl.ToggleAttribution": "Zobrazit/skrýt zdroje dat",
      },
    },
    en: {
      title: "Horní Dolní – which towns are more common?",
      langGroup: "Language",
      loading: "Loading data…",
      loadFailed: (m) => `Failed to load the data (${m}).`,
      round: (i, n) => `Question ${i} / ${n}`,
      points: "points",
      setGroup: "Question set",
      setM: "Municipalities",
      setS: "Streets",
      ask: { m: "Which municipalities are more common?", s: "Which streets are more common?" },
      optionAria: (p, k) => `Option ${k}: ${p}`,
      count: { m: (n) => (n === 1 ? "municipality" : "municipalities"), s: (n) => (n === 1 ? "street" : "streets") },
      best: "Spot on! The most of all.",
      tie: "Spot on! Shared first place.",
      notBest: (p, n) => `${p} has the most (${n}).`,
      gained: (n) => `+${n} point${n === 1 ? "" : "s"}`,
      next: "Next question",
      finish: "Results",
      explore: "explore in czech grepublic ↗",
      doneHead: "Done! Total",
      outOf: (max, best, n) => `out of ${max} · ${best} of ${n} spot on`,
      again: "Play again",
      yourPick: "your pick",
      howTitle: "How to play",
      howText: `Each question offers two to four name patterns. Guess which one finds more Czech municipalities (or streets). The map then shows what each pattern found. The best pattern scores <b>${MAX_POINTS}</b> points, the others in proportion to it. A game has ${ROUNDS} questions, so at most <b>${ROUNDS * MAX_POINTS}</b> points.`,
      howRegex: `Patterns are regular expressions: <code>^</code> start of the name, <code>$</code> end, <code>[áé]</code> one of the letters, <code class="sp">␣</code> a space. Case and diacritics are ignored.`,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
      mapLocale: {},
    },
  };
  const LANG_KEY = "lang"; // shared with the other apps on the site: one language choice for all
  const lang = (() => {
    try { const v = localStorage.getItem(LANG_KEY); if (v && v in I18N) return v; } catch {}
    return "cs";
  })();
  const T = I18N[lang];
  const fmt = (n) => n.toLocaleString(lang === "cs" ? "cs-CZ" : "en-US");

  function applyI18n() {
    document.documentElement.lang = lang;
    document.title = T.title;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = T[el.dataset.i18n];
    for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", T[el.dataset.i18nLabel]);
    document.getElementById("how-text").innerHTML = T.howText;
    document.getElementById("how-regex").innerHTML = T.howRegex;
    for (const b of document.querySelectorAll("#lang [data-lang]")) {
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
      // Switching reloads the page (a new game) so every text, the map's too, is redone.
      b.addEventListener("click", () => {
        if (b.dataset.lang === lang) return;
        try { localStorage.setItem(LANG_KEY, b.dataset.lang); } catch { return; }
        location.reload();
      });
    }
  }
  applyI18n();

  // Map colours and one colour per option, as czech grepublic's first four groups.
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const C = dark
    ? { bg: "#15161a", road: "#55565e", roadDim: "#2e2f35", halo: "#15161a", border: "#3a3b42", place: "#8a8a92" }
    : { bg: "#f7f6f3", road: "#9a9aa0", roadDim: "#dddcd8", halo: "#ffffff", border: "#cfcdc6", place: "#77777d" };
  const OPT_COLORS = dark
    ? [{ line: "#ff7a50", label: "#ffd2c2" }, { line: "#00B8D9", label: "#b8f1fa" }, { line: "#2FA36B", label: "#c4ecd8" },
       { line: "#A78BFA", label: "#e0d6fd" }]
    : [{ line: "#e4572e", label: "#7a2410" }, { line: "#00B8D9", label: "#006b80" }, { line: "#2FA36B", label: "#1a6642" },
       { line: "#7A52CC", label: "#4a2f85" }];

  const $ = (id) => document.getElementById(id);
  const $sidebar = $("sidebar"), $round = $("round"), $dots = $("dots"), $total = $("total");
  const $play = $("play"), $intro = $("intro"), $prompt = $("prompt"), $options = $("options");
  const $verdict = $("verdict"), $after = $("after"), $explore = $("explore"), $next = $("next");
  const $result = $("result"), $tip = $("tooltip");

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const stripDia = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");
  // Pattern as shown: monospace, spaces as a faint "␣" so "^Horní " is unambiguous.
  const patHtml = (p) => `<code class="pat">${esc(p).replace(/ /g, '<span class="sp">␣</span>')}</code>`;

  // ---- data (czech grepublic's index, see its scripts/build_data.py) -------
  //   names[]   unique street names
  //   munis[]   [name, okres, x0, y0, x1, y1, px, py]
  //   streets[] [name, muni, x0, y0, x1, y1, px, py, side, rank]

  let names = [], namesFolded = [], streetsOfName = [], streets = [], munis = [];

  // Matches of every option of a question, in the order shown:
  // [{ munis: [ids], streets: [ids], n }]. Cached per pattern.
  const matchCache = new Map();
  const matchesOf = (q) => q.options.map((p) => {
    const key = q.in + "\u0000" + p;
    if (!matchCache.has(key)) matchCache.set(key, matchPattern(q.in, p));
    return matchCache.get(key);
  });
  function matchPattern(kind, p) {
    const re = new RegExp(stripDia(p), "iu"); // czech grepublic's defaults
    const m = kind === "m" ? munis.filter((mu) => re.test(mu.folded)).map((mu) => mu.i) : [];
    const s = [];
    if (kind === "s") for (let n = 0; n < names.length; n++) if (re.test(namesFolded[n])) s.push(...streetsOfName[n]);
    return { munis: m, streets: s, n: m.length + s.length };
  }

  // ---- map ----------------------------------------------------------------

  const width = (base, extra = 0) => [
    "interpolate", ["exponential", 1.6], ["zoom"],
    6, ["+", extra, ["*", base * 0.8, ["match", ["get", "r"], 0, 1.8, 1, 1.2, 2, 0.9, 3, 0.7, 4, 0.5, 5, 0.35, 0.25]]],
    10, ["+", extra, ["*", base, ["match", ["get", "r"], 0, 1.6, 1, 1.3, 2, 1.1, 3, 0.9, 4, 0.6, 5, 0.35, 0.25]]],
    16, ["+", extra, ["*", base * 6, ["match", ["get", "r"], 0, 2.2, 1, 1.8, 2, 1.5, 3, 1.3, 4, 1.0, 5, 0.6, 0.45]]],
  ];

  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  const map = new maplibregl.Map({
    container: "map",
    bounds: CZ_BOUNDS,
    fitBoundsOptions: { padding: 20 },
    maxBounds: [[4, 43], [27, 56]],
    maxZoom: 16,
    attributionControl: { compact: true },
    locale: T.mapLocale,
    style: {
      version: 8,
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      sources: {},
      layers: [{ id: "bg", type: "background", paint: { "background-color": C.bg } }],
    },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

  const NONE = ["==", ["get", "i"], -1];
  const idFilter = (ids) => (ids.length ? ["match", ["get", "i"], ids, true, false] : NONE);

  const phoneMQ = matchMedia("(max-width: 640px)"); // keep in sync with style.css
  const isPhone = () => phoneMQ.matches;
  // The part of the map the panel leaves free.
  const freePadding = () => isPhone()
    ? { top: 60, bottom: $sidebar.offsetHeight + 10, left: 10, right: 10 }
    : { top: 30, bottom: 30, left: $sidebar.getBoundingClientRect().right + 30, right: 30 };
  // After the panel has re-rendered (its height on phones changes the free part).
  const fitCountry = (animate) => requestAnimationFrame(() => map.fitBounds(CZ_BOUNDS, { padding: freePadding(), animate }));
  // Tell the CSS how tall the phone sheet is, so the map's attribution sits above it.
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--sheet-h", isPhone() ? $sidebar.offsetHeight + "px" : "0px");
  }).observe($sidebar);

  map.on("load", async () => {
    let index;
    try {
      const r = await fetch(DATA + "index.json");
      if (!r.ok) throw new Error(`index.json: HTTP ${r.status}`);
      index = await r.json();
    } catch (e) {
      $round.textContent = T.loadFailed(e.message);
      $round.classList.add("error");
      throw e;
    }
    names = index.names;
    namesFolded = names.map(stripDia);
    streets = index.streets;
    streetsOfName = names.map(() => []);
    streets.forEach((s, i) => streetsOfName[s[0]].push(i));
    munis = index.munis.map((m, i) => ({ i, name: m[0], folded: stripDia(m[0]), bbox: m.slice(2, 6), point: [m[6], m[7]] }));

    map.addSource("cz", {
      type: "vector",
      url: "pmtiles://" + new URL(DATA + "cz.pmtiles", location.href).href,
      attribution: T.attribution,
    });
    map.addLayer({
      id: "muni-hit-fill", type: "fill", source: "cz", "source-layer": "munis", filter: NONE,
      paint: { "fill-color": OPT_COLORS[0].line, "fill-opacity": 0.22 },
    });
    map.addLayer({
      id: "muni-borders", type: "line", source: "cz", "source-layer": "munis", minzoom: 9,
      paint: { "line-color": C.border, "line-width": 0.8, "line-dasharray": [3, 2] },
    });
    map.addLayer({
      id: "muni-any", type: "fill", source: "cz", "source-layer": "munis",
      paint: { "fill-color": "#000", "fill-opacity": 0 },
    });
    map.addLayer({
      id: "roads", type: "line", source: "cz", "source-layer": "streets",
      layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["-", 10, ["get", "r"]] },
      paint: { "line-color": C.road, "line-width": width(1) },
    });
    map.addLayer({
      id: "hits-casing", type: "line", source: "cz", "source-layer": "streets", filter: NONE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": C.halo, "line-width": width(1.6, 3), "line-opacity": 0.9 },
    });
    map.addLayer({
      id: "hits", type: "line", source: "cz", "source-layer": "streets", filter: NONE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": OPT_COLORS[0].line, "line-width": width(1.6, 1.5) },
    });
    map.addLayer({
      id: "muni-hit-line", type: "line", source: "cz", "source-layer": "munis", filter: NONE,
      paint: { "line-color": OPT_COLORS[0].line, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1, 12, 2.5] },
    });
    // Name tags of the current matches (see showMatches): municipalities at
    // every zoom, streets beside the street.
    map.addSource("tags", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
      id: "street-tags", type: "symbol", source: "tags", filter: ["==", ["get", "k"], "s"],
      layout: {
        "symbol-sort-key": ["get", "r"],
        "text-field": ["get", "n"],
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 10, 13, 12],
        "text-padding": 3,
        "text-variable-anchor-offset": ["match", ["get", "side"],
          1, ["literal", ["bottom-right", [-0.3, -0.2], "top-left", [0.3, 0.2]]],
          ["literal", ["bottom-left", [0.3, -0.2], "top-right", [-0.3, 0.2]]]],
      },
      paint: { "text-color": ["get", "c"], "text-halo-color": C.halo, "text-halo-width": 2 },
    });
    map.addLayer({
      id: "muni-tags", type: "symbol", source: "tags", filter: ["==", ["get", "k"], "m"],
      layout: {
        "symbol-sort-key": ["get", "a"],
        "text-field": ["get", "n"],
        "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 11, 12, 15],
        "text-padding": 3,
      },
      paint: { "text-color": ["get", "c"], "text-halo-color": C.halo, "text-halo-width": 2 },
    });

    fitCountry(false);
    setupHover();
    newGame();
  });

  // Colour the matches of each option (an empty list clears the map). A place
  // matching two options takes the first option's colour.
  function showMatches(q, res) {
    const sOwner = new Map(), mOwner = new Map();
    res.forEach((r, k) => {
      for (const s of r.streets) if (!sOwner.has(s)) sOwner.set(s, k);
      for (const m of r.munis) if (!mOwner.has(m)) mOwner.set(m, k);
    });
    const sf = idFilter([...sOwner.keys()]), mf = idFilter([...mOwner.keys()]);
    for (const id of ["hits-casing", "hits"]) map.setFilter(id, sf);
    map.setFilter("muni-hit-fill", mf);
    map.setFilter("muni-hit-line", mf);
    map.setPaintProperty("roads", "line-color", sOwner.size + mOwner.size ? C.roadDim : C.road);

    const colourBy = (owner, key) => {
      const by = new Map();
      for (const [id, k] of owner) { if (!by.has(k)) by.set(k, []); by.get(k).push(id); }
      if (by.size <= 1) return OPT_COLORS[by.size ? [...by.keys()][0] : 0][key];
      return ["match", ["get", "i"], ...[...by].flatMap(([k, ids]) => [ids, OPT_COLORS[k][key]]), OPT_COLORS[0][key]];
    };
    map.setPaintProperty("hits", "line-color", colourBy(sOwner, "line"));
    map.setPaintProperty("muni-hit-fill", "fill-color", colourBy(mOwner, "line"));
    map.setPaintProperty("muni-hit-line", "line-color", colourBy(mOwner, "line"));

    const features = [];
    for (const [m, k] of mOwner) {
      const mu = munis[m];
      features.push({
        type: "Feature",
        properties: { k: "m", n: mu.name, a: -(mu.bbox[2] - mu.bbox[0]) * (mu.bbox[3] - mu.bbox[1]), c: OPT_COLORS[k].label },
        geometry: { type: "Point", coordinates: mu.point },
      });
    }
    for (const [s, k] of sOwner) {
      const row = streets[s];
      features.push({
        type: "Feature",
        properties: { k: "s", n: `${names[row[0]]} · ${munis[row[1]].name}`, r: row[9], side: row[8], c: OPT_COLORS[k].label },
        geometry: { type: "Point", coordinates: [row[6], row[7]] },
      });
    }
    map.getSource("tags").setData({ type: "FeatureCollection", features });
  }

  // Hover: a street (name · municipality) or the municipality under the mouse.
  function setupHover() {
    map.on("mousemove", (e) => {
      const box = [[e.point.x - 4, e.point.y - 4], [e.point.x + 4, e.point.y + 4]];
      let label = null;
      const st = map.queryRenderedFeatures(box, { layers: ["hits", "roads"] }).find((f) => f.properties.n);
      if (st) label = st.properties.i !== undefined ? `${st.properties.n} · ${munis[streets[st.properties.i][1]].name}` : st.properties.n;
      else {
        // Matching municipalities at any zoom, the others once zoomed in a bit.
        const layers = map.getZoom() >= 8 ? ["muni-hit-fill", "muni-any"] : ["muni-hit-fill"];
        const mu = map.queryRenderedFeatures(e.point, { layers })[0];
        if (mu) label = mu.properties.n;
      }
      if (!label) { $tip.hidden = true; return; }
      $tip.textContent = label;
      $tip.style.left = e.point.x + "px";
      $tip.style.top = e.point.y + "px";
      $tip.hidden = false;
    });
    map.getCanvas().addEventListener("mouseleave", () => { $tip.hidden = true; });
  }

  // ---- game ---------------------------------------------------------------

  let game = null; // { qs: [question], round, total, answers: [{ pick, points, best }] }
  let rolling = 0;  // id of the count-up animation running after an answer

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Obce | Ulice: which set to play, remembered in the browser; changing it starts a new game.
  const $set = $("set");
  const getSet = () => $set.querySelector("input:checked").value;
  try {
    const v = localStorage.getItem(SET_KEY);
    if (v in QUESTIONS) for (const r of $set.querySelectorAll("input")) r.checked = r.value === v;
  } catch {}
  $set.addEventListener("change", () => {
    try { localStorage.setItem(SET_KEY, getSet()); } catch {}
    if (game) newGame();
  });

  function newGame() {
    // Random questions, each with its options in random order (colours and
    // keys 1–4 follow the order shown), so the first option isn't a safe bet.
    const qs = shuffle([...QUESTIONS[getSet()]]).slice(0, ROUNDS)
      .map((q) => ({ ...q, options: shuffle([...q.options]) }));
    game = { qs, round: 0, total: 0, answers: [] };
    rolling++;
    $total.textContent = "0";
    $result.hidden = true;
    $play.hidden = false;
    showQuestion();
  }

  function renderDots() {
    $dots.innerHTML = game.qs.map((_, i) => {
      const a = game.answers[i];
      const cls = a ? (a.best ? "best" : "part") : i === game.round ? "now" : "";
      return `<i class="${cls}"></i>`;
    }).join("");
  }

  function showQuestion() {
    const q = game.qs[game.round];
    $round.textContent = T.round(game.round + 1, game.qs.length);
    renderDots();
    const [intro, ask] = q[lang] ?? ["", T.ask[q.in]];
    $intro.textContent = intro;
    $prompt.textContent = ask;
    $options.classList.remove("answered");
    $options.innerHTML = q.options.map((p, k) =>
      `<button type="button" class="opt" data-k="${k}" style="--g:${OPT_COLORS[k].line}" aria-label="${esc(T.optionAria(p, k + 1))}">` +
        `<span class="fill"></span>` +
        `<span class="key" aria-hidden="true">${k + 1}</span>` +
        patHtml(p) +
        `<span class="res"><span class="cnt"></span><span class="pts"></span></span>` +
      `</button>`).join("");
    $verdict.innerHTML = "";
    $after.hidden = true;
    showMatches(q, []);
    fitCountry(true);
    $tip.hidden = true;
  }

  function answer(pick) {
    const q = game.qs[game.round];
    if ($options.classList.contains("answered")) return;
    const res = matchesOf(q);
    const max = Math.max(...res.map((r) => r.n));
    const pointsOf = (n) => (max ? Math.round((MAX_POINTS * n) / max) : MAX_POINTS);
    const points = pointsOf(res[pick].n);
    const best = res[pick].n === max;
    const tie = best && res.filter((r) => r.n === max).length > 1;
    game.answers[game.round] = { pick, points, best };
    const from = game.total;
    game.total += points;

    $options.classList.add("answered");
    const btns = [...$options.querySelectorAll(".opt")];
    btns.forEach((b, k) => {
      b.disabled = true;
      b.classList.toggle("picked", k === pick);
      b.classList.toggle("top", res[k].n === max);
      b.querySelector(".pts").textContent = `+${fmt(pointsOf(res[k].n))}`;
      if (k === pick) b.insertAdjacentHTML("beforeend", `<span class="tag">${esc(T.yourPick)}</span>`);
    });
    // Roll the counts, the bars and the total up together. A newer answer,
    // the results or a new game stops this roll (rolling = another id).
    const id = ++rolling;
    const t0 = performance.now();
    const step = (now) => {
      if (id !== rolling) return;
      const t = Math.min(1, (now - t0) / COUNT_MS), e = 1 - (1 - t) ** 3;
      btns.forEach((b, k) => {
        const n = Math.round(res[k].n * e);
        b.querySelector(".cnt").textContent = `${fmt(n)} ${T.count[q.in](n)}`;
        b.querySelector(".fill").style.width = (max ? (100 * res[k].n * e) / max : 100) + "%";
      });
      $total.textContent = fmt(Math.round(from + points * e));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);

    const bestK = res.findIndex((r) => r.n === max);
    $verdict.className = best ? "good" : "meh";
    $verdict.innerHTML = `<b>${esc(T.gained(points))}</b> ` +
      (best ? esc(tie ? T.tie : T.best) : T.notBest(patHtml(q.options[bestK]), fmt(max)));
    const p = new URLSearchParams();
    for (const o of q.options) p.append("q", o);
    p.set("in", q.in);
    $explore.href = "../czech-grepublic/#" + p.toString();
    $next.textContent = game.round + 1 < game.qs.length ? T.next : T.finish;
    $after.hidden = false;
    renderDots();
    showMatches(q, res);
    // Phones: from now on "Jak hrát" stays out of the way of the map.
    document.body.classList.add("played");
    if (isPhone()) fitCountry(true);
    $next.focus({ preventScroll: true });
  }

  function finish() {
    rolling++;
    $total.textContent = fmt(game.total);
    const n = game.qs.length, max = n * MAX_POINTS;
    const bestCount = game.answers.filter((a) => a.best).length;
    $round.textContent = T.round(n, n);
    game.round = n;
    renderDots();
    $play.hidden = true;
    $result.hidden = false;
    $("score").textContent = fmt(game.total);
    $("score-desc").textContent = T.outOf(fmt(max), bestCount, n);
    $("score-card").classList.toggle("perfect", game.total === max);
    $("recap").innerHTML = game.qs.map((q, i) => {
      const a = game.answers[i];
      return `<li class="${a.best ? "best" : ""}"><span class="n">${i + 1}</span>` +
        `<span class="opts">${q.options.map((p, k) =>
          `<span class="o${k === a.pick ? " picked" : ""}" style="--g:${OPT_COLORS[k].line}">${patHtml(p)}</span>`).join("")}</span>` +
        `<span class="pts">+${fmt(a.points)}</span></li>`;
    }).join("");
    showMatches(null, []);
    $("again").focus({ preventScroll: true });
  }

  $options.addEventListener("click", (e) => {
    const b = e.target.closest(".opt");
    if (b) answer(+b.dataset.k);
  });
  $next.addEventListener("click", () => {
    game.round++;
    if (game.round < game.qs.length) showQuestion();
    else finish();
  });
  $("again").addEventListener("click", newGame);

  // Keys 1–3 pick an option.
  addEventListener("keydown", (e) => {
    if (!game || e.metaKey || e.ctrlKey || e.altKey || $play.hidden || $options.classList.contains("answered")) return;
    const k = +e.key - 1;
    if (k >= 0 && k < game.qs[game.round].options.length) answer(k);
  });
})();
