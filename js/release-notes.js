// Versies van de Steentijdatlas. De bovenste is de huidige versie: dit is de enige plek waar het versienummer staat.
// Gewone taal, kort: wat merk je ervan?
const RELEASES = [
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
