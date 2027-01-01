"""Produce dialogue in the game directory. Tools and weights stay outside dist.
Usage and model revisions in docs/VOICE.md. Run from games/wangyun-village.
"""
import json, os, re, subprocess, sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from misaki.zh import ZHG2P
from opencc import OpenCC
from pypinyin import load_phrases_dict

# Voice, tempo and pitch. Use the same voice for each character's barks.
cast = {
    'innkeeper': ('zm_yunyang', 1.01, .96), 'peddler': ('zm_yunxia', 1.12, 1.02),
    'fubo': ('zm_yunjian', .94, .95), 'doctor': ('zm_yunyang', .97, 1.01),
    'girl': ('zf_xiaobei', 1.04, 1.02), 'achui': ('zm_yunxi', 1.08, 1.05),
    'smith': ('zm_yunjian', 1.04, .97), 'wang': ('zf_xiaoyi', .97, .94),
    'scholar': ('zm_yunxi', .98, 1), 'water': ('zf_xiaoxiao', 1.05, .96),
    'chess': ('zm_yunyang', .91, .91), 'douzi': ('zf_xiaoni', 1.03, 1.1),
    'farmer': ('zm_yunxia', .96, .94), 'gu': ('zm_yunjian', .96, 1.02),
    'shiliu': ('zf_xiaobei', 1, 1.08), 'shigan': ('zm_yunjian', 1.09, .91),
    'lu': ('zf_xiaoyi', .94, 1), 'zaopo': ('zf_xiaoxiao', .93, .89),
    'shitou': ('zm_yunxi', .91, .91)
}
root = Path(sys.argv[1])
out = Path('public/assets/voice')
out.mkdir(parents=True, exist_ok=True)
lines = json.loads(subprocess.check_output(['node', '--experimental-strip-types', 'tools/voice-lines.ts']))
# Optional sharding, e.g. one process per core with final arguments 0 3, 1 3, 2 3.
if len(sys.argv) == 4:
    lines = lines[::-1][int(sys.argv[2])::int(sys.argv[3])]
vocab = json.loads((root/'config.json').read_text())['vocab']
voices = {p.stem: np.fromfile(p, dtype=np.float32).reshape(-1, 256) for p in (root/'voices').glob('z*.bin')}
opt = ort.SessionOptions()
opt.intra_op_num_threads = 1
engine = ort.InferenceSession(str(root/'onnx/model_quantized.onnx'), opt, providers=['CPUExecutionProvider'])
cn, g2p = OpenCC('t2s'), ZHG2P()
load_phrases_dict({'长亭': [['cháng'], ['tíng']], '剑鞘': [['jiàn'], ['qiào']], '沈孤鸿': [['shěn'], ['gū'], ['hóng']]})
for i, row in enumerate(lines):
    file = out / row['file']
    if file.is_file() and file.stat().st_size: continue
    voice, speed, pitch = cast[row['id']]
    text = cn.convert(row['text']).replace('陆听雪','路听雪').replace('沈云归','审云归')
    text = re.sub('[「」『』《》]', '', text)
    text = re.sub('[—…]+', '，', text).strip('，')
    ps = g2p(text)[0]
    ids = [vocab[p] for p in ps if p in vocab]
    assert 0 < len(ids) < 510, row
    style = voices[voice][len(ids):len(ids)+1]
    pcm = engine.run(None, {'input_ids':np.array([[0,*ids,0]], np.int64),
                           'style':style, 'speed':np.array([speed/pitch], np.float32)})[0].ravel()
    assert np.isfinite(pcm).all() and pcm.std() > 0.001, row
    # Keep dynamics, match average level and leave headroom before encoding.
    pcm *= min(.8 / np.max(np.abs(pcm)), .094 / pcm.std())
    tmp = Path('shots') / (file.stem + f'.{os.getpid()}.tmp.mp3')
    tmp.parent.mkdir(exist_ok=True)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(round(24000*pitch)),
                    '-i','pipe:0','-ar','24000','-ac','1','-b:a','48k',str(tmp)], input=pcm.tobytes(), check=True)
    tmp.replace(file)
    print(i+1, '/', len(lines), file.name, round(len(pcm)/24000/pitch,1), 's', row['text'][:12], flush=True)
