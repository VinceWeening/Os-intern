# Instelbaar kasformulier

Status 2 november 2026: gebouwd en toegepast op het gekoppelde Supabase-testproject. Alleen een beheerder kan `/formulierbeheer` openen of publiceren. Gebruik uitsluitend fictieve gegevens bij testen.

## Bediening

1. Open **Kasformulier instellen** en kies een vestiging.
2. Stel het standaard startsaldo in.
3. Wijzig namen, standaardbedragen, minima en verplichte invoer. Een leeg standaardbedrag betekent dat de medewerker zelf een bedrag invult; een optioneel leeg invoerveld telt als nul. Geldinvoer blijft altijd niet-negatief.
4. Voeg een bedrag of tussenuitkomst toe. Verplaats een nieuw veld met de pijlen tot het vóór de berekening staat waarin je het wilt gebruiken.
5. Kies bij een berekende uitkomst per regel een eerder veld en **optellen** of **aftrekken**. Verwijderen van een gebruikt veld vereist ook aanpassen van de verwijzende regels. Ongeldige of circulaire verwijzingen blokkeren publicatie.
6. Controleer het fictieve rekenvoorbeeld, vul een reden in en publiceer. Wisselen van vestiging verwerpt niet-gepubliceerde bewerkingen.

De vier vaste uitkomsten `cash`, `required`, `result` en `register` blijven bestaan voor status, overzicht en controle; hun namen en plus/minberekeningen zijn aanpasbaar. De geldcoupures en de veiligheidsregel dat het getelde geld niet onder het startsaldo mag liggen blijven vast. Het resultaat houdt de OS-betekenis: negatief is fooi, positief is tekort met verplichte toelichting. De bestaande rapportage houdt haar vaste kolommen; extra velden zijn wel volledig zichtbaar in de afslag en worden niet vanzelf extra rapportagekolommen.

## Opslag en versies

- `cash_form_versions`: onveranderlijke gepubliceerde definities per vestiging, met oplopende versie.
- `locations.cash_form_id`: huidige definitie voor een nieuwe telling.
- `cash_closings.form_definition_id`, `form_schema`, `custom_inputs` en `custom_totals`: definitie, invoer en uitkomsten van die specifieke telling.
- Bestaande concepten blijven hun oorspronkelijke formulier gebruiken, ook na heropenen. Historische afsluitingen zonder definitie behouden de oorspronkelijke OS-formule.
- Een nieuw, nog niet centraal opgeslagen formulier dat intussen is vervangen krijgt een versieconflict; invoer blijft lokaal behouden. Start daarna een actuele telling en neem de invoer gecontroleerd over.
- Alle bedragen blijven integer centen. De database voert de berekening en validatie zelf uit; clienttotalen worden niet vertrouwd. Alleen bekende eerdere velden, plus en min; er wordt geen JavaScript of SQL-formule uitgevoerd.
- Publicatie gebruikt versiecontrole en het wijzigingslog. Geen directe tabelwrites vanuit de app. Back-up/herstel moet ook formulierdefinities en audit meenemen; herstel de database als samenhangend geheel en test een oude afsluiting na herstel. Zie `PRODUCTIE.md` voor de resterende productieafspraken.

## Bestanden

- `src/lib/cash/form-definition.ts`: definitie controleren en bedragen voor het scherm berekenen.
- `src/lib/cash/form-actions.ts`: beheerder controleren en publiceren via Supabase.
- `src/components/admin/cash-form-settings.tsx`: formuliereditor en fictief rekenvoorbeeld.
- `src/lib/cash/model.ts`: bestaande geldtelling met optionele versiegebonden formulierinvoer.
- `supabase/migrations/*_configurable_cash_forms.sql`: tabellen, RLS, serverberekening, publicatie en koppeling met de bestaande opslagflow.

## Verificatie

`npm test` (104 tests), `npm run typecheck` en `npm run build` slagen. De PostgreSQL-tests voeren alle migrations uit en controleren nieuwe velden, minima, onbekende/circulaire verwijzingen, behoud van conceptversies, oude definitieve afsluitingen, dubbele indiening en rechten. De gekoppelde testdatabase is gecontroleerd met publiceren → fictief indienen → controleren binnen één teruggedraaide transactie: geen blijvende testafslag of gewijzigde formule.

In de ingelogde Chrome-sessie zijn toevoegen, verplaatsen, standaardbedrag, een extra plusregel en het rekenvoorbeeld gecontroleerd: € 250,00 + € 12,34 = € 262,34. Deze proefinstelling is niet gepubliceerd. De nieuwe kassatelling is tot de bevestigingspagina gecontroleerd: geteld € 200, startsaldo € 150, benodigd € 100, fooi € 5, kassabedrag € 235. Niet definitief ingediend via de browser.

