# Snelheidsgrenzen OS Werkplek

Vastgelegd op 30 november 2026 op verzoek van Vince. De waarden staan centraal in src/lib/performance/budgets.json.

| Onderdeel | Doelgrens |
| --- | --- |
| Zichtbare klikfeedback | 100 ms |
| Schermwissel tot de pagina haar gegevens heeft | 1000 ms |
| Eerste document ophalen | 2000 ms |
| Provider-leesverzoek afbreken | 5000 ms |
| Provider-schrijfverzoek afbreken | 12000 ms |

De eerste drie waarden zijn prestatiedoelen die de meting controleert. Netwerk, apparaat, serverstart en databasebeschikbaarheid bepalen mede de werkelijke tijd. Een overschrijding verschijnt als [OS performance] in de browserconsole en laat de controle falen. De langere providerlimieten begrenzen uitval. Een afgebroken schrijfverzoek kan al verwerkt zijn. De bestaande versiecontrole en idempotente indiening blijven daarom nodig.

## Wat sneller is gemaakt

- Profiel, individuele rechten en MFA-niveau worden na de geverifieerde gebruiker tegelijk opgehaald.
- Dagoverzicht haalt de muntregels via de bestaande foreign key mee met de afslag. Dat bespaart een afzonderlijk databaseverzoek.
- De vorige-maandcontrole haalt alleen de benodigde identifiers op.
- Menu's laden een route vooraf bij aanwijzen of toetsenbordfocus. Maandtabs halen hun route bij selecteren op.
- Publieke merkafbeeldingen passeren de sessieproxy niet.
- Een dunne voortgangsbalk en menu-indicator reageren op navigatie.

## Opnieuw meten

Gebruik een productiebuild met de testconfiguratie. Start de lokale app en doorloop de schermen via het menu. De meetcode in src/components/page-performance.tsx bewaart maximaal twintig lokale records in een verborgen output-element met data-os-performance. Er wordt geen meetdata verstuurd en er worden geen namen, bedragen, queryparameters of tokens vastgelegd.

Kopieer in de browserconsole de inhoud naar een bestand onder test-results/performance.json met deze expressie.

    copy(document.querySelector('[data-os-performance]').textContent)

Voer vervolgens uit.

    npm run performance:check -- test-results/performance.json

De controle geeft exitcode 1 bij overschrijding en exitcode 0 als de aangeleverde metingen voldoen. Route-request meet alleen het netwerkverzoek, inclusief eventuele prefetch. Navigation meet van de klik tot PageReady na ontvangst van de pagina. Vergelijk deze soorten afzonderlijk. De eerste documentmeting omvat het antwoord van de server. De klikmeting gebruikt het eerstvolgende animatieframe als benadering van zichtbare feedback.

## Lokale controle op 30 november 2026

Productiebuild op localhost, bestaande testsessie met Supabase-testdatabase.

| Meting | Tijd |
| --- | --- |
| Eerste document, formulierbeheer | 1201 ms |
| Klikfeedback | 2–4 ms |
| Kassalijst | 420–787 ms |
| Rapportage | 487 ms |
| Dagoverzicht | 363 ms |
| Gebruikersbeheer | 442 ms |
| Nieuwe kassa-afslag | 270 ms |

Alle gemeten waarden voldoen. Dit zijn losse lokale proefmetingen, geen p95-garantie voor de online omgeving. De eerdere netwerkmeting voor dagoverzicht was 711 ms, na wijziging 429 ms. Totale schermwissel en netwerkduur zijn verschillende meetpunten.

De budgetcontrole is ook met een fictieve overschrijding van 1001 ms getest en faalt dan. 183 tests, typecheck en productiebuild zijn gecontroleerd. Op 1 december 2026 is Next.js bijgewerkt naar patch 16.4.6. De dependencycontrole meldt daarna nul kwetsbaarheden.
