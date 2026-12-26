import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { KeyringDesigner } from "~/components/keyring-designer/keyring-designer";
import { SITE_ORIGIN } from "~/lib/site";

export default component$(() => <KeyringDesigner />);

const NAME = "Keyring maker";
const TITLE = "Keyring maker: free 3D-printable name keyrings";
// "Keychain" is what many people search for.
const DESCRIPTION =
  "Turn any name or text into a two-colour 3D-printable keyring (keychain). Pick a font and colours, preview it in 3D, then download a 3MF or STL for free.";
const PAGE_URL = `${SITE_ORIGIN}/`;
const IMAGE_URL = `${SITE_ORIGIN}/og-image.png`;

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: NAME,
  alternateName: "Keychain maker",
  url: PAGE_URL,
  description: DESCRIPTION,
  image: IMAGE_URL,
  inLanguage: "en-GB",
  applicationCategory: "DesignApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript and WebAssembly",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "GBP" },
  featureList: [
    "3MF and STL downloads",
    "12 bundled fonts, or upload your own",
    "Separate text and background colours",
    "Adjustable size, thickness and keyring hole",
    "Live 3D preview",
  ],
};

export const head: DocumentHead = {
  title: TITLE,
  meta: [
    { name: "description", content: DESCRIPTION },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: NAME },
    { property: "og:locale", content: "en_GB" },
    { property: "og:url", content: PAGE_URL },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: DESCRIPTION },
    { property: "og:image", content: IMAGE_URL },
    { property: "og:image:type", content: "image/png" },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    {
      property: "og:image:alt",
      content:
        "A blue 3D keyring with the name Charlie in raised yellow letters",
    },
    // X takes the title, description and image from the Open Graph tags.
    { name: "twitter:card", content: "summary_large_image" },
  ],
  scripts: [
    { type: "application/ld+json", script: JSON.stringify(STRUCTURED_DATA) },
  ],
};