Nog zelf testen op echte iPhone/iPad: numeriek toetsenbord, datumselectie, alle knoppen, geen horizontale scroll, heropenen en appicoon na toevoegen aan beginscherm. De Chrome-viewportinstelling wijzigde de werkelijke viewport niet; mobiele praktijkcontrole is dus nog open.

Onderaan formulierbeheer staat een tabel met alle invoervelden, plus/minformules en voorbeeldbedragen. De tabel volgt wijzigingen in namen, volgorde, standaardbedragen en rekenregels direct. Minimum en verplichte invoer staan bij het betreffende invoerveld. Deze weergave is in Chrome gecontroleerd door het standaard omzetbedrag tijdelijk te veranderen; benodigd en resultaat rekenden direct mee. De proefwijziging is teruggezet zonder publicatie.

## Tijdelijke opslag — 2 november 2026

Op verzoek van de gebruiker: maximaal één lokale herstelkopie per gebruiker per browser. Nieuwe invoer vervangt de vorige lokale kopie; oude per-afslagkopieën worden bij het openen samengevoegd tot de nieuwste. Na 72 uur vervalt gewone lokale invoer. Een onzekere indiening blijft behouden tot de uitkomst is gecontroleerd en kan niet door een andere telling worden overschreven. Een andere tab kan een nieuwere herstelkopie niet wissen bij het opslaan van een oudere telling.

**Concept opslaan** bewaart bewust centraal. Een concept dat nooit is ingediend vervalt na 72 uur zonder centrale wijziging; de database ruimt elk uur op (minuut 17). Heropende, ingediende en gecontroleerde afsluitingen en hun geschiedenis blijven behouden. De private opruimfunctie is niet aanroepbaar door appaccounts; zij gebruikt dezelfde vergrendeling als het opslaan. Cron-logregels van deze eigen taak vervallen na zeven dagen.

Migration `*_draft_retention.sql` is toegepast en de actieve Supabase Cron-taak gecontroleerd. De opruimfunctie is live met een fictieve afslag getest binnen een teruggedraaide transactie. 110 tests, typecheck en build slagen. Het tabbladicoon is nu een ronde SVG met het bestaande OS-logo.

## Compact invulscherm — 3 november 2026

Gebruiker wil vooral minder scrollen bij het **invullen**, niet in de afsluitingenlijst. Het formulier is daarom compacter gemaakt in `src/components/cash/cash-form.tsx` en `src/app/(werkplek)/kassa-afslag/cash.css`; de koppen van nieuwe/detailafslagen zijn ook compacter.

- Medewerker, vestiging en datum staan op brede schermen in één rij.
- Telling en betaalwijzen staan naast elkaar. Op zeer brede schermen staan biljetten en munten binnen de telling ook naast elkaar; op smalle schermen blijven de velden onder elkaar.
- Bedragen staan naast hun labels en overbodige herhaling van minimum €0 is weggehaald. Positieve minimumwaarden en validatie blijven zichtbaar.
- Berekende velden zijn optioneel via een selectievakje; uitkomsten met een invoerfout komen vanzelf in beeld.
- Opmerkingen en uitgebreide totalen zijn inklapbaar. Verplichte tekorttoelichting en fouten openen de opmerkingen; belangrijke uitkomsten plus opslaan/indienen blijven in de vaste onderbalk.
- Coupures, rekenregels, rechten, opslag, samenvatting en servervalidatie zijn hetzelfde gebleven.

Gecontroleerd in de bestaande Chrome-sessie: bij 2560×1440 ging de standaard formulierhoogte van ongeveer 2884 naar 938 pixels (circa 67% korter); de gehele pagina paste daarna zonder verticale of horizontale scroll. Dat is een meting van dit desktopformaat, geen garantie voor kleinere schermen. Berekende velden tonen/verbergen en Enter van het laatste biljet (€5) naar de eerste munt (€2) werken. Bij samenvatten met een onvolledige telling worden fouten en vereiste toelichting zichtbaar; er is niets centraal opgeslagen of ingediend tijdens deze UI-proef. 120 bestaande tests, typecheck en productiebuild geslaagd. Echte iPhone/iPad-praktijkcontrole blijft open.

### Automatisch passend op desktop — 3 november 2026

Het standaard invulscherm gebruikt bij minimaal 1320×900 CSS-pixels een bredere werkruimte, kleinere omringende marges en een compactere kop/metadata. Overbodige footer en dubbele standaardvestigingmelding worden daar weggelaten. Er is geen overflow verborgen: bij extra geopende inhoud of fouten blijft alles bereikbaar via normale scroll.

