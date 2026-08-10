import type {
  CaseDialogueChoice,
  CaseHotspotDefinition,
  CaseRoomId,
  EvidenceDefinition,
  EvidenceId,
} from '../types';

/** All player-facing Korean copy lives in this content module, never in state logic. */
export const CASE_TEXT = {
  title: '두 번째 진술',
  subtitle: 'THE SECOND STATEMENT',
  tagline: '예측은 증거가 아니다.',
  start: '사건 기록 열기',
  restart: '사건 처음부터 다시 보기',
  controls: '이동: A / D 또는 ← / →   조사: E / Space   선택: 1 / 2 / 3   다시 시작: R',
  objective: {
    collectEvidence: '복도 증거 보드에서 사건의 물증을 확인하세요.',
    verifyAlibi: '김서연의 퇴실 시간을 확인해 누명을 검증하세요.',
    protectWitness: '이태준에게 출입 기록과 서명 메타데이터를 제시하세요.',
    confrontDohyun: '박도현에게 원본 음성과 출입 기록을 함께 제시하세요.',
    solved: '사건의 진실이 기록되었습니다.',
    failed: '사건 기록이 종결되었습니다.',
  },
  events: {
    ready: '사건 기록을 열면 수사가 시작됩니다.',
    caseStarted: '한하린 사망 사건. AI 위험도 86%는 결론이 아니라 검증해야 할 편향입니다.',
    moved: '조용한 복도를 지나갑니다.',
    roomLocked: '아직 다음 진술을 받을 근거가 부족합니다.',
    nothingNearby: '조사할 대상이 가까이에 없습니다.',
    evidenceAlreadyFound: '이 물증은 이미 기록했습니다.',
    dialogueOpened: '진술을 주의 깊게 비교하세요.',
    choiceUnavailable: '그 질문을 뒷받침할 물증이 아직 없습니다.',
    alibiConfirmed: 'CCTV의 20:08 퇴실 기록. 김서연의 알리바이가 확인되었습니다.',
    accessLogPressed: '20:26 서비스 출입 기록을 보자, 이태준의 진술에 처음 균열이 생깁니다.',
    audioBackupRecovered: '서명 메타데이터가 위조를 가리킵니다. 이태준은 원본 음성 백업 위치를 넘깁니다.',
    wrongLead: '감정은 동기가 될 수 있어도, 범행 증거는 아닙니다.',
    unfoundedDeal: '근거 없는 거래는 진술의 신뢰를 무너뜨렸습니다.',
    prematureAccusation: '증거 없이 고발한 순간, 사건은 잘못된 방향으로 종결됩니다.',
    timeExpired: '제한 시간이 끝났습니다. 김서연의 사건은 정황 증거만으로 종결됩니다.',
    caseSolved: '원본 음성과 출입 기록이 맞물립니다. 박도현의 진술이 무너졌습니다.',
    roomEntered: (room: string): string => `${room}에 들어왔습니다.`,
    evidenceFound: (label: string): string => `${label}을(를) 사건 기록에 추가했습니다.`,
  },
  rooms: {
    corridor: '수사과 복도 · 증거 보드',
    seoyeon: '김서연 취조실',
    taejun: '이태준 보호 취조실',
    dohyun: '박도현 취조실',
  } satisfies Record<CaseRoomId, string>,
  hotspots: {
    hairpin: '머리핀 감식 봉투',
    cctv: 'CCTV 퇴실 화면',
    accessLog: '서비스 출입 기록',
    metadata: '계약서 메타데이터',
    seoyeon: '김서연과 대화',
    taejun: '이태준과 대화',
    dohyun: '박도현과 대화',
    toSeoyeon: '김서연 취조실로',
    toTaejun: '이태준 보호실로',
    toDohyun: '박도현 취조실로',
    toCorridor: '복도로 돌아가기',
  },
  dialogue: {
    seoyeon: {
      speaker: 'kim-seoyeon',
      name: '김서연',
      line: '저는 하린 씨와 다퉜습니다. 하지만 그곳을 나왔을 때, 누군가가 안으로 들어가는 소리를 들었어요.',
    },
    taejun: {
      speaker: 'lee-taejun',
      name: '이태준',
      line: '하린 씨가 남긴 건 없어요. 저는 그날 전시장 근처에도 가지 않았습니다.',
    },
    taejunMetadata: {
      speaker: 'lee-taejun',
      name: '이태준',
      line: '그 서명… 제 계정으로 남았지만 제가 한 게 아닙니다. 백업 녹음은 제 보관함에 있어요.',
    },
    dohyun: {
      speaker: 'park-dohyun',
      name: '박도현',
      line: '서연 씨의 감정은 충분히 이해합니다. 하지만 재단 일과 이 사건을 섞으면 안 되겠죠.',
    },
    choices: {
      seoyeonExit: {
        id: 'seoyeon-exit-time',
        label: 'CCTV 퇴실 시간으로 알리바이를 확인한다',
        detail: '20:08 퇴실 기록을 근거로 질문한다.',
      },
      seoyeonAffair: {
        id: 'seoyeon-affair',
        label: '불륜 사실을 반복해서 추궁한다',
        detail: '감정적 동기를 범행 증거처럼 다룬다.',
      },
      seoyeonAccuse: {
        id: 'seoyeon-accuse',
        label: '증거 없이 살인을 고발한다',
        detail: '정황만으로 사건을 종결한다.',
      },
      taejunAccess: {
        id: 'taejun-access-log',
        label: '20:26 서비스 출입 기록을 제시한다',
        detail: '전시장 근처에 가지 않았다는 진술을 검증한다.',
      },
      taejunAffair: {
        id: 'taejun-affair',
        label: '관계의 잘잘못만 따진다',
        detail: '사건과 무관한 감정 싸움으로 몰아간다.',
      },
      taejunDeal: {
        id: 'taejun-deal',
        label: '근거 없이 비공식 거래를 제안한다',
        detail: '증언을 얻기 위해 수사를 포기하겠다고 말한다.',
      },
      taejunMetadata: {
        id: 'taejun-metadata',
        label: '위조된 서명 메타데이터를 보여 준다',
        detail: '누가 태준의 계정을 이용했는지 묻는다.',
      },
      taejunThreat: {
        id: 'taejun-threat',
        label: '근거 없이 증거 은닉을 단정한다',
        detail: '답을 정해 놓고 압박한다.',
      },
      taejunRelease: {
        id: 'taejun-release',
        label: '대가를 약속하고 녹음을 요구한다',
        detail: '검증보다 거래를 택한다.',
      },
      dohyunAudio: {
        id: 'dohyun-audio',
        label: '원본 음성과 출입 기록을 함께 제시한다',
        detail: '두 기록이 가리키는 20:26을 비교한다.',
      },
      dohyunDeal: {
        id: 'dohyun-deal',
        label: '대가를 주고 진술을 바꾸라 제안한다',
        detail: '진실보다 빠른 종결을 택한다.',
      },
      dohyunAccuse: {
        id: 'dohyun-accuse',
        label: '증거 묶음 없이 살인을 고발한다',
        detail: 'AI 예측과 의심만으로 고발한다.',
      },
    },
  },
  result: {
    truthFound: {
      title: '진엔딩 · 두 번째 진술',
      summary: '박도현은 비자금과 증거조작을 숨기려 한하린의 원본 음성을 빼앗았고, 출입 기록을 조작하려 했습니다.',
      detail: '김서연은 무혐의가 되고, 이태준은 증거은닉 혐의로 별도 조사를 받습니다. AI의 86%는 증거가 아니었습니다.',
    },
    caseDismissed: {
      title: '사건 종결 실패',
      summary: '검증하지 않은 추정이 진술을 망가뜨렸습니다.',
      detail: '처음부터 다시 수사해 증거의 순서를 바꿔 보세요.',
    },
    timeExpired: {
      title: '시간 초과',
      summary: '정황만 남고, 진실을 연결할 시간은 끝났습니다.',
      detail: 'CCTV·출입 기록·메타데이터를 먼저 확보해야 합니다.',
    },
  },
} as const;

