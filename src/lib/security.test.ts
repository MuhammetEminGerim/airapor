import { describe, expect, it } from 'vitest'
import {
  detectDocumentMimeFromMagicBytes,
  detectImageMimeFromMagicBytes,
  isValidUuid,
  sanitizePromptContextText,
  sanitizeRedirectPath,
} from './security'

describe('security helpers', () => {
  it('validates UUIDs strictly', () => {
    expect(isValidUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true)
    expect(isValidUuid('not-a-uuid')).toBe(false)
    expect(isValidUuid('')).toBe(false)
    expect(isValidUuid(null)).toBe(false)
  })

  it('blocks open redirect payloads in sanitizeRedirectPath', () => {
    expect(sanitizeRedirectPath('/reset-password')).toBe('/reset-password')
    expect(sanitizeRedirectPath('/dashboard/reports?tab=isg')).toBe('/dashboard/reports?tab=isg')
    expect(sanitizeRedirectPath('//evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('@evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('https://evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath('/\\evil.com')).toBe('/dashboard')
    expect(sanitizeRedirectPath(null)).toBe('/dashboard')
  })

  it('detects image and document types from magic bytes', () => {
    expect(detectImageMimeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe('image/jpeg')
    expect(detectImageMimeFromMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe('image/png')
    expect(detectImageMimeFromMagicBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e, 0, 0, 0, 0, 0, 0, 0]))).toBeNull()

    expect(detectDocumentMimeFromMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31]))).toBe('application/pdf')
    expect(detectDocumentMimeFromMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]))).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
  })

  it('sanitizes and truncates prompt context strings', () => {
    expect(sanitizePromptContextText('  A Blok\n\x003. Kat  ', 100)).toBe('A Blok 3. Kat')
    expect(sanitizePromptContextText('abcdef', 3)).toBe('abc')
  })
})