Browsercontroles met werkelijke viewportoverride: 1920×1080, 1440×900 en 1320×900 hebben in de standaardweergave geen horizontale of verticale scroll. Bij 390×844 is de indeling één kolom, met verticale maar zonder horizontale scroll. Dit controleert browserresponsiviteit; het is geen praktijkproef van een echt iPhone-toetsenbord. Tijdelijke viewportinstelling na de test hersteld. Productiebuild geslaagd; alleen CSS gewijzigd, geen rekenregels of gegevens.

### Lagere desktopvensters — 3 november 2026

Naar aanleiding van de gebruikersscreenshot is de activeringsgrens van de compacte desktopstijl verlaagd van 900 naar 780 pixels hoogte (bij minimaal 1320 pixels breed). De bovenbalk is 44 pixels hoog; titel, bovenmarge en metadata zijn verder ingekort. Dubbele toelichting bij een ongewijzigd startsaldo is verborgen; bij afwijkend startsaldo blijft de standaardinformatie beschikbaar. Ook smallere desktopvensters krijgen minder bovenruimte. Browserproef: standaardweergave past op 1667×850 en 1320×850 zonder verticale/horizontale scroll. Extra inhoud mag de pagina laten groeien. Build geslaagd; viewport na testen hersteld.


### Papieren kastelling als visueel voorbeeld — 3 november 2026

De standaard invoer volgt nu de eerste papieren foto: coupures in gelijnde kolommen, totaal geteld/startsaldo/contant direct onder de telling, en een betaalwijzentabel met totaal benodigd, resultaat en in te vullen in de kassa tussen de regels. Deze uitkomsten zijn altijd zichtbaar; de eerdere optie om berekende velden te verbergen vervalt. Bedragen zijn rechts uitgelijnd, invoercellen herkenbaar en tussenuitkomsten benadrukt. Aangepaste formulieren behouden hun ingestelde veldvolgorde en labels; tekens/formuletekst volgen de configuratie. Rekenregels, validatie, rechten en opslag zijn behouden. Zonder geldige telling verschijnt nog geen misleidend tekort.

Nieuwe bestanden: `src/lib/cash/presentation.ts` bepaalt presentatievolgorde/formulelabels, `src/components/cash/payment-table.tsx` toont de tabel en `src/components/cash/paper-entry.css` verzorgt de opmaak. `cash-form.tsx` verbindt deze met de bestaande invoer; `nieuw/page.tsx` gebruikt de titel Kastellingformulier. Test lokaal via `/kassa-afslag/nieuw`: vergelijk rijvolgorde met het papier, wissel aantal/bedrag, controleer de uitkomsten en klap opmerkingen open. Extra inhoud blijft via normale scroll bereikbaar.

Validatie: 125 tests, typecheck en productiebuild geslaagd. Standaardweergave in Chrome past zonder scroll op 1667×850 en 1320×850; 390×844 heeft verticale maar geen horizontale scroll. Geen centrale gegevens opgeslagen tijdens deze opmaakcontrole. Praktijktest op echte iPhone/iPad blijft open.

## Stappenweergave naast één scherm — 6 november 2026

Aanleiding: de wireframe "OS Werkplek" (Claude Design) toont de kassa-afslag in stappen; gebruiker koos "stappen proberen". Gebouwd als **schakelbare weergave** naast het bestaande scherm, met hetzelfde rekenmodel. De uitgaven-/correctiestap uit de wireframe is bewust niet overgenomen: dat is geen bevestigd OS-kasproces.

- Stappen: 1 Gegevens → 2 Tellen (met startsaldo) → 3 Omzet → 4 Betaalwijzen (met toelichting/opmerkingen) → 5 Indienen (de bestaande samenvatting met "Ja, definitief indienen"). Het overzicht blijft rechts staan op het bureauscherm en onder de stap op de telefoon.
- "Volgende" (ook Enter) controleert alleen de velden van de huidige stap. "Samenvatting en indienen" controleert alles en springt bij een fout naar de eerste stap met een fout. De stappenbalk toont ✓ (klaar) en ! (nog niet compleet); elke stap is aanklikbaar. Foutlinks bovenaan springen naar de juiste stap.
- Schakelaar "Stappen / Eén scherm" rechts in de opslagbalk; keuze per browser bewaard (`localStorage` `os-werkplek:kassa-weergave`, standaard stappen). Na "Concept opslaan" opent een nieuwe afslag opnieuw; de stap blijft dan bewaard (`sessionStorage` per afslag).
- Rekenregels, validatie, opslag, rechten en de weergave "Eén scherm" zijn ongewijzigd (op de kassabonstijl van het overzicht na, zie hieronder). Door de schakelaar is de opslagbalk wel ongeveer 15 pixels hoger.

