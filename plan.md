# Kids' Zen Word Game: Proposed Plan

## Goal

Create a calm HTML and JavaScript word game in English for children ages 7–9.
Children can return to their game, get helpful hints, and view learning progress.

## Proposed first version

1. **Game design and content**
   - Include four activities: Connect Letters, Missing Letters, Word Search,
     and Word Ladder.
   - Prepare English word lists and levels appropriate for ages 7–9, starting
     with a small, reviewed set of words.
   - Use a calm visual style, encouraging feedback, and no distracting timers
     unless requested.
2. **Play and hints**
   - Build a responsive game screen with clear instructions and accessible
     controls for touch and keyboard.
   - Offer hints when a child is stuck, appropriate to each activity.
3. **Save and resume**
   - Save the current level and in-progress game automatically, along with
     completed levels.
   - Use local storage for one child on one browser/device. Data remains in that
     browser and could be lost if browser data is cleared; it does not sync
     between devices.
4. **Learning progress**
   - Track completed levels, words learned, correct attempts, and hints used.
   - Provide a simple progress view with supportive language rather than
     punitive scores.
5. **Validation**
   - Test the activities and their hints, including touch and keyboard use.
   - Verify that closing and reopening the browser restores an unfinished
     level and completed progress, and that reported metrics match gameplay.
   - Test small screens, accessibility, and storage-unavailable behavior.

## Privacy

Do not collect personal information. Progress stays in local browser storage.

## Running and progress

Open `index.html` in a modern browser; no server or installation is required.
Choose letters with the on-screen buttons or a keyboard. Use Backspace or Undo
to remove the last choice. In Connect Letters, find all target words using the
same set of letters; other words from the included word bank count as bonuses.
Hints reveal target letters. New levels are randomly generated and may repeat
over time. Restarting a Connect Letters level gives new letters and clears that
board, while keeping lifetime statistics. In Missing Letters, hints fill the
next letter when the existing choices are correct. In Word Search, select the
first and last letters of each word across or down; hints mark a starting
letter. In Word Ladder, change one letter per step to reach the goal; hints
suggest a next word. Both games generate new levels and allow restarting.

The offline, child-oriented word bank contains over 1,200 words of 3–7 letters;
it is not a complete dictionary, so some valid words will not be accepted.
Each activity remembers its own current level and unfinished word. Words learned
and completed levels count unique words and level numbers; correct attempts and
hints include replays and restarts. Clearing browser data removes saved progress.

Run the automated logic checks with `node --test app.test.js`.