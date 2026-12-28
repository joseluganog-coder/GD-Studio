//! GD Studio native effects, created by Gojeon: GD Glue, GD Vocal, GD Space,
//! GD Master and GD Tune.
//!
//! Each one is a small, complete chain composed from the processors the DAW
//! already ships (Gate, DeEss, Comp, ReverbV2, Delay, LimiterV2 and the YIN
//! detector + TD-PSOLA of `pitch`), so there is one implementation of each
//! hard part. Parameter ids, labels and presets follow the original GD Studio
//! design (Portuguese, beginner-first: one knob per decision).
//!
//! Real-time contract, like every built-in: allocation in `prepare` only,
//! none in `process`/`set_params`. Bypass and the slot dry/wet mix are the
//! engine's business and apply on top of these processors unchanged.
//!
//! Meter layout (`Processor::meters`):
//! * gdGlue:   [gain reduction dB, detector dB, input peak dB, output peak dB]
//! * gdVocal:  [comp GR dB, gate gain dB, de-esser GR dB, input peak dB, output peak dB]
//! * gdSpace:  [wet peak dB, ducking gain dB, delay time ms, reverb mix %, delay mix %]
//! * gdMaster: [gain reduction dB, input peak dB, output peak dB, input RMS dB, output RMS dB]
//! * gdTune:   [detected Hz (0 = unvoiced), target Hz, output Hz, confidence,
//!              detected MIDI note, target MIDI note, correction cents]

use super::delay::Delay;
use super::ducker::WetDucker;
use super::gate::Gate;
use super::limiter_v2::LimiterV2;
use super::reverb_v2::ReverbV2;
use super::{db_to_gain, decay_samples, flush, gain_to_db, Biquad, Comp, FilterType, Smooth};
use crate::pitch::{hz_to_midi, midi_to_hz, scale_mask, snap, Detector, Psola};
use crate::processor::{ParamBlock, ProcessCtx, Processor, METERS};
use crate::vocal::DeEss;

/// Parameter slots, in the order of `catalog::params` for each GD kind.
pub mod glue_idx {
    pub const THRESHOLD: usize = 0;
    pub const RATIO: usize = 1;
    pub const ATTACK: usize = 2;
    pub const RELEASE: usize = 3;
    pub const MAKEUP: usize = 4;
    pub const MIX: usize = 5;
    pub const DETECTOR_HP: usize = 6;
}
pub mod vocal_idx {
    pub const HIGH_PASS: usize = 0;
    pub const GATE: usize = 1;
    pub const GATE_RELEASE: usize = 2;
    pub const EQ_LOW: usize = 3;
    pub const EQ_MID: usize = 4;
    pub const EQ_HIGH: usize = 5;
    pub const DEESSER: usize = 6;
    pub const COMP_THRESHOLD: usize = 7;
    pub const COMP_RATIO: usize = 8;
    pub const COMP_ATTACK: usize = 9;
    pub const COMP_RELEASE: usize = 10;
    pub const SATURATION: usize = 11;
    pub const AIR: usize = 12;
    pub const OUTPUT: usize = 13;
}
pub mod space_idx {
    pub const REVERB_MIX: usize = 0;
    pub const REVERB_SIZE: usize = 1;
    pub const REVERB_DECAY: usize = 2;
    pub const DELAY_MIX: usize = 3;
    pub const DELAY_DIVISION: usize = 4;
    pub const DELAY_FEEDBACK: usize = 5;
    pub const DUCKING: usize = 6;
    pub const PRE_DELAY: usize = 7;
    pub const TONE: usize = 8;
    pub const WIDTH: usize = 9;
}
pub mod master_idx {
    pub const INPUT_GAIN: usize = 0;
    pub const CEILING: usize = 1;
    pub const RELEASE: usize = 2;
    pub const LOOK: usize = 3;
    pub const AUTO: usize = 4;
    pub const LINK: usize = 5;
    pub const OUTPUT: usize = 6;
}
pub mod tune_idx {
    pub const ROOT_NOTE: usize = 0;
    pub const SCALE: usize = 1;
    pub const RETUNE_SPEED: usize = 2;
    pub const AMOUNT: usize = 3;
}

/// Delay divisions of GD Space, in beats (1/4, 1/8, dotted 1/8, 1/16, 1/2).
pub const SPACE_DIVISIONS: [&str; 5] = ["1/4", "1/8", "1/8 pontuado", "1/16", "1/2"];
const SPACE_BEATS: [f32; 5] = [1.0, 0.5, 0.75, 0.25, 2.0];
/// GD Tune scales, in catalog order; the values are `pitch::scale_mask` ids.
pub const TUNE_SCALES: [&str; 4] = ["Maior", "Menor natural", "Menor harmônica", "Cromática"];
const TUNE_SCALE_IDS: [u32; 4] = [1, 2, 5, 0];

fn block(values: &[f32]) -> ParamBlock {
    let mut pb = ParamBlock::default();
    pb.values[..values.len()].copy_from_slice(values);
    pb
}

fn coef(sr: f32, ms: f32) -> f32 {
    (-1.0 / (sr * ms.max(0.01) / 1000.0)).exp()
}

// ------------------------------------------------------------------ GD Glue

/// Bus compressor: soft-knee, stereo-linked detector with a high-pass so the
/// kick/sub does not pump the whole bus, makeup gain and a parallel mix
/// (Mix < 100 % blends the compressed signal under the dry one). The detector
/// can listen to a sidechain key instead of its own input.
pub struct GdGlue {
    sr: f32,
    thr: f32,
    ratio: f32,
    att: f32,
    rel: f32,
    makeup: f32,
    mix: f32,
    det_hp: [Biquad; 2],
    det_hp_key: Biquad,
    env_db: f32,
    gr: f32,
    det_db: f32,
    in_db: f32,
    out_db: f32,
    params: Option<ParamBlock>,
}

