import { NextRequest, NextResponse } from 'next/server'
import { getGeminiVisionModel } from '@/lib/gemini'
import mammoth from 'mammoth'
import pdfParse from 'pdf-parse'
import { createClient } from '@/lib/supabase-server'
import { DAILY_AI_QUOTAS, PlanType, PLAN_LIMITS } from '@/lib/constants'
import { checkRateLimit } from '@/lib/rate-limit'
import { decryptSecret } from '@/lib/secrets'
import { detectDocumentMimeFromMagicBytes, detectImageMimeFromMagicBytes } from '@/lib/security'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const DOC_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])
const ALLOWED_AUDIO_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
])

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json(
        { error: 'Oturum açmanız gerekiyor.' },
        { status: 401 }
      )
    }

    // Kullanıcının profilini, API Key'ini ve Plan bilgisini çek
    const { data: profile } = await supabase
      .from('profiles')
      .select('plan, gemini_api_key')
      .eq('id', user.id)
      .single()
    const userPlan = (profile?.plan && profile.plan in PLAN_LIMITS) ? (profile.plan as PlanType) : 'free'
    const planConfig = PLAN_LIMITS[userPlan] || PLAN_LIMITS.free

    const limiter = await checkRateLimit(`upload:${user.id}`, planConfig.limit, planConfig.window)
    if (!limiter.success) {
      return NextResponse.json(
        { error: 'Çok fazla istek gönderildi. Lütfen biraz bekleyin.' },
        { status: 429 }
      )
    }

    let userApiKey: string | undefined
    try {
      userApiKey = decryptSecret(profile?.gemini_api_key)
    } catch {
      return NextResponse.json(
        { error: 'API anahtarı çözümlenemedi. Lütfen ayarlardan yeniden kaydedin.' },
        { status: 500 }
      )
    }

    const formData = await req.formData()
    const fileEntry = formData.get('file')
    const file = fileEntry instanceof File ? fileEntry : null

    if (!file) {
      return NextResponse.json({ error: 'Dosya yüklenmedi.' }, { status: 400 })
    }

    if (file.size <= 0) {
      return NextResponse.json({ error: 'Boş dosya yüklenemez.' }, { status: 400 })
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Dosya boyutu limiti aşıldı. Maksimum 15MB desteklenir.' },
        { status: 413 }
      )
    }

    // Dosyayı ArrayBuffer'a çevir ve dosya imzasını (magic bytes) doğrula
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const declaredMime = (file.type || '').toLowerCase()
    const detectedImageMime = detectImageMimeFromMagicBytes(buffer)
    const detectedDocMime = detectDocumentMimeFromMagicBytes(buffer)
    const isAudio = ALLOWED_AUDIO_TYPES.has(declaredMime)
    const isDocument = DOC_MIME_TYPES.has(declaredMime) && detectedDocMime === declaredMime
    const isImage = detectedImageMime !== null

    if (!isAudio && !isImage && !isDocument) {
      return NextResponse.json(
        { error: 'Desteklenmeyen veya geçersiz dosya formatı. Sadece JPEG/PNG/WEBP resim, ses, PDF ve DOCX kabul edilir.' },
        { status: 415 }
      )
    }

    // İşlenmiş metin
    let processedText = ''

    // PDF İşleme
    if (isDocument && detectedDocMime === 'application/pdf') {
      const pdfData = await pdfParse(buffer)
      processedText = pdfData.text
    }
    // Word (DOCX) İşleme
    else if (isDocument && detectedDocMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const result = await mammoth.extractRawText({ buffer })
      processedText = result.value
    }
    // Resim ve Ses (Gemini Vision / Audio)
    else {
      if (!userApiKey) {
        const dailyQuota = DAILY_AI_QUOTAS[userPlan] || DAILY_AI_QUOTAS.free
        const dailyLimiter = await checkRateLimit(`ai-daily:${user.id}`, dailyQuota, 24 * 60 * 60 * 1000)
        if (!dailyLimiter.success) {
          return NextResponse.json(
            { error: 'Günlük ücretsiz AI kullanım limitinize ulaştınız. Ayarlar sayfasından kendi Gemini API anahtarınızı ekleyerek devam edebilirsiniz.' },
            { status: 429 }
          )
        }
      }

      const safeMimeType = isImage ? detectedImageMime : declaredMime
      const base64Data = buffer.toString('base64')

      // Gemini'ye gönderilecek format
      const mediaData = {
        inlineData: {
          data: base64Data,
          mimeType: safeMimeType,
        },
      }

      // Prompt Seçimi
      let prompt = 'Bu resimdeki tüm yazıları, notları ve tabloları detaylıca oku ve metin olarak dışarı aktar. Sadece içeriği ver, yorum yapma. Eğer tablo varsa markdown tablosu olarak ver.'

      if (isAudio) {
        prompt = "Bu ses kaydını dinle ve içeriğini detaylı bir şekilde yazıya dök (transkript). Konuşulanları profesyonel bir dille özetle ve varsa alınan kararları veya önemli notları madde madde listele. Sadece raporu ver, 'İşte döküm' gibi giriş cümleleri kurma."
      }

      const model = getGeminiVisionModel(userApiKey)
      const result = await model.generateContent([prompt, mediaData])
      const response = await result.response
      processedText = response.text()
    }

    return NextResponse.json({ text: processedText })
  } catch (error) {
    console.error('Upload Error:', error)
    return NextResponse.json(
      { error: 'Dosya işlenirken hata oluştu. Lütfen biraz sonra tekrar deneyin.' },
      { status: 500 }
    )
  }
}
