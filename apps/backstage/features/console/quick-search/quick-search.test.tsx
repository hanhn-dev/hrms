// @vitest-environment jsdom
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
}));

import { ConsoleQuickSearch } from "./quick-search.tsx";

describe("ConsoleQuickSearch", () => {
  it("renders the Console search box", () => {
    const html = renderToStaticMarkup(createElement(ConsoleQuickSearch));
    assert.match(html, /Search Console/);
    assert.match(html, /Search employees, employers, workflows/);
    assert.match(html, /Ctrl\+K/);

    const compactHtml = renderToStaticMarkup(
      createElement(ConsoleQuickSearch, { compact: true, employerId: 10 }),
    );
    assert.match(compactHtml, /Search Console \(Ctrl\+K\)/);
  });
});
