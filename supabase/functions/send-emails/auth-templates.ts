// AURA PET SHOP — e-mails de connexion (confirmation d'adresse, mot de passe, changement d'adresse).
// Appelés par Supabase Auth (« Send Email Hook »). Fichier sans dépendance externe.
import { type Mail, button, code, layout, p, small } from "./layout.ts";

export type AuthEmail = { to: string; kind: "auth_signup" | "auth_recovery" | "auth_email_change" | "auth_other"; subject: string; mail: Mail };
type User = { email?: string; new_email?: string };
type EmailData = { token?: string; token_hash?: string; token_new?: string; token_hash_new?: string; redirect_to?: string; email_action_type?: string; site_url?: string };

const FOOTER = "AURA PET SHOP — message de sécurité envoyé à la suite d'une demande faite sur notre site.";

/** Lien de validation servi par Supabase Auth, qui renvoie ensuite le client sur le site. */
export function verifyUrl(supabaseUrl: string, hash: string, type: string, redirectTo: string): string {
  return `${supabaseUrl.replace(/\/$/, "")}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(type)}&redirect_to=${encodeURIComponent(redirectTo)}`;
}

/** Un ou deux e-mails à envoyer pour la demande reçue (deux lors d'un changement d'adresse sécurisé). */
export function authEmails(supabaseUrl: string, user: User, e: EmailData): AuthEmail[] {
  const type = e.email_action_type ?? "", to = user.email ?? "", redirect = e.redirect_to || e.site_url || "";
  const url = (hash?: string) => (hash ? verifyUrl(supabaseUrl, hash, type, redirect) : "");
  const digits = (t?: string) => (t && /^\d{4,10}$/.test(t) ? [p("Ou saisissez ce code sur le site :"), code(t)] : []);
  switch (type) {
    case "signup":
      return [{ to, kind: "auth_signup", subject: "Confirmez votre adresse e-mail — AURA PET SHOP", mail: layout("Confirmez votre adresse e-mail", [
        p("Bonjour,"),
        p("Merci d'avoir créé votre compte AURA PET SHOP. Confirmez votre adresse pour retrouver vos commandes, vos adresses et les fiches de vos animaux."),
        ...(url(e.token_hash) ? [button("Confirmer mon adresse", url(e.token_hash))] : []),
        ...digits(e.token),
        small("Ce lien et ce code sont valables pendant une durée limitée. Vous n'avez pas créé de compte ? Ignorez ce message : sans confirmation, aucun compte n'est activé.")], FOOTER) }];
    case "recovery":
      return [{ to, kind: "auth_recovery", subject: "Votre nouveau mot de passe — AURA PET SHOP", mail: layout("Choisissez un nouveau mot de passe", [
        p("Bonjour,"),
        p("Vous avez demandé à changer le mot de passe de votre compte AURA PET SHOP."),
        ...(url(e.token_hash) ? [button("Choisir un nouveau mot de passe", url(e.token_hash))] : []),
        small("Ce lien est valable pendant une durée limitée. Vous n'êtes pas à l'origine de cette demande ? Ignorez ce message : votre mot de passe actuel reste valable.")], FOOTER) }];
    case "email_change": {
      // Noms de champs trompeurs (documentation Supabase) : token_hash va avec la NOUVELLE adresse,
      // token_hash_new avec l'adresse ACTUELLE.
      const out: AuthEmail[] = [];
      const make = (dest: string, hash: string | undefined, c: string | undefined, isNew: boolean): AuthEmail => ({ to: dest, kind: "auth_email_change", subject: "Confirmez le changement d'adresse — AURA PET SHOP", mail: layout(isNew ? "Confirmez votre nouvelle adresse e-mail" : "Confirmez le changement d'adresse e-mail", [
        p("Bonjour,"),
        p(isNew ? "Vous avez demandé à utiliser cette adresse pour votre compte AURA PET SHOP. Confirmez-la pour terminer le changement." : `Vous avez demandé à remplacer l'adresse de votre compte AURA PET SHOP${user.new_email ? ` par ${user.new_email}` : ""}. Confirmez depuis cette adresse.`),
        ...(url(hash) ? [button(isNew ? "Confirmer cette adresse" : "Confirmer le changement", url(hash))] : []),
        ...digits(c),
        small("Vous n'êtes pas à l'origine de cette demande ? Ignorez ce message : l'adresse de votre compte ne change pas.")], FOOTER) });
      if (user.new_email && e.token_hash) out.push(make(user.new_email, e.token_hash, e.token_new || e.token, true));
      if (to && e.token_hash_new) out.push(make(to, e.token_hash_new, e.token, false));
      return out;
    }
    default: {
      // Lien de connexion, invitation, code de confirmation d'une action sensible.
      const reauth = type === "reauthentication";
      return [{ to, kind: "auth_other", subject: reauth ? "Votre code de vérification — AURA PET SHOP" : "Votre lien de connexion — AURA PET SHOP", mail: layout(reauth ? "Votre code de vérification" : "Connexion à votre compte", [
        p("Bonjour,"),
        p(reauth ? "Saisissez ce code sur le site pour confirmer votre action." : "Voici votre lien pour accéder à votre compte AURA PET SHOP."),
        ...(!reauth && url(e.token_hash) ? [button("Ouvrir mon compte", url(e.token_hash))] : []),
        ...digits(e.token),
        small("Valable pendant une durée limitée. Vous n'êtes pas à l'origine de cette demande ? Ignorez ce message.")], FOOTER) }];
    }
  }
}
