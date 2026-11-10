const Module = require('module');
const { ModuleMocker } = require('jest-mock');

const moduleMocker = new ModuleMocker(globalThis);

const fn = impl => moduleMocker.fn(impl);
const spyOn = (obj, method) => moduleMocker.spyOn(obj, method);

// Puts a fake module in Node's require cache, so require('<that file>') returns it.
// Must run BEFORE the code that requires it is loaded.
function stubModule(resolvedPath, exports) {
  const m = new Module(resolvedPath);
  m.filename = resolvedPath;
  m.loaded = true;
  m.exports = exports;
  require.cache[resolvedPath] = m;
}

module.exports = { fn, spyOn, stubModule };