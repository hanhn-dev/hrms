// @vitest-environment jsdom
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "vitest";
import { BackToMainButton } from "./back-to-main-button.tsx";

describe("BackToMainButton", () => {
  it("links back to the main app home", () => {
    const html = renderToStaticMarkup(createElement(BackToMainButton));
    assert.match(html, /href="\/"/);
    assert.match(html, /Back to main app/);
  });
});
