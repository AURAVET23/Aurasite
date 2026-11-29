"use client";
import { useEffect, useMemo, useState } from "react";
import { Trash2, X } from "lucide-react";
import { admin, type AdminProduct, type Campaign, type CampaignDraft } from "@/lib/admin";
import { AdminError, AdminTitle } from "@/components/admin/AdminShell";

const AUDIENCE: Record<Campaign["audience"], string> = { all: "Toutes les personnes inscrites", chat: "Propriétaires de chat", chien: "Propriétaires de chien", clients: "Clients ayant déjà commandé", prospects: "Inscrits n'ayant jamais commandé" };
const LINKS: [string, string][] = [["/promotions/", "Page Promotions"], ["/", "Accueil de la boutique"], ["/chat/", "Rayon chat"], ["/chien/", "Rayon chien"], ["/nutrition-veterinaire/", "Nutrition vétérinaire"], ["/guides/", "Guides et conseils"]];
const blank: CampaignDraft = { subject: "", preheader: "", intro: "", include_promotions: true, product_refs: [], audience: "all", cta_label: "Voir les promotions", cta_path: "/promotions/" };
const when = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default function AdminCampaigns() {
  const [list, setList] = useState<Campaign[] | null>(null);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [f, setF] = useState<CampaignDraft & { id?: string }>(blank);
  const [pick, setPick] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => admin.campaigns().then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); admin.products().then(setProducts).catch(() => {}); }, []);
  useEffect(() => { setCount(null); admin.campaignAudience(f.audience).then(setCount).catch(() => setCount(null)); }, [f.audience]);
  const byRef = useMemo(() => new Map(products.map((p) => [p.ref, p.name])), [products]);
  const done = (msg: string) => { setSaved(msg); setError(null); };
  const fail = (e: unknown) => { setSaved(null); setError((e as Error).message); };
  const set = <K extends keyof CampaignDraft>(k: K, v: CampaignDraft[K]) => { setF((s) => ({ ...s, [k]: v })); setSaved(null); };

  function addProduct() {
    const ref = pick.trim().toUpperCase().match(/AURA-\d{4}H?/)?.[0];
    if (!ref || !byRef.has(ref)) return fail(new Error("Choisissez un produit dans la liste proposée."));
    if (f.product_refs.includes(ref)) return setPick("");
    if (f.product_refs.length >= 8) return fail(new Error("Huit produits au maximum par campagne."));
    set("product_refs", [...f.product_refs, ref]); setPick(""); setError(null);
  }
  function check(): string | null {
    if (f.subject.trim().length < 5) return "Objet : écrivez au moins quelques mots, ils s'affichent dans la boîte de réception.";
    if (f.subject.trim().length > 120) return "Objet : 120 caractères au maximum.";
    if (f.intro.trim().length < 10) return "Message : écrivez au moins une phrase.";
    if (!f.include_promotions && f.product_refs.length === 0 && !f.cta_path) return "Ajoutez des produits, les promotions en cours ou un bouton : sinon l'e-mail ne mène nulle part.";
    return null;
  }
  async function save(): Promise<string | null> {
    const problem = check();
    if (problem) { fail(new Error(problem)); return null; }
    try { const id = await admin.saveCampaign(f); setF((s) => ({ ...s, id })); await load(); return id; } catch (e) { fail(e); return null; }
  }
  async function saveDraft(e: React.FormEvent) { e.preventDefault(); setBusy(true); if (await save()) done("Brouillon enregistré."); setBusy(false); }
  async function sendTest() {
    setBusy(true);
    const id = await save();
    if (id) { try { const to = await admin.sendCampaignTest(id); done(`Essai envoyé à ${to}. Vérifiez le rendu avant d'envoyer à tout le monde.`); } catch (e) { fail(e); } }
    setBusy(false);
  }
  async function send() {
    setBusy(true);
    const id = await save();
    if (id && confirm(`Envoyer « ${f.subject.trim()} » à ${count ?? "toutes les"} personne${count === 1 ? "" : "s"} ? L'envoi ne peut pas être annulé.`)) {
      try { const n = await admin.sendCampaign(id); setF(blank); await load(); done(n > 0 ? `Campagne envoyée à ${n} personne${n > 1 ? "s" : ""}.` : "Campagne clôturée : personne n'a donné son accord pour l'instant, aucun e-mail n'est parti."); } catch (e) { fail(e); }
    }
    setBusy(false);
  }
  const edit = (c: Campaign) => { setF({ id: c.id, subject: c.subject, preheader: c.preheader ?? "", intro: c.intro, include_promotions: c.include_promotions, product_refs: c.product_refs, audience: c.audience, cta_label: c.cta_label ?? "", cta_path: c.cta_path ?? "" }); setSaved(null); setError(null); window.scrollTo({ top: 0, behavior: "smooth" }); };

  return (
    <>
      <AdminTitle title="Campagnes" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Un e-mail ponctuel pour annoncer vos promotions ou mettre en avant une sélection. Il ne part qu'aux personnes qui ont donné leur accord et contient un lien de désabonnement. Les prix affichés sont ceux de la boutique au moment de l'envoi.</p>
      <AdminError error={error} />
      {saved && <p className="mb-4 rounded-xl bg-leaf-50 p-3 text-sm font-semibold text-leaf-600" role="status">{saved}</p>}

      <form onSubmit={saveDraft} noValidate className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]" aria-labelledby="c-titre">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="c-titre" className="font-display text-lg font-extrabold">{f.id ? "Modifier le brouillon" : "Nouvelle campagne"}</h2>
          {f.id && <button type="button" className="btn btn-outline btn-sm" onClick={() => { setF(blank); setSaved(null); setError(null); }}>Nouvelle campagne</button>}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><label className="field-label" htmlFor="c-subject">Objet de l'e-mail</label><input id="c-subject" className="field" maxLength={120} value={f.subject} onChange={(e) => set("subject", e.target.value)} placeholder="Les promotions de la semaine" /></div>
          <div><label className="field-label" htmlFor="c-preheader">Aperçu <span className="font-normal text-navy-500">(facultatif)</span></label><input id="c-preheader" className="field" maxLength={160} value={f.preheader} onChange={(e) => set("preheader", e.target.value)} placeholder="Jusqu'à dimanche sur les croquettes" /><p className="field-hint">La phrase affichée à côté de l'objet dans la boîte de réception.</p></div>
          <div className="lg:col-span-2"><label className="field-label" htmlFor="c-intro">Message</label><textarea id="c-intro" className="field min-h-32" maxLength={2000} value={f.intro} onChange={(e) => set("intro", e.target.value)} placeholder="Quelques lignes, comme si vous écriviez à un client fidèle." /><p className="field-hint">L'e-mail commence par « Bonjour » suivi du prénom quand il est connu.</p></div>
        </div>

        <fieldset className="mt-5 rounded-xl bg-sand p-4">
          <legend className="px-1 text-sm font-semibold text-navy-900">Produits mis en avant</legend>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-navy-800"><input id="c-promos" type="checkbox" checked={f.include_promotions} onChange={(e) => set("include_promotions", e.target.checked)} className="mt-0.5 h-[1.125rem] w-[1.125rem] accent-navy-900" /><span>Ajouter les promotions en cours <span className="text-navy-600">(produits ayant un prix barré dans « Produits et prix »)</span></span></label>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 basis-72"><label className="field-label" htmlFor="c-pick">Ajouter un produit précis</label><input id="c-pick" className="field" list="c-products" value={pick} onChange={(e) => setPick(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addProduct(); } }} placeholder="Tapez un nom ou une référence" autoComplete="off" /></div>
            <button type="button" className="btn btn-outline" onClick={addProduct}>Ajouter</button>
            <datalist id="c-products">{products.filter((p) => p.status === "published").map((p) => <option key={p.ref} value={`${p.ref} — ${p.name}`} />)}</datalist>
          </div>
          {f.product_refs.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {f.product_refs.map((ref) => <li key={ref} className="flex items-center gap-1.5 rounded-full bg-white py-1 pl-3 pr-1 text-sm ring-1 ring-line"><span className="max-w-[16rem] truncate">{byRef.get(ref) ?? ref}</span><button type="button" aria-label={`Retirer ${byRef.get(ref) ?? ref}`} className="grid h-6 w-6 place-items-center rounded-full text-navy-600 hover:bg-coral-50 hover:text-coral-700" onClick={() => set("product_refs", f.product_refs.filter((r) => r !== ref))}><X size={14} aria-hidden /></button></li>)}
            </ul>
          )}
        </fieldset>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div><label className="field-label" htmlFor="c-audience">Destinataires</label><select id="c-audience" className="field" value={f.audience} onChange={(e) => set("audience", e.target.value as Campaign["audience"])}>{Object.entries(AUDIENCE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><p className="field-hint" role="status">{count == null ? "Calcul…" : count === 0 ? "Personne n'a encore donné son accord." : `${count} personne${count > 1 ? "s" : ""} aujourd'hui.`}</p></div>
          <div><label className="field-label" htmlFor="c-cta-path">Bouton : destination</label><select id="c-cta-path" className="field" value={f.cta_path} onChange={(e) => set("cta_path", e.target.value)}><option value="">Pas de bouton</option>{LINKS.map(([path, label]) => <option key={path} value={path}>{label}</option>)}</select></div>
          <div><label className="field-label" htmlFor="c-cta-label">Bouton : texte</label><input id="c-cta-label" className="field" maxLength={40} value={f.cta_label} onChange={(e) => set("cta_label", e.target.value)} placeholder="Voir les promotions" disabled={!f.cta_path} /></div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
          <button type="submit" className="btn btn-outline" disabled={busy}>Enregistrer le brouillon</button>
          <button type="button" className="btn btn-navy" onClick={sendTest} disabled={busy}>M'envoyer un essai</button>
          <button type="button" className="btn btn-primary" onClick={send} disabled={busy || count === 0}>{count ? `Envoyer à ${count} personne${count > 1 ? "s" : ""}` : "Envoyer la campagne"}</button>
        </div>
      </form>

      <section className="mt-6 rounded-[var(--radius-card)] bg-white shadow-[var(--shadow-card)]" aria-labelledby="c-liste">
        <h2 id="c-liste" className="p-5 pb-3 font-display text-lg font-extrabold">Campagnes</h2>
        {list == null ? <div className="m-5 mt-0 h-24 animate-pulse rounded-xl bg-sand" aria-busy="true" /> : list.length === 0 ? (
          <p className="p-8 pt-3 text-center text-navy-600">Aucune campagne pour l'instant. Rédigez la première ci-dessus et envoyez-vous un essai.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead><tr className="border-b border-line text-left text-xs font-semibold text-navy-500"><th className="p-3 pl-5" scope="col">Objet</th><th className="p-3" scope="col">Destinataires</th><th className="p-3" scope="col">État</th><th className="p-3 pr-5" scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="border-b border-line align-top last:border-0">
                    <td className="p-3 pl-5 font-medium">{c.subject}</td>
                    <td className="p-3">{AUDIENCE[c.audience]}</td>
                    <td className="p-3">{c.status === "sent" ? <><span className="badge badge-ok">Envoyée</span><p className="mt-1 text-xs text-navy-600">{c.sent_at ? when(c.sent_at) : ""} · {c.recipients ?? 0} personne{(c.recipients ?? 0) > 1 ? "s" : ""}</p></> : <span className="badge badge-wait">Brouillon</span>}</td>
                    <td className="p-3 pr-5 text-right">
                      {c.status === "draft" && <button type="button" className="btn btn-outline btn-sm" onClick={() => edit(c)}>Modifier</button>}
                      <button type="button" aria-label={`Supprimer la campagne ${c.subject}`} className="ml-2 inline-grid h-9 w-9 place-items-center rounded-full align-middle text-navy-600 hover:bg-coral-50 hover:text-coral-700" onClick={() => { if (confirm(`Supprimer la campagne « ${c.subject} » ?`)) admin.deleteCampaign(c.id).then(() => { if (f.id === c.id) setF(blank); return load(); }).catch(fail); }}><Trash2 size={16} aria-hidden /></button>
                    </td>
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
