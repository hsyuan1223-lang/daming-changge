window.__GZIP_MODELS__ = {};
window.loadModelBytes = async function (key) {
  const entry = window.__COMPRESSED_MODEL_MANIFEST__[key];
  let stream;
  if (entry.file.endsWith('.js')) {
    // 本地版使用脚本封装，允许双击 index.html 离线运行。
    const script = document.createElement('script');
    script.src = entry.file;
    try {
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
      const encoded = window.__GZIP_MODELS__[key];
      const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded)
        : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      stream = new Blob([bytes]).stream();
    } finally {
      delete window.__GZIP_MODELS__[key];
      script.remove();
    }
  } else {
    const response = await fetch(entry.file);
    if (!response.ok) throw new Error(entry.file + ' HTTP ' + response.status);
    stream = response.body;
  }
  const data = await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (data.byteLength !== entry.bytes) throw new Error('模型数据不完整：' + key);
  return data;
};
