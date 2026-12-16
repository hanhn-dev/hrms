// @vitest-environment jsdom
import {
  assertStep,
  clickTarget,
  resolveTarget,
  waitForStep,
  __test__,
} from "./actions";

describe("looksLikeCssSelector", () => {
  it("detects common selectors (positive)", () => {
    expect(__test__.looksLikeCssSelector("#save")).toBe(true);
    expect(__test__.looksLikeCssSelector(".toast")).toBe(true);
    expect(__test__.looksLikeCssSelector("[data-testid=x]")).toBe(true);
    expect(__test__.looksLikeCssSelector("button.primary")).toBe(true);
  });

  it("treats plain button labels as text (negative)", () => {
    expect(__test__.looksLikeCssSelector("Save")).toBe(false);
    expect(__test__.looksLikeCssSelector("Submit form")).toBe(false);
    expect(__test__.looksLikeCssSelector("button")).toBe(false);
  });
});

describe("resolveTarget / clickTarget", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("finds by CSS selector and by button text (positive)", () => {
    document.body.innerHTML = `
      <button id="save-btn">Save</button>
      <a href="#">Cancel</a>
    `;
    expect(resolveTarget("#save-btn")?.id).toBe("save-btn");
    expect(resolveTarget("Cancel")?.tagName).toBe("A");
  });

  it("returns null when missing (negative)", () => {
    document.body.innerHTML = `<button>Other</button>`;
    expect(resolveTarget("Save")).toBeNull();
  });

  it("clicks a matching button (positive)", async () => {
    document.body.innerHTML = `<button id="go">Go</button>`;
    const btn = document.getElementById("go")!;
    let clicked = false;
    btn.addEventListener("click", () => {
      clicked = true;
    });
    await clickTarget("Go");
    expect(clicked).toBe(true);
  });

  it("throws when click target is missing (negative)", async () => {
    await expect(clickTarget("Nope")).rejects.toThrow(/not found/i);
  });
});

describe("waitForStep / assertStep", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("waits a fixed duration (positive)", async () => {
    const started = Date.now();
    await waitForStep({ value: "30" });
    expect(Date.now() - started).toBeGreaterThanOrEqual(20);
  });

  it("rejects wait with neither duration nor target (negative)", async () => {
    await expect(waitForStep({})).rejects.toThrow(/duration/i);
  });

  it("asserts visible and textContains (positive)", async () => {
    document.body.innerHTML = `<div class="toast">saved successfully</div>`;
    await expect(
      assertStep({
        id: "a1",
        action: "assert",
        target: ".toast",
        assertKind: "visible",
      }),
    ).resolves.toMatch(/Visible/i);
    await expect(
      assertStep({
        id: "a2",
        action: "assert",
        target: ".toast",
        value: "saved",
        assertKind: "textContains",
      }),
    ).resolves.toMatch(/contains/i);
  });

  it("fails valueEquals mismatch (negative)", async () => {
    document.body.innerHTML = `<input id="name" value="Ada" />`;
    await expect(
      assertStep({
        id: "a3",
        action: "assert",
        target: "#name",
        value: "Bob",
        assertKind: "valueEquals",
      }),
    ).rejects.toThrow(/Expected value/i);
  });

  it("times out waiting for a missing selector (edge)", async () => {
    await expect(
      waitForStep({ target: "#never", value: "80" }),
    ).rejects.toThrow(/Timed out/i);
  });
});
