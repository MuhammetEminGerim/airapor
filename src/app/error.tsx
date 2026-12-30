'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Uygulama hatası:', error)
  }, [error])

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#f9f8f0] px-6 text-center text-[#27352c]">
      <div className="max-w-md space-y-5 rounded-2xl border border-[#405744]/15 bg-white p-8 shadow-sm">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-700">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold">Beklenmeyen bir hata oluştu</h1>
          <p className="text-sm text-[#405344]">
            Sayfa yüklenirken geçici bir sorun yaşandı. İşlemi yeniden deneyebilir veya ana
            sayfaya dönebilirsiniz.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={reset} className="bg-[#405744] hover:bg-[#34493c]">
            <RefreshCw className="mr-2 h-4 w-4" /> Tekrar Dene
          </Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/">Ana Sayfa</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
