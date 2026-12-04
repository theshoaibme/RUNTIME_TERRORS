/** Landing-page content configuration (no hardcoded values in UI). */

export const LANDING_OVERVIEW_VIDEO = {
  /** YouTube video id used in the overview embed above architecture. */
  youtubeId: "WC1FDd-df3I",
} as const

export function youtubeEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${videoId}`
}
