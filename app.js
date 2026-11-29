"use strict";

const STORAGE_KEY = "little-word-garden-v1";
const BANK = [...new Set(WORDS.filter(word => /^[A-Z]{3,7}$/.test(word)))];
const WORD_SET = new Set(BANK);
const MISSING_LEVELS = [
  [
    { word: "FROG", clue: "A hopping animal that says ribbit." },
    { word: "STAR", clue: "A bright point of light in the night sky." },
    { word: "NEST", clue: "A cozy home made by a bird." }
  ],
  [
    { word: "APPLE", clue: "A crunchy fruit that can be red or green." },
    { word: "SHELL", clue: "A hard covering you might find on a beach." },
    { word: "DREAM", clue: "A story your mind can make while you sleep." }
  ],
  [
    { word: "BREEZE", clue: "A gentle wind." },
    { word: "MEADOW", clue: "A grassy field where wildflowers can grow." },
    { word: "BRIDGE", clue: "A path built over a river or road." }
  ]
];
const LEGACY_CONNECT_LEVELS = [
  ["BEE", "LEAF", "RAIN"],
  ["BLOOM", "CLOUD", "RIVER"],
  ["GARDEN", "FOREST", "PLANET"]
];
const MODES = ["connect", "missing", "search", "ladder"];
const byId = id => document.getElementById(id);
let storageAvailable = true;

function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function fits(word, letters) {
  const remaining = [...letters];
  for (const letter of word) {
    const index = remaining.indexOf(letter);
    if (index === -1) return false;
    remaining.splice(index, 1);
  }
  return true;
}

function newConnectLevel(level, previousSeed = "") {
  const previousLetters = [...previousSeed].sort().join("");
  const seeds = shuffled(BANK.filter(word => word.length >= 5 &&
    [...word].sort().join("") !== previousLetters));
  for (const seed of seeds) {
    const candidates = BANK.filter(word => word !== seed && fits(word, seed));
    const threes = candidates.filter(word => word.length === 3);
    const fours = candidates.filter(word => word.length === 4);
    if (candidates.length < 4 || !threes.length || !fours.length) continue;
    const short = shuffled(threes)[0];
    const medium = shuffled(fours)[0];
    const extra = shuffled(candidates.filter(word => word !== short && word !== medium))[0];
    if (!extra) continue;
    const targets = [short, medium, extra, seed].sort((a, b) => a.length - b.length || a.localeCompare(b));
    return { level, seed, targets, found: [], revealed: targets.map(() => 0), picks: [], complete: false };
  }
  throw new Error("The word bank does not contain enough playable letter sets.");
}

function freshMissing() {
  return { level: 0, word: 0, picks: [], complete: false };
}

function freshState() {
  return {
    version: 3,
    mode: "connect",
    sessions: { connect: newConnectLevel(0), missing: freshMissing(), search: newSearchLevel(0), ladder: newLadderLevel(0) },
    completed: [],
    learned: [],
    correct: 0,
    hints: 0
  };
}

function warnStorage(message) {
  const warning = byId("storage-warning");
  warning.textContent = message;
  warning.hidden = false;
  document.querySelector(".save-note").textContent = "Progress is not being saved in this session.";
}

function missingPositions(word) {
  return [...new Set([1, word.length - 2])];
}

function missingTiles(word) {
  return [...new Set([...missingPositions(word).map(index => word[index]), ..."AEIOURNSTL"])].sort();
}

function validMissing(session) {
  if (!session || !Number.isInteger(session.level) || session.level < 0 || session.level >= MISSING_LEVELS.length ||
      !Number.isInteger(session.word) || session.word < 0 || session.word >= MISSING_LEVELS[session.level].length ||
      !Array.isArray(session.picks) || typeof session.complete !== "boolean") return false;
  const word = MISSING_LEVELS[session.level][session.word].word;
  const tiles = missingTiles(word);
  return session.picks.length <= missingPositions(word).length &&
    session.picks.every(index => Number.isInteger(index) && index >= 0 && index < tiles.length) &&
    (!session.complete || (session.word === MISSING_LEVELS[session.level].length - 1 && session.picks.length === 0));
}

