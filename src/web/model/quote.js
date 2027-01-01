// File names inside sentences. A name comes from anyone, and one in a
// right-to-left language, or with a hidden mark for one, would reorder the text
// around it: a question like "Copy … to …?" could then say something else.

/** Hidden marks that turn text around. In a name, one could also end the isolation below too early. */
const DIRECTION_MARKS = /[\u202A-\u202E\u2066-\u2069]/g;

/** Keeps a name's direction to itself: without such marks of its own, and with two around it. @param {string} name */
export const isolate = (name) => `\u2068${name.replace(DIRECTION_MARKS, '')}\u2069`;

/** A name in quotes, for a sentence. @param {string} name */
export const quote = (name) => `“${isolate(name)}”`;