impl Default for GdGlue {
    fn default() -> Self {
        Self {
            sr: 48000.0,
            thr: -14.0,
            ratio: 2.0,
            att: 0.0,
            rel: 0.0,
            makeup: 1.0,
            mix: 1.0,
            det_hp: [Biquad::default(); 2],
            det_hp_key: Biquad::default(),
            env_db: 0.0,
            gr: 0.0,
            det_db: -120.0,
            in_db: -120.0,
            out_db: -120.0,
            params: None,
        }
    }
}

impl GdGlue {
    fn curve(&self, x_db: f32) -> f32 {
        // static gain reduction (dB, ≤ 0), 6 dB soft knee — the Comp curve
        let over = x_db - self.thr;
        let slope = 1.0 / self.ratio - 1.0;
        let knee = 6.0;
        if 2.0 * over < -knee {
            0.0
        } else if 2.0 * over > knee {
            slope * over
        } else {
            let t = over + knee / 2.0;
            slope * t * t / (2.0 * knee)
        }
    }

    fn run(&mut self, l: &mut [f32], r: &mut [f32], key: Option<&[f32]>) {
        let (mut gr_min, mut det_pk, mut in_pk, mut out_pk) = (0f32, 0f32, 0f32, 0f32);
        for i in 0..l.len() {
            let (a, b) = (l[i], r[i]);
            in_pk = in_pk.max(a.abs().max(b.abs()));
            let det = match key {
                Some(k) => self.det_hp_key.tick(k[i]).abs(),
                None => {
                    let dl = self.det_hp[0].tick(a);
                    let dr = self.det_hp[1].tick(b);
                    dl.abs().max(dr.abs())
                }
            };
            det_pk = det_pk.max(det);
            let target = self.curve(gain_to_db(det).max(-120.0));
            let k = if target < self.env_db { self.att } else { self.rel };
            self.env_db = flush(target + (self.env_db - target) * k);
            let wet = db_to_gain(self.env_db) * self.makeup;
            let g = (1.0 - self.mix) + self.mix * wet;
            l[i] = a * g;
            r[i] = b * g;
            out_pk = out_pk.max(l[i].abs().max(r[i].abs()));
            gr_min = gr_min.min(self.env_db);
        }
        self.gr = gr_min;
        self.det_db = gain_to_db(det_pk).max(-120.0);
        self.in_db = gain_to_db(in_pk).max(-120.0);
        self.out_db = gain_to_db(out_pk).max(-120.0);
    }
}

impl Processor for GdGlue {
    fn prepare(&mut self, sr: f32, _max: usize) {
        self.sr = sr;
        if let Some(p) = self.params {
            self.set_params(&p);
        }
    }
    fn set_params(&mut self, p: &ParamBlock) {
        self.params = Some(*p);
        let v = p.values;
        self.thr = v[glue_idx::THRESHOLD].clamp(-40.0, 0.0);
        self.ratio = v[glue_idx::RATIO].clamp(1.0, 10.0);
        self.att = coef(self.sr, v[glue_idx::ATTACK].clamp(0.1, 100.0));
        self.rel = coef(self.sr, v[glue_idx::RELEASE].clamp(20.0, 1000.0));
        self.makeup = db_to_gain(v[glue_idx::MAKEUP].clamp(-6.0, 18.0));
        self.mix = (v[glue_idx::MIX] / 100.0).clamp(0.0, 1.0);
        let hp = v[glue_idx::DETECTOR_HP].clamp(20.0, 400.0);
        for f in self.det_hp.iter_mut().chain([&mut self.det_hp_key]) {
            if hp <= 20.5 {
                f.bypass();
            } else {
                f.set(FilterType::Highpass, self.sr, hp, 0.707, 0.0);
            }
        }
    }
    fn process(&mut self, l: &mut [f32], r: &mut [f32], _c: &ProcessCtx) {
        self.run(l, r, None);
    }
    fn process_keyed(&mut self, l: &mut [f32], r: &mut [f32], key: &[f32], _c: &ProcessCtx) {
        self.run(l, r, Some(key));
    }
    fn reset(&mut self) {
        self.env_db = 0.0;
        self.gr = 0.0;
        for f in self.det_hp.iter_mut().chain([&mut self.det_hp_key]) {
            f.reset();
        }
    }
    fn tail_samples(&self) -> Option<usize> {
        Some(decay_samples(self.rel, 17.0) + (self.sr * 0.1) as usize)
    }
    fn gain_reduction_db(&self) -> f32 {
        self.gr
    }
    fn meters(&self, out: &mut [f32; METERS]) {
        out[0] = self.gr;
        out[1] = self.det_db;
        out[2] = self.in_db;
        out[3] = self.out_db;
    }
}

// ----------------------------------------------------------------- GD Vocal

/// The whole vocal chain in one slot, in the order a voice is usually fixed:
/// high-pass → gate → 3-band EQ → de-esser → compressor → saturation → air
/// (high shelf) → output. Gate/DeEss/Comp are the existing processors; the
/// de-esser and gate run with no look-ahead, so the chain adds no latency.
pub struct GdVocal {
    sr: f32,
    hp: [Biquad; 2],
    gate: Gate,
    eq: [[Biquad; 3]; 2],
    deess: DeEss,
    comp: Comp,
    sat_amount: f32,
    sat_drive: f32,
    air: [Biquad; 2],
    out_gain: f32,
    out_smooth: Smooth,
    in_db: f32,
    out_db: f32,
    params: Option<ParamBlock>,
}

impl Default for GdVocal {
    fn default() -> Self {
        Self {
            sr: 48000.0,
            hp: [Biquad::default(); 2],
            gate: Gate::default(),
            eq: [[Biquad::default(); 3]; 2],
            deess: DeEss::default(),
            comp: Comp::default(),
            sat_amount: 0.0,
            sat_drive: 1.0,
            air: [Biquad::default(); 2],
            out_gain: 1.0,
            out_smooth: Smooth::default(),
            in_db: -120.0,
            out_db: -120.0,
            params: None,
        }
    }
}

