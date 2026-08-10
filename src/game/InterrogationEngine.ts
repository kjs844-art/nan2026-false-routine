import type {
  EvidenceId,
  InterrogationMeters,
  InterrogationPosture,
  InterrogationSnapshot,
  SuspectId,
  SuspectReadout,
} from './types';

type InterrogationDelta = Partial<InterrogationMeters>;

const INITIAL_METERS: Record<SuspectId, InterrogationMeters> = {
  taejun: { trust: 30, fear: 55, guilt: 64, evidencePressure: 0 },
  dohyun: { trust: 18, fear: 36, guilt: 78, evidencePressure: 0 },
};

const EVIDENCE_EFFECTS: Record<SuspectId, Partial<Record<EvidenceId, InterrogationDelta>>> = {
  taejun: {
    'access-log': { fear: 9, guilt: 5, evidencePressure: 24 },
    metadata: { trust: 8, fear: 10, guilt: 5, evidencePressure: 30 },
  },
  dohyun: {
    'access-log': { fear: 11, guilt: 3, evidencePressure: 28 },
    'audio-backup': { fear: 20, guilt: 8, evidencePressure: 40 },
  },
};

const clampMeter = (value: number): number => Math.max(0, Math.min(100, value));

const cloneMeters = (meters: InterrogationMeters): InterrogationMeters => ({ ...meters });

/**
 * A small deterministic model, not a hidden answer generator. It expresses
 * why evidence order changes a suspect's posture while leaving all legal
 * deductions in CaseState's explicit story rules.
 */
export class InterrogationEngine {
  private meters: Record<SuspectId, InterrogationMeters> = this.createInitialMeters();

  public reset(): void {
    this.meters = this.createInitialMeters();
  }

  public presentEvidence(suspect: SuspectId, evidence: EvidenceId): SuspectReadout {
    const effect = EVIDENCE_EFFECTS[suspect][evidence];
    if (effect) {
      this.adjust(suspect, effect);
    }
    return this.getSuspect(suspect);
  }

  public adjust(suspect: SuspectId, delta: InterrogationDelta): SuspectReadout {
    const current = this.meters[suspect];
    this.meters[suspect] = {
      trust: clampMeter(current.trust + (delta.trust ?? 0)),
      fear: clampMeter(current.fear + (delta.fear ?? 0)),
      guilt: clampMeter(current.guilt + (delta.guilt ?? 0)),
      evidencePressure: clampMeter(current.evidencePressure + (delta.evidencePressure ?? 0)),
    };
    return this.getSuspect(suspect);
  }

  public getSuspect(suspect: SuspectId): SuspectReadout {
    const meters = cloneMeters(this.meters[suspect]);
    return { ...meters, posture: this.getPosture(meters) };
  }

  public getSnapshot(): InterrogationSnapshot {
    return {
      taejun: this.getSuspect('taejun'),
      dohyun: this.getSuspect('dohyun'),
    };
  }

  public canYieldAudio(): boolean {
    const taejun = this.getSuspect('taejun');
    return taejun.evidencePressure >= 50 && taejun.fear >= 70 && taejun.posture !== 'guarded';
  }

  public canBreakDohyun(): boolean {
    const dohyun = this.getSuspect('dohyun');
    return dohyun.evidencePressure >= 64 && dohyun.fear + dohyun.guilt >= 145;
  }

  private getPosture(meters: InterrogationMeters): InterrogationPosture {
    if (meters.evidencePressure >= 64 && meters.fear + meters.guilt >= 145) {
      return 'broken';
    }
    if (meters.evidencePressure >= 50 && (meters.trust >= 35 || meters.fear >= 70)) {
      return 'cooperative';
    }
    if (meters.evidencePressure >= 22 || meters.fear >= 62) {
      return 'wavering';
    }
    return 'guarded';
  }

  private createInitialMeters(): Record<SuspectId, InterrogationMeters> {
    return {
      taejun: cloneMeters(INITIAL_METERS.taejun),
      dohyun: cloneMeters(INITIAL_METERS.dohyun),
    };
  }
}
