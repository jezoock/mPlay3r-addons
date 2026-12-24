/** The little of the DOM that the settings of the addons use. */
export class FakeNode {
  parent: FakeNode | null = null;
  children: FakeNode[] = [];
  text = '';
  type = '';
  value = '';
  checked = false;
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  private listeners = new Map<string, Array<(event: unknown) => unknown>>();

  readonly tagName: string;
  private readonly page: FakePage;

  constructor(tagName: string, page: FakePage) {
    this.tagName = tagName;
    this.page = page;
  }

  get textContent(): string {
    return this.text + this.children.map(child => child.textContent).join('');
  }

  set textContent(text: string) {
    this.replaceChildren();
    this.text = text;
  }

  set innerHTML(html: string) {
    this.textContent = html;
  }

  append(...nodes: Array<FakeNode | string>): void {
    for (const node of nodes) {
      const child = typeof node === 'string' ? Object.assign(new FakeNode('#text', this.page), { text: node }) : node;
      child.remove();
      child.parent = this;
      this.children.push(child);
    }
  }

  prepend(...nodes: FakeNode[]): void {
    const others = [...this.children];
    this.append(...nodes, ...others);
  }

  remove(): void {
    if (this.parent) {
      this.parent.children = this.parent.children.filter(child => child !== this);
      this.parent = null;
    }
    if (this.page.activeElement && this.contains(this.page.activeElement)) {
      this.page.activeElement = null;
    }
  }

  replaceChildren(...nodes: FakeNode[]): void {
    this.children.slice().forEach(child => child.remove());
    this.append(...nodes);
  }

  contains(node: FakeNode | null): boolean {
    return node === this || this.children.some(child => child.contains(node));
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  querySelectorAll(selector: string): FakeNode[] {
    const tags = selector.split(',').map(tag => tag.trim());
    return this.children.flatMap(child => [...(tags.includes(child.tagName) ? [child] : []), ...child.querySelectorAll(selector)]);
  }

  focus(): void {
    this.page.activeElement = this;
  }

  addEventListener(type: string, listener: (event: unknown) => unknown): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  /** Runs the listeners, then waits for what they started. */
  async fire(type: string): Promise<void> {
    await Promise.all((this.listeners.get(type) ?? []).map(listener => listener({ preventDefault: () => undefined, target: this })));
    await new Promise(done => setTimeout(done, 5));
  }

  async fill(value: string): Promise<void> {
    this.value = value;
    await this.fire('input');
  }

  button(label: string): FakeNode {
    const found = this.querySelectorAll('button').find(button => button.textContent === label);
    if (!found) {
      throw new Error(`No "${label}" button in: ${this.textContent}`);
    }
    return found;
  }
}

/** A page with a player, whose `toggleSettings()` only exists with a Settings window. */
export class FakePage {
  activeElement: FakeNode | null = null;
  readonly opened: unknown[] = [];

  private readonly hasSettings: boolean;

  constructor(hasSettings: boolean) {
    this.hasSettings = hasSettings;
  }

  createElement(tag: string): FakeNode {
    return new FakeNode(tag, this);
  }

  querySelector(): unknown {
    return this.hasSettings ? { toggleSettings: async (tab?: string) => void this.opened.push(tab) } : {};
  }
}

/** Runs `run` with this page as `document`. */
export async function withPage(hasSettings: boolean, run: (page: FakePage) => Promise<void>): Promise<void> {
  const globals = globalThis as { document?: unknown };
  const before = Object.getOwnPropertyDescriptor(globals, 'document');
  const page = new FakePage(hasSettings);
  Object.defineProperty(globals, 'document', { value: page, configurable: true });
  try {
    await run(page);
  } finally {
    if (before) {
      Object.defineProperty(globals, 'document', before);
    } else {
      delete globals.document;
    }
  }
}
