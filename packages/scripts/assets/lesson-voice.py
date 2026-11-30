#!/usr/bin/env python3
"""Lesson Studio · Dual-Track Lesson Voice-Over Pipeline (Gemini 3.8 Flash TTS · Interactions API).

Reads `voice.voiceId`, `voice.ttsModel`, `voice.pronunciationLexicon`, and `assetBasePath`
from `--config domain.config.json` (zero hardcoded voice IDs or course aliases).

Subcommands:
  dry-run <ID|id1,id2|all>  Audit dual-track narration + tts scripts/styles/tags & estimate runtime
  record  <ID|id1,id2|all>  Synthesize WAV takes via POST /v1beta/interactions (SHA256-cached)
  master  <ID|id1,id2|all>  Two-pass ffmpeg loudnorm (-18 LUFS, TP -1.5) -> 24 kHz mono AAC .m4a
  check   <ID|id1,id2|all>  mlx-whisper word-timestamp verify + align readable CC captions & cues
  all     <ID|id1,id2|all>  Run record -> master -> check sequentially

Usage:
  python3 packages/scripts/assets/lesson-voice.py --config domain.config.json dry-run all
  python3 packages/scripts/assets/lesson-voice.py --config domain.config.json all L01 --workers 4
"""
from __future__ import annotations

import argparse
import base64
import concurrent.futures as cf
import difflib
import hashlib
import io
import json
import os
import platform
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

DEFAULT_TTS_MODEL = 'gemini-3.8-flash-tts'
INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'

# Official Gemini 3.8 TTS inline vocal & pause tags
ALLOWED_INLINE_TAGS = {
    'argh', 'breath', 'heavy breath', 'exhales',
    'cackle', 'cheer', 'chuckle', 'chuckles', 'cough',
    'cry', 'gasp', 'giggle', 'groan',
    'growl', 'grunt', 'grr', 'hiss',
    'laugh', 'laughter', 'moan', 'pant', 'pff', 'phew',
    'scream', 'shout', 'shriek', 'sigh', 'sighs',
    'sneeze', 'snicker', 'snort', 'sob',
    'throat-clearing', 'tsk', 'whimper', 'whispers', 'whispering',
    'yawn', 'short pause', 'long pause',
}

INLINE_TAG_RE = re.compile(r'<([^<>]+)>')


class BillingDepletedError(RuntimeError):
    """Raised on HTTP 402 so batch runs stop immediately instead of spinning retries."""


def load_domain_config(config_path: str | None) -> tuple[dict, Path]:
    """Load domain.config.json (if provided) and return (merged_config, base_dir)."""
    defaults = {
        'projectId': 'lesson-studio',
        'displayName': 'Lesson Studio',
        'domain': 'general',
        'assetBasePath': '/assets/lessons/',
        'voice': {
            'ttsModel': DEFAULT_TTS_MODEL,
            'voiceId': '',
            'pronunciationLexicon': {},
        },
    }
    if not config_path:
        return defaults, Path.cwd()

    p = Path(config_path).resolve()
    if not p.exists():
        sys.exit(f'ERROR: Domain config file not found: {p}')
    try:
        raw = json.loads(p.read_text('utf-8'))
    except json.JSONDecodeError as exc:
        sys.exit(f'ERROR: Invalid JSON in domain config ({p}): {exc}')

    voice_in = raw.get('voice') if isinstance(raw.get('voice'), dict) else {}
    lex_in = voice_in.get('pronunciationLexicon') if isinstance(voice_in.get('pronunciationLexicon'), dict) else {}

    merged = {
        'projectId': str(raw.get('projectId') or defaults['projectId']),
        'displayName': str(raw.get('displayName') or defaults['displayName']),
        'domain': str(raw.get('domain') or defaults['domain']),
        'assetBasePath': str(raw.get('assetBasePath') or defaults['assetBasePath']),
        'voice': {
            'ttsModel': str(voice_in.get('ttsModel') or DEFAULT_TTS_MODEL),
            'voiceId': str(voice_in.get('voiceId') or '').strip(),
            'pronunciationLexicon': {str(k): str(v) for k, v in lex_in.items()},
        },
    }
    return merged, p.parent


