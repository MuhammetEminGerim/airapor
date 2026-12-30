import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AlertCircle } from 'lucide-react'

export default function AuthCodeErrorPage() {
  return (
    <div className="container relative min-h-screen grid items-center justify-center">
      <div className="w-full max-w-sm space-y-6 text-center sm:px-8">
        <Alert variant="destructive" className="text-left">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle className="font-semibold">Giriş tamamlanamadı</AlertTitle>
          <AlertDescription>
            Kimlik doğrulama bağlantısı geçersiz veya süresi dolmuş olabilir.
            Lütfen giriş sayfasından tekrar deneyin.
          </AlertDescription>
        </Alert>
        <Button asChild className="w-full">
          <Link href="/login">Giriş Sayfasına Dön</Link>
        </Button>
      </div>
    </div>
  )
}
