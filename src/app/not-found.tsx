import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { HardHat } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="container relative min-h-screen grid items-center justify-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center sm:px-8">
        <div className="h-12 w-12 rounded-xl bg-amber-600 text-white flex items-center justify-center">
          <HardHat className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">Sayfa bulunamadı</h2>
          <p className="text-sm text-muted-foreground">
            Aradığınız sayfa taşınmış, kaldırılmış ya da hiç var olmamış olabilir.
          </p>
        </div>
        <Button asChild className="w-full">
          <Link href="/">Ana Sayfaya Dön</Link>
        </Button>
      </div>
    </div>
  )
}