impl GdVocal {
    fn apply(&mut self) {
        let Some(p) = self.params else { return };
        let v = p.values;
        let sr = self.sr;
        let hp = v[vocal_idx::HIGH_PASS].clamp(20.0, 300.0);
        for f in &mut self.hp {
            if hp <= 20.5 {
                f.bypass();
            } else {
                f.set(FilterType::Highpass, sr, hp, 0.707, 0.0);
            }
        }
        // gate: gentle expander into a low floor, 40 ms hold so word ends do not chatter
        self.gate.set_params(&block(&[
            v[vocal_idx::GATE].clamp(-70.0, -20.0), // thr
            4.0,                                    // hysteresis
            20.0,                                   // ratio
            -60.0,                                  // floor
            1.0,                                    // attack ms
            40.0,                                   // hold ms
            v[vocal_idx::GATE_RELEASE].clamp(20.0, 1000.0),
            0.0, // look-ahead: none (zero latency)
            0.0, // mode: gate
            20.0,
            20000.0,
            0.0, // peak detect
            0.0, // no listen
        ]));
        // 3-band EQ: low shelf / presence bell / high shelf
        for ch in &mut self.eq {
            ch[0].set(FilterType::LowShelf, sr, 180.0, 0.707, v[vocal_idx::EQ_LOW].clamp(-12.0, 12.0));
            ch[1].set(FilterType::Peak, sr, 2500.0, 0.8, v[vocal_idx::EQ_MID].clamp(-12.0, 12.0));
            ch[2].set(FilterType::HighShelf, sr, 8000.0, 0.707, v[vocal_idx::EQ_HIGH].clamp(-12.0, 12.0));
        }
        // de-esser: one knob drives threshold and range together
        let amount = (v[vocal_idx::DEESSER] / 100.0).clamp(0.0, 1.0);
        self.deess.set_params(&block(&[
            -18.0 - 35.0 * amount, // thr
            14.0 * amount,         // range dB
            6500.0,                // freq
            0.0,                   // split band
            0.0,                   // look-ahead: none (zero latency)
            0.0,                   // no listen
            0.0,                   // absolute detect
        ]));
        // compressor: RMS detection levels the body of the voice, not its transients
        self.comp.set_params(&block(&[
            v[vocal_idx::COMP_THRESHOLD].clamp(-40.0, 0.0),
            v[vocal_idx::COMP_RATIO].clamp(1.0, 10.0),
            v[vocal_idx::COMP_ATTACK].clamp(0.1, 100.0),
            v[vocal_idx::COMP_RELEASE].clamp(20.0, 1000.0),
            0.0, // makeup: the Output knob is the level decision
            1.0, // RMS
        ]));
        let sat = (v[vocal_idx::SATURATION] / 100.0).clamp(0.0, 1.0);
        self.sat_amount = sat;
        self.sat_drive = 1.0 + 9.0 * sat;
        let air_db = (v[vocal_idx::AIR] / 100.0).clamp(0.0, 1.0) * 8.0;
        for f in &mut self.air {
            f.set(FilterType::HighShelf, sr, 12000.0, 0.707, air_db);
        }
        self.out_gain = db_to_gain(v[vocal_idx::OUTPUT].clamp(-12.0, 12.0));
        if self.out_smooth.v == 0.0 {
            self.out_smooth.v = self.out_gain;
        }
    }
}

impl Processor for GdVocal {
    fn prepare(&mut self, sr: f32, max: usize) {
        self.sr = sr;
        self.gate.prepare(sr, max);
        self.deess.prepare(sr, max);
        self.comp.prepare(sr, max);
        self.out_smooth.setup(sr, 20.0);
        self.apply();
    }
    fn set_params(&mut self, p: &ParamBlock) {
        self.params = Some(*p);
        self.apply();
    }
    fn process(&mut self, l: &mut [f32], r: &mut [f32], c: &ProcessCtx) {
        let in_pk = l.iter().chain(r.iter()).fold(0f32, |m, x| m.max(x.abs()));
        for i in 0..l.len() {
            l[i] = self.hp[0].tick(l[i]);
            r[i] = self.hp[1].tick(r[i]);
        }
        self.gate.process(l, r, c);
        for i in 0..l.len() {
            for b in &mut self.eq[0] {
                l[i] = b.tick(l[i]);
            }
            for b in &mut self.eq[1] {
                r[i] = b.tick(r[i]);
            }
        }
        self.deess.process(l, r, c);
        self.comp.process(l, r, c);
        let (a, k) = (self.sat_amount, self.sat_drive);
        let norm = k.sqrt();
        let mut out_pk = 0f32;
        for i in 0..l.len() {
            let g = self.out_smooth.next(self.out_gain);
            let shape = |x: f32| if a > 0.0 { (1.0 - a) * x + a * (k * x).tanh() / norm } else { x };
            l[i] = self.air[0].tick(shape(l[i])) * g;
            r[i] = self.air[1].tick(shape(r[i])) * g;
            out_pk = out_pk.max(l[i].abs().max(r[i].abs()));
        }
        self.in_db = gain_to_db(in_pk).max(-120.0);
        self.out_db = gain_to_db(out_pk).max(-120.0);
    }
    fn reset(&mut self) {
        for f in self.hp.iter_mut().chain(self.eq.iter_mut().flatten()).chain(self.air.iter_mut()) {
            f.reset();
        }
        self.gate.reset();
        self.deess.reset();
        self.comp.reset();
    }
    fn park(&mut self) {
        self.reset();
        self.gate.park();
        self.deess.park();
        self.comp.park();
        self.out_smooth.v = self.out_gain;
    }
    fn tail_samples(&self) -> Option<usize> {
        let sub = [self.gate.tail_samples(), self.deess.tail_samples(), self.comp.tail_samples()];
        let mut tail = (self.sr * 0.25) as usize; // EQ/air ring-down
        for t in sub {
            tail = tail.max(t?);
        }
        Some(tail)
    }
    fn gain_reduction_db(&self) -> f32 {
        self.comp.gain_reduction_db()
    }
    fn meters(&self, out: &mut [f32; METERS]) {
        let mut gate_m = [0f32; METERS];
        self.gate.meters(&mut gate_m);
        out[0] = self.comp.gain_reduction_db();
        out[1] = gate_m[1];
        out[2] = self.deess.gain_reduction_db();
        out[3] = self.in_db;
        out[4] = self.out_db;
    }
}

