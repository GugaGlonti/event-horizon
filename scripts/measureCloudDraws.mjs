// Optional foreground diagnostic, deliberately separate from frame pacing runs.
// Time the GL draws in the existing game. Restore the context before switching scenes.
export async function measureCloudDraws() {
  const gl = document.querySelector('canvas').getContext('webgl2');
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { available: false };
  const labels = new WeakMap();
  const pending = [];
  const timings = { volume: [], composite: [] };
  const useProgram = gl.useProgram;
  const drawElements = gl.drawElements;
  function classify(program) {
    if (!program) return;
    if (!labels.has(program)) {
      const label = gl.getUniformLocation(program, 'uHistoryProjection')
        ? 'volume'
        : gl.getUniformLocation(program, 'uCloudQuality')
          ? 'composite'
          : null;
      labels.set(program, label);
    }
    return labels.get(program);
  }
  let label = classify(gl.getParameter(gl.CURRENT_PROGRAM));
  gl.useProgram = (program) => {
    useProgram.call(gl, program);
    label = classify(program);
  };
  gl.drawElements = (...args) => {
    if (!label || pending.length >= 24) return drawElements.apply(gl, args);
    const query = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    try {
      drawElements.apply(gl, args);
    } finally {
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push({ query, label });
    }
  };
  let disjoint = 0;
  try {
    for (let i = 0; i < 180; i++) {
      await new Promise(requestAnimationFrame);
      const invalid = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (invalid) disjoint++;
      while (pending.length) {
        const { query, label } = pending[0];
        if (!invalid && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
        if (!invalid) timings[label].push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(query);
        pending.shift();
      }
    }
  } finally {
    gl.useProgram = useProgram;
    gl.drawElements = drawElements;
    for (const { query } of pending) gl.deleteQuery(query);
  }
  function aggregate(values) {
    const n = values.length;
    values.sort((a, b) => a - b);
    return n ? { n, median: values[Math.floor(n / 2)], p95: values[Math.floor(n * 0.95)] } : null;
  }
  return {
    available: true,
    disjoint,
    volume: aggregate(timings.volume),
    composite: aggregate(timings.composite),
  };
}
