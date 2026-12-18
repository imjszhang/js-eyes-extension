'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(context, file) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'shared', file), 'utf8');
  vm.runInContext(source, context, { filename: file });
}

function documentWorld(title) {
  function KeyboardEvent(type, options) { Object.assign(this, { type }, options); }
  const button = {
    tagName: 'BUTTON', textContent: title, className: 'test', isConnected: true, clicks: 0,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ x: 1, y: 2, width: 30, height: 10 }),
    scrollIntoView() {},
    click() { this.clicks++; },
  };
  const location = { href: 'https://fixture.invalid/' };
  const document = {
    title, location, readyState: 'complete',
    documentElement: { getAttribute: () => null },
    body: {
      innerText: title, querySelectorAll: () => [],
      cloneNode() { return { ...this }; },
    },
    querySelector: () => null,
    querySelectorAll: selector => selector.split(',').includes('button') ? [button] : [],
  };
  const world = vm.createContext({ location, document, KeyboardEvent, URL });
  vm.runInContext('globalThis.window = globalThis', world);
  return { world, button };
}

// Use the actual shared background scripts without CommonJS. Both browser APIs
// transfer source and data only. Calling a supplied function directly here would
// incorrectly preserve its closure and hide missing helpers in the content world.
function fixture(browser) {
  const background = vm.createContext({});
  for (const file of ['page-interact-core', 'page-interact-methods', 'page-extract-core',
    'page-extract-methods', 'network-capture-methods']) load(background, file + '.js');

  const state = { page: documentWorld('first'), loads: 0, calls: 0 };
  async function execute(id, source, file) {
    assert.equal(id, 7);
    const { world } = state.page;
    if (file) {
      assert.equal(file, browser === 'Firefox' ? '/background/page-interact-core.js' : 'background/page-interact-core.js');
      state.loads++;
      await Promise.resolve();
      load(world, 'page-interact-core.js');
      state.afterLoad?.();
      return;
    }
    state.calls++;
    const result = await vm.runInContext(source, world);
    return structuredClone(result);
  }
  const api = browser === 'Firefox' ? {
    tabs: {
      async executeScript(id, options) {
        return [await execute(id, options.code, options.file)];
      },
    },
  } : {
    scripting: {
      async executeScript({ target, files, func, args }) {
        const code = func && `(${func.toString()})(...${JSON.stringify(args)})`;
        const result = await execute(target.tabId, code, files?.[0]);
        return [state.failReply ? { error: { message: 'Lost reply' } } : { result }];
      },
    },
  };
  const methods = background.JSEyesPageInteractMethods.createMethods(api);
  const core = background.JSEyesPageInteractCore;
  const run = (fn, ...args) => methods._runPageInteract('7', fn, args);
  return { background, core, state, run };
}

for (const browser of ['Firefox', 'Chrome']) {
  describe(`${browser} isolated page operations`, () => {
    it('shares one injected core and live refs until navigation', async () => {
      const { core, state, run } = fixture(browser);
      const first = await run(core.collectPageState, 10, true);
      assert.equal(first.elements[0].name, 'first');
      const ref = first.elements[0].ref;
      const waited = await run(core.waitForInPage, '', 100, true, 'ref', '', ref);
      assert.equal(waited.found, true);
      assert.equal((await run(core.clickInPage, '', '', 0, ref)).success, true);
      assert.equal(state.page.button.clicks, 1);
      const events = [];
      state.page.button.dispatchEvent = event => events.push([event.type, event.key]);
      await run(core.sendKeysInPage, 'Enter', ref);
      assert.deepEqual(events, [['keydown', 'Enter'], ['keyup', 'Enter']]);
      assert.equal(state.loads, 1);

      state.page = documentWorld('second');
      assert.equal((await run(core.clickInPage, '', '', 0, ref)).code, 'REF_STALE');
      assert.equal(state.page.button.clicks, 0);
      const next = await run(core.collectPageState, 10, true);
      assert.equal(next.elements[0].name, 'second');
      assert.equal(state.loads, 2);
    });

    it('coalesces concurrent installation without losing a request', async () => {
      const { core, state, run } = fixture(browser);
      const [info, page] = await Promise.all([
        run(core.getPageInfoInPage), run(core.collectPageState, 1, true),
      ]);
      assert.equal(info.title, 'first');
      assert.equal(page.elements.length, 1);
      assert.equal(state.loads, 1);
    });

    it('stops on navigation during injection and allows a later explicit call', async () => {
      const { core, state, run } = fixture(browser);
      state.afterLoad = () => { state.page = documentWorld('replacement'); };
      await assert.rejects(run(core.clickInPage, 'button'), /context changed/i);
      assert.equal(state.loads, 1);
      assert.equal(state.page.button.clicks, 0);
      delete state.afterLoad;
      assert.equal((await run(core.getPageInfoInPage)).title, 'replacement');
      assert.equal(state.loads, 2);
    });

    it('does not repeat a click when the result is lost', async () => {
      const { core, state, run } = fixture(browser);
      const page = await run(core.collectPageState, 1, true);
      const before = state.calls;
      if (browser === 'Chrome') state.failReply = true;
      else state.page.button.click = function () { this.clicks++; throw new Error('Lost reply'); };
      await assert.rejects(run(core.clickInPage, '', '', 0, page.elements[0].ref), /Lost reply/);
      assert.equal(state.page.button.clicks, 1);
      assert.equal(state.calls, before + 1);
      assert.equal(state.loads, 1);
    });

    it('rejects impostors before any injection, even with matching names', async () => {
      const { state, run } = fixture(browser);
      for (const fn of [function collectPageState() {}, function extractPageContent() {},
        function samplePage() {}, Object.prototype.toString, undefined]) {
        await assert.rejects(run(fn), /Unknown page operation/);
      }
      assert.equal(state.calls, 0);
      assert.equal(state.loads, 0);
    });

    it('continues to support the built-in extractor and capture sampler', async () => {
      const { background, run } = fixture(browser);
      const article = await run(background.JSEyesPageExtract.extractPageContent, { format: 'text' });
      assert.equal(article.content, 'first');
      const sample = await run(background.JSEyesNetworkCaptureMethods.samplePage,
        [{ name: 'submit', selector: 'button', properties: ['className'] }]);
      assert.equal(sample.values.submit[0].properties.className, 'test');
    });
  });
}