def resolve_paths(args, config: dict, base_dir: Path) -> dict[str, Path | str]:
    asset_base = '/' + str(config.get('assetBasePath') or '/assets/lessons/').strip('/') + '/'
    lessons_dir = Path(args.lessons_dir).resolve() if args.lessons_dir else (base_dir / 'content/lessons').resolve()
    takes_dir = Path(args.takes_dir).resolve() if args.takes_dir else (base_dir / 'scratch/voice/lessons').resolve()
    out_dir = (
        Path(args.out_dir).resolve()
        if args.out_dir
        else (base_dir / 'site' / asset_base.lstrip('/') / 'voice/lessons').resolve()
    )
    return {
        'base_dir': base_dir,
        'asset_base': asset_base,
        'lessons_dir': lessons_dir,
        'takes_dir': takes_dir,
        'out_dir': out_dir,
    }


def resolve_api_key() -> str:
    """Resolve GEMINI_API_KEY from environment or macOS Keychain."""
    env_k = os.environ.get('GEMINI_API_KEY', '').strip()
    if env_k:
        return env_k
    if platform.system() == 'Darwin':
        try:
            proc = subprocess.run(
                ['security', 'find-generic-password', '-s', 'GEMINI_API_KEY', '-w'],
                capture_output=True, text=True, check=False,
            )
            kc = proc.stdout.strip()
            if kc:
                return kc
        except OSError as exc:
            sys.exit(f'ERROR: GEMINI_API_KEY not set and macOS Keychain lookup failed: {exc}')
    sys.exit('ERROR: Missing GEMINI_API_KEY in environment (or macOS Keychain).')


def resolve_lessons(target: str, lessons_dir: Path) -> list[str]:
    t = target.strip()
    if t.lower() == 'all':
        if not lessons_dir.exists():
            sys.exit(f'ERROR: Lessons directory not found: {lessons_dir}')
        ids = sorted(
            [p.name for p in lessons_dir.iterdir() if p.is_dir() and (p / 'spec.json').exists()],
            key=lambda s: [int(x) if x.isdigit() else x.lower() for x in re.split(r'(\d+)', s)],
        )
        if not ids:
            sys.exit(f'ERROR: No lesson spec.json files found under {lessons_dir}')
        return ids

    ids = [x.strip() for x in t.split(',') if x.strip()]
    for lid in ids:
        spec_file = lessons_dir / lid / 'spec.json'
        if not spec_file.exists():
            sys.exit(f'ERROR: Lesson spec not found: {spec_file}')
    return ids


def iter_slides(spec: dict) -> list[tuple[int, str, dict]]:
    """Return list of (1-based index, short clip slug e.g. 's01', slide dict)."""
    slides: list[dict] = []
    if isinstance(spec.get('decks'), list) and spec['decks']:
        for deck in spec['decks']:
            slides.extend(deck.get('slides') or [])
    else:
        slides = spec.get('deck', {}).get('slides') or spec.get('slides') or []
    return [(idx, f's{idx:02d}', sl) for idx, sl in enumerate(slides, start=1)]


def get_readable_narration(sl: dict) -> str:
    n = sl.get('narration')
    if isinstance(n, str):
        return n.strip()
    if isinstance(n, dict):
        if isinstance(n.get('paragraphs'), list):
            return ' '.join(str(p).strip() for p in n['paragraphs'] if str(p).strip()).strip()
        return str(n.get('script') or '').strip()
    return ''


def get_tts_payload(sl: dict, default_voice: str) -> tuple[str, str, str]:
    """Return (voice_id, style, script) for a slide."""
    tts = sl.get('tts')
    if isinstance(tts, dict) and str(tts.get('script') or '').strip():
        voice = str(tts.get('voiceId') or default_voice).strip()
        style = str(tts.get('style') or '').strip()
        script = str(tts.get('script') or '').strip()
        return voice, style, script
    return default_voice, '', get_readable_narration(sl)


def cache_hash(model: str, voice: str, style: str, script: str) -> str:
    h = hashlib.sha256()
    h.update(json.dumps([model, voice, style, script], ensure_ascii=False).encode('utf-8'))
    return h.hexdigest()


