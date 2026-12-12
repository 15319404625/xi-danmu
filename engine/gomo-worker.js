// 鸽子视频 · 五子棋「无敌了」引擎 Worker
// Rapfi (GPL-3.0) 浏览器构建，Gomocup 协议；权重 CC0 1.0
importScripts('./rapfi/rapfi-single-simd128.js');

let engine = null;
let ready = false;
let curTime = 1800;
let lastMove = null;

function post(o) { self.postMessage(o); }

Rapfi({
  locateFile: (f) => './rapfi/' + f,
  onReceiveStdout: (line) => {
    if (/^\d+,\d+$/.test(line)) lastMove = line;
  },
  onStatus: (s) => post({ type: 'status', text: String(s || '') })
}).then((e) => {
  engine = e;
  try {
    engine.sendCommand('START 15');
    engine.sendCommand('INFO rule 0');
    engine.sendCommand('INFO timeout_turn ' + curTime);
    engine.sendCommand('INFO timeout_match 600000');
    engine.sendCommand('INFO max_memory 268435456');
    ready = true;
    post({ type: 'ready' });
  } catch (err) {
    post({ type: 'error', text: String((err && err.message) || err) });
  }
}).catch((err) => {
  post({ type: 'error', text: String((err && err.message) || err) });
});

function setTime(ms) {
  curTime = ms;
  if (engine) {
    try { engine.sendCommand('INFO timeout_turn ' + ms); } catch (e) {}
  }
}

self.onmessage = (ev) => {
  const d = ev.data || {};
  if (d.type === 'setTime') {
    setTime(d.ms || 1800);
    return;
  }
  if (!engine || !ready) {
    if (d.id != null) post({ type: 'error', id: d.id, text: 'engine not ready' });
    return;
  }
  if (d.type === 'reset') {
    try {
      engine.sendCommand('START 15');
      engine.sendCommand('INFO rule 0');
      engine.sendCommand('INFO timeout_turn ' + curTime);
    } catch (e) {}
    post({ type: 'resetDone', id: d.id });
    return;
  }
  if (d.type === 'sync') {
    // 悔棋后重建局面：START 后按顺序回放人类（黑）的落子
    try {
      engine.sendCommand('START 15');
      engine.sendCommand('INFO rule 0');
      engine.sendCommand('INFO timeout_turn 1');
      const moves = d.moves || [];
      for (let i = 0; i < moves.length; i++) {
        engine.sendCommand('TURN ' + moves[i].x + ',' + moves[i].y);
      }
      engine.sendCommand('INFO timeout_turn ' + curTime);
    } catch (e) {}
    post({ type: 'synced', id: d.id });
    return;
  }
  if (d.type === 'move') {
    lastMove = null;
    try {
      engine.sendCommand('INFO timeout_turn ' + curTime);
      engine.sendCommand(d.cmd);
      post({ type: 'move', id: d.id, move: lastMove });
    } catch (err) {
      post({ type: 'error', id: d.id, text: String((err && err.message) || err) });
    }
  }
};
