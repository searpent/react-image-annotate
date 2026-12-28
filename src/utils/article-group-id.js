import { setIn } from "seamless-immutable"

// groupId of an article is "<uuid>#<articleType>", or "<uuid>" if it has no type. The export and media-presenter read
// the type from this suffix, so it has to follow manual changes of articleType.
// Keep in sync with map_contentType2ContentTypeId in media-presenter (shared/clipping.py):
// the export fails on a suffix it doesn't know.
const ARTICLE_TYPES = [
  "no_article_type",
  "article",
  "column",
  "editorial",
  "obituary",
  "office_hours",
  "advertisement",
  "headline",
  "cover",
  "edital",
]

// Part of groupId which stays the same when the article type changes
export const stableGroupId = (groupId) => `${groupId}`.split("#")[0]

const UUID_REGEX = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// An article without a type has no suffix. Returns the original groupId if the type isn't
// known (e.g. it is still being typed) or if groupId isn't in the format above.
export const withArticleType = (groupId, articleType) => {
  const base = stableGroupId(groupId)
  if (base === groupId && !UUID_REGEX.test(groupId)) return groupId
  if (!articleType) return base
  return ARTICLE_TYPES.includes(articleType) ? `${base}#${articleType}` : groupId
}

const renameReferences = (region, oldGroupId, newGroupId) => {
  if (region.cls !== "metadata" || !region.text?.includes(oldGroupId)) return region
  const metadata = JSON.parse(region.text).map((i) =>
    i.key === "previousArticleId" && i.value === oldGroupId ? { ...i, value: newGroupId } : i
  )
  return { ...region, text: JSON.stringify(metadata) }
}

// Renames the article on its page together with everything what refers to it:
// previousArticleId on all pages and options offered for previousArticleId.
export const renameGroup = (state, imageIndex, oldGroupId, newGroupId) => {
  if (oldGroupId === newGroupId) return state
  if (state.images[imageIndex].regions.some((r) => r.groupId === newGroupId)) {
    console.error(`can't rename group "${oldGroupId}", "${newGroupId}" already exists`)
    return state
  }

  const images = state.images.map((image, idx) => {
    const regions = (image.regions || []).map((r) => {
      const region = renameReferences(r, oldGroupId, newGroupId)
      return idx === imageIndex && region.groupId === oldGroupId
        ? { ...region, groupId: newGroupId }
        : region
    })
    return idx === imageIndex && image.selectedGroupId === oldGroupId
      ? { ...image, regions, selectedGroupId: newGroupId }
      : { ...image, regions }
  })
  state = setIn(state, ["images"], images)

  if (!state.metadataConfigs) return state
  return setIn(
    state,
    ["metadataConfigs"],
    state.metadataConfigs.map((config) =>
      config.key === "previousArticleId" && config.options
        ? {
          ...config,
          options: config.options.map((o) =>
            o?.value === oldGroupId ? { ...o, value: newGroupId } : o
          ),
        }
        : config
    )
  )
}
