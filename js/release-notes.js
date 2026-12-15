// Versies van de Steentijdatlas. De bovenste is de huidige versie: dit is de enige plek waar het versienummer staat.
// Gewone taal, kort: wat merk je ervan?
const RELEASES = [
  {
    version: '1.37.0',
    date: '2026-12-15',
    title: 'Museumfoto\'s als kleine plaatjes',
    notes: [
      'Bij museumvondsten zie je nu kleine foto\'s. Op de gebiedspagina staat een rijtje bij elke plaats. In het kaartje op de kaart staan er vier. Tik op een foto om het voorwerp te zien.',
      'Voorwerpen zonder vrije foto staan niet in de rij. De foto\'s worden pas geladen als je ze bekijkt.',
    ],
  },
  {
    version: '1.36.0',
    date: '2026-12-15',
    title: 'Meldingen na 2015 uit rapporten, en controle van Bakker 1982',
    notes: [
      'Archeologische rapporten bevatten tabellen met meldingen van na 2015. We lazen ze na. 9 meldingen waren echt nieuw: ze staan als aparte soort punt op de kaart (oranje), met het zaaknummer, het rapport en de tabelregel. Bij 13 andere klopte de tabelregel niet met de steentijd, die hebben we niet opgenomen.',
      'Bij 41 bestaande meldingen staat nu ook het zaaknummer uit zo\'n rapport, als tweede bron. Het gaat om dezelfde plek, periode en soort vondst. We schrijven erbij dat het waarschijnlijk dezelfde waarneming is. Er kwamen geen dubbele punten bij.',
      'De 14 punten uit Bakker (1982) hebben we gecontroleerd. De coördinaten zijn RD-kilometers en liggen bij de plek die de bron noemt. Hazendonk ligt 0,8 km van het bekende terrein, niet 4 km. Alle punten blijven staan.',
    ],
  },
  {
    version: '1.35.0',
    date: '2026-12-15',
    title: 'Nieuwe vindplaatsen uit kaarten van Flevoland en Den Haag',
    notes: [
      'De Provincie Flevoland en de gemeente Den Haag hebben open archeologiekaarten. We vergeleken 670 steentijdobjecten daaruit met ARCHIS en de Archeologische Monumentenkaart. 50 bleken nieuw voor deze atlas: 49 terreinen in Flevoland (vooral Almere) en 1 vindplaats in Den Haag. Ze staan nu als gebied op de kaart.',
      'Bij elk gebied staat wat de kaart zegt, letterlijk uit de kaart, met de bron en de licentie (CC0). Wat er gevonden is, staat niet in die kaarten; dat zeggen we erbij.',
      'Objecten die al in ARCHIS of in de AMK staan, hebben we niet nog eens toegevoegd.',
    ],
  },
  {
    version: '1.34.0',
    date: '2026-12-15',
    title: 'Literatuur: vindplaatsen uit artikelen en rapporten',
    notes: [
      'We hebben vrij te lezen artikelen, kronieken en rapporten doorzocht op steentijdvindplaatsen. 15 vindplaatsen waarvan de bron zelf een coördinaat noemt, staan nu als punt op de kaart, bijvoorbeeld Hazendonk, Zandwerven, Schokland-P14 en Ede. De meeste coördinaten zijn op een kilometer nauwkeurig; dat staat erbij.',
      'Bij 13 bestaande gebieden staat nu wat de literatuur erover zegt, met het letterlijke citaat en de pdf-pagina, bijvoorbeeld bij Habraken, Keuperheide en Holtingerzand. We koppelen alleen als de naam gelijk is en de plaats klopt. Bij twijfel koppelen we niet.',
      'Plaatsen die een bron alleen beschrijft, of alleen als kaartblad-getal noemt, staan niet als punt op de kaart.',
    ],
  },
  {
    version: '1.33.0',
    date: '2026-12-15',
    title: 'Museumvondsten',
    notes: [
      'Nieuwe kaartlaag: Museumvondsten (bij Kaartlagen, staat standaard uit). Je ziet 4.060 steentijdvoorwerpen uit museumcollecties, per plaats: bijlen, klingen, pijlpunten en andere vuurstenen werktuigen, onder meer van het Rijksmuseum van Oudheden.',
      'Let op: een museum noemt alleen de plaats waar iets gevonden is, niet de precieze plek. De punt staat daarom op het midden van de woonplaats (gevuld) of van de gemeente (open ring). Tik op een punt en kies "Bekijk de voorwerpen" voor de lijst met foto, periode, museum en een link naar het object.',
      'Op de pagina van een gebied staat nu een blok "Museumvondsten uit de omgeving" als een plaats met museumvoorwerpen binnen 1 km ligt. Het zegt niet dat die voorwerpen uit dat gebied komen.',
    ],
  },
  {
    version: '1.32.0',
    date: '2026-12-14',
    title: 'Onderzocht, niets gemeld',
    notes: [
      'Nieuwe kaartlaag: Onderzocht zonder steentijdmelding (bij Kaartlagen, staat standaard uit). Lichtgrijze arcering laat zien waar tussen 2002 en 2015 veldonderzoek is gedaan (boring, proefsleuf, opgraving of kartering) en ARCHIS 2 geen steentijdvondst meldt: 20.801 van de 28.695 onderzoeken. Je ziet de laag vanaf zoom 11.',
      'Let op: niet gemeld is niet hetzelfde als niet aanwezig. Een boring onderzoekt maar een klein deel van de grond, en meldingen na 2015 staan er niet in. Bureauonderzoek staat er niet in.',
      'Op de pagina van een gebied staat nu hoeveel veldonderzoeken het gebied raken en hoeveel daarvan een steentijdmelding hebben.',
    ],
  },
  {
    version: '1.31.0',
    date: '2026-12-14',
    title: "AMK-extra's: nieuwe en veranderde rijksmonumenten",
    notes: [
      "Er is een nieuwe kaartlaag: AMK-extra's (bij Kaartlagen, staat standaard uit). Je ziet archeologische rijksmonumenten die anders zijn dan op de Archeologische Monumentenkaart van 2014: 12 nieuwe, 24 die sinds 2014 beschermd zijn, 112 met een andere begrenzing en 12 die niet meer in het register staan.",
      'Tik op een vlak. Je ziet het nummer, wat er veranderd is en de omschrijving uit het register, met een link naar het register.',
      'Rijksmonumenten met een steentijdperiode in de omschrijving, in of vlak bij een gebied, staan nu ook bij dat gebied: 3 nieuwe vindplaatsen en 189 bestaande AMK-terreinen die nu ook hun rijksmonumentnummer noemen.',
    ],
  },
  {
    version: '1.30.0',
    date: '2026-12-14',
    title: 'Resetknop',
    notes: [
      'Linksonder op de kaart staat een resetknop, net als in Detect. Eén tik zet alles terug zoals bij de eerste keer openen: lichtgrijze kaart, alle filters uit, extra kaartlagen uit, heel Nederland in beeld.',
      'Licht of donker blijft zoals je het had gekozen.',
      'Per ongeluk getikt? Een paar seconden staat er Ongedaan maken naast de knop.',
    ],
  },
  {
    version: '1.29.1',
    date: '2026-12-14',
    title: 'Rustigere kaart',
    notes: [
      'De kaart is rustiger. Namen van gebieden staan niet meer over elkaar en lopen niet meer buiten beeld. Past een naam niet, dan blijft hij weg; zoom in en hij komt terug. Het gekozen gebied heeft altijd zijn naam.',
      'De blauwe ARCHIS-punten zijn kleiner en lichter. Losse punten zie je vanaf zoom 12; daarboven zie je groepen. Staat een melding al als vindplaats in een gebied, dan is hij niet dubbel getekend.',
      'Vindplaatsen van alle gebieden zie je vanaf zoom 13. Kies je een gebied, dan staan zijn vindplaatsen er meteen. Gebieden hebben een lichtere vulling als je ver uitgezoomd bent.',
    ],
  },
  {
    version: '1.29.0',
    date: '2026-12-14',
    title: 'Pingoruïnes en beekdalranden',
    notes: [
      'Er staan 86 gebieden bij aan de rand van water uit de ijstijd en van beken: 33 rond pingoruïnes en andere laagten met veen (vooral Drenthe) en 53 stroken langs de rand van een beekdal (Limburg, Drenthe en meer). Het idee erachter: jagers zaten graag aan de rand van open water.',
      'Een gebied staat er alleen als er steentijdvondsten gemeld zijn of een steentijdterrein ligt. Pingoruïne/ven en Beekdalrand hebben elk een eigen kleur en een eigen knop bij de filters.',
      'De breedte van de rand (150 meter) is een keuze, geen gegeven uit een bron. Dat staat erbij.',
    ],
  },
  {
    version: '1.28.0',
    date: '2026-12-14',
    title: 'Meer donken, en zand uit de Noordzee',
    notes: [
      'Er staan 68 gebieden bij waar het AMK-terrein zelf een donk, rivierduin of stroomrug noemt, onder andere bij Hardinxveld-Giessendam, Brandwijk en Schokland. Stroomrug heeft een eigen knop bij de filters.',
      'Nieuwe kaartlagen, standaard uit: Suppleties (waar zand is opgespoten, met jaar en volume) en Zandwinvakken op de Noordzee. Je vindt ze bij Kaartlagen.',
      'Bij een suppletie staat alleen een winvak als de bron het noemt. Dat geldt voor 22 geplande suppleties.',
    ],
  },
  {
    version: '1.27.0',
    date: '2026-12-14',
    title: 'Rivierduinen en donken',
    notes: [
      'De kaart toont nu 86 rivierduinen en donken in het rivierengebied: in Gelderland, Zuid-Holland, Overijssel, Flevoland, Noord-Brabant en Limburg. Een donk is een rivierduin onder een laag klei of veen.',
      'Een gebied staat er alleen als er steentijdvondsten gemeld zijn of een steentijdterrein ligt. Elk heeft zijn eigen kleur en een eigen knop bij de filters: Rivierduin/donk.',
    ],
  },
  {
    version: '1.26.0',
    date: '2026-12-13',
    title: 'Vondstrijke zandgebieden',
    notes: [
      'De kaart toont nu 327 nieuwe zandgebieden waar opvallend veel steentijdmeldingen liggen: dekzandruggen, dekzandwelvingen en stuwwallen in Gelderland, Drenthe, Noord-Brabant, Limburg, Overijssel, Utrecht, Noord-Holland, Fryslân en Groningen.',
      'Elk gebied is gekozen met open gegevens: de geomorfologische kaart (landvormen) en de ARCHIS-meldingen en AMK-terreinen. Per gebied staan de meldingen als vindplaatsen, met hun bron.',
      'Bij Gertenkamp zeggen twee bronnen iets anders over ARCHIS-waarneming 28462: een grafheuvel uit het Laat-Neolithicum, of een urnenveld uit de 7e eeuw voor Christus. Beide staan er nu bij.',
    ],
  },
  {
    version: '1.25.2',
    date: '2026-12-13',
    title: 'Nieuw icoon: de vuistbijl uit Doggerland',
    notes: [
      'Het icoon van de app is nu een vuurstenen vuistbijl op zand, getekend naar de vuistbijl uit de Noordzee op de omslag van het Doggerland-boek van het Rijksmuseum van Oudheden.',
      'Staat de atlas al op je beginscherm? Dan zie je het nieuwe icoon pas als je de app er opnieuw op zet.',
    ],
  },
  {
    version: '1.25.1',
    date: '2026-12-13',
    title: 'Atlas start weer op de iPhone',
    notes: [
      'Sinds vanavond bleef de atlas op de iPhone hangen op "Atlas laden…". Een cache-server van GitHub gaf een paar bestanden leeg door, en de atlas bewaarde die lege bestanden. Dat is opgelost.',
      'De atlas bewaart voortaan nooit meer een leeg bestand. Komt er toch iets leegs binnen, dan gebruikt hij de laatste goede kopie.',
    ],
  },
  {
    version: '1.25.0',
    date: '2026-12-13',
    title: 'Slimmer zoeken in rapporten',
    notes: [
      'Bij Wedderbergen (Stuifzand bij Blijham) zegt een onderzoek uit 2011 dat het stuifzand in de late middeleeuwen is ontstaan, door druk gebruik van een voorde in de beek. Boringen in 2017 vonden stuifzand op veen van ongeveer de 15e en 16e eeuw. Er zijn twee neolithische vuurstenen bijlen bekend, maar niet waar precies.',
      'Bij vijf andere stuifzanden (Noordlaarderbosch, Uddelsche Buurtveld, Het Reestdal, Gertenkamp en Dwingeloosche Heide) stond in de rapporten niets nieuws over de steentijd in of bij het gebied.',
      'Voor de volgende rondes is eerst gekeken waar de rapporten eigenlijk liggen: bij 44 van de 75 gebieden staat in DANS geen enkel rapport binnen 100 meter.',
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-13',
    title: 'ARCHIS-laag eerder zichtbaar',
    notes: [
      'De laag ARCHIS steentijd staat nu veel sneller op de kaart: op een trage 4G-verbinding na ongeveer 5,6 seconden, eerst was dat ruim 11. De gebiedsspelden komen net zo snel als eerst.',
      'Bij de Boschhuizerbergen bleek uit boringen in 2006 dat het stuifzand aan de westrand maar 20 tot 55 cm dik is, zonder sporen van mensen.',
      'Bij vijf andere stuifzanden (Grote Zand, Doornspijksche Heide, Orvelterzand, Zuid Hijkerzand en Planken Wambuis) stond in DANS niets nieuws over de steentijd.',
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-13',
    title: 'Meer verhalen uit opgravingsrapporten',
    notes: [
      'Drie stuifzanden kregen een verhaal uit DANS-rapporten: Stuifzand bij Gastel, Nieuwe Heide en Nieuw Milligsche Zand.',
      'Bij Gastel vond BAAC in 2020 en 2021 vlak bij het zand een plek van jagers uit het Midden-Mesolithicum, met vuursteen en kwartsiet uit België. Bij de Nieuwe Heide zijn de duinen volgens boringen oud, geen jong stuifzand. Bij Nieuw Milligen ligt het stuifzand minstens 2 m dik.',
      'Bij De Riegels, Hijkerveld en het stuifzand ten noordwesten van Aalden stond in DANS niets nieuws.',
      'De laag ARCHIS steentijd staat nu standaard aan. Ze komt na het eerste beeld op de achtergrond binnen. Zet je haar uit, dan blijft ze uit.',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-12-13',
    title: 'Verhalen uit opgravingsrapporten',
    notes: [
      'Gebieden met alleen ARCHIS- en monumentgegevens kregen een verhaal uit DANS-rapporten van archeologen. Dit keer vier stuifzanden: Stroesche Zand, Uffelterveen, Weerter- en Budelerbergen en Loozerheide.',
      'Stroesche Zand: bij de Wolweg vond BAAC in 2021 haardkuilen uit het Mesolithicum, een paalkuil uit het Midden-Neolithicum en klokbekeraardewerk, onder het stuifzand. Uffelterveen: vuursteen en een bekapte steen uit een opgraving van 2024.',
      'Bij Quin en Het Zand (Aa en Hunze) stond in DANS niets nieuws.',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-12-13',
    title: 'Monumentenkaart erbij, rustige start',
    notes: [
      'Uit de landelijke Archeologische Monumentenkaart (RCE) staan nu ruim 230 terreinen uit de steentijd bij de gebieden. Elk terrein heeft een punt in het midden, met de waarde en de omschrijving uit de kaart. Tien gebieden kregen hierdoor hun eerste uitwerking, waarvan zeven actieve stuifzanden.',
      'De kaart begint nu op hetzelfde niveau als Detect. De knop "Heel Nederland" werkt nog zoals eerst.',
      'Stippen en ARCHIS-punten zijn makkelijker aan te tikken. Liggen er twee dicht bij elkaar, dan kies je het punt dat het dichtst bij je vinger zit.',
    ],
  },
  {
    version: '1.20.1',
    date: '2026-12-13',
    title: 'Vindplaatsen als stippen',
    notes: [
      'Vindplaatsen en de punten van de ARCHIS-laag zijn nu ronde stippen in plaats van ruitjes. Kleur en grootte zijn hetzelfde gebleven.',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-12-13',
    title: 'ARCHIS-meldingen van heel Nederland',
    notes: [
      'Nieuwe kaartlaag: ARCHIS steentijd (heel Nederland). Je zet hem aan bij Kaartlagen. Dan zie je alle meldingen met steentijdvondsten, ook buiten de gebieden van de atlas.',
      'Ver weg zie je groepen met een getal. Vanaf zoom 10 zie je losse punten. Tik op een punt voor periode, soort vondst, meldingnummer en bron. Ligt het punt in een gebied, dan kun je daar direct naartoe.',
      'Het zijn meldingen, geen gecontroleerde vondsten. Meldingen na 2015 staan er niet in. De filters voor periode en vondsttype werken ook op deze laag.',
    ],
  },
  {
    version: '1.19.3',
    date: '2026-12-13',
    title: 'Rustiger punten en alle ARCHIS-meldingen',
    notes: [
      'Tik je op een punt, dan zie je nog maar één cirkel: die van dat punt. De andere punten van dezelfde vindplaats lichten zacht mee.',
      'De punten zijn kleiner en zachter. De cirkel heeft een lichte vulling en een dunne rand.',
      'De kaart schuift mee, zodat het punt boven het kaartje onderin staat.',
      'Van elk gebied staan nu alle ARCHIS-meldingen binnen het vlak of 100 meter ervan. Eerst waren dat er hooguit 8 of 5.',
    ],
  },
  {
    version: '1.19.2',
    date: '2026-12-13',
    title: 'Rustige kaart met groepen',
    notes: [
      'Ver uitgezoomd liggen de gebieden niet meer over elkaar. Gebieden die dicht bij elkaar liggen staan nu in één groep met een getal.',
      'Tik op een groep om in te zoomen. Zijn de gebieden ver genoeg uit elkaar, dan zie je ze weer los, met kleur en naam.',
      'Een gebied dat je kiest staat altijd los.',
    ],
  },
  {
    version: '1.19.1',
    date: '2026-12-13',
    title: 'Sneller starten en standaard licht',
    notes: [
      'De kaart staat weer sneller klaar. De gebieden komen eerst; vindplaatsen, vondsten en foto\'s laden daarna op de achtergrond.',
      'De atlas is nu altijd licht, met de lichtgrijze Esri-kaart, ook als je telefoon donker is. Met de knop met zon of maan bij de kaartknoppen zet je donker aan. Je keuze blijft bewaard.',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-12-12',
    title: 'ARCHIS 2 en zichtbaar zand',
    notes: [
      'Een tweede open ARCHIS-bron erbij: ARCHIS versie 2 (Rijksdienst voor het Cultureel Erfgoed, 2002–2015). Daarin staan ruim 14.000 steentijdwaarnemingen die niet in versie 1 stonden.',
      '45 gebieden met echt zichtbaar zand op de topografische kaart (TOP10NL) zijn nu uitgewerkt, waar een melding bij ligt. De samenvatting noemt hoeveel hectare zand de kaart toont.',
      'Vijf actieve stuifzanden zijn uitgewerkt en 57 gebieden hebben er nieuwe vindplaatsen bij.',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-12-12',
    title: 'Boswachterij Schoonloo erbij',
    notes: [
      'Boswachterij Schoonloo is uitgewerkt: een archeologisch terrein bij het Elpermeer (Zwarte Water) ligt voor een deel in het zand. Volgens de provincie Drenthe zijn hier sporen van bewoning uit het Laat-Paleolithicum en het Mesolithicum, met veel vuursteen. De bron is de open kaart van de provincie.',
      'Vijf andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
      'Voor nog vijf gebieden zijn aanwijzingen gevonden, maar de plek ten opzichte van het zand is niet vast te stellen. Die staan op "later".',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-12-12',
    title: 'Tachtig stuifzanden erbij',
    notes: [
      'Bron: ARCHIS versie 1 (Brandt & Wiemer 2002, DANS, CC BY-SA 4.0). Gegevens daaruit vallen ook onder CC BY-SA 4.0.',
      'Het oude landelijke register ARCHIS (stand 2002) staat open bij DANS. Daaruit zijn de meldingen met steentijdvondsten gehaald die in of vlak bij een actief stuifzand liggen. Ze staan nu als punten op de kaart.',
      '80 actieve stuifzanden zijn uitgewerkt, onder andere Quin, Loozerheide, Nieuwe Heide, Stroesche Zand, Uffelterveen, Hijkerveld, Grote Zand en Weerter- en Budelerbergen. Bij 41 van deze gebieden stond eerst dat er niets was gevonden. Dat klopte niet.',
      '48 gebieden die al klaar waren, kregen extra meldingen erbij.',
      'De kaart start sneller: de lange teksten komen er pas achteraan bij.',
      'Let op: dit zijn meldingen uit 2002. De periode is vaak een ruim bereik, de vondsten zijn niet opnieuw bekeken en nieuwere meldingen staan er niet bij.',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-12-12',
    title: 'Zeegse, Taarlo en Mantingerveld erbij',
    notes: [
      'Vijf actieve stuifzanden zijn uitgewerkt met meldingen uit het landelijke register ARCHIS, overgenomen uit twee rapporten van RAAP uit 2021: Mooi Zeegse en Zeegserduinen bij Zeegse (vuursteen op 26 tot 79 m van het zand, in de Zeegserduinen ook een grafheuvel), Stuifzand bij Taarlo (houtskool en vuursteen in het gebied), Stuifzand ten zuidwesten van Zuidlaren (een stuk steen uit het Neolithicum) en Mantingerveld (een stenen bijl).',
      'Het Mantingerzand heeft nu ook een vondstmelding: vuursteen uit het Laat-Paleolithicum tot het Mesolithicum.',
      'Tien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
      'Voor de Benderse Heide is niet vast te stellen welk stuifzand een rapport bedoelt; daarom staat daar nog niets.',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-12-12',
    title: 'Hooge Stoep en Hullenzand erbij',
    notes: [
      'Zes actieve stuifzanden zijn uitgewerkt: Hooge Stoep bij Gees (een plek met vuursteen uit het Laat-Paleolithicum, gevonden door amateurs in 1937), Hullenzand, Balingerzand en Spaarbankbosch bij Hoogeveen (vuursteen uit het Mesolithicum, uit meldingen in het landelijke register ARCHIS), Uilenbergjes bij Hilversum (grafheuvels uit het Neolithicum of de Bronstijd) en Voorste Veen (hunebed D10 vlak naast het gebied).',
      'Veertien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
      'Een nieuwe foto: Hooge Stoep.',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-12-12',
    title: 'Hoge Veluwe en Holtingerzand erbij',
    notes: [
      'Zes actieve stuifzanden zijn uitgewerkt: De Zanding bij Otterlo (vuurstenen spitsen en twee plekken met vuursteen, gevonden door een amateur), Otterlose Zand, Pampelse Zand en De Hoge Veluwe (vuurstenen werktuigen), Mosselse Zand (haardplaatsen met Gravette-spitsen) en Holtingerzand (een werkplaats uit het Laat-Paleolithicum, naar wie de Havelte Groep heet).',
      'Vijftien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
      'Drie nieuwe foto\'s: Otterlose Zand, Pampelse Zand en Holtingerzand.',
    ],
  },
  {
    version: '1.13.0',
    date: '2026-12-12',
    title: 'Hunebedden en zes stuifzanden erbij',
    notes: [
      'Zes actieve stuifzanden zijn uitgewerkt: De Strubben-Kniphorstbosch (Hamburgcultuur, een mesolithisch bijltje en de hunebedden D7 en D8), Boswachterij Sleenerzand (hunebed D49), Balloërveld, Gasterse Duinen (hunebed D10), Noorderduinen (hunebed D1) en Holtesch.',
      'Veertien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-12-13',
    title: 'Weer zes stuifzanden erbij',
    notes: [
      'Zes actieve stuifzanden zijn uitgewerkt: Weerterheide, Westerzand, Cadettenkamp, Postiljon (een nederzetting van de Trechterbekercultuur), Lemelerberg en Heuvingerzand.',
      'Veertien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
    ],
  },
  {
    version: '1.11.0',
    date: '2026-12-12',
    title: 'Zes stuifzanden erbij',
    notes: [
      'Zes actieve stuifzanden zijn uitgewerkt: Kootwijksche Veld (een kampje van de Hamburgcultuur), Lange Duinen, Boshoverheide, Zuiderheide, Oirschotse Heide (een kamp van de Ahrensburgcultuur) en Schaopedobbe.',
      'Dertien andere actieve stuifzanden zijn doorzocht. In openbare bronnen stond daar niets over de steentijd; dat staat nu bij die gebieden.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-12-13',
    title: 'Nieuwe achtergrondkaart',
    notes: [
      'De kaart heeft nu de rustige lichtgrijze kaart van Esri als achtergrond, net als Detect. Plaatsnamen staan boven de gebieden.',
      'In de donkere stand is de achtergrondkaart donkergrijs.',
      'Had je zelf een andere achtergrond gekozen? Die blijft staan. De oude kaarten kun je kiezen bij Kaartlagen.',
    ],
  },
  {
    version: '1.9.2',
    date: '2026-12-12',
    title: 'Betere namen',
    notes: [
      'Stuifzanden met dezelfde naam heten nu naar hun ligging, zoals "Stuifzand ten noorden van Bennekom". Namen als "Stuifzand bij Vught (Vught)" zijn weg.',
    ],
  },
  {
    version: '1.9.1',
    date: '2026-12-12',
    title: 'Rustiger kaart',
    notes: [
      'De bronvermelding van de kaart zit op de telefoon achter een klein ©-knopje linksonder. Zo ligt er niets meer achter het kaartje.',
      'Verdwenen stuifzanden met dezelfde naam hebben nu een echte ligging in de naam, zoals "ten noorden van Deelen", in plaats van een nummer.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-12-12',
    title: 'Stuifzand rond 1900',
    notes: [
      'Nieuwe kaartlaag "Stuifzand rond 1900": waar rond 1900 nog kaal stuifzand lag. Zet hem aan bij Kaartlagen.',
      'Er zijn 84 verdwenen stuifzanden bij gekomen. Die lagen rond 1900 nog open en zijn nu ontgonnen, bebost, bebouwd of afgegraven.',
      'Bij elk stuifzandgebied staat nu hoeveel kaal zand er rond 1900 lag.',
      'De gegevens komen uit de kaart Historisch Grondgebruik Nederland 1900 van Wageningen. Kustduinen en zandplaten in rivieren zijn eruit gehaald.',
    ],
  },
  {
    version: '1.8.1',
    date: '2026-12-12',
    title: 'Filters duidelijker',
    notes: [
      'Bij Filters zie je nu goed welke keuzes aan staan: die zijn gekleurd en hebben een vinkje, ook in de donkere stand.',
      'Bij Periode staat een nieuwe knop "Alle". Tik je alle perioden aan, dan zie je weer alle gebieden. Eerst verdwenen dan juist de stuifzanden waarvan de periode nog niet bekend is.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-12',
    title: 'Zes gebieden erbij en meer plekken op de kaart',
    notes: [
      'Zes gebieden zijn uitgewerkt: Strabrechtse Heide, Dwingelderveld, Holtingerveld, De Malpie, Meinweg en Geeneindsche Heide. Elke bewering heeft een bron.',
      'Op de Strabrechtse Heide staan nu ruim twintig vuursteenvindplaatsen langs de Witte Loop op de kaart.',
      'Zeventien vindplaatsen die eerst geen plek hadden, staan nu ook op de kaart, zoals Kootwijk 3 en 4, het Hulshorsterzand en de vindplaatsen rond De Brand.',
      "Vier van de nieuwe gebieden hebben een foto.",
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-12',
    title: 'Vindplaatsen op de kaart',
    notes: [
      'Vindplaatsen staan nu als eigen punt (een stip) op de kaart, als een openbare bron de plek noemt. Je ziet ze als je inzoomt, of als je een gebied opent.',
      'Tik op een stip: je ziet wat er gevonden is, hoe precies de plek bekend is en uit welke bron dat komt.',
      'Is de plek niet precies bekend, dan staat er een cirkel omheen.',
      'Op de pagina van een gebied heeft elke vindplaats met een plek de knop "Op de kaart".',
      'Op het Kootwijkerzand zijn het er ruim veertig: de opgraving Kootwijk 2 en de vindplaatsen uit een rapport van 2025.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-12',
    title: "Echte foto's",
    notes: [
      "Twaalf gebieden hebben nu een foto bovenaan, ook klein op de kaartjes. Tik op een foto om hem groot te zien.",
      "Bij de vondsten staat een voorbeeldfoto van het soort vondst, zoals een vuistbijl of een kerfspits. Dat is een voorbeeld uit een museum, niet de vondst zelf.",
      "Alle foto's komen van Wikimedia Commons, met een vrije licentie. Onder elke foto staat wie hem maakte.",
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-12',
    title: 'Zes stuifzanden erbij uitgewerkt',
    notes: [
      'Uitgewerkt met bronnen: Beekhuizerzand, Harskampsche Zand, Wapserzand, Lutterzand, Mantingerzand en Buurserzand.',
      'Beekhuizerzand: een nederzetting van de Trechterbekercultuur, in 1964 opgegraven, met veel aardewerk en vuursteen.',
      'Wapserzand: het verdwenen hunebed D52a met duizenden scherven. Harskampsche Zand en Lutterzand: vuursteen uit het Mesolithicum.',
      'Mantingerzand en Buurserzand: wel landschap en geschiedenis, maar in de bronnen geen steentijdvondsten. Dat staat er eerlijk bij.',
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-12',
    title: 'Kleine reparatie in het beheer',
    notes: [
      'Beheer: bij exporteren en weer importeren van bronnen als CSV blijft nu bewaard of een link werkt.',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-12',
    title: 'Bronnen nagelopen',
    notes: [
      'Alle bronlinks gecontroleerd. Drie links werkten niet of wezen naar de verkeerde publicatie; die gaan nu naar de goede plek. Bij één bron staat nu "link werkt niet".',
      'Ontbrekende auteurs, titels en jaartallen aangevuld, overgenomen uit de bronnen zelf.',
      'De atlas controleert voortaan elke week of de bronnen en kaartlagen nog werken.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-12',
    title: 'Als app op je beginscherm, en sneller',
    notes: [
      'Zet de atlas op je beginscherm (Safari: deel-knop, "Zet op beginscherm"). Hij opent dan als eigen app, ook zonder internet.',
      'De kaart staat er sneller: eerst de stippen, de vlakken komen er vanzelf bij.',
      'Namen op de kaart vallen niet meer achter de knoppen.',
      'Een bron opent als eigen pagina, met de gebieden die hem gebruiken.',
      'Op een gebiedspagina spring je met één tik naar Tijdlijn, Vondsten of Bronnen.',
      'Op de knop Kaartlagen zie je hoeveel lagen aan staan.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-11',
    title: 'Elk scherm helemaal, zonder schuivende vensters',
    notes: [
      'Op de telefoon zie je de kaart over het hele scherm, of een volledige pagina. Het halve venster onderin is weg.',
      'Onderin staat een vaste balk met Kaart, Gebieden, Bronnen en Over.',
      'Tik op een gebied op de kaart: onderin verschijnt een klein kaartje. Tik erop voor de hele pagina.',
      'Op een gebiedspagina staat linksboven een terugknop en rechtsboven "Op de kaart". Veeg-terug werkt ook.',
      'Zoeken, filters en kaartlagen openen als eigen pagina. De legenda zit achter een knop op de kaart.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-11',
    title: 'Overzichtelijke kaart en startscherm',
    notes: [
      'De uitgezochte gebieden staan als duidelijke stippen op de kaart. Zoom je in, dan zie je hun naam.',
      'De andere stuifzanden zijn lichter, zodat de kaart niet meer één groene vlek is.',
      'Het startscherm begint met zoeken en een lijst van de uitgezochte gebieden. Tik erop en de kaart gaat erheen.',
      'Filters en kaartlagen zitten achter de knop Filters.',
      'De kaart is in de donkere stand ook donker.',
      'Grotere kaartknoppen, en een knop om weer heel Nederland te zien.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-11',
    title: 'Alle stuifzanden van Nederland',
    notes: [
      'Ruim 1.300 stuifzandgebieden op de kaart, met hun echte randen. Ze komen uit de Natura 2000-habitatkaart en de landvormenkaart van Wageningen.',
      'Ver uitgezoomd zie je een stip per gebied, ingezoomd het hele gebied.',
      'Zes stuifzanden uitgezocht: Hulshorsterzand, Kootwijkerzand, Loonse en Drunense Duinen, Wekeromse Zand, Aekingerzand en Drouwenerzand. Met vondsten uit de steentijd, een tijdlijn en bronnen.',
      'Nieuwe kaartlaag: habitattypen van duinen en stuifzand. De landvormenkaart laadt weer.',
      'Versienummer en dit overzicht. Is er een nieuwe versie, dan zie je een oranje bolletje.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-11',
    title: 'Eerste versie',
    notes: ['Kaart, filters, legenda, gebiedspagina’s, bronnenregister en beheeromgeving.'],
  },
];
window.STEENTIJDATLAS_RELEASES = RELEASES;
