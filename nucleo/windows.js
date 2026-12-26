// Abre o ajudante.ps1 e transforma as linhas dele em eventos: 'copia', 'frente', 'janela', 'exe', 'pronto'.
'use strict';
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const path = require('path');

class Windows extends EventEmitter {
  constructor(script) { super(); this.script = script; this.espera = new Map(); this.seq = 0; this.quedas = 0; this.fechando = false; }
  abrir() {
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const p = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', this.script], { windowsHide: true });
    this.proc = p;
    let resto = '';
    p.stdout.on('data', (d) => {
      const linhas = (resto + d.toString('utf8')).split('\n');
      resto = linhas.pop();
      for (const l of linhas) {
        let m; try { m = JSON.parse(l); } catch { continue; }
        if (m.ev) { if (m.ev === 'pronto') this.quedas = 0; this.emit(m.ev, m); continue; }
        const f = this.espera.get(m.id); this.espera.delete(m.id); if (f) f(m);
      }
    });
    p.stderr.on('data', (d) => this.emit('erro', d.toString('utf8').trim()));
    p.stdin.on('error', () => {});
    p.on('error', (e) => this.emit('erro', e.message));
    p.on('close', () => {
      for (const f of this.espera.values()) f({ ok: false, erro: 'the Windows helper closed' });
      this.espera.clear();
      if (this.fechando) return;
      if (++this.quedas <= 5) setTimeout(() => this.abrir(), 1500 * this.quedas); else this.emit('erro', 'the Windows helper keeps closing');
    });
  }
  pedir(cmd, dados = {}, ms = 15000) {
    return new Promise((ok, falha) => {
      const id = ++this.seq;
      const t = setTimeout(() => { this.espera.delete(id); falha(new Error('Windows took too long to answer')); }, ms);
      this.espera.set(id, (r) => { clearTimeout(t); if (r.ok) ok(r); else falha(new Error(r.erro)); });
      this.proc.stdin.write(`${JSON.stringify({ id, cmd, ...dados })}\n`);
    });
  }
  fechar() { this.fechando = true; try { this.proc.stdin.end(); } catch {} }
}
module.exports = { Windows };
