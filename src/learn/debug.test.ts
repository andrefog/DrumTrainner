import { describe, expect, it } from "vitest";
import { mountLearnDebug } from "./debug";
import { MemoryStorage } from "./storage";

describe("learn debug entry", () => {
  it("stays off without the query and lists Liz's open lesson when asked", () => {
    const quiet = fakeDocument("");
    mountLearnDebug(quiet.doc, new MemoryStorage());
    expect(quiet.body.children).toHaveLength(0);

    const storage = new MemoryStorage();
    const shown = fakeDocument("?aprender=1");
    mountLearnDebug(shown.doc, storage);
    mountLearnDebug(shown.doc, storage);
    expect(shown.body.children).toHaveLength(1);
    const text = shown.body.children[0]?.textContent ?? "";
    expect(text).toContain("Modo Aprender");
    expect(text).toContain("Liz");
    expect(text).toContain("1 lição aberta");
    expect(text).toContain("Sequência de caixa");
  });
});

type FakeNode = {
  id: string;
  style: { cssText: string };
  textContent: string;
  type: string;
  children: FakeNode[];
  append: (...kids: FakeNode[]) => void;
  remove: () => void;
  addEventListener: () => void;
};

function fakeDocument(search: string) {
  const body = fakeNode("body");
  const doc = {
    defaultView: { location: { search } },
    body,
    getElementById(id: string) {
      return body.children.find((child) => child.id === id) ?? null;
    },
    createElement() {
      return fakeNode("el");
    },
  };
  return { doc: doc as unknown as Document, body };
}

function fakeNode(id: string): FakeNode {
  const el: FakeNode = {
    id,
    style: { cssText: "" },
    textContent: "",
    type: "",
    children: [],
    append(...kids) {
      for (const kid of kids) {
        el.children.push(kid);
        el.textContent += kid.textContent;
      }
    },
    remove() {},
    addEventListener() {},
  };
  return el;
}
