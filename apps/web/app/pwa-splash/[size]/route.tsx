import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SPLASH_SIZES } from '@/lib/splash'

let lockup: Promise<string> | undefined
/** The brand kit's stacked lockup (outlined lettering, so no font is needed). */
const stackedLockup = (): Promise<string> => (lockup ??= readFile(join(process.cwd(), 'public/brand/bsv-zone-stacked-colour.svg')).then((b) => `data:image/svg+xml;base64,${b.toString('base64')}`))

/** iPhone launch screens for the installed app: the BSV Zone mark centred on the app background. */
export async function GET (_req: Request, { params }: { params: Promise<{ size: string }> }): Promise<Response> {
  const { size } = await params
  const hit = SPLASH_SIZES.find((s) => `${s.w}x${s.h}` === size) ?? SPLASH_SIZES[0]
  const unit = hit.w / 390
  const src = await stackedLockup()
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F4F5F7' }}>
        <img src={src} alt="" width={170 * unit} height={170 * unit * 74.38 / 103.46} />
      </div>
    ),
    { width: hit.w, height: hit.h, headers: { 'cache-control': 'public, max-age=604800, immutable' } }
  )
}