_ABBREV_ALWAYS_CS_RE = re.compile(
    r"(?:\b(?:Mr|Mrs|Ms|Dr|St|Ch|No|Fig|Rec|Vol|Ed|Prof|Rev|Sr|Jr)|\b(?:[A-Z]\.)+[A-Z])$"
)
_ABBREV_ALWAYS_CI_RE = re.compile(r"\b(?:ca|vs|cf|et\s+al)$", re.I)
_ABBREV_BEFORE_LOWER_RE = re.compile(r"\b(?:c|m|in|ft|cm|mm|no|fig|ed|vol|pp|p)$")
_ABBREV_BEFORE_DIGIT_RE = re.compile(r"\b(?:c|ca|no|fig|vol|pp|p|eq)$", re.I)
_SPACED_INITIAL_PREV_RE = re.compile(r"\b[A-Z]\.\s+[A-Z]$")
_NAME_MIDDLE_INITIAL_RE = re.compile(
    r"\b(?!Grade\b|Type\b|Model\b|Format\b|Step\b|Part\b|Section\b|Plate\b|Series\b|Class\b|Group\b)[A-Z][a-z]{2,}\s+[A-Z]$"
)
_SINGLE_UPPER_RE = re.compile(r"(?:^|[\s('\"\u2018\u201c])[A-Z]$")


def split_sentences_safe(text: str) -> list[str]:
    """Match lesson-player.js splitSentencesSafe while protecting standard abbreviations."""
    clean = re.sub(r'\s+', ' ', text).strip()
    if not clean:
        return []
    out: list[str] = []
    buf = ''
    n = len(clean)
    i = 0
    while i < n:
        ch = clean[i]
        buf += ch
        if ch in '.!?':
            nxt = clean[i + 1] if i + 1 < n else ''
            prv = clean[i - 1] if i > 0 else ''
            close_q = ''
            after_idx = i + 1
            if nxt in "\"'\u2019\u201d)]":
                close_q = nxt
                after_idx = i + 2
            after_ch = clean[after_idx] if after_idx < n else ''
            rest = clean[after_idx:].lstrip()
            is_dec = ch == '.' and prv.isdigit() and nxt.isdigit()
            stem = buf[:-1]
            is_abbr = False
            if close_q in ')]' and rest and rest[0].islower():
                is_abbr = True
            elif ch == '.' and not close_q:
                if _ABBREV_ALWAYS_CS_RE.search(stem) or _ABBREV_ALWAYS_CI_RE.search(stem):
                    is_abbr = True
                elif _ABBREV_BEFORE_LOWER_RE.search(stem) and rest and rest[0].islower():
                    is_abbr = True
                elif _ABBREV_BEFORE_DIGIT_RE.search(stem) and rest and rest[0].isdigit():
                    is_abbr = True
                elif _SPACED_INITIAL_PREV_RE.search(stem):
                    is_abbr = True
                elif _SINGLE_UPPER_RE.search(stem) and re.match(r'^[A-Z]\.(?:\s|$)', rest):
                    is_abbr = True
                elif _NAME_MIDDLE_INITIAL_RE.search(stem) and rest and rest[0].isupper():
                    is_abbr = True
            end_clause = (not after_ch) or after_ch.isspace()
            if not is_dec and not is_abbr and end_clause:
                if close_q:
                    buf += close_q
                    i += 1
                s = buf.strip()
                if s:
                    out.append(s)
                buf = ''
        i += 1
    if buf.strip():
        out.append(buf.strip())
    return out


def strip_inline_tags(text: str) -> str:
    return re.sub(r'\s+', ' ', INLINE_TAG_RE.sub(' ', text)).strip()


def validate_lesson_scripts(
    lid: str, spec: dict, lexicon: dict[str, str]
) -> tuple[int, int, list[str], list[str]]:
    errors: list[str] = []
    advisories: list[str] = []
    total_words = 0
    slides = iter_slides(spec)
    for _idx, slug, sl in slides:
        readable = get_readable_narration(sl)
        tts = sl.get('tts')
        if not readable:
            errors.append(f'{lid} {slug}: missing readable slide.narration')
        elif INLINE_TAG_RE.search(readable):
            tags = INLINE_TAG_RE.findall(readable)
            errors.append(f'{lid} {slug}: inline tag leaked into readable narration: {tags}')

        if not isinstance(tts, dict) or not str(tts.get('script') or '').strip():
            errors.append(f'{lid} {slug}: missing slide.tts.script performance version')
            continue

        script = str(tts['script']).strip()
        style = str(tts.get('style') or '').strip()
        total_words += len(strip_inline_tags(script).split())

        for tag in INLINE_TAG_RE.findall(script):
            if tag.strip().lower() not in ALLOWED_INLINE_TAGS:
                errors.append(f'{lid} {slug}: invalid Gemini 3.8 inline tag <{tag}>')

        if len(style) > 95:
            errors.append(
                f'{lid} {slug}: tts.style too long ({len(style)} chars; keep concise situational direction <= 95 chars)'
            )

        for term, phonetic in lexicon.items():
            if term and phonetic and term != phonetic:
                if re.search(rf'\b{re.escape(term)}\b', script):
                    advisories.append(
                        f'{lid} {slug}: lexicon term "{term}" appears verbatim in tts.script (configured phonetic: "{phonetic}")'
                    )

    return len(slides), total_words, errors, advisories