function validConnect(session) {
  if (!session || !Number.isSafeInteger(session.level) || session.level < 0 ||
      typeof session.seed !== "string" || !WORD_SET.has(session.seed) ||
      !Array.isArray(session.targets) || !session.targets.length ||
      !session.targets.every(word => typeof word === "string" && WORD_SET.has(word) && fits(word, session.seed)) ||
      new Set(session.targets).size !== session.targets.length ||
      !Array.isArray(session.found) || new Set(session.found).size !== session.found.length ||
      !session.found.every(word => typeof word === "string" && WORD_SET.has(word) && fits(word, session.seed)) ||
      !Array.isArray(session.revealed) || session.revealed.length !== session.targets.length ||
      !session.revealed.every((count, i) => Number.isInteger(count) && count >= 0 && count <= session.targets[i].length) ||
      !Array.isArray(session.picks) || new Set(session.picks).size !== session.picks.length ||
      !session.picks.every(index => Number.isInteger(index) && index >= 0 && index < session.seed.length) ||
      (session.legacyRemaining !== undefined &&
        (!Array.isArray(session.legacyRemaining) || !session.legacyRemaining.every(word => WORD_SET.has(word)))) ||
      typeof session.complete !== "boolean") return false;
  return session.complete === session.targets.every(word => session.found.includes(word)) &&
    (!session.complete || (session.picks.length === 0 && (!session.legacyRemaining || session.legacyRemaining.length === 0)));
}

function validStats(value) {
  return MODES.includes(value.mode) && Array.isArray(value.completed) &&
    value.completed.every(item => typeof item === "string" && /^(connect|missing|search|ladder):\d+$/.test(item)) &&
    new Set(value.completed).size === value.completed.length &&
    Array.isArray(value.learned) && value.learned.every(word => typeof word === "string" && /^[A-Z]{3,7}$/.test(word)) &&
    new Set(value.learned).size === value.learned.length &&
    Number.isSafeInteger(value.correct) && value.correct >= 0 &&
    Number.isSafeInteger(value.hints) && value.hints >= 0;
}

function validState(value) {
  return value && value.version === 3 && value.sessions && validStats(value) &&
    validConnect(value.sessions.connect) && validMissing(value.sessions.missing) &&
    validSearch(value.sessions.search) && validLadder(value.sessions.ladder);
}

function migrateLegacy(value) {
  if (!value || value.version !== 1 || !value.sessions || !validStats(value) || !validMissing(value.sessions.missing)) {
    throw new Error("Saved progress has an unexpected format.");
  }
  const old = value.sessions.connect;
  if (!old || !Number.isInteger(old.level) || old.level < 0 || old.level >= LEGACY_CONNECT_LEVELS.length ||
      !Number.isInteger(old.word) || old.word < 0 || old.word >= LEGACY_CONNECT_LEVELS[old.level].length ||
      !Array.isArray(old.picks) || typeof old.complete !== "boolean") {
    throw new Error("Saved Connect Letters progress has an unexpected format.");
  }
  const seed = LEGACY_CONNECT_LEVELS[old.level][old.word];
  const connect = {
    level: old.level, seed, targets: [seed], found: old.complete ? [seed] : [],
    revealed: [0], picks: old.picks, complete: old.complete,
    legacyRemaining: old.complete ? [] : LEGACY_CONNECT_LEVELS[old.level].slice(old.word + 1)
  };
  const migrated = { ...value, version: 2, sessions: { connect, missing: value.sessions.missing } };
  if (!validConnect(connect)) throw new Error("Saved progress could not be migrated.");
  return migrated;
}

