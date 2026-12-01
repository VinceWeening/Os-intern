# Beslislog OS Werkplek

Dit register onderscheidt keuzes van werkelijke implementatie. Bron voor nieuwe richting: door gebruiker aangeleverde overdracht van 3 november 2026. Externe documentatieclaims daarin zijn nog niet opnieuw gecontroleerd.

| Datum / bron | Besluit of richting | Status / gevolg |
| --- | --- | --- |
| 1–2 november, gesprek en code | Next.js/TypeScript + Supabase; eigen rollen, server/RLS, TOTP, geen openbare registratie; geld in centen en werkdatum apart | Gebouwd; bestaande code als uitgangspunt houden |
| 2 november, gebruiker | Plus/minformulier per vestiging; historie aan oorspronkelijke rekenversie houden | Gebouwd; geen nieuwe kas-/fooienregels aannemen |
| 2 november, gebruiker | Eén lokale herstelkopie, nooit ingediende concepten na 3 dagen opruimen; onzekere indiening/historie beschermen | Gebouwd; geen algemene 3-dagenretentie voor definitieve afsluitingen/dagdocumenten |
| 2 november, gebruiker | Dagoverzicht per vestiging/werkdatum; ‘spil’ = verspilling; feedback binnen Mijn account voor medewerkers | Eerste versie gebouwd; definitieve dagafsluiting en aanlevering nog open |
| 3 november, overdracht | Eén modulaire app en centrale database voor beide vestigingen | Voorkeursarchitectuur; geen microservices introduceren |
| 3 november, overdracht | Render als hostingrichting, GitHub voor versiebeheer/automatische checks | Vervangt eerdere Vercel-richting in planning; geen deployment/migratie uitgevoerd |
| 3 november, overdracht | Tailwind, eventueel shadcn, Zod en Playwright als technische richting | Nog niet aanwezig; alleen doelgericht invoeren, geen blinde rewrite of frameworkmigratie |
| 3 november, overdracht | Eerst PWA op telefoon/tablet/pc; native app eventueel later | Geen aparte desktopapp; backend herbruikbaar houden |
| 3 november, overdracht | Eerst één bestaande handeling automatiseren: voorkeur PAY, dan PAX-mail, kassabron en printservice | Volgende stap nog afspreken; nu uitsluitend documentatie/planning |
| 3 november, overdracht | PAY en PAX apart zichtbaar; bronoverlap controleren; ontbrekend is niet ontvangen; definitieve snapshots niet stil wijzigen | Eisen voor toekomstige adapters; mogelijkheden/toegang nog bevestigen |
| 3 november, overdracht | Printwachtrij → lokale Windows-service → printer; alleen uitgaande verbinding | Toekomstontwerp; hardware/protocol en samenloop bestaande kassa eerst onderzoeken |
| 3 november, overdracht | Eén functie per keer, uitleg voor beginnend developer, testbewijs en reviewmoment | Vaste werkwijze; ideeën eerst in backlog, niet automatisch bouwen |
| 6 november, gebruiker (n.a.v. wireframe) | Kassa-afslag in stappen uitproberen naast één scherm | Proef gebouwd als schakelbare weergave, standaard stappen; rekenmodel ongewijzigd, geen uitgavenstap; keuze na praktijkproef |
| 6 november, gebruiker (n.a.v. wireframe) | Overzicht als afgescheurde kassabon; in stappen niet naar beneden hoeven scrollen | Gebouwd: bonstijl in beide weergaven, rest blijft OS-huisstijl; stappen vullen precies het bureauscherm |
| 6 november, gebruiker | Beide weergaven (stappen en één scherm) behouden als keuze; vervangt "keuze na praktijkproef" | Schakelaar blijft in de opslagbalk; standaard stappen, keuze per browser bewaard; tijdelijke voorbeeldpagina verwijderd |
| 6 november, gebruiker | Kastellingformulier aan het einde als grote afgescheurde bon; de stappen zelf blijven zoals ze waren | Gebouwd in de samenvatting vóór en direct na indienen; detailpagina, dagoverzicht en afdruk ongewijzigd |
| 6 november, gebruiker | Snelle online testversie om zonder deze pc te testen en te laten zien | Vercel-preview (project os-werkplek) op de Supabase-testomgeving, afgeschermd; geen productie; hostingrichting blijft Render; GitHub-koppeling uitgezet |
| 9 november, gebruiker | Beheerders voegen zelf gebruikers toe (ook kassa-accounts met gebruikersnaam) en kunnen een nieuw wachtwoord instellen | Gebouwd via Edge Function `admin-users`; geheime sleutel blijft in Supabase, app houdt alleen de publishable key; deploy + migratie nog uit te voeren |
| 9 november, gebruiker | Authenticator-code blijft verplicht, ook voor het gedeelde kassa-account | Geen uitzondering gebouwd; kassacomputer blijft na één keer inloggen ingelogd |
| 9 november, gebruiker | Kassa-afslag als maandoverzicht met per dag de afslag per vestiging; maandkeuze als even grote tabs | Gebouwd; vervangt de lijst "100 meest recente"; ook in Rapportage vervangt de maandtab het maandveld |
| 9 november, gebruiker | Eén knop die een PDF van één pagina downloadt per afslag | Gebouwd (`pdf-lib`, A4, altijd 1 pagina); daarnaast ‘Hele maand als PDF’ (1 pagina per afslag); vervangt ‘Afdrukken / bewaren als PDF’ |
| 9 november, gebruiker | Bij npm run dev niet steeds inloggen/authenticator | Dev-snelkoppeling met DEV_*-waarden in .env.local (echte aal2-sessie, alleen development + test); zie ONTWIKKELEN.md |
| 9 november, gebruiker | Maanddownload als map met losse PDF's, namen jjjjMMdd-kassaafslag | ZIP met map `jjjjMM-kassaafslagen/`; bij twee vestigingen op één dag komt de vestiging achter de naam; losse PDF en backup-bijlage volgen dezelfde naam |
| 9 november, gebruiker | Gecontroleerde afslag automatisch als backup mailen naar een zelf in te stellen adres | Gebouwd via SMTP (`nodemailer`), adres in Kasformulier instellen; mailserver nog in te stellen, zie BACKUP-MAIL.md |
| 9 november, gebruiker | Bazen krijgen minder rechten dan de beheerder, maar mogen wel zelf medewerkers toevoegen | Recht ‘Medewerkers toevoegen’ (`users.create`): alleen nieuwe accounts, rollen zonder beheerdertoegang en binnen eigen rechten/vestigingen; overig beheer blijft bij de beheerder. Migratie + nieuwe Edge Function nog uit te rollen |

Als een nieuwe keuze afwijkt van een eerdere keuze: noteer de vervanging met bron en datum. Een leveranciersmogelijkheid wordt pas ‘bevestigd’ na controle van officiële documentatie/accountrechten; een geslaagde lokale test maakt iets nog niet productiegeschikt.
