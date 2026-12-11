"""Generate the exported game dialogue locally from per-character audio references."""
import argparse
import hashlib
import json
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel


def spoken_text(line):
    # Keep the on-screen English arcade label, but give Russian TTS its pronunciation.
    return line['text'].replace('GAME OVER', 'гейм овер')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--catalog', required=True, type=Path)
    parser.add_argument('--references', required=True, type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--speaker', choices=['dipper', 'mabel', 'rumble', 'dr-karate'])
    parser.add_argument('--limit', type=int)
    parser.add_argument('--preview', action='store_true', help='Generate one line per character for initial review')
    parser.add_argument('--batch-size', type=int, default=4)
    parser.add_argument('--device', choices=['cuda:0', 'cpu'], default='cuda:0')
    parser.add_argument('--full-context', action='store_true', help='Condition on the complete sentence before synthesis')
    parser.add_argument('--model', default='Qwen/Qwen3-TTS-12Hz-0.6B-Base')
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()
    lines = json.loads(args.catalog.read_text(encoding='utf-8'))['lines']
    references = json.loads(args.references.read_text(encoding='utf-8'))
    if args.speaker:
        lines = [line for line in lines if line['speaker'] == args.speaker]
    if args.preview:
        first = {}
        for line in lines:
            first.setdefault(line['speaker'], line)
        lines = list(first.values())
    if args.limit:
        lines = lines[:args.limit]
    args.output.mkdir(parents=True, exist_ok=True)
    if args.device.startswith('cuda') and not torch.cuda.is_available():
        raise RuntimeError('CUDA is unavailable. Install GPU-enabled torch or use --device cpu.')
    if not 1 <= args.batch_size <= 8:
        parser.error('--batch-size must be between 1 and 8')
    torch.set_num_threads(6 if args.device == 'cpu' else 4)
    print(f'Loading {args.model} on {args.device}', flush=True)
    dtype = torch.float32 if args.device == 'cpu' else torch.bfloat16
    model = Qwen3TTSModel.from_pretrained(args.model, device_map=args.device, dtype=dtype, attn_implementation='sdpa')
    prompts = {}
    results_path = args.output / 'generation.json'
    results = json.loads(results_path.read_text(encoding='utf-8')) if results_path.exists() else {}
    pending = []
    for index, line in enumerate(lines, 1):
        speaker, key = line['speaker'], line['id']
        reference = references[speaker]
        sample = (args.references.parent / reference['file']).resolve()
        fingerprint = hashlib.sha256(sample.read_bytes() + reference.get('text', '').encode('utf-8')).hexdigest()
        output = args.output / f'{key}.wav'
        previous = results.get(key, {})
        if (not args.force and output.exists() and previous.get('reference_sha256') == fingerprint
                and previous.get('text') == line['text'] and previous.get('model') == args.model
                and previous.get('spoken_text', previous.get('text')) == spoken_text(line)):
            print(f'[{index}/{len(lines)}] cached {key}', flush=True)
            continue
        if speaker not in prompts:
            prompts[speaker] = model.create_voice_clone_prompt(ref_audio=str(sample), ref_text=reference.get('text'),
                                                              x_vector_only_mode=not bool(reference.get('text')))
        pending.append((line, fingerprint))
    for offset in range(0, len(pending), args.batch_size):
        batch = pending[offset:offset + args.batch_size]
        torch.manual_seed(int(batch[0][0]['id'].rsplit('-', 1)[-1], 16))
        started = time.monotonic()
        print(f'Generating batch {offset + 1}-{offset + len(batch)}/{len(pending)}', flush=True)
        with torch.inference_mode():
            waves, sample_rate = model.generate_voice_clone(text=[spoken_text(item) for item, _ in batch],
                language=['Russian'] * len(batch), voice_clone_prompt=[prompts[item['speaker']][0] for item, _ in batch],
                non_streaming_mode=args.full_context, max_new_tokens=512, temperature=0.7, top_p=0.9)
        for wave, (line, fingerprint) in zip(waves, batch, strict=True):
            key = line['id']
            wave = np.asarray(wave, dtype=np.float32)
            if not np.isfinite(wave).all() or wave.size < sample_rate * 0.3 or np.max(np.abs(wave)) < 0.001:
                raise RuntimeError(f'Invalid or silent output for {key}')
            with torch.inference_mode():
                embedding = model.model.extract_speaker_embedding(audio=wave, sr=sample_rate)
                similarities = {speaker: round(torch.nn.functional.cosine_similarity(
                    embedding.float(), prompt[0].ref_spk_embedding.float(), dim=0).item(), 3)
                    for speaker, prompt in prompts.items()}
            sf.write(args.output / f'{key}.wav', wave, sample_rate, subtype='PCM_16')
            results[key] = {**line, 'model': args.model, 'sample_rate': sample_rate,
                            'spoken_text': spoken_text(line),
                            'full_context': args.full_context,
                            'duration': round(len(wave) / sample_rate, 3), 'reference_sha256': fingerprint,
                            'batch_generation_seconds': round(time.monotonic() - started, 2),
                            'reference_similarity': similarities}
            temporary = results_path.with_suffix('.tmp')
            temporary.write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            temporary.replace(results_path)
            print(f'{key}: {results[key]["duration"]}s audio', flush=True)
        print(f'Batch completed in {time.monotonic() - started:.1f}s', flush=True)


if __name__ == '__main__':
    main()
