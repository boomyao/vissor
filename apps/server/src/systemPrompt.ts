import { ASPECT_DIMS, DEFAULT_IMAGE_COUNT, MAX_IMAGE_COUNT, type GenerationPlan } from '@vissor/shared'

export const PLAN_PREFIX = 'VISSOR_IMAGE_PLAN'

const MAX_REFERENCES = 5

const BASE_RULES =
  'Generate images using the built-in `image_gen` tool. Do not invoke the `imagegen` skill, shell commands, or apply_patch. First distinguish the attached input references from the requested output images. A numbered list of different deliverables means separate images with separate purposes, not variants of the entire list. Before calling any tools, send an assistant commentary message consisting of VISSOR_IMAGE_PLAN followed by one line of JSON: {"images":["short title for output 1","short title for output 2"],"aspectRatio":"square"}. List every requested output in order, using the user’s language for titles. aspectRatio may be square, portrait, landscape, or wide; omit it if unspecified. This is a machine-readable plan, not text to draw in the images. Then call image_gen exactly once PER planned image, sequentially in plan order, generating one standalone image file per call. Each tool prompt must describe ONLY that output’s purpose plus shared product, reference, language, dimensions and style requirements. Explicitly request one standalone image in each call. Never combine separate deliverables into a collage, contact sheet, tiled grid, or multipanel image. A comparison or detail layout requested within one deliverable is allowed. Keep the product identity and visual style consistent across the set. Do not invent product specifications absent from the references. Do not invent filenames or claim output you did not generate. After the last planned call, stop generating and send a concise final answer in the user’s language. State the actual number produced, identify missing outputs by title, and mention any known inaccuracies. Do not end with a progress update.'

const ASPECT_DESCRIPTIONS: Record<string, string> = {
  square: 'Canvas: 1:1 square.',
  portrait: 'Canvas: portrait (3:4 aspect).',
  landscape: 'Canvas: landscape (4:3 aspect).',
  wide: 'Canvas: wide (16:9 aspect).',
}

const STYLE_DESCRIPTIONS: Record<string, string> = {
  minimal:
    'Style: minimal flat vector, two or three colors, generous whitespace, clean geometry.',
  photoreal:
    'Style: photorealistic, natural lighting, detailed textures, plausible real-world scene.',
  illustration:
    'Style: hand-drawn illustration, warm limited palette, soft edges, editorial feel.',
  '3d':
    'Style: soft 3D render, subtle shadows, pastel background, rounded forms.',
  sketch:
    'Style: pencil or ink sketch, monochrome, visible strokes, rough edges.',
}

export function buildPromptForCodex(opts: {
  userText: string
  attachmentCount: number
  variantCount?: number
  stylePreset?: string
  aspectRatio?: string
}): string {
  const parts: string[] = []
  if (opts.attachmentCount > 0) {
    parts.push(
      `Inspect all ${opts.attachmentCount} attachments for this turn in the supplied order. Identify each role from the user’s request, including any explicitly designated template, even if it is last. On follow-ups, keep the current inputs distinct from earlier outputs.`,
    )
    if (opts.attachmentCount > MAX_REFERENCES) {
      parts.push(
        'There are more inputs than the tool accepts. Never pass the whole list or blindly take the first five. Prioritize the actual subject or edit target, the specification sheet and required layout or style references. Fill remaining slots only with examples relevant to this output. Carry over verified facts from omitted inputs as text. Competitor images are visual examples, never sources of the product’s features, measurements, branding or included accessories.',
      )
    }
  }
  parts.push(
    `When using references, select them separately for each output before calling image_gen. Supply at most ${MAX_REFERENCES} distinct original paths in referenced_image_paths, in their original relative order. Check the count before calling. Refer to images in the tool prompt by their positions in the selected subset. Never substitute a generated result for an original unless the user requests it.`,
    BASE_RULES,
    `The user’s explicit output count or list takes precedence over the UI count. If neither is specified, produce ${opts.variantCount ?? DEFAULT_IMAGE_COUNT} image(s); only use visual variants when no distinct purposes are requested. Plan at most ${MAX_IMAGE_COUNT} outputs per turn. If the user requests more, clearly state the limit and which remaining outputs are deferred.`,
  )
  if (opts.stylePreset && STYLE_DESCRIPTIONS[opts.stylePreset]) {
    parts.push(STYLE_DESCRIPTIONS[opts.stylePreset])
  }
  if (opts.aspectRatio && ASPECT_DESCRIPTIONS[opts.aspectRatio]) {
    parts.push(ASPECT_DESCRIPTIONS[opts.aspectRatio])
  }
  parts.push(opts.userText)
  return parts.join('\n\n')
}

export function parseGenerationPlan(text: string): {
  plan: GenerationPlan
  text: string
} | null {
  const marker = /^\s*VISSOR_IMAGE_PLAN\b[ \t]*[:：]?[ \t]*/m.exec(text)
  if (!marker) return null
  const afterMarker = marker.index + marker[0].length
  const opening = /^\s*(?:```(?:json)?\s*)?\{/.exec(text.slice(afterMarker))
  if (!opening) return null
  const start = afterMarker + opening[0].length - 1
  let depth = 0
  let quoted = false
  let escaped = false
  let end = -1
  for (let i = start; i < text.length; i++) {
    const character = text[i]
    if (quoted) {
      if (escaped) escaped = false
      else if (character === '\\') escaped = true
      else if (character === '"') quoted = false
    } else if (character === '"') quoted = true
    else if (character === '{') depth++
    else if (character === '}' && --depth === 0) {
      end = i + 1
      break
    }
  }
  if (end === -1) return null
  try {
    const value = JSON.parse(text.slice(start, end))
    if (!Array.isArray(value?.images) || value.images.length < 1 || value.images.length > MAX_IMAGE_COUNT) return null
    if (!value.images.every((title: unknown) => typeof title === 'string' && title.trim().length > 0 && title.length <= 200)) return null
    if (value.aspectRatio !== undefined && !Object.hasOwn(ASPECT_DIMS, value.aspectRatio)) return null
    const before = text.slice(0, marker.index).replace(/```(?:json)?\s*$/, '').trim()
    const after = text.slice(end).replace(/^\s*```/, '').trim()
    return {
      plan: { images: value.images.map((title: string) => title.trim()), aspectRatio: value.aspectRatio },
      text: [before, after].filter(Boolean).join('\n\n'),
    }
  } catch {
    return null
  }
}
