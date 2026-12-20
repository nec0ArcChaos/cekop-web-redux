import { useEffect } from "react";

/** Shows the title in the browser tab. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | Cerita Kopi`;
  }, [title]);
}
