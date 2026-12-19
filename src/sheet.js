// A spreadsheet engine: formula parser, evaluation with dependencies and cycle detection.

export class CellError {
  constructor(code) { this.code = code; }
  toString() { return this.code; }
}
const fail = code => { throw new CellError(code); };

export const columnName = i => String.fromCharCode(65 + i);
const REF = /^([A-Z])([1-9]\d?)$/;

function range(from, to) {
  const a = REF.exec(from), b = REF.exec(to);
  if (!a || !b) fail('#REF!');
  const cols = [a[1].charCodeAt(0), b[1].charCodeAt(0)].sort((x, y) => x - y);
  const rows = [Number(a[2]), Number(b[2])].sort((x, y) => x - y);
  const out = [];
  for (let r = rows[0]; r <= rows[1]; r++) for (let c = cols[0]; c <= cols[1]; c++) out.push(String.fromCharCode(c) + r);
  return out;
}

const numbers = values => values.filter(v => typeof v === 'number');
const FUNCTIONS = {
  SUM: v => numbers(v).reduce((a, b) => a + b, 0),
  AVG: v => numbers(v).length ? FUNCTIONS.SUM(v) / numbers(v).length : fail('#DIV/0!'),
  MIN: v => numbers(v).length ? Math.min(...numbers(v)) : 0,
  MAX: v => numbers(v).length ? Math.max(...numbers(v)) : 0,
  COUNT: v => numbers(v).length,
};
const PRECEDENCE = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };

function tokenize(text) {
  const re = /\s*(?:(\d+(?:\.\d+)?)|("[^"]*")|([A-Z]+\d*)|(<>|<=|>=|[-+*/^&=<>(),:]))/iy;
  const tokens = [];
  text = text.trimEnd();
  while (re.lastIndex < text.length) {
    const m = re.exec(text);
    if (!m) fail('#ERROR!');
    if (m[1]) tokens.push({ num: Number(m[1]) });
    else if (m[2]) tokens.push({ str: m[2].slice(1, -1) });
    else if (m[3]) tokens.push({ word: m[3].toUpperCase() });
    else tokens.push({ op: m[4] });
  }
  return tokens;
}

/** Turns a formula into a function of `get(ref)`. */
export function compile(text) {
  const tokens = tokenize(text);
  let i = 0, depth = 0;
  const is = op => tokens[i]?.op === op;
  const expect = op => is(op) ? i++ : fail('#ERROR!');
  const number = v => v === '' ? 0 : typeof v === 'number' ? v : fail('#VALUE!');

  function argument() {
    const t = tokens[i];
    if (t?.word && tokens[i + 1]?.op === ':') {
      const end = tokens[i + 2]?.word;
      const refs = end ? range(t.word, end) : fail('#ERROR!');
      i += 3;
      return get => refs.map(get);
    }
    const e = expression();
    return get => [e(get)];
  }

  function primary() {
    const t = tokens[i++];
    if (!t) fail('#ERROR!');
    if ('num' in t) return () => t.num;
    if ('str' in t) return () => t.str;
    if (t.op === '-') { const right = expression(4); return get => -number(right(get)); }
    if (t.op === '(') { const inner = expression(); expect(')'); return inner; }
    if (t.word && is('(')) {
      i++;
      const args = [];
      while (!is(')')) {
        args.push(argument());
        if (!is(',')) break;
        i++;
      }
      expect(')');
      if (t.word === 'IF') {
        if (args.length !== 3) fail('#ERROR!');
        return get => number(args[0](get)[0]) !== 0 ? args[1](get)[0] : args[2](get)[0];
      }
      const fn = Object.hasOwn(FUNCTIONS, t.word) ? FUNCTIONS[t.word] : fail('#NAME?');
      return get => fn(args.flatMap(a => a(get)));
    }
    if (t.word) return REF.test(t.word) ? get => get(t.word) : fail('#NAME?');
    return fail('#ERROR!');
  }

  function expression(min = 0) {
    if (++depth > 100) fail('#ERROR!');
    let left = primary();
    while ((PRECEDENCE[tokens[i]?.op] ?? 0) > min) {
      const op = tokens[i++].op, l = left;
      const r = expression(PRECEDENCE[op]);
      left = get => {
        const a = l(get), b = r(get);
        if (op === '&') return `${a}${b}`;
        if (op === '=') return Number(a === b);
        if (op === '<>') return Number(a !== b);
        const x = number(a), y = number(b);
        if (op === '/' && y === 0) fail('#DIV/0!');
        const result = { '+': x + y, '-': x - y, '*': x * y, '/': x / y, '^': x ** y,
          '<': Number(x < y), '>': Number(x > y), '<=': Number(x <= y), '>=': Number(x >= y) }[op];
        return Number.isFinite(result) ? result : fail('#NUM!');
      };
    }
    depth--;
    return left;
  }

  const result = expression();
  if (i < tokens.length) fail('#ERROR!');
  return result;
}

export class Sheet {
  constructor() {
    this.raw = new Map();
    this.cache = new Map();
  }

  set(ref, text) {
    if (!REF.test(ref)) throw new Error(`bad cell ${ref}`);
    if (text === '') this.raw.delete(ref);
    else this.raw.set(ref, text);
    this.cache.clear(); // values are recomputed lazily, each at most once
  }

  value(ref, visiting = new Set()) {
    if (this.cache.has(ref)) return this.cache.get(ref);
    const text = this.raw.get(ref) ?? '';
    let out;
    if (!text.startsWith('=')) {
      out = text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
    } else if (visiting.has(ref)) {
      return new CellError('#CYCLE!');
    } else {
      visiting.add(ref);
      try {
        out = compile(text.slice(1))(other => {
          const v = this.value(other, visiting);
          if (v instanceof CellError) throw v;
          return v;
        });
      } catch (e) {
        if (!(e instanceof CellError)) throw e;
        out = e;
      }
      visiting.delete(ref);
    }
    this.cache.set(ref, out);
    return out;
  }
}
