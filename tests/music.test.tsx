import "./dom-setup";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import MusicButton from "../src/components/ui/music-button";

let blocked = false;
const players: FakeAudio[] = [];
class FakeAudio extends window.EventTarget {
  paused = true;
  constructor() { super(); players.push(this); }
  async play() {
    if (blocked) throw new Error("NotAllowedError");
    this.paused = false;
    this.dispatchEvent(new window.Event("play"));
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new window.Event("pause"));
  }
}
Object.defineProperty(globalThis, "Audio", { value: FakeAudio });

beforeEach(() => { blocked = false; });
afterEach(async () => {
  cleanup();
  window.localStorage.clear();
  await new Promise((resolve) => setTimeout(resolve, 5)); // let the unmount pause run
});

test("music starts on arrival and the same player survives a page change", async () => {
  const intro = render(<MusicButton />);
  await screen.findByRole("button", { name: "배경음악 끄기" });
  intro.unmount();
  render(<MusicButton />);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(screen.getByRole("button", { name: "배경음악 끄기" }));
  assert.equal(players.length, 1);
});

test("blocked autoplay starts on the first click", async () => {
  blocked = true;
  render(<MusicButton />);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(screen.getByRole("button", { name: "배경음악 켜기" }));
  blocked = false;
  fireEvent.pointerDown(document.body);
  await screen.findByRole("button", { name: "배경음악 끄기" });
});

test("pressing the button while blocked turns music on, and switching it off is remembered", async () => {
  blocked = true;
  const first = render(<MusicButton />);
  await new Promise((resolve) => setTimeout(resolve, 5));
  blocked = false;
  const button = screen.getByRole("button");
  fireEvent.pointerDown(button);
  fireEvent.pointerUp(button);
  fireEvent.click(button);
  await screen.findByRole("button", { name: "배경음악 끄기" });
  fireEvent.click(button);
  await waitFor(() => assert.ok(screen.getByRole("button", { name: "배경음악 켜기" })));
  first.unmount();
  render(<MusicButton />);
  fireEvent.pointerDown(document.body);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(screen.getByRole("button", { name: "배경음악 켜기" }));
});
