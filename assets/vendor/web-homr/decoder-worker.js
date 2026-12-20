// homr's decoder by itself, started by omr-worker.js (see decoders() there):
// one staff's encoder output in, the decoder's steps out, as decoder_run
// leaves them. Its own thread, so that two staves can be written out at once
// while the reader's thread keeps the GPU going.
let d;
self.onmessage = async ({ data }) => {
  try {
    if (data.module) {
      const rs = (await WebAssembly.instantiate(data.module, {})).exports;
      rs.panic_hook?.();
      const p = rs.decoder_alloc(data.model.byteLength);
      new Uint8Array(rs.memory.buffer, p, data.model.byteLength).set(new Uint8Array(data.model));
      const model = rs.decoder_load(p, data.model.byteLength);
      rs.decoder_free(p, data.model.byteLength);
      if (!model) throw new Error("couldn't load homr's decoder");
      d = { rs, model, context: rs.decoder_alloc(data.contextBytes), out: rs.decoder_alloc(data.maxSteps * 32), maxSteps: data.maxSteps };
      self.postMessage({ memory: rs.memory.buffer.byteLength });
      return;
    }
    const t0 = performance.now();
    new Float32Array(d.rs.memory.buffer, d.context, data.context.length).set(data.context);
    const n = d.rs.decoder_run(d.model, d.context, d.out, d.maxSteps, 0);
    const steps = d.rs.memory.buffer.slice(d.out, d.out + n * 32);
    self.postMessage({ n, steps, ms: performance.now() - t0 }, [steps]);
  } catch (e) {
    const n = d?.rs.panic_len?.();
    const panic = n ? new TextDecoder().decode(new Uint8Array(d.rs.memory.buffer, d.rs.panic_ptr(), n).slice()) : "";
    self.postMessage({ error: panic || String(e?.message ?? e) });
  }
};
