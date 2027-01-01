/**
 * 仅供 timeline-years 单元测试挂载 YearControl。必须作为该测试文件的第一个 import，
 * 这样 react-dom 在加载时才能探测到 document / input 事件。不是新的测试运行器。
 */
export class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  propagationStopped = false;
  immediatePropagationStopped = false;
  target: MiniElement | MiniNode | null = null;
  currentTarget: MiniElement | MiniNode | null = null;
  key?: string;
  isComposing?: boolean;
  keyCode?: number;
  constructor(
    type: string,
    init: {
      bubbles?: boolean;
      cancelable?: boolean;
      key?: string;
      isComposing?: boolean;
      keyCode?: number;
    } = {},
  ) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.cancelable = init.cancelable ?? false;
    this.key = init.key;
    this.isComposing = init.isComposing;
    this.keyCode = init.keyCode;
  }
  preventDefault() {
    this.defaultPrevented = true;
  }
  stopPropagation() {
    this.propagationStopped = true;
  }
  stopImmediatePropagation() {
    this.propagationStopped = true;
    this.immediatePropagationStopped = true;
  }
}

export class MiniNode {
  nodeType = 1;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  ownerDocument: MiniDocument | null = null;
  nodeName = '';
  textContent = '';
  /** React 更新文本节点时写 firstChild.nodeValue；与 textContent 保持同步。 */
  get nodeValue(): string {
    return this.textContent;
  }
  set nodeValue(next: string) {
    this.textContent = String(next);
  }
  listeners = new Map<string, Set<(event: MiniEvent) => void>>();
  addEventListener(type: string, fn: (event: MiniEvent) => void) {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, fn: (event: MiniEvent) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(event: MiniEvent) {
    event.target ??= this;
    event.currentTarget = this;
    (event as MiniEvent & { composedPath?: () => MiniNode[] }).composedPath = function composedPath(
      this: MiniEvent,
    ) {
      const path: MiniNode[] = [];
      const start = this.target;
      for (let node: MiniNode | null = start; node; node = node.parentNode) {
        path.push(node);
      }
      return path;
    };
    for (const fn of this.listeners.get(event.type) ?? []) fn(event);
    if (event.bubbles && this.parentNode) this.parentNode.dispatchEvent(event);
    return true;
  }
  appendChild(child: MiniNode) {
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  removeChild(child: MiniNode) {
    this.childNodes = this.childNodes.filter((item) => item !== child);
    child.parentNode = null;
    return child;
  }
  insertBefore(child: MiniNode, ref: MiniNode | null) {
    if (!ref) return this.appendChild(child);
    const index = this.childNodes.indexOf(ref);
    this.childNodes.splice(index, 0, child);
    child.parentNode = this;
    return child;
  }
  contains(other: unknown): boolean {
    if (!(other instanceof MiniNode)) return false;
    for (let cur: MiniNode | null = other; cur; cur = cur.parentNode) {
      if (cur === this) return true;
    }
    return false;
  }
}

class MiniText extends MiniNode {
  nodeType = 3;
  constructor(text: string) {
    super();
    this.textContent = text;
    this.nodeName = '#text';
  }
}

export class MiniElement extends MiniNode {
  nodeType = 1;
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  disabled = false;
  checked = false;
  tagName: string;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  private rawValue = '';
  type = '';
  inputMode = '';
  min = '';
  max = '';
  step = '';
  constructor(name: string) {
    super();
    this.tagName = name.toUpperCase();
    this.nodeName = this.tagName;
    if (name.toLowerCase() === 'input') this.type = 'text';
  }
  get value() {
    return this.rawValue;
  }
  set value(next: string) {
    this.rawValue = String(next);
    this.attrs.value = this.rawValue;
  }
  setAttribute(name: string, value: string) {
    const key = String(name);
    this.attrs[key] = String(value);
    if (key === 'value') this.rawValue = String(value);
    if (key === 'disabled') this.disabled = true;
    if (key === 'type') this.type = String(value);
    if (key === 'inputMode' || key === 'inputmode') this.inputMode = String(value);
    if (key === 'min') this.min = String(value);
    if (key === 'max') this.max = String(value);
    if (key === 'step') this.step = String(value);
    if (key.startsWith('on') && typeof (this as Record<string, unknown>)[key] !== 'function') {
      (this as Record<string, unknown>)[key] = function onEvent() {};
    }
  }
  getAttribute(name: string) {
    return this.attrs[name] ?? null;
  }
  getAttributeNames() {
    return Object.keys(this.attrs);
  }
  hasAttribute(name: string) {
    return Object.prototype.hasOwnProperty.call(this.attrs, name);
  }
  removeAttribute(name: string) {
    delete this.attrs[name];
    if (name === 'disabled') this.disabled = false;
  }
  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
    this.dispatchEvent(new MiniEvent('focus'));
    this.dispatchEvent(new MiniEvent('focusin', { bubbles: true }));
  }
  blur() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this.ownerDocument.body;
    this.dispatchEvent(new MiniEvent('blur'));
    this.dispatchEvent(new MiniEvent('focusout', { bubbles: true }));
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent(new MiniEvent('click', { bubbles: true }));
  }
  /** <select> 的 options（HTMLOptionsCollection 近似），供含下拉框的面板挂载测试。 */
  get options(): MiniElement[] {
    const out: MiniElement[] = [];
    const walk = (node: MiniNode) => {
      for (const child of node.childNodes) {
        if (child instanceof MiniElement) {
          if (child.tagName === 'OPTION') out.push(child);
          else walk(child);
        }
      }
    };
    walk(this);
    return out;
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }
  get nextSibling() {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[index + 1] ?? null;
  }
  get previousSibling() {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return this.parentNode.childNodes[index - 1] ?? null;
  }
  get isConnected(): boolean {
    if (!this.ownerDocument) return false;
    return this.ownerDocument.documentElement.contains(this);
  }
  querySelectorAll(): MiniElement[] {
    const out: MiniElement[] = [];
    const walk = (node: MiniNode) => {
      for (const child of node.childNodes) {
        if (child instanceof MiniElement) {
          const tag = child.tagName;
          const focusable =
            ((tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') &&
              !child.disabled) ||
            child.hasAttribute('href') ||
            (child.hasAttribute('tabindex') && child.getAttribute('tabindex') !== '-1');
          if (focusable) out.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(): MiniElement | null {
    return this.querySelectorAll()[0] ?? null;
  }
}

class MiniDocument extends MiniNode {
  nodeType = 9;
  nodeName = '#document';
  documentElement: MiniElement;
  body: MiniElement;
  defaultView: MiniWindow;
  activeElement: MiniElement | null = null;
  oninput = function oninput() {};
  onchange = function onchange() {};
  onkeydown = function onkeydown() {};
  onkeyup = function onkeyup() {};
  onblur = function onblur() {};
  onfocus = function onfocus() {};
  onclick = function onclick() {};
  constructor() {
    super();
    this.defaultView = new MiniWindow(this);
    this.documentElement = this.createElement('html');
    this.body = this.createElement('body');
    this.documentElement.appendChild(this.body);
    this.activeElement = this.body;
    this.ownerDocument = this;
  }
  createElement(name: string) {
    const element = new MiniElement(name);
    element.ownerDocument = this;
    return element;
  }
  createElementNS(_ns: string, name: string) {
    return this.createElement(name);
  }
  createTextNode(text: string) {
    const node = new MiniText(text);
    node.ownerDocument = this;
    return node;
  }
  createComment(text: string) {
    const node = new MiniText(text);
    node.nodeType = 8;
    node.nodeName = '#comment';
    node.ownerDocument = this;
    return node;
  }
  createDocumentFragment() {
    return this.createElement('fragment');
  }
  getElementById() {
    return null;
  }
  getSelection() {
    return this.defaultView.getSelection();
  }
}

class MiniWindow {
  document: MiniDocument;
  HTMLIFrameElement = function HTMLIFrameElement() {};
  HTMLElement = MiniElement;
  HTMLInputElement = MiniElement;
  HTMLTextAreaElement = MiniElement;
  Element = MiniElement;
  Node = MiniNode;
  Text = MiniText;
  Document = MiniDocument;
  Event = MiniEvent;
  KeyboardEvent = MiniEvent;
  MouseEvent = MiniEvent;
  PointerEvent = MiniEvent;
  navigator = { userAgent: 'node' };
  captureListeners = new Map<string, Set<(event: MiniEvent) => void>>();
  listeners = new Map<string, Set<(event: MiniEvent) => void>>();
  constructor(document: MiniDocument) {
    this.document = document;
  }
  addEventListener(
    type: string,
    fn: (event: MiniEvent) => void,
    options?: boolean | AddEventListenerOptions,
  ) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const map = capture ? this.captureListeners : this.listeners;
    const set = map.get(type) ?? new Set();
    set.add(fn);
    map.set(type, set);
  }
  removeEventListener(
    type: string,
    fn: (event: MiniEvent) => void,
    options?: boolean | EventListenerOptions,
  ) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const map = capture ? this.captureListeners : this.listeners;
    map.get(type)?.delete(fn);
  }
  dispatchEvent(event: MiniEvent) {
    for (const fn of [...(this.captureListeners.get(event.type) ?? [])]) {
      if (event.immediatePropagationStopped) return true;
      fn(event);
    }
    if (event.immediatePropagationStopped || event.propagationStopped) return true;
    for (const fn of [...(this.listeners.get(event.type) ?? [])]) {
      if (event.immediatePropagationStopped) return true;
      fn(event);
    }
    return true;
  }
  setTimeout(fn: () => void, ms?: number) {
    return globalThis.setTimeout(fn, ms);
  }
  clearTimeout(id: ReturnType<typeof setTimeout>) {
    globalThis.clearTimeout(id);
  }
  getSelection() {
    return {
      rangeCount: 0,
      anchorNode: null,
      focusNode: null,
      removeAllRanges() {},
      addRange() {},
      getRangeAt(): {
        startOffset: number;
        endOffset: number;
        startContainer: null;
        endContainer: null;
        toString(): string;
      } {
        return {
          startOffset: 0,
          endOffset: 0,
          startContainer: null,
          endContainer: null,
          toString() {
            return '';
          },
        };
      },
      toString() {
        return '';
      },
    };
  }
}

function assign(key: string, value: unknown) {
  try {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  } catch {
    try {
      (globalThis as Record<string, unknown>)[key] = value;
    } catch {
      /* Node 可能已有只读全局，YearControl 不依赖它们 */
    }
  }
}

const document = new MiniDocument();
const window = document.defaultView;
assign('window', window);
assign('document', document);
assign('HTMLElement', MiniElement);
assign('HTMLInputElement', MiniElement);
assign('HTMLTextAreaElement', MiniElement);
assign('Element', MiniElement);
assign('Node', MiniNode);
assign('Text', MiniText);
assign('Document', MiniDocument);
assign('DocumentFragment', MiniElement);
assign('SVGElement', MiniElement);
assign('Event', MiniEvent);
assign('KeyboardEvent', MiniEvent);
assign('MouseEvent', MiniEvent);
assign('PointerEvent', MiniEvent);
assign('IS_REACT_ACT_ENVIRONMENT', true);

export const miniDocument = document;
export const miniWindow = window;

export function queryByTestId(root: MiniNode, testId: string): MiniElement | null {
  const walk = (node: MiniNode): MiniElement | null => {
    if (node instanceof MiniElement && node.getAttribute('data-testid') === testId) return node;
    for (const child of node.childNodes) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };
  return walk(root);
}

export function findByTestId(root: MiniNode, testId: string): MiniElement {
  const found = queryByTestId(root, testId);
  if (!found) throw new Error(`missing data-testid=${testId}`);
  return found;
}

export function findByAriaLabel(root: MiniNode, label: string): MiniElement {
  const walk = (node: MiniNode): MiniElement | null => {
    if (node instanceof MiniElement && node.getAttribute('aria-label') === label) return node;
    for (const child of node.childNodes) {
      const hit = walk(child);
      if (hit) return hit;
    }
    return null;
  };
  const found = walk(root);
  if (!found) throw new Error(`missing aria-label=${label}`);
  return found;
}

/** 绕过 React 装在实例上的 value tracker，否则赋值会被当成已追踪的当前值，onChange 不会触发。 */
export function setNativeValue(element: MiniElement, next: string) {
  const setter = Object.getOwnPropertyDescriptor(MiniElement.prototype, 'value')?.set;
  if (!setter) throw new Error('MiniElement.value setter missing');
  setter.call(element, next);
}
