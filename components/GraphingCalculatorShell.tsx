import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline } from 'react-native-svg';
import {
  evaluateExpression,
  formatCalcNumber,
  GRAPH_X_MAX,
  GRAPH_X_MIN,
  GRAPH_Y_MAX,
  GRAPH_Y_MIN,
  sampleExpression,
  type GraphSample,
} from '@/services/calculatorExpr';

type Props = {
  onPinAttempt: (pin: string) => void;
  showSettings: boolean;
  onOpenSettings: () => void;
};

type KeyKind = 'digit' | 'decimal' | 'op' | 'fn' | 'action' | 'eq';

type CalcKey = {
  label: string;
  sub?: string;
  kind: KeyKind;
  flex?: number;
};

type Plot = {
  expression: string;
  samples: GraphSample[];
  index: number;
};

const DEFAULT_STATUS = 'NORMAL  FLOAT  RADIAN';
const VIEW_W = 280;
const VIEW_H = 140;

const KEY_ROWS: CalcKey[][] = [
  [
    { label: 'Y=', sub: 'STAT', kind: 'action' },
    { label: 'WINDOW', sub: 'ZOOM', kind: 'action' },
    { label: 'TRACE', sub: 'GRAPH', kind: 'action' },
    { label: 'MODE', kind: 'action' },
  ],
  [
    { label: 'sin', sub: 'sin⁻¹', kind: 'fn' },
    { label: 'cos', sub: 'cos⁻¹', kind: 'fn' },
    { label: 'tan', sub: 'tan⁻¹', kind: 'fn' },
    { label: 'x²', sub: '√', kind: 'fn' },
  ],
  [
    { label: 'X', kind: 'action' },
    { label: '(', kind: 'action' },
    { label: ')', kind: 'action' },
    { label: 'DEL', kind: 'action' },
  ],
  [
    { label: '7', kind: 'digit' },
    { label: '8', kind: 'digit' },
    { label: '9', kind: 'digit' },
    { label: '÷', kind: 'op' },
  ],
  [
    { label: '4', kind: 'digit' },
    { label: '5', kind: 'digit' },
    { label: '6', kind: 'digit' },
    { label: '×', kind: 'op' },
  ],
  [
    { label: '1', kind: 'digit' },
    { label: '2', kind: 'digit' },
    { label: '3', kind: 'digit' },
    { label: '−', kind: 'op' },
  ],
  [
    { label: '0', kind: 'digit' },
    { label: '.', kind: 'decimal' },
    { label: 'CLEAR', kind: 'action' },
    { label: '=', kind: 'eq' },
    { label: '+', kind: 'op' },
  ],
];

function displayExpression(expression: string): string {
  if (!expression) return '0';
  return expression.replaceAll('*', '×').replaceAll('/', '÷');
}

function equationLabel(expression: string): string {
  const body = expression.trim().replace(/^Y\d+\s*=\s*/i, '');
  return body ? `Y1=${body}` : 'Y1=';
}

function toSvg(x: number, y: number): { sx: number; sy: number } {
  return {
    sx: ((x - GRAPH_X_MIN) / (GRAPH_X_MAX - GRAPH_X_MIN)) * VIEW_W,
    sy: ((GRAPH_Y_MAX - y) / (GRAPH_Y_MAX - GRAPH_Y_MIN)) * VIEW_H,
  };
}

function curveSegments(samples: GraphSample[]): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  let previousY: number | null = null;
  for (const sample of samples) {
    const offScreen = !sample || sample.y < GRAPH_Y_MIN || sample.y > GRAPH_Y_MAX;
    const jumped = sample != null && previousY != null && Math.abs(sample.y - previousY) > 12;
    if (offScreen || jumped) {
      if (current.length > 1) segments.push(current.join(' '));
      current = [];
      previousY = null;
      if (offScreen || !sample) continue;
    }
    const { sx, sy } = toSvg(sample.x, sample.y);
    current.push(`${sx},${sy}`);
    previousY = sample.y;
  }
  if (current.length > 1) segments.push(current.join(' '));
  return segments;
}

