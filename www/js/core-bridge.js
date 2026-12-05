// ============================================================================
// [00_CORE_APP] 공통 보일러플레이트 브리지 v1.1
// - CoreStorage: 버전 키 LocalStorage 자동 저장/마이그레이션 (v0.1.0 -> v0.1.1)
// - CoreAttendance: 기기 로컬 날짜(YYYY-MM-DD) 연속 출석 & 3일/7일 보상 훅
// - CoreAdMob: @capacitor-community/admob 연동 + 브라우저 폴백 + 테스트 ID 고정
// - CoreShareCard: 9:16 Canvas 결과카드 생성 + 민감 이름 마스킹(김*장)
// ============================================================================

const CoreStorage = {
  KEY: "BOSS_SAVE_v0_1_3",
  LEGACY_KEYS: ["BOSS_SAVE_v0_1_2", "BOSS_SAVE_v0_1_1", "BOSS_SAVE_v0_1_0"],

  getDefaultState() {
    return {
      schemaVersion: "0.1.3",
      stage: 1,
      points: 0,
      totalDefeated: 0,
      bestCombo: 0,
      totalDamageDealt: 0,
      muted: false,
      autoAdvance: true,
      bossName: "최상무",
      bossRankIndex: 3,
      upgrades: {
        power: 0,
        gauge: 0,
        reward: 0
      },
      hiddenCritUnlocked: false,
      attendance: {
        lastCheckDate: null,
        streak: 0,
        claimedDay3: false,
        claimedDay7: false
      },
      adStats: {
        lastInterstitialAt: 0,
        stagesSinceInterstitial: 0
      }
    };
  },

  load() {
    try {
      let raw = localStorage.getItem(this.KEY);
      if (!raw) {
        for (const legacyKey of this.LEGACY_KEYS) {
          const legacyRaw = localStorage.getItem(legacyKey);
          if (legacyRaw) {
            raw = legacyRaw;
            break;
          }
        }
      }
      if (!raw) return this.getDefaultState();
      const parsed = JSON.parse(raw);
      const def = this.getDefaultState();
      return {
        ...def,
        ...parsed,
        schemaVersion: "0.1.3",
        autoAdvance: parsed.autoAdvance !== undefined ? Boolean(parsed.autoAdvance) : true,
        upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
        attendance: { ...def.attendance, ...(parsed.attendance || {}) },
        adStats: { ...def.adStats, ...(parsed.adStats || {}) }
      };
    } catch (e) {
      console.warn("[CoreStorage] Load failed, resetting to default:", e);
      return this.getDefaultState();
    }
  },

  async save(state) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn("[CoreStorage] Save failed:", e);
      return false;
    }
  },

  reset() {
    try {
      localStorage.removeItem(this.KEY);
    } catch (e) {}
    return this.getDefaultState();
  }
};

const CoreAttendance = {
  getLocalDateStr(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  },

  getYesterdayStr() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return this.getLocalDateStr(d);
  },

  checkIn(state) {
    const today = this.getLocalDateStr();
    const att = state.attendance;
    if (att.lastCheckDate === today) {
      return { checkedNow: false, streak: att.streak, rewardMsg: null };
    }

    if (att.lastCheckDate === this.getYesterdayStr()) {
      att.streak += 1;
    } else {
      att.streak = 1;
    }
    att.lastCheckDate = today;

    let rewardMsg = `연속 출석 ${att.streak}일차 달성! (+50 사이다 포인트)`;
    state.points += 50;

    if (att.streak >= 3 && !att.claimedDay3) {
      att.claimedDay3 = true;
      state.hiddenCritUnlocked = true;
      rewardMsg = "🔥 3일 연속 출석 보상: 히든 스킬 [사이다 폭주 2배 크리티컬] 해금!";
    }

    if (att.streak >= 7 && !att.claimedDay7) {
      att.claimedDay7 = true;
      const bonus = window.BALANCE_CONFIG.attendanceDay7BonusPoints || 1000;
      state.points += bonus;
      rewardMsg = `🎉 7일 연속 출석 대보상: +${bonus.toLocaleString()} 사이다 포인트 지급!`;
    }

    return { checkedNow: true, streak: att.streak, rewardMsg };
  }
};

