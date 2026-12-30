import { redirect } from 'next/navigation'
import { sanitizeRedirectPath } from '@/lib/security'

export default async function RegisterRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const params = await searchParams
  const safeNext = params?.next ? sanitizeRedirectPath(params.next, '') : ''
  const target = safeNext
    ? `/login?tab=register&next=${encodeURIComponent(safeNext)}`
    : '/login?tab=register'

  redirect(target)
}
