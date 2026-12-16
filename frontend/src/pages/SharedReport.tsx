import { useQuery } from '@tanstack/react-query'
import { Link2Off } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Logo } from '@/components/brand/Logo'
import { ReportView } from '@/components/report/ReportView'
import { Button } from '@/components/ui/button'
import { EmptyState, Skeleton } from '@/components/ui/primitives'
import { fetchSharedReport } from '@/lib/repo'

export default function SharedReport() {
  const { token } = useParams()
  const { data, isLoading } = useQuery({ queryKey: ['shared', token], queryFn: () => fetchSharedReport(token!), enabled: !!token })

  return (
    <div className="min-h-screen bg-bg">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-8">
          <Link to="/" aria-label="InterviewX home"><Logo /></Link>
          <Button asChild size="sm"><Link to="/signup">Practise free</Link></Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-8">
        {isLoading ? (
          <><Skeleton className="h-56 w-full rounded-2xl" /><Skeleton className="mt-6 h-40 w-full rounded-2xl" /></>
        ) : !data ? (
          <EmptyState icon={<Link2Off />} title="This link isn’t available" description="The report may have been unshared by its owner, or the link is incorrect." action={<Button asChild><Link to="/">Go to InterviewX</Link></Button>} />
        ) : (
          <>
            <p className="mb-4 text-sm text-fg-3">A read-only mock interview report shared from InterviewX{data.config.candidate_name ? ` by ${data.config.candidate_name}` : ''}. Practice results, not a hiring assessment.</p>
            <ReportView record={data} />
          </>
        )}
      </main>
    </div>
  )
}