def synthesize_wav(api_key: str, model: str, voice_id: str, style: str, script: str) -> bytes:
    text_block: dict = {'type': 'text', 'text': script}
    if style:
        text_block['annotations'] = [{'type': 'speech_metadata', 'style': style}]

    payload = {
        'model': model,
        'store': False,
        'input': [{
            'type': 'user_input',
            'content': [text_block],
        }],
        'response_format': {'type': 'audio'},
        'generation_config': {
            'speech_config': [{'voice': voice_id}],
        },
    }
    raw_body = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(
        INTERACTIONS_URL,
        data=raw_body,
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': api_key,
        },
        method='POST',
    )

    for attempt in range(6):
        try:
            with urllib.request.urlopen(req, timeout=180) as resp:
                data = json.loads(resp.read())
            blocks = [
                c
                for step in data.get('steps', [])
                if step.get('type') == 'model_output'
                for c in step.get('content', [])
                if c.get('type') == 'audio' and c.get('data')
            ]
            if not blocks:
                blocks = [c for c in data.get('outputs', []) if c.get('type') == 'audio' and c.get('data')]
            if not blocks:
                raise RuntimeError(f'No audio block in Gemini response: {list(data.keys())}')
            audio_bytes = base64.b64decode(blocks[-1]['data'])
            if audio_bytes[:4] == b'RIFF':
                return audio_bytes
            buf = io.BytesIO()
            with wave.open(buf, 'wb') as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(24000)
                w.writeframes(audio_bytes)
            return buf.getvalue()
        except urllib.error.HTTPError as e:
            err_body = e.read().decode('utf-8', errors='replace')
            if e.code == 402:
                raise BillingDepletedError(
                    f'HTTP 402 Billing/Prepayment Depleted: {err_body.strip()}'
                ) from e
            if e.code in (400, 401, 403, 404):
                raise RuntimeError(f'HTTP {e.code}: {err_body[:400]}') from e
            if attempt == 5:
                raise RuntimeError(f'HTTP {e.code} after retries: {err_body[:400]}') from e
            time.sleep(min(45, 3 * (2 ** attempt)))
        except (urllib.error.URLError, TimeoutError, OSError):
            if attempt == 5:
                raise
            time.sleep(min(30, 3 * (2 ** attempt)))
    raise RuntimeError('Unreachable retry exit')


def cmd_dry_run(args, config: dict, paths: dict, model: str, voice_id: str) -> int:
    lessons = resolve_lessons(args.target, paths['lessons_dir'])
    lexicon = config['voice']['pronunciationLexicon']
    grand_slides = 0
    grand_words = 0
    all_errors: list[str] = []
    all_advisories: list[str] = []

    for lid in lessons:
        spec = json.loads((paths['lessons_dir'] / lid / 'spec.json').read_text('utf-8'))
        n_slides, n_words, errs, advs = validate_lesson_scripts(lid, spec, lexicon)
        grand_slides += n_slides
        grand_words += n_words
        all_errors.extend(errs)
        all_advisories.extend(advs)
        est_min = n_words / 148.0
        status = 'OK' if not errs else f'ERR({len(errs)})'
        print(f'[{status:7}] {lid:10} slides={n_slides:2d}  tts_words={n_words:4d}  ~{est_min:4.1f} min')

    voice_label = voice_id or '(unset — configure voice.voiceId in domain.config.json or pass --voice)'
    print(
        f'\nTOTAL: {len(lessons)} lessons, {grand_slides} slides, {grand_words} spoken words '
        f'(~{grand_words / 148.0:.1f} min) · voice={voice_label} · model={model} · lexicon={len(lexicon)} terms'
    )
    if all_advisories:
        print(f'\nPronunciation lexicon advisories ({len(all_advisories)}):')
        for a in all_advisories[:25]:
            print(f'  ~ {a}')
    if all_errors:
        print(f'\nFound {len(all_errors)} validation issue(s):')
        for e in all_errors[:40]:
            print(f'  - {e}')
        if len(all_errors) > 40:
            print(f'  ... and {len(all_errors) - 40} more')
        return 1
    print('All dual-track narration + TTS performance scripts validated cleanly.')
    return 0


