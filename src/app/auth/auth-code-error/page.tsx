import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AlertCircle, HardHat } from 'lucide-react'

export default function AuthCodeErrorPage() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[#f5f1e7] px-5 py-10 text-[#20271f]">
      <div className="w-full max-w-[400px] rounded-2xl border border-[#d9d2c2] bg-[#fbf9f2] p-6 sm:p-8 shadow-sm space-y-6 text-center">
        <Link href="/" className="mx-auto inline-flex items-center gap-2.5 text-sm tracking-wide">
          <span className="h-9 w-9 rounded-[50%_50%_4px_4px] bg-[#314a3a] text-[#faf8ef] flex items-center justify-center">
            <HardHat className="h-5 w-5" />
          </span>
          <span>
            İSG <strong className="font-extrabold">SAHA ASİSTANI</strong>
          </span>
        </Link>
        <Alert variant="destructive" className="text-left">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="font-semibold">Giriş tamamlanamadı</AlertTitle>
          <AlertDescription>
            Kimlik doğrulama bağlantısı geçersiz veya süresi dolmuş olabilir.
            Lütfen giriş sayfasından tekrar deneyin.
          </AlertDescription>
        </Alert>
        <Button asChild className="w-full bg-[#314a3a] hover:bg-[#22382b] text-[#fbf9f2]">
          <Link href="/login">Giriş Sayfasına Dön</Link>
        </Button>
      </div>
    </div>
  )
}
