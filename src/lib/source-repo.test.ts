import { describe, expect, it } from "bun:test";
import { sourceRepo } from "./source-repo";

describe("the source repository link", () => {
  it("defaults to devstationlabs/dev-shipyard", () => {
    expect(sourceRepo(undefined)).toBe("devstationlabs/dev-shipyard");
    expect(sourceRepo("")).toBe("devstationlabs/dev-shipyard");
  });

  it("takes an owner/name from the setting", () => {
    expect(sourceRepo("QIBlockchain/dev-shipyard")).toBe("QIBlockchain/dev-shipyard");
    expect(sourceRepo("  QIBlockchain/dev-shipyard ")).toBe("QIBlockchain/dev-shipyard");
  });

  it("ignores a value that is not a plain owner/name", () => {
    expect(sourceRepo("https://evil.example/x")).toBe("devstationlabs/dev-shipyard");
    expect(sourceRepo("a/b/c")).toBe("devstationlabs/dev-shipyard");
    expect(sourceRepo("javascript:alert(1)")).toBe("devstationlabs/dev-shipyard");
  });
});