def cmd_record(args, config: dict, paths: dict, model: str, voice_id: str) -> int:
    if not voice_id:
        sys.exit('ERROR: No voiceId configured. Set voice.voiceId in domain.config.json or pass --voice <voiceId>.')

    lessons = resolve_lessons(args.target, paths['lessons_dir'])
    only = set(args.only.split(',')) if args.only else None
    key = resolve_api_key()
    jobs = []

    for lid in lessons:
        spec = json.loads((paths['lessons_dir'] / lid / 'spec.json').read_text('utf-8'))
        take_dir = paths['takes_dir'] / lid.lower()
        take_dir.mkdir(parents=True, exist_ok=True)
        for _idx, slug, sl in iter_slides(spec):
            if only and slug not in only and sl.get('id') not in only:
                continue
            voice, style, script = get_tts_payload(sl, voice_id)
            if not script:
                continue
            h = cache_hash(model, voice, style, script)
            wav_path = take_dir / f'{slug}.wav'
            meta_path = take_dir / f'{slug}.meta.json'
            if not args.force and wav_path.exists() and meta_path.exists():
                try:
                    prev = json.loads(meta_path.read_text('utf-8'))
                    if prev.get('hash') == h:
                        continue
                except (OSError, json.JSONDecodeError) as exc:
                    print(f'  ~ Re-recording {lid}/{slug} (corrupt cache meta: {exc})', file=sys.stderr)
            jobs.append((lid, slug, sl.get('id', slug), voice, style, script, h, wav_path, meta_path))

    print(f'Recording {len(jobs)} slide take(s) using {model} / {voice_id} (workers={args.workers})...')
    if not jobs:
        print('All takes already cached and up to date.')
        return 0

    def run_one(job):
        lid, slug, sid, voice, style, script, h, wav_path, meta_path = job
        wav_bytes = synthesize_wav(key, model, voice, style, script)
        wav_path.write_bytes(wav_bytes)
        with wave.open(str(wav_path), 'rb') as w:
            dur = round(w.getnframes() / w.getframerate(), 3)
        meta_path.write_text(json.dumps({
            'lesson': lid,
            'slide': slug,
            'slideId': sid,
            'model': model,
            'voiceId': voice,
            'style': style,
            'script': script,
            'hash': h,
            'rawDuration': dur,
        }, indent=2) + '\n', 'utf-8')
        return lid, slug, dur

    try:
        lid, slug, dur = run_one(jobs[0])
        print(f'  [1/{len(jobs)}] {lid}/{slug}  {dur:.2f}s', flush=True)
    except BillingDepletedError as e:
        print(f'\nABORTED: {e}', file=sys.stderr)
        return 2

    remaining = jobs[1:]
    failed = 0
    done = 1
    if remaining:
        with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
            fut_map = {ex.submit(run_one, j): j for j in remaining}
            for fut in cf.as_completed(fut_map):
                j = fut_map[fut]
                done += 1
                try:
                    lid, slug, dur = fut.result()
                    print(f'  [{done}/{len(jobs)}] {lid}/{slug}  {dur:.2f}s', flush=True)
                except BillingDepletedError as e:
                    print(f'\nABORTED (HTTP 402): {e}', file=sys.stderr)
                    for pending in fut_map:
                        pending.cancel()
                    return 2
                except Exception as e:
                    failed += 1
                    print(f'  FAILED {j[0]}/{j[1]}: {e}', file=sys.stderr, flush=True)

    print(f'Record complete: {done - failed}/{len(jobs)} succeeded, {failed} failed.')
    return 1 if failed else 0


def detect_aac_encoder() -> str:
    if platform.system() == 'Darwin':
        proc = subprocess.run(['ffmpeg', '-hide_banner', '-encoders'], capture_output=True, text=True, check=False)
        if 'aac_at' in proc.stdout:
            return 'aac_at'
    return 'aac'


