"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadApp() {
  const nodes = new Map();
  function node() {
    return {
      style: {}, dataset: {}, classList: { add() {} },
      setAttribute() {}, append() {}, replaceChildren() {}, addEventListener() {},
      contains() { return false; }, querySelector() { return null; },
      querySelectorAll() { return []; }
    };
  }
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, node());
      return nodes.get(id);
    },
    createElement: node,
    querySelector: node,
    addEventListener() {}
  };
  const storage = new Map();
  const context = vm.createContext({
    document,
    window: { confirm: () => true },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    console
  });
  const source = file => fs.readFileSync(path.join(__dirname, file), "utf8");
  vm.runInContext(source("words.js"), context);
  vm.runInContext(source("extra-games.js"), context);
  vm.runInContext(`${source("app.js")}
    globalThis.hooks = {
      BANK, fits, newConnectLevel, validConnect, migrateLegacy, restartConnect,
      newSearchLevel, validSearch, lineBetween, newLadderLevel, validLadder,
      ladderPath, oneLetterApart, addNewGames, getState: () => state
    };`, context);
  return context.hooks;
}

test("random levels have varied, solvable targets and at least one bonus", () => {
  const app = loadApp();
  assert.ok(app.BANK.length > 1200);
  const seeds = new Set();
  let previous = "";
  for (let i = 0; i < 100; i++) {
    const level = app.newConnectLevel(i, previous);
    assert.ok(app.validConnect(level));
    assert.equal(level.targets.length, 4);
    assert.ok(new Set(level.targets.map(word => word.length)).size >= 3);
    assert.ok(app.BANK.some(word => app.fits(word, level.seed) && !level.targets.includes(word)));
    assert.notEqual([...level.seed].sort().join(""), [...previous].sort().join(""));
    seeds.add(level.seed);
    previous = level.seed;
  }
  assert.ok(seeds.size > 10);
});

test("legacy progress keeps the unfinished word, other activity, and stats", () => {
  const app = loadApp();
  const legacy = {
    version: 1, mode: "connect",
    sessions: {
      connect: { level: 2, word: 2, picks: [0], complete: false },
      missing: { level: 1, word: 0, picks: [0], complete: false }
    },
    completed: ["connect:0"], learned: ["BEE"], correct: 4, hints: 2
  };
  const migrated = app.migrateLegacy(legacy);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.sessions.connect.seed, "PLANET");
  assert.deepEqual([...migrated.sessions.connect.picks], [0]);
  assert.deepEqual([...migrated.sessions.missing.picks], [0]);
  assert.equal(migrated.correct, 4);
  assert.equal(migrated.hints, 2);
  legacy.sessions.connect = { level: 0, word: 0, picks: [], complete: false };
  const firstWord = app.migrateLegacy(legacy);
  assert.deepEqual([...firstWord.sessions.connect.legacyRemaining], ["LEAF", "RAIN"]);
});

test("restarting changes the letters and keeps lifetime stats", () => {
  const app = loadApp();
  const state = app.getState();
  const before = state.sessions.connect;
  before.found.push(before.targets[0]);
  before.revealed[1] = 1;
  state.correct = 1;
  state.hints = 1;
  app.restartConnect();
  const after = state.sessions.connect;
  assert.notEqual([...after.seed].sort().join(""), [...before.seed].sort().join(""));
  assert.equal(after.level, before.level);
  assert.equal(after.found.length, 0);
  assert.ok(after.revealed.every(count => count === 0));
  assert.equal(state.correct, 1);
  assert.equal(state.hints, 1);
});

test("word searches place every target on a valid straight line", () => {
  const app = loadApp();
  for (let i = 0; i < 30; i++) {
    const level = app.newSearchLevel(i);
    assert.ok(app.validSearch(level));
    for (const { word, cells } of level.placements) {
      assert.equal(cells.map(cell => level.grid[cell]).join(""), word);
      assert.equal(app.lineBetween(cells[0], cells[cells.length - 1]).join(","), cells.join(","));
    }
    level.grid = level.grid.slice(0, -1);
    assert.equal(app.validSearch(level), false);
  }
  assert.equal(app.lineBetween(0, 9).length, 0);
});

test("word ladders have valid routes and reject invalid steps", () => {
  const app = loadApp();
  for (let i = 0; i < 30; i++) {
    const level = app.newLadderLevel(i);
    const route = app.ladderPath(level.path[0], level.goal);
    assert.ok(app.validLadder(level));
    assert.ok(route.length >= 4 && route.length <= 6);
    assert.ok(route.slice(1).every((word, index) => app.oneLetterApart(route[index], word)));
    level.path.push(level.path[0]);
    assert.equal(app.validLadder(level), false);
  }
});

test("upgrading existing saves adds games without replacing progress", () => {
  const app = loadApp();
  const current = app.getState();
  const old = {
    version: 2, mode: "connect",
    sessions: { connect: current.sessions.connect, missing: current.sessions.missing },
    completed: ["connect:0"], learned: ["BEE"], correct: 7, hints: 3
  };
  const upgraded = app.addNewGames(old);
  assert.equal(upgraded.version, 3);
  assert.equal(upgraded.sessions.connect.seed, old.sessions.connect.seed);
  assert.equal(upgraded.correct, 7);
  assert.equal(upgraded.hints, 3);
  assert.ok(app.validSearch(upgraded.sessions.search));
  assert.ok(app.validLadder(upgraded.sessions.ladder));
});
