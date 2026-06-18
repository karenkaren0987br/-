export class QTE {
  constructor(options = {}) {
    this.active = false;
    this.result = null;

    this.duration = options.duration || 240;
    this.pressesRequired = options.pressesRequired || 10;
    this.keyPool = options.keyPool || ['KeyE', 'Space', 'KeyF', 'KeyR'];

    this.key = null;
    this.timer = 0;
    this.presses = 0;
    this.onSuccess = options.onSuccess || null;
    this.onFailure = options.onFailure || null;

    this._keyLabel = null;
    this._inputHandler = null;
  }

  start() {
    this.active = true;
    this.result = null;
    this.key = this.keyPool[Math.floor(Math.random() * this.keyPool.length)];
    this._keyLabel = this._labelForKey(this.key);
    this.timer = this.duration;
    this.presses = 0;
  }

  handleKeyPress(code) {
    if (!this.active) return false;
    if (code === this.key) {
      this.presses++;
      return true;
    }
    return false;
  }

  update(dt = 1) {
    if (!this.active) return;
    this.timer -= dt;
    if (this.presses >= this.pressesRequired) {
      this.active = false;
      this.result = 'success';
      if (this.onSuccess) this.onSuccess();
      return;
    }
    if (this.timer <= 0) {
      this.active = false;
      this.result = 'failure';
      if (this.onFailure) this.onFailure();
    }
  }

  get progress() {
    return Math.min(1, this.presses / this.pressesRequired);
  }

  get timeLeft() {
    return Math.max(0, this.timer);
  }

  get timeProgress() {
    return Math.max(0, this.timer / this.duration);
  }

  draw(ctx, W, H) {
    if (!this.active) return;

    ctx.save();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;

    ctx.shadowColor = '#FFD700';
    ctx.shadowBlur = 30;

    ctx.fillStyle = 'rgba(10, 10, 30, 0.92)';
    ctx.beginPath();
    ctx.roundRect(cx - 160, cy - 100, 320, 200, 14);
    ctx.fill();

    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.roundRect(cx - 160, cy - 100, 320, 200, 14);
    ctx.stroke();

    ctx.shadowBlur = 0;

    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ФИНИШЕР!', cx, cy - 72);

    ctx.fillStyle = '#ff4444';
    ctx.font = 'bold 40px "Courier New", monospace';
    ctx.fillText('☠', cx, cy - 36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '18px "Courier New", monospace';
    ctx.fillText('Нажимай', cx, cy - 4);

    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 42px "Courier New", monospace';
    ctx.shadowColor = '#FFD700';
    ctx.shadowBlur = 20;
    ctx.fillText(this._keyLabel, cx, cy + 36);
    ctx.shadowBlur = 0;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '14px "Courier New", monospace';
    ctx.fillText(`(${this.presses}/${this.pressesRequired})`, cx, cy + 68);

    const barW = 240;
    const barH = 10;
    const barX = cx - barW / 2;
    const barY = cy + 80;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(barX, barY, barW, barH);

    ctx.fillStyle = '#44ff88';
    ctx.fillRect(barX, barY, barW * this.progress, barH);

    const timeBarY = barY + barH + 6;
    const timePct = this.timeProgress;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(barX, timeBarY, barW, 4);
    ctx.fillStyle = timePct > 0.3 ? '#FFD700' : '#ff4444';
    ctx.fillRect(barX, timeBarY, barW * timePct, 4);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.font = '10px "Courier New", monospace';
    ctx.fillText('Осталось: ' + Math.ceil(this.timeLeft / 60) + 'с', cx, timeBarY + 16);

    ctx.restore();
  }

  _labelForKey(code) {
    const map = {
      'KeyE': 'E',
      'KeyF': 'F',
      'KeyR': 'R',
      'KeyQ': 'Q',
      'Space': 'ПРОБЕЛ',
      'Enter': 'ENTER',
    };
    return map[code] || code.replace('Key', '');
  }
}