function addNewGames(value) {
  if (!value || value.version !== 2 || !value.sessions || !validStats(value) ||
      !validConnect(value.sessions.connect) || !validMissing(value.sessions.missing)) {
    throw new Error("Saved progress has an unexpected format.");
  }
  return {
    ...value, version: 3,
    sessions: { ...value.sessions, search: newSearchLevel(0), ladder: newLadderLevel(0) }
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return freshState();
    const parsed = JSON.parse(saved);
    const old = parsed && parsed.version === 1 ? migrateLegacy(parsed) : parsed;
    const loaded = old && old.version === 2 ? addNewGames(old) : old;
    if (!validState(loaded)) throw new Error("Saved progress has an unexpected format.");
    return loaded;
  } catch (error) {
    storageAvailable = false;
    warnStorage("Saved progress could not be read. You can play, but progress will not be saved in this session. Check your browser storage settings.");
    console.error("Could not load saved progress:", error);
    return freshState();
  }
}

let state = loadState();

function save() {
  if (!storageAvailable) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    storageAvailable = false;
    warnStorage("Progress could not be saved. You can keep playing, but your progress may be lost when you leave. Check your browser storage settings.");
    console.error("Could not save progress:", error);
  }
}

function current() {
  const session = state.sessions[state.mode];
  if (state.mode === "connect") {
    return { session, tiles: [...session.seed].sort() };
  }
  if (state.mode !== "missing") return { session };
  const level = MISSING_LEVELS[session.level];
  const item = level[session.word];
  return { session, level, item, tiles: missingTiles(item.word) };
}

function selectedText(session, tiles) {
  return session.picks.map(index => tiles[index]).join("");
}

function setMessage(text) {
  byId("message").textContent = text;
  byId("search-message").textContent = text;
  byId("ladder-message").textContent = text;
}

