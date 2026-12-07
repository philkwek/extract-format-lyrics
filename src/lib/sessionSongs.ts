import type { Song } from '../types/song'
import type { SessionSongItem } from './sessionStore'
import { identityFlow } from './sectionFlow'

/**
 * Applies a set item's section choices to its cached song. Layout and typography
 * stay personal, so only section content is merged here.
 */
export function applyItemSections(song: Song, item: SessionSongItem): Song {
  let result = song
  if (item.customSections) {
    result = {
      ...result,
      sections: item.customSections,
      flow: item.customFlow ?? identityFlow(item.customSections.length),
    }
  }
  if (item.customSimplifiedSections && result.simplifiedSections) {
    result = {
      ...result,
      simplifiedSections: item.customSimplifiedSections,
      simplifiedFlow:
        item.customSimplifiedFlow ?? identityFlow(item.customSimplifiedSections.length),
    }
  }
  return result
}
