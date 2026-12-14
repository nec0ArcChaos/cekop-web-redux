import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { playChime } from "./chime.ts";
import { newsQuery, reservationsKey } from "./reservations.ts";

/**
 * How many requests need an answer. It is in the menu, so it also keeps every
 * page up to date and plays a sound when a new one comes in.
 */
export function WaitingCount() {
  const queryClient = useQueryClient();
  const { data: news } = useQuery(newsQuery);
  const last = useRef(news);

  useEffect(() => {
    const before = last.current;
    last.current = news;
    if (!news || !before) return;
    if (news.newest > before.newest) playChime();
    if (news.version !== before.version)
      queryClient.invalidateQueries({ queryKey: reservationsKey });
  }, [news, queryClient]);

  if (!news?.waiting) return null;
  return (
    <>
      {news.waiting}{" "}
      <span className="visually-hidden">menunggu konfirmasi</span>
    </>
  );
}
