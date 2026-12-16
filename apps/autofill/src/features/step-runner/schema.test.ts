import {
  createEmptyStep,
  createEmptyTestCase,
  parseTestCase,
  parseTestCases,
  testCaseSchema,
  testStepSchema,
} from "./schema";

describe("testStepSchema", () => {
  it("accepts a minimal click step (positive)", () => {
    const parsed = testStepSchema.safeParse({
      id: "s1",
      action: "click",
      target: "Save",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects unknown actions (negative)", () => {
    const parsed = testStepSchema.safeParse({
      id: "s1",
      action: "hover",
    });
    expect(parsed.success).toBe(false);
  });

  it("allows optional assertKind (edge)", () => {
    const parsed = testStepSchema.safeParse({
      id: "s1",
      action: "assert",
      target: ".toast",
      value: "ok",
      assertKind: "textContains",
    });
    expect(parsed.success).toBe(true);
  });
});

describe("parseTestCases", () => {
  it("returns valid cases (positive)", () => {
    const cases = parseTestCases([
      {
        id: "c1",
        name: "Login",
        steps: [{ id: "s1", action: "fill" }],
        updatedAt: 1,
      },
    ]);
    expect(cases).toHaveLength(1);
    expect(cases[0]?.name).toBe("Login");
  });

  it("returns empty for invalid input (negative)", () => {
    expect(parseTestCases(null)).toEqual([]);
    expect(parseTestCases({ id: "x" })).toEqual([]);
  });

  it("keeps valid entries and drops malformed ones (edge)", () => {
    const cases = parseTestCases([
      { id: "bad" },
      {
        id: "c1",
        name: "Ok",
        steps: [],
        updatedAt: 2,
      },
    ]);
    expect(cases).toHaveLength(1);
    expect(cases[0]?.id).toBe("c1");
  });
});

describe("parseTestCase / factories", () => {
  it("parses a full case (positive)", () => {
    const created = createEmptyTestCase("Demo");
    expect(parseTestCase(created)?.name).toBe("Demo");
    expect(testCaseSchema.safeParse(created).success).toBe(true);
  });

  it("rejects empty name (negative)", () => {
    expect(
      parseTestCase({
        id: "c1",
        name: "",
        steps: [],
        updatedAt: 1,
      }),
    ).toBeNull();
  });

  it("createEmptyStep defaults to click (edge)", () => {
    expect(createEmptyStep().action).toBe("click");
    expect(createEmptyStep("wait").action).toBe("wait");
  });
});
