// ============================================================================
// [BOSS] 사이다 반격 v0.1.3 - UI & CoreBridge Controller
// - BUG-002: 일반 스테이지 1.6초 자동 전환 + 상단 토글 + 매 3스테이지 야근 방어전 2배 보상 모달
// - BUG-003: 시작 페이지(#startScreen) 및 종료하기 페이지(#exitScreen) + 뒤로가기 대응
// ============================================================================
(function () {
  let state = window.CoreStorage.load();
  let engine = null;
  let pendingClearReward = 0;
  let autoAdvanceTimer = null;
  let autoAdvanceRaf = null;
  let activeScreen = "start"; // "start" | "game" | "exit"
  let previousScreenBeforeExit = "start";

  const sessionStats = {
    defeated: 0,
    bestCombo: 0,
    damage: 0,
    pointsEarned: 0
  };

  const $ = (id) => document.getElementById(id);

  function getUpgradeCost(key) {
    const cfg = window.BALANCE_CONFIG;
    const lv = state.upgrades[key] || 0;
    return Math.round(cfg.upgradeBaseCosts[key] * Math.pow(cfg.upgradeCostMultiplier, lv));
  }

  function showToast(msg) {
    const toast = $("toastBanner");
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function cancelAutoAdvance() {
    if (autoAdvanceTimer) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
    if (autoAdvanceRaf) {
      cancelAnimationFrame(autoAdvanceRaf);
      autoAdvanceRaf = null;
    }
    const banner = $("autoClearBanner");
    if (banner) banner.classList.remove("show");
  }

  function switchScreen(target) {
    cancelAutoAdvance();
    activeScreen = target;

    $("startScreen").style.display = target === "start" ? "flex" : "none";
    $("gameScreen").style.display = target === "game" ? "flex" : "none";
    $("exitScreen").style.display = target === "exit" ? "flex" : "none";

    if (engine) {
      engine.setPaused(target !== "game");
    }

    if (target === "start") {
      refreshStartScreen();
    } else if (target === "exit") {
      refreshExitScreen();
    }
  }

  function refreshStartScreen() {
    const rank = window.BOSS_RANKS[state.bossRankIndex] || window.BOSS_RANKS[3];
    $("startStageLabel").textContent = `STAGE ${state.stage}`;
    $("startPointsLabel").textContent = `${state.points.toLocaleString()} P`;
    $("startStreakLabel").textContent = `${state.attendance.streak}일 연속`;
    $("startDefeatedLabel").textContent = `${state.totalDefeated}명 격파`;
    $("startTargetBoss").textContent = `${state.bossName} (${rank.rankTitle}) · 악역도 ${rank.villainStars}`;
    $("startGameBtn").textContent = state.stage > 1
      ? `⚡ STAGE ${state.stage} 이어서 반격하기`
      : `⚡ STAGE 1 사이다 반격 시작`;
  }

  function refreshExitScreen() {
    $("exitSessionDefeated").textContent = `${sessionStats.defeated}명`;
    $("exitSessionCombo").textContent = `${sessionStats.bestCombo} COMBO`;
    $("exitSessionDamage").textContent = `${Math.floor(sessionStats.damage).toLocaleString()} DMG`;
    $("exitCurrentStage").textContent = `STAGE ${state.stage} · 보유 ${state.points.toLocaleString()} P`;
    $("exitDoneNotice").style.display = "none";
  }

  function openExitPage() {
    window.SoundFX.playClick();
    if (activeScreen !== "exit") {
      previousScreenBeforeExit = activeScreen;
    }
    window.CoreStorage.save(state);
    switchScreen("exit");
  }

  function showSimulatedAdModal(title, seconds = 3) {
    return new Promise((resolve) => {
      const modal = $("adSimModal");
      const titleEl = $("adSimTitle");
      const timerEl = $("adSimTimer");
      const closeBtn = $("adSimCloseBtn");

      titleEl.textContent = title;
      closeBtn.disabled = true;
      closeBtn.textContent = `닫기 (${seconds}초)`;
      timerEl.textContent = `테스트 광고 재생 중... ${seconds}초`;
      modal.classList.add("open");

      let remain = seconds;
      const interval = setInterval(() => {
        remain -= 1;
        if (remain <= 0) {
          clearInterval(interval);
          timerEl.textContent = "시청 완료! 보상이 지급됩니다.";
          closeBtn.disabled = false;
          closeBtn.textContent = "닫고 보상 받기";
        } else {
          timerEl.textContent = `테스트 광고 재생 중... ${remain}초`;
          closeBtn.textContent = `닫기 (${remain}초)`;
        }
      }, 1000);

      closeBtn.onclick = () => {
        modal.classList.remove("open");
        resolve(true);
      };
    });
  }

  function updateHeaderStats() {
    $("pointsDisplay").textContent = state.points.toLocaleString();
    $("streakDisplay").textContent = `${state.attendance.streak}일`;
    $("muteBtn").textContent = state.muted ? "🔇" : "🔊";
    $("hiddenSkillBadge").style.display = state.hiddenCritUnlocked ? "inline-flex" : "none";

    const autoBtn = $("autoAdvanceBtn");
    if (autoBtn) {
      autoBtn.textContent = state.autoAdvance ? "⏩ 자동진행 ON" : "⏸ 자동진행 OFF";
      autoBtn.classList.toggle("active", state.autoAdvance);
    }
    renderUpgradePanel();
  }

  function renderUpgradePanel() {
    const cfg = window.BALANCE_CONFIG;
    const items = [
      {
        key: "power",
        name: "팩트폭격 강화",
        desc: `기본 공격력 +${cfg.upgradeEffects.powerPerLevel}`,
        lv: state.upgrades.power
      },
      {
        key: "gauge",
        name: "칼퇴 집중력",
        desc: "크리티컬 판정 구간 확대",
        lv: state.upgrades.gauge
      },
      {
        key: "reward",
        name: "보너스 협상술",
        desc: `클리어 보상 +${Math.round(cfg.upgradeEffects.rewardPctPerLevel * 100)}%`,
        lv: state.upgrades.reward
      }
    ];

    const list = $("upgradeList");
    list.innerHTML = "";
    items.forEach((item) => {
      const cost = getUpgradeCost(item.key);
      const canBuy = state.points >= cost;
      const row = document.createElement("div");
      row.className = "upgrade-row";
      row.innerHTML = `
        <div>
          <div class="up-title">${item.name} <span class="lv-pill">Lv.${item.lv}</span></div>
          <div class="up-desc">${item.desc}</div>
        </div>
        <button class="btn-buy ${canBuy ? "" : "disabled"}" data-key="${item.key}">
          ⚡ ${cost.toLocaleString()}
        </button>
      `;
      list.appendChild(row);
    });

    list.querySelectorAll(".btn-buy").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-key");
        const cost = getUpgradeCost(key);
        if (state.points < cost) {
          showToast("사이다 포인트가 부족합니다!");
          return;
        }
        state.points -= cost;
        state.upgrades[key] = (state.upgrades[key] || 0) + 1;
        window.SoundFX.playUpgrade();
        if (engine) {
          engine.upgrades = { ...state.upgrades };
        }
        await window.CoreStorage.save(state);
        updateHeaderStats();
        showToast("업그레이드 완료! 타격감이 더 강해졌습니다!");
      });
    });
  }

  function renderBossPresets() {
    const container = $("presetGrid");
    container.innerHTML = "";
    window.BOSS_PRESETS.forEach((p) => {
      const btn = document.createElement("button");
      btn.className = "preset-chip";
      btn.textContent = `${p.label} (${p.name})`;
      btn.addEventListener("click", async () => {
        $("bossNameInput").value = p.name;
        $("bossRankSelect").value = String(p.rankIndex);
        state.bossName = p.name;
        state.bossRankIndex = p.rankIndex;
        await window.CoreStorage.save(state);
        engine.configureFromState(state);
        $("bossModal").classList.remove("open");
        if (activeScreen === "game") {
          engine.setPaused(false);
        } else {
          refreshStartScreen();
        }
        showToast(`타겟 변경: ${p.name}!`);
      });
      container.appendChild(btn);
    });
  }

  async function handleStageClear(info) {
    const cfg = window.BALANCE_CONFIG;
    pendingClearReward = info.rewardPoints;
    state.totalDefeated += 1;
    state.bestCombo = Math.max(state.bestCombo, info.bestCombo);
    state.adStats.stagesSinceInterstitial += 1;

    sessionStats.defeated += 1;
    sessionStats.bestCombo = Math.max(sessionStats.bestCombo, info.bestCombo);
    await window.CoreStorage.save(state);

    // BUG-002: 일반 스테이지 + 자동진행 ON + clearModalOnOvertimeOnly=true -> 1.6초 자동 전환!
    const shouldAutoAdvance =
      state.autoAdvance && (!cfg.clearModalOnOvertimeOnly || !info.isOvertime);

    if (shouldAutoAdvance) {
      const delaySec = cfg.autoAdvanceDelaySec || 1.6;
      const banner = $("autoClearBanner");
      const textEl = $("autoClearText");
      const fillEl = $("autoClearProgressFill");

      textEl.textContent = `🫧 STAGE ${info.stage} 격파! (+${pendingClearReward.toLocaleString()}P) · ${delaySec.toFixed(1)}초 후 자동 진행`;
      fillEl.style.width = "100%";
      banner.classList.add("show");

      const startTs = performance.now();
      const durationMs = delaySec * 1000;

      const animateBar = (now) => {
        if (!autoAdvanceTimer) return;
        const pct = Math.max(0, 100 - ((now - startTs) / durationMs) * 100);
        fillEl.style.width = `${pct}%`;
        if (pct > 0) {
          autoAdvanceRaf = requestAnimationFrame(animateBar);
        }
      };
      autoAdvanceRaf = requestAnimationFrame(animateBar);

      autoAdvanceTimer = setTimeout(async () => {
        cancelAutoAdvance();
        await proceedNextStage(1, true);
      }, durationMs);
      return;
    }

    // 야근 방어전(3의 배수 스테이지) 또는 자동진행 OFF 시 정지 보상 모달 표시
    $("clearTitle").textContent = info.isOvertime
      ? `🎉 STAGE ${info.stage} 야근 방어 성공!`
      : `🫧 STAGE ${info.stage} 사이다 격파!`;
    $("clearDesc").textContent = `${window.CoreShareCard.maskBossName(state.bossName)}을(를) 완벽하게 반격했습니다!`;
    $("clearRewardText").textContent = `+${pendingClearReward.toLocaleString()} 포인트`;
    $("clearModal").classList.add("open");
  }

  async function proceedNextStage(multiplier = 1, isAuto = false) {
    cancelAutoAdvance();
    $("clearModal").classList.remove("open");

    const gained = pendingClearReward * multiplier;
    state.points += gained;
    sessionStats.pointsEarned += gained;
    state.stage += 1;
    await window.CoreStorage.save(state);
    updateHeaderStats();

    // 90초 쿨다운 + 3스테이지 주기 전면 광고 체크 (게임 루프 밖 상태 전환 시점)
    const interRes = await window.CoreAdMob.showInterstitialIfEligible(state, showSimulatedAdModal);
    if (interRes.shown) {
      await window.CoreStorage.save(state);
    }

    engine.configureFromState(state);
    if (activeScreen === "game") {
      engine.setPaused(false);
    }
    showToast(
      isAuto
        ? `⏩ STAGE ${state.stage} 자동 진입! (+${gained.toLocaleString()}P)`
        : `STAGE ${state.stage} 시작! (+${gained.toLocaleString()}P 획득)`
    );
  }

  function setupHardwareBackHandler() {
    // Web / Mobile Browser back button guard -> Exit Page (BUG-003)
    try {
      window.history.pushState({ bossPage: "root" }, "", window.location.href);
      window.addEventListener("popstate", () => {
        window.history.pushState({ bossPage: "root" }, "", window.location.href);
        if (activeScreen !== "exit") {
          openExitPage();
        }
      });
    } catch (e) {}

    // Capacitor Android native hardware back button listener
    try {
      const cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.App && cap.Plugins.App.addListener) {
        cap.Plugins.App.addListener("backButton", () => {
          if (activeScreen !== "exit") {
            openExitPage();
          } else if (cap.Plugins.App.exitApp) {
            cap.Plugins.App.exitApp();
          }
        });
      }
    } catch (e) {}
  }

  async function boot() {
    window.SoundFX.setMuted(state.muted);

    // 0. CoreUpdater 비동기 초기화 (GitHub Pages OTA 버전 확인 & 1탭 APK 주소 로드)
    if (window.CoreUpdater) {
      const meta = await window.CoreUpdater.fetchMeta();
      const pill = $("otaVersionPill");
      const metaLine = $("otaMetaLine");
      if (pill && meta) {
        const modeTag = meta.commit && meta.commit !== "local" ? `OTA #${meta.commit}` : "LOCAL";
        pill.textContent = `${meta.version || "v0.1.3"} · BOSS · ${modeTag}`;
      }
      if (metaLine && meta) {
        metaLine.textContent = meta.latestApkUrl
          ? `OTA 자동 연동 활성 · 빌드 ${meta.commit || "local"}`
          : "GitHub main 푸시 후 OTA 및 1탭 APK 직링크가 자동 활성화됩니다.";
      }
    }

    // 1. CoreAdMob 비동기 초기화
    await window.CoreAdMob.init();

    // 2. CoreAttendance 로컬 날짜 연속 출석 체크
    const attResult = window.CoreAttendance.checkIn(state);
    if (attResult.checkedNow) {
      await window.CoreStorage.save(state);
      setTimeout(() => showToast(attResult.rewardMsg), 450);
    }

    // 3. 60fps Canvas Engine 준비 (초기에는 시작 화면이므로 일시정지 상태로 렌더링)
    const canvas = $("gameCanvas");
    engine = new window.BossGameEngine(canvas, {
      onHudUpdate(hud) {
        $("stageBadge").textContent = hud.isOvertime
          ? `🔥 STAGE ${hud.stage} · 야근 방어전`
          : `STAGE ${hud.stage}`;
        $("stageBadge").classList.toggle("overtime", hud.isOvertime);

        const hpPct = Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100));
        $("bossHpFill").style.width = `${hpPct}%`;
        $("bossHpText").textContent = `${hud.bossHp} / ${hud.bossMaxHp}`;

        $("feverFill").style.width = `${Math.min(100, hud.fever)}%`;
        $("comboBadge").textContent = hud.combo > 1 ? `${hud.combo} COMBO!` : "READY";
        $("comboBadge").classList.toggle("hot", hud.combo >= 5);

        const mentalWrap = $("mentalBarWrap");
        mentalWrap.style.display = hud.isOvertime ? "flex" : "none";
        $("mentalFill").style.width = `${hud.playerMental}%`;
        $("mentalText").textContent = `멘탈 ${hud.playerMental}%`;
      },
      onDamage(dmg, combo) {
        state.totalDamageDealt += dmg;
        state.bestCombo = Math.max(state.bestCombo, combo);
        sessionStats.damage += dmg;
        sessionStats.bestCombo = Math.max(sessionStats.bestCombo, combo);
      },
      onStageClear: handleStageClear,
      onStageFail() {
        $("failModal").classList.add("open");
      }
    });

    engine.configureFromState(state);
    engine.start();
    updateHeaderStats();
    renderBossPresets();
    setupHardwareBackHandler();

    // BUG-003: 시작 화면으로 진입
    if (window.BALANCE_CONFIG.enableTitleAndExitScreens) {
      switchScreen("start");
    } else {
      switchScreen("game");
    }

    // Start Screen Actions
    $("startGameBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      switchScreen("game");
      showToast(`STAGE ${state.stage} — 타이밍에 맞춰 반격하세요!`);
    });

    $("startBossBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      $("bossNameInput").value = state.bossName;
      $("bossRankSelect").value = String(state.bossRankIndex);
      $("bossModal").classList.add("open");
    });

    $("startAttendanceBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      $("attStreakNum").textContent = `${state.attendance.streak}일 연속 출석 중`;
      $("attDay3Status").textContent = state.hiddenCritUnlocked ? "✅ 해금 완료" : "🔒 3일차 해금";
      $("attDay7Status").textContent = state.attendance.claimedDay7 ? "✅ 수령 완료" : "🎁 7일차 +1,000P";
      $("attendanceModal").classList.add("open");
    });

    $("startExitBtn").addEventListener("click", openExitPage);

    // OTA Refresh & 1-Tap APK Direct Download (v0.1.3)
    $("otaRefreshBtn").addEventListener("click", async () => {
      window.SoundFX.playClick();
      if (!window.CoreUpdater) return;
      showToast("최신 GitHub Pages OTA 버전을 확인 중...");
      const res = await window.CoreUpdater.checkForOtaUpdate();
      if (res.hasUpdate) {
        showToast(`새 빌드(${res.latest.version} #${res.latest.commit}) 감지! 즉시 갱신합니다...`);
        setTimeout(() => window.CoreUpdater.applyOtaReload(), 600);
      } else {
        showToast("최신 버전을 다시 불러옵니다...");
        setTimeout(() => window.CoreUpdater.applyOtaReload(), 500);
      }
    });

    $("apkDirectBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      if (!window.CoreUpdater) return;
      const res = window.CoreUpdater.openLatestApkDownload();
      if (res.ok) {
        showToast("BOSS-latest.apk 1탭 다운로드를 시작합니다!");
      } else {
        showToast("GitHub Public 저장소에 1회 푸시하면 1탭 APK 직링크가 자동 연결됩니다.");
      }
    });

    // Game Screen Top Actions (Auto-advance toggle & Exit)
    $("autoAdvanceBtn").addEventListener("click", async () => {
      window.SoundFX.playClick();
      state.autoAdvance = !state.autoAdvance;
      await window.CoreStorage.save(state);
      updateHeaderStats();
      showToast(
        state.autoAdvance
          ? "⏩ 일반 스테이지 1.6초 자동 전환 ON"
          : "⏸ 스테이지 수동 전환 모드 OFF"
      );
    });

    $("autoBannerDoubleBtn").addEventListener("click", async () => {
      cancelAutoAdvance();
      const res = await window.CoreAdMob.showRewarded(showSimulatedAdModal);
      if (res.rewarded) {
        await proceedNextStage(window.BALANCE_CONFIG.adRewardedMultiplier || 2, false);
      } else {
        await proceedNextStage(1, true);
      }
    });

    $("openExitBtn").addEventListener("click", openExitPage);

    // Exit Screen Actions
    $("exitResumeBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      switchScreen(previousScreenBeforeExit === "game" ? "game" : "game");
    });

    $("exitToStartBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      switchScreen("start");
    });

    $("exitConfirmBtn").addEventListener("click", async () => {
      window.SoundFX.playClick();
      await window.CoreStorage.save(state);
      $("exitDoneNotice").style.display = "block";
      showToast("모든 데이터가 자동 저장되었습니다. 오늘도 수고하셨습니다!");
      try {
        const cap = window.Capacitor;
        if (cap && cap.Plugins && cap.Plugins.App && cap.Plugins.App.exitApp) {
          setTimeout(() => cap.Plugins.App.exitApp(), 500);
        }
      } catch (e) {}
    });

    // Touch / Click Attack Binding
    const attackBtn = $("attackBtn");
    const fireAttack = (e) => {
      if (activeScreen !== "game") return;
      e.preventDefault();
      engine.triggerCounterAttack();
    };
    attackBtn.addEventListener("pointerdown", fireAttack);
    canvas.addEventListener("pointerdown", fireAttack);
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && activeScreen === "game") {
        e.preventDefault();
        engine.triggerCounterAttack();
      }
    });

    // Clear modal buttons (Overtime defense or Auto-advance OFF)
    $("claimNormalBtn").addEventListener("click", () => proceedNextStage(1, false));
    $("claimDoubleBtn").addEventListener("click", async () => {
      const res = await window.CoreAdMob.showRewarded(showSimulatedAdModal);
      if (res.rewarded) {
        await proceedNextStage(window.BALANCE_CONFIG.adRewardedMultiplier || 2, false);
      }
    });

    // Fail modal retry
    $("retryStageBtn").addEventListener("click", () => {
      $("failModal").classList.remove("open");
      engine.setupStage(state.stage);
      engine.setPaused(false);
    });

    // Boss customizer modal
    $("openBossModalBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      engine.setPaused(true);
      $("bossNameInput").value = state.bossName;
      $("bossRankSelect").value = String(state.bossRankIndex);
      $("bossModal").classList.add("open");
    });
    $("saveBossCustomBtn").addEventListener("click", async () => {
      const customName = $("bossNameInput").value.trim() || "최상무";
      state.bossName = customName.slice(0, 10);
      state.bossRankIndex = Number($("bossRankSelect").value) || 0;
      await window.CoreStorage.save(state);
      engine.configureFromState(state);
      $("bossModal").classList.remove("open");
      if (activeScreen === "game") {
        engine.setPaused(false);
      } else {
        refreshStartScreen();
      }
      showToast(`커스텀 상사 [${state.bossName}] 적용 완료!`);
    });
    $("closeBossModalBtn").addEventListener("click", () => {
      $("bossModal").classList.remove("open");
      if (activeScreen === "game") {
        engine.setPaused(false);
      }
    });

    // 9:16 Share Card
    $("shareCardBtn").addEventListener("click", async () => {
      window.SoundFX.playClick();
      const result = await window.CoreShareCard.shareOrDownload(state);
      showToast(
        result.method === "web_share"
          ? "9:16 격파 인증카드 공유 완료!"
          : "9:16 격파 인증카드(PNG) 저장 완료! (이름 마스킹 적용)"
      );
    });

    // Attendance modal
    $("attendanceBtn").addEventListener("click", () => {
      window.SoundFX.playClick();
      $("attStreakNum").textContent = `${state.attendance.streak}일 연속 출석 중`;
      $("attDay3Status").textContent = state.hiddenCritUnlocked ? "✅ 해금 완료" : "🔒 3일차 해금";
      $("attDay7Status").textContent = state.attendance.claimedDay7 ? "✅ 수령 완료" : "🎁 7일차 +1,000P";
      $("attendanceModal").classList.add("open");
    });
    $("closeAttModalBtn").addEventListener("click", () => {
      $("attendanceModal").classList.remove("open");
    });

    // Mute toggle
    $("muteBtn").addEventListener("click", async () => {
      state.muted = !state.muted;
      window.SoundFX.setMuted(state.muted);
      await window.CoreStorage.save(state);
      updateHeaderStats();
    });
  }

  window.addEventListener("DOMContentLoaded", boot);
})();
