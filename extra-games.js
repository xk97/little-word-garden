"use strict";

const SEARCH_SIZE = 8;
let ladderGraph;

function lineBetween(first, last) {
  const row = Math.floor(first / SEARCH_SIZE);
  const col = first % SEARCH_SIZE;
  const endRow = Math.floor(last / SEARCH_SIZE);
  const endCol = last % SEARCH_SIZE;
  if (row !== endRow && col !== endCol) return [];
  const step = row === endRow ? (col <= endCol ? 1 : -1) : (row <= endRow ? SEARCH_SIZE : -SEARCH_SIZE);
  const cells = [];
  for (let cell = first; ; cell += step) {
    cells.push(cell);
    if (cell === last) return cells;
  }
}

function newSearchLevel(level) {
  const grid = Array(SEARCH_SIZE * SEARCH_SIZE).fill("");
  const placements = [];
  const candidates = shuffled(BANK.filter(word => word.length >= 3 && word.length <= 5));
  for (const word of candidates) {
    const options = [];
    for (let row = 0; row < SEARCH_SIZE; row++) {
      for (let col = 0; col < SEARCH_SIZE; col++) {
        if (col + word.length <= SEARCH_SIZE) options.push(Array.from({ length: word.length }, (_, i) => row * SEARCH_SIZE + col + i));
        if (row + word.length <= SEARCH_SIZE) options.push(Array.from({ length: word.length }, (_, i) => (row + i) * SEARCH_SIZE + col));
      }
    }
    const cells = shuffled(options).find(option => option.every(cell => !grid[cell]));
    if (!cells) continue;
    cells.forEach((cell, index) => { grid[cell] = word[index]; });
    placements.push({ word, cells });
    if (placements.length === 4) break;
  }
  if (placements.length !== 4) throw new Error("Could not build a word search from the word bank.");
  const fillers = "AAAAAABCDEEEEEFGHIIIIJKLMNNOOOOPRRSSSTTTUVWY";
  for (let i = 0; i < grid.length; i++) {
    if (!grid[i]) grid[i] = fillers[Math.floor(Math.random() * fillers.length)];
  }
  return { level, grid: grid.join(""), placements, found: [], selected: null, hint: null, complete: false };
}

function validSearch(session) {
  const validCells = cells => Array.isArray(cells) && cells.length >= 3 &&
    cells.every(cell => Number.isInteger(cell) && cell >= 0 && cell < SEARCH_SIZE * SEARCH_SIZE) &&
    lineBetween(cells[0], cells[cells.length - 1]).join(",") === cells.join(",");
  const validPlacement = item => item && WORD_SET.has(item.word) && validCells(item.cells) &&
    item.cells.map(cell => session.grid[cell]).join("") === item.word;
  if (!session || !Number.isSafeInteger(session.level) || session.level < 0 ||
      typeof session.grid !== "string" || !/^[A-Z]{64}$/.test(session.grid) ||
      !Array.isArray(session.placements) || session.placements.length !== 4 ||
      !session.placements.every(validPlacement) ||
      new Set(session.placements.map(item => item.word)).size !== session.placements.length ||
      !Array.isArray(session.found) || !session.found.every(validPlacement) ||
      new Set(session.found.map(item => item.word)).size !== session.found.length ||
      !session.found.every(item => session.placements.some(placement => placement.word === item.word)) ||
      !(session.selected === null || (Number.isInteger(session.selected) && session.selected >= 0 && session.selected < 64)) ||
      !(session.hint === null || (typeof session.hint === "string" &&
        session.placements.some(item => item.word === session.hint) &&
        !session.found.some(item => item.word === session.hint))) ||
      typeof session.complete !== "boolean") return false;
  return session.complete === (session.found.length === session.placements.length) &&
    (!session.complete || (session.selected === null && session.hint === null));
}

function getLadderGraph() {
  if (ladderGraph) return ladderGraph;
  const words = BANK.filter(word => word.length === 3);
  const buckets = new Map();
  for (const word of words) {
    for (let i = 0; i < word.length; i++) {
      const key = `${word.slice(0, i)}_${word.slice(i + 1)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(word);
    }
  }
  ladderGraph = new Map(words.map(word => {
    const neighbours = new Set();
    for (let i = 0; i < word.length; i++) {
      const key = `${word.slice(0, i)}_${word.slice(i + 1)}`;
      buckets.get(key).forEach(other => { if (other !== word) neighbours.add(other); });
    }
    return [word, [...neighbours]];
  }));
  return ladderGraph;
}

function ladderRoutes(start) {
  const graph = getLadderGraph();
  const previous = new Map([[start, null]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const next of graph.get(queue[i])) {
      if (!previous.has(next)) {
        previous.set(next, queue[i]);
        queue.push(next);
      }
    }
  }
  return previous;
}

function ladderPath(start, goal) {
  const previous = ladderRoutes(start);
  if (!previous.has(goal)) return null;
  const path = [];
  for (let word = goal; word !== null; word = previous.get(word)) path.push(word);
  return path.reverse();
}

function newLadderLevel(level, previous = null) {
  const graph = getLadderGraph();
  for (const start of shuffled([...graph.keys()])) {
    const routes = ladderRoutes(start);
    const goals = shuffled([...routes.keys()].filter(goal => {
      if (previous && start === previous.path[0] && goal === previous.goal) return false;
      let distance = 0;
      for (let word = goal; routes.get(word) !== null; word = routes.get(word)) distance++;
      return distance >= 3 && distance <= 5;
    }));
    if (goals.length) return { level, path: [start], goal: goals[0], input: "", hint: null, complete: false };
  }
  throw new Error("The word bank does not contain a playable word ladder.");
}

function oneLetterApart(first, second) {
  return first.length === second.length && [...first].filter((letter, i) => letter !== second[i]).length === 1;
}

function validLadder(session) {
  const graph = getLadderGraph();
  if (!session || !Number.isSafeInteger(session.level) || session.level < 0 ||
      !Array.isArray(session.path) || !session.path.length ||
      !session.path.every((word, i) => graph.has(word) && (i === 0 || oneLetterApart(session.path[i - 1], word))) ||
      !graph.has(session.goal) || typeof session.input !== "string" || !/^[A-Z]{0,3}$/.test(session.input) ||
      !(session.hint === null || (graph.has(session.hint) && oneLetterApart(session.path[session.path.length - 1], session.hint))) ||
      typeof session.complete !== "boolean") return false;
  const last = session.path[session.path.length - 1];
  return !!ladderPath(last, session.goal) && session.complete === (last === session.goal) &&
    (!session.complete || (session.input === "" && session.hint === null));
}
