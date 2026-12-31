import { Caveat } from "next/font/google";

/** Annotations manuscrites (classe « hand » de globals.css), avec parcimonie. La police ne se charge que sur les pages qui
 *  importent ce module : l'accueil, la clinique et les guides. */
const caveat = Caveat({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-hand-face", display: "swap" });
export const hand = `hand ${caveat.variable}`;
