"use client";
import { useCallback, useState } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { admin, type ContactMessage } from "@/lib/admin";
import { AdminError, AdminMore, AdminTitle, useAdmin } from "@/components/admin/AdminShell";
import { useAnswer, useRefresh } from "@/components/admin/useAnswer";

type Tab = ContactMessage["status"];
const PAGE = 100;
const TABS: [Tab, string][] = [["new", "À traiter"], ["answered", "Répondus"], ["archived", "Archivés"]];
const TOPIC: Record<ContactMessage["topic"], string> = { question: "Question", commande: "Commande", produit: "Produit", autre: "Autre" };
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const tel = (p: string) => p.replace(/^\+216/, "").replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3");

export default function AdminMessages() {
  const [tab, setTab] = useState<Tab>("new");
  const { recount } = useAdmin();
  const [limit, setLimit] = useState(PAGE);
  const { data, error: unread, reload } = useAnswer(tab, () => admin.messages(tab, limit), { size: limit });
  // Pendant qu'une note s'écrit, la liste ne se recharge pas : un message classé par un collègue emporterait la note avec lui.
  const refresh = useCallback(() => { if (!document.activeElement?.id.startsWith("note-")) reload(); }, [reload]);
  useRefresh(refresh, 60_000);
  const [error, setError] = useState<string | null>(null);
  /** Enregistre, puis relit la liste et la pastille du menu, même après un refus. Rend vrai si c'est enregistré. */
  const update = async (id: string, patch: { status?: Tab; staff_note?: string | null }) => {
    let refusal: string | null = null;
    try { await admin.updateMessage(id, patch); } catch (e) { refusal = (e as Error).message; }
    setError(refusal); recount(); await reload();
    return refusal === null;
  };

  return (
    <>
      <AdminTitle title="Messages" />
      <p className="-mt-3 mb-5 max-w-3xl text-sm text-navy-600">Les messages envoyés depuis la page « Nous contacter ». Répondez par téléphone, WhatsApp ou e-mail, puis classez le message : il quitte la liste « À traiter ».</p>
      <AdminError error={error ?? unread} />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">{TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} aria-current={tab === k ? "true" : undefined} className="chip" onClick={() => { setTab(k); setLimit(PAGE); }}>{l}</button>)}</div>
      {data == null ? (!unread && <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-white" aria-busy="true" />) : data.rows.length === 0 ? (
        <p className="rounded-[var(--radius-card)] bg-white p-8 text-center text-navy-600 shadow-[var(--shadow-card)]">{tab === "new" ? "Aucun message en attente." : "Aucun message dans cette liste."}</p>
      ) : (
        <ul className="space-y-3">
          {data.rows.map((m) => <Message key={m.id} m={m} tab={tab} onUpdate={update} />)}
        </ul>
      )}
      {data && <AdminMore shown={data.rows.length} total={data.total} what="messages affichés" onMore={() => setLimit(limit + PAGE)} />}
    </>
  );
}

function Message({ m, tab, onUpdate }: { m: ContactMessage; tab: Tab; onUpdate: (id: string, patch: { status?: Tab; staff_note?: string | null }) => Promise<boolean> }) {
  const [note, setNote] = useState<string | null>(null); // null : pas touchée, elle suit la base
  const [saved, setSaved] = useState<string | null>(null);
  const shown = note ?? m.staff_note ?? "";
  const first = m.name.split(" ")[0];
  const subject = `Votre message à AURA PET SHOP${m.order_number ? ` (commande ${m.order_number})` : ""}`;
  const saveNote = async () => {
    if (note === null || note.trim() === (m.staff_note ?? "")) return;
    if (!(await onUpdate(m.id, { staff_note: note.trim() || null }))) return;
    setNote((now) => (now === note ? null : now));   // complétée pendant l'enregistrement : la suite reste à l'écran
    setSaved(note.trim());
  };
  return (
    <li className="rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="font-display font-bold">{m.name} <span className="badge badge-soft ml-1 align-middle">{TOPIC[m.topic]}</span>{m.order_number && <span className="badge badge-mute ml-1 align-middle">{m.order_number}</span>}</p>
        <time className="text-xs text-navy-500" dateTime={m.created_at}>{when(m.created_at)}</time>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-[0.9375rem] leading-relaxed text-navy-800">{m.message}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {m.phone && <a href={`tel:${m.phone}`} className="btn btn-primary btn-sm"><Phone size={15} aria-hidden /> {tel(m.phone)}</a>}
        {m.phone && <a href={`https://wa.me/${m.phone.replace("+", "")}?text=${encodeURIComponent(`Bonjour ${first}, ici AURA PET SHOP. Nous avons bien reçu votre message.`)}`} target="_blank" rel="noopener" className="btn btn-outline btn-sm"><MessageCircle size={15} aria-hidden /> WhatsApp</a>}
        {m.email && <a href={`mailto:${m.email}?subject=${encodeURIComponent(subject)}`} className="btn btn-primary btn-sm"><Mail size={15} aria-hidden /> {m.email}</a>}
      </div>
      <div className="mt-4 border-t border-line pt-4">
        <label className="field-label" htmlFor={`note-${m.id}`}>Note interne <span className="font-normal text-navy-500">(visible par l'équipe seulement)</span></label>
        <input id={`note-${m.id}`} className="field" maxLength={500} value={shown} onChange={(e) => setNote(e.target.value)} onBlur={saveNote} placeholder="Ex. : rappelé le 4, attend le prochain arrivage" />
        {saved !== null && saved === shown.trim() && <p className="field-hint" role="status">Note enregistrée.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {tab !== "answered" && <button type="button" className="btn btn-navy btn-sm" onClick={() => onUpdate(m.id, { status: "answered" })}>Marquer comme répondu</button>}
          {tab !== "archived" && <button type="button" className="btn btn-outline btn-sm" onClick={() => onUpdate(m.id, { status: "archived" })}>Archiver</button>}
          {tab !== "new" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => onUpdate(m.id, { status: "new" })}>Remettre à traiter</button>}
        </div>
      </div>
    </li>
  );
}