function renderExtra(session) {
  const search = state.mode === "search";
  byId("level-label").textContent = `Level ${session.level + 1}`;
  if (search) {
    byId("word-label").textContent = session.complete ? "Level complete!" : "Find all the words";
    byId("progress-text").textContent = `${session.found.length} / ${session.placements.length} words`;
    byId("progress-bar").style.width = `${session.found.length / session.placements.length * 100}%`;
  } else {
    byId("word-label").textContent = session.complete ? "Level complete!" : `${session.path.length - 1} moves`;
    byId("progress-text").textContent = `Goal: ${session.goal}`;
    byId("progress-bar").style.width = session.complete ? "100%" : "0%";
  }
  if (session.complete) {
    byId("celebration-title").textContent = "Wonderful work!";
    byId("celebration-copy").textContent = "You finished this level. Ready to discover more words?";
    byId("continue").textContent = "Next level →";
    return;
  }
  if (!search) {
    byId("ladder-current").textContent = session.path[session.path.length - 1];
    byId("ladder-goal").textContent = session.goal;
    byId("ladder-path").textContent = `Your path: ${session.path.join(" → ")}`;
    byId("ladder-input").value = session.input;
    byId("ladder-hint-text").hidden = session.hint === null;
    byId("ladder-hint-text").textContent = session.hint === null ? "" : `Try ${session.hint} next.`;
    return;
  }
  const words = byId("search-words");
  words.replaceChildren();
  session.placements.forEach(placement => {
    const word = document.createElement("span");
    const found = session.found.some(item => item.word === placement.word);
    word.className = `search-word${found ? " found" : ""}`;
    word.textContent = placement.word;
    word.setAttribute("aria-label", `${placement.word}${found ? ", found" : ", not found"}`);
    words.append(word);
  });
  const grid = byId("search-grid");
  grid.replaceChildren();
  const foundCells = new Set(session.found.flatMap(item => item.cells));
  const hinted = session.hint === null ? null : session.placements.find(item => item.word === session.hint).cells[0];
  [...session.grid].forEach((letter, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `search-cell${foundCells.has(index) ? " found" : ""}${session.selected === index ? " selected" : ""}${hinted === index ? " hinted" : ""}`;
    button.dataset.cell = String(index);
    button.tabIndex = index === (session.selected ?? 0) ? 0 : -1;
    button.textContent = letter;
    button.setAttribute("aria-label", `Row ${Math.floor(index / SEARCH_SIZE) + 1}, column ${index % SEARCH_SIZE + 1}, ${letter}${foundCells.has(index) ? ", found" : ""}${hinted === index ? `, hint for ${session.hint}` : ""}${session.selected === index ? ", selected" : ""}`);
    button.addEventListener("click", () => selectSearchCell(index));
    button.addEventListener("keydown", event => {
      const row = Math.floor(index / SEARCH_SIZE), col = index % SEARCH_SIZE;
      const moves = { ArrowLeft: col > 0 ? index - 1 : index, ArrowRight: col < SEARCH_SIZE - 1 ? index + 1 : index,
        ArrowUp: row > 0 ? index - SEARCH_SIZE : index, ArrowDown: row < SEARCH_SIZE - 1 ? index + SEARCH_SIZE : index };
      if (!Object.hasOwn(moves, event.key)) return;
      event.preventDefault();
      const next = grid.querySelector(`[data-cell="${moves[event.key]}"]`);
      button.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
    grid.append(button);
  });
}

function recordExtraWord(word, session) {
  state.correct++;
  if (!state.learned.includes(word)) state.learned.push(word);
  if (session.complete) {
    const key = `${state.mode}:${session.level}`;
    if (!state.completed.includes(key)) state.completed.push(key);
  }
}

function selectSearchCell(index) {
  const session = state.sessions.search;
  if (session.complete) return;
  const restoreFocus = byId("search-grid").contains(document.activeElement);
  let message = "Now choose the last letter.";
  if (session.selected === null) {
    session.selected = index;
  } else if (session.selected === index) {
    session.selected = null;
    message = "Selection cleared.";
  } else {
    let cells = lineBetween(session.selected, index);
    let word = cells.map(cell => session.grid[cell]).join("");
    let target = session.placements.find(item => item.word === word);
    if (!target) {
      const reversed = [...word].reverse().join("");
      target = session.placements.find(item => item.word === reversed);
      if (target) { word = reversed; cells = cells.reverse(); }
    }
    session.selected = null;
    if (!target) {
      message = "Not one of the words yet. Try again!";
    } else if (session.found.some(item => item.word === word)) {
      message = "You already found that word!";
    } else {
      session.found.push({ word, cells });
      if (session.hint === word) session.hint = null;
      session.complete = session.found.length === session.placements.length;
      recordExtraWord(word, session);
      message = `Lovely work! You found ${word}.`;
    }
  }
  save();
  render();
  setMessage(message);
  if (restoreFocus && !session.complete) {
    const previous = byId("search-grid").querySelector('[tabindex="0"]');
    if (previous) previous.tabIndex = -1;
    const next = byId("search-grid").querySelector(`[data-cell="${index}"]`);
    next.tabIndex = 0;
    next.focus();
  } else if (session.complete) {
    byId("continue").focus();
  }
}

function searchHint() {
  const session = state.sessions.search;
  if (session.hint !== null) {
    setMessage(`The highlighted letter starts ${session.hint}.`);
    return;
  }
  const target = session.placements.find(item => !session.found.some(found => found.word === item.word));
  if (!target) return;
  session.hint = target.word;
  state.hints++;
  save();
  render();
  setMessage(`The highlighted letter starts ${target.word}.`);
}

function ladderHint() {
  const session = state.sessions.ladder;
  if (session.hint !== null) {
    setMessage("Your hint is already shown above.");
    return;
  }
  const currentWord = session.path[session.path.length - 1];
  const route = ladderPath(currentWord, session.goal);
  if (!route || route.length < 2) throw new Error("The current ladder has no route to its goal.");
  session.hint = route[1];
  state.hints++;
  save();
  render();
  setMessage("Here's one possible next word.");
}

function submitLadder(event) {
  event.preventDefault();
  const session = state.sessions.ladder;
  const word = session.input;
  const previous = session.path[session.path.length - 1];
  if (!WORD_SET.has(word) || word.length !== 3) {
    setMessage("Try a 3-letter word from our word bank.");
    return;
  }
  if (!oneLetterApart(previous, word)) {
    setMessage("Change exactly one letter from the current word.");
    return;
  }
  session.path.push(word);
  session.input = "";
  session.hint = null;
  session.complete = word === session.goal;
  recordExtraWord(word, session);
  save();
  render();
  setMessage(`Great step: ${word}!`);
  if (!session.complete) byId("ladder-input").focus();
  else byId("continue").focus();
}

function restartExtra() {
  if (!window.confirm("Start this level over with a new puzzle? Your lifetime stats will stay.")) return;
  const previous = state.sessions[state.mode];
  if (state.mode === "search") {
    let next;
    do { next = newSearchLevel(previous.level); } while (next.grid === previous.grid);
    state.sessions.search = next;
  } else {
    state.sessions.ladder = newLadderLevel(previous.level, previous);
  }
  setMessage("");
  save();
  render();
}

function renderTargets(session) {
  const container = byId("targets");
  container.replaceChildren();
  const title = document.createElement("p");
  title.className = "targets-title";
  title.textContent = "WORDS TO FIND";
  container.append(title);
  const list = document.createElement("div");
  list.className = "target-list";
  session.targets.forEach((word, index) => {
    const found = session.found.includes(word);
    const text = [...word].map((letter, position) => found || position < session.revealed[index] ? letter : "·");
    const target = document.createElement("div");
    target.className = `target-word${found ? " found" : ""}`;
    target.setAttribute("aria-label", `${word.length} letter word: ${text.map(letter => letter === "·" ? "blank" : letter).join(", ")}${found ? ", found" : ""}`);
    target.textContent = text.join(" ");
    list.append(target);
  });
  container.append(list);
  const bonuses = session.found.filter(word => !session.targets.includes(word));
  byId("bonus").textContent = `Bonus words found: ${bonuses.length}${bonuses.length ? ` (${bonuses.join(", ")})` : ""}`;
}

function render() {
  const { session, level, item, tiles } = current();
  const connecting = state.mode === "connect";
  const extra = state.mode === "search" || state.mode === "ladder";
  MODES.forEach(mode => byId(`mode-${mode}`).setAttribute("aria-pressed", String(mode === state.mode)));
  const titles = { connect: "Connect letters", missing: "Missing letters", search: "Word search", ladder: "Word ladder" };
  byId("game-title").textContent = titles[state.mode];
  byId("stat-levels").textContent = state.completed.length;
  byId("stat-words").textContent = state.learned.length;
  byId("stat-correct").textContent = state.correct;
  byId("stat-hints").textContent = state.hints;
  byId("search-game").hidden = state.mode !== "search" || session.complete;
  byId("ladder-game").hidden = state.mode !== "ladder" || session.complete;
  byId("puzzle").hidden = extra || session.complete;
  byId("celebration").hidden = !session.complete;
  byId("restart-complete").hidden = state.mode === "missing";
  if (extra) {
    renderExtra(session);
    return;
  }
  const selected = selectedText(session, tiles);
  byId("level-label").textContent = connecting ? `Level ${session.level + 1}` : `Level ${session.level + 1} of ${MISSING_LEVELS.length}`;
  const finished = connecting ? session.targets.filter(word => session.found.includes(word)).length : (session.complete ? level.length : session.word);
  const total = connecting ? session.targets.length : level.length;
  byId("word-label").textContent = session.complete ? "Level complete!" : (connecting ? "Find all the target words" : `Word ${session.word + 1} of ${total}`);
  byId("progress-text").textContent = `${finished} / ${total} words`;
  byId("progress-bar").style.width = `${finished / total * 100}%`;

  if (session.complete) {
    const last = !connecting && session.level === MISSING_LEVELS.length - 1;
    byId("celebration-title").textContent = last ? "You grew a whole garden!" : "Wonderful work!";
    byId("celebration-copy").textContent = last
      ? "You've finished every level in this activity. You can play them again whenever you like."
      : "You finished this level. Ready to discover more words?";
    byId("continue").textContent = last ? "Play again" : "Next level →";
    return;
  }

  byId("clue-box").hidden = connecting;
  byId("targets").hidden = !connecting;
  byId("bonus").hidden = !connecting;
  byId("restart").hidden = !connecting;
  if (connecting) {
    renderTargets(session);
    byId("instruction").textContent = "Make words of 3 or more letters. Find the targets and discover bonus words!";
  } else {
    byId("clue").textContent = item.clue;
    byId("instruction").textContent = "Fill the empty spaces from left to right.";
  }
  const answer = byId("answer");
  answer.replaceChildren();
  const missing = connecting ? [] : missingPositions(item.word);
  const answerLength = connecting ? Math.max(3, selected.length) : item.word.length;
  const spoken = [];
  for (let index = 0; index < answerLength; index++) {
    const slot = document.createElement("span");
    slot.className = "answer-slot";
    let letter = "";
    if (connecting) {
      letter = selected[index] || "";
    } else {
      const missingIndex = missing.indexOf(index);
      letter = missingIndex === -1 ? item.word[index] : (selected[missingIndex] || "");
      if (missingIndex === -1) slot.classList.add("given");
    }
    slot.textContent = letter;
    slot.setAttribute("aria-hidden", "true");
    spoken.push(letter || "blank");
    answer.append(slot);
  }
  answer.setAttribute("aria-label", `Your answer: ${spoken.join(", ")}`);
  const letters = byId("letters");
  letters.replaceChildren();
  tiles.forEach((letter, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "letter";
    button.textContent = letter;
    button.setAttribute("aria-label", `Choose letter ${letter}`);
    button.disabled = connecting && session.picks.includes(index);
    button.addEventListener("click", () => choose(index));
    letters.append(button);
  });
  byId("undo").disabled = session.picks.length === 0;
}

function choose(index) {
  const { session, item, tiles } = current();
  const connecting = state.mode === "connect";
  const max = connecting ? session.seed.length : missingPositions(item.word).length;
  if (session.complete || session.picks.length >= max ||
      (connecting && session.picks.includes(index)) || !tiles[index]) return;
  const restoreFocus = byId("letters").contains(document.activeElement);
  session.picks.push(index);
  setMessage("");
  save();
  render();
  if (restoreFocus) {
    const buttons = byId("letters").querySelectorAll("button");
    const next = !buttons[index].disabled ? buttons[index] : byId("letters").querySelector("button:not(:disabled)");
    (next || byId("check")).focus();
  }
}

function undo() {
  const { session } = current();
  if (session.complete || session.picks.length === 0) return;
  session.picks.pop();
  setMessage("");
  save();
  render();
}

function hint() {
  const { session, item, tiles } = current();
  if (state.mode === "connect") {
    const index = session.targets.findIndex((word, i) => !session.found.includes(word) && session.revealed[i] < word.length);
    if (index === -1) {
      setMessage("All remaining target letters are already revealed!");
      return;
    }
    session.revealed[index]++;
  } else {
    const selected = selectedText(session, tiles);
    const target = missingPositions(item.word).map(index => item.word[index]).join("");
    if (!target.startsWith(selected)) {
      setMessage("Try undoing a letter first, then ask for a hint.");
      return;
    }
    if (selected.length >= target.length) {
      setMessage("Your word is ready to check!");
      return;
    }
    session.picks.push(tiles.indexOf(target[selected.length]));
  }
  state.hints++;
  save();
  render();
  setMessage("Here's a little help. You've got this!");
}

function check() {
  const { session, level, item, tiles } = current();
  const selected = selectedText(session, tiles);
  let bonus = false;
  if (state.mode === "connect") {
    if (selected.length < 3) {
      setMessage("Try a word with at least 3 letters.");
      return;
    }
    if (!WORD_SET.has(selected)) {
      setMessage("That word isn't in our word garden. Try another!");
      return;
    }
    if (session.found.includes(selected)) {
      setMessage("You already found that word. Try another!");
      return;
    }
    bonus = !session.targets.includes(selected);
    session.found.push(selected);
    session.picks = [];
    session.complete = session.targets.every(word => session.found.includes(word));
    if (session.complete && session.legacyRemaining && session.legacyRemaining.length) {
      const [next, ...remaining] = session.legacyRemaining;
      Object.assign(session, {
        seed: next, targets: [next], found: [], revealed: [0], picks: [],
        complete: false, legacyRemaining: remaining
      });
    }
  } else {
    const target = missingPositions(item.word).map(index => item.word[index]).join("");
    if (selected.length < target.length) {
      setMessage("Add the rest of the letters before checking.");
      return;
    }
    if (selected !== target) {
      setMessage("Not quite yet. Undo a letter and try again!");
      return;
    }
    session.picks = [];
    if (session.word === level.length - 1) session.complete = true;
    else session.word++;
  }
  const word = state.mode === "connect" ? selected : item.word;
  state.correct++;
  if (!state.learned.includes(word)) state.learned.push(word);
  if (session.complete) {
    const key = `${state.mode}:${session.level}`;
    if (!state.completed.includes(key)) state.completed.push(key);
  }
  save();
  render();
  setMessage(bonus
    ? `Lovely work! ${word} is a bonus word.`
    : `Lovely work! You found ${word}.`);
}

function restartConnect() {
  if (!window.confirm("Start this level over with new letters? Found words and hints on this board will be cleared, but your lifetime stats will stay.")) return;
  const previous = state.sessions.connect;
  state.sessions.connect = newConnectLevel(previous.level, previous.seed);
  setMessage("");
  save();
  render();
}

MODES.forEach(mode => byId(`mode-${mode}`).addEventListener("click", () => {
  state.mode = mode;
  setMessage("");
  save();
  render();
}));
byId("hint").addEventListener("click", hint);
byId("undo").addEventListener("click", undo);
byId("check").addEventListener("click", check);
byId("restart").addEventListener("click", restartConnect);
byId("search-hint").addEventListener("click", searchHint);
byId("ladder-hint").addEventListener("click", ladderHint);
byId("search-restart").addEventListener("click", restartExtra);
byId("ladder-restart").addEventListener("click", restartExtra);
byId("ladder-form").addEventListener("submit", submitLadder);
byId("ladder-input").addEventListener("input", event => {
  const input = event.currentTarget;
  input.value = input.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
  state.sessions.ladder.input = input.value;
  save();
});
byId("restart-complete").addEventListener("click", () => {
  if (state.mode === "connect") restartConnect();
  else restartExtra();
});
byId("continue").addEventListener("click", () => {
  const { session } = current();
  if (state.mode === "connect") {
    state.sessions.connect = newConnectLevel(session.level + 1, session.seed);
  } else if (state.mode === "search") {
    state.sessions.search = newSearchLevel(session.level + 1);
  } else if (state.mode === "ladder") {
    state.sessions.ladder = newLadderLevel(session.level + 1, session);
  } else {
    session.level = (session.level + 1) % MISSING_LEVELS.length;
    session.word = 0;
    session.picks = [];
    session.complete = false;
  }
  setMessage("");
  save();
  render();
});
document.addEventListener("keydown", event => {
  if (event.altKey || event.ctrlKey || event.metaKey || current().session.complete ||
      state.mode === "search" || state.mode === "ladder") return;
  if (event.key === "Backspace") {
    event.preventDefault();
    undo();
  } else if (/^[a-z]$/i.test(event.key)) {
    const { session, tiles } = current();
    const index = tiles.findIndex((letter, i) => letter === event.key.toUpperCase() &&
      (state.mode !== "connect" || !session.picks.includes(i)));
    if (index !== -1) choose(index);
  }
});

save();
render();