const CoreAdMob = {
  // 개발·테스트 단계 Google 공식 테스트 광고 ID 고정 (계정 정지 방지)
  TEST_IDS: {
    BANNER: "ca-app-pub-3940256099942544/6300978111",
    INTERSTITIAL: "ca-app-pub-3940256099942544/1033173712",
    REWARDED: "ca-app-pub-3940256099942544/5224354917"
  },

  initialized: false,
  isNative: false,
  plugin: null,

  async init() {
    try {
      const cap = window.Capacitor;
      if (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.AdMob) {
        this.isNative = true;
        this.plugin = cap.Plugins.AdMob;
        await this.plugin.initialize({
          requestTrackingAuthorization: false,
          initializeForTesting: true
        });
        await this.showBanner();
      } else {
        this.isNative = false;
      }
      this.initialized = true;
    } catch (e) {
      console.warn("[CoreAdMob] Fallback to browser simulation:", e);
      this.isNative = false;
      this.initialized = true;
    }
  },

  async showBanner() {
    if (!this.isNative || !this.plugin) return;
    try {
      await this.plugin.showBanner({
        adId: this.TEST_IDS.BANNER,
        adSize: "ADAPTIVE_BANNER",
        position: "BOTTOM_CENTER",
        margin: 0,
        isTesting: true
      });
    } catch (e) {
      console.warn("[CoreAdMob] Banner error:", e);
    }
  },

  canShowInterstitial(state) {
    const cfg = window.BALANCE_CONFIG;
    const now = Date.now();
    const elapsedSec = (now - (state.adStats.lastInterstitialAt || 0)) / 1000;
    const stageInterval = cfg.adInterstitialStageInterval || 3;
    const cooldownSec = cfg.adInterstitialCooldownSec || 90;
    return (
      state.adStats.stagesSinceInterstitial >= stageInterval &&
      elapsedSec >= cooldownSec
    );
  },

  async showInterstitialIfEligible(state, simCallback) {
    if (!this.canShowInterstitial(state)) {
      return { shown: false, reason: "cooldown_or_interval" };
    }
    state.adStats.lastInterstitialAt = Date.now();
    state.adStats.stagesSinceInterstitial = 0;

    if (this.isNative && this.plugin) {
      try {
        await this.plugin.prepareInterstitial({
          adId: this.TEST_IDS.INTERSTITIAL,
          isTesting: true
        });
        await this.plugin.showInterstitial();
        return { shown: true, mode: "native" };
      } catch (e) {
        console.warn("[CoreAdMob] Native interstitial error:", e);
        return { shown: false, reason: "native_error" };
      }
    }

    if (typeof simCallback === "function") {
      await simCallback("전면 광고 (Google 테스트 ID)", 3);
    }
    return { shown: true, mode: "simulation" };
  },

  async showRewarded(simCallback) {
    if (this.isNative && this.plugin) {
      try {
        await this.plugin.prepareRewardVideoAd({
          adId: this.TEST_IDS.REWARDED,
          isTesting: true
        });
        const reward = await this.plugin.showRewardVideoAd();
        return { rewarded: Boolean(reward), mode: "native" };
      } catch (e) {
        console.warn("[CoreAdMob] Native rewarded error:", e);
        return { rewarded: false, mode: "native_error" };
      }
    }

    if (typeof simCallback === "function") {
      const ok = await simCallback("보상형 광고 시청 — 포인트 2배 지급! (Google 테스트 ID)", 3);
      return { rewarded: ok, mode: "simulation" };
    }
    return { rewarded: true, mode: "simulation" };
  }
};

const CoreShareCard = {
  maskBossName(rawName) {
    const name = (rawName || "최상무").trim();
    if (name.length <= 1) return "*";
    if (name.length === 2) return name[0] + "*";
    return name[0] + "*".repeat(name.length - 2) + name[name.length - 1];
  },

  generateDataUrl(state) {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(0.5, "#1e1b4b");
    grad.addColorStop(1, "#0284c7");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.arc(
        (i * 173) % 1080,
        (i * 269) % 1920,
        24 + (i % 5) * 18,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
      ctx.fill();
    }

    ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(75, 140, 930, 1640, 48);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("⚡ 사이다 반격 : 스트레스 격파 인증서 ⚡", 540, 270);

    const masked = this.maskBossName(state.bossName);
    ctx.fillStyle = "#facc15";
    ctx.font = "900 94px sans-serif";
    ctx.fillText(`"${masked}" 격파!`, 540, 440);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 46px sans-serif";
    ctx.fillText(`STAGE ${state.stage} 돌파 · 오늘도 칼퇴 사수!`, 540, 540);

    const stats = [
      ["총 격파 상사", `${state.totalDefeated}명`],
      ["최고 콤보", `${state.bestCombo} COMBO`],
      ["누적 사이다 데미지", `${Math.floor(state.totalDamageDealt).toLocaleString()} DMG`],
      ["연속 출석 스트릭", `${state.attendance.streak}일차`]
    ];

    stats.forEach((item, idx) => {
      const y = 700 + idx * 200;
      ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
      ctx.beginPath();
      ctx.roundRect(140, y, 800, 155, 26);
      ctx.fill();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 36px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(item[0], 195, y + 65);

      ctx.fillStyle = "#38bdf8";
      ctx.font = "900 58px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(item[1], 885, y + 110);
    });

    ctx.textAlign = "center";
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "bold 36px sans-serif";
    ctx.fillText("민감 이름 자동 마스킹 보호 적용됨", 540, 1620);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 42px sans-serif";
    ctx.fillText("#사이다반격 #직장인스트레스해소 #칼퇴", 540, 1700);

    return canvas.toDataURL("image/png");
  },

  async shareOrDownload(state) {
    const dataUrl = this.generateDataUrl(state);
    const filename = `cider_counter_stage${state.stage}.png`;

    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "사이다 반격 격파 인증!",
          text: `${this.maskBossName(state.bossName)} 격파! 스테이지 ${state.stage} 달성!`,
          files: [file]
        });
        return { method: "web_share", dataUrl };
      }
    } catch (e) {}

    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { method: "download", dataUrl };
  }
};

