import { notFound } from 'next/navigation'
import LandingPreviewClient from './preview-client'

export const dynamic = 'force-dynamic'

export default function LandingPreviewPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound()
  }
  return <LandingPreviewClient />
}
