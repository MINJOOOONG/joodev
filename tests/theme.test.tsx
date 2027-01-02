import "./dom-setup";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, useTheme } from "../src/components/ui/theme-provider";

afterEach(() => { cleanup(); window.localStorage.clear(); });

function Toggle() {
  const { theme, toggleTheme } = useTheme();
  return <button onClick={toggleTheme}>{theme}</button>;
}

test("dark is the default until a visitor chooses light, and that choice persists", () => {
  // The old key was saved automatically from the OS setting, not by choice.
  window.localStorage.setItem("theme", "light");
  const first = render(<ThemeProvider><Toggle /></ThemeProvider>);
  assert.equal(document.documentElement.dataset.theme, "dark");
  fireEvent.click(screen.getByRole("button", { name: "dark" }));
  assert.equal(document.documentElement.dataset.theme, "light");
  first.unmount();
  render(<ThemeProvider><Toggle /></ThemeProvider>);
  assert.ok(screen.getByRole("button", { name: "light" }));
});
