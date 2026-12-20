'use client';
import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Puts data the server already loaded into the browser's query cache before the components below render, so
 * they paint with it at once (no empty first frame, no content pushed down when the fetch lands). Only fills an
 * empty entry: a newer copy already in the cache always wins. The usual refresh rules apply afterwards.
 */
export function SeedQuery({ queryKey, data }: { queryKey: readonly unknown[]; data: unknown }) {
  const qc = useQueryClient();
  React.useState(() => {
    if (data !== undefined && qc.getQueryData(queryKey) === undefined) qc.setQueryData(queryKey, data);
    return null;
  });
  return null;
}
