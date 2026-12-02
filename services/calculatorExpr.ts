export const GRAPH_X_MIN = -10;
export const GRAPH_X_MAX = 10;
export const GRAPH_Y_MIN = -10;
export const GRAPH_Y_MAX = 10;

type FnName = 'sin' | 'cos' | 'tan' | 'sqrt';

type ExprNode =
  | { kind: 'num'; value: number }
  | { kind: 'x' }
  | { kind: 'neg'; arg: ExprNode }
  | { kind: 'bin'; op: '+' | '-' | '*' | '/' | '^'; left: ExprNode; right: ExprNode }
  | { kind: 'call'; name: FnName; arg: ExprNode };

const FUNCTIONS: Record<FnName, (value: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
};

function isFnName(name: string): name is FnName {
  return name === 'sin' || name === 'cos' || name === 'tan' || name === 'sqrt';
}

class Parser {
  private index = 0;
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  parse(): ExprNode | null {
    const node = this.parseExpr();
    if (!node || this.index !== this.source.length) {
      return null;
    }
    return node;
  }

  private peek(): string {
    return this.source[this.index] ?? '';
  }

  private parseExpr(): ExprNode | null {
    let left = this.parseTerm();
    if (!left) return null;
    while (this.peek() === '+' || this.peek() === '-') {
      const op = this.source[this.index] as '+' | '-';
      this.index += 1;
      const right = this.parseTerm();
      if (!right) return null;
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  private parseTerm(): ExprNode | null {
    let left = this.parseUnary();
    if (!left) return null;
    while (this.peek() === '*' || this.peek() === '/') {
      const op = this.source[this.index] as '*' | '/';
      this.index += 1;
      const right = this.parseUnary();
      if (!right) return null;
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode | null {
    if (this.peek() === '-') {
      this.index += 1;
      const arg = this.parseUnary();
      if (!arg) return null;
      return { kind: 'neg', arg };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode | null {
    const base = this.parsePrimary();
    if (!base) return null;
    if (this.peek() !== '^') return base;
    this.index += 1;
    const exp = this.parseUnary();
    if (!exp) return null;
    return { kind: 'bin', op: '^', left: base, right: exp };
  }

  private parsePrimary(): ExprNode | null {
    const char = this.peek();
    if (!char) return null;
    if (char === '(') {
      this.index += 1;
      const inner = this.parseExpr();
      if (!inner || this.peek() !== ')') return null;
      this.index += 1;
      return inner;
    }
    if (char === 'x' || char === 'X') {
      this.index += 1;
      return { kind: 'x' };
    }
    if (/[a-z]/i.test(char)) {
      const start = this.index;
      while (/[a-z]/i.test(this.peek())) this.index += 1;
      const name = this.source.slice(start, this.index).toLowerCase();
      if (name === 'pi') return { kind: 'num', value: Math.PI };
      if (!isFnName(name) || this.peek() !== '(') return null;
      this.index += 1;
      const arg = this.parseExpr();
      if (!arg || this.peek() !== ')') return null;
      this.index += 1;
      return { kind: 'call', name, arg };
    }
    if (/[0-9.]/.test(char)) {
      const start = this.index;
      while (/[0-9.]/.test(this.peek())) this.index += 1;
      const text = this.source.slice(start, this.index);
      if (!/^(?:\d+\.?\d*|\.\d+)$/.test(text)) return null;
      return { kind: 'num', value: Number(text) };
    }
    return null;
  }
}

export function compileExpression(raw: string): ExprNode | null {
  const source = raw.trim().replace(/^Y\d+\s*=\s*/i, '').replace(/\s+/g, '');
  if (!source) return null;
  return new Parser(source).parse();
}

export function evaluateNode(node: ExprNode, x: number): number | null {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'x':
      return x;
    case 'neg': {
      const value = evaluateNode(node.arg, x);
      return value == null ? null : -value;
    }
    case 'call': {
      const arg = evaluateNode(node.arg, x);
      if (arg == null) return null;
      const value = FUNCTIONS[node.name](arg);
      return Number.isFinite(value) ? value : null;
    }
    case 'bin': {
      const left = evaluateNode(node.left, x);
      const right = evaluateNode(node.right, x);
      if (left == null || right == null) return null;
      let value: number;
      switch (node.op) {
        case '+':
          value = left + right;
          break;
        case '-':
          value = left - right;
          break;
        case '*':
          value = left * right;
          break;
        case '/':
          value = left / right;
          break;
        case '^':
          value = left ** right;
          break;
      }
      return Number.isFinite(value) ? value : null;
    }
  }
}

export function evaluateExpression(raw: string, x = 0): number | null {
  const node = compileExpression(raw);
  if (!node) return null;
  return evaluateNode(node, x);
}

export type GraphSample = { x: number; y: number } | null;

export function sampleExpression(raw: string, count = 81): GraphSample[] | null {
  const node = compileExpression(raw);
  if (!node) return null;
  const samples: GraphSample[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = GRAPH_X_MIN + ((GRAPH_X_MAX - GRAPH_X_MIN) * i) / (count - 1);
    const y = evaluateNode(node, x);
    samples.push(y == null ? null : { x, y });
  }
  return samples;
}

export function formatCalcNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Math.round(value * 1e8) / 1e8;
  const abs = Math.abs(rounded);
  const text =
    abs !== 0 && (abs >= 1e8 || abs < 1e-4) ? rounded.toExponential(4) : String(rounded);
  return text.length > 12 ? rounded.toExponential(4) : text;
}
