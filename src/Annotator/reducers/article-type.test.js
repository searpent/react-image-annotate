import React from "react"
import ReactDOM from "react-dom"
import { act, Simulate } from "react-dom/test-utils"
import makeImmutable from "seamless-immutable"
import generalReducer from "./general-reducer"
import { withArticleType } from "../../utils/article-group-id"
import MetadataEditorSidebarBox from "../../MetadataEditorSidebarBox"

// depends on a package published only as ES modules, which jest doesn't transform
jest.mock("../../SidebarBoxContainer", () => ({ children }) => children)

const metadataRegion = (groupId, articleType, previousArticleId = "") => ({
  id: groupId,
  cls: "metadata",
  groupId,
  text: JSON.stringify([
    { key: "articleType", value: articleType, metadataId: `type-${groupId}` },
    { key: "previousArticleId", value: previousArticleId, metadataId: `prev-${groupId}` },
  ]),
})

const createState = () =>
  makeImmutable({
    annotationType: "image",
    selectedImage: 0,
    images: [
      {
        id: "p1",
        selectedGroupId: "a#article",
        regions: [
          { id: "1", cls: "title", groupId: "a#article", text: "Title", highlighted: true },
          { id: "2", cls: "text", groupId: "a#article", text: "Text" },
          { id: "3", cls: "title", groupId: "b#article", text: "Other" },
          metadataRegion("a#article", "article"),
          metadataRegion("b#article", "article"),
        ],
      },
      {
        id: "p2",
        regions: [
          { id: "4", cls: "title", groupId: "c#article", text: "Next" },
          metadataRegion("c#article", "article", "a#article"),
        ],
      },
    ],
    metadataConfigs: [
      { key: "articleType", level: "photo_metadata-engine" },
      {
        key: "previousArticleId",
        level: "photo_metadata-engine",
        selectable: true,
        options: [{ value: "", label: "Choose label" }, { value: "a#article", label: "1 - Title" }],
      },
    ],
  })

const setType = (state, value, groupId = "a#article") =>
  generalReducer(state, {
    type: "UPDATE_METADATA",
    name: "articleType",
    value,
    imageIndex: 0,
    groupId,
    metadataId: "type-a#article",
  })

const groupIds = (image) => image.regions.map((r) => r.groupId)
const metadataOf = (image, groupId) =>
  Object.fromEntries(
    JSON.parse(image.regions.find((r) => r.cls === "metadata" && r.groupId === groupId).text).map(
      (i) => [i.key, i.value]
    )
  )

describe("UPDATE_METADATA of articleType", () => {
  it("renames all regions of the article and keeps it selected", () => {
    const { images } = setType(createState(), "editorial")
    expect(groupIds(images[0])).toEqual([
      "a#editorial",
      "a#editorial",
      "b#article",
      "a#editorial",
      "b#article",
    ])
    expect(images[0].selectedGroupId).toBe("a#editorial")
    expect(metadataOf(images[0], "a#editorial").articleType).toBe("editorial")
    expect(images[0].saveableActions).toEqual(["UPDATE_METADATA"])
  })

  it("updates references to the article", () => {
    const { images, metadataConfigs } = setType(createState(), "editorial")
    expect(metadataOf(images[1], "c#article").previousArticleId).toBe("a#editorial")
    expect(metadataConfigs[1].options.map((o) => o.value)).toEqual(["", "a#editorial"])
    expect(images[1].saveableActions).toBeUndefined()
  })

  it("keeps groupId for an unfinished type", () => {
    const { images } = setType(createState(), "edito")
    expect(groupIds(images[0])).toEqual(groupIds(createState().images[0]))
    expect(metadataOf(images[0], "a#article").articleType).toBe("edito")
  })

  it("removes the suffix when the type is cleared", () => {
    const { images } = setType(createState(), "")
    expect(groupIds(images[0])).toEqual(["a", "a", "b#article", "a", "b#article"])
    expect(metadataOf(images[1], "c#article").previousArticleId).toBe("a")
  })

  it("adds the suffix to an article drawn in the GUI once it has a type", () => {
    const uuid = "42ba09e0-b2f5-439d-bdae-201e7c37787b"
    const created = JSON.parse(JSON.stringify(createState()).replace(/a#article/g, uuid))
    const update = (state, value, groupId) =>
      generalReducer(state, {
        type: "UPDATE_METADATA",
        name: "articleType",
        value,
        imageIndex: 0,
        groupId,
        metadataId: `type-${uuid}`,
      })

    const unfinished = update(makeImmutable(created), "edito", uuid)
    expect(unfinished.images[0].selectedGroupId).toBe(uuid)

    const typed = update(unfinished, "editorial", uuid)
    expect(typed.images[0].selectedGroupId).toBe(`${uuid}#editorial`)
    expect(groupIds(typed.images[0]).filter((id) => id === `${uuid}#editorial`)).toHaveLength(3)

    const cleared = update(typed, "", `${uuid}#editorial`)
    expect(groupIds(cleared.images[0])).toEqual(groupIds(created.images[0]))
  })

  it("doesn't add a suffix to groupIds which aren't uuid", () => {
    expect(withArticleType("1", "editorial")).toBe("1")
  })

  it("can be changed back", () => {
    const state = setType(setType(createState(), "editorial"), "article", "a#editorial")
    expect(groupIds(state.images[0])).toEqual(groupIds(createState().images[0]))
    expect(metadataOf(state.images[1], "c#article").previousArticleId).toBe("a#article")
  })
})

it("sidebar keeps the same input element when the article is renamed", () => {
  const container = document.createElement("div")
  document.body.appendChild(container)
  let state = createState()
  const render = () =>
    act(() => {
      ReactDOM.render(
        <MetadataEditorSidebarBox
          state={state}
          onMetadataChange={(params) => {
            state = generalReducer(state, { type: "UPDATE_METADATA", ...params })
          }}
        />,
        container
      )
    })
  const input = () => container.querySelector("input[name=articleType]")

  render()
  const original = input()
  act(() => {
    original.value = "editorial"
    Simulate.change(original)
  })
  render()

  expect(state.images[0].selectedGroupId).toBe("a#editorial")
  expect(input()).toBe(original)
  expect(input().value).toBe("editorial")
  expect(container.querySelector("select[name=previousArticleId]")).not.toBeNull()

  ReactDOM.unmountComponentAtNode(container)
  container.remove()
})
