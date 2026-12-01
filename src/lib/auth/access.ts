// Accounts without a mailbox (such as the shared cash computer) sign in with a
// name. Supabase needs an e-mail, so the name maps onto a reserved domain that
// can never receive mail. Gebruikersbeheer creates such accounts itself.
export const USERNAME_DOMAIN = 'gebruiker.os-werkplek.invalid';

// "Kassa Heiloo", " kassa-heiloo " and "KASSA-HEILOO" are the same name.
export function normalizeUsername(value: string): string | null {
  const name = value.trim().toLowerCase().replace(/\s+/g, '-');
  return /^[a-z0-9][a-z0-9._-]{1,39}$/.test(name) ? name : null;
}
export function loginEmail(value: string): string | null {
  const login = value.trim();
  if (login.includes('@')) return login.length <= 254 ? login.toLowerCase() : null;
  const name = normalizeUsername(login);
  return name ? `${name}@${USERNAME_DOMAIN}` : null;
}
// Supabase never says whether an account exists; these messages only explain
// the cases a colleague can act on.
export function signInError(code: string | undefined, status?: number): string {
  if (code === 'invalid_credentials')
    return 'Gebruikersnaam/e-mailadres of wachtwoord klopt niet. Let op hoofdletters in het wachtwoord. Wachtwoord kwijt? Een beheerder kan in Gebruikersbeheer een nieuw wachtwoord instellen.';
  if (code === 'email_not_confirmed')
    return 'Dit account is nog niet geactiveerd. Vraag een beheerder om in Gebruikersbeheer een nieuw wachtwoord in te stellen; daarmee wordt het account ook geactiveerd.';
  if (code === 'over_request_rate_limit' || status === 429)
    return 'Te veel pogingen achter elkaar. Wacht een paar minuten en probeer het dan opnieuw.';
  if (code === 'user_banned') return 'Dit account is geblokkeerd. Neem contact op met je beheerder.';
  return 'Inloggen lukt nu niet. Controleer je verbinding en probeer het zo opnieuw.';
}

// The name to type at the login screen, or null for a normal e-mail account.
export function usernameOf(email: string): string | null {
  const suffix = `@${USERNAME_DOMAIN}`;
  return email.toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length) : null;
}

export function needsAuthenticator(currentLevel: string | null, verifiedFactors: number) {
  return currentLevel !== 'aal2' || verifiedFactors < 1;
}

export function canRemoveAuthenticator(verifiedIds: string[], factorId: string, currentLevel: string | null) {
  return currentLevel === 'aal2' && verifiedIds.length > 1 && verifiedIds.includes(factorId);
}
