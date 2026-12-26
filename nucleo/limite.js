// Fila com freio para o site de trade: uma chamada por vez, parando antes do limite que o próprio site informa.
'use strict';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

class Limite {
  // regras: [[máximo, segundos], ...] até o site dizer as dele
  constructor(regras, { margem = 0.7, esperaMaxima = 60000, agora = Date.now, esperar = dormir } = {}) {
    Object.assign(this, { regras, margem, esperaMaxima, agora, esperar });
    this.usos = [];
    this.ate = 0;
    this.fila = Promise.resolve();
  }
  // a margem deixa espaço para o navegador e outros overlays; nas janelas de horas ela custaria caro, então sobra só uma
  teto(max, seg) { return Math.max(1, seg > 600 ? max - 1 : Math.floor(max * this.margem)); }
  // quantas chamadas ainda cabem na janela mais comprida: { restam, segundos }
  sobra() {
    const [max, seg] = this.regras.reduce((a, b) => (b[1] > a[1] ? b : a));
    const minhas = this.usos.filter((u) => this.agora() - u < seg * 1000).length;
    return { restam: Math.max(0, this.teto(max, seg) - Math.max(minhas, this.contado?.seg === seg ? this.contado.usado : 0)), segundos: seg };
  }
  falta() {
    const t = this.agora();
    let ms = Math.max(0, this.ate - t);
    for (const [max, seg] of this.regras) {
      const teto = this.teto(max, seg), dentro = this.usos.filter((u) => t - u < seg * 1000);
      if (dentro.length >= teto) ms = Math.max(ms, dentro[dentro.length - teto] + seg * 1000 - t + 200);
    }
    return ms;
  }
  // cabeçalhos do site: "5:10:60,15:60:300" (máximo:janela:castigo) e o estado "1:10:0,1:60:0" (usado:janela:castigo)
  aprender(cabecalhos) {
    const regra = cabecalhos.get('x-rate-limit-ip'), estado = cabecalhos.get('x-rate-limit-ip-state');
    if (regra) this.regras = regra.split(',').map((r) => r.split(':').slice(0, 2).map(Number)).filter(([a, b]) => a > 0 && b > 0);
    if (!estado) return;
    const t = this.agora();
    estado.split(',').forEach((e, i) => {
      const [usado, janela, castigo] = e.split(':').map(Number), max = (this.regras[i] || [Infinity])[0];
      if (!(this.contado?.seg > janela)) this.contado = { usado, seg: janela };
      if (castigo > 0) this.ate = Math.max(this.ate, t + castigo * 1000);
      // o navegador e outros overlays gastam o mesmo limite, então o número do site manda na conta daqui
      // uma vaga abre quando a minha chamada mais velha sai da janela
      else if (usado >= this.teto(max, janela)) this.ate = Math.max(this.ate, Math.min(...this.usos.filter((u) => t - u < janela * 1000), t) + janela * 1000);
    });
  }
  usar(fn, aviso = () => {}) {
    const vez = this.fila.then(async () => {
      for (let ms = this.falta(); ms > 0; ms = this.falta()) {
        if (ms > this.esperaMaxima) throw Object.assign(new Error(`trade site limit reached, try again in ${ms > 90000 ? `${Math.ceil(ms / 60000)} min` : `${Math.ceil(ms / 1000)}s`}`), { calma: true, ms });
        aviso(Math.ceil(ms / 1000));
        await this.esperar(ms);
      }
      this.usos = this.usos.filter((u) => this.agora() - u < 6 * 3600000);
      this.usos.push(this.agora());
      const r = await fn();
      this.aprender(r.headers);
      if (r.status === 429) this.ate = Math.max(this.ate, this.agora() + (+r.headers.get('retry-after') || 60) * 1000);
      return r;
    });
    this.fila = vez.catch(() => {});
    return vez;
  }
}
module.exports = { Limite };
