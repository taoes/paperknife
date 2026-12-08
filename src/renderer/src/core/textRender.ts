/**
 * 用 canvas 把文字渲染成 PNG（2x 分辨率）。
 * 借系统字体栈支持中文，避免打包数 MB 的字体文件。
 * 页码与文字水印共用此能力。
 */

export interface TextRenderOptions {
  fontSize: number
  /** 任意 CSS 颜色，例如 rgb(...) 或 #rrggbb */
  color: string
  bold?: boolean
  /** 倾斜角度，正值逆时针 */
  angle?: number
}

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'

/** #rrggbb → 0..1 的 RGB 分量 */
export function hexToRgb(hex: string): { red: number; green: number; blue: number } {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return { red: 0.5, green: 0.5, blue: 0.5 }
  const value = parseInt(match[1], 16)
  return {
    red: ((value >> 16) & 0xff) / 255,
    green: ((value >> 8) & 0xff) / 255,
    blue: (value & 0xff) / 255
  }
}

/** 把一段文字（支持 \n 换行）渲染成 PNG，返回字节 */
export async function renderPngText(
  text: string,
  options: TextRenderOptions
): Promise<Uint8Array> {
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0)
  if (lines.length === 0) throw new Error('文字不能为空')

  const px = Math.max(8, Math.min(300, options.fontSize)) * 2
  const weight = options.bold ? '700' : '500'
  const font = `${weight} ${px}px ${FONT_STACK}`
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) throw new Error('当前环境无法绘制文字')
  measure.font = font

  const textWidth = Math.max(...lines.map((line) => measure.measureText(line).width))
  const lineHeight = px * 1.35
  const textHeight = lineHeight * lines.length

  const rad = ((options.angle ?? 0) * Math.PI) / 180
  const sin = Math.abs(Math.sin(rad))
  const cos = Math.abs(Math.cos(rad))
  const width = Math.ceil(textWidth * cos + textHeight * sin) + 24
  const height = Math.ceil(textWidth * sin + textHeight * cos) + 24

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前环境无法绘制文字')

  ctx.font = font
  ctx.fillStyle = options.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(width / 2, height / 2)
  // canvas 的 y 轴向下，与 PDF 用户坐标相反，故取负号
  if (rad) ctx.rotate(-rad)
  lines.forEach((line, index) => {
    ctx.fillText(line, 0, (index - (lines.length - 1) / 2) * lineHeight)
  })

  const base64 = canvas.toDataURL('image/png').split(',')[1]
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
