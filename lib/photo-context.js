const { AsyncLocalStorage } = require('node:async_hooks');
// One database snapshot per request; never a process-wide permission cache.
module.exports = new AsyncLocalStorage();
