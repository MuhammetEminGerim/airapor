import { notFound } from 'next/navigation'
import NavbarPreviewClient from './preview-client'

export const dynamic = 'force-dynamic'

export default function NavbarPreviewPage() {
  if (process.env.NODE_ENV === 'production') {
    notFound()
  }
  return <NavbarPreviewClient />
}
