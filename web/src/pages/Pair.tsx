import { useState } from 'react';
import { pair } from '../api';
import { useStore } from '../store';

export default function Pair() {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const setPaired = useStore.setState;

  const submit = async () => {
    if (!pin) return;
    setLoading(true);
    setErr('');
    try {
      await pair(pin);
      setPaired({ paired: true });
    } catch (e) {
      setErr(e instanceof Error ? e.message : '配对失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pair">
      <div style={{ fontSize: 48 }}>🤖</div>
      <h1>OpenCode 控制台</h1>
      <p>
        输入服务器 PIN 完成配对
        <br />
        默认 PIN：8888（可在 GATEWAY_PIN 修改）
      </p>
      <input
        type="tel"
        inputMode="numeric"
        placeholder="••••"
        value={pin}
        maxLength={12}
        onChange={(e) => setPin(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        autoFocus
      />
      <div className="err">{err}</div>
      <button className="btn" disabled={!pin || loading} onClick={submit}>
        {loading ? '连接中…' : '连接'}
      </button>
    </div>
  );
}
