// ============================================================================
// [BOSS] 사이다 반격 v0.1.3 - 60fps Canvas Combat Engine (deltaTime 보정)
// * BUG-001 반영: 임원(exec)·부장(director) 악역 비주얼 대폭 강화
//   (각진 턱선·팔자/미간 주름·날카로운 눈매·번쩍이는 안경·비열한 미소·검붉은 오라·피격 시 안경 삐뚤어짐)
// * 60fps 루프 내부에는 순수 물리·렌더링만 수행하고 외부 브리지 호출 완전 분리
// ============================================================================
class BossGameEngine {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks || {};

    this.running = false;
    this.paused = true; // Starts paused until user clicks Start on Title Screen (BUG-003)
    this.lastTime = 0;

    // Combat runtime state
    this.stage = 1;
    this.isOvertime = false;
    this.bossMaxHp = 100;
    this.bossHp = 100;
    this.playerMental = 100;
    this.combo = 0;
    this.fever = 0;
    this.feverTimer = 0;

    // Timing gauge state (0.0 to 1.0)
    this.cursor = 0.5;
    this.cursorDir = 1;
    this.targetCenter = 0.5;

    // Juice / FX state
    this.hitstopMs = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
    this.bossHitAnim = 0;
    this.glassesTilt = 0;
    this.glassesCracked = false;
    this.bossExpr = "smug"; // smug | shocked | dizzy | ko
    this.bossSpeech = "";
    this.counterSpeech = "";
    this.speechTimer = 0;
    this.overtimeAttackTimer = 0;
    this.bossIdlePhase = 0;

    this.particles = [];
    this.floatingTexts = [];
    this.projectiles = [];

