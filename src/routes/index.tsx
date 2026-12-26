import { component$ } from "@qwik.dev/core";
import type { DocumentHead } from "@qwik.dev/router";
import { KeyringDesigner } from "~/components/keyring-designer/keyring-designer";

export default component$(() => <KeyringDesigner />);

export const head: DocumentHead = {
  title: "Keyring maker",
  meta: [
    {
      name: "description",
      content:
        "Turn any text into a two-colour 3D-printable keyring, then download it as 3MF or STL.",
    },
  ],
};