// ----------------------------------------------------------------- GD Space

/// Reverb + tempo-synced delay in parallel under one ducking control: the wet
/// sum steps aside while the dry signal plays and blooms back in the gaps, so
/// the voice stays in front. The dry path is never delayed (zero latency);
/// pre-delay only moves the reverb.
pub struct GdSpace {
    sr: f32,
    reverb: ReverbV2,
    delay: Delay,
    ducker: WetDucker,
    rev_gain: f32,
    dly_gain: f32,
    rev_smooth: Smooth,
    dly_smooth: Smooth,
    width: f32,
    // scratch, allocated in prepare: [reverb l/r, delay l/r]
    scratch: [Vec<f32>; 4],
    wet_n: usize,
    wet_db: f32,
    duck_db: f32,
    delay_ms: f32,
    params: Option<ParamBlock>,
}

impl Default for GdSpace {
    fn default() -> Self {
        Self {
            sr: 48000.0,
            reverb: ReverbV2::default(),
            delay: Delay::default(),
            ducker: WetDucker::default(),
            rev_gain: 0.0,
            dly_gain: 0.0,
            rev_smooth: Smooth::default(),
            dly_smooth: Smooth::default(),
            width: 1.0,
            scratch: [Vec::new(), Vec::new(), Vec::new(), Vec::new()],
            wet_n: 0,
            wet_db: -120.0,
            duck_db: 0.0,
            delay_ms: 0.0,
            params: None,
        }
    }
}

impl GdSpace {
    fn apply(&mut self) {
        let Some(p) = self.params else { return };
        let v = p.values;
        self.rev_gain = (v[space_idx::REVERB_MIX] / 100.0).clamp(0.0, 1.0);
        self.dly_gain = (v[space_idx::DELAY_MIX] / 100.0).clamp(0.0, 1.0);
        if self.rev_smooth.v == 0.0 && self.dly_smooth.v == 0.0 {
            self.rev_smooth.v = self.rev_gain;
            self.dly_smooth.v = self.dly_gain;
        }
        let size = (v[space_idx::REVERB_SIZE] / 100.0).clamp(0.0, 1.0);
        let decay = (v[space_idx::REVERB_DECAY] / 100.0).clamp(0.0, 1.0);
        let tone = v[space_idx::TONE].clamp(-100.0, 100.0);
        self.width = (v[space_idx::WIDTH] / 100.0).clamp(0.0, 2.0);
        // reverb wet-only (mix 100 % = wet 1, dry 0); our own ducker handles the wet sum
        self.reverb.set_params(&block(&[
            0.2 * 30f32.powf(decay),                                  // decay s: 0.2 .. 6
            v[space_idx::PRE_DELAY].clamp(0.0, 150.0),                // pre-delay ms
            180.0,                                                    // wet low cut
            (7000.0 * 2f32.powf(tone / 50.0)).clamp(2000.0, 16000.0), // wet high cut
            (self.width * 100.0).min(100.0),                          // width
            100.0,                                                    // mix: wet only
            tone,                                                     // tone
            0.0,                                                      // plate
            0.0,                                                      // ducking: ours, on the sum
            50.0,                                                     // early
            1.0,                                                      // bass decay
            50.0,                                                     // modulation
            25.0 * 16f32.powf(size),                                  // room %: 25 .. 400
        ]));
        let div = (v[space_idx::DELAY_DIVISION].round() as usize).min(SPACE_BEATS.len() - 1);
        // delay wet-only (dry 0), tempo-synced, ping-pong
        self.delay.set_params(&block(&[
            100.0, // input
            0.0,   // sync: tempo
            SPACE_BEATS[div],
            375.0, // free time (unused while synced)
            0.0,   // keep pitch off
            40.0,  // smoothing
            0.0,   // offset
            -30.0, // pan
            2.0,   // model: ping-pong
            100.0, // spread
            v[space_idx::DELAY_FEEDBACK].clamp(0.0, 85.0),
            1.0, // loop filter: LP
            (4500.0 * 2f32.powf(tone / 50.0)).clamp(500.0, 16000.0),
            0.0,     // resonance
            48000.0, // sample rate (off)
            24.0,    // bits (off)
            1.0,     // distortion: sat
            0.0,     // threshold
            50.0,    // knee
            0.0,     // symmetry
            0.0,     // diffusion
            50.0,    // diff. spread
            0.5,     // LFO rate
            0.0,     // mod time
            0.0,     // mod cutoff
            100.0,   // wet
            tone,    // tone
            0.0,     // dry: wet only
            0.0,     // ducking: ours, on the sum
        ]));
        self.ducker.set_depth_db((v[space_idx::DUCKING] / 100.0).clamp(0.0, 1.0) * 12.0);
    }
}

