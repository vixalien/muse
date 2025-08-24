import {
  afterAll,
  assertEquals,
  assertRejects,
  beforeAll,
  describe,
  get_option,
  it,
} from "../util.ts";
import * as utils from "../../src/mixins/utils.ts";

it("get_timestamp", () => {
  const one_day = 24 * 60 * 60 * 1000;
  const timestamp = Math.round(Date.now() / one_day) - 7;
  assertEquals(utils.get_timestamp(), timestamp);
});

describe("check_auth", () => {
  let stored_token: any;

  beforeAll(async () => {
    stored_token = get_option("auth").has_token()
      ? await get_option("auth").get_token()
      : null;
  });

  afterAll(() => {
    get_option("auth").token = stored_token;
  });

  it("should throw error if not logged in", () => {
    get_option("auth").token = null;
    assertRejects(() => utils.check_auth());
  });

  it("should not throw error if logged in", () => {
    get_option("auth").token = { dummy: "token" } as any;
    utils.check_auth();
  });
});
