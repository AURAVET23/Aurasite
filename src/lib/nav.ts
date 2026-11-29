import { childCategories, getCategory, rootCategories } from "./catalog";

export interface NavNode { name: string; href: string; path: string; count: number; children: NavNode[] }

const node = (path: string): NavNode => {
  const c = getCategory(path)!;
  return { name: c.name, path, href: `/${path}/`, count: c.count, children: childCategories(path).map((k) => node(k.path)) };
};

/** Arborescence de navigation issue du catalogue réel (aucune rubrique vide). */
export function buildNav(): NavNode[] {
  return rootCategories().map((c) => node(c.path));
}
