// journal.js -- the running account of the climb, newest line last.
//
// The only narration: it names what the pass did to you and what you did about it. Lines carry a
// tone the renderer turns into colour (a wound red, a find gold, a change ember), and repeats
// fold into "(x3)", so a long walk through drift does not flush the useful lines away.

export function newJournal() {
  return { lines: [], turnOf: new Map() };
}

/** Add a line. `tone` is one of 'plain', 'good', 'warn', 'bad', 'quest', 'change'. */
export function say(journal, text, tone = 'plain') {
  if (text === undefined || text === null || text === '') return journal;
  const last = journal.lines[journal.lines.length - 1];
  if (last !== undefined && last.text === text) {
    last.repeat = (last.repeat ?? 1) + 1;
    return journal;
  }
  journal.lines.push({ text, tone, repeat: 1 });
  if (journal.lines.length > 200) journal.lines.shift();
  return journal;
}

export function sayAll(journal, lines, tone = 'plain') {
  for (const line of lines ?? []) say(journal, line, tone);
  return journal;
}

/** The last `count` lines, oldest first, as the journal panel draws them. */
export function tail(journal, count) {
  return journal.lines.slice(-count).map((line) => ({
    ...line,
    text: (line.repeat ?? 1) > 1 ? `${line.text} (x${line.repeat})` : line.text,
  }));
}