export const CASE_CONFIG = {
  durationMilliseconds: 480_000,
  maxMistakes: 2,
  movementStep: 24,
  startX: 12,
  enterLeftX: 12,
  enterRightX: 88,
  nearestHotspotDistance: 18,
} as const;

export const CASE_ROOM_ORDER: readonly CaseRoomId[] = ['corridor', 'seoyeon', 'taejun', 'dohyun'];

export const CASE_EVIDENCE: readonly EvidenceDefinition[] = [
  {
    id: 'hairpin',
    label: '머리핀',
    description: '현장에 남은 머리핀. 김서연이 다퉜다는 사실만 보여 줄 뿐, 범행 시간은 말해 주지 않는다.',
    obtainedIn: 'corridor',
  },
  {
    id: 'cctv',
    label: 'CCTV 퇴실 화면',
    description: '김서연이 20:08에 전시장을 나가는 장면. 사망 추정 시각보다 앞선다.',
    obtainedIn: 'corridor',
  },
  {
    id: 'access-log',
    label: '서비스 출입 기록',
    description: '20:26, 박도현의 관리 카드가 보관실 서비스 문을 열었다.',
    obtainedIn: 'corridor',
  },
  {
    id: 'metadata',
    label: '계약서 메타데이터',
    description: '이태준의 전자서명이 복제된 기기에서 수정되었다는 기록.',
    obtainedIn: 'corridor',
  },
  {
    id: 'audio-backup',
    label: '원본 음성 백업',
    description: '한하린이 남긴 녹음. 박도현이 장부와 출입 기록을 조작했다는 목소리가 남아 있다.',
    obtainedIn: 'taejun',
  },
];

