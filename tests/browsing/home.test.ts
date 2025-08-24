import {
  assert,
  assertArrayIncludes,
  assertEquals,
  assertThumbnails,
  beforeAll,
  beforeEach,
  describe,
  init_client,
  it,
} from "../util.ts";

import { get_home, MixedItem } from "../../mod.ts";

beforeEach(() => {
  init_client();
});

describe("home", () => {
  let home: Awaited<ReturnType<typeof get_home>>;

  beforeAll(async () => {
    home = await get_home({ limit: 6 });
  });

  it("must handle limit", async () => {
    assert(home.results.length >= 6, "should have alteast have 6 results");

    const home30 = await get_home({ limit: 30 });
    assert(
      // there are no more results
      home30.continuation == null ||
        home30.results.length >= 30,
      "should be able paginate to 30 results",
    );
  });

  it("must have continuation", () => {
    assertArrayIncludes(["string", "null"], [typeof home.continuation]);
  });

  describe("moods", () => {
    let mood: any;

    beforeAll(() => {
      mood = home.moods[0];
    });

    it("present", () => {
      assert(home.moods.length > 0);
    });

    it("name", () => {
      assertEquals(typeof mood.name, "string", "mood name must be a string");

      assert(mood.name.length > 0, "mood name must not be blank");
    });

    it("params", () => {
      assertEquals(
        typeof mood.params,
        "string",
        "mood params must be a string",
      );

      assert(mood.params.length > 0, "mood params must not be blank");
    });
  });

  describe("results", () => {
    it("present", () => {
      assert(home.results.length > 0);
    });

    describe("result", () => {
      let results: any[];

      beforeAll(() => {
        results = home.results;
      });

      it("title", () => {
        for (const result of results) {
          assertEquals(typeof result.title, "string", "title must be a string");

          assert(result.title.length > 0, "title must not be blank");
        }
      });

      it("browseId", () => {
        const browseIds = results.map((result) => result.browseId)
          .filter((id) => id != null);
        if (browseIds.length === 0) {
          return console.warn("couldnt find a result with a browseId");
        }
        for (const browseId of browseIds) {
          if (browseId != null) {
            assertEquals(
              typeof browseId,
              "string",
              "browseId must be a string",
            );

            assert(browseId.length > 0, "browseId must not be blank");
          }
        }
      });

      it("subtitle", () => {
        const subtitles = results.map((result) => result.subtitle)
          .filter((id) => id != null);
        if (subtitles.length === 0) {
          return console.warn("couldnt find a result with a subtitle");
        }

        for (const subtitle of subtitles) {
          assertEquals(
            typeof subtitle,
            "string",
            "subtitle must be a string",
          );

          assert(subtitle.length > 0, "subtitle must not be blank");
        }
      });

      it("thumbnails", () => {
        const thumbnailsList = results.map((result) => result.thumbnails)
          .filter((id) => id != null);
        if (thumbnailsList.length === 0) {
          return console.warn("couldnt find a result with thumbnails");
        }

        for (const thumbnails of thumbnailsList) {
          assertThumbnails(thumbnails);
        }
      });

      it("should have contents", () => {
        for (const result of results) {
          assert(Array.isArray(result.contents));
          assert(result.contents.length > 0);
        }
      });
    });

    describe("all contents", () => {
      let contents: Exclude<MixedItem, null>[];

      beforeAll(() => {
        contents = home.results.map((x) => x.contents)
          .filter((x) => Array.isArray(x))
          .flat()
          .filter((x) => x != null);
      });

      it("each should have known type", () => {
        contents.forEach((content) => {
          assertArrayIncludes([
            "playlist",
            "watch-playlist",
            "inline-video",
            "song",
            "video",
            "album",
            "artist",
            "channel",
            "flat-song",
          ], [content.type]);
        });
      });
    });
  });
});
