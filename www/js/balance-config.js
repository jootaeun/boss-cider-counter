// ============================================================================
// [BOSS] 사이다 반격 v0.1.3 - 외부화 밸런스 파라미터 (Balance_Params_JSON)
// Public GitHub Pages OTA 자동 업데이트 + 1탭 APK 고정 링크 아키텍처 반영
// ============================================================================
window.BALANCE_CONFIG = {
  "version": "v0.1.3",
  "appCode": "BOSS",
  "packageId": "com.jtw.boss",
  "otaAutoUpdateMode": "github-pages",
  "oneTapApkReleaseTag": "latest-debug",
  "bossVillainIntensity": 2,
  "autoAdvanceEnabled": true,
  "autoAdvanceDelaySec": 1.6,
  "clearModalOnOvertimeOnly": true,
  "enableTitleAndExitScreens": true,
  "baseBossHp": 100,
  "hpGrowthRate": 1.28,
  "overtimeStageInterval": 3,
  "overtimeHpMultiplier": 1.45,
  "overtimeBossAttackIntervalSec": 2.8,
  "overtimeBossDamage": 18,
  "playerMaxMental": 100,
  "gaugeBaseSpeed": 1.15,
  "gaugeSpeedPerStage": 0.06,
  "gaugeMaxSpeed": 2.6,
  "perfectZoneWidth": 0.14,
  "goodZoneWidth": 0.34,
  "baseAttackDamage": 22,
  "perfectMultiplier": 2.0,
  "goodMultiplier": 1.1,
  "comboBonusPerHit": 0.12,
  "maxComboBonus": 1.5,
  "feverThreshold": 100,
  "feverGainPerfect": 26,
  "feverGainGood": 12,
  "feverDurationSec": 6.0,
  "feverDamageMultiplier": 1.8,
  "hitstopMsCritical": 65,
  "baseStageReward": 120,
  "rewardGrowthPerStage": 35,
  "upgradeBaseCosts": {
    "power": 100,
    "gauge": 140,
    "reward": 180
  },
  "upgradeCostMultiplier": 1.55,
  "upgradeEffects": {
    "powerPerLevel": 8,
    "gaugeZonePerLevel": 0.015,
    "rewardPctPerLevel": 0.15
  },
  "attendanceDay3Unlock": "hiddenCrit2x",
  "attendanceDay7BonusPoints": 1000,
  "adInterstitialCooldownSec": 90,
  "adInterstitialStageInterval": 3,
  "adRewardedMultiplier": 2,
  "autoDeployMode": "option-b-qr"
};

window.BOSS_RANKS = [
  {
    id: "assistant",
    rankTitle: "대리",
    badge: "Lv.1 얄미운 대리",
    villainStars: "★☆☆☆",
    accentColor: "#38bdf8",
    tieColor: "#0284c7",
    suitColor: "#1e293b",
    hairStyle: "parted",
    glasses: "none",
    villainLevel: 1,
    lines: [
      "어~ 이거 나도 바빠서 그런데 네가 좀 쳐줄래?",
      "아까 팀장님한테는 내가 한 걸로 보고했어~ 이해하지?",
      "오늘 약속 있어? 그냥 30분만 더 보고 가자~",
      "내 기준엔 좀 아쉬운데? 처음부터 다시 해와!"
    ],
    counterLines: [
      "업무 분장표 메일로 공유드렸습니다!",
      "기여도 히스토리 슬랙에 다 남아있습니다!",
      "정시 퇴근은 근로기준법 권리입니다!"
    ]
  },
  {
    id: "manager",
    rankTitle: "과장",
    badge: "Lv.2 주말카톡 과장",
    villainStars: "★★☆☆",
    accentColor: "#f59e0b",
    tieColor: "#d97706",
    suitColor: "#1f2937",
    hairStyle: "spiky",
    glasses: "half",
    villainLevel: 1,
    lines: [
      "주말에 미안~ 급한 건 아닌데 월요일 8시까지 부탁해^^",
      "라떼는 밤새우고도 웃으면서 일했어~",
      "느낌이 안 사는데? 좀 더 트렌디하고 보수적으로!",
      "회의 5분 전인데 자료 폰트랑 색감 싹 바꿔줘!"
    ],
    counterLines: [
      "주말 업무 지시는 휴일근로수당 신청하겠습니다!",
      "요구사항은 문서로 확정해 주시면 반영하겠습니다!",
      "팩트 데이터로 반박 완료! 사이다 한 잔!"
    ]
  },
  {
    id: "director",
    rankTitle: "부장",
    badge: "Lv.3 꼰대 끝판왕 부장",
    villainStars: "★★★☆",
    accentColor: "#ef4444",
    tieColor: "#b91c1c",
    suitColor: "#18181b",
    hairStyle: "balding",
    glasses: "horn",
    villainLevel: 2,
    lines: [
      "자네, 지금 시계가 몇 신데 벌써 가방을 싸나?",
      "오늘 회식 불참자는 인사평가 때 기억하겠네!",
      "내가 시킨 대로 했는데 왜 안 돼? 자네 책임이야!",
      "열정이 부족해! 애사심이 있으면 야근도 즐거운 거야!"
    ],
    counterLines: [
      "회식은 업무 연장인가요? 녹음 켜도 될까요?",
      "지시하신 원본 메일 첨부해서 회신드렸습니다!",
      "칼퇴 방어막 전개! 오늘 야근은 거절합니다!"
    ]
  },
  {
    id: "exec",
    rankTitle: "임원",
    badge: "Lv.4 최종빌런 말바꾸기 상무",
    villainStars: "★★★★ MAX",
    accentColor: "#e11d48",
    tieColor: "#9f1239",
    suitColor: "#140c1c",
    hairStyle: "slick_villain",
    glasses: "gold_sharp",
    villainLevel: 3,
    lines: [
      "내가 저번에 그렇게 말했나? 기억이 안 나는데~",
      "예산은 0원인데 퀄리티는 대기업급으로 뽑아와!",
      "다들 너무 편하게 일하는 거 아냐? 비상체제 돌입해!",
      "왜 매출이 안 올라? 실무자가 알아서 기적을 만들어야지!"
    ],
    counterLines: [
      "지난주 회의록 녹취 요약본 공유드립니다!",
      "예산 0원 프로젝트는 물리적으로 불가합니다!",
      "최종 빌런 격파! 사이다 2배 폭발!"
    ]
  }
];

window.BOSS_PRESETS = [
  { id: "p1", label: "갑질 부장", name: "김부장", rankIndex: 2 },
  { id: "p2", label: "주말 카톡 과장", name: "박과장", rankIndex: 1 },
  { id: "p3", label: "공로 가로채기 대리", name: "이대리", rankIndex: 0 },
  { id: "p4", label: "최종빌런 상무", name: "최상무", rankIndex: 3 },
  { id: "p5", label: "퇴근 5분전 지시 과장", name: "정과장", rankIndex: 1 },
  { id: "p6", label: "보고서 10수정 부장", name: "강부장", rankIndex: 2 },
  { id: "p7", label: "말바꾸기 전무", name: "조전무", rankIndex: 3 },
  { id: "p8", label: "남탓 장인 대리", name: "윤대리", rankIndex: 0 },
  { id: "p9", label: "야근 전도사 부장", name: "장부장", rankIndex: 2 },
  { id: "p10", label: "예산 0원 기적 상무", name: "한상무", rankIndex: 3 }
];