Bestanden: `src/lib/cash/steps.ts` (stapindeling, pure functies), `src/components/cash/cash-steps.tsx` (stappenbalk en schakelaar) en `src/components/cash/cash-steps.css`; `cash-form.tsx` koppelt dit aan het formulier. Tests: `tests/cash-steps.test.ts`.

Gecontroleerd met een tijdelijke, alleen-lokale voorbeeldpagina `/dev-kassa-stappen` (fictief; inmiddels weer verwijderd). Niets centraal opgeslagen of ingediend.

**Besluit 6 november 2026 (gebruiker): beide weergaven blijven als vaste keuze.** De schakelaar "Stappen / Eén scherm" blijft rechts in de opslagbalk. Zonder bewaarde keuze opent het formulier in stappen; elke browser onthoudt de laatste keuze, dus op de gedeelde kassacomputer geldt één keuze voor iedereen. Open: praktijkproef aan de kassa.

### Kassabon en stappen zonder scrollen — 6 november 2026

Op verzoek van de gebruiker:

- **Overzicht als afgescheurde kassabon** (zoals in de wireframe): licht papier, ook in het donkere thema, met "OS STEAKHOUSE" en vestiging/datum als kop, gestippelde scheidingslijnen, het tekort of de fooi groot in rood/groen, "In te vullen in de kassa" in een gestippeld kader en een gekartelde onderrand (CSS-`mask`) met een schaduw die de rand volgt. Geldt voor beide weergaven; de samenvatting en de afdruk zijn ongewijzigd. Stijl in `src/components/cash/cash-bon.css`.
- **Stappen zonder scrollen** op het bureauscherm (vanaf 1000 pixels breed): het formulier loopt precies tot de onderkant van het scherm. `cash-form.tsx` meet waar het formulier begint (`--steps-top`). Tellen is in stappen compacter: biljetten en munten naast elkaar, lagere rijen, en totaal/startsaldo/contant in één rij. Omzet en betaalwijzen staan in twee kolommen; toelichting en opmerkingen naast elkaar. Mocht een stap op een heel laag scherm toch niet passen, dan scrollt alleen dat blok en blijven de knoppen en de bon in beeld. Op de telefoon scrolt de pagina gewoon, met Volgende in de vaste onderbalk.

Gemeten op de voorbeeldpagina (die heeft nog een extra regel "Ontwerpvoorbeeld" bovenaan): bij 1024×768, 1140×800, 1280×1024, 1366×657 en 1920×1080 hoeft in geen enkele stap gescrold te worden (pagina, stapblok en bon); bij 390×844 geen horizontale scroll. Daarna ook het echte formulier `/kassa-afslag/nieuw` met de ingestelde velden bekeken (ingelogd, niets ingevuld of opgeslagen): bij 1212×846 geen scroll in alle stappen. 135 tests, typecheck en productiebuild geslaagd.

### Eindbon en foutlijst in stappen — 6 november 2026

- **Kastellingformulier aan het einde als grote afgescheurde bon:** de samenvatting vóór "Ja, definitief indienen" en de bevestiging direct erna tonen het kastellingformulier als groot bonpapier: licht papier ook in het donkere thema, logo/"OS STEAKHOUSE"/"KASTELLINGFORMULIER" gecentreerd, gestippelde lijnen, tekort/fooi groot in kleur en een gekartelde onderrand. Alleen daar (`.cash-end-bon` in `cash-bon.css`); detailpagina, dagoverzicht en afdruk zijn ongewijzigd. Een eerdere proef om ook de invulstappen op groot papier te zetten is op verzoek van de gebruiker teruggedraaid: de stappen blijven zoals ze waren. De eindbon is lang (telling per coupure), dus daar scrol je nog.
- **Foutlijst in stappen:** fouten van de huidige stap staan al bij het veld; bovenaan staan in de stappen alleen nog fouten uit andere stappen (en van berekende uitkomsten, die geen eigen veld hebben). Zo duwt een fout de stap niet uit beeld.

Ook opgelost: de databasetest "read-all does not bypass personal location restrictions" faalde sinds 4 november doordat de vaste testdatum 1 november buiten het inzagevenster van 2 dagen viel (`private.recent_cutoff()`). De test maakt nu zelf afslagen van vandaag aan, zodat alleen de vestigingsbeperking wordt getest.
