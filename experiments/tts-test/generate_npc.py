#!/usr/bin/env python3
"""Batch-synthesize Wangyun Village NPC dialogue with local Furedo-TTS-1-Nano.

Reads village-v17.html (VILLAGE_SCRIPT nodes + DIALOGUES chat lines),
dedupes by (speaker, text), synthesizes WAV to npc/ and MP3 (game copy)
to ../shushan-village/assets/voice/. Writes manifest.json in both places.
License: Furedo Community License 1.0 (free incl. commercial for
individuals / groups with annual revenue <= NT$100M; output carries
inaudible FuredoMark watermark). Only two fixed voices exist
(spk 0 female / 1 male), so per-character speed offsets differentiate.
"""
import hashlib, json, os, re, subprocess, sys, time, wave
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
ROOT = Path.home() / "workspace/game-dev-lab"
V15 = ROOT / "experiments/shushan-village/village-v17.html"
OUT_WAV = ROOT / "experiments/tts-test/npc"
OUT_MP3 = ROOT / "experiments/shushan-village/assets/voice"
MODEL = Path.home() / "workspace/tools/furedo-tts/model"
sys.path.insert(0, str(MODEL))

FEMALE = {"王大娘", "藥堂姑娘", "挑水嫂", "小豆子"}
SPEED = {  # subtle per-character differentiation on top of 2 fixed voices
    "掌櫃": 1.00, "貨郎": 1.06, "福伯": 0.97, "沈大夫": 0.95, "阿錘": 1.05,
    "書生": 0.98, "棋翁": 0.90, "鐵匠": 0.94, "老農": 0.92, "俠客": 0.94,
    "王大娘": 0.96, "藥堂姑娘": 1.02, "挑水嫂": 1.00, "小豆子": 1.10,
}
# Synthesis-only text tweaks: strip stage directions, fix separators,
# zhuyin for polyphonic / rare characters. Display text stays original.
SYNTH_FIX = {
    "（貨郎撥了撥算盤）……就這樣吧，你再看看價。": "就這樣吧，你再看看價。",
    "大哥哥／大姐姐，你從牌坊那邊來的嗎？": "大哥哥、大姐姐，你從牌坊那邊來的嗎？",
    "貨郎斗笠扁擔，市集那頭。": "貨郎斗笠扁[ㄅㄧㄢˇ]擔[ㄉㄢ]，市集那頭。",
    "灶上煨著粥，客官坐會兒。老頭子去田裡了。":
        "灶上煨[ㄨㄟ]著粥[ㄓㄡ]，客官坐會兒。老頭子去田裡了。",
    "淬火聽聲，聲脆則鋼好。這是師父教的。":
        "淬[ㄘㄨㄟˋ]火聽聲，聲脆則鋼好。這是師父教的。",
    "王大娘咳了半月，我這兒缺一味鮮藥草配藥。你能幫我採三株來？晨霧裡的最好，藥堂姑娘那兒有剛採的。實在不行，福伯的止血草兩株也能頂。":
        "王大娘咳[ㄎㄜˊ]了半月，我這兒缺一味鮮藥草配藥。你能幫我採三株來？晨霧裡的最好，藥堂姑娘那兒有剛採的。實在不行，福伯的止血草兩株也能頂。",
}

def extract():
    html = V15.read_text(encoding="utf-8")
    lines, seen = [], set()
    def add(speaker, text, source):
        key = (speaker, text)
        if key in seen or text.strip("…。 ") == "":
            return
        seen.add(key)
        lines.append({"speaker": speaker, "text": text, "source": source})
    script = html.split("const VILLAGE_SCRIPT={", 1)[1].split("\n};", 1)[0]
    for node, speaker, text in re.findall(
            r"(\w+):\{speaker:'([^']+)',text:'([^']+)'", script):
        add(speaker, text, f"script:{node}")
    chat = html.split("const DIALOGUES={", 1)[1].split("};", 1)[0]
    for speaker, arr in re.findall(r"'([^']+)':\[([^\]]+)\]", chat):
        for text in re.findall(r"'([^']+)'", arr):
            add(speaker, text, "chat")
    return lines

def main():
    lines = extract()
    print(f"unique lines: {len(lines)}")
    from furedo_tts import FuredoTTS
    t0 = time.time()
    tts = FuredoTTS.from_pretrained(str(MODEL))
    print(f"model load {time.time()-t0:.1f}s")
    OUT_WAV.mkdir(parents=True, exist_ok=True)
    OUT_MP3.mkdir(parents=True, exist_ok=True)
    manifest = []
    for i, ln in enumerate(lines, 1):
        speaker, text = ln["speaker"], ln["text"]
        spk = 0 if speaker in FEMALE else 1
        speed = SPEED.get(speaker, 1.0)
        synth = SYNTH_FIX.get(text, text)
        hid = hashlib.sha1(f"{speaker}|{text}".encode()).hexdigest()[:8]
        stem = f"v{i:03d}-{hid}"
        wav_path, mp3_path = OUT_WAV / f"{stem}.wav", OUT_MP3 / f"{stem}.mp3"
        t1 = time.time()
        result = tts.synthesize(synth, lang="zh", spk=spk, speed=speed)
        result.save_wav(str(wav_path))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(wav_path),
                        "-codec:a", "libmp3lame", "-b:a", "64k", "-ac", "1",
                        str(mp3_path)], check=True)
        with wave.open(str(wav_path)) as wf:
            dur = wf.getnframes() / wf.getframerate()
        manifest.append({**ln, "id": stem, "spk": spk,
                         "voice": "female" if spk == 0 else "male",
                         "speed": speed, "synth_text": synth,
                         "wav": f"{stem}.wav", "mp3": f"assets/voice/{stem}.mp3",
                         "duration_s": round(dur, 2),
                         "wav_bytes": wav_path.stat().st_size,
                         "mp3_bytes": mp3_path.stat().st_size})
        print(f"{stem} {speaker} spk={spk} {dur:.1f}s "
              f"synth {time.time()-t1:.1f}s {text[:24]}")
    doc = {"engine": "Furedo-TTS-1-Nano (local, lang=zh)",
           "license": "Furedo Community License 1.0; free incl. commercial "
                      "<=NT$100M annual revenue; inaudible watermark in output",
           "source_html": "experiments/shushan-village/village-v17.html",
           "count": len(manifest), "lines": manifest}
    for d in (OUT_WAV, OUT_MP3):
        (d / "manifest.json").write_text(
            json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"total wav {sum(m['wav_bytes'] for m in manifest)/1e6:.1f}MB "
          f"mp3 {sum(m['mp3_bytes'] for m in manifest)/1e6:.2f}MB "
          f"audio {sum(m['duration_s'] for m in manifest):.0f}s")

if __name__ == "__main__":
    main()