    this.bossName = "최상무";
    this.bossRankIndex = 3;
    this.upgrades = { power: 0, gauge: 0, reward: 0 };
    this.hiddenCritUnlocked = false;
  }

  configureFromState(state) {
    this.stage = state.stage;
    this.bossName = state.bossName;
    this.bossRankIndex = state.bossRankIndex;
    this.upgrades = { ...state.upgrades };
    this.hiddenCritUnlocked = Boolean(state.hiddenCritUnlocked);
    this.setupStage(this.stage);
  }

  setupStage(stageNum) {
    const cfg = window.BALANCE_CONFIG;
    this.stage = stageNum;
    this.isOvertime = (stageNum % cfg.overtimeStageInterval) === 0;

    const baseHp = cfg.baseBossHp * Math.pow(cfg.hpGrowthRate, stageNum - 1);
    this.bossMaxHp = Math.round(this.isOvertime ? baseHp * cfg.overtimeHpMultiplier : baseHp);
    this.bossHp = this.bossMaxHp;
    this.playerMental = cfg.playerMaxMental;
    this.overtimeAttackTimer = cfg.overtimeBossAttackIntervalSec;
    this.projectiles = [];
    this.bossExpr = "smug";
    this.glassesTilt = 0;
    this.glassesCracked = false;
    this.targetCenter = 0.25 + Math.random() * 0.5;

    const rank = window.BOSS_RANKS[this.bossRankIndex] || window.BOSS_RANKS[3];
    this.bossSpeech = this.isOvertime
      ? "⚠️ 야근 방어전! 오늘 못 간다, 끝까지 남아서 해!"
      : rank.lines[Math.floor(Math.random() * rank.lines.length)];
    this.counterSpeech = "";
    this.speechTimer = 3.5;

    this._emitHud();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(rawDt);
      this.render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
  }

  getGaugeZones() {
    const cfg = window.BALANCE_CONFIG;
    const bonus = (this.upgrades.gauge || 0) * cfg.upgradeEffects.gaugeZonePerLevel;
    const perfectHalf = Math.min(0.18, (cfg.perfectZoneWidth + bonus) / 2);
    const goodHalf = Math.min(0.32, (cfg.goodZoneWidth + bonus * 1.4) / 2);
    return {
      center: this.targetCenter,
      perfectMin: Math.max(0.03, this.targetCenter - perfectHalf),
      perfectMax: Math.min(0.97, this.targetCenter + perfectHalf),
      goodMin: Math.max(0.01, this.targetCenter - goodHalf),
      goodMax: Math.min(0.99, this.targetCenter + goodHalf)
    };
  }

  triggerCounterAttack() {
    if (this.paused || this.bossHp <= 0 || this.playerMental <= 0) return;

    const cfg = window.BALANCE_CONFIG;
    const zones = this.getGaugeZones();
    let grade = "MISS";

    if (this.cursor >= zones.perfectMin && this.cursor <= zones.perfectMax) {
      grade = "PERFECT";
    } else if (this.cursor >= zones.goodMin && this.cursor <= zones.goodMax) {
      grade = "GOOD";
    }

    const rank = window.BOSS_RANKS[this.bossRankIndex] || window.BOSS_RANKS[3];

    if (grade === "MISS") {
      this.combo = 0;
      this.shakeTime = 0.16;
      this.shakeMag = 6;
      window.SoundFX.playHit("MISS", 0);
      this._spawnFloatingText(this.canvas.width * 0.5, 290, "빗나감! 앗...", "#94a3b8", 22);
      if (this.isOvertime) {
        this.playerMental = Math.max(0, this.playerMental - Math.round(cfg.overtimeBossDamage * 0.6));
      }
      this._emitHud();
      if (this.playerMental <= 0) {
        this._handleStageFail();
      }
      return;
    }

    // Successful Counter Hit!
    this.combo += 1;
    const baseAtk = cfg.baseAttackDamage + (this.upgrades.power || 0) * cfg.upgradeEffects.powerPerLevel;
    const gradeMult = grade === "PERFECT" ? cfg.perfectMultiplier : cfg.goodMultiplier;
    const comboMult = 1 + Math.min(cfg.maxComboBonus, (this.combo - 1) * cfg.comboBonusPerHit);
    const feverMult = this.feverTimer > 0 ? cfg.feverDamageMultiplier : 1.0;

    let hiddenProc = false;
    let hiddenMult = 1.0;
    if (this.hiddenCritUnlocked && grade === "PERFECT" && Math.random() < 0.35) {
      hiddenProc = true;
      hiddenMult = 2.0;
    }

    const finalDmg = Math.round(baseAtk * gradeMult * comboMult * feverMult * hiddenMult);
    this.bossHp = Math.max(0, this.bossHp - finalDmg);

    // Clear incoming overtime projectiles on PERFECT
    if (this.isOvertime && grade === "PERFECT" && this.projectiles.length > 0) {
      this.projectiles.forEach((p) => this._spawnParticles(p.x, p.y, "#38bdf8", 10));
      this.projectiles = [];
    }

    // Fever Gauge Accumulation
    if (this.feverTimer <= 0) {
      this.fever += grade === "PERFECT" ? cfg.feverGainPerfect : cfg.feverGainGood;
      if (this.fever >= cfg.feverThreshold) {
        this.fever = cfg.feverThreshold;
        this.feverTimer = cfg.feverDurationSec;
        window.SoundFX.playFever();
        this._spawnFloatingText(this.canvas.width * 0.5, 165, "🫧 사이다 피버 폭발!! 🫧", "#38bdf8", 26);
        this._spawnParticles(this.canvas.width * 0.5, 220, "#38bdf8", 34);
      }
    }

    // Visual & Audio Juice + Glasses Tilt/Crack on Villain Bosses
    window.SoundFX.playHit(grade, this.combo);
    this.bossHitAnim = 1.0;
    if (grade === "PERFECT") {
      this.glassesTilt = (Math.random() > 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.16);
      if (this.bossHp <= this.bossMaxHp * 0.45) {
        this.glassesCracked = true;
      }
    } else {
      this.glassesTilt = (Math.random() > 0.5 ? 1 : -1) * 0.12;
    }
    if (this.bossHp <= 0) {
      this.glassesTilt = 0.42;
      this.glassesCracked = true;
    }

    this.bossExpr = this.bossHp <= 0 ? "ko" : (grade === "PERFECT" ? "shocked" : "dizzy");
    this.shakeTime = grade === "PERFECT" ? 0.22 : 0.12;
    this.shakeMag = grade === "PERFECT" ? (hiddenProc ? 14 : 9) : 4;
    if (grade === "PERFECT") {
      this.hitstopMs = cfg.hitstopMsCritical;
    }

    const cx = this.canvas.width * 0.5;
    const cy = 225;
    this._spawnParticles(cx, cy, hiddenProc ? "#facc15" : (grade === "PERFECT" ? "#38bdf8" : "#fb923c"), grade === "PERFECT" ? 26 : 12);

    const shout = hiddenProc
      ? `💥 사이다 폭주 2X! -${finalDmg}`
      : (grade === "PERFECT" ? `⚡ 팩트폭격! -${finalDmg}` : `사이다 반격 -${finalDmg}`);
    this._spawnFloatingText(
      cx + (Math.random() - 0.5) * 60,
      cy - 30,
      shout,
      hiddenProc ? "#facc15" : (grade === "PERFECT" ? "#38bdf8" : "#f8fafc"),
      hiddenProc ? 27 : (grade === "PERFECT" ? 24 : 19)
    );

    this.targetCenter = 0.2 + Math.random() * 0.6;
    this.counterSpeech = rank.counterLines[Math.floor(Math.random() * rank.counterLines.length)];
    this.speechTimer = 1.6;

    if (this.cb.onDamage) {
      this.cb.onDamage(finalDmg, this.combo);
    }

    this._emitHud();

    if (this.bossHp <= 0) {
      this._handleStageClear();
    }
  }

  _handleStageClear() {
    this.paused = true;
    this.bossExpr = "ko";
    window.SoundFX.playStageClear();
    this._spawnParticles(this.canvas.width * 0.5, 220, "#facc15", 45);
    this._spawnParticles(this.canvas.width * 0.5, 220, "#38bdf8", 35);

    const cfg = window.BALANCE_CONFIG;
    const baseReward = cfg.baseStageReward + (this.stage - 1) * cfg.rewardGrowthPerStage;
    const bonusMult = 1 + (this.upgrades.reward || 0) * cfg.upgradeEffects.rewardPctPerLevel;
    const overtimeBonus = this.isOvertime ? 1.5 : 1.0;
    const rewardPoints = Math.round(baseReward * bonusMult * overtimeBonus);

    if (this.cb.onStageClear) {
      this.cb.onStageClear({
        stage: this.stage,
        rewardPoints,
        isOvertime: this.isOvertime,
        bestCombo: this.combo
      });
    }
  }

  _handleStageFail() {
    this.paused = true;
    if (this.cb.onStageFail) {
      this.cb.onStageFail({ stage: this.stage });
    }
  }

  _emitHud() {
    if (this.cb.onHudUpdate) {
      this.cb.onHudUpdate({
        stage: this.stage,
        isOvertime: this.isOvertime,
        bossHp: this.bossHp,
        bossMaxHp: this.bossMaxHp,
        playerMental: this.playerMental,
        combo: this.combo,
        fever: this.fever,
        feverActive: this.feverTimer > 0
      });
    }
  }

  _spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 260;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 3 + Math.random() * 6,
        color,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85
      });
    }
  }

  _spawnFloatingText(x, y, text, color, size = 22) {
    this.floatingTexts.push({
      x,
      y,
      vy: -75,
      text,
      color,
      size,
      life: 0.95,
      maxLife: 0.95
    });
  }

  update(dt) {
    if (this.hitstopMs > 0) {
      this.hitstopMs -= dt * 1000;
      return;
    }

    this.bossIdlePhase += dt * 3.2;
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.bossHitAnim > 0) this.bossHitAnim = Math.max(0, this.bossHitAnim - dt * 4.5);
    if (this.bossHp > 0 && Math.abs(this.glassesTilt) > 0.005) {
      this.glassesTilt *= Math.pow(0.25, dt);
    }
    if (this.speechTimer > 0) {
      this.speechTimer -= dt;
      if (this.speechTimer <= 0 && this.bossHp > 0) {
        this.bossExpr = "smug";
      }
    }

    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 380 * dt;
      return p.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((t) => {
      t.life -= dt;
      t.y += t.vy * dt;
      return t.life > 0;
    });

    if (this.paused) return;

    const cfg = window.BALANCE_CONFIG;

    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.fever = (this.feverTimer / cfg.feverDurationSec) * cfg.feverThreshold;
      this._emitHud();
    }

    const speed = Math.min(
      cfg.gaugeMaxSpeed,
      cfg.gaugeBaseSpeed + (this.stage - 1) * cfg.gaugeSpeedPerStage + (this.isOvertime ? 0.25 : 0)
    );
    this.cursor += this.cursorDir * speed * dt;
    if (this.cursor >= 1) {
      this.cursor = 1;
      this.cursorDir = -1;
    } else if (this.cursor <= 0) {
      this.cursor = 0;
      this.cursorDir = 1;
    }

    if (this.isOvertime && this.bossHp > 0) {
      this.overtimeAttackTimer -= dt;
      if (this.overtimeAttackTimer <= 0) {
        this.overtimeAttackTimer = Math.max(1.5, cfg.overtimeBossAttackIntervalSec - this.stage * 0.04);
        const labels = ["야근 지시!", "주말 카톡!", "급한 수정!", "갑작스런 회식!"];
        this.projectiles.push({
          x: this.canvas.width * (0.25 + Math.random() * 0.5),
          y: 230,
          vy: 120,
          label: labels[Math.floor(Math.random() * labels.length)]
        });
        window.SoundFX.playBossAttack();
      }

      this.projectiles = this.projectiles.filter((p) => {
        p.y += p.vy * dt;
        if (p.y >= 385) {
          this.playerMental = Math.max(0, this.playerMental - cfg.overtimeBossDamage);
          this.shakeTime = 0.2;
          this.shakeMag = 8;
          this._spawnFloatingText(p.x, 360, `멘탈 -${cfg.overtimeBossDamage}!`, "#ef4444", 20);
          this._emitHud();
          if (this.playerMental <= 0) {
            this._handleStageFail();
          }
          return false;
        }
        return true;
      });
    }
  }

  render() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    ctx.save();
    if (this.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * 2 * this.shakeMag;
      const dy = (Math.random() - 0.5) * 2 * this.shakeMag;
      ctx.translate(dx, dy);
    }

    const rank = window.BOSS_RANKS[this.bossRankIndex] || window.BOSS_RANKS[3];
    const isExecVillain = rank.id === "exec" || (rank.villainLevel || 1) >= 3;

    // Background Office Wall / Fever / Villain Aura
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (this.feverTimer > 0) {
      bg.addColorStop(0, "#0c4a6e");
      bg.addColorStop(1, "#1e1b4b");
    } else if (this.isOvertime || isExecVillain) {
      bg.addColorStop(0, isExecVillain ? "#2e0824" : "#3b0764");
      bg.addColorStop(1, "#0f172a");
    } else {
      bg.addColorStop(0, "#1e293b");
      bg.addColorStop(1, "#0f172a");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle office window grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 2;
    for (let x = 40; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }

    // Office Desk (Executive mahogany desk for exec rank!)
    ctx.fillStyle = isExecVillain ? "#3f1d2e" : "#334155";
    ctx.fillRect(0, 315, W, 115);
    ctx.fillStyle = isExecVillain ? "#be123c" : "#475569";
    ctx.fillRect(0, 315, W, 10);

    // Draw Boss Character
    this._drawBoss(ctx, W * 0.5, 220);

    // Speech Bubbles
    if (this.bossSpeech && this.bossHp > 0) {
      this._drawSpeechBubble(
        ctx,
        W * 0.5,
        62,
        this.bossSpeech,
        isExecVillain ? "#ffe4e6" : "#f8fafc",
        isExecVillain ? "#881337" : "#0f172a"
      );
    }
    if (this.counterSpeech && this.speechTimer > 0) {
      this._drawSpeechBubble(ctx, W * 0.5, 344, `💬 "${this.counterSpeech}"`, "#0284c7", "#ffffff");
    }

    // Overtime Projectiles
    this.projectiles.forEach((p) => {
      ctx.save();
      ctx.fillStyle = "#ef4444";
      ctx.strokeStyle = "#fef08a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x - 52, p.y - 16, 104, 32, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`💣 ${p.label}`, p.x, p.y + 5);
      ctx.restore();
    });

    // Timing Gauge Bar
    this._drawTimingGauge(ctx, 26, H - 56, W - 52, 34);

    // Particles
    this.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Floating Damage / Onomatopoeia Texts
    this.floatingTexts.forEach((t) => {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = `900 ${t.size}px sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#0f172a";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    });
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  _drawBoss(ctx, cx, cy) {
    const rank = window.BOSS_RANKS[this.bossRankIndex] || window.BOSS_RANKS[3];
    const isExecVillain = rank.id === "exec" || (rank.villainLevel || 1) >= 3;
    const isSeniorVillain = (rank.villainLevel || 1) >= 2;
    const bob = Math.sin(this.bossIdlePhase) * 4;
    const hitOffset = this.bossHitAnim * 16 * (Math.random() > 0.5 ? 1 : -1);
    const scaleY = 1 - this.bossHitAnim * 0.1;

    ctx.save();
    ctx.translate(cx + hitOffset, cy + bob);
    ctx.scale(1 + this.bossHitAnim * 0.08, scaleY);

    // Dark Villain Menacing Aura for Executive / Overtime
    if (isExecVillain || this.isOvertime) {
      const pulse = Math.sin(this.bossIdlePhase * 2.4) * 6;
      const auraGrad = ctx.createRadialGradient(0, -5, 30, 0, -5, 112 + pulse);
      auraGrad.addColorStop(0, isExecVillain ? "rgba(225, 29, 72, 0.36)" : "rgba(239, 68, 68, 0.28)");
      auraGrad.addColorStop(0.65, "rgba(136, 19, 55, 0.16)");
      auraGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, -5, 112 + pulse, 0, Math.PI * 2);
      ctx.fill();

      // Jagged Villain Pressure Spikes behind Executive
      if (isExecVillain && this.bossHp > 0) {
        ctx.strokeStyle = "rgba(244, 63, 94, 0.55)";
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + this.bossIdlePhase * 0.35;
          const r1 = 68;
          const r2 = 88 + Math.sin(this.bossIdlePhase * 3 + i) * 6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r1, -10 + Math.sin(ang) * r1);
          ctx.lineTo(Math.cos(ang) * r2, -10 + Math.sin(ang) * r2);
          ctx.stroke();
        }
      }
    }

    // Suit Shoulders (Broader padded shoulder pads for Executive)
    ctx.fillStyle = rank.suitColor || "#1e293b";
    ctx.beginPath();
    if (isExecVillain) {
      ctx.moveTo(-76, 44);
      ctx.lineTo(-56, 30);
      ctx.lineTo(56, 30);
      ctx.lineTo(76, 44);
      ctx.lineTo(70, 106);
      ctx.lineTo(-70, 106);
      ctx.closePath();
    } else {
      ctx.roundRect(-64, 34, 128, 72, 26);
    }
    ctx.fill();
    ctx.strokeStyle = rank.accentColor;
    ctx.lineWidth = isExecVillain ? 3.5 : 3;
    ctx.stroke();

    // Executive Gold Lapel Pin
    if (isExecVillain) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(-40, 56, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // White shirt V & Tie
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.moveTo(-22, 34);
    ctx.lineTo(22, 34);
    ctx.lineTo(0, 82);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = rank.tieColor;
    ctx.beginPath();
    ctx.moveTo(-7, 38);
    ctx.lineTo(7, 38);
    ctx.lineTo(10, 86);
    ctx.lineTo(0, 96);
    ctx.lineTo(-10, 86);
    ctx.closePath();
    ctx.fill();

    // Head Shape (Angular jawline & gaunt cheekbones for Executive Villain!)
    ctx.fillStyle = this.bossHitAnim > 0.2 ? "#fca5a5" : (isExecVillain ? "#f5c29b" : "#fed7aa");
    ctx.beginPath();
    if (isExecVillain) {
      ctx.moveTo(-48, -28);
      ctx.quadraticCurveTo(-50, -62, 0, -62);
      ctx.quadraticCurveTo(50, -62, 48, -28);
      ctx.lineTo(52, -4);
      ctx.lineTo(38, 28);
      ctx.lineTo(0, 44);
      ctx.lineTo(-38, 28);
      ctx.lineTo(-52, -4);
      ctx.closePath();
    } else {
      ctx.arc(0, -10, 50, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Hair style by rank
    ctx.fillStyle = "#1e293b";
    if (rank.hairStyle === "balding") {
      ctx.beginPath();
      ctx.arc(-44, -18, 12, 0, Math.PI * 2);
      ctx.arc(44, -18, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 3;
      [-8, 0, 8].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(ox, -58);
        ctx.quadraticCurveTo(ox + 6, -70, ox + 12, -56);
        ctx.stroke();
      });
    } else if (rank.hairStyle === "slick_villain") {
      // Sharp slicked-back silver-black executive hair with widow's peak
      ctx.fillStyle = "#1e1b2e";
      ctx.beginPath();
      ctx.moveTo(-49, -20);
      ctx.quadraticCurveTo(-52, -65, 0, -64);
      ctx.quadraticCurveTo(52, -65, 49, -20);
      ctx.lineTo(36, -34);
      ctx.lineTo(14, -40);
      ctx.lineTo(0, -28); // Sharp widow's peak!
      ctx.lineTo(-14, -40);
      ctx.lineTo(-36, -34);
      ctx.closePath();
      ctx.fill();
      // Silver temple streaks
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-46, -24);
      ctx.lineTo(-42, -42);
      ctx.moveTo(46, -24);
      ctx.lineTo(42, -42);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, -20, 49, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
    }

    // Villain Wrinkles (Glabella frown lines + Nasolabial folds + Cheekbone shadows)
    if (isSeniorVillain) {
      ctx.strokeStyle = isExecVillain ? "rgba(127, 29, 29, 0.58)" : "rgba(120, 53, 15, 0.42)";
      ctx.lineWidth = 2.2;
      // Glabella (미간 주름)
      ctx.beginPath();
      ctx.moveTo(-4, -27);
      ctx.lineTo(-4, -18);
      ctx.moveTo(4, -27);
      ctx.lineTo(4, -18);
      ctx.stroke();

      // Nasolabial folds (팔자주름)
      ctx.beginPath();
      ctx.moveTo(-22, 2);
      ctx.quadraticCurveTo(-30, 14, -26, 25);
      ctx.moveTo(22, 2);
      ctx.quadraticCurveTo(30, 14, 26, 25);
      ctx.stroke();

      if (isExecVillain) {
        // Under-eye dark bags & gaunt cheek lines
        ctx.beginPath();
        ctx.arc(-18, -7, 10, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(18, -7, 10, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }

    // Face Expressions
    ctx.strokeStyle = "#0f172a";
    ctx.fillStyle = "#0f172a";
    ctx.lineWidth = 3.5;

    if (this.bossExpr === "ko") {
      [[-20, -14], [20, -14]].forEach(([ex, ey]) => {
        ctx.beginPath();
        ctx.moveTo(ex - 7, ey - 7);
        ctx.lineTo(ex + 7, ey + 7);
        ctx.moveTo(ex + 7, ey - 7);
        ctx.lineTo(ex - 7, ey + 7);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.arc(0, 16, 12, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.bossExpr === "shocked") {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-18, -14, 9, 0, Math.PI * 2);
      ctx.arc(18, -14, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(-18, -14, 3, 0, Math.PI * 2);
      ctx.arc(18, -14, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 16, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.bossExpr === "dizzy") {
      ctx.beginPath();
      ctx.moveTo(-24, -20);
      ctx.lineTo(-12, -14);
      ctx.lineTo(-24, -8);
      ctx.moveTo(24, -20);
      ctx.lineTo(12, -14);
      ctx.lineTo(24, -8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 16);
      ctx.quadraticCurveTo(0, 6, 12, 16);
      ctx.stroke();
    } else {
      // Smug Villain Expression
      if (isExecVillain) {
        // Steep villain eyebrows
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(-33, -27);
        ctx.lineTo(-7, -17);
        ctx.moveTo(33, -27);
        ctx.lineTo(7, -17);
        ctx.stroke();

        // Sharp narrowed predatory eyes with crimson glint
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(-28, -15);
        ctx.lineTo(-9, -12);
        ctx.lineTo(-12, -7);
        ctx.lineTo(-26, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(28, -15);
        ctx.lineTo(9, -12);
        ctx.lineTo(12, -7);
        ctx.lineTo(26, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#be123c";
        ctx.beginPath();
        ctx.arc(-18, -11, 3.2, 0, Math.PI * 2);
        ctx.arc(18, -11, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Crooked wicked villain smirk + tooth glint
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-20, 17);
        ctx.quadraticCurveTo(2, 13, 24, 6);
        ctx.stroke();

        // Wicked grin teeth & gold tooth sparkle
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.moveTo(8, 12);
        ctx.lineTo(21, 7);
        ctx.lineTo(17, 15);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.fillRect(13, 10, 4, 4);
      } else {
        ctx.beginPath();
        ctx.moveTo(-28, -24);
        ctx.lineTo(-8, -18);
        ctx.moveTo(28, -24);
        ctx.lineTo(8, -18);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-17, -11, 4.5, 0, Math.PI * 2);
        ctx.arc(17, -11, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-14, 14);
        ctx.quadraticCurveTo(0, 22, 16, 10);
        ctx.stroke();
      }
    }

    // Villain Glasses (with hit-tilt & crack physics!)
    if (rank.glasses && rank.glasses !== "none") {
      this._drawVillainGlasses(ctx, rank.glasses);
    }

    // Nameplate on desk
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = rank.accentColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-72, 86, 144, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isExecVillain ? "#fda4af" : "#f8fafc";
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${this.bossName} (${rank.rankTitle})`, 0, 105);

    ctx.restore();
  }

  _drawVillainGlasses(ctx, style) {
    ctx.save();
    ctx.translate(0, -12);
    ctx.rotate(this.glassesTilt);

    if (style === "gold_sharp") {
      // Sharp angular gold-rimmed executive villain glasses
      ctx.fillStyle = "rgba(225, 29, 72, 0.16)";
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2.6;

      // Left angular lens
      ctx.beginPath();
      ctx.moveTo(-33, -7);
      ctx.lineTo(-6, -4);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-31, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right angular lens
      ctx.beginPath();
      ctx.moveTo(33, -7);
      ctx.lineTo(6, -4);
      ctx.lineTo(8, 7);
      ctx.lineTo(31, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Nose bridge
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(6, -3);
      ctx.stroke();

      // Anime Villain Glint Slash on lens
      if (this.bossExpr === "smug") {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-26, -5);
        ctx.lineTo(-18, 4);
        ctx.moveTo(14, -4);
        ctx.lineTo(22, 5);
        ctx.stroke();
      }
    } else if (style === "horn") {
      // Thick horn-rimmed director glasses
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-32, -7, 25, 14, 3);
      ctx.roundRect(7, -7, 25, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(7, -2);
      ctx.stroke();
    } else if (style === "half") {
      // Half-rim manager glasses
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-18, 0, 10, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(18, 0, 10, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
    }

    // Cracked lens effect when damaged
    if (this.glassesCracked) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.lineTo(20, 1);
      ctx.lineTo(27, -2);
      ctx.moveTo(20, 1);
      ctx.lineTo(17, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawSpeechBubble(ctx, cx, cy, text, bgColor, textColor) {
    ctx.save();
    ctx.font = "bold 13px sans-serif";
    const maxW = this.canvas.width - 36;
    const measured = Math.min(maxW, Math.max(180, ctx.measureText(text).width + 28));
    const x = cx - measured / 2;
    const y = cy - 20;

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(x, y, measured, 36, 14);
    ctx.fill();

    ctx.fillStyle = textColor;
    ctx.textAlign = "center";
    let display = text;
    if (ctx.measureText(display).width > maxW - 22) {
      display = display.slice(0, 24) + "...";
    }
    ctx.fillText(display, cx, cy + 3);
    ctx.restore();
  }

  _drawTimingGauge(ctx, x, y, w, h) {
    const zones = this.getGaugeZones();

    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    const gx = x + zones.goodMin * w;
    const gw = (zones.goodMax - zones.goodMin) * w;
    ctx.fillStyle = "rgba(251, 146, 60, 0.72)";
    ctx.fillRect(gx, y + 3, gw, h - 6);

    const px = x + zones.perfectMin * w;
    const pw = (zones.perfectMax - zones.perfectMin) * w;
    ctx.fillStyle = this.feverTimer > 0 ? "#facc15" : "#38bdf8";
    ctx.fillRect(px, y + 3, pw, h - 6);

    ctx.fillStyle = "#0f172a";
    ctx.font = "900 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CRITICAL", px + pw / 2, y + h / 2 + 4);

    const curX = x + this.cursor * w;
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(curX - 5, y - 6, 10, h + 12, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

window.BossGameEngine = BossGameEngine;