impl Processor for GdSpace {
    fn prepare(&mut self, sr: f32, max: usize) {
        self.sr = sr;
        self.reverb.prepare(sr, max);
        self.delay.prepare(sr, max);
        self.ducker.prepare(sr);
        self.rev_smooth.setup(sr, 20.0);
        self.dly_smooth.setup(sr, 20.0);
        for s in &mut self.scratch {
            *s = vec![0.0; max.max(1)];
        }
        self.apply();
    }
    fn set_params(&mut self, p: &ParamBlock) {
        self.params = Some(*p);
        self.apply();
    }
    fn process(&mut self, l: &mut [f32], r: &mut [f32], c: &ProcessCtx) {
        if self.scratch[0].is_empty() {
            return;
        }
        let cap = self.scratch[0].len();
        let mut wet_pk = 0f32;
        let mut duck_min = 1f32;
        let mut at = 0usize;
        while at < l.len() {
            let n = (l.len() - at).min(cap);
            let (dry_l, dry_r) = (&l[at..at + n], &r[at..at + n]);
            let [rev_l, rev_r, dly_l, dly_r] = &mut self.scratch;
            rev_l[..n].copy_from_slice(dry_l);
            rev_r[..n].copy_from_slice(dry_r);
            dly_l[..n].copy_from_slice(dry_l);
            dly_r[..n].copy_from_slice(dry_r);
            self.reverb.process(&mut rev_l[..n], &mut rev_r[..n], c);
            self.delay.process(&mut dly_l[..n], &mut dly_r[..n], c);
            for i in 0..n {
                let duck = self.ducker.tick(dry_l[i], dry_r[i], i % 16 == 0);
                duck_min = duck_min.min(duck);
                let rg = self.rev_smooth.next(self.rev_gain);
                let dg = self.dly_smooth.next(self.dly_gain);
                let wl = (rev_l[i] * rg + dly_l[i] * dg) * duck;
                let wr = (rev_r[i] * rg + dly_r[i] * dg) * duck;
                // width on the wet sum (the reverb already caps its own at 100 %)
                let mid = 0.5 * (wl + wr);
                let side = 0.5 * (wl - wr) * self.width;
                let (wl, wr) = (mid + side, mid - side);
                rev_l[i] = wl;
                rev_r[i] = wr;
                wet_pk = wet_pk.max(wl.abs().max(wr.abs()));
            }
            for i in 0..n {
                l[at + i] += rev_l[i];
                r[at + i] += rev_r[i];
            }
            self.wet_n = n;
            at += n;
        }
        let mut dm = [0f32; METERS];
        self.delay.meters(&mut dm);
        self.delay_ms = dm[7];
        self.wet_db = gain_to_db(wet_pk).max(-120.0);
        self.duck_db = gain_to_db(duck_min).min(0.0);
    }
    fn reset(&mut self) {
        self.reverb.reset();
        self.delay.reset();
        self.ducker.reset();
        self.wet_n = 0;
    }
    fn park(&mut self) {
        self.reverb.park();
        self.delay.park();
        self.ducker.reset();
        self.rev_smooth.v = self.rev_gain;
        self.dly_smooth.v = self.dly_gain;
        self.wet_n = 0;
    }
    fn tail_samples(&self) -> Option<usize> {
        let tail = self.reverb.tail_samples()?.max(self.delay.tail_samples()?);
        Some(tail + self.sr as usize) // ducking release blooming back
    }
    fn meters(&self, out: &mut [f32; METERS]) {
        out[0] = self.wet_db;
        out[1] = self.duck_db;
        out[2] = self.delay_ms;
        out[3] = self.rev_gain * 100.0;
        out[4] = self.dly_gain * 100.0;
    }
    fn wet_tap(&self) -> Option<&[f32]> {
        Some(&self.scratch[0][..self.wet_n.min(self.scratch[0].len())])
    }
}

// ---------------------------------------------------------------- GD Master

/// Final limiter: input gain into the true-peak look-ahead limiter, ceiling,
/// release (with the program-dependent auto mode), stereo link and an output
/// trim that can only turn down, so the ceiling always holds. Latency is the
/// limiter's look-ahead + detector delay, reported through the catalog.
pub struct GdMaster {
    sr: f32,
    limiter: LimiterV2,
    input_gain: f32,
    look_ms: f32,
    in_db: f32,
    out_db: f32,
    in_rms_db: f32,
    out_rms_db: f32,
    params: Option<ParamBlock>,
}

impl Default for GdMaster {
    fn default() -> Self {
        Self {
            sr: 48000.0,
            limiter: LimiterV2::default(),
            input_gain: 1.0,
            look_ms: 3.0,
            in_db: -120.0,
            out_db: -120.0,
            in_rms_db: -120.0,
            out_rms_db: -120.0,
            params: None,
        }
    }
}

impl GdMaster {
    fn apply(&mut self) {
        let Some(p) = self.params else { return };
        let v = p.values;
        // input gain is ours (it may also turn down); the limiter's own gain stays 0
        self.input_gain = db_to_gain(v[master_idx::INPUT_GAIN].clamp(-12.0, 24.0));
        self.look_ms = v[master_idx::LOOK].clamp(1.0, 5.0);
        self.limiter.set_params(&block(&[
            0.0,
            v[master_idx::CEILING].clamp(-6.0, 0.0),
            v[master_idx::RELEASE].clamp(10.0, 1000.0),
            if v[master_idx::AUTO] >= 0.5 { 1.0 } else { 0.0 },
            self.look_ms,
            v[master_idx::LINK].clamp(0.0, 100.0),
            v[master_idx::OUTPUT].clamp(-12.0, 0.0),
        ]));
    }
}