def cmd_master(args, config: dict, paths: dict, model: str, voice_id: str) -> int:
    import numpy as np

    lessons = resolve_lessons(args.target, paths['lessons_dir'])
    only = set(args.only.split(',')) if args.only else None
    aac_codec = detect_aac_encoder()
    jobs = []

    for lid in lessons:
        spec = json.loads((paths['lessons_dir'] / lid / 'spec.json').read_text('utf-8'))
        take_dir = paths['takes_dir'] / lid.lower()
        out_dir = paths['out_dir'] / lid.lower()
        out_dir.mkdir(parents=True, exist_ok=True)
        for _idx, slug, sl in iter_slides(spec):
            if only and slug not in only and sl.get('id') not in only:
                continue
            wav_path = take_dir / f'{slug}.wav'
            m4a_path = out_dir / f'{slug}.m4a'
            meta_path = take_dir / f'{slug}.meta.json'
            if not wav_path.exists():
                print(f'  MISSING raw WAV: {wav_path}', file=sys.stderr)
                continue
            jobs.append((lid, slug, wav_path, m4a_path, meta_path))

    def edges(p: Path) -> tuple[float, float, float]:
        with wave.open(str(p), 'rb') as w:
            sr = w.getframerate()
            x = np.abs(np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0)
        nz = np.nonzero(x > 10 ** (-48 / 20))[0]
        if len(nz) == 0:
            return 0.0, 0.0, len(x) / sr
        return float(nz[0]) / sr, float(len(x) - 1 - nz[-1]) / sr, float(len(x)) / sr

    def master_one(job):
        lid, slug, wav_path, m4a_path, meta_path = job
        head, tail, dur = edges(wav_path)
        start = max(0.0, head - 0.04)
        end = dur - max(0.0, tail - 0.22)
        if end <= start + 0.2:
            start, end = 0.0, dur
        pre = f'atrim=start={start:.3f}:end={end:.3f},asetpts=PTS-STARTPTS,apad=pad_dur=0.16'
        probe = subprocess.run(
            ['ffmpeg', '-hide_banner', '-nostats', '-i', str(wav_path),
             '-af', f'{pre},loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
            capture_output=True, text=True, check=True,
        ).stderr
        s = probe[probe.rindex('{'):]
        m = json.loads(s[:s.index('}') + 1])
        ln = (
            f"loudnorm=I=-18:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}"
            f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true"
        )
        d2 = (end - start) + 0.16
        af = f'{pre},{ln},aresample=24000,afade=t=in:d=0.008,afade=t=out:st={max(0.01, d2 - 0.008):.3f}:d=0.008'
        subprocess.run(
            ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(wav_path),
             '-af', af, '-ac', '1', '-ar', '24000', '-c:a', aac_codec, '-b:a', '56k',
             '-movflags', '+faststart', str(m4a_path)],
            check=True,
        )
        ffp = subprocess.run(
            ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(m4a_path)],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        real_dur = round(float(ffp), 2)
        if meta_path.exists():
            meta = json.loads(meta_path.read_text('utf-8'))
            meta['masteredDuration'] = real_dur
            meta_path.write_text(json.dumps(meta, indent=2) + '\n', 'utf-8')
        return lid, slug, real_dur

    print(f'Mastering {len(jobs)} clips to -18 LUFS / 24 kHz mono AAC ({aac_codec}) .m4a...')
    total_dur = 0.0
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        for _lid, _slug, dur in ex.map(master_one, jobs):
            total_dur += dur
    print(f'Mastered {len(jobs)} clips ({total_dur / 60:.1f} min total).')
    return 0


