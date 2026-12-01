# Ontwikkelen zonder steeds in te loggen

Sinds 9 november 2026 (verzoek Vince): met `npm run dev` kan de app je automatisch inloggen **en** de authenticator-stap overslaan. De database krijgt gewoon een echte, met authenticator bevestigde sessie; er wordt geen beveiligingsregel versoepeld. Dit werkt alleen als `NODE_ENV=development` (dus `npm run dev`) en `NEXT_PUBLIC_APP_ENV=test`. Een productiebuild of de online versie negeert het altijd.

## Instellen (eenmalig)

1. Start de app met `npm run dev`, log in zoals altijd en ga naar **Mijn account → Nieuwe authenticator koppelen**.
2. Open **Op hetzelfde toestel? Gebruik de instelsleutel** en kopieer die sleutel.
3. Voeg de sleutel ook toe in je authenticator-app op je telefoon (handmatig invoeren) en bevestig de koppeling met de code uit die app.
4. Zet in `.env.local` (staat niet in Git):

```
DEV_LOGIN=jouw gebruikersnaam of e-mailadres
DEV_PASSWORD=jouw wachtwoord
DEV_TOTP_SECRET=de instelsleutel uit stap 2
```

5. Herstart `npm run dev`. Open http://127.0.0.1:3000: je komt direct in de werkplek.

Alleen `DEV_TOTP_SECRET` invullen kan ook: dan log je zelf in met wachtwoord, maar wordt de authenticator-code automatisch ingevuld. Na **Uitloggen** logt de app je niet meteen opnieuw in; klik dan op **Direct inloggen**.

## Let op

Met deze waarden in `.env.local` is je pc zelf genoeg om met jouw (beheerders)account op de testomgeving te komen. Gebruik het alleen op je eigen pc, nooit met een productieproject, en haal de regels weg (en verwijder die extra authenticator in Mijn account) als je ze niet meer nodig hebt.
