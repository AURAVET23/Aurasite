# E-mails de connexion (Supabase)

Ces trois messages sont envoyés par Supabase lui-même, pas par le site. Ils se règlent dans
**Supabase → Authentication → Emails → Templates** : collez le contenu du fichier dans « Message body »
et l'objet ci-dessous dans « Subject ».

| Modèle Supabase | Fichier | Objet à saisir |
|---|---|---|
| Confirm signup | `confirmation-inscription.html` | Confirmez votre adresse e-mail — AURA PET SHOP |
| Reset password | `reinitialisation-mot-de-passe.html` | Votre nouveau mot de passe — AURA PET SHOP |
| Change email address | `changement-adresse.html` | Confirmez votre nouvelle adresse — AURA PET SHOP |

Ne modifiez pas `{{ .ConfirmationURL }}` ni `{{ .Email }}` : Supabase les remplace par le lien et l'adresse du client.

Les e-mails de suivi de commande (reçue, confirmée, expédiée…) ne sont pas ici : ils sont dans
`supabase/functions/send-emails/templates.ts` et se pilotent depuis l'administration, page « E-mails ».