def _norm_words(text: str, lexicon: dict[str, str] | None = None) -> list[str]:
    ones = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
    tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()

    def num_to_words(n_str: str) -> str:
        n = int(n_str)
        if n < 20:
            return ones[n]
        if n < 100:
            return tens[n // 10 - 2] + ('' if n % 10 == 0 else ' ' + ones[n % 10])
        if n < 1000:
            return ones[n // 100] + ' hundred' + ('' if n % 100 == 0 else ' ' + num_to_words(str(n % 100)))
        if n < 10000:
            return num_to_words(str(n // 100)) + ' ' + num_to_words(str(n % 100))
        return n_str

    t = strip_inline_tags(text).lower().replace('-', ' ').replace('—', ' ').replace('–', ' ')
    if lexicon:
        for term, phonetic in lexicon.items():
            p_norm = phonetic.lower().replace('-', ' ').strip()
            t_norm = term.lower().replace('-', ' ').strip()
            if p_norm and t_norm and p_norm != t_norm:
                t = re.sub(rf'\b{re.escape(p_norm)}\b', t_norm, t)
    t = re.sub(r'(\d+)(st|nd|rd|th)\b', r'\1', t)
    t = re.sub(r'\b\d+\b', lambda m: ' ' + num_to_words(m.group()) + ' ', t)
    return re.sub(r"[^a-z' ]+", ' ', t).split()


def align_captions_proportional(readable: str, real_dur: float) -> list[dict]:
    sents = split_sentences_safe(readable)
    if not sents:
        return []
    weights = [max(3, len(s.split())) for s in sents]
    total_w = sum(weights)
    usable = max(0.5, real_dur - 0.16)
    cur = 0.0
    out = []
    for i, (s, w) in enumerate(zip(sents, weights)):
        seg_dur = usable * (w / total_w)
        end = real_dur if i == len(sents) - 1 else min(real_dur, cur + seg_dur)
        out.append({'start': round(cur, 2), 'end': round(end, 2), 'text': s})
        cur = end
    return out


def align_captions_from_whisper(
    readable: str, real_dur: float, whisper_words: list[dict], lexicon: dict[str, str]
) -> list[dict]:
    sents = split_sentences_safe(readable)
    if not sents:
        return []
    if not whisper_words or len(whisper_words) < 4:
        return align_captions_proportional(readable, real_dur)

    sent_word_counts = [max(1, len(_norm_words(s, lexicon))) for s in sents]
    total_sw = sum(sent_word_counts)
    n_ww = len(whisper_words)
    captions = []
    cum = 0
    for i, (s, sw) in enumerate(zip(sents, sent_word_counts)):
        w_start_idx = min(n_ww - 1, int(round((cum / total_sw) * n_ww)))
        cum += sw
        w_end_idx = min(n_ww - 1, max(w_start_idx, int(round((cum / total_sw) * n_ww)) - 1))
        st = 0.0 if i == 0 else float(whisper_words[w_start_idx].get('start', 0.0))
        en = real_dur if i == len(sents) - 1 else float(whisper_words[w_end_idx].get('end', real_dur))
        if captions and st < captions[-1]['end']:
            st = captions[-1]['end']
        en = max(st + 0.3, min(real_dur, en))
        captions.append({'start': round(st, 2), 'end': round(en, 2), 'text': s})
    if captions:
        captions[-1]['end'] = round(real_dur, 2)
    return captions


def rescale_cues(cues: list[dict], readable: str, real_dur: float) -> list[dict]:
    if not cues:
        return []
    sents = split_sentences_safe(readable)
    nom = sum(max(2.2, len(s.split()) / 2.65) + 0.15 for s in sents)
    nom_dur = max(4.0, nom)

    out = []
    prev_at = -1.0
    for c in cues:
        nc = dict(c)
        if nc.get('pauseForExperiment'):
            nc['at'] = round(max(1.0, real_dur - 0.40), 2)
        else:
            old_at = float(nc.get('at', 0.0))
            ratio = max(0.02, min(0.96, old_at / nom_dur))
            at = round(ratio * real_dur, 2)
            if prev_at >= 0 and at <= prev_at + 0.35:
                at = round(min(real_dur - 0.55, prev_at + 0.35), 2)
            nc['at'] = at
            prev_at = at
        out.append(nc)
    return out


def build_whisper_prompt(config: dict, spec: dict) -> str:
    terms = list(config['voice']['pronunciationLexicon'].keys())
    title = str(spec.get('title') or '').strip()
    domain = str(config.get('domain') or '').strip()
    pieces = [p for p in [config.get('displayName'), domain, title] if p] + terms
    return ', '.join(pieces[:40])


def cmd_check(args, config: dict, paths: dict, model: str, voice_id: str) -> int:
    os.environ.setdefault('HF_HOME', str(paths['base_dir'] / 'scratch/hf'))
    mlx_whisper = None
    if not args.skip_whisper:
        import mlx_whisper as _mw
        mlx_whisper = _mw

    lessons = resolve_lessons(args.target, paths['lessons_dir'])
    lexicon = config['voice']['pronunciationLexicon']
    low_scores = []
    total_wired = 0

    for lid in lessons:
        spec_path = paths['lessons_dir'] / lid / 'spec.json'
        spec = json.loads(spec_path.read_text('utf-8'))
        out_dir = paths['out_dir'] / lid.lower()
        whisper_prompt = build_whisper_prompt(config, spec)
        updated = False

        for _idx, slug, sl in iter_slides(spec):
            m4a_path = out_dir / f'{slug}.m4a'
            if not m4a_path.exists():
                print(f'  SKIP {lid}/{slug}: missing {m4a_path}', file=sys.stderr)
                continue

            ffp = subprocess.run(
                ['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', str(m4a_path)],
                capture_output=True, text=True, check=True,
            ).stdout.strip()
            real_dur = round(float(ffp), 2)
            readable = get_readable_narration(sl)
            voice, _style, tts_script = get_tts_payload(sl, voice_id)

            whisper_words: list[dict] = []
            qa_ratio = None
            if mlx_whisper is not None:
                res = mlx_whisper.transcribe(
                    str(m4a_path),
                    path_or_hf_repo='mlx-community/whisper-large-v3-turbo',
                    language='en',
                    word_timestamps=True,
                    initial_prompt=whisper_prompt,
                    condition_on_previous_text=False,
                )
                whisper_words = [w for seg in res.get('segments', []) for w in seg.get('words', [])]
                a = _norm_words(tts_script, lexicon)
                b = _norm_words(res.get('text', ''), lexicon)
                qa_ratio = round(difflib.SequenceMatcher(None, a, b).ratio(), 3)
                flag = '' if qa_ratio >= 0.92 else '  <-- CHECK/RETAKE'
                print(f'  {lid}/{slug}  {real_dur:5.2f}s  whisper={qa_ratio:.3f}{flag}', flush=True)
                if qa_ratio < 0.92:
                    low_scores.append((f'{lid}/{slug}', qa_ratio, res.get('text', '')[:120]))

            captions = align_captions_from_whisper(readable, real_dur, whisper_words, lexicon)
            audio_obj: dict = {
                'src': f"{paths['asset_base']}voice/lessons/{lid.lower()}/{slug}.m4a",
                'duration': real_dur,
                'voiceId': voice,
                'captions': captions,
            }
            if sl.get('cues'):
                audio_obj['cues'] = rescale_cues(sl['cues'], readable, real_dur)
            if qa_ratio is not None:
                audio_obj['whisperScore'] = qa_ratio

            sl['audio'] = audio_obj
            updated = True
            total_wired += 1

        if updated:
            spec_path.write_text(json.dumps(spec, indent=2, ensure_ascii=False) + '\n', 'utf-8')
            print(f'Updated {spec_path}')

    print(f'\nWired {total_wired} slide audio tracks.')
    if low_scores:
        print(f'WARNING: {len(low_scores)} clip(s) below 0.92 Whisper match:')
        for cid, sc, txt in low_scores:
            print(f'  - {cid}: {sc:.3f} ("{txt}")')
        return 1
    return 0


def cmd_all(args, config: dict, paths: dict, model: str, voice_id: str) -> int:
    rc = cmd_record(args, config, paths, model, voice_id)
    if rc != 0:
        return rc
    rc = cmd_master(args, config, paths, model, voice_id)
    if rc != 0:
        return rc
    return cmd_check(args, config, paths, model, voice_id)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['dry-run', 'record', 'master', 'check', 'align', 'all'])
    ap.add_argument('target', help='Lesson ID (e.g. L01), comma-separated list, or "all"')
    ap.add_argument('--config', help='Path to domain.config.json (reads voice.voiceId, voice.ttsModel, voice.pronunciationLexicon)')
    ap.add_argument('--lessons-dir', help='Override lessons directory (default: <configDir>/content/lessons)')
    ap.add_argument('--takes-dir', help='Override raw WAV cache directory (default: <configDir>/scratch/voice/lessons)')
    ap.add_argument('--out-dir', help='Override mastered .m4a output directory')
    ap.add_argument('--only', help='Comma-separated slide slugs or slide IDs (e.g. s01,s04)')
    ap.add_argument('--force', action='store_true', help='Re-record even when SHA256 cache matches')
    ap.add_argument('--workers', type=int, default=4, help='Concurrent API workers (default 4)')
    ap.add_argument('--voice', default='', help='Override Gemini TTS voice ID from domain.config.json')
    ap.add_argument('--model', default='', help=f'Override Gemini TTS model (default from config or {DEFAULT_TTS_MODEL})')
    ap.add_argument('--skip-whisper', action='store_true', help='Skip mlx-whisper QA during check (proportional captions only)')
    args = ap.parse_args()

    config, base_dir = load_domain_config(args.config)
    paths = resolve_paths(args, config, base_dir)
    voice_id = (args.voice or config['voice']['voiceId'] or '').strip()
    model = (args.model or config['voice']['ttsModel'] or DEFAULT_TTS_MODEL).strip()

    dispatch = {
        'dry-run': cmd_dry_run,
        'record': cmd_record,
        'master': cmd_master,
        'check': cmd_check,
        'align': cmd_check,
        'all': cmd_all,
    }
    return dispatch[args.cmd](args, config, paths, model, voice_id)


if __name__ == '__main__':
    sys.exit(main())