window.CoreStorage = CoreStorage;
window.CoreAttendance = CoreAttendance;
window.CoreAdMob = CoreAdMob;
window.CoreShareCard = CoreShareCard;


// ============================================================================
// CoreUpdater: GitHub Pages 무설치 OTA 자동 업데이트 확인 & 1탭 APK 직링크
// - Public 저장소 CI가 생성한 ota-meta.json(또는 github.io 호스트)을 자동 인식
// - 60fps 게임 루프 밖(앱 시작 시 / 버튼 클릭 시)에서만 비동기 실행
// ============================================================================
const CoreUpdater = {
  meta: null,
  loadedCommit: null,

  inferFromGithubPagesHost() {
    try {
      const host = window.location.hostname || "";
      if (host.endsWith(".github.io")) {
        const owner = host.replace(".github.io", "");
        const segs = window.location.pathname.split("/").filter(Boolean);
        const repo = segs[0] || "";
        if (owner && repo) {
          return {
            pagesUrl: `https://${owner}.github.io/${repo}`,
            latestApkUrl: `https://github.com/${owner}/${repo}/releases/download/latest-debug/BOSS-latest.apk`
          };
        }
      }
    } catch (e) {}
    return { pagesUrl: "", latestApkUrl: "" };
  },

  async fetchMeta() {
    const inferred = this.inferFromGithubPagesHost();
    try {
      const res = await fetch(`./ota-meta.json?t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        this.meta = {
          ...data,
          pagesUrl: data.pagesUrl || inferred.pagesUrl,
          latestApkUrl: data.latestApkUrl || inferred.latestApkUrl
        };
        if (!this.loadedCommit) {
          this.loadedCommit = this.meta.commit || "local";
        }
        return this.meta;
      }
    } catch (e) {
      console.warn("[CoreUpdater] ota-meta.json fetch fallback:", e);
    }
    this.meta = {
      appCode: "BOSS",
      version: (window.BALANCE_CONFIG && window.BALANCE_CONFIG.version) || "v0.1.3",
      commit: "local",
      otaMode: "local",
      pagesUrl: inferred.pagesUrl,
      latestApkUrl: inferred.latestApkUrl
    };
    if (!this.loadedCommit) {
      this.loadedCommit = this.meta.commit;
    }
    return this.meta;
  },

  async checkForOtaUpdate() {
    const prevCommit = this.loadedCommit;
    const latest = await this.fetchMeta();
    const hasUpdate = Boolean(
      prevCommit &&
      latest &&
      latest.commit &&
      latest.commit !== "local" &&
      latest.commit !== prevCommit
    );
    return { hasUpdate, latest };
  },

  applyOtaReload() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("ota", String(Date.now()));
      window.location.replace(url.toString());
    } catch (e) {
      window.location.reload();
    }
  },

  openLatestApkDownload() {
    const inferred = this.inferFromGithubPagesHost();
    const apkUrl = (this.meta && this.meta.latestApkUrl) || inferred.latestApkUrl;
    if (!apkUrl) {
      return { ok: false, reason: "no_repo_url" };
    }
    // github.com은 allowNavigation 제외이므로 안드로이드 시스템 브라우저/다운로드 매니저로 직결됨
    const link = document.createElement("a");
    link.href = apkUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, url: apkUrl };
  }
};

window.CoreUpdater = CoreUpdater;
