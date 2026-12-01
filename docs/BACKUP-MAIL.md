# Backup-mail van gecontroleerde afslagen

Gebouwd op 9 november 2026 op verzoek van Vince: elke kassa-afslag die als **gecontroleerd** wordt gemarkeerd, gaat automatisch als PDF van één A4-pagina naar een e-mailadres dat een beheerder zelf instelt. Bedoeld als extra backup naast de database.

## Hoe het werkt

1. Een controleur (recht `cash.review`) klikt op **Als gecontroleerd markeren**.
2. De server maakt de PDF (dezelfde als de knop **PDF downloaden**) en mailt die naar het ingestelde adres.
3. Elke poging wordt vastgelegd in `cash_closing_backups` (verstuurd of mislukt, met een korte foutcode, nooit de inhoud).
4. Mislukt het versturen, dan blijft de afslag gewoon gecontroleerd. Op de afslag staat dan **Backup opnieuw versturen**. In het maandoverzicht zie je per afslag "backup gemaild" of "backup mislukt".

Het adres en aan/uit staan in **Kasformulier instellen → Backup per e-mail** (alleen beheerders). Wijzigingen krijgen een versie en komen in het wijzigingslog van Gebruikersbeheer ("Instelling"). Met **Testmail versturen** controleer je de mailserver zonder afslaggegevens.

## Eenmalig inrichten

### 1. Database-update

Migratie `supabase/migrations/20261109120000_accounts_backup_mail.sql` toevoegen aan de **test**omgeving:

```powershell
npx supabase login
npx supabase link --project-ref sbwypfyjqftodfmceast
npx supabase db push
```

Zonder deze update werkt de rest van de app gewoon; het instelscherm meldt dan dat de update ontbreekt.

### 2. Mailserver (SMTP)

De app verstuurt via een gewoon SMTP-account. Zet deze waarden **alleen op de server**: in `.env.local` voor lokaal en als Environment Variables in Vercel/Render. Nooit met `NEXT_PUBLIC_` ervoor, nooit in Git.

| Naam | Voorbeeld | Uitleg |
| --- | --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` | Mailserver |
| `SMTP_PORT` | `465` | 465 (SSL) of 587 (STARTTLS) |
| `SMTP_USER` | het verzendende adres | Inlognaam bij de mailserver |
| `SMTP_PASSWORD` | app-wachtwoord | Bij Gmail: een **app-wachtwoord**, niet je gewone wachtwoord |
| `SMTP_FROM` | `OS Werkplek <adres@…>` | Optioneel, anders `OS Werkplek <SMTP_USER>` |

Gmail: zet 2-stapsverificatie aan op het Google-account, maak via Google-account → Beveiliging → App-wachtwoorden een app-wachtwoord en gebruik dat als `SMTP_PASSWORD`. Een eigen domeinmailbox (bijv. van OS Steakhouse) of een dienst als Resend/Brevo werkt ook via SMTP.

Na het zetten van de waarden: dev-server herstarten of opnieuw deployen. Daarna in de app **Testmail versturen**.

## Privacy en grenzen

- De PDF bevat namen, bedragen en opmerkingen van die avond. Kies dus een adres waar alleen bevoegde mensen bij kunnen.
- Alleen het ingestelde adres ontvangt mail; controleurs kunnen geen ander adres kiezen.
- In logs staan alleen foutcodes (zoals `SMTP_AUTH`), geen adressen of inhoud.
- Getest met fictieve data: PDF-opbouw (altijd 1 pagina, ook met 30 velden en lange opmerkingen), mailbericht met PDF-bijlage (zonder echt te versturen), database-rechten. **Nog niet getest:** echt versturen via een mailserver; dat kan pas na stap 2.
