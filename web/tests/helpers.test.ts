// Testele funcțiilor pure din web (13 dec): paginarea (paged), rețelele publicate (platformsOf), linkurile YouTube (youtubeId,
// episodeThumb), regula „de aprobat” (needsApproval) și numele variantelor. Rulare: npm test (vitest), fără rețea.
import { describe, expect, it } from 'vitest'
import { paged } from '../src/components/Pager'
import { platformsOf } from '../src/lib/posts'
import { episodeThumb, youtubeId } from '../src/lib/episode'
import { needsApproval, variantName } from '../src/lib/data'

describe('paged', () => {
  const xs = Array.from({ length: 25 }, (_, i) => i)
  it('felia paginii și numărul de pagini', () => {
    expect(paged(xs, 0, 10)).toEqual({ rows: xs.slice(0, 10), page: 0, pages: 3 })
    expect(paged(xs, 2, 10).rows).toEqual([20, 21, 22, 23, 24])
  })
  it('pagina se strânge în interval; lista goală are o pagină', () => {
    expect(paged(xs, 9, 10).page).toBe(2)
    expect(paged(xs, -1, 10).page).toBe(0)
    expect(paged([], 0, 10)).toEqual({ rows: [], page: 0, pages: 1 })
  })
})

describe('platformsOf', () => {
  it('rețelele oricărei variante, fără dubluri, în ordinea Instagram, TikTok', () => {
    expect(platformsOf(['a', 'b'], { a: ['tiktok'], b: ['instagram', 'tiktok'] })).toEqual(['instagram', 'tiktok'])
  })
  it('nimic publicat sau fără date', () => {
    expect(platformsOf(['a'], {})).toEqual([])
    expect(platformsOf(['a'], undefined)).toEqual([])
  })
})

describe('youtube', () => {
  it('id-ul din formele uzuale de link', () => {
    for (const u of ['https://www.youtube.com/watch?v=1_spOFhvNhU', 'https://youtu.be/1_spOFhvNhU', 'https://www.youtube.com/shorts/1_spOFhvNhU', 'https://www.youtube.com/watch?t=3&v=1_spOFhvNhU'])
      expect(youtubeId(u)).toBe('1_spOFhvNhU')
    expect(youtubeId('https://vimeo.com/123')).toBeNull()
  })
  it('miniatura 16:9 doar pentru YouTube', () => {
    expect(episodeThumb('https://youtu.be/1_spOFhvNhU')).toBe('https://i.ytimg.com/vi/1_spOFhvNhU/mqdefault.jpg')
    expect(episodeThumb(null)).toBeNull()
  })
})

describe('needsApproval', () => {
  const c = (status: string, video_url: string | null = 'x.mp4') => ({ status, video_url })
  it('cere decizie cât n-are variantă aprobată și are una montată', () => {
    expect(needsApproval([c('draft'), c('draft')])).toBe(true)
    expect(needsApproval([c('approved'), c('draft')])).toBe(false)
    expect(needsApproval([c('draft', null)])).toBe(false)
    expect(needsApproval([c('rejected')])).toBe(false)
  })
})

describe('variantName', () => {
  it('literele de clipping devin numele presetului', () => {
    expect(variantName('A', { kind: 'clipping' })).toBe('Headline')
    expect(variantName('signature')).toBe('Signature')
    expect(variantName('B')).toBe('Varianta B')
  })
})

// Intrarea cu nume de utilizator: numele scurt primește domeniul conturilor, emailul rămâne cum e
import { JURY, LOGIN_DOMAIN, loginEmail } from '../src/lib/login'
describe('loginEmail', () => {
  it('numele de utilizator devine email pe domeniul conturilor scurte', () => {
    expect(loginEmail(' HackStage ')).toBe(`hackstage@${LOGIN_DOMAIN}`)
    expect(loginEmail(JURY.user)).toBe(`${JURY.user}@${LOGIN_DOMAIN}`)
  })
  it('un email rămâne neschimbat', () => { expect(loginEmail('Ana@echipa.test')).toBe('ana@echipa.test') })
})

// Galeria cu săgeți: navigarea e circulară
import { stepIndex } from '../src/components/Gallery'
describe('stepIndex', () => {
  it('merge înainte și înapoi, circular', () => {
    expect(stepIndex(0, 4, 1)).toBe(1)
    expect(stepIndex(3, 4, 1)).toBe(0)
    expect(stepIndex(0, 4, -1)).toBe(3)
  })
  it('o listă goală rămâne pe 0', () => { expect(stepIndex(0, 0, 1)).toBe(0) })
})
