import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loadBank, loadCoding } from '@/lib/bank'
import { repo } from '@/lib/repo'
import type { InterviewRecord } from '@/lib/types'
import { useAuth } from '@/store/auth'

const useScope = () => useAuth((s) => s.user?.id ?? (s.guest ? 'guest' : 'anon'))

export function useInterviews() {
  const scope = useScope()
  return useQuery({ queryKey: ['interviews', scope], queryFn: () => repo().listInterviews(), staleTime: 30_000 })
}

export function useInterview(id?: string) {
  const scope = useScope()
  return useQuery({ queryKey: ['interview', scope, id], queryFn: () => repo().getInterview(id!), enabled: !!id })
}

export function useSaveInterview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (r: InterviewRecord) => repo().saveInterview(r),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['interviews'] }); void qc.invalidateQueries({ queryKey: ['interview'] }) },
  })
}

export function useDeleteInterview() {
  const qc = useQueryClient()
  return useMutation({ mutationFn: (id: string) => repo().deleteInterview(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['interviews'] }) })
}

export const useBank = () => useQuery({ queryKey: ['bank'], queryFn: loadBank, staleTime: Infinity })
export const useCoding = () => useQuery({ queryKey: ['coding'], queryFn: loadCoding, staleTime: Infinity })

export function useBookmarks() {
  const scope = useScope()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['bookmarks', scope], queryFn: () => repo().getBookmarks() })
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => repo().setBookmark(id, on),
    onMutate: ({ id, on }) => {
      qc.setQueryData<string[]>(['bookmarks', scope], (old = []) => (on ? [...new Set([...old, id])] : old.filter((x) => x !== id)))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['bookmarks', scope] }),
  })
  return { bookmarks: q.data ?? [], toggle: (id: string) => toggle.mutate({ id, on: !(q.data ?? []).includes(id) }) }
}

export function usePracticeLogs() {
  const scope = useScope()
  return useQuery({ queryKey: ['practice', scope], queryFn: () => repo().getPracticeLogs() })
}

export function useAchievements() {
  const scope = useScope()
  return useQuery({ queryKey: ['achievements', scope], queryFn: () => repo().getAchievements() })
}

export function usePlans() {
  const scope = useScope()
  return useQuery({ queryKey: ['plans', scope], queryFn: () => repo().listPlans() })
}

export function useResumes() {
  const scope = useScope()
  return useQuery({ queryKey: ['resumes', scope], queryFn: () => repo().listResumes() })
}