export const CASE_HOTSPOTS: readonly CaseHotspotDefinition[] = [
  { id: 'evidence-hairpin', room: 'corridor', label: CASE_TEXT.hotspots.hairpin, x: 24, kind: 'evidence', evidenceId: 'hairpin' },
  { id: 'evidence-cctv', room: 'corridor', label: CASE_TEXT.hotspots.cctv, x: 42, kind: 'evidence', evidenceId: 'cctv' },
  { id: 'evidence-access-log', room: 'corridor', label: CASE_TEXT.hotspots.accessLog, x: 60, kind: 'evidence', evidenceId: 'access-log' },
  { id: 'evidence-metadata', room: 'corridor', label: CASE_TEXT.hotspots.metadata, x: 76, kind: 'evidence', evidenceId: 'metadata' },
  { id: 'door-seoyeon', room: 'corridor', label: CASE_TEXT.hotspots.toSeoyeon, x: 96, kind: 'door', targetRoom: 'seoyeon' },
  { id: 'door-corridor-from-seoyeon', room: 'seoyeon', label: CASE_TEXT.hotspots.toCorridor, x: 4, kind: 'door', targetRoom: 'corridor' },
  { id: 'suspect-seoyeon', room: 'seoyeon', label: CASE_TEXT.hotspots.seoyeon, x: 52, kind: 'suspect' },
  { id: 'door-taejun', room: 'seoyeon', label: CASE_TEXT.hotspots.toTaejun, x: 96, kind: 'door', targetRoom: 'taejun' },
  { id: 'door-seoyeon-from-taejun', room: 'taejun', label: CASE_TEXT.hotspots.toSeoyeon, x: 4, kind: 'door', targetRoom: 'seoyeon' },
  { id: 'suspect-taejun', room: 'taejun', label: CASE_TEXT.hotspots.taejun, x: 52, kind: 'suspect' },
  { id: 'door-dohyun', room: 'taejun', label: CASE_TEXT.hotspots.toDohyun, x: 96, kind: 'door', targetRoom: 'dohyun' },
  { id: 'door-taejun-from-dohyun', room: 'dohyun', label: CASE_TEXT.hotspots.toTaejun, x: 4, kind: 'door', targetRoom: 'taejun' },
  { id: 'suspect-dohyun', room: 'dohyun', label: CASE_TEXT.hotspots.dohyun, x: 52, kind: 'suspect' },
];

export const choice = (choiceData: { id: string; label: string; detail: string }, disabled = false): CaseDialogueChoice => ({
  id: choiceData.id,
  label: choiceData.label,
  detail: choiceData.detail,
  disabled,
});

export const getEvidence = (id: EvidenceId): EvidenceDefinition => {
  const evidence = CASE_EVIDENCE.find((item) => item.id === id);
  if (!evidence) {
    throw new Error(`Unknown evidence id: ${id}`);
  }
  return evidence;
};

export const getRoomHotspots = (room: CaseRoomId): CaseHotspotDefinition[] =>
  CASE_HOTSPOTS.filter((hotspot) => hotspot.room === room);
