import { lazy, Suspense, type ComponentProps } from "react";

const Editor = lazy(() => import("@/components/forum/ForumEditor"));

/**
 * Der Editor (tiptap, rund 160 kB gepackt), nachgeladen: Die Beiträge stehen
 * schon da, während er kommt.
 */
export default function ForumEditorNachgeladen(props: ComponentProps<typeof Editor>) {
  return (
    <Suspense fallback={<div className="h-24 rounded-md border bg-muted/30 animate-pulse" aria-busy="true" />}>
      <Editor {...props} />
    </Suspense>
  );
}
