import luckiestGuy from "@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff?url";
import luckiestGuyExt from "@fontsource/luckiest-guy/files/luckiest-guy-latin-ext-400-normal.woff?url";
import titanOne from "@fontsource/titan-one/files/titan-one-latin-400-normal.woff?url";
import titanOneExt from "@fontsource/titan-one/files/titan-one-latin-ext-400-normal.woff?url";
import lilitaOne from "@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff?url";
import lilitaOneExt from "@fontsource/lilita-one/files/lilita-one-latin-ext-400-normal.woff?url";
import fredoka from "@fontsource/fredoka/files/fredoka-latin-700-normal.woff?url";
import fredokaExt from "@fontsource/fredoka/files/fredoka-latin-ext-700-normal.woff?url";
import baloo2 from "@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff?url";
import baloo2Ext from "@fontsource/baloo-2/files/baloo-2-latin-ext-800-normal.woff?url";
import chewy from "@fontsource/chewy/files/chewy-latin-400-normal.woff?url";
import bangers from "@fontsource/bangers/files/bangers-latin-400-normal.woff?url";
import bangersExt from "@fontsource/bangers/files/bangers-latin-ext-400-normal.woff?url";
import bungee from "@fontsource/bungee/files/bungee-latin-400-normal.woff?url";
import bungeeExt from "@fontsource/bungee/files/bungee-latin-ext-400-normal.woff?url";
import righteous from "@fontsource/righteous/files/righteous-latin-400-normal.woff?url";
import righteousExt from "@fontsource/righteous/files/righteous-latin-ext-400-normal.woff?url";
import archivoBlack from "@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff?url";
import archivoBlackExt from "@fontsource/archivo-black/files/archivo-black-latin-ext-400-normal.woff?url";
import lobster from "@fontsource/lobster/files/lobster-latin-400-normal.woff?url";
import lobsterExt from "@fontsource/lobster/files/lobster-latin-ext-400-normal.woff?url";
import pacifico from "@fontsource/pacifico/files/pacifico-latin-400-normal.woff?url";
import pacificoExt from "@fontsource/pacifico/files/pacifico-latin-ext-400-normal.woff?url";
import "@fontsource/luckiest-guy/latin-400.css";
import "@fontsource/titan-one/latin-400.css";
import "@fontsource/lilita-one/latin-400.css";
import "@fontsource/fredoka/latin-700.css";
import "@fontsource/baloo-2/latin-800.css";
import "@fontsource/chewy/latin-400.css";
import "@fontsource/bangers/latin-400.css";
import "@fontsource/bungee/latin-400.css";
import "@fontsource/righteous/latin-400.css";
import "@fontsource/archivo-black/latin-400.css";
import "@fontsource/lobster/latin-400.css";
import "@fontsource/pacifico/latin-400.css";

export interface BundledFont {
  id: string;
  /** Also the CSS family name. */
  name: string;
  weight: number;
  /** WOFF files, each covering part of the character set. */
  urls: string[];
}

/** Chosen for thick strokes, which print well at keyring size. */
export const BUNDLED_FONTS: BundledFont[] = [
{ id: "luckiest-guy", name: "Luckiest Guy", weight: 400, urls: [luckiestGuy, luckiestGuyExt] },
{ id: "titan-one", name: "Titan One", weight: 400, urls: [titanOne, titanOneExt] },
{ id: "lilita-one", name: "Lilita One", weight: 400, urls: [lilitaOne, lilitaOneExt] },
{ id: "fredoka", name: "Fredoka", weight: 700, urls: [fredoka, fredokaExt] },
{ id: "baloo-2", name: "Baloo 2", weight: 800, urls: [baloo2, baloo2Ext] },
{ id: "chewy", name: "Chewy", weight: 400, urls: [chewy] },
{ id: "bangers", name: "Bangers", weight: 400, urls: [bangers, bangersExt] },
{ id: "bungee", name: "Bungee", weight: 400, urls: [bungee, bungeeExt] },
{ id: "righteous", name: "Righteous", weight: 400, urls: [righteous, righteousExt] },
{ id: "archivo-black", name: "Archivo Black", weight: 400, urls: [archivoBlack, archivoBlackExt] },
{ id: "lobster", name: "Lobster", weight: 400, urls: [lobster, lobsterExt] },
{ id: "pacifico", name: "Pacifico", weight: 400, urls: [pacifico, pacificoExt] },
];
