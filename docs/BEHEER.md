# Beheerhandleiding

De beheeromgeving (`beheer.html`) werkt in de browser op een **lokale werkkopie**. Er is geen server die wijzigingen opslaat; dat houdt de site eenvoudig en veilig.

## Werkwijze

1. Open `beheer.html` (lokaal via `npm run serve`, of op de gepubliceerde site).
2. Voeg gebieden, vondsten, vindplaatsen of bronnen toe of wijzig ze. Bij opslaan draait meteen de controle; een bewering zonder bron, een onbekende bron-ID of een coördinaat buiten Nederland wordt geweigerd.
3. Ga naar **Import/export** en exporteer de gewijzigde bestanden (`gebieden.geojson`, `vondsten.json`, `bronnen.json`, `vindplaatsen.geojson`, `wijzigingen.json`).
4. Vervang de bestanden in `data/`. Is `gebieden.geojson` veranderd, draai dan `npm run kaartbestanden` (maakt de snelle kaartbestanden van de site opnieuw). Draai `npm run validate` en commit. Na een push publiceert GitHub Pages de nieuwe versie.

De werkkopie staat alleen in de browser waarin je werkt. Verwerp hem na publicatie (knop bovenaan).

## Importeren

- **GeoJSON**: gebieden (ID's `GB-…`) of vindplaatsen (`VP-…`), volledige records.
- **JSON**: bronnen of vondsten in hetzelfde formaat als de export.
- **CSV**: met de kolommen uit de CSV-export. Gebieden-CSV bevat alleen basisvelden; beweringen, perioden en tijdlijn blijven behouden als het ID al bestaat. Scheidingsteken `,` of `;` wordt automatisch herkend (Excel NL gebruikt `;`).

Je ziet eerst hoeveel records nieuw en bijgewerkt zijn en of de controle foutloos is. Met fouten kan niet worden geïmporteerd.

## Regels voor invoer

- Elke bewering krijgt een bron. Is er geen bron, gebruik dan status **O** en leg in *onzekerheid* uit wat er bekend is.
- Neem coördinaten alleen over uit een bron en vermeld die bij *Bron(nen) voor de locatie*.
- Ligging: staat de plek in een openbare bron, dan mag hij op de kaart (met bron en nauwkeurigheid). Alleen als de bron zelf de ligging afschermt: vink *gevoelig* aan en voer een gegeneraliseerde coördinaat in. Een punt voor een vindplaats voeg je toe via GeoJSON-import met het veld `ligging`.
- Wijs een cultuur alleen toe als de bron dat doet. Levallois is een techniek, geen cultuur.
- Zet *registratie* pas op **gecontroleerd** als een deskundige het record heeft nagekeken.
- Paleontologische vondsten krijgen geen archeologische periode.

## Bronnen koppelen

Typ in een bronveld één of meer ID's, gescheiden door spaties. Een pagina voeg je toe met `@`: `B-001@22083 B-003`. Het invoerveld stelt bestaande bronnen voor.
