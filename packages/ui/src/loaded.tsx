import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ActionButton } from "./action-button.tsx";
import { Waiting } from "./waiting.tsx";

type LoadedProps<Data> = {
  query: UseQueryResult<Data>;
  children: (data: Data) => ReactNode;
};

/** Shows what a query returned, or why it is not there yet. */
export function Loaded<Data>({ query, children }: LoadedProps<Data>) {
  if (query.data !== undefined) return children(query.data);
  if (!query.isError) return <Waiting />;
  return (
    <ActionButton
      action={{ isPending: query.isFetching, error: query.error }}
      onClick={() => query.refetch()}
    >
      Coba lagi
    </ActionButton>
  );
}
