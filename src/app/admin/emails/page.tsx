"use client";
import { useEffect, useRef, useState } from "react";
import { admin, type EmailResults, type EmailStatus, type OutboxEmail } from "@/lib/admin";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const KIND: Record<string, string> = {
  order_received: "Commande reçue", order_confirmed: "Commande confirmée", order_awaiting_supplier: "Réapprovisionnement",
  order_ready: "Prête à retirer", order_shipped: "Expédiée", order_delivered: "Livrée / retirée", order_cancelled: "Annulée",
  staff_new_order: "Nouvelle commande (équipe)", staff_notice: "Message ou annulation (équipe)", back_in_stock: "Retour en stock", test: "Essai",
  auth_signup: "Confirmation d'adresse", auth_recovery: "Mot de passe oublié", auth_email_change: "Changement d'adresse", auth_other: "Connexion",
  newsletter_confirm: "Confirmation d'infolettre", review_request: "Demande d'avis", welcome: "Bienvenue", cart_reminder: "Panier laissé de côté",
  reorder_reminder: "Rappel de réassort", price_drop: "Baisse de prix", winback: "Retour après absence", pet_birthday: "Anniversaire", campaign: "Campagne",
};
/** Scénarios automatiques : tous éteints au départ, chacun s'allume ici. */
const SCENARIOS: { key: string; title: string; when: string; delay?: [string, string, number]; promo?: string }[] = [
  { key: "welcome", title: "Bienvenue", when: "Dès qu'une personne accepte de recevoir vos e-mails (compte créé ou infolettre confirmée).", promo: "emails.welcome_promo_code" },
  { key: "cart_reminder", title: "Panier laissé de côté", when: "Après le dernier ajout au panier, si la commande n'est pas passée. Clients connectés.", delay: ["emails.cart_reminder_hours", "heures", 4] },
  { key: "reorder_reminder", title: "Rappel de réassort", when: "Après la livraison d'aliments, de friandises ou de litière, sauf nouvelle commande entre-temps.", delay: ["emails.reorder_days", "jours", 25] },
  { key: "review_request", title: "Demande d'avis", when: "Après la livraison. Une seule fois par commande, aux clients ayant un compte.", delay: ["emails.review_request_days", "jours", 5] },
  { key: "price_drop", title: "Baisse de prix sur un favori", when: "Quand le prix d'un produit mis en favori baisse d'au moins 5 %." },
  { key: "winback", title: "Retour après une absence", when: "Après la dernière commande. Reprend les promotions en cours, s'il y en a.", delay: ["emails.winback_days", "jours", 90] },
  { key: "pet_birthday", title: "Anniversaire de l'animal", when: "Le jour de l'anniversaire enregistré dans le compte.", promo: "emails.birthday_promo_code" },
];
const STATUS: Record<EmailStatus, [string, string]> = {
  pending: ["En attente", "badge-wait"], sending: ["Envoi en cours", "badge-wait"], sent: ["Envoyé", "badge-ok"],
  failed: ["Échec", "badge-soft"], skipped: ["Non envoyé", "badge-mute"], expired: ["Expiré", "badge-mute"],
};
/** Types pour lesquels « a commandé ensuite » a un sens : un e-mail de suivi de commande n'a pas pour but de faire recommander. */
const SELLS = new Set(["back_in_stock", "review_request", "welcome", "cart_reminder", "reorder_reminder", "price_drop", "winback", "pet_birthday", "campaign"]);
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const isEmail = (v: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

export default function AdminEmails() {
  const [list, setList] = useState<OutboxEmail[] | null>(null);
  const [staffEmail, setStaffEmail] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [codes, setCodes] = useState<string[]>([]);
  const [results, setResults] = useState<EmailResults | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadList = () => { admin.emailResults().then(setResults).catch(() => {}); return admin.emails().then(setList).catch((e) => setError(e.message)); };
  useEffect(() => {
    admin.promoCodes().then((list) => setCodes(list.filter((c) => c.is_active).map((c) => c.code))).catch(() => {});
    admin.settings().then((s) => { setSettings(s); setStaffEmail((s["notifications.staff_email"] as string | null) ?? ""); setSiteUrl((s["site.url"] as string | null) ?? ""); }).catch((e) => setError(e.message));
    loadList();
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);
  const done = (msg: string) => { setSaved(msg); setError(null); };
  const fail = (e: unknown) => { setSaved(null); setError((e as Error).message); };

  async function saveStaff(e: React.FormEvent) {
    e.preventDefault();
    const v = staffEmail.trim().toLowerCase();
    if (v && !isEmail(v)) return fail(new Error("Adresse de l'équipe : saisissez une adresse e-mail complète, par exemple commandes@votre-domaine.tn."));
    try { await admin.setSetting("notifications.staff_email", v || null); setStaffEmail(v); done(v ? `Chaque nouvelle commande sera signalée à ${v}.` : "L'équipe ne recevra plus d'e-mail à chaque commande."); } catch (er) { fail(er); }
  }
  async function saveSite(e: React.FormEvent) {
    e.preventDefault();
    const v = siteUrl.trim().replace(/\/+$/, "");
    if (v && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s]*)?$/i.test(v)) return fail(new Error("Adresse du site : elle commence par https://, par exemple https://www.votre-domaine.tn."));
    try { await admin.setSetting("site.url", v || null); setSiteUrl(v); done(v ? "Les e-mails contiendront des liens vers le site." : "Les e-mails ne contiendront plus de lien vers le site."); } catch (er) { fail(er); }
  }
  async function sendTest() {
    setTesting(true); setSaved(null); setError(null);
    try {
      const to = await admin.sendTestEmail();
      // L'envoi part en arrière-plan : on relit la liste après quelques secondes pour afficher le résultat.
      timer.current = setTimeout(async () => {
        const rows = await admin.emails().catch(() => null);
        if (rows) setList(rows);
        const last = rows?.find((r) => r.kind === "test");
        setTesting(false);
        if (last?.status === "sent") done(`E-mail d'essai envoyé à ${to}. Vérifiez aussi le dossier des indésirables.`);
        else if (last?.status === "skipped") fail(new Error("L'e-mail d'essai n'est pas parti : l'envoi n'est pas encore configuré (voir « Activer l'envoi » ci-dessous)."));
        else if (last?.status === "failed") fail(new Error(`L'e-mail d'essai a échoué : ${last.last_error ?? "erreur inconnue"}. Vérifiez les identifiants de messagerie.`));
        else done("E-mail d'essai en cours d'envoi : rechargez la liste dans un instant.");
      }, 6000);
    } catch (er) { setTesting(false); fail(er); }
  }

  async function setScenario(key: string, value: unknown, message: string) {
    try { await admin.setSetting(key, value); setSettings((s) => ({ ...s, [key]: value })); done(message); } catch (er) { fail(er); }
  }

  const lastSent = list?.find((r) => r.status === "sent");
  const lastSkipped = list?.find((r) => r.status === "skipped");
  const state = !list ? null : lastSent && (!lastSkipped || lastSent.created_at > lastSkipped.created_at) ? "on" : lastSkipped ? "off" : "unknown";

  return (
    <>
      <AdminTitle title="E-mails automatiques" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Le client reçoit un e-mail quand sa commande est reçue, confirmée, expédiée ou prête à retirer, livrée ou annulée — s'il a indiqué une adresse. Les personnes qui ont demandé à être prévenues reçoivent un e-mail au retour en stock. Aucune publicité n'est envoyée d'ici.</p>
      <AdminError error={error} />
      {saved && <p className="mb-4 rounded-xl bg-leaf-50 p-3 text-sm font-semibold text-leaf-600" role="status">{saved}</p>}

      <section className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="e-etat">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="e-etat" className="font-display text-lg font-extrabold">État de l'envoi</h2>
          {state === "on" && <span className="badge badge-ok">Envoi actif</span>}
          {state === "off" && <span className="badge badge-wait">Envoi non configuré</span>}
          {state === "unknown" && <span className="badge badge-mute">Aucun e-mail pour l'instant</span>}
        </div>
        <p className="mt-2 max-w-2xl text-sm text-navy-600">
          {state === "on" ? "Le dernier e-mail est bien parti." : state === "off" ? "Les e-mails sont préparés mais pas envoyés : ils sont marqués « Non envoyé » et ne partiront pas plus tard. Les commandes ne sont pas bloquées." : "Envoyez un e-mail d'essai pour vérifier la configuration."}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-navy" onClick={sendTest} disabled={testing}>{testing ? "Envoi de l'essai…" : "Envoyer un e-mail d'essai"}</button>
          <span className="text-sm text-navy-600">Il arrive à l'adresse de l'équipe ci-dessous.</span>
        </div>
        <details className="mt-4 rounded-xl bg-sand p-4 text-sm text-navy-700">
          <summary className="cursor-pointer font-semibold text-navy-900">Activer l'envoi</summary>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5">
            <li>Créez une boîte e-mail pour la boutique chez votre hébergeur (par exemple commandes@votre-domaine.tn).</li>
            <li>Dans Supabase, ouvrez <strong>Edge Functions</strong> puis <strong>Secrets</strong>.</li>
            <li>Ajoutez <code>MAIL_FROM</code> (par exemple <code>AURA PET SHOP &lt;commandes@votre-domaine.tn&gt;</code>), <code>SMTP_HOST</code>, <code>SMTP_PORT</code> (465), <code>SMTP_USER</code> et <code>SMTP_PASS</code>.</li>
            <li>Revenez ici et envoyez un e-mail d'essai.</li>
          </ol>
          <p className="mt-3">Le mot de passe de la boîte se saisit uniquement dans Supabase : il n'est jamais enregistré dans le site.</p>
        </details>
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveStaff} noValidate className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="e-equipe">
          <h2 id="e-equipe" className="font-display text-lg font-extrabold">Adresse de l'équipe</h2>
          <p className="mt-1 text-sm text-navy-600">Elle reçoit un e-mail à chaque nouvelle commande, avec le téléphone du client. Laissez vide pour ne rien recevoir.</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1"><label className="field-label" htmlFor="e-staff">E-mail de l'équipe</label><input id="e-staff" type="email" autoComplete="off" className="field" value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="commandes@votre-domaine.tn" /></div>
            <button type="submit" className="btn btn-navy">Enregistrer</button>
          </div>
        </form>
        <form onSubmit={saveSite} noValidate className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="e-site-t">
          <h2 id="e-site-t" className="font-display text-lg font-extrabold">Adresse du site</h2>
          <p className="mt-1 text-sm text-navy-600">Sert aux boutons des e-mails (« Suivre ma commande », « Voir le produit »). Sans adresse, les e-mails partent sans lien.</p>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1"><label className="field-label" htmlFor="e-site">Adresse publique</label><input id="e-site" type="url" autoComplete="off" className="field" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="https://www.votre-domaine.tn" /></div>
            <button type="submit" className="btn btn-navy">Enregistrer</button>
          </div>
        </form>
      </section>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="e-scenarios">
        <h2 id="e-scenarios" className="font-display text-lg font-extrabold">Scénarios automatiques</h2>
        <p className="mt-1 max-w-3xl text-sm text-navy-600">Chaque scénario est éteint tant que vous ne l'allumez pas. Les e-mails d'offres ne partent qu'aux personnes qui ont donné leur accord, entre 9 h et 20 h, au plus un tous les trois jours par personne, avec un lien de désabonnement. Ils passent par la boîte de la boutique (SMTP) : Cloudflare n'accepte que les e-mails de suivi.</p>
        <ul className="mt-4 divide-y divide-line">
          {SCENARIOS.map((sc) => {
            const on = settings[`emails.scenario.${sc.key}`] === true;
            return (
              <li key={sc.key} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
                <label className="flex min-w-0 flex-1 basis-72 cursor-pointer items-start gap-3">
                  <input type="checkbox" role="switch" aria-checked={on} checked={on} onChange={(e) => setScenario(`emails.scenario.${sc.key}`, e.target.checked, e.target.checked ? `Scénario « ${sc.title} » allumé.` : `Scénario « ${sc.title} » éteint.`)} className="mt-1 h-5 w-5 shrink-0 accent-navy-900" aria-label={`Scénario ${sc.title}`} />
                  <span><span className="font-display font-bold">{sc.title}</span><span className="mt-0.5 block text-sm text-navy-600">{sc.when}</span></span>
                </label>
                {sc.delay && (
                  <label className="flex items-center gap-2 text-sm text-navy-700">Délai
                    <input type="number" min={1} max={365} className="field !min-h-9 w-20 !py-1" aria-label={`Délai du scénario ${sc.title}, en ${sc.delay[1]}`} defaultValue={typeof settings[sc.delay[0]] === "number" ? (settings[sc.delay[0]] as number) : sc.delay[2]} key={String(settings[sc.delay[0]])}
                      onBlur={(e) => { const v = Number(e.target.value); if (!Number.isInteger(v) || v < 1 || v > 365) return fail(new Error("Délai : saisissez un nombre entier entre 1 et 365.")); if (v !== settings[sc.delay![0]]) setScenario(sc.delay![0], v, `Délai enregistré : ${v} ${sc.delay![1]}.`); }} />
                    {sc.delay[1]}
                  </label>
                )}
                {sc.promo && (
                  <label className="flex items-center gap-2 text-sm text-navy-700">Code offert
                    <select className="field !min-h-9 !py-1" aria-label={`Code promo du scénario ${sc.title}`} value={typeof settings[sc.promo] === "string" ? (settings[sc.promo] as string) : ""} onChange={(e) => setScenario(sc.promo!, e.target.value || null, e.target.value ? `Le code ${e.target.value} sera offert.` : "Aucun code offert.")}>
                      <option value="">Aucun</option>
                      {codes.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="e-resultats">
        <h2 id="e-resultats" className="font-display text-lg font-extrabold">Résultats des 30 derniers jours</h2>
        <p className="mt-1 max-w-3xl text-sm text-navy-600">Sans pixel de suivi ni lien traqué. « Ont commandé ensuite » compte les destinataires qui ont passé une commande dans les 7 jours suivant l'e-mail : un constat, pas une preuve que l'e-mail en est la cause.</p>
        {results == null ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-sand" aria-busy="true" /> : (
          <>
            <dl className="mt-4 flex flex-wrap gap-3 text-sm">
              <div className="rounded-xl bg-sand px-4 py-2"><dt className="text-navy-600">Inscrits aux conseils et offres</dt><dd className="font-display text-xl font-extrabold tabular-nums" id="e-inscrits">{results.subscribers}</dd></div>
              <div className="rounded-xl bg-sand px-4 py-2"><dt className="text-navy-600">Désabonnements sur la période</dt><dd className="font-display text-xl font-extrabold tabular-nums" id="e-desabonnes">{results.unsubscribed}</dd></div>
            </dl>
            {results.kinds.length === 0 ? <p className="mt-4 text-sm text-navy-600">Aucun e-mail sur la période. Les chiffres apparaîtront après les premiers envois.</p> : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-2 pl-0" scope="col">Type d'e-mail</th><th className="p-2 text-right" scope="col">Envoyés</th><th className="p-2 text-right" scope="col">En échec</th><th className="p-2 text-right" scope="col">Non envoyés</th><th className="p-2 text-right" scope="col">Destinataires</th><th className="p-2 pr-0 text-right" scope="col">Ont commandé ensuite</th></tr></thead>
                  <tbody>
                    {results.kinds.map((k) => (
                      <tr key={k.kind} className="border-b border-line last:border-0">
                        <th scope="row" className="p-2 pl-0 text-left font-medium">{KIND[k.kind] ?? k.kind}{k.category === "marketing" && <span className="badge badge-soft ml-2">Offres</span>}</th>
                        <td className="p-2 text-right tabular-nums">{k.sent}</td>
                        <td className={`p-2 text-right tabular-nums ${k.failed > 0 ? "font-bold text-coral-700" : ""}`}>{k.failed}</td>
                        <td className="p-2 text-right tabular-nums text-navy-600">{k.not_sent}</td>
                        <td className="p-2 text-right tabular-nums">{k.recipients}</td>
                        <td className="p-2 pr-0 text-right tabular-nums">{SELLS.has(k.kind) ? k.ordered_7d : <span className="text-navy-500" title="Sans objet pour un e-mail de suivi">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]" aria-labelledby="e-liste">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
          <h2 id="e-liste" className="font-display text-lg font-extrabold">Derniers e-mails</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setList(null); loadList(); }}>Recharger</button>
        </div>
        {list == null ? <div className="m-5 mt-0 h-32 animate-pulse rounded-xl bg-sand" aria-busy="true" /> : list.length === 0 ? (
          <p className="p-8 pt-4 text-center text-navy-600">Aucun e-mail n'a encore été préparé. Le premier apparaîtra ici dès la prochaine commande avec une adresse e-mail.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Date</th><th className="p-3" scope="col">Type</th><th className="p-3" scope="col">Destinataire</th><th className="p-3" scope="col">Objet</th><th className="p-3 pr-5" scope="col">État</th></tr></thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="border-b border-line align-top last:border-0">
                    <td className="whitespace-nowrap p-3 pl-5 tabular-nums text-navy-600"><time dateTime={m.created_at}>{when(m.created_at)}</time></td>
                    <td className="p-3">{KIND[m.kind] ?? m.kind}</td>
                    <td className="p-3 break-all">{m.to_email}</td>
                    <td className="p-3">{m.subject}</td>
                    <td className="p-3 pr-5"><span className={`badge ${STATUS[m.status][1]}`}>{STATUS[m.status][0]}</span>{m.last_error && m.status !== "sent" && <p className="mt-1 max-w-[16rem] text-xs text-navy-600">{m.last_error}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
