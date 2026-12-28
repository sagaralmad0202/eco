import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { preload, queries, request } from './query'

/**
 * Loads a GET endpoint, from memory when it was loaded before. With other
 * filters the previous answer stays on screen (loading: true) until the new one
 * is in, so tables do not flash.
 *
 * `form` is for pages that start a form from the answer: they wait for a fresh
 * one, and nothing is loaded again behind someone who is typing.
 * `every` loads it again after so many milliseconds while the page is looked at.
 */
export function useApi(path, params, { form = false, every = false } = {}) {
  const options = request(path, params)
  const { data, error, isFetching, isPlaceholderData, isStale, dataUpdatedAt, refetch } = useQuery(
    {
      ...options,
      refetchOnWindowFocus: !form,
      refetchInterval: every,
      // Never show one record's details under another record's address.
      placeholderData: (previous, query) => (query?.queryKey[0] === path ? previous : undefined),
    },
    queries,
  )
  const [tooOld] = useState(form && isStale ? dataUpdatedAt : null)
  const answer = dataUpdatedAt === tooOld ? null : (data ?? null)

  // The next page of a list is likely to be asked for.
  const next = !isPlaceholderData && data?.pagination?.hasNext ? data.pagination.page + 1 : null
  const query = JSON.stringify(params ?? {})
  useEffect(() => {
    if (next) preload(path, { ...JSON.parse(query), page: String(next) })
  }, [path, query, next])

  return {
    data: answer,
    error: answer || isFetching ? null : error,
    loading: isPlaceholderData || !answer,
    // Joins a request that is already on its way.
    reload: () => refetch({ cancelRefetch: false }),
    setData: (saved) => queries.setQueryData(options.queryKey, saved),
  }
}