impl Processor for GdMaster {
    fn prepare(&mut self, sr: f32, max: usize) {
        self.sr = sr;
        self.limiter.prepare(sr, max);
        self.apply();
    }
    fn set_params(&mut self, p: &ParamBlock) {
        self.params = Some(*p);
        self.apply();
    }
    fn process(&mut self, l: &mut [f32], r: &mut [f32], c: &ProcessCtx) {
        let (mut in_pk, mut in_sq) = (0f32, 0f64);
        for i in 0..l.len() {
            l[i] *= self.input_gain;
            r[i] *= self.input_gain;
            in_pk = in_pk.max(l[i].abs().max(r[i].abs()));
            in_sq += f64::from(l[i]) * f64::from(l[i]) + f64::from(r[i]) * f64::from(r[i]);
        }
        self.limiter.process(l, r, c);
        let (mut out_pk, mut out_sq) = (0f32, 0f64);
        for i in 0..l.len() {
            out_pk = out_pk.max(l[i].abs().max(r[i].abs()));
            out_sq += f64::from(l[i]) * f64::from(l[i]) + f64::from(r[i]) * f64::from(r[i]);
        }
        let n = (2 * l.len()).max(1) as f64;
        self.in_db = gain_to_db(in_pk).max(-120.0);
        self.out_db = gain_to_db(out_pk).max(-120.0);
        self.in_rms_db = (10.0 * (in_sq / n).max(1e-12).log10()) as f32;
        self.out_rms_db = (10.0 * (out_sq / n).max(1e-12).log10()) as f32;
    }
    fn reset(&mut self) {
        self.limiter.reset();
    }
    fn park(&mut self) {
        self.limiter.park();
    }
    fn latency_samples(&self) -> usize {
        super::limiter_v2::latency_samples(self.look_ms, self.sr)
    }
    fn tail_samples(&self) -> Option<usize> {
        self.limiter.tail_samples()
    }
    fn gain_reduction_db(&self) -> f32 {
        self.limiter.gain_reduction_db()
    }
    fn meters(&self, out: &mut [f32; METERS]) {
        out[0] = self.limiter.gain_reduction_db();
        out[1] = self.in_db;
        out[2] = self.out_db;
        out[3] = self.in_rms_db;
        out[4] = self.out_rms_db;
    }
}

// ------------------------------------------------------------------ GD Tune

/// Real-time autotune on the shared YIN detector + TD-PSOLA: detect the note,
/// snap it to the key/scale, glide the correction at the Retune speed and
/// apply Amount of it. Mono in/out (the voice), like Pitch Correct; latency
/// is the same detector/PSOLA alignment, reported through the catalog.
pub struct GdTune {
    sr: f32,
    det: Option<Detector>,
    psola: Option<Psola>,
    align: Vec<f32>,
    align_w: usize,
    key: u32,
    mask: u16,
    speed: f32,
    amount: f32,
    period: f32,
    corr: f32,
    last_note: f32,
    m: [f32; 7],
    params: Option<ParamBlock>,
    quiet: usize,
    dormant: bool,
}

impl Default for GdTune {
    fn default() -> Self {
        Self {
            sr: 48000.0,
            det: None,
            psola: None,
            align: Vec::new(),
            align_w: 0,
            key: 0,
            mask: scale_mask(1),
            speed: 45.0,
            amount: 0.9,
            period: 0.0,
            corr: 0.0,
            last_note: 0.0,
            m: [0.0; 7],
            params: None,
            quiet: 0,
            dormant: true,
        }
    }
}

/// Detector window centre minus PSOLA's look-back (same alignment as Pitch Correct).
fn align_delay(sr: f32) -> usize {
    Detector::new(sr).latency().saturating_sub(Psola::new(sr).half_grain())
}

impl GdTune {
    fn go_dormant(&mut self) {
        if let Some(d) = self.det.as_mut() {
            d.clear();
        }
        if let Some(p) = self.psola.as_mut() {
            p.clear();
        }
        self.align.fill(0.0);
        self.align_w = 0;
        self.period = 0.0;
        self.corr = 0.0;
        self.last_note = 0.0;
        self.m = [0.0; 7];
        self.quiet = 0;
        self.dormant = true;
    }
}

