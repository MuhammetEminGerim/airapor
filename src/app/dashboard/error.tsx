'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, LayoutDashboard, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Panel hatası:', error)
  }, [error])

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md w-full space-y-5 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-700">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-foreground">Bu bölüm şu an görüntülenemiyor</h2>
          <p className="text-sm text-muted-foreground">
            Beklenmeyen bir istemci hatası oluştu. Sayfayı yenilemeyi deneyin.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Button type="button" onClick={reset}>
            <RefreshCw className="mr-2 h-4 w-4" /> Tekrar Dene
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/dashboard">
              <LayoutDashboard className="mr-2 h-4 w-4" /> Genel Bakış
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