function firstTraceIndex(samples: GraphSample[]): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  samples.forEach((sample, index) => {
    if (!sample) return;
    const distance = Math.abs(sample.x);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

function nextTraceIndex(samples: GraphSample[], current: number): number {
  for (let step = 1; step <= samples.length; step += 1) {
    const index = (current + step * 4) % samples.length;
    if (samples[index]) return index;
  }
  return current;
}

export function GraphingCalculatorShell({ onPinAttempt, showSettings, onOpenSettings }: Props) {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('');
  const [status, setStatus] = useState(DEFAULT_STATUS);
  const [plot, setPlot] = useState<Plot | null>(null);
  const pinBufferRef = useRef('');
  const freshRef = useRef(false);

  const segments = useMemo(() => (plot ? curveSegments(plot.samples) : []), [plot]);
  const trace = plot?.samples[plot.index] ?? null;
  const tracePoint = trace && trace.y >= GRAPH_Y_MIN && trace.y <= GRAPH_Y_MAX ? toSvg(trace.x, trace.y) : null;

  const resetPinBuffer = useCallback(() => {
    pinBufferRef.current = '';
  }, []);

  const clearEntry = useCallback(() => {
    pinBufferRef.current = '';
    freshRef.current = false;
    setExpression('');
    setResult('');
    setPlot(null);
    setStatus(DEFAULT_STATUS);
  }, []);

  const appendDigit = useCallback(
    (digit: string) => {
      const replace = freshRef.current;
      freshRef.current = false;
      if (replace) {
        pinBufferRef.current = digit;
      } else {
        pinBufferRef.current += digit;
        if (pinBufferRef.current.length > 6) {
          pinBufferRef.current = pinBufferRef.current.slice(-6);
        }
      }
      if (pinBufferRef.current.length === 6) {
        onPinAttempt(pinBufferRef.current);
        pinBufferRef.current = '';
      }
      setExpression((prev) => (replace || prev === '0' ? digit : prev + digit));
      setResult('');
      setPlot(null);
      setStatus(DEFAULT_STATUS);
    },
    [onPinAttempt],
  );

  const backspace = useCallback(() => {
    freshRef.current = false;
    setExpression((prev) => {
      if (!prev) return prev;
      if (/\d$/.test(prev) && pinBufferRef.current.length > 0) {
        pinBufferRef.current = pinBufferRef.current.slice(0, -1);
      } else {
        pinBufferRef.current = '';
      }
      return prev.slice(0, -1);
    });
    setResult('');
    setPlot(null);
    setStatus(DEFAULT_STATUS);
  }, []);

  const writeExpression = useCallback((next: string) => {
    freshRef.current = false;
    resetPinBuffer();
    setExpression(next);
    setResult('');
    setPlot(null);
    setStatus(DEFAULT_STATUS);
  }, [resetPinBuffer]);

  const press = useCallback(
    (key: CalcKey) => {
      if (key.label === 'MODE' && showSettings) {
        onOpenSettings();
        return;
      }
      if (key.label === 'CLEAR') {
        clearEntry();
        return;
      }
      if (key.label === 'DEL') {
        backspace();
        return;
      }
      if (key.kind === 'digit') {
        appendDigit(key.label);
        return;
      }
      resetPinBuffer();
      if (key.kind === 'decimal') {
        const base = freshRef.current ? '' : expression;
        freshRef.current = false;
        const trailing = base.match(/(?:\d+\.?\d*|\.\d+)$/);
        if (trailing?.[0].includes('.')) return;
        const next = !base || /[+\-*/^(]$/.test(base) ? `${base}0.` : `${base}.`;
        setExpression(next);
        setResult('');
        setPlot(null);
        setStatus(DEFAULT_STATUS);
        return;
      }
      if (key.kind === 'eq') {
        const value = evaluateExpression(expression, trace?.x ?? 0);
        freshRef.current = true;
        setResult(value == null ? 'Error' : formatCalcNumber(value));
        setStatus(value == null ? 'ERR:SYNTAX' : DEFAULT_STATUS);
        return;
      }
      if (key.kind === 'op') {
        const symbol = key.label === '÷' ? '/' : key.label === '×' ? '*' : key.label === '−' ? '-' : key.label;
        const base = freshRef.current && result && result !== 'Error' ? result : expression;
        freshRef.current = false;
        setExpression(`${base}${symbol}`);
        setResult('');
        setPlot(null);
        setStatus(DEFAULT_STATUS);
        return;
      }
      if (key.label === 'TRACE') {
        const samples = sampleExpression(expression);
        const hasPoint = samples?.some((sample) => sample != null) ?? false;
        if (!samples || !hasPoint) {
          setPlot(null);
          setStatus('ERR:SYNTAX');
          return;
        }
        const continuing = plot?.expression === expression;
        const index = continuing ? nextTraceIndex(samples, plot.index) : firstTraceIndex(samples);
        const point = samples[index];
        setPlot({ expression, samples, index });
        setStatus(point ? `X=${formatCalcNumber(point.x)}  Y=${formatCalcNumber(point.y)}` : 'ERR:SYNTAX');
        return;
      }
      if (key.label === 'Y=') {
        writeExpression('Y1=');
        return;
      }
      if (key.label === 'WINDOW') {
        freshRef.current = false;
        setStatus('Xmin=-10  Xmax=10  Ymin=-10  Ymax=10');
        return;
      }
      if (key.label === 'X' || key.label === '(' || key.label === ')') {
        const base = freshRef.current ? '' : expression;
        writeExpression(`${base}${key.label === 'X' ? 'x' : key.label}`);
        return;
      }
      if (key.kind === 'fn') {
        const base = freshRef.current ? '' : expression;
        freshRef.current = false;
        writeExpression(key.label === 'x²' ? `${base || 'x'}^2` : `${base}${key.label}(`);
        return;
      }
      freshRef.current = false;
      setStatus('DONE');
    },
    [appendDigit, backspace, clearEntry, expression, onOpenSettings, plot, resetPinBuffer, result, showSettings, trace?.x, writeExpression],
  );

  return (
    <View style={styles.outer}>
      <View style={styles.device}>
        <View style={styles.bezelTop}>
          <Text style={styles.model}>TI-84 Plus CE</Text>
          <Text style={styles.status} numberOfLines={1}>
            {status}
          </Text>
        </View>

        <View style={styles.graphPane}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none">
            <Path d={`M0 ${VIEW_H / 2} H${VIEW_W} M${VIEW_W / 2} 0 V${VIEW_H}`} stroke="#3d5a80" strokeWidth="1" />
            {Array.from({ length: 9 }).map((_, i) => (
              <Line
                key={`v-${i}`}
                x1={(i + 1) * 28}
                y1="0"
                x2={(i + 1) * 28}
                y2={VIEW_H}
                stroke="#264653"
                strokeWidth="0.5"
              />
            ))}
            {Array.from({ length: 5 }).map((_, i) => (
              <Line
                key={`h-${i}`}
                x1="0"
                y1={(i + 1) * (VIEW_H / 6)}
                x2={VIEW_W}
                y2={(i + 1) * (VIEW_H / 6)}
                stroke="#264653"
                strokeWidth="0.5"
              />
            ))}
            {segments.map((points, index) => (
              <Polyline key={`curve-${index}`} points={points} fill="none" stroke="#2ec4b6" strokeWidth="2.5" />
            ))}
            {tracePoint ? <Circle cx={tracePoint.sx} cy={tracePoint.sy} r="3.5" fill="#f8fafc" /> : null}
          </Svg>
          <Text style={styles.graphCaption}>{plot ? equationLabel(plot.expression) : ''}</Text>
        </View>

        <View style={styles.display}>
          <Text style={styles.expr} numberOfLines={2}>
            {displayExpression(expression)}
          </Text>
          <Text style={styles.result} numberOfLines={1}>
            {result ? `Ans=${result}` : ''}
          </Text>
        </View>

        <View style={styles.pad}>
          {KEY_ROWS.map((row, rowIndex) => (
            <View key={`row-${rowIndex}`} style={styles.row}>
              {row.map((key) => (
                <Pressable
                  key={`${rowIndex}-${key.label}`}
                  onPress={() => press(key)}
                  style={({ pressed }) => [
                    styles.key,
                    { flex: key.flex ?? 1, opacity: pressed ? 0.82 : 1 },
                    key.kind === 'op' ? styles.keyOp : null,
                    key.kind === 'eq' ? styles.keyEq : null,
                    key.kind === 'fn' ? styles.keyFn : null,
                    key.kind === 'action' ? styles.keyAction : null,
                    key.label === 'CLEAR' ? styles.keyClear : null,
                    key.label === 'MODE' && showSettings ? styles.keyModeActive : null,
                  ]}
                >
                  {key.sub ? <Text style={styles.keySub}>{key.sub}</Text> : null}
                  <Text style={[styles.keyLabel, key.label === 'CLEAR' ? styles.keyLabelSmall : null]}>{key.label}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    backgroundColor: '#121212',
    paddingHorizontal: 10,
    paddingBottom: 8,
  },
  device: {
    flex: 1,
    backgroundColor: '#1f2430',
    borderRadius: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: '#3a4152',
  },
  bezelTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  model: { color: '#d7dce8', fontSize: 13, fontWeight: '700', letterSpacing: 0.4 },
  status: { color: '#8b93a7', fontSize: 9, fontWeight: '600', flex: 1, textAlign: 'right', marginLeft: 8 },
  graphPane: {
    height: 132,
    borderRadius: 6,
    backgroundColor: '#0b1320',
    borderWidth: 2,
    borderColor: '#2a3448',
    overflow: 'hidden',
    marginBottom: 8,
  },
  graphCaption: {
    position: 'absolute',
    left: 8,
    bottom: 6,
    color: '#7dd3fc',
    fontSize: 10,
    fontWeight: '700',
  },
  display: {
    backgroundColor: '#9fb6a8',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#6f8578',
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 62,
    marginBottom: 8,
  },
  expr: { color: '#102018', fontSize: 22, textAlign: 'right', fontVariant: ['tabular-nums'] },
  result: {
    color: '#1f3d31',
    fontSize: 13,
    textAlign: 'right',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  pad: { gap: 6, flex: 1, justifyContent: 'flex-end' },
  row: { flexDirection: 'row', gap: 6 },
  key: {
    minHeight: 36,
    borderRadius: 8,
    backgroundColor: '#2f3644',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#454d61',
  },
  keyOp: { backgroundColor: '#31456b', borderColor: '#47639a' },
  keyEq: { backgroundColor: '#1d4ed8', borderColor: '#2563eb' },
  keyFn: { backgroundColor: '#3b3348', borderColor: '#5b4f73' },
  keyAction: { backgroundColor: '#283041', borderColor: '#3f4a61' },
  keyClear: { backgroundColor: '#4a3030', borderColor: '#7f4d4d' },
  keyModeActive: { borderColor: '#93c5fd' },
  keySub: { color: '#60a5fa', fontSize: 8, fontWeight: '700', marginBottom: 1 },
  keyLabel: { color: '#f8fafc', fontSize: 13, fontWeight: '700' },
  keyLabelSmall: { fontSize: 10 },
});