impl Processor for GdTune {
    fn prepare(&mut self, sr: f32, _max: usize) {
        self.sr = sr;
        self.quiet = 0;
        self.dormant = true;
        self.det = Some(Detector::new(sr));
        self.psola = Some(Psola::new(sr));
        self.align = vec![0.0; align_delay(sr)];
        self.align_w = 0;
        if let Some(p) = self.params {
            self.set_params(&p);
        }
    }
    fn set_params(&mut self, p: &ParamBlock) {
        self.params = Some(*p);
        let v = p.values;
        self.key = (v[tune_idx::ROOT_NOTE].round() as i32).rem_euclid(12) as u32;
        let scale = (v[tune_idx::SCALE].round() as usize).min(TUNE_SCALE_IDS.len() - 1);
        self.mask = scale_mask(TUNE_SCALE_IDS[scale]);
        self.speed = v[tune_idx::RETUNE_SPEED].clamp(0.0, 100.0);
        self.amount = (v[tune_idx::AMOUNT] / 100.0).clamp(0.0, 1.0);
    }
    fn process(&mut self, l: &mut [f32], r: &mut [f32], _c: &ProcessCtx) {
        // dormancy, like Pitch Correct: a second of digital silence flushes the
        // state to one canonical idle, so a parked (skipped) chain wakes up the same
        let silent = l.iter().all(|&x| x == 0.0) && r.iter().all(|&x| x == 0.0);
        if silent {
            if self.dormant {
                return;
            }
            if self.quiet >= self.sr as usize {
                self.go_dormant();
                return;
            }
            self.quiet += l.len();
        } else {
            self.quiet = 0;
            self.dormant = false;
        }
        let (Some(det), Some(ps)) = (self.det.as_mut(), self.psola.as_mut()) else { return };
        let sr = self.sr;
        // speed % → glide time constant: 100 % is the hard-tune step, 0 % ≈ 400 ms
        let tau_ms = 400.0 * (1.0 - self.speed / 100.0).powi(2);
        let k = if tau_ms <= 0.5 { 1.0 } else { 1.0 - (-4.0 / tau_ms).exp() };
        for i in 0..l.len() {
            let x = (l[i] + r[i]) * 0.5;
            if det.push(x) {
                if det.hz > 0.0 && det.confidence > 0.55 {
                    let m = hz_to_midi(det.hz);
                    det.hint = det.hz;
                    self.period = sr / det.hz;
                    let mut note = snap(m, self.key, self.mask);
                    // hysteresis: keep the current note until the voice is clearly
                    // closer to another, so a boundary hover does not warble
                    if self.last_note != 0.0
                        && note != self.last_note
                        && (m - self.last_note).abs() <= 0.5
                        && (m - self.last_note).abs() - (m - note).abs() < 0.3
                    {
                        note = self.last_note;
                    }
                    self.last_note = note;
                    let want = (note - m) * self.amount;
                    self.corr += (want - self.corr) * k;
                    self.m = [det.hz, midi_to_hz(note), midi_to_hz(m + self.corr), det.confidence, m, note, self.corr * 100.0];
                } else {
                    self.period = 0.0;
                    self.corr *= 0.9;
                    self.last_note = 0.0;
                    det.hint = 0.0;
                    self.m = [0.0, 0.0, 0.0, det.confidence, 0.0, 0.0, 0.0];
                }
            }
            let ratio = 2f32.powf(self.corr / 12.0);
            let n = self.align.len();
            let xd = if n > 0 {
                let d = self.align[self.align_w];
                self.align[self.align_w] = x;
                self.align_w = (self.align_w + 1) % n;
                d
            } else {
                x
            };
            let y = ps.process(xd, self.period, ratio, 1.0);
            l[i] = y;
            r[i] = y;
        }
    }
    fn reset(&mut self) {
        if let Some(p) = self.psola.as_mut() {
            p.reset();
        }
        self.align.fill(0.0);
        self.corr = 0.0;
    }
    fn park(&mut self) {
        if !self.dormant {
            self.go_dormant();
        }
    }
    fn latency_samples(&self) -> usize {
        crate::vocal::tune_latency(self.sr)
    }
    fn tail_samples(&self) -> Option<usize> {
        Some(self.align.len() + (self.sr * 1.5) as usize)
    }
    fn meters(&self, out: &mut [f32; METERS]) {
        out[..7].copy_from_slice(&self.m);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::{latency, new_fx, param_block};
    use crate::model::FxKind;

    const SR: f32 = 48000.0;
    const BLK: usize = 512;

    fn make(kind: FxKind, overrides: &[(&str, f64)]) -> Box<dyn Processor> {
        let mut fx = new_fx(1, kind, 120.0);
        for (id, v) in overrides {
            fx.params.insert((*id).to_string(), *v);
        }
        let mut p = super::super::create(kind).unwrap();
        p.prepare(SR, BLK);
        p.set_params(&param_block(&fx));
        p
    }

    fn ctx(frame: usize) -> ProcessCtx {
        ProcessCtx { sample_rate: SR, bpm: 120.0, beat: frame as f64 / SR as f64 * 2.0, playing: true }
    }

    /// Runs `secs` of a stereo signal (same both sides) through `p`, returns the left side.
    fn run(p: &mut dyn Processor, secs: f32, mut sig: impl FnMut(usize) -> f32) -> Vec<f32> {
        let total = (secs * SR) as usize;
        let mut out = Vec::with_capacity(total);
        let mut at = 0;
        while at < total {
            let n = BLK.min(total - at);
            let mut l: Vec<f32> = (0..n).map(|i| sig(at + i)).collect();
            let mut r = l.clone();
            p.process(&mut l, &mut r, &ctx(at));
            out.extend_from_slice(&l);
            at += n;
        }
        out
    }

    fn sine(freq: f32, amp: f32) -> impl FnMut(usize) -> f32 {
        move |i| amp * (std::f32::consts::TAU * freq * i as f32 / SR).sin()
    }

    fn peak(x: &[f32]) -> f32 {
        x.iter().fold(0f32, |m, v| m.max(v.abs()))
    }

    fn rms(x: &[f32]) -> f32 {
        (x.iter().map(|v| v * v).sum::<f32>() / x.len().max(1) as f32).sqrt()
    }

    fn meters(p: &dyn Processor) -> [f32; METERS] {
        let mut m = [0f32; METERS];
        p.meters(&mut m);
        m
    }

    #[test]
    fn glue_compresses_a_loud_signal_and_reports_gr() {
        let mut p = make(
            FxKind::GdGlue,
            &[
                ("threshold", -20.0),
                ("ratio", 4.0),
                ("attack", 1.0),
                ("release", 100.0),
                ("makeup", 0.0),
                ("mix", 100.0),
                ("detectorHp", 20.0),
            ],
        );
        let out = run(&mut *p, 1.0, sine(440.0, 0.9));
        let tail = &out[out.len() / 2..];
        assert!(peak(tail) < 0.6, "peak {} not compressed", peak(tail));
        assert!(p.gain_reduction_db() < -3.0, "GR meter {}", p.gain_reduction_db());
        assert!(meters(&*p)[0] < -3.0);
    }

    #[test]
    fn glue_mix_zero_is_exactly_transparent() {
        let mut p = make(FxKind::GdGlue, &[("threshold", -40.0), ("ratio", 10.0), ("makeup", 18.0), ("mix", 0.0)]);
        let mut sig = sine(330.0, 0.8);
        let input: Vec<f32> = (0..4800).map(|i| sig(i)).collect();
        let mut i = 0;
        let out = run(&mut *p, 0.1, |_| {
            let v = input[i];
            i += 1;
            v
        });
        assert_eq!(out, input, "parallel mix at 0 % must pass the dry signal untouched");
    }

    #[test]
    fn glue_detector_hpf_ignores_sub_bass() {
        let gr = |hp: f64| {
            let mut p = make(
                FxKind::GdGlue,
                &[("threshold", -20.0), ("ratio", 4.0), ("attack", 1.0), ("makeup", 0.0), ("mix", 100.0), ("detectorHp", hp)],
            );
            run(&mut *p, 1.0, sine(40.0, 0.9));
            p.gain_reduction_db()
        };
        assert!(gr(20.0) < -3.0, "without the HPF the sub pumps the bus");
        assert!(gr(400.0) > -1.0, "with the HPF at 400 Hz the 40 Hz tone barely registers");
    }

    #[test]
    fn vocal_gate_closes_on_quiet_and_opens_on_loud() {
        let settings: &[(&str, f64)] = &[
            ("highPass", 20.0),
            ("gate", -40.0),
            ("eqLow", 0.0),
            ("eqMid", 0.0),
            ("eqHigh", 0.0),
            ("deesser", 0.0),
            ("compThreshold", 0.0),
            ("compRatio", 1.0),
            ("saturation", 0.0),
            ("air", 0.0),
            ("output", 0.0),
        ];
        let mut quiet = make(FxKind::GdVocal, settings);
        let out = run(&mut *quiet, 1.0, sine(220.0, 0.001));
        assert!(rms(&out[out.len() / 2..]) < 0.0001, "gate let the quiet signal through: {}", rms(&out[out.len() / 2..]));
        assert!(meters(&*quiet)[1] < -20.0, "gate gain meter {}", meters(&*quiet)[1]);

        let mut loud = make(FxKind::GdVocal, settings);
        let out = run(&mut *loud, 1.0, sine(220.0, 0.3));
        assert!(rms(&out[out.len() / 2..]) > 0.1, "gate stayed shut on a loud voice");
    }

    #[test]
    fn space_wet_at_zero_is_transparent_and_delay_echoes_on_the_grid() {
        let mut dry = make(FxKind::GdSpace, &[("reverbMix", 0.0), ("delayMix", 0.0)]);
        let out = run(&mut *dry, 0.25, sine(440.0, 0.5));
        let mut sig = sine(440.0, 0.5);
        let input: Vec<f32> = (0..out.len()).map(|i| sig(i)).collect();
        assert_eq!(out, input);

        // 1/16 at 120 bpm = 0.125 s = 6000 samples
        let mut p = make(
            FxKind::GdSpace,
            &[("reverbMix", 0.0), ("delayMix", 100.0), ("delayDivision", 3.0), ("delayFeedback", 0.0), ("ducking", 0.0)],
        );
        let out = run(&mut *p, 0.5, |i| if i == 0 { 1.0 } else { 0.0 });
        assert!(peak(&out[100..5000]) < 0.01, "echo arrived early: {}", peak(&out[100..5000]));
        assert!(peak(&out[5500..6500]) > 0.05, "no echo on the 1/16 grid: {}", peak(&out[5500..6500]));
        assert!((meters(&*p)[2] - 125.0).abs() < 2.0, "delay ms meter {}", meters(&*p)[2]);
    }

    #[test]
    fn space_ducking_pulls_the_wet_down_under_a_loud_signal() {
        let mut p = make(FxKind::GdSpace, &[("reverbMix", 50.0), ("delayMix", 0.0), ("ducking", 100.0)]);
        run(&mut *p, 1.0, sine(440.0, 0.8));
        assert!(meters(&*p)[1] < -3.0, "ducking gain meter {}", meters(&*p)[1]);
    }

    #[test]
    fn master_respects_the_ceiling_and_reports_meters() {
        let mut p = make(FxKind::GdMaster, &[("inputGain", 12.0), ("ceiling", -1.0), ("release", 80.0), ("look", 3.0), ("output", 0.0)]);
        let out = run(&mut *p, 1.0, sine(440.0, 0.9));
        let tail = &out[4800..];
        let ceil = db_to_gain(-1.0);
        assert!(peak(tail) <= ceil + 1e-4, "peak {} over the -1 dB ceiling {ceil}", peak(tail));
        assert!(peak(tail) > 0.5, "limiter squashed everything: {}", peak(tail));
        assert!(p.gain_reduction_db() < -3.0);
        let m = meters(&*p);
        assert!(m[1] > 0.0 && m[2] <= -0.99, "in/out peak meters {m:?}");
    }

    #[test]
    fn tune_detects_220_and_440() {
        for freq in [220.0f32, 440.0] {
            let mut p = make(FxKind::GdTune, &[("scale", 3.0), ("amount", 100.0), ("retuneSpeed", 100.0)]);
            run(&mut *p, 1.0, sine(freq, 0.5));
            let m = meters(&*p);
            assert!((m[0] - freq).abs() < 3.0, "detected {} for {freq} Hz", m[0]);
            assert!((m[1] - freq).abs() < 3.0, "target {} for {freq} Hz", m[1]);
            assert!(m[3] > 0.55, "confidence {}", m[3]);
        }
    }

    #[test]
    fn tune_corrects_an_off_note_toward_the_target() {
        // 452 Hz is ~47 cents sharp of A4; chromatic, full amount, hard speed
        let mut p = make(FxKind::GdTune, &[("rootNote", 0.0), ("scale", 3.0), ("amount", 100.0), ("retuneSpeed", 100.0)]);
        let out = run(&mut *p, 1.5, sine(452.0, 0.5));
        let m = meters(&*p);
        assert!((m[0] - 452.0).abs() < 4.0, "detected {}", m[0]);
        assert!((m[1] - 440.0).abs() < 1.0, "target {}", m[1]);
        assert!((m[6] + 47.0).abs() < 12.0, "correction {} cents", m[6]);
        // the output itself sits near 440 Hz (zero crossings of the last half second)
        let tail = &out[out.len() - 24000..];
        let crossings = tail.windows(2).filter(|w| w[0] <= 0.0 && w[1] > 0.0).count();
        let hz = crossings as f32 * 2.0;
        assert!((hz - 440.0).abs() < 20.0, "output pitch ≈ {hz} Hz");
    }

    #[test]
    fn gd_latencies_are_the_ones_the_catalog_reports() {
        for kind in [FxKind::GdGlue, FxKind::GdVocal, FxKind::GdSpace] {
            assert_eq!(latency(&new_fx(1, kind, 120.0), SR), 0, "{kind:?} must add no latency");
        }
        let master = new_fx(1, FxKind::GdMaster, 120.0);
        assert_eq!(latency(&master, SR), super::super::limiter_v2::latency_samples(3.0, SR));
        let mut bypassed = master.clone();
        bypassed.bypass = true;
        assert_eq!(latency(&bypassed, SR), 0);
        assert_eq!(latency(&new_fx(1, FxKind::GdTune, 120.0), SR), crate::vocal::tune_latency(SR));
    }
}
