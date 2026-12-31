// File names inside sentences. A name comes from anyone, and one in a
// right-to-left language, or with a hidden mark for one, would reorder the text
// after it: a question like "Copy … to …?" could then say something else.

/** Keeps a name's direction to itself, with two invisible marks around it. @param {string} name */
export const isolate = (name) => `\u2068${name}\u2069`;

/** A name in quotes, for a sentence. @param {string} name */
export const quote = (name) => `“${isolate(name)}”`;
