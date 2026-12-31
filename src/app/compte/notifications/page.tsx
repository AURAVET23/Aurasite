"use client";
import { useEffect, useState } from "react";
import Link from "@/components/ui/Link";
import { Bell } from "lucide-react";
import { backend, type Notice } from "@/lib/backend";
import { LoadError } from "@/components/account/LoadError";
import { fr } from "@/lib/format";

export default function NoticesPage() {
  const [list, setList] = useState<Notice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    backend.notices().then((n) => { setList(n); if (n.some((x) => !x.readAt)) setTimeout(() => backend.markNoticesRead().catch(() => {}), 1500); }).catch(() => setFailed(true));
  };
  useEffect(load, []);
  return (
    <div>
      <h1 className="text-3xl font-extrabold">Notifications</h1>
      <p className="mt-2 text-sm text-navy-600">Le suivi de vos commandes et les alertes que vous avez demandées.</p>
      {failed ? <LoadError onRetry={load} /> : list == null ? <div className="mt-6 h-32 animate-pulse rounded-[var(--radius-card)] bg-white" /> : list.length === 0 ? (
        <div className="mt-6 flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-6 shadow-[var(--shadow-card)]">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-peach text-coral-700"><Bell size={22} aria-hidden /></span>
          <p className="text-navy-700">Rien de nouveau. Nous vous prévenons ici à chaque étape de vos commandes.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {list.map((n) => (
            <li key={n.id} className={`rounded-[var(--radius-card)] bg-white p-5 shadow-[var(--shadow-card)] ${n.readAt ? "" : "ring-2 ring-coral-300"}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-display font-bold">{fr(n.title)}{!n.readAt && <span className="badge badge-soft ml-2">Nouveau</span>}</p>
                  <p className="mt-1 text-sm text-navy-700">{fr(n.body)}</p>
                  {n.url && <Link href={n.url} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-coral-700 underline underline-offset-2">Ouvrir</Link>}
                </div>
                <time className="shrink-0 text-xs text-navy-500" dateTime={n.createdAt}>{new Date(n.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</time>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
